"""Compresse un calcul pour la page : positions 16 bits (pas de 10 puis 15 km), temperature et densite logarithmiques.

usage : emballe.py <sortie> <run> <dossier app/data> <images.json>   (liste des images conservees, voir choix_images.py)
Chaque bloc de B images est autonome (gzip) : 1re image codee par difference avec la particule voisine,
2e avec le deplacement de la voisine, suivantes par extrapolation lineaire dans le temps.
"""
import glob, gzip, json, os, sys
import numpy as np
from concurrent.futures import ProcessPoolExecutor
from scipy.integrate import solve_ivp
import structure as S, prepare as Q
import scenario as SC

QP = (0.010, 0.015)  # pas de position en Mm : jusqu'a 85 min apres le contact, puis au-dela
T_PAS = 8.93        # ks
B = 20              # images par bloc

def temperature(rho, u, mat):
    T = np.zeros(len(rho))
    for k, n in ((0, "noyau"), (1, "manteau")):
        m = mat == k; T[m] = np.maximum(u[m]-S.u_froid(rho[m], n), 0)/S.EOS[n]["cv"]
    return T
def qT(T): return np.clip(np.floor(16*np.log2(np.maximum(T, 300)/300)+.5), 0, 255)
def qR(r): return np.clip(np.floor(4*np.log2(np.maximum(r, 1e-3)/1e-3)+.5), 0, 63)
def zz(d): d = d.astype(np.int32); return ((d << 1) ^ (d >> 31)).astype(np.uint32)

def morton(x):
    q = np.clip(((x+6.6)/13.2*1024).astype(np.int64), 0, 1023); m = np.zeros(len(x), np.int64)
    for b in range(10):
        for a in range(3): m |= ((q[:, a] >> b) & 1) << (3*b+a)
    return m

def densite(a):
    """Densite locale par sommation (noyau de Wendland C2) : distingue corps, surface et debris isoles."""
    from scipy.spatial import cKDTree
    x, mp, h = a; t = cKDTree(x); p = t.query_pairs(2*h, output_type="ndarray"); d = np.sqrt(((x[p[:, 0]]-x[p[:, 1]])**2).sum(1))/h
    w = 21/(16*np.pi*h**3)*(1-d/2)**4*(2*d+1); r = np.bincount(p[:, 0], w, len(x))+np.bincount(p[:, 1], w, len(x))
    return (mp*(r+21/(16*np.pi*h**3))).astype(np.float32)

def bloc(a):
    num, P, TR, tt = a          # P (nb, N, 3) entiers, TR (nb, N) = T | rho<<8
    nb, N, _ = P.shape; sorties = []
    for k in range(nb):
        x = P[k].astype(np.int64)
        if k == 0: pred = np.zeros_like(x); pred[1:] = x[:-1]
        elif k == 1:
            d = x-P[0]; pred = P[0].astype(np.int64).copy(); pred[1:] += d[:-1]
        else:
            r = (tt[k]-tt[k-1])/(tt[k-1]-tt[k-2]); pred = np.floor(P[k-1]+(P[k-1].astype(np.float64)-P[k-2])*r+.5).astype(np.int64)
        res = zz(((x-pred+32768) & 65535)-32768).T   # 3 plans, difference modulo 2^16 : exacte meme en bord de domaine
        lo, hi = (res & 255).astype(np.uint8), ((res >> 8) & 255).astype(np.uint8),
        t = TR[k].astype(np.int64)
        if k == 0: tp = np.concatenate([[0], t[:-1]])
        else: tp = TR[k-1].astype(np.int64)
        dt = zz((t & 255)-(tp & 255)); dr = zz((t >> 8)-(tp >> 8))
        sorties += [lo.tobytes(), hi.tobytes(), (dt & 255).astype(np.uint8).tobytes(), (dr & 255).astype(np.uint8).tobytes(), (dt >> 8).astype(np.uint8).tobytes()]
    return num, gzip.compress(b"".join(sorties), 9, mtime=0)

def lit(D, k): return np.fromfile(os.path.join(D, "f%04d.bin" % k), np.float32).reshape(-1, 8)

