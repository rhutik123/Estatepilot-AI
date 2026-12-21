# ADR-001: Self-hosted local models with cloud application deployment

- **Status:** Accepted
- **Decision:** Use Ollama as the initial local development inference runtime. Keep model inference behind provider interfaces and deploy a private model-serving service separately in cloud.
- **Reason:** User selected local models and cloud deployment. Separation keeps business APIs portable and allows model/runtime replacement.
- **Trade-off:** Cloud inference needs suitable CPU/GPU/RAM and introduces hosting cost/operations. A small local model may be slower or less capable than hosted frontier models. Validate with a benchmark before production.
- **Security:** Do not expose the inference endpoint publicly. API/worker access it over a private network only.
