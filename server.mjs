import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const endpoints = {
  OPENAI: "https://api.openai.com/v1",
  GEMINI: "https://generativelanguage.googleapis.com/v1beta/openai",
  GROK: "https://api.x.ai/v1",
  DEEPSEEK: "https://api.deepseek.com",
};
const env = process.env;
const available = Object.keys(endpoints).filter(
  (k) => env[k + "_API_KEY"] && env[k + "_MODEL"],
);

export async function generate(k, c, prompt, request = fetch) {
  const model = env[k + "_MODEL"];
  const start = performance.now();
  const res = await request(endpoints[k] + "/chat/completions", {
    method: "POST",
    signal: AbortSignal.timeout(90000),
    headers: {
      Authorization: "Bearer " + env[k + "_API_KEY"],
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      stream: true,
      ...(k === "GEMINI" ? {} : { stream_options: { include_usage: true } }),
      messages: [
        {
          role: "system",
          content: [
            prompt,
            (c.ui === "en" ? "Persona: " : "角色：") + c.role,
            (c.ui === "en" ? "Target language: " : "目标语言：") + c.lang,
            (c.ui === "en" ? "Context: " : "对话背景：") + c.ctx,
          ].join("\n"),
        },
        { role: "user", content: c.msg },
      ],
    }),
  });
  if (!res.ok) throw Error("HTTP " + res.status);
  let first = null,
    reply = "",
    buf = "",
    usage,
    done = false,
    finished = false;
  for await (const chunk of res.body.pipeThrough(new TextDecoderStream())) {
    const lines = (buf + chunk).split("\n");
    buf = lines.pop();
    for (const line of lines) {
      if (!line.startsWith("data:")) continue;
      const data = line.slice(5).trim();
      if (data === "[DONE]") {
        done = true;
        break;
      }
      const packet = JSON.parse(data);
      if (packet.error) throw Error();
      usage = packet.usage ?? usage;
      const choice = packet.choices?.[0];
      if (choice?.finish_reason) {
        if (choice.finish_reason !== "stop") throw Error();
        finished = true;
      }
      if (choice?.delta?.content) {
        first ??= Math.round(performance.now() - start);
        reply += choice.delta.content;
      }
    }
    if (done) break;
  }
  if (!reply.trim() || !finished) throw Error();
  const rates = ["INPUT", "OUTPUT"].map((t) =>
    Number(env[k + "_" + t + "_USD"]?.trim() || NaN),
  );
  const cost =
    rates.every((x) => x >= 0 && Number.isFinite(x)) &&
    Number.isInteger(usage?.prompt_tokens) &&
    Number.isInteger(usage?.completion_tokens)
      ? (usage.prompt_tokens * rates[0] + usage.completion_tokens * rates[1]) /
        1000
      : null;
  return {
    model: k + " · " + model,
    reply,
    first,
    total: Math.round(performance.now() - start),
    cost,
  };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const port = Number(env.PORT || 3000);
  createServer(async (req, res) => {
    const send = (status, data, type = "application/json") => {
      res.writeHead(status, {
        "Content-Type": type + "; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Frame-Options": "DENY",
      });
      res.end(type === "application/json" ? JSON.stringify(data) : data);
    };
    try {
      if (req.url === "/")
        return send(
          200,
          await readFile(new URL("./index.html", import.meta.url)),
          "text/html",
        );
      if (req.url === "/models") return send(200, available);
      if (
        req.url !== "/run" ||
        req.method !== "POST" ||
        !["localhost", "127.0.0.1"].some(
          (h) => req.headers.origin === "http://" + h + ":" + port,
        ) ||
        req.headers["content-type"] !== "application/json"
      )
        return send(403, {});
      let body = "";
      req.setEncoding("utf8");
      for await (const part of req) {
        body += part;
        if (body.length > 50000) return send(413, {});
      }
      const c = JSON.parse(body);
      if (
        available.length < 2 ||
        ![c.lang, c.role, c.msg, c.ctx, c.a, c.b].every(
          (x) => typeof x === "string",
        ) ||
        !c.msg.trim() ||
        !c.a.trim()
      )
        return send(400, {});
      const tasks = available.flatMap((k) =>
        (c.b ? [c.a, c.b] : [c.a]).map(async (p, v) => {
          try {
            return { ...(await generate(k, c, p)), v };
          } catch (e) {
            return {
              error:
                k +
                " " +
                (v ? "V2" : "V1") +
                " " +
                (/^HTTP \d+$/.test(e.message)
                  ? e.message
                  : c.ui === "en"
                    ? "Timed out or incomplete reply"
                    : "超时或回复不完整"),
            };
          }
        }),
      );
      send(200, await Promise.all(tasks));
    } catch {
      send(400, {});
    }
  }).listen(port, "127.0.0.1", () => console.log("http://127.0.0.1:" + port));
}