if __name__ == "__main__":
    sortie, run, app = sys.argv[1:4]; pris = json.load(open(sys.argv[4]))
    D = os.path.join(sortie, run); os.makedirs(app, exist_ok=True); c = json.load(open(os.path.join(D, "conf.json"))); J = json.load(open(os.path.join(D, "journal.json")))
    n = c["terre"]["n"]; N = 3*n; mp = c["mp"]
    X0 = np.fromfile(os.path.join(D, "modele.bin"), np.float32).reshape(-1, 3); mat1 = np.fromfile(os.path.join(D, "init.bin"), np.float32).reshape(-1, 9)[:n, 8].astype(int)
    o = np.argsort(morton(X0), kind="stable"); perm = np.concatenate([o, o+n, o+2*n]); mat = np.tile(mat1[o], 3)
    # chaque bloc a un seul pas de position : la premiere partie est completee pour finir sur une frontiere de bloc
    nb1 = sum(J[k]["t"] < T_PAS for k in pris); pasb = [QP[0] if (b+1)*B <= nb1+B-1 and b*B < nb1 else QP[1] for b in range((len(pris)+B-1)//B)]; pasi = [pasb[i//B] for i in range(len(pris))]
    hs = 1.15*(mp/3.6)**(1/3)
    with ProcessPoolExecutor(7) as ex: RS = list(ex.map(densite, [(lit(D, k)[perm, :3].astype(np.float32), mp, hs) for k in pris], chunksize=2))
    T0 = None; P = np.zeros((len(pris), N, 3), np.int32); TR = np.zeros((len(pris), N), np.int32); tt = []; diag = []; prevT = None
    fer = mat == 0
    for i, k in enumerate(pris):
        a = lit(D, k)[perm]; x, v, rho, u = a[:, :3].astype(np.float64), a[:, 3:6].astype(np.float64), a[:, 6].astype(np.float64), a[:, 7].astype(np.float64)
        P[i] = np.clip(np.floor(x/pasi[i]+.5), -32767, 32767); P[i][(np.abs(P[i]) > 32000).any(1)] = 32767; T = temperature(rho, u, mat); q = qT(T); r = qR(RS[i])
        if prevT is not None:       # hysteresis : on ne change de niveau que si l'ecart depasse 0,8 pas
            f = 16*np.log2(np.maximum(T, 300)/300); g = np.abs(f-prevT) < .8; q[g] = prevT[g]
        prevT = q.copy(); TR[i] = q.astype(np.int32) | (r.astype(np.int32) << 8); tt.append(float(f"{J[k]['t']:.8g}"))
        pr = np.where(fer, S.pression(rho, u, "noyau"), S.pression(rho, u, "manteau")); j = J[k]
        co = [x[(np.arange(N)//n == e) & fer].mean(0).tolist() for e in range(3)]; vo = [v[(np.arange(N)//n == e) & fer].mean(0).tolist() for e in range(3)]
        ce = [x[e*n:(e+1)*n].mean(0).tolist() for e in range(3)]
        dQ = mp*(np.einsum("ni,nj->ij", x, v)+np.einsum("ni,nj->ij", v, x)); dQ -= np.eye(3)*np.trace(dQ)/3
        man = ~fer
        diag.append(dict(t=j["t"], K=j["K"], U=j["U"], W=j["W"], E=j["E"], Lz=j["L"][2], P=float(np.linalg.norm(j["P"])), coeur=co, vcoeur=vo, centre=ce, dQ=dQ.ravel().tolist(),
                         Tmoy=float(T[man].mean()), T99=float(np.percentile(T, 99.5)), Pmax=float(np.percentile(pr, 99.95)), vap=float((u[man] > S.EOS["manteau"]["Eiv"]).mean()), fondu=float((T[man] > 2900).mean()),
                         r90=float(np.percentile(np.linalg.norm(x-np.median(x, 0), axis=1), 90)), vmax=j["vmax"]))
    tt = np.array(tt)
    lots = [(b, P[b*B:(b+1)*B], TR[b*B:(b+1)*B], tt[b*B:(b+1)*B]) for b in range((len(pris)+B-1)//B)]
    with ProcessPoolExecutor(6) as ex: R = sorted(ex.map(bloc, lots))
    for f in glob.glob(os.path.join(app, "bloc-*.bin")): os.remove(f)
    tailles = []
    for b, z in R: open(os.path.join(app, "bloc-%02d.bin" % b), "wb").write(z); tailles.append(len(z))
    # ondes gravitationnelles : P = G/(5 c^5) <Q'''ij Q'''ij>
    dq = np.array([d.pop("dQ") for d in diag]); q3 = np.gradient(np.gradient(dq, tt, axis=0), tt, axis=0)
    pg = 6.674e-11/(5*2.99792458e8**5)*(q3**2).sum(1)*(1e21*1e12/1e9)**2     # (1e21 kg . Mm^2 / ks^3)^2 -> SI
    for d, p in zip(diag, pg): d["Pog"] = float(p)
    # approche a trois corps, en remontant le temps depuis l'etat initial du calcul
    y0 = np.concatenate([np.array(c["terre"]["X"]).ravel(), np.array(c["terre"]["V"]).ravel()])
    s = solve_ivp(SC.corps3, [0, -48*3.6], y0, rtol=1e-11, atol=1e-10, dense_output=True)
    ta = -(np.linspace(0, 1, 161)**2.2)[::-1]*48*3.6; ya = s.sol(ta).T
    st = np.concatenate([np.round(X0[o]*1000).astype("<i2").ravel().tobytes() and np.frombuffer(np.round(X0[o]*1000).astype("<i2").tobytes(), np.uint8), mat1[o].astype(np.uint8)])
    open(os.path.join(app, "modele.bin"), "wb").write(st.tobytes())
    ar = lambda v, p=5: [float(f"{float(q):.{p}g}") for q in np.ravel(v)]
    meta = dict(n=n, N=N, mp=mp, pasBloc=pasb, imagesParBloc=B, blocs=len(R), octets=tailles, t=ar(tt, 8), rayon=6.371,
                terre=dict(omega=c["terre"]["omega"], rot=c["terre"]["rot"], X=c["terre"]["X"], V=c["terre"]["V"]),
                approche=dict(t=ar(ta, 9), x=ar(ya[:, :9], 9), v=ar(ya[:, 9:], 8)),
                journal={k: ar([d[k] for d in diag], 7) for k in ("K", "U", "W", "E", "Lz", "P", "coeur", "vcoeur", "centre", "Tmoy", "T99", "Pmax", "vap", "fondu", "r90", "vmax", "Pog")},
                calcul=dict(pasGravite=J[-1]["pas"], pasHydro=J[-1]["sous"], duree=J[-1]["mur"], eos=c["eos"]))
    json.dump(meta, open(os.path.join(app, "meta.json"), "w"), separators=(",", ":"))
    print(len(pris), "images,", len(R), "blocs,", round(sum(tailles)/1048576, 1), "Mo soit", round(sum(tailles)/len(pris)/N, 2), "octet par particule et par image; meta", round(os.path.getsize(os.path.join(app, "meta.json"))/1024), "ko")
