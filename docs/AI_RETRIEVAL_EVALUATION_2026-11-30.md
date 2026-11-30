# Dali retrieval calibration · 2026-11-30

Evaluation command: `npm run eval:ai-retrieval`

Data source: synthetic Turkish documents and queries embedded by the configured local Ollama BGE-M3 model. The user's Dali database, conversations, and personal index were not accessed.

## Dataset and method

- 36 synthetic documents; 41 queries (35 answerable, 6 no-answer).
- 27 calibration queries and 14 held-out queries.
- Ranking: semantic/lexical weighted score, top 4; optimize `0.55 * F1@4 + 0.35 * MRR@4 + 0.10 * hit-rate@4`.

## Results

| Setting | Semantic / lexical | Cutoff | Calibration objective | Holdout precision | Holdout recall | Holdout objective |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Previous baseline | 0.82 / 0.18 | 0.08 | 0.6485 | 0.2321 | 1.0000 | 0.6572 |
| Calibrated | 0.75 / 0.25 | 0.47 | 0.9780 | 0.8462 | 0.8462 | 0.8404 |

The calibrated configuration is in `src-tauri/src/ai_storage.rs`. This synthetic evaluation is a measured improvement over the previous values, but it is not a guarantee of relevance on every user's records. A larger independently labeled Turkish set remains useful.
