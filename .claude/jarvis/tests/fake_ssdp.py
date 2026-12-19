# Answers SSDP searches for LG's second-screen service, like an LG TV on the network.
import socket, struct, time
s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM, socket.IPPROTO_UDP)
s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1); s.bind(('', 1900))
s.setsockopt(socket.IPPROTO_IP, socket.IP_ADD_MEMBERSHIP, struct.pack('4sl', socket.inet_aton('239.255.255.250'), socket.INADDR_ANY))
s.settimeout(1); end = time.time() + 30
while time.time() < end:
    try: d, a = s.recvfrom(2048)
    except socket.timeout: continue
    if b'webos-second-screen' in d:
        print('search from', a, flush=True)
        s.sendto(b'HTTP/1.1 200 OK\r\nCACHE-CONTROL: max-age=1800\r\nLOCATION: http://127.0.0.1:1754/\r\nST: urn:lge-com:service:webos-second-screen:1\r\nSERVER: WebOS/4.1.0 UPnP/1.0\r\n\r\n', a)
