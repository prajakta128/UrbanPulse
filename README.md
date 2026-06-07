# UrbanPulse v12 🚦

**Intelligent Urban Traffic Management System with Federated Learning & Blockchain**

UrbanPulse is an advanced AI-powered traffic management platform that uses federated machine learning to optimize traffic signal timing across entire city networks. By combining real-time signal control, distributed ML models, and blockchain verification, UrbanPulse reduces urban congestion while maintaining data privacy and transparency.

---

## 🎯 Key Features

- **Federated Learning**: Distributed Ridge regression models with polynomial features train locally on each traffic signal node while sharing insights via FedAvg aggregation
- **Real-time Signal Control**: Dynamic adjustment of green light duration based on live traffic congestion data
- **Blockchain Verification**: Every critical action (model updates, signal changes, emergency corridors) is logged on an Aptos blockchain for transparency and auditability
- **Admin Dashboard**: Live parameter adjustment, manual signal control, and emergency corridor triggering with secure token-based authentication
- **Multi-agent Architecture**: Independent Flask servers for each traffic signal node (6 agents + 1 coordinator) with full inter-process communication
- **Cross-platform**: Runs on Windows, macOS, and Linux with Docker support for containerized deployment
- **Comprehensive Testing**: 70% minimum test coverage with pytest to ensure reliability

---

## 🏗️ Architecture Overview

```
┌─────────────────────────────────────────────────────────────┐
│                    UrbanPulse System                         │
├─────────────────────────────────────────────────────────────┤
│                                                               │
│  ┌──────────────┐        ┌──────────────┐                   │
│  │  Dashboard   │        │   Admin      │                   │
│  │  (Frontend)  │◄──────►│   Control    │                   │
│  └──────────────┘        └──────────────┘                   │
│         ▲                                                     │
│         │ HTTP/REST                                          │
│         ▼                                                     │
│  ┌──────────────────────────────────────────┐               │
│  │  Coordinator Server (Port 5000)          │               │
│  │  ├─ Model Aggregation (FedAvg)          │               │
│  │  ├─ Signal State Management             │               │
│  │  ├─ Blockchain Logging                  │               │
│  │  └─ Admin Dashboard API                 │               │
│  └──────────────────────────────────────────┘               │
│         △ △ △ △ △ △                                         │
│         │ │ │ │ │ │                                         │
│    ┌────┘ │ │ │ │ └────┐                                   │
│    ▼      ▼ ▼ ▼ ▼      ▼                                   │
│  ┌────┐┌────┐┌────┐┌────┐┌────┐┌────┐                      │
│  │A1  ││A2  ││A3  ││A4  ││A5  ││A6  │  Signal Agents      │
│  │5001││5002││5003││5004││5005││5006│  (Ports 5001-5006) │
│  └────┘└────┘└────┘└────┘└────┘└────┘                      │
│    │      │    │     │     │      │                        │
│    └──────┴────┴─────┴─────┴──────┘                        │
│           ▼                                                  │
│  ┌──────────────────────────────┐                          │
│  │  Blockchain (Aptos Chain)    │                          │
│  │  └─ Transaction Log          │                          │
│  │  └─ Model Updates            │                          │
│  │  └─ Emergency Actions        │                          │
│  └──────────────────────────────┘                          │
│                                                              │
└─────────────────────────────────────────────────────────────┘
```

### Components

| Component | Purpose |
|-----------|---------|
| **Coordinator** | Central orchestrator running Flask server; aggregates models, manages state, serves dashboard |
| **Signal Agents (6x)** | Independent processes controlling individual traffic intersections; run local ML models |
| **Federated Learning** | Ridge regression with polynomial features; FedAvg aggregation for distributed training |
| **Blockchain** | Aptos chain logging for immutable audit trail of all critical actions |
| **Dashboard** | HTML/JavaScript frontend for visualization and real-time monitoring |
| **Admin Control Panel** | Secure interface (rate-limited auth) for manual intervention |

---

## 🛠️ Tech Stack

**Backend**:
- Python 3.8+
- Flask 3.0+ (REST API, web server)
- scikit-learn (ML/Ridge regression)
- NumPy (numerical computing)
- Aptos Python SDK (blockchain)
- SQLite (local data storage)
- pytest (testing, coverage)

**Frontend**:
- HTML5 / CSS3
- Vanilla JavaScript (no build step required)
- Responsive design for desktop dashboards

**DevOps**:
- Docker & Docker Compose (containerization)
- Makefile (task automation)
- Environment variables (configuration)

---

## 📋 Project Structure

