"""Trois Terres : approche a N corps, puis conditions initiales SPH a partir d'une Terre relaxee.
usage : scenario.py <run relaxe> <nom> <sortie> cle=valeur ...
  f      : fraction de la vitesse circulaire (0 = chute frontale, 1 = orbite stable)
  a,b,c  : facteurs de dissymetrie des trois distances au centre
  d0     : separation initiale (rayons terrestres) du calcul SPH
  rp     : distance minimale visee (rayons terrestres), remplace f et prolonge l'approche jusqu'a la distance Terre-Lune
  fin    : duree simulee (ks) ; cad : cadence d'enregistrement [[debut, fin, pas], ...] en ks
"""
import json, os, sys, glob, numpy as np
import structure as S, prepare as Q
from scipy.integrate import solve_ivp
RT = 6.371; GM = S.G*S.M_TERRE

def corps3(t, y):
    x = y[:9].reshape(3, 3); v = y[9:]; a = np.zeros((3, 3))
    for i in range(3):
        for j in range(3):
            if i != j: d = x[j]-x[i]; a[i] += GM*d/np.dot(d, d)**1.5
    return np.concatenate([v, a.ravel()])

def depart(d0, f, abc, incl=0.0):
    """Triangle presque equilateral de cote d0 (en RT), vitesses tangentielles f*v_circ, plan incline pour C."""
    d = d0*RT; r = d/np.sqrt(3); vc = np.sqrt(3*GM/d**3)*r
    x, v = [], []
    for k in range(3):
        t = 2*np.pi*k/3+np.pi/2; e = np.array([np.cos(t), np.sin(t), 0]); n = np.array([-np.sin(t), np.cos(t), 0])
        x.append(e*r*abc[k]+np.array([0, 0, incl*RT*(k == 2)])); v.append(n*vc*f)
    x, v = np.array(x), np.array(v); return x-x.mean(0), v-v.mean(0)

def chute(d0, rp, abc, incl=0.0, loin=60.3):
    """Chute depuis la distance Terre-Lune (loin, en RT) : vitesses de la solution homothetique de Lagrange
    de pericentre rp (RT, distance au centre), prises a la separation d0 puis dissymetrisees par abc."""
    ge = GM/np.sqrt(3); l = np.sqrt(2*ge*rp*RT); r0 = loin*RT/np.sqrt(3); x, v = [], []
    for k in range(3):
        r = d0*RT/np.sqrt(3); t = 2*np.pi*k/3+np.pi/2; e = np.array([np.cos(t), np.sin(t), 0]); n = np.array([-np.sin(t), np.cos(t), 0])
        vt = l/r; vr = -np.sqrt(max(2*ge*(1/r-1/r0)-vt*vt, 0)); x.append(e*r*abc[k]+np.array([0, 0, incl*RT*(k == 2)])); v.append(e*vr+n*vt)
    x, v = np.array(x), np.array(v); return x-x.mean(0), v-v.mean(0)

def rot(q):
    w, x, y, z = q/np.linalg.norm(q)
    return np.array([[1-2*(y*y+z*z), 2*(x*y-z*w), 2*(x*z+y*w)], [2*(x*y+z*w), 1-2*(x*x+z*z), 2*(y*z-x*w)], [2*(x*z-y*w), 2*(y*z+x*w), 1-2*(x*x+y*y)]])

if __name__ == "__main__":
    base, nom, sortie = sys.argv[1:4]; o = dict(f=.6, a=1., b=1., c=1., d0=4.5, inc=0., fin=36., img=0.12, img2=0.6, tc=12.)
    for k in sys.argv[4:]: q, w = k.split("="); o[q] = w if q == "cad" else float(w)
    D = os.path.join(sortie, base); a = np.fromfile(sorted(glob.glob(os.path.join(D, "f*.bin")))[-1], np.float32).reshape(-1, 8)
    i0 = np.fromfile(os.path.join(D, "init.bin"), np.float32).reshape(-1, 9); c = json.load(open(os.path.join(D, "conf.json")))
    x0 = a[:, :3]-a[:, :3].mean(0); n = len(x0)
    abc = (o["a"], o["b"], o["c"])
    X, V = chute(o["d0"], o["rp"], abc, o["inc"]) if "rp" in o else depart(o["d0"], o["f"], abc, o["inc"])
    if "rp" in o:   # remonte le temps jusqu'a la distance Terre-Lune
        b = solve_ivp(corps3, [0, -260], np.concatenate([X.ravel(), V.ravel()]), rtol=1e-10, atol=1e-9, dense_output=True)
        for h in (24, 48, 66):
            y = b.sol(-h*3.6)[:9].reshape(3, 3); print(f"   {h} h avant : distances", [int(np.linalg.norm(y[i]-y[j])*1e3) for i, j in ((0, 1), (1, 2), (2, 0))], "km")
    s = solve_ivp(corps3, [0, 40], np.concatenate([X.ravel(), V.ravel()]), rtol=1e-9, atol=1e-9, max_step=.02,
                  events=[lambda t, y: min(np.linalg.norm(y[0:3]-y[3:6]), np.linalg.norm(y[3:6]-y[6:9]), np.linalg.norm(y[6:9]-y[0:3]))-2*RT])
    te = s.t_events[0]; tc = te[0] if len(te) else -1
    if tc > 0:
        y = s.y_events[0][0]; xx = y[:9].reshape(3, 3); vv = y[9:].reshape(3, 3)
        dd = [np.linalg.norm(xx[i]-xx[j]) for i, j in ((0, 1), (1, 2), (2, 0))]; k = int(np.argmin(dd)); i, j = ((0, 1), (1, 2), (2, 0))[k]
        rel = vv[i]-vv[j]; e = (xx[i]-xx[j])/dd[k]; ang = np.degrees(np.arccos(abs(rel@e)/np.linalg.norm(rel)))
        print(f"{nom}: contact {'AB BC CA'.split()[k]} a {tc*1e3/60:.0f} min, vitesse relative {np.linalg.norm(rel):.1f} km/s, incidence {ang:.0f} deg, distances {np.array(dd)/RT}")
    P, Vv, RHO, U, M, ROT = [], [], [], [], [], []
    om = 0.07292115                                   # rotation terrestre, rad/ks
    for k in range(3):
        # axe des poles incline de 23,4 deg sur la normale du plan de chute, azimut propre a chaque Terre
        az, ti = np.radians([40, 160, 280][k]), np.radians(23.44)
        ax = np.array([-np.sin(az), np.cos(az), 0]); q = np.concatenate([[np.cos(ti/2)], np.sin(ti/2)*ax]); R = rot(q); ROT.append(R.tolist())
        d = x0@R.T; P.append(d+X[k]); Vv.append(V[k]+om*np.cross(R[:, 2], d)); RHO.append(a[:, 6]); U.append(a[:, 7]); M.append(i0[:, 8])
    esp = (c["mp"]/3.9)**(1/3)
    Q.ecrit(os.path.join(sortie, nom), np.concatenate(P), np.concatenate(Vv), np.concatenate(RHO), np.concatenate(U), np.concatenate(M), c["mp"],
            dict(DT=0.025, eps=0.6*esp, eta=1.3, hmax=1.6*1.3*esp, alpha=1.5, beta=3.0, fin=o["fin"],
                 images=json.loads(o["cad"]) if "cad" in o else [[0, o["tc"], o["img"]], [o["tc"], 1e9, o["img2"]]], scenario=o, terre=dict(n=n, omega=om, rot=ROT, X=X.tolist(), V=V.tolist())))
    x0.astype(np.float32).tofile(os.path.join(sortie, nom, "modele.bin"))
