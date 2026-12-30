"""Relit les blocs comme la page (memes operations, memes temps arrondis) et compare aux positions d'origine."""
import gzip, json, sys, numpy as np
S, app = sys.argv[1], sys.argv[2]; m = json.load(open(app+"/meta.json")); N, n, B = m["N"], m["n"], m["imagesParBloc"]; T = m["t"]; J = json.load(open(S+"/journal.json")); TJ = np.array([j["t"] for j in J])
import emballe as E
X0 = np.fromfile(S+"/modele.bin", np.float32).reshape(-1, 3); o = np.argsort(E.morton(X0), kind="stable"); perm = np.concatenate([o, o+n, o+2*n])
dz = lambda v: (v >> 1) ^ -(v & 1)
def bloc(b):
    d = np.frombuffer(gzip.decompress(open(app+"/bloc-%02d.bin" % b, "rb").read()), np.uint8).astype(np.int64); nb = min(B, len(T)-b*B); c = 0; t = T[b*B:b*B+nb]; p1 = p2 = None; r = []
    for k in range(nb):
        lo, hi = d[c:c+3*N].reshape(3, N), d[c+3*N:c+6*N].reshape(3, N); c += 9*N; z = dz(lo | (hi << 8)).T
        if k == 0: a = np.cumsum(z, 0)
        elif k == 1: a = p1+np.cumsum(z, 0)
        else: q = (t[k]-t[k-1])/(t[k-1]-t[k-2]); a = np.floor(p1+(p1-p2)*q+.5).astype(np.int64)+z
        a = ((a+32768) & 65535)-32768; p2, p1 = p1, a
        i = int(np.argmin(abs(TJ-t[k]))); x = np.fromfile(S+"/f%04d.bin" % i, np.float32).reshape(-1, 8)[perm, :3].astype(float); v = np.clip(np.floor(x/m["pasBloc"][b]+.5), -32767, 32767); v[(np.abs(v) > 32000).any(1)] = 32767; r.append(int(np.abs(a-v).max()))
    return b, r
if __name__ == "__main__":
    from concurrent.futures import ProcessPoolExecutor
    with ProcessPoolExecutor(6) as ex:
        pire = 0
        for b, r in ex.map(bloc, range(m["blocs"])):
            pire = max(pire, max(r))
            if max(r): print("bloc", b, "ecarts max par image", r)
    print("ecart maximal :", pire, "unite ; pas par bloc (km)", [round(q*1e3) for q in m["pasBloc"]], ";", len(T), "images,", m["blocs"], "blocs")
