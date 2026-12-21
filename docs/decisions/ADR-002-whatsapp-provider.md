# ADR-002: Simulator first, official WhatsApp Cloud API later

- **Status:** Accepted
- **Decision:** Implement a provider interface with a simulator and official Meta WhatsApp Cloud API adapter.
- **Reason:** Business workflows can be built and tested before company WhatsApp credentials and setup are available.
- **Trade-off:** Simulator events do not prove production WhatsApp delivery. Real send/receive, templates and webhook handling must be separately tested with an authorized business account.
- **Security/compliance:** Never use unofficial WhatsApp Web automation. Require recorded customer consent/eligibility, approved templates where applicable, verified webhooks and a clear opt-out mechanism.
