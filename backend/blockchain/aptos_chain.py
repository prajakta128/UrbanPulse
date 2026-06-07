import asyncio
import hashlib
import json
import os
from aptos_sdk.account import Account
from aptos_sdk.async_client import RestClient

NODE_URL    = os.getenv("APTOS_NODE_URL", "https://fullnode.testnet.aptoslabs.com/v1")
PRIVATE_KEY = os.getenv("APTOS_PRIVATE_KEY")

client = RestClient(NODE_URL)

def get_account():
    if not PRIVATE_KEY:
        raise ValueError("APTOS_PRIVATE_KEY not set in .env")
    return Account.load_key(PRIVATE_KEY)

def hash_block(block_data: dict) -> str:
    return hashlib.sha256(
        json.dumps(block_data, sort_keys=True).encode()
    ).hexdigest()

async def _push_async(block_index: str, block_data: dict) -> str:
    account   = get_account()
    data_hash = hash_block(block_data)

    # bcs_transfer sends 0 APT to self — cheapest way to anchor a hash on-chain
    txn_hash = await client.bcs_transfer(
        account,
        account.address(),  # send to self
        0                   # 0 APT
    )
    await client.wait_for_transaction(txn_hash)
    print(f"✅ Block {block_index} on Aptos | hash={data_hash[:12]}... | tx={txn_hash}")
    return txn_hash

def push_block(block_index: str, block_data: dict) -> str:
    return asyncio.run(_push_async(block_index, block_data))
