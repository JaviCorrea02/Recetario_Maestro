"""Sirve la app y, en el mismo puerto, imita la parte de Supabase que usa (solo para pruebas).

    python pruebas/servidor.py        ->  http://localhost:8000 
"""
import json, sys, threading, time, uuid
from datetime import datetime, timezone
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

RAIZ = Path(__file__).resolve().parent.parent


class Servidor(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2'}

    def __init__(self, *a, **k):
        super().__init__(*a, directory=str(RAIZ), **k)

    def log_message(self, *a):
        pass

    def translate_path(self, ruta):
        # También responde en /Recetario_Maestro/, como GitHub Pages.
        return super().translate_path(ruta.replace('/Recetario_Maestro/', '/', 1))

    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()

    def json(self, codigo, datos=None):
        cuerpo = b'' if datos is None else json.dumps(datos).encode()
        self.send_response(codigo)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(cuerpo)))
        self.end_headers()
        self.wfile.write(cuerpo)

    def autorizado(self):
        t = self.headers.get('Authorization', '').removeprefix('Bearer ')
        return self.headers.get('apikey') == 'clave-de-prueba' and t in self.server.accesos

    def do_POST(self):
        s, u = self.server, urlsplit(self.path)
        datos = json.loads(self.rfile.read(int(self.headers.get('Content-Length') or 0)) or b'null')
        if u.path == '/auth/v1/token':
            tipo = parse_qs(u.query)['grant_type'][0]
            if tipo == 'password' and (datos['email'], datos['password']) != ('yo@example.com', 'secreta'):
                return self.json(400, {'msg': 'Invalid login credentials'})
            if tipo == 'refresh_token':
                if datos['refresh_token'] not in s.refrescos:
                    return self.json(400, {'msg': 'Invalid Refresh Token'})
                s.refrescos.discard(datos['refresh_token'])
            acceso, refresco = uuid.uuid4().hex, uuid.uuid4().hex
            s.accesos.add(acceso); s.refrescos.add(refresco)
            return self.json(200, {'access_token': acceso, 'refresh_token': refresco, 'expires_in': 3600, 'user': {'id': 'u1', 'email': 'yo@example.com'}})
        if u.path == '/auth/v1/logout':
            return self.json(204)
        if u.path == '/rest/v1/registros':
            if not self.autorizado():
                return self.json(401, {'message': 'JWT expired'})
            with s.cerrojo:
                for f in datos:
                    viejo = s.filas.get(f['id'])
                    if viejo and f['modificado'] < viejo['modificado']:
                        continue
                    time.sleep(0.0001)
                    s.filas[f['id']] = {**f, 'servidor': datetime.now(timezone.utc).isoformat()}
            return self.json(201)
        self.json(404, {'message': 'no existe'})

    def do_GET(self):
        u = urlsplit(self.path)
        if u.path != '/rest/v1/registros':
            return super().do_GET()
        if not self.autorizado():
            return self.json(401, {'message': 'JWT expired'})
        q = {k: v[0] for k, v in parse_qs(u.query).items()}
        filas = sorted(self.server.filas.values(), key=lambda f: f['id'])
        if 'servidor' in q:
            desde = datetime.fromisoformat(q['servidor'].removeprefix('gte.').replace('Z', '+00:00'))
            filas = [f for f in filas if datetime.fromisoformat(f['servidor']) >= desde]
        if 'id' in q:
            filas = [f for f in filas if f['id'] > q['id'].removeprefix('gt.')]
        self.json(200, filas[:int(q['limit'])])


def arrancar(puerto=0):
    s = ThreadingHTTPServer(('127.0.0.1', puerto), Servidor)
    s.filas, s.accesos, s.refrescos, s.cerrojo = {}, set(), set(), threading.Lock()
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s


if __name__ == '__main__':
    s = arrancar(int(sys.argv[1]) if len(sys.argv) > 1 else 8000)
    print(f'Recetario en http://localhost:{s.server_port}  (Ctrl+C para parar)')
    try:
        while True:
            time.sleep(3600)
    except KeyboardInterrupt:
        pass
