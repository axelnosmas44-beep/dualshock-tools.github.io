"""Easy Cash SAV V12. Local Windows adapter for the DS3, derived from lewy20041's MIT USB sequence."""
import json
import os
from pathlib import Path
import secrets
import threading
import time
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ROOT = Path(__file__).resolve().parent
PAGE = ROOT / 'Manettes_SAV_V12.html'
LOCK = threading.Lock()

def stream_ps3():
    import usb.core
    import usb.util
    import libusb_package
    devices = list(libusb_package.find(find_all=True, idVendor=0x054c, idProduct=0x0268))
    if len(devices) != 1:
        raise ValueError('Branchez une seule PS3 Sony 054C:0268 avec WinUSB, puis réessayez.')
    dev = devices[0]
    interface = None
    try:
        try:
            cfg = dev.get_active_configuration()
        except usb.core.USBError:
            dev.set_configuration()
            cfg = dev.get_active_configuration()
        desc = cfg[(0, 0)]
        interface = desc.bInterfaceNumber
        usb.util.claim_interface(dev, interface)
        endpoint = next((e for e in desc if e.bEndpointAddress & 128 and e.bmAttributes & 3 == 3),None)
        if endpoint is None:
            raise ValueError('Entrée USB PS3 introuvable.')
        # Only wake and start streaming. No memory, calibration or pairing changes.
        try:
            dev.ctrl_transfer(0xa1, 1, 0x03f2, interface, 17, timeout=800)
        except usb.core.USBError:
            pass
        time.sleep(0.05)
        for command in [3, 2]:
            try:
                dev.ctrl_transfer(0x21, 9, 0x03f4, interface, bytes([0x42,command]), timeout=800)
            except usb.core.USBError:
                pass
        last = time.monotonic()
        while True:
            try:
                packet = bytes(endpoint.read(endpoint.wMaxPacketSize, timeout=300))
            except usb.core.USBTimeoutError:
                packet = b''
            if len(packet)>=49 and packet[0]==1 and packet[1]!=255:
                last = time.monotonic()
                yield packet[:49]
            elif time.monotonic()-last > 5:
                raise ValueError('Aucune donnée PS3. Appuyez sur PS, vérifiez WinUSB et relancez.')
    finally:
        if interface is not None:
            try:
                usb.util.release_interface(dev,interface)
            except usb.core.USBError:
                pass
        usb.util.dispose_resources(dev)

class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args):
        pass
    def allowed(self,suffix):
        return self.headers.get('Host') == self.server.host and self.path == self.server.route+suffix
    def start(self,mime):
        self.send_response(200)
        for key,value in [('Content-Type',mime), ('Cache-Control','no-store'),
                          ('X-Content-Type-Options','nosniff'), ('Referrer-Policy','no-referrer'),
                          ('Cross-Origin-Resource-Policy','same-origin'), ('X-Frame-Options','DENY')]:
            self.send_header(key,value)
        self.end_headers()
    def do_GET(self):
        if not self.allowed(''):
            return self.send_error(404)
        self.start('text/html; charset=utf-8')
        self.wfile.write(self.server.page)
    def do_POST(self):
        if (not self.allowed('ds3') or self.headers.get('Origin') != 'http://'+self.server.host
                or self.headers.get('X-SAV-Device')!='DS3'):
            return self.send_error(403)
        if not LOCK.acquire(blocking=False):
            return self.send_error(409)
        reports = None
        try:
            self.connection.settimeout(4)
            self.start('application/x-ndjson')
            reports = self.server.source()
            for report in reports:
                self.wfile.write(b'"'+report.hex().encode()+b'"\n')
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError, TimeoutError):
            pass
        except Exception as exc:
            message = str(exc) if isinstance(exc,ValueError) else 'Accès WinUSB impossible. Fermez Inspector et vérifiez le pilote de la PS3.'
            print('PS3', type(exc).__name__, str(exc))
            try:
                self.wfile.write((json.dumps({'error':message})+'\n').encode())
            except OSError:
                pass
        finally:
            try:
                if reports is not None:
                    reports.close()
            finally:
                LOCK.release()

def serve(source=stream_ps3, page=PAGE):
    html = page.read_bytes().replace(b"connect-src 'none'",b"connect-src 'self'",1)
    html = html.replace(b'<meta charset=utf-8>',b'<meta charset=utf-8><meta name="sav-winusb" content="1">',1)
    if b'name="sav-winusb"' not in html or b"connect-src 'self'" not in html:
        raise ValueError('Fichier HTML V12 incomplet.')
    server = ThreadingHTTPServer(('127.0.0.1',0),Handler)
    server.host = '127.0.0.1:'+str(server.server_port)
    server.route = '/'+secrets.token_urlsafe(24)+'/'
    server.source = source
    server.page = html
    server.url = 'http://'+server.host+server.route
    return server

def start():
    with serve() as server:
        print('Gardez cette fenêtre ouverte. Pour arrêter, utilisez Ctrl+C.')
        print('Adresse locale à ouvrir dans Edge ou Chrome',server.url)
        try:
            if os.name == 'nt':
                os.startfile('microsoft-edge:'+server.url)
            else:
                webbrowser.open(server.url)
        except OSError:
            webbrowser.open(server.url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass

if __name__ == '__main__':
    start()
