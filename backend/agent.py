import sys
import io
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')

import os
import json
import time
import random
import hashlib
import threading
import requests
from flask import Flask, request, jsonify
from flask_cors import CORS
from typing import Any, Dict, List, Optional
from blockchain.aptos_chain import push_block

# ── Cross-process file lock (Windows + Linux/Mac) ────────────
_chain_lock = threading.Lock()

def _acquire_file_lock(lock_path: str):
    lf = open(lock_path, 'w')
    try:
        import msvcrt
        lf.seek(0)
        msvcrt.locking(lf.fileno(), msvcrt.LK_LOCK, 1)
    except (ImportError, OSError):
        try:
            import fcntl
            fcntl.flock(lf, fcntl.LOCK_EX)
        except Exception:
            pass
    return lf

def _release_file_lock(lf) -> None:
    try:
        import msvcrt
        lf.seek(0)
        msvcrt.locking(lf.fileno(), msvcrt.LK_UNLCK, 1)
    except (ImportError, OSError):
        try:
            import fcntl
            fcntl.flock(lf, fcntl.LOCK_UN)
        except Exception:
            pass
    lf.close()

CURRENT_DIR  = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = CURRENT_DIR
sys.path.insert(0, PROJECT_ROOT)

from federated.brain_sync import FederatedNode

# ── Load config ───────────────────────────────────────────────
def load_config() -> Dict[str, Any]:
    with open(os.path.join(PROJECT_ROOT, "config.json")) as f:
        return json.load(f)

# ── SIGNAL_ID from env or CLI arg ─────────────────────────────
SIGNAL_ID = os.getenv("SIGNAL_ID") or (sys.argv[1] if len(sys.argv) > 1 else "signal1")
config    = load_config()

if SIGNAL_ID not in config["signals"]["nodes"]:
    print(f"❌ Unknown SIGNAL_ID: {SIGNAL_ID}")
    sys.exit(1)

signal_cfg      = config["signals"]["nodes"][SIGNAL_ID]
PORT            = signal_cfg["port"]
COORDINATOR     = os.getenv("COORDINATOR_URL", f"http://localhost:{config['coordinator']['port']}")
MAIN_URL        = f"{COORDINATOR}/update"
BLOCKCHAIN_FILE = os.path.join(PROJECT_ROOT, config["blockchain"]["file"])
LOCK_PATH       = BLOCKCHAIN_FILE + ".lock"
MAX_BLOCKS      = config["blockchain"].get("max_blocks", 500)
# Fix 3: Load secret from env var first, config.json as fallback
API_SECRET = (
    os.environ.get("URBANPULSE_SECRET")
    or config.get("security", {}).get("api_secret", "")
)
MAX_CARS = config["simulation"].get("max_simulated_cars_per_cycle", 100)

# ── Task 14: District profile for this node ───────────────────
DISTRICT        = signal_cfg.get("district", "midtown")
DISTRICT_CFG    = config.get("district_profiles", {}).get(DISTRICT, {})
CONG_BIAS       = DISTRICT_CFG.get("peak_congestion_bias", 1.0)
CROSS_DISTRICT  = DISTRICT_CFG.get("cross_district_signaling", True)
DISTRICT_MIN_G  = DISTRICT_CFG.get("min_green_override", None)

# ── Auth header for all coordinator calls ─────────────────────
def auth_headers() -> Dict[str, str]:
    return {"X-API-Key": API_SECRET, "Content-Type": "application/json"}

# ── Blockchain helpers (with file lock + pruning) ─────────────
def calc_hash(block: Dict[str, Any]) -> str:
    return hashlib.sha256(json.dumps(block, sort_keys=True).encode()).hexdigest()

def load_chain_safe() -> List[Dict[str, Any]]:
    if not os.path.exists(BLOCKCHAIN_FILE):
        return []
    try:
        with open(BLOCKCHAIN_FILE, "r") as f:
            content = f.read().strip()
        if not content:
            return []
        return json.loads(content)
    except (json.JSONDecodeError, IOError):
        return []

def save_chain_safe(chain: List[Dict[str, Any]]) -> None:
    """Write chain atomically: write to .tmp then rename."""
    tmp = BLOCKCHAIN_FILE + ".tmp"
    with open(tmp, "w") as f:
        json.dump(chain, f, indent=2)
    os.replace(tmp, BLOCKCHAIN_FILE)