```
UrbanPulse/
├── backend/
│   ├── main.py                      ← Coordinator server + API endpoints
│   ├── agent.py                     ← Signal node (Flask app)
│   ├── run_all.py                   ← Startup script for all 7 processes
│   ├── config.json                  ← Default settings (override with env vars)
│   ├── requirements.txt              ← Python dependencies
│   ├── pytest.ini                    ← Test configuration
│   ├── blockchain/
│   │   ├── __init__.py
│   │   └── aptos_chain.py           ← Aptos blockchain integration
│   ├── federated/
│   │   ├── __init__.py
│   │   └── brain_sync.py            ← FederatedNode ML class + FedAvg
│   ├── tests/
│   │   ├── test_api.py              ← Coordinator API tests
│   │   ├── test_blockchain.py       ← Blockchain tests
│   │   └── test_federated.py        ← Federated learning tests
│   └── data/
│       └── models/                  ← Trained model checkpoints
│
├── frontend/
│   ├── index.html                   ← Main dashboard page
│   ├── style.css                    ← Styling
│   └── js/
│       ├── api.js                   ← HTTP client for backend
│       ├── app.js                   ← Core logic & initialization
│       ├── dashboard.js             ← Real-time metrics & visualization
│       ├── simulation.js            ← Traffic simulation logic
│       └── admin.js                 ← Admin control panel
│
├── docker-compose.yml               ← Multi-container orchestration
├── Dockerfile                       ← Container image definition
├── Makefile                         ← Build & run tasks
├── .env.example                     ← Environment template
└── HOW_TO_RUN.md                    ← Quick start guide

```

---

## 🚀 Quick Start

### Prerequisites
- Python 3.8+ or Docker/Docker Compose
- Git (optional, for cloning)

### Option 1: Local Development (Python)

**1. Set the admin secret**
```bash
# Windows PowerShell
$env:URBANPULSE_SECRET = "your-secure-secret-here"

# macOS / Linux
export URBANPULSE_SECRET="your-secure-secret-here"
```

**2. Install dependencies**
```bash
cd backend
pip install -r requirements.txt
```

**3. Start all services**
```bash
python run_all.py
# or use: make run
```

This launches:
- Coordinator on `http://localhost:5000`
- 6 Signal agents on ports 5001–5006

**4. Open the dashboard**
```
http://localhost:5000/dashboard
```

---

### Option 2: Docker (Single Command)

```bash
URBANPULSE_SECRET=my-secure-secret docker-compose up --build
```

All 7 processes start in separate containers with persistent data volume.

---

## 📊 Using UrbanPulse

### Dashboard Features

1. **Live Metrics Panel**
   - Real-time traffic congestion levels per signal
   - Current green light durations
   - ML model prediction accuracy (R² & MAE)

2. **Signal Visualization**
   - Interactive map showing all 6 traffic intersections
   - Color-coded congestion status (green → yellow → red)
   - Live update frequency (configurable, default 2 seconds)

3. **ML Statistics**
   - Training progress for each signal agent
   - Model coefficients and intercept
   - Federated aggregation rounds
   - Sample buffer status

4. **Admin Control Panel**
   - **Secure Authentication**: Enter master secret → receive 8-hour session token
   - **Live Parameter Adjustment**: Change `base_green`, `local_weight`, `neighbor_weight` — agents pick up changes ~40 seconds
   - **Manual Signal Control**: Pause/resume individual signal nodes
   - **Emergency Corridors**: Trigger predefined priority route overrides

---

## 🔐 Security & Authentication

- **Admin Secret**: Single master secret controls all admin operations (env var: `URBANPULSE_SECRET`)
- **Token-based Session**: After entering the secret, browser receives an 8-hour session token
- **Rate Limiting**: Token endpoint limited to 10 requests/minute to prevent brute-force attacks
- **No Secret in Browser**: Raw secret is never stored locally; always transmitted over HTTP/HTTPS
- **Blockchain Audit**: All sensitive actions logged to blockchain for non-repudiation

**Best Practices**:
- Use a strong, randomly-generated secret (16+ chars)
- Set `URBANPULSE_SECRET` as an environment variable in production (never in code)
- Deploy behind HTTPS in production
- Rotate the secret periodically

---

## 🧪 Testing & Quality Assurance

### Run Tests
```bash
make test
# or: cd backend && pytest tests/ -v
```

### Coverage Report
```bash
pytest tests/ --cov=. --cov-report=term-missing --cov-report=html
```

**Minimum Coverage**: 70% enforced by `pytest.ini`

### Test Categories
- **Unit Tests**: Model training, blockchain integration, API endpoints
- **Integration Tests**: Multi-agent federated learning, signal coordination
- **End-to-End Tests**: Full workflow from traffic data to blockchain log

---

## ⚙️ Configuration

Edit `backend/config.json` to customize:

```json
{
  "coordinator": {
    "port": 5000,
    "dashboard_refresh_seconds": 2
  },
  "agents": {
    "count": 6,
    "base_port": 5001
  },
  "federated_learning": {
    "base_green": 10,
    "local_weight": 0.4,
    "neighbor_weight": 0.2,
    "sample_buffer": 50,
    "min_train_samples": 3
  },
  "blockchain": {
    "file": "blockchain_chain.json",
    "enable": true
  },
  "security": {
    "api_secret": "dev-only-change-before-deploy"
  }
}
```

