# UrbanPulse v12 — How to Run

## Project structure
```
UrbanPulse/
├── backend/
│   ├── config.json          ← all settings (no real secrets — use env vars)
│   ├── main.py              ← coordinator + API server (port 5000)
│   ├── agent.py             ← signal agent (one process per node)
│   ├── run_all.py           ← start everything with one command
│   ├── pytest.ini           ← test config with 70% coverage threshold
│   ├── requirements.txt
│   ├── federated/
│   │   └── brain_sync.py    ← FederatedNode: Ridge+Poly model, FedAvg
│   └── tests/
│       ├── test_blockchain.py
│       ├── test_federated.py
│       └── test_api.py
├── frontend/
│   ├── index.html
│   └── js/
│       ├── api.js
│       ├── app.js
│       ├── simulation.js
│       ├── dashboard.js
│       └── admin.js
├── .env.example             ← copy to .env and fill in
├── docker-compose.yml       ← run all 7 processes in Docker
├── Dockerfile
└── Makefile                 ← make run / make test / make clean
```

---

## Quick start

### 1. Set the admin secret (required)
```bash
# Mac / Linux
export URBANPULSE_SECRET="choose-a-strong-secret-here"

# Windows PowerShell
$env:URBANPULSE_SECRET = "choose-a-strong-secret-here"
```
Or copy `.env.example` to `.env` and edit it, then `source .env`.

> The server logs a warning and falls back to the config.json value if the
> env var is not set. **Never deploy without setting this.**

### 2. Install dependencies
```bash
make install
# or: pip install -r backend/requirements.txt
```

### 3. Start everything
```bash
make run
# or: cd backend && python run_all.py
```
This starts the coordinator on port 5000 and all 6 signal agents on ports 5001–5006.

### 4. Open dashboard
```
http://localhost:5000/dashboard
```

---

## Docker (one command)
```bash
URBANPULSE_SECRET=my-secret docker-compose up --build
```
All 7 processes start in separate containers. Data persists in a named volume.

---

## Run tests
```bash
make test
# or: cd backend && pytest tests/
```
Tests enforce 70% minimum coverage. Coverage report is printed to terminal.

---

## Admin panel
Navigate to the **Admin Control** tab. Enter the same secret you set in
`URBANPULSE_SECRET`. The browser exchanges it for a session token (valid 8 hours)
and uses that for all admin API calls — the raw secret is never stored in the browser.
The token endpoint is rate-limited to 10 requests/minute.

**Admin capabilities:**
- Live-adjust swarm parameters (agents pick up changes within ~40 seconds)
- Pause / resume individual signal nodes
- Trigger emergency corridors on any route

---

## ML Stats panel
Navigate to the **ML Stats** tab to see live federated learning metrics per agent:
- **R²** — how well the local model fits observed data (closer to 1.0 = better)
- **MAE** — mean absolute error of green-time predictions in seconds
- **Pred error (last 20)** — rolling average of prediction vs. actual over last 20 cycles
- **Samples** — training buffer size (fills up to 50)

Each agent trains a local Ridge+Polynomial model. Every 5 cycles it uploads the full
model coefficients to the coordinator, which runs **FedAvg** (weighted average by
sample count) and broadcasts the merged global model back to all agents.

---

## Configuration
Edit `backend/config.json` for:
- Node ports, locations, district assignments
- Swarm weights, federated learning parameters
- Blockchain max block limit
- District traffic profiles (congestion bias, min green overrides)

**Environment variables:**
| Variable | Default | Description |
|---|---|---|
| `URBANPULSE_SECRET` | (none) | Admin API secret — always set this |
| `COORDINATOR_HOST` | `127.0.0.1` | Bind address (`0.0.0.0` for Docker/LAN) |
| `COORDINATOR_URL` | `http://localhost:5000` | Used by agents to reach coordinator |
| `ALLOWED_ORIGINS` | `http://localhost:5000` | CORS allowed origins (comma-separated) |

Live parameters (neighbor weight, decision interval) can also be changed
from the Admin panel without restarting.

---

## ML Stats panel

Navigate to the **ML Stats** tab. Once agents have completed at least 5 training cycles each, you will see:

- **Agents trained** — how many nodes have a live model
- **Avg R²** — goodness of fit (closer to 1.0 = better)
- **Avg MAE** — mean absolute error in seconds on the training set
- Per-agent table with sample count, R², MAE, and rolling 20-cycle prediction error

The coordinator runs **FedAvg** every 5 agent cycles: each agent uploads its full model coefficients, the coordinator computes a sample-weighted average, and broadcasts the merged global model back.

---

## Docker

```bash
cp .env.example .env
# Edit .env and set URBANPULSE_SECRET
docker-compose up --build
```

Dashboard: `http://localhost:5000/dashboard`

---

## Makefile targets

| Target | Action |
|--------|--------|
| `make install` | Install Python dependencies |
| `make run` | Start all services |
| `make test` | Run pytest with coverage |
| `make lint` | Check Python syntax |
| `make clean` | Remove pyc, db, chain files |
