import test from "node:test";
import assert from "node:assert/strict";
import { generate } from "./server.mjs";
const fixture = { lang: "中文", role: "朋友", ctx: "", msg: "在吗" };
const fake = async (url, opts) => {
  const { messages, stream } = JSON.parse(opts.body);
  assert.equal(messages[1].content, fixture.msg);
  assert.equal(stream, true);
  const data = [
    { choices: [{ delta: { content: "在" } }] },
    { choices: [{ delta: { content: "呢" }, finish_reason: "stop" }] },
    { usage: { prompt_tokens: 100, completion_tokens: 10 }, choices: [] },
  ];
  const bytes = new TextEncoder().encode(
    data.map((x) => "data: " + JSON.stringify(x) + "\r\n\r\n").join("") +
      "data: [DONE]\n\n",
  );
  return new Response(
    new ReadableStream({
      start(c) {
        for (const b of bytes) c.enqueue(Uint8Array.of(b));
        c.close();
      },
    }),
  );
};
test("chunked UTF-8, usage and cost per thousand", async () => {
  process.env.OPENAI_INPUT_USD = "2";
  process.env.OPENAI_OUTPUT_USD = "5";
  const r = await generate("OPENAI", fixture, "test", fake);
  assert.equal(r.reply, "在呢");
  assert.equal(r.cost, 0.25);
  assert.ok(r.total >= r.first && r.first !== null);
});
test("missing price is unknown", async () => {
  delete process.env.GEMINI_INPUT_USD;
  assert.equal((await generate("GEMINI", fixture, "test", fake)).cost, null);
});
test("provider rejection and incomplete streams", async () => {
  await assert.rejects(
    generate(
      "GROK",
      fixture,
      "test",
      async () => new Response("", { status: 429 }),
    ),
    /429/,
  );
  await assert.rejects(
    generate(
      "DEEPSEEK",
      fixture,
      "test",
      async () =>
        new Response(
          'data: {"choices":[{"delta":{"content":"unfinished"}}]}\n',
        ),
    ),
  );
});
test("localize provider instructions without modifying the message", async () => {
  for (const ui of ["en", "zh"]) {
    await generate("OPENAI", { ...fixture, ui }, "test", (url, opts) => {
      const { messages } = JSON.parse(opts.body);
      assert.equal(
        messages[0].content,
        ui === "en"
          ? "test\nPersona: 朋友\nTarget language: 中文\nContext: "
          : "test\n角色：朋友\n目标语言：中文\n对话背景：",
      );
      return fake(url, opts);
    });
  }
});
