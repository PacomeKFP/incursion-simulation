"""Petit serveur local (127.0.0.1 uniquement) : sert les pages du calcul et enregistre les resultats."""
import http.server, os, re, sys
ICI = os.path.dirname(os.path.abspath(__file__))
RACINE = os.path.dirname(ICI)
SORTIE = sys.argv[2] if len(sys.argv) > 2 else os.path.join(RACINE, "calcul", "sortie")
os.makedirs(SORTIE, exist_ok=True)

class H(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, p):
        p = p.split("?")[0].split("#")[0]
        if p.startswith("/sortie/"):
            return os.path.join(SORTIE, *[x for x in p[8:].split("/") if x and x != ".."])
        return os.path.join(RACINE, *[x for x in p.split("/") if x and x != ".."])
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        self.send_header("Cross-Origin-Opener-Policy", "same-origin")
        self.send_header("Cross-Origin-Embedder-Policy", "require-corp")
        super().end_headers()
    def do_POST(self):
        m = re.fullmatch(r"/sauve/([A-Za-z0-9_\-]+)/([A-Za-z0-9_\-.]+)", self.path)
        n = int(self.headers.get("Content-Length", 0)); d = self.rfile.read(n)
        if not m:
            self.send_response(400); self.end_headers(); return
        dos = os.path.join(SORTIE, m[1]); os.makedirs(dos, exist_ok=True)
        with open(os.path.join(dos, m[2]), "ab" if m[2].endswith(".log") else "wb") as f: f.write(d)
        self.send_response(204); self.end_headers()
    def log_message(self, *a): pass

http.server.ThreadingHTTPServer(("127.0.0.1", int(sys.argv[1])), H).serve_forever()
