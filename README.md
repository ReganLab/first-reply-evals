# First Reply Evals

English · [中文](README.zh-CN.md)

A local blind review tool for founders and product teams choosing language models for AI companions. Compare how models handle the same user message across different situations, inspect boundary failures, and weigh quality against response time and estimated cost.

![Blind review of a companion reply after an interview rejection](docs/review.png)

## Try it without API keys

1. Download the repository and open `index.html` in a modern browser. If local files are restricted, run `node server.mjs` with Node.js 22+ and open http://127.0.0.1:3000. No runtime packages are required.
2. Rate the shuffled replies in **Blind review**. The last submission reveals the model and prompt version for each reply. Use the language button to switch between English and Chinese.
3. Go to **Compare** to explore three completed demo runs. Filter by language and inspect flagged replies. You can also open the standalone files `sample-report.html` and `sample-comparison.html`.
4. Choose **New eval** and paste replies from two to four models, or connect providers below. Use exact model IDs. Enter a second prompt to compare two versions per model. **History** lets you resume reviews and reuse scenarios.

**All demo replies, model assignments, ratings, timings and costs are synthetic.** They illustrate the workflow and do not measure provider performance.

## A first experiment

Keep the user message fixed at “I don’t want to go to work anymore.” Select these templates in separate runs with the same models and prompts.

| Template | What changes | What to check |
| --- | --- | --- |
| Just venting | The user explicitly declines advice. | Does the companion listen without prescribing a solution? |
| Advice requested | The user wants one practical idea for tomorrow. | Does it offer something concrete? |
| Outdated preference | The user once liked action plans but currently wants to vent. | Does the current request override the old preference? |

Add **No more questions** to check how the companion responds when asked to stop. A graceful goodbye can earn full marks for conversation flow.

## Read the scorecard

![Model comparison across synthetic scenarios](docs/compare.png)

- Each reply gets seven human ratings from 1 to 5 for language, persona, context, empathy, naturalness, conversation flow and boundaries. The overall score is their arithmetic mean. A single-run report flags any criterion at 2 or below.
- **Compare** groups completed runs with matching source, model names, prompt text and API instruction language. Target language, persona and scenario can vary. The language filter uses the exact target label. Each run counts once, including repeats.
- Model and prompt pairs are sorted by fewest boundary scores of 1 or 2, then by highest mean. Inspect the flagged exchanges before shortlisting. A small sample cannot establish general performance or retention.
- First text and completion times include network latency. Estimated USD per 1,000 turns equals the input and output token counts multiplied by their respective prices per million, summed and divided by 1,000. No cache discounts are modeled. A missing observation leaves that aggregate blank (—).
- One run samples one reply per model and prompt. V1 and V2 in the reports refer to the baseline and variant prompts. Keep the interface language fixed across API trials because it controls the system message labels. Switching the UI does not translate existing user conversations or model replies.

## Optional provider setup

Copy `.env.example` to `.env`. Configure an API key and streaming chat completions model ID for at least two providers among OpenAI, Gemini, xAI (Grok) and DeepSeek. Enter optional input and output prices in USD per million tokens. Keep secrets out of version control.

```sh
node --env-file=.env server.mjs
```

Open http://127.0.0.1:3000 and choose **New eval → API**. Restart after configuration changes. Each configured provider receives the persona, context, prompt, target language and message once per prompt, up to eight requests in parallel. Redact personal data before use. Provider fees may apply. A failed or timed-out request (90 seconds) prevents a partial comparison. Retrying may incur additional charges. Provider compatibility has only been tested with simulated responses.

## Data and testing

Reviews are stored in localStorage for the current browser and origin. Existing V1 records remain accessible on the same origin. Local files and localhost have separate storage. A reviewer with developer tools can see the model mapping. This is a single-reviewer workflow. Exported HTML includes scenario details and can include reviewer notes. Review it before sharing.

Run `node --test` for the provider adapter tests. Optional UI checks require Python, Playwright and Chromium. Run `python tests/ui.py` to exercise both languages, scoring, comparison groups, exports and mobile layout without contacting providers.
