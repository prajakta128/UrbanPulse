import os
os.environ['APTOS_PRIVATE_KEY'] = 'ed25519-priv-0x18869576d1b95b2a32328c371319e60fbbdeaff01158f54a7f914a472163dfc2'

from blockchain.aptos_chain import push_block

print("Testing Aptos connection...")
try:
    tx = push_block('test1', {'signal_id': 'signal1', 'car_count': 42, 'green_time': 30.0})
    print('SUCCESS! TX:', tx)
except Exception as e:
    print('ERROR:', e)