Override any value with environment variables:
```bash
export URBANPULSE_SECRET="prod-secret"
export COORDINATOR_PORT=8000
```

---

## 📈 Performance & Scaling

- **Current Setup**: 6 simultaneous signal agents
- **Scalability**: Architecture supports 50+ agents (additional compute required)
- **Latency**: Sub-second response time for signal adjustments
- **Data Volume**: SQLite suitable for 1M+ historical records; migrate to PostgreSQL for larger deployments

---

## 🔧 Troubleshooting

| Issue | Solution |
|-------|----------|
| Port already in use | Change ports in `config.json` or kill process: `lsof -ti:5000 \| xargs kill -9` |
| `URBANPULSE_SECRET` not recognized | Ensure env var is set before starting: `$env:URBANPULSE_SECRET = "..."` |
| Tests fail with coverage error | Install dev dependencies: `pip install -r backend/requirements.txt` |
| Docker containers exit immediately | Check logs: `docker-compose logs -f` |
| Blockchain logging fails | Verify `blockchain_chain.json` is writable in `backend/` directory |
| Model not improving | Increase `sample_buffer` or `min_train_samples` in config; more data needed |

---

## 📚 API Reference

### Coordinator Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/` | Redirect to dashboard |
| GET | `/dashboard` | Serve web interface |
| GET | `/api/state` | Get current signal states |
| GET | `/api/metrics` | Get all signal metrics |
| POST | `/api/admin/token` | Exchange secret for session token |
| POST | `/api/admin/update-params` | Adjust federated learning params |
| POST | `/api/admin/pause-signal` | Pause a signal agent |
| POST | `/api/admin/resume-signal` | Resume a signal agent |
| POST | `/api/admin/emergency-corridor` | Trigger emergency priority route |
| POST | `/api/signal-update` | Update model post-aggregation (from agents) |

### Signal Agent Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/` | Redirect to dashboard |
| POST | `/api/sensor-data` | Submit traffic congestion sample |
| GET | `/api/green-time` | Get current green light duration |
| POST | `/api/model-aggregation` | Receive aggregated global model |
| GET | `/api/metrics` | Get local metrics & predictions |

---

## 🚀 Deployment

### Production Checklist

- [ ] Set strong `URBANPULSE_SECRET` (16+ characters)
- [ ] Deploy behind HTTPS reverse proxy (nginx/Apache)
- [ ] Configure firewall to restrict admin endpoints
- [ ] Set up log aggregation (ELK stack or CloudWatch)
- [ ] Enable database backups (SQLite → PostgreSQL)
- [ ] Monitor Aptos blockchain transaction costs
- [ ] Configure CORS `ALLOWED_ORIGINS` for frontend domain
- [ ] Set up alerts for signal agent downtime

### Docker Production Deployment

```bash
docker-compose -f docker-compose.yml \
  -e URBANPULSE_SECRET="$(openssl rand -hex 16)" \
  -e ALLOWED_ORIGINS="https://your-domain.com" \
  up -d
```

---

## 📝 License

This project is provided as-is for educational and research purposes.

---

## 👥 Contributing

Contributions are welcome! Areas for enhancement:

- [ ] Add support for traffic light cameras (vehicle type classification)
- [ ] Integrate with city traffic data APIs (real-time GPS feeds)
- [ ] Expand to multi-city federation
- [ ] Machine learning model improvements (LSTM, attention mechanisms)
- [ ] Web UI enhancements (React/Vue migration, real-time WebSocket updates)
- [ ] Kubernetes deployment manifests

---

## 📞 Support & Questions

For issues, feature requests, or documentation improvements, please refer to the detailed guide in [HOW_TO_RUN.md](HOW_TO_RUN.md).

**Key Resources**:
- Configuration: See `backend/config.json` and `backend/federated/brain_sync.py`
- Testing: Review `backend/tests/` for examples
- Blockchain: Check `backend/blockchain/aptos_chain.py` for integration details

---

## 🎓 Educational Value

UrbanPulse demonstrates:
- **Distributed Systems**: Multi-agent architecture with coordinator pattern
- **Federated Learning**: Privacy-preserving ML model aggregation
- **Blockchain Integration**: Immutable audit trails for critical operations
- **Real-time Systems**: Sub-second response times with concurrent requests
- **Web Development**: Flask REST APIs, responsive frontend, WebSocket-ready Architecture
- **Software Testing**: Pytest with coverage enforcement, CI/CD friendly

Perfect for learning advanced Python, systems design, and modern AI/ML workflows!

---

**UrbanPulse v12** — Making cities smarter, one traffic light at a time. 🚦✨