def archive_old_blocks(chain: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Archive oldest half of chain to a dated file when over MAX_BLOCKS."""
    half = len(chain) // 2
    archive_name = BLOCKCHAIN_FILE.replace(
        ".json", f"_archive_{int(time.time())}.json"
    )
    try:
        with open(archive_name, "w") as f:
            json.dump(chain[:half], f, indent=2)
        print(f"📦 Archived {half} blocks → {os.path.basename(archive_name)}")
    except Exception as e:
        print(f"⚠ Archive failed: {e}")
    return chain[half:]  # keep only the newer half

def add_block(car_count: int, green_time: float) -> None:
    """Thread-safe + process-safe block addition with size cap."""
    with _chain_lock:
        lf = _acquire_file_lock(LOCK_PATH)
        try:
            chain = load_chain_safe()
            # Prune if over limit
            if len(chain) >= MAX_BLOCKS:
                chain = archive_old_blocks(chain)
            prev  = chain[-1]["current_hash"] if chain else "0"
            block = {
                "signal_id":     SIGNAL_ID,
                "car_count":     car_count,
                "green_time":    green_time,
                "timestamp":     time.time(),
                "previous_hash": prev
            }
            block["current_hash"] = calc_hash(block)
            chain.append(block)
            save_chain_safe(chain)
            # ── Aptos Blockchain Push ──────────────────────────
            try:
                tx = push_block(str(len(chain)), block)
                print(f"Aptos TX: {tx}")
            except Exception as e:
                print(f"⚠️  Aptos skipped: {e}")
        finally:
            _release_file_lock(lf)

# ── Flask app ─────────────────────────────────────────────────
app = Flask(__name__)
CORS(app)

neighbor_congestion_live = 0

@app.route("/swarm_update", methods=["POST"])
def receive_swarm():
    # FIX 3: Validate auth token on incoming swarm messages
    if API_SECRET and request.headers.get("X-API-Key") != API_SECRET:
        return jsonify({"error": "unauthorized"}), 401
    global neighbor_congestion_live
    neighbor_congestion_live = request.json.get("congestion", 0)
    return jsonify({"status": "received"})

@app.route("/health")
def health():
    return jsonify({"signal_id": SIGNAL_ID, "port": PORT, "status": "running"})

# ── Main signal loop ──────────────────────────────────────────
def run_signal() -> None:
    global neighbor_congestion_live

    federated_node = FederatedNode(SIGNAL_ID, config)

    sig_defaults = config["signals"]["default_settings"]
    swarm_cfg    = config["swarm_settings"]

    min_green       = DISTRICT_MIN_G if DISTRICT_MIN_G else sig_defaults["min_green_time"]
    max_green       = sig_defaults["max_green_time"]
    decision_int    = swarm_cfg["decision_interval_seconds"]
    neighbor_weight = swarm_cfg["neighbor_influence_weight"]
    max_adj         = swarm_cfg["max_neighbor_adjustment_seconds"]

    # Fix 2: How often to poll coordinator for live config overrides (every N cycles)
    CONFIG_POLL_EVERY = 10

    local_data = {
        "cycle_count":        0,
        "prev_green_time":    30,
        "current_congestion": 0,
    }

    print(f"🚦 {SIGNAL_ID.upper()} ready on port {PORT}")

    while True:
        try:
            # Fix 2: Poll coordinator for live config overrides every N cycles
            if local_data["cycle_count"] % CONFIG_POLL_EVERY == 0 and local_data["cycle_count"] > 0:
                try:
                    cfg_resp = requests.get(
                        f"{COORDINATOR}/api/config_public",
                        headers={"X-API-Key": API_SECRET},
                        timeout=1
                    )
                    live_sw = cfg_resp.json().get("swarm_settings", {})
                    if live_sw:
                        new_di  = live_sw.get("decision_interval_seconds", decision_int)
                        new_nw  = live_sw.get("neighbor_influence_weight", neighbor_weight)
                        new_ma  = live_sw.get("max_neighbor_adjustment_seconds", max_adj)
                        if (new_di, new_nw, new_ma) != (decision_int, neighbor_weight, max_adj):
                            decision_int    = new_di
                            neighbor_weight = new_nw
                            max_adj         = new_ma
                            print(f"  ⚙ {SIGNAL_ID}: config updated — interval={decision_int}s, neighbor_w={neighbor_weight}, max_adj={max_adj}s")
                except Exception:
                    pass

            # ── TASK 11: Check if this node is on an active emergency corridor ──
            emergency_override = False
            try:
                er = requests.get(
                    f"{COORDINATOR}/agent_emergency_status/{SIGNAL_ID}",
                    headers={"X-API-Key": API_SECRET},
                    timeout=0.5
                )
                status = er.json()
                if status.get("active") and time.time() < status.get("expires_at", 0):
                    emergency_override = True
            except Exception:
                pass

            # If emergency active on this node: force maximum green, skip normal logic
            if emergency_override:
                final_green = max_green
                car_count   = local_data.get("car_count_last", 50)
                congestion  = local_data["current_congestion"]
                try:
                    requests.post(MAIN_URL, json={
                        "signal_id":        SIGNAL_ID,
                        "car_count":        car_count,
                        "congestion_level": congestion,
                        "green_time":       round(final_green, 2),
                        "label":            signal_cfg["label"],
                        "location":         signal_cfg["location"]
                    }, headers=auth_headers(), timeout=1)
                except Exception:
                    pass
                time.sleep(decision_int)
                continue

            weights = [3,3,3,2,2,2,2,1,1,1]
            bands   = [(10,25),(25,40),(40,55),(55,65),(65,75),(75,85),(85,90),(90,95),(95,98),(98,100)]
            band       = random.choices(bands, weights=weights)[0]
            congestion = random.randint(band[0], band[1])
            congestion = int(min(100, congestion * CONG_BIAS))
            car_count  = round(congestion * MAX_CARS / 100)

            neighbor_avg = neighbor_congestion_live

            prev_congestion = local_data["current_congestion"]
            delta = congestion - prev_congestion
            actual_label = max(min_green, min(
                max_green,
                local_data["prev_green_time"] + (delta * 0.3)
            )) if local_data["cycle_count"] > 0 else None
            federated_node.add_traffic_data(congestion, neighbor_avg, actual_label)

            predicted   = federated_node.predict_green_time(congestion, neighbor_avg)
            adj         = min(neighbor_avg * neighbor_weight, max_adj)
            final_green = max(min_green, min(max_green, predicted + adj))

            all_neighbors = config["signals"]["nodes"][SIGNAL_ID]["neighbors"]
            if CROSS_DISTRICT:
                neighbors = all_neighbors
            else:
                neighbors = [
                    nb for nb in all_neighbors
                    if config["signals"]["nodes"].get(nb, {}).get("district") == DISTRICT
                ]
            for nb in neighbors:
                nb_port = config["signals"]["nodes"][nb]["port"]
                try:
                    requests.post(
                        f"http://localhost:{nb_port}/swarm_update",
                        json={"signal_id": SIGNAL_ID, "congestion": congestion},
                        headers=auth_headers(),
                        timeout=1
                    )
                except Exception:
                    pass

            try:
                requests.post(MAIN_URL, json={
                    "signal_id":        SIGNAL_ID,
                    "car_count":        car_count,
                    "congestion_level": congestion,
                    "green_time":       round(final_green, 2),
                    "label":            signal_cfg["label"],
                    "location":         signal_cfg["location"]
                }, headers=auth_headers(), timeout=1)
            except Exception:
                pass

            # Blockchain — safe write with pruning
            if config["blockchain"]["enabled"]:
                add_block(car_count, round(final_green, 2))

            local_data["current_congestion"] = congestion
            local_data["prev_green_time"]    = round(final_green, 2)
            local_data["car_count_last"]     = car_count
            local_data["cycle_count"]       += 1

            sync_every = config["federated_learning"]["sync_interval_cycles"]
            result = federated_node.train_local_model()

            if result:
                try:
                    requests.post(
                        f"{COORDINATOR}/federated_update",
                        json={
                            "signal_id": SIGNAL_ID,
                            "n_samples": result.get("n_samples", 0),
                            "is_trained": True,
                            "r2":        result.get("r2", 0),
                            "mae":       result.get("mae", 0),
                            "avg_pred_error_last20": federated_node.get_stats().get("avg_pred_error_last20"),
                        },
                        headers=auth_headers(),
                        timeout=1
                    )
                except Exception:
                    pass

                if local_data["cycle_count"] % sync_every == 0:
                    params = federated_node.get_model_params()
                    if params:
                        try:
                            requests.post(
                                f"{COORDINATOR}/federated_update",
                                json={
                                    "signal_id": SIGNAL_ID,
                                    "coef":      params["coef"],
                                    "intercept": params["intercept"],
                                    "n_samples": params["n_samples"],
                                    "r2":        result.get("r2", 0),
                                    "mae":       result.get("mae", 0),
                                },
                                headers=auth_headers(),
                                timeout=1
                            )
                            resp = requests.get(
                                f"{COORDINATOR}/federated_sync",
                                headers={"X-API-Key": API_SECRET},
                                timeout=1
                            )
                            resp_data = resp.json()
                            global_coef      = resp_data.get("global_coef")
                            global_intercept = resp_data.get("global_intercept")
                            if global_coef is not None and global_intercept is not None:
                                federated_node.apply_global_model(global_coef, global_intercept)
                                print(f"  🔗 {SIGNAL_ID}: FedAvg applied — R²={result.get('r2',0):.3f} MAE={result.get('mae',0):.2f}s")
                        except Exception:
                            pass

            federated_node.record_prediction_error(final_green, local_data["prev_green_time"])

        except Exception as e:
            print(f"⚠ {SIGNAL_ID} loop error: {e}")

        time.sleep(decision_int)


if __name__ == "__main__":
    threading.Thread(target=run_signal, daemon=True).start()
    app.run(port=PORT)
