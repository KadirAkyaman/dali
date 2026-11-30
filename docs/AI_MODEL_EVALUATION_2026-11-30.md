# Local model comparison · 2026-11-30

Command: `npm run eval:ai-models`

The evaluation used five synthetic Turkish prompts covering a relative date, monthly recurrence, partial client payment, one-time income, and an underspecified payment request. It called the local Ollama endpoint directly and did not access Dali storage, conversations, memories, or the personal retrieval index. Model output was checked for valid JSON and exact action/date/amount/currency/period fields; task titles were checked for the requested phrase, case-insensitively.

| Model | Scenarios passed | Average response time |
| --- | ---: | ---: |
| `qwen3.5:4b` | 4/5 (80%) | 15.9 s |
| `qwen3.5:9b-q4_K_M` | 5/5 (100%) | 14.7 s |

The 4B model interpreted “yarından sonraki gün” from 30 November as 1 December rather than 2 December. The 9B model returned the expected date and all other fields. These are single-run, five-case results, not a broad quality guarantee; timings include local model runtime and GPU/load variation. The app should continue validating tool schemas, checking listed entity IDs, using deterministic date/finance logic where available, and requiring confirmation before writes. Do not treat this sample as sufficient evidence to remove those protections or permanently gate a model.
