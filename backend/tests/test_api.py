"""
test_api.py
Task 13 — Tests for Flask API endpoints (metrics shape, history, signals).
Run: cd backend && pytest tests/
"""
import os
import sys
import json
import time
import tempfile
import threading

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

import pytest


# ── Patch config and paths before importing main ──────────────
@pytest.fixture(scope="module")
def client(tmp_path_factory):
    """
    Create a test Flask client with a temp DB and blockchain path.
    Patches PROJECT_ROOT so SQLite and chain files go to a temp dir.
    """
    import importlib
    import main as m

    tmp = str(tmp_path_factory.mktemp("data"))

    # Redirect file paths to temp dir
    m.DB_PATH         = os.path.join(tmp, "test_history.db")
    m.BLOCKCHAIN_FILE = os.path.join(tmp, "test_chain.json")
    m.init_db()

    # Clear in-memory state
    m.signals_state.clear()
    m.global_stats.update({"total_cars": 0, "average_green_time": 0, "most_congested": None})

    # Patch API_SECRET to a known test value so tests are config-independent
    _original_secret = m.API_SECRET
    m.API_SECRET = "test-secret-fixture"
    m.app.config["TESTING"] = True
    with m.app.test_client() as c:
        yield c
    m.API_SECRET = _original_secret


AUTH = {"X-API-Key": "test-secret-fixture"}


# ══════════════════════════════════════════════════════════════
#  1 — /api/metrics response shape
# ══════════════════════════════════════════════════════════════
class TestMetricsShape:

    def test_metrics_returns_200(self, client):
        r = client.get("/api/metrics")
        assert r.status_code == 200

    def test_metrics_has_required_keys(self, client):
        data = client.get("/api/metrics").get_json()
        for key in ("wait", "congestion", "throughput", "emergency"):
            assert key in data, f"Missing key: {key}"

    def test_metrics_has_swarm_fixed_ai(self, client):
        data = client.get("/api/metrics").get_json()
        for section in ("wait", "congestion", "throughput", "emergency"):
            for field in ("swarm", "fixed", "ai"):
                assert field in data[section], \
                    f"data['{section}'] missing field '{field}'"

    def test_metrics_has_bars(self, client):
        data = client.get("/api/metrics").get_json()
        assert "bars" in data or data["wait"]["swarm"] is None, \
            "Live metrics must include bars section"

    def test_metrics_fixed_wait_is_68s(self, client):
        data = client.get("/api/metrics").get_json()
        assert data["wait"]["fixed"] == "68s", \
            "Fixed Cycle baseline must always be 68s"

    def test_metrics_ai_wait_is_41s(self, client):
        data = client.get("/api/metrics").get_json()
        assert data["wait"]["ai"] == "41s", \
            "Conv. AI baseline must always be 41s"

    def test_metrics_live_with_signals(self, client):
        """POST a signal update then check metrics returns live swarm values."""
        import main as m
        # Inject a signal directly into state
        m.signals_state["signal1"] = {
            "signal_id": "signal1", "label": "N-01", "location": "test",
            "car_count": 50, "green_time": 35.0, "congestion_level": 55,
            "last_update": "12:00:00", "phase": "AMBER"
        }
        m.recalc_stats()
        data = client.get("/api/metrics").get_json()
        assert data["wait"]["swarm"] is not None, \
            "swarm wait must be non-null when signals are active"
        assert "s" in str(data["wait"]["swarm"]), \
            "swarm wait must include seconds unit"
        m.signals_state.clear()


