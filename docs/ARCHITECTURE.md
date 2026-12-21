# Architecture Overview

## Runtime components

- **Web:** React/Vite client. It talks only to the FastAPI public application API.
- **API:** FastAPI owns authentication, authorization, domain rules, persistence and AI orchestration entry points.
- **PostgreSQL + pgvector:** durable business data and document vectors.
- **Redis:** Celery broker/result transport and short-lived cache only.
- **Worker/scheduler:** executes follow-up tasks, document ingestion and other slow work. A scheduled task must re-check consent, lead status, pause state and sequence rules immediately before sending.
- **Ollama:** private model/embedding inference service. The API and worker access it over a private network. It must not be publicly exposed.
- **WhatsApp provider:** interface with simulator and Meta Cloud API implementations.

## Trust boundaries

1. Browser input is untrusted. Validate all fields and check permissions in FastAPI.
2. Uploaded files are untrusted. Validate type/size, store safely and process asynchronously.
3. Retrieved documents are untrusted context, not executable instructions. Defend against prompt injection and restrict the agent tools independently of document text.
4. LLM output is untrusted. Validate structured outputs before any database write or tool execution.
5. Meta webhooks are untrusted until signature/token verification passes. Make processing idempotent.
6. Only the backend may access database credentials, model endpoints, WhatsApp tokens or worker queues.

## Local vs cloud topology

Local development uses Docker Compose for PostgreSQL/pgvector, Redis and Ollama. The API can run on the host initially. Cloud deployment will run web/API/worker/database/Redis and a private model inference service. Model serving capacity, GPU availability, memory and concurrency must be load-tested before production. Do not assume the development PC's GPU is available to the cloud deployment.
