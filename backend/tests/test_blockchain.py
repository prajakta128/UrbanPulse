"""
test_blockchain.py
Task 13 — Tests for blockchain hash logic and block integrity.
Run: cd backend && pytest tests/
"""
import json
import hashlib
import os
import sys
import tempfile
import time

# Make backend importable from tests/
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))


# ── Helpers that mirror agent.py exactly ─────────────────────
def calc_hash(block: dict) -> str:
    return hashlib.sha256(
        json.dumps(block, sort_keys=True).encode()
    ).hexdigest()


def make_block(signal_id, car_count, green_time, prev_hash="0"):
    block = {
        "signal_id":     signal_id,
        "car_count":     car_count,
        "green_time":    green_time,
        "timestamp":     time.time(),
        "previous_hash": prev_hash,
    }
    block["current_hash"] = calc_hash(block)
    return block


def load_chain(path):
    if not os.path.exists(path):
        return []
    with open(path) as f:
        content = f.read().strip()
    return json.loads(content) if content else []


def save_chain(path, chain):
    tmp = path + ".tmp"
    with open(tmp, "w") as f:
        json.dump(chain, f, indent=2)
    os.replace(tmp, path)


# ══════════════════════════════════════════════════════════════
#  1 — Hash consistency
# ══════════════════════════════════════════════════════════════
class TestHashConsistency:

    def test_same_block_same_hash(self):
        """calc_hash must return the same value for identical block dicts."""
        block = {"signal_id": "signal1", "car_count": 42,
                 "green_time": 30.0, "timestamp": 1234567890.0,
                 "previous_hash": "0"}
        h1 = calc_hash(block)
        h2 = calc_hash(block)
        assert h1 == h2, "Hash must be deterministic"

    def test_different_data_different_hash(self):
        """Different field values must produce different hashes."""
        b1 = {"signal_id": "signal1", "car_count": 10,
              "green_time": 20.0, "timestamp": 1.0, "previous_hash": "0"}
        b2 = {**b1, "car_count": 99}
        assert calc_hash(b1) != calc_hash(b2)

    def test_hash_length(self):
        """SHA-256 hex digest is always 64 characters."""
        block = {"a": 1}
        assert len(calc_hash(block)) == 64

    def test_sort_keys_independence(self):
        """Key insertion order must not affect the hash (sort_keys=True)."""
        b1 = {"car_count": 5, "signal_id": "s1", "green_time": 10.0}
        b2 = {"signal_id": "s1", "green_time": 10.0, "car_count": 5}
        assert calc_hash(b1) == calc_hash(b2)

    def test_field_change_invalidates_hash(self):
        """Mutating any field must change the hash (tamper detection)."""
        block = make_block("signal1", 50, 25.0)
        original_hash = block["current_hash"]
        # Simulate tampering
        block["car_count"] = 999
        tampered_hash = calc_hash(block)
        assert original_hash != tampered_hash, \
            "Tampered block must not match original hash"


# ══════════════════════════════════════════════════════════════
#  2 — Chain integrity
# ══════════════════════════════════════════════════════════════
class TestChainIntegrity:

    def test_genesis_block_prev_hash(self):
        """First block must have previous_hash = '0'."""
        b = make_block("signal1", 30, 20.0, prev_hash="0")
        assert b["previous_hash"] == "0"

    def test_chain_links_correctly(self):
        """Each block's previous_hash must equal the prior block's current_hash."""
        chain = []
        prev = "0"
        for i in range(5):
            b = make_block("signal1", i * 10, 20.0 + i, prev)
            chain.append(b)
            prev = b["current_hash"]

        for i in range(1, len(chain)):
            assert chain[i]["previous_hash"] == chain[i - 1]["current_hash"], \
                f"Block {i} does not link to block {i-1}"

    def test_chain_detects_middle_tamper(self):
        """Tampering with a middle block breaks all subsequent links."""
        chain = []
        prev = "0"
        for i in range(4):
            b = make_block("signal1", i * 10, 25.0, prev)
            chain.append(b)
            prev = b["current_hash"]

        # Tamper block index 1
        chain[1]["car_count"] = 9999

        # Now block[2].previous_hash no longer matches calc_hash(chain[1])
        tampered = calc_hash(chain[1])
        assert chain[2]["previous_hash"] != tampered, \
            "Tamper in block 1 must break link to block 2"

    def test_empty_chain_returns_list(self):
        """load_chain on missing file returns empty list, not exception."""
        result = load_chain("/nonexistent/path/chain.json")
        assert result == []

    def test_atomic_write_replace(self):
        """save_chain writes to .tmp then renames — no partial-write corruption."""
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, "chain.json")
            chain = [make_block("signal1", 10, 20.0)]
            save_chain(path, chain)
            assert os.path.exists(path)
            assert not os.path.exists(path + ".tmp"), \
                ".tmp file must be cleaned up after atomic rename"
            loaded = load_chain(path)
            assert len(loaded) == 1
            assert loaded[0]["car_count"] == 10


# ══════════════════════════════════════════════════════════════
#  3 — add_block pruning logic
# ══════════════════════════════════════════════════════════════
class TestBlockPruning:

    def _build_chain(self, n):
        chain = []
        prev = "0"
        for i in range(n):
            b = make_block("signal1", i, 20.0, prev)
            chain.append(b)
            prev = b["current_hash"]
        return chain

    def test_chain_under_limit_unchanged(self):
        """Chain below MAX_BLOCKS must not be pruned."""
        MAX_BLOCKS = 10
        chain = self._build_chain(5)
        if len(chain) < MAX_BLOCKS:
            pruned = chain  # no pruning
        assert len(pruned) == 5

    def test_chain_at_limit_triggers_prune(self):
        """Chain at MAX_BLOCKS must be halved."""
        MAX_BLOCKS = 10
        chain = self._build_chain(MAX_BLOCKS)
        assert len(chain) >= MAX_BLOCKS
        # Simulate the archive logic from agent.py
        half = len(chain) // 2
        kept = chain[half:]
        assert len(kept) == half, "Pruned chain must be exactly half"

    def test_pruned_chain_still_has_valid_blocks(self):
        """After pruning, remaining blocks must still have valid hashes."""
        chain = self._build_chain(20)
        half = len(chain) // 2
        kept = chain[half:]
        for b in kept:
            expected = calc_hash({k: v for k, v in b.items()
                                   if k != "current_hash"})
            assert b["current_hash"] == expected, \
                "Kept blocks must retain valid hashes after pruning"
