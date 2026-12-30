"""Conditions initiales : une Terre en coquilles spheriques de particules de masse egale.
usage : python prepare.py <nom> <particules par Terre> <sortie>"""
import json, os, sys
import numpy as np
import structure as S

ICI = os.path.dirname(os.path.abspath(__file__))
c = json.load(open(os.path.join(ICI, "calibre.json")))
S.EOS["noyau"]   = dict(S.EOS["fer"],    r0=c["r0n"], A=128.0*c["kn"], B=105.0*c["kn"])
S.EOS["manteau"] = dict(S.EOS["dunite"], r0=c["r0m"], A=131.0*c["km"], B=49.0*c["km"])
for m in ("noyau", "manteau"): S.FROID[m] = S.courbe_froide(m, rmax=40.0, n=4000)

def profil(dr=0.004):
    f = os.path.join(ICI, "profil.npy")
    if os.path.exists(f): return np.load(f)
    R, Rn = 6.371, 3.485
    grille = {m: np.linspace(S.EOS[m]["r0"]*0.93, 22, 6000) for m in ("noyau", "manteau")}
    def inv(P, T, m):
        r = grille[m]; return float(np.interp(P, S.pression(r, S.u_froid(r, m)+S.EOS[m]["cv"]*T, m), r))
    # tables de densite le long du geotherme, une par rayon grossier : P(rho) depend peu de T
    Ts = np.linspace(300, 6000, 58)
    tab = {m: [S.pression(grille[m], S.u_froid(grille[m], m)+S.EOS[m]["cv"]*T, m) for T in Ts] for m in grille}
    def rho(P, T, m):
        k = np.clip((T-300)/100, 0, 56.999); i = int(k); f = k-i
        return (1-f)*np.interp(P, tab[m][i], grille[m]) + f*np.interp(P, tab[m][i+1], grille[m])
    def tir(Pc):
        r, P, mat, rn = dr/2, Pc, "noyau", Rn; ro = rho(P, 5500, mat); m = 4/3*np.pi*r**3*ro; L = []
        while m < S.M_TERRE and P > 0 and r < 9:
            if mat == "noyau" and m >= S.FRACTION_NOYAU*S.M_TERRE: mat, rn = "manteau", r
            T = S.geotherme(r, R, rn if mat == "manteau" else max(Rn, r+1e-6)); ro = rho(P, T, mat)
            L.append((r, m, P, ro, T, 0 if mat == "noyau" else 1))
            rh = r+dr/2; mh = m+2*np.pi*r*r*ro*dr; Ph = P-ro*S.G*m/r**2*dr/2; ro = rho(max(Ph, 0), T, mat)
            m += 4*np.pi*rh*rh*ro*dr; P -= ro*S.G*mh/rh**2*dr; r += dr
        return np.array(L), P
    lo, hi = 300., 430.
    for _ in range(16):
        x = .5*(lo+hi); L, P = tir(x)
        if P <= 0: lo = x
        else: hi = x
    L, P = tir(hi); np.save(f, L); return L

def terre(Ne, graine=3):
    p = profil(); r, m, P, rho, T, mat = p.T
    M = S.M_TERRE; mp = M/Ne; rng = np.random.default_rng(graine)
    X, RHO, U, MAT = [], [], [], []
    for couche, nom in ((0, "noyau"), (1, "manteau")):
        k = mat == couche; rk, mk, rhok, Tk = r[k], m[k], rho[k], T[k]
        s = np.concatenate([[0], np.cumsum(np.diff(rk)/(mp/rhok[:-1])**(1/3))])
        n = max(2, int(round(s[-1])))
        bords = np.interp(np.linspace(0, s[-1], n+1), s, rk)
        m0 = 0 if couche == 0 else S.FRACTION_NOYAU*M
        mb = np.interp(bords, rk, mk); mb[0] = m0; mb[-1] = S.FRACTION_NOYAU*M if couche == 0 else M
        reste = 0.0
        for i in range(n):
            q = (mb[i+1]-mb[i])/mp + reste; c_ = max(1, int(round(q))); reste = q-c_
            rm = np.interp(.5*(mb[i]+mb[i+1]), mk, rk)
            if c_ < 5 and i == 0: rm *= .6
            j = np.arange(c_)+.5; z = 1-2*j/c_; f = np.pi*(1+5**.5)*j
            d = np.stack([np.sqrt(1-z*z)*np.cos(f), np.sqrt(1-z*z)*np.sin(f), z], 1)
            Q, _ = np.linalg.qr(rng.normal(size=(3, 3))); d = d@Q
            X.append(d*rm); ro = np.interp(rm, rk, rhok); t = np.interp(rm, rk, Tk)
            RHO.append(np.full(c_, ro)); U.append(np.full(c_, S.u_froid(ro, nom)+S.EOS[nom]["cv"]*t)); MAT.append(np.full(c_, couche))
    X = np.concatenate(X); RHO = np.concatenate(RHO); U = np.concatenate(U); MAT = np.concatenate(MAT)
    X -= X.mean(0)
    return X, RHO, U, MAT, M/len(X)

def ecrit(dossier, X, V, RHO, U, MAT, mp, conf):
    os.makedirs(dossier, exist_ok=True); N = len(X)
    a = np.zeros((N, 9), np.float32); a[:, :3] = X; a[:, 3:6] = V; a[:, 6] = RHO; a[:, 7] = U; a[:, 8] = MAT
    a.tofile(os.path.join(dossier, "init.bin"))
    e = {n: S.EOS[n] for n in ("noyau", "manteau")}
    json.dump(dict(N=N, mp=mp, G=S.G, eos=e, **conf), open(os.path.join(dossier, "conf.json"), "w"), indent=1)

if __name__ == "__main__":
    nom, Ne = sys.argv[1], int(sys.argv[2]); sortie = sys.argv[3]
    X, RHO, U, MAT, mp = terre(Ne)
    p = profil(); print("profil : R %.0f km, noyau %.0f km, Pc %.1f GPa, rho_c %.2f, rho_surface %.2f" % (p[-1,0]*1e3, p[p[:,5]==0][-1,0]*1e3, p[0,2], p[0,3], p[-1,3]))
    esp = (mp/3.9)**(1/3)
    print("N", len(X), " masse particule %.3e kg" % (mp*1e21), " espacement surface %.0f km" % (esp*1e3), " fer %.3f" % (MAT == 0).mean())
    ecrit(os.path.join(sortie, nom), X, np.zeros_like(X), RHO, U, MAT, mp,
          dict(DT=0.025, eps=0.6*esp, eta=1.3, hmax=1.6*1.3*esp, alpha=1.5, beta=3.0,
               amorti=[[0, 5.0, 0.4]], fin=9.0, images=[[0, 9.0, 0.5]]))