# ══════════════════════════════════════════════════════════════
#  2 — /update endpoint
# ══════════════════════════════════════════════════════════════
class TestUpdateEndpoint:

    def test_missing_auth_returns_401(self, client):
        r = client.post("/update", json={"signal_id": "signal1"})
        assert r.status_code == 401

    def test_missing_signal_id_returns_400(self, client):
        r = client.post("/update", json={}, headers=AUTH)
        assert r.status_code == 400

    def test_valid_update_returns_ok(self, client):
        payload = {
            "signal_id":        "signal1",
            "car_count":        40,
            "congestion_level": 45,
            "green_time":       28.0,
            "label":            "N-01",
            "location":         "Main St & 1st Ave"
        }
        r = client.post("/update", json=payload, headers=AUTH)
        assert r.status_code == 200
        assert r.get_json()["status"] == "ok"

    def test_update_stores_in_state(self, client):
        import main as m
        m.signals_state.clear()
        payload = {
            "signal_id": "signal2", "car_count": 30,
            "congestion_level": 35, "green_time": 25.0,
            "label": "N-02", "location": "Main St & 3rd Ave"
        }
        client.post("/update", json=payload, headers=AUTH)
        assert "signal2" in m.signals_state
        assert m.signals_state["signal2"]["car_count"] == 30

    def test_update_assigns_correct_phase_green(self, client):
        import main as m
        client.post("/update", json={
            "signal_id": "signal3", "car_count": 20,
            "congestion_level": 20, "green_time": 40.0,
            "label": "N-03", "location": "x"
        }, headers=AUTH)
        assert m.signals_state["signal3"]["phase"] == "GREEN"

    def test_update_assigns_correct_phase_red(self, client):
        import main as m
        client.post("/update", json={
            "signal_id": "signal4", "car_count": 80,
            "congestion_level": 85, "green_time": 55.0,
            "label": "N-04", "location": "x"
        }, headers=AUTH)
        assert m.signals_state["signal4"]["phase"] == "RED"

    def test_paused_node_returns_paused(self, client):
        import main as m
        m.paused_nodes.add("signal5")
        r = client.post("/update", json={
            "signal_id": "signal5", "car_count": 10,
            "congestion_level": 10, "green_time": 20.0,
            "label": "N-05", "location": "x"
        }, headers=AUTH)
        assert r.get_json()["status"] == "paused"
        m.paused_nodes.discard("signal5")


# ══════════════════════════════════════════════════════════════
#  3 — /api/history (SQLite)
# ══════════════════════════════════════════════════════════════
class TestHistoryEndpoint:

    def test_history_returns_200(self, client):
        r = client.get("/api/history")
        assert r.status_code == 200

    def test_history_returns_dict(self, client):
        data = client.get("/api/history").get_json()
        assert isinstance(data, dict)

    def test_history_persists_after_insert(self, client):
        import main as m
        m.db_insert("signal1", "10:00:00", 45, 30.0)
        time.sleep(0.05)  # give thread time to write
        data = client.get("/api/history").get_json()
        # signal1 should appear in history
        assert "signal1" in data
        assert len(data["signal1"]) >= 1

    def test_history_row_has_correct_keys(self, client):
        import main as m
        m.db_insert("signal1", "10:01:00", 50, 32.0)
        time.sleep(0.05)
        data = client.get("/api/history").get_json()
        row = data["signal1"][-1]
        for key in ("t", "cars", "green_time"):
            assert key in row, f"History row missing key: {key}"


# ══════════════════════════════════════════════════════════════
#  4 — Admin endpoints
# ══════════════════════════════════════════════════════════════
class TestAdminEndpoints:

    def test_get_admin_config_200(self, client):
        r = client.get("/api/admin/config")
        assert r.status_code == 200

    def test_post_admin_config_requires_auth(self, client):
        r = client.post("/api/admin/config", json={"neighbor_influence_weight": 0.3})
        assert r.status_code == 401

    def test_post_admin_config_updates_overrides(self, client):
        import main as m
        m.config_overrides.clear()
        r = client.post("/api/admin/config",
                        json={"neighbor_influence_weight": 0.25},
                        headers=AUTH)
        assert r.status_code == 200
        assert m.config_overrides.get("neighbor_influence_weight") == 0.25

    def test_pause_resume_node(self, client):
        import main as m
        m.paused_nodes.discard("signal1")

        r = client.post("/api/admin/pause/signal1", headers=AUTH)
        assert r.status_code == 200
        assert "signal1" in m.paused_nodes

        r = client.post("/api/admin/resume/signal1", headers=AUTH)
        assert r.status_code == 200
        assert "signal1" not in m.paused_nodes

    def test_pause_unknown_node_returns_404(self, client):
        r = client.post("/api/admin/pause/signal_unknown", headers=AUTH)
        assert r.status_code == 404
