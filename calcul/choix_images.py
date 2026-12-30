"""Choix des images a conserver : on retire une image si l'interpolation de la page (Hermite, tangentes a trois points)
la retrouve assez bien. usage : choix_images.py <dossier du run> <seuil km (99e centile)> <sortie.json> [instant du premier contact, ks]
Avec l'instant du contact : cadence fixe jusqu'a 85 min apres le choc, selection par l'erreur ensuite."""
import json, sys, numpy as np
from concurrent.futures import ProcessPoolExecutor
D, seuil, out = sys.argv[1], float(sys.argv[2])/1e3, sys.argv[3]; J = json.load(open(D+"/journal.json")); T = np.array([j["t"] for j in J]); SOUS = slice(None, None, 9)
def lit(k): return np.fromfile(D+"/f%04d.bin" % k, np.float32).reshape(-1, 8)[SOUS, :3].astype(np.float64)
def poids(t0, t1, t2, t3, t):
    h, h0, h1 = t2-t1, t1-t0, t3-t2; s = (t-t1)/h; s2, s3 = s*s, s*s*s; m1, m2 = np.zeros(4), np.zeros(4); k = 1/(h0+h)
    m1[0] = -h/h0*k; m1[2] = h0/h*k; m1[1] = -m1[0]-m1[2]; k = 1/(h1+h); m2[1] = -h1/h*k; m2[3] = h/h1*k; m2[2] = -m2[1]-m2[3]
    w = (s3-2*s2+s)*h*m1+(s3-s2)*h*m2; w[1] += 2*s3-3*s2+1; w[2] += 3*s2-2*s3; return w
def erreur(a):
    q, ks = a; X = [lit(k) for k in q]; e = 0                      # q : quatre images gardees encadrant ; ks : images retirees entre q[1] et q[2]
    for k in ks: w = poids(*T[list(q)], T[k]); d = np.linalg.norm(sum(w[i]*X[i] for i in range(4))-lit(k), axis=1); e = max(e, np.percentile(d, 99))
    return e
if __name__ == "__main__":
    g = list(range(len(T))); 
    with ProcessPoolExecutor(7) as ex:
        for tour in range(4):                                      # chaque tour tente de retirer une image sur deux
            cand = list(range(2, len(g)-2, 2)); tests = [((g[c-3] if c >= 3 else g[0], g[c-1], g[c+1], g[min(c+3, len(g)-1)]), [k for k in range(g[c-1]+1, g[c+1])]) for c in cand]
            tests = [((q if len(set(q)) == 4 else (q[0], q[1], q[2], q[3])), ks) for q, ks in tests]; ok = [len(set(q)) == 4 for q, _ in tests]
            er = list(ex.map(erreur, [t for t, o in zip(tests, ok) if o], chunksize=4)); it = iter(er); er = [next(it) if o else 9 for o in ok]
            ret = {g[c] for c, e in zip(cand, er) if e < seuil and (T[g[c+1]]-T[g[c-1]]) <= 1.01}; g = [k for k in g if k not in ret]; print("tour", tour, "retirees", len(ret), "restent", len(g))
            if not ret: break
    tc = float(sys.argv[4]) if len(sys.argv) > 4 else 3.8297; mn = (T-tc)/.06
    if len(sys.argv) > 4:
        f = []
        for a, b, d in ((-99, -6, .3), (-6, 15, .1), (15, 85, .15)):
            for k in range(len(T)):
                if a <= mn[k] < b and (not f or T[k]-T[f[-1]] >= d-1e-3): f.append(k)
        g = f+[k for k in g if mn[k] >= 85 and k > f[-1]+1]+([len(T)-1] if g[-1] != len(T)-1 else [])
    for a, b in ((-70, -6), (-6, 15), (15, 85), (85, 260), (260, 320), (320, 425), (425, 520), (520, 660), (660, 940)): n = [k for k in g if a <= mn[k] < b]; print(f"T {a:+d} a {b:+d} min : {len(n)} images")
    json.dump(g, open(out, "w"))
