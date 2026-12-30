"""Assemble la page et ses donnees en un seul fichier HTML autonome (ouverture par double-clic, sans serveur).
usage : python outils/assemble.py "<sortie.html>"
"""
import base64, os, re, sys
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "app"); lit = lambda n: open(os.path.join(R, n), encoding="utf8").read(); b64 = lambda n: base64.b64encode(open(os.path.join(R, n), "rb").read()).decode()
h = lit("index.html"); h = h.replace('<link rel="stylesheet" href="style.css">', "<style>\n"+lit("style.css")+"\n</style>")
noms = ["data/meta.json", "data/modele.bin"]+["data/"+f for f in sorted(os.listdir(os.path.join(R, "data"))) if f.startswith("bloc-")]+["textures/jour.jpg", "textures/nuit.jpg", "textures/masques.jpg"]
emb = "<script>window.EMBARQUE={}</script>\n"+"\n".join('<script>EMBARQUE["%s"]="%s"</script>' % (n, b64(n)) for n in noms)
js = re.findall(r'<script src="(js/[^"]+)"></script>', h); assert len(js) == 10, js
i = h.index('<script src="js/'); corps = h[:i]+emb+"\n"
for f in js:
    s = lit(f); assert "</script" not in s, f; corps += "<script>\n"+s+"\n</script>\n"
corps += "</body>\n</html>\n"; open(sys.argv[1], "w", encoding="utf8", newline="\n").write(corps); print(sys.argv[1], round(os.path.getsize(sys.argv[1])/1048576, 1), "Mo")
