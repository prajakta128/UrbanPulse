import numpy as np
from sklearn.linear_model import Ridge
from sklearn.preprocessing import PolynomialFeatures
from sklearn.pipeline import Pipeline
from typing import Optional, Dict, List, Any


class FederatedNode:
    """
    Local ML node for each traffic signal agent.

    Uses Ridge regression with polynomial features so the model can learn
    non-linear congestion-to-green-time relationships that a simple linear
    formula cannot capture.

    Federated learning uses real FedAvg: the coordinator averages the actual
    model coefficients (coef_ and intercept_) across all agents, then
    broadcasts the merged global model back — not just a scalar weight.
    """

    def __init__(self, signal_id: str, config: Optional[Dict] = None) -> None:
        self.signal_id = signal_id

        cfg = (config or {}).get("federated_learning", {})
        self.base_green      = cfg.get("base_green", 10)
        self.local_weight    = cfg.get("local_weight", 0.4)
        self.neighbor_weight = cfg.get("neighbor_weight", 0.2)
        self.sample_buffer   = cfg.get("sample_buffer", 50)
        self.min_samples     = cfg.get("min_train_samples", 3)

        # Pipeline: polynomial features (degree 2) -> Ridge regression
        self.model = Pipeline([
            ("poly", PolynomialFeatures(degree=2, include_bias=False)),
            ("ridge", Ridge(alpha=1.0)),
        ])
        self.X: List[List[float]] = []
        self.y: List[float] = []
        self.is_trained = False

        # Evaluation metrics
        self.last_r2: float = 0.0
        self.last_mae: float = 0.0
        self.prediction_errors: List[float] = []

    def add_traffic_data(
        self,
        congestion: float,
        neighbor_congestion: float,
        actual_label: Optional[float] = None,
    ) -> None:
        if actual_label is not None:
            label = actual_label
        else:
            label = (
                self.base_green
                + congestion * self.local_weight
                + neighbor_congestion * self.neighbor_weight
            )
        self.X.append([congestion, neighbor_congestion])
        self.y.append(label)
        if len(self.X) > self.sample_buffer:
            self.X.pop(0)
            self.y.pop(0)

    def train_local_model(self) -> Optional[Dict[str, Any]]:
        """
        Train and return full serialised model params for FedAvg aggregation.
        Returns None if not enough samples yet.
        """
        if len(self.X) < self.min_samples:
            return None
        X_arr = np.array(self.X)
        y_arr = np.array(self.y)
        self.model.fit(X_arr, y_arr)
        self.is_trained = True

        y_pred = self.model.predict(X_arr)
        ss_res = float(np.sum((y_arr - y_pred) ** 2))
        ss_tot = float(np.sum((y_arr - y_arr.mean()) ** 2))
        self.last_r2  = round(1 - ss_res / ss_tot if ss_tot > 0 else 0.0, 4)
        self.last_mae = round(float(np.mean(np.abs(y_arr - y_pred))), 3)

        ridge = self.model.named_steps["ridge"]
        return {
            "signal_id": self.signal_id,
            "coef":      ridge.coef_.tolist(),
            "intercept": float(ridge.intercept_),
            "n_samples": len(self.X),
            "r2":        self.last_r2,
            "mae":       self.last_mae,
        }

    def predict_green_time(self, congestion: float, neighbor_congestion: float) -> float:
        if not self.is_trained:
            base = (
                self.base_green
                + congestion * self.local_weight
                + neighbor_congestion * self.neighbor_weight
            )
            return float(round(base, 2))
        prediction = self.model.predict([[congestion, neighbor_congestion]])[0]
        return float(round(prediction, 2))

    def record_prediction_error(self, predicted: float, actual: float) -> None:
        self.prediction_errors.append(abs(predicted - actual))
        if len(self.prediction_errors) > 20:
            self.prediction_errors.pop(0)

    def get_model_params(self) -> Optional[Dict[str, Any]]:
        if not self.is_trained:
            return None
        ridge = self.model.named_steps["ridge"]
        return {
            "coef":      ridge.coef_.tolist(),
            "intercept": float(ridge.intercept_),
            "n_samples": len(self.X),
        }

    def apply_global_model(self, coef: List[float], intercept: float) -> None:
        """Apply FedAvg-merged global model weights from coordinator."""
        if not self.is_trained:
            return
        ridge = self.model.named_steps["ridge"]
        ridge.coef_      = np.array(coef)
        ridge.intercept_ = float(intercept)

    def get_stats(self) -> Dict[str, Any]:
        avg_err = (
            round(float(np.mean(self.prediction_errors)), 2)
            if self.prediction_errors else None
        )
        return {
            "signal_id":             self.signal_id,
            "is_trained":            self.is_trained,
            "n_samples":             len(self.X),
            "r2":                    self.last_r2,
            "mae":                   self.last_mae,
            "avg_pred_error_last20": avg_err,
        }

    def calculate_local_weight(self) -> float:
        if not self.is_trained:
            return 1.0
        return round(min(len(self.X) / 10.0, 1.0), 3)

    def apply_global_weight(self, weight: float) -> None:
        pass

    def federated_sync(self, all_weights: List[float]) -> float:
        if not all_weights:
            return 1.0
        return round(sum(all_weights) / len(all_weights), 3)
