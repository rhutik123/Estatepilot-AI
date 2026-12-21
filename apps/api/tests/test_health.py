from estatepilot.main import app
from fastapi.testclient import TestClient

client = TestClient(app)


def test_health_endpoint_returns_ok() -> None:
    response = client.get("/api/v1/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok", "service": "estatepilot-api"}


def test_safety():
    from estatepilot.guard import allowed, windows

    path = "/api/v1/login"
    original = windows[path].copy()
    windows[path].clear()
    try:
        assert all(allowed(path, 0) for _ in range(30))
        assert not allowed(path, 10)
        assert allowed(path, 60)
    finally:
        windows[path] = original
    assert client.get("/api/v1/health", headers={"host": "external.invalid"}).status_code == 400
    assert client.post("/api/v1/logout", headers={"content-length": "6000000"}).status_code == 413
    assert client.get("/api/v1/health").headers["x-request-id"]
