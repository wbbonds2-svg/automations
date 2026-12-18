# A fake LG webOS TV for testing voice/lgtv.ps1: answers on ws://127.0.0.1:3000 like a TV does.
# --reject-signed: answer the signed manifest with an error, like newer firmware
# --boot-delay N: stay "off" (no server) for N seconds, and record Wake-on-LAN packets on UDP 9
import asyncio, json, sys, time, socket, threading
import websockets
REJECT = '--reject-signed' in sys.argv
DELAY = float(sys.argv[sys.argv.index('--boot-delay') + 1]) if '--boot-delay' in sys.argv else 0
LOG = []
def log(x): LOG.append(x); print('TV:', x, flush=True)
async def handler(ws):
    async for raw in ws:
        m = json.loads(raw)
        if m.get('type') == 'register':
            p = m['payload']; signed = 'signatures' in p['manifest']; key = p.get('client-key')
            log(f"register signed={signed} key={key!r} perms={len(p['manifest']['permissions'])}")
            if REJECT and signed:
                await ws.send(json.dumps({'type': 'error', 'id': m['id'], 'error': '500 Application error'})); continue
            if key == 'KEY123':
                await ws.send(json.dumps({'type': 'registered', 'id': m['id'], 'payload': {'client-key': 'KEY123'}})); continue
            await ws.send(json.dumps({'type': 'response', 'id': m['id'], 'payload': {'pairingType': 'PROMPT', 'returnValue': True}}))
            await asyncio.sleep(1.0)  # the user presses Accept
            await ws.send(json.dumps({'type': 'registered', 'id': m['id'], 'payload': {'client-key': 'KEY123'}}))
        elif m.get('type') == 'request':
            uri = m['uri']; log('request ' + uri + ' ' + json.dumps(m.get('payload')))
            await ws.send(json.dumps({'type': 'response', 'id': 'other', 'payload': {'noise': True}}))  # unrelated message first
            pl = {'returnValue': True}
            if uri.endswith('connectionmanager/getinfo'): pl = {'returnValue': True, 'wiredInfo': {'state': 'disconnected'}, 'wifiInfo': {'macAddress': 'a8:23:fe:12:34:56', 'state': 'connected'}}
            if uri.endswith('system/getSystemInfo'): pl = {'returnValue': True, 'modelName': '50UP7000PUA'}
            if uri.endswith('listLaunchPoints'): pl = {'returnValue': True, 'launchPoints': [{'id': 'netflix', 'title': 'Netflix'}, {'id': 'spotify-beehive', 'title': 'Spotify - Music and Podcasts'}, {'id': 'youtube.leanback.v4', 'title': 'YouTube'}]}
            await ws.send(json.dumps({'type': 'response', 'id': m['id'], 'payload': pl}))
def wol():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM); s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1); s.bind(('0.0.0.0', 9)); s.settimeout(1)
    end = time.time() + 60
    while time.time() < end:
        try: d, a = s.recvfrom(200); log(f'WOL {len(d)} bytes mac={d[6:12].hex(":")} ok={d[:6]==b"\xff"*6 and d[6:12]*16==d[6:]}')
        except socket.timeout: pass
async def main():
    threading.Thread(target=wol, daemon=True).start()
    if DELAY: log(f'off for {DELAY}s'); await asyncio.sleep(DELAY)
    async with websockets.serve(handler, '127.0.0.1', 3000): log('on'); await asyncio.sleep(60)
asyncio.run(main())
