# Phase 22 — Privacy, Retention and Scale Benchmark

Synthetic benchmark executed via `experiments/scale_bench.py` against a disposable `pgvector/pgvector:pg17` container and `redis:7-alpine` (with indexes from migration `e02200000001`).

Dataset: **5,000 leads**, **10,000 tasks**, **5,000 interactions**, **500 units** (1 warmup + 10 timed requests per endpoint, single client, loopback Docker).

| Endpoint | p50 (ms) | p95 (ms) | Mean (ms) |
|---|---:|---:|---:|
| `browse_leads_page` | 40.8 | 47.5 | 40.5 |
| `browse_leads_search` | 57.6 | 89.2 | 63.6 |
| `tasks_overdue` | 25.1 | 27.6 | 25.7 |
| `overview_live` | 38.3 | 83.5 | 48.6 |
| `report_30d` | 111.2 | 230.0 | 134.4 |
| `report_365d` | 256.9 | 828.1 | 327.8 |
| `audit_search` | 16.2 | 18.3 | 16.4 |

## Observations & caveats

- Interactive list, task, live overview, and audit queries all stayed under **90 ms p95** at 5k leads / 10k tasks.
- The 365-day aggregate sales report is the heaviest endpoint (~257 ms p50 / ~828 ms p95) due to multi-table aggregation and bucketing; consider response caching or materialized daily rollups if datasets grow past 50k+ leads.
- This is a single-client synthetic loopback check, **not** a sustained multi-user concurrency load test or cloud latency estimate.
