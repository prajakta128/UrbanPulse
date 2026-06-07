.PHONY: run test clean install lint

install:
	pip install -r backend/requirements.txt

run:
	cd backend && python run_all.py

test:
	cd backend && pytest tests/

lint:
	cd backend && python -m py_compile main.py agent.py federated/brain_sync.py && echo "Syntax OK"

clean:
	find . -type f -name "*.pyc" -delete
	find . -type d -name "__pycache__" -exec rm -rf {} + 2>/dev/null || true
	rm -f backend/history.db backend/blockchain_chain.json backend/blockchain_chain.json.tmp
	rm -f backend/blockchain_chain_archive_*.json
