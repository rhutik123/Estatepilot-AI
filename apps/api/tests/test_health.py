from estatepilot.main import app
from fastapi.testclient import TestClient

client = TestClient(app)


def test_health_endpoint_returns_ok() -> None:
    response = client.get("/api/v1/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok", "service": "estatepilot-api"}


def test_safety():
    from estatepilot.db import Settings
    from estatepilot.guard import allowed, scoped_windows, windows

    path = "/api/v1/login"
    original = windows[path].copy()
    windows[path].clear()
    scoped_windows.clear()
    try:
        assert all(allowed(path, 0) for _ in range(30))
        assert not allowed(path, 10)
        assert allowed(path, 60)
        # Per-client buckets isolate rate limits across distinct callers.
        assert all(allowed(path, 0, "10.0.0.1") for _ in range(30))
        assert not allowed(path, 10, "10.0.0.1")
        assert allowed(path, 10, "10.0.0.2")
    finally:
        windows[path] = original
        scoped_windows.clear()
    assert Settings(database_url="sqlite://", allowed_hosts="app.example, api.example").hosts() == [
        "app.example",
        "api.example",
    ]
    assert client.get("/api/v1/health", headers={"host": "external.invalid"}).status_code == 400
    assert client.post("/api/v1/logout", headers={"content-length": "6000000"}).status_code == 413
    res = client.get("/api/v1/health")
    assert res.headers["x-request-id"]
    assert res.headers["x-content-type-options"] == "nosniff"
    assert res.headers["x-frame-options"] == "DENY"
    assert res.headers["referrer-policy"] == "strict-origin-when-cross-origin"
    assert "frame-ancestors 'none'" in res.headers["content-security-policy"]


def test_readiness_endpoint_reports_dependency_checks(monkeypatch) -> None:
    import estatepilot.main as main_module

    monkeypatch.setattr(
        main_module,
        "_check_readiness",
        lambda: (200, {"status": "ready", "service": "estatepilot-api", "checks": {"database": "ok", "redis": "ok"}}),
    )
    ok = client.get("/api/v1/ready")
    assert ok.status_code == 200
    assert ok.json()["status"] == "ready"

    monkeypatch.setattr(
        main_module,
        "_check_readiness",
        lambda: (503, {"status": "not_ready", "service": "estatepilot-api", "checks": {"database": "error", "redis": "ok"}}),
    )
    fail = client.get("/api/v1/ready")
    assert fail.status_code == 503
    assert fail.json()["checks"]["database"] == "error"
