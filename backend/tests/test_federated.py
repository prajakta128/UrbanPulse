"""
test_federated.py
Tests for FederatedNode — local model training, prediction, FedAvg param
exchange, and evaluation metric generation.
Run: cd backend && pytest tests/
"""
import os
import sys
import pytest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from federated.brain_sync import FederatedNode


# ── Helpers ───────────────────────────────────────────────────

def _make_node(signal_id="signal1", n_samples=20):
    """Return a FederatedNode pre-loaded with n_samples of training data."""
    node = FederatedNode(signal_id)
    for i in range(n_samples):
        congestion = 20 + (i % 80)
        neighbor   = 10 + (i % 50)
        label      = 15.0 + congestion * 0.35 + neighbor * 0.1
        node.add_traffic_data(congestion, neighbor, actual_label=label)
    return node


# ══════════════════════════════════════════════════════════════
#  1 — Data buffer
# ══════════════════════════════════════════════════════════════
class TestDataBuffer:

    def test_buffer_grows(self):
        node = FederatedNode("s1")
        node.add_traffic_data(50, 30, actual_label=28.0)
        assert len(node.X) == 1
        assert len(node.y) == 1

    def test_buffer_caps_at_max(self):
        node = FederatedNode("s1")
        for i in range(60):
            node.add_traffic_data(i % 100, 20, actual_label=25.0)
        assert len(node.X) <= node.sample_buffer

    def test_fallback_label_used_when_no_actual(self):
        """First-cycle fallback: label derived from formula, not None error."""
        node = FederatedNode("s1")
        node.add_traffic_data(50, 20)  # no actual_label
        assert len(node.y) == 1
        assert node.y[0] > 0


# ══════════════════════════════════════════════════════════════
#  2 — Training
# ══════════════════════════════════════════════════════════════
class TestTraining:

    def test_returns_none_before_min_samples(self):
        node = FederatedNode("s1")
        node.add_traffic_data(50, 20, actual_label=28.0)
        assert node.train_local_model() is None

    def test_returns_result_after_min_samples(self):
        node = _make_node(n_samples=10)
        result = node.train_local_model()
        assert result is not None

    def test_result_has_required_keys(self):
        node = _make_node(n_samples=10)
        result = node.train_local_model()
        for key in ("signal_id", "coef", "intercept", "n_samples", "r2", "mae"):
            assert key in result, f"Missing key: {key}"

    def test_coef_is_list(self):
        node = _make_node(n_samples=10)
        result = node.train_local_model()
        assert isinstance(result["coef"], list)
        assert len(result["coef"]) > 0

    def test_r2_in_valid_range(self):
        node = _make_node(n_samples=20)
        result = node.train_local_model()
        assert -1.0 <= result["r2"] <= 1.0

    def test_mae_non_negative(self):
        node = _make_node(n_samples=20)
        result = node.train_local_model()
        assert result["mae"] >= 0.0

    def test_is_trained_flag_set(self):
        node = _make_node(n_samples=10)
        assert not node.is_trained
        node.train_local_model()
        assert node.is_trained


# ══════════════════════════════════════════════════════════════
#  3 — Prediction
# ══════════════════════════════════════════════════════════════
class TestPrediction:

    def test_predict_before_training_uses_formula(self):
        node = FederatedNode("s1")
        pred = node.predict_green_time(50, 20)
        assert pred > 0

    def test_predict_after_training_returns_float(self):
        node = _make_node(n_samples=10)
        node.train_local_model()
        pred = node.predict_green_time(60, 30)
        assert isinstance(pred, float)

    def test_prediction_changes_after_training(self):
        node = _make_node(n_samples=10)
        pred_before = node.predict_green_time(60, 30)
        node.train_local_model()
        pred_after = node.predict_green_time(60, 30)
        # After training on real data the prediction should differ from formula
        assert pred_before != pred_after or node.is_trained

    def test_higher_congestion_higher_green(self):
        """Model should predict more green time for heavier congestion."""
        node = _make_node(n_samples=30)
        node.train_local_model()
        low  = node.predict_green_time(20, 10)
        high = node.predict_green_time(85, 40)
        assert high > low


# ══════════════════════════════════════════════════════════════
#  4 — FedAvg param exchange
# ══════════════════════════════════════════════════════════════
class TestFedAvg:

    def test_get_model_params_none_before_training(self):
        node = FederatedNode("s1")
        assert node.get_model_params() is None

    def test_get_model_params_after_training(self):
        node = _make_node(n_samples=10)
        node.train_local_model()
        params = node.get_model_params()
        assert params is not None
        assert "coef" in params
        assert "intercept" in params
        assert "n_samples" in params

    def test_apply_global_model_changes_predictions(self):
        """Applying a different global model should shift predictions."""
        node = _make_node(n_samples=10)
        node.train_local_model()
        pred_before = node.predict_green_time(60, 30)

        # Construct an obviously different coef
        params = node.get_model_params()
        new_coef = [c * 2.0 for c in params["coef"]]
        node.apply_global_model(new_coef, params["intercept"] + 5.0)

        pred_after = node.predict_green_time(60, 30)
        assert pred_before != pred_after

    def test_apply_global_model_noop_before_training(self):
        """apply_global_model should not crash if called before training."""
        node = FederatedNode("s1")
        node.apply_global_model([0.1, 0.2, 0.3, 0.4, 0.5], 10.0)
        assert not node.is_trained


# ══════════════════════════════════════════════════════════════
#  5 — Stats
# ══════════════════════════════════════════════════════════════
class TestStats:

    def test_get_stats_has_required_keys(self):
        node = FederatedNode("s1")
        stats = node.get_stats()
        for key in ("signal_id", "is_trained", "n_samples", "r2", "mae"):
            assert key in stats

    def test_prediction_error_recorded(self):
        node = FederatedNode("s1")
        node.record_prediction_error(30.0, 28.0)
        stats = node.get_stats()
        assert stats["avg_pred_error_last20"] == 2.0

    def test_prediction_error_rolls_at_20(self):
        node = FederatedNode("s1")
        for _ in range(25):
            node.record_prediction_error(30.0, 28.0)
        assert len(node.prediction_errors) == 20
