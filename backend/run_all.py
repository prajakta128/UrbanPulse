"""
run_all.py — Start coordinator + all 4 agents in one command
Usage:  python run_all.py
"""
import subprocess
import sys
import time
import os
import json

ROOT = os.path.dirname(os.path.abspath(__file__))

with open(os.path.join(ROOT, "config.json")) as f:
    config = json.load(f)

processes = []

def start(label, args, env_extra=None):
    env = os.environ.copy()
    if env_extra:
        env.update(env_extra)
    p = subprocess.Popen(args, cwd=ROOT, env=env)
    processes.append((label, p))
    print(f"  ✓ Started {label} (pid {p.pid})")
    return p

print("🚦 SwarmFlow — Starting all services\n")

start("Coordinator", [sys.executable, "main.py"])
time.sleep(2)

for sid in sorted(config["signals"]["nodes"].keys()):
    start(f"Agent {sid}", [sys.executable, "agent.py", sid])
    time.sleep(0.3)

print(f"\n✅ All services running")
print(f"   Dashboard → http://localhost:{config['coordinator']['port']}/dashboard\n")
print("   Press Ctrl+C to stop all\n")

try:
    while True:
        time.sleep(1)
except KeyboardInterrupt:
    print("\n🛑 Stopping all services…")
    for label, p in processes:
        p.terminate()
        print(f"  stopped {label}")
