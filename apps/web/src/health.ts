export async function checkHealth(request = fetch) {
  try {
    const response = await request("/api/v1/health", {
      signal: AbortSignal.timeout(4000),
    });
    const data = await response.json();
    return (
      response.ok && data?.status === "ok" && data.service === "estatepilot-api"
    );
  } catch {
    return false;
  }
}
