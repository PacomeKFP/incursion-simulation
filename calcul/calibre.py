"""Recalage de 4 parametres de Tillotson (rho0 et rigidite du noyau et du manteau) sur PREM."""
import json, numpy as np
from scipy.optimize import least_squares
import structure as S

CIBLE = dict(R=6.371, Rn=3.480, Pc=363.9, Pcmb=135.8)

def table(m, T):
    S.FROID[m] = S.courbe_froide(m, rmax=24.0, n=1500)
    r = np.linspace(S.EOS[m]["r0"]*0.93, 22.0, 3000)
    return S.pression(r, S.u_froid(r, m) + S.EOS[m]["cv"]*T, m), r

def modele(x, dr=0.02):
    S.EOS["noyau"]   = dict(S.EOS["fer"],    r0=x[0], A=128.0*x[1], B=105.0*x[1])
    S.EOS["manteau"] = dict(S.EOS["dunite"], r0=x[2], A=131.0*x[3], B=49.0*x[3])
    Pn, rn = table("noyau", 4800.0); Pm, rm = table("manteau", 2100.0)
    fn, M = S.FRACTION_NOYAU, S.M_TERRE
    def tir(Pc):
        r, m, P, Rn, Pcmb = dr/2, 0.0, Pc, None, None
        rho = np.interp(P, Pn, rn); m = 4/3*np.pi*r**3*rho
        while m < M and P > 0 and r < 9:
            if Rn is None and m >= fn*M: Rn, Pcmb = r, P
            t = (Pn, rn) if Rn is None else (Pm, rm)
            rho = np.interp(P, *t); g = S.G*m/r**2
            rh = r+dr/2; mh = m+4*np.pi*r*r*rho*dr/2; Ph = P-rho*g*dr/2
            rho = np.interp(Ph, *t)
            m += 4*np.pi*rh*rh*rho*dr; P -= rho*S.G*mh/rh**2*dr; r += dr
        return m, P, r, Rn, Pcmb
    lo, hi = 200.0, 600.0
    for _ in range(18):
        c = .5*(lo+hi); m, P, r, Rn, Pcmb = tir(c)
        if P <= 0: lo = c
        else: hi = c
    m, P, r, Rn, Pcmb = tir(hi)
    # correction continue du dernier pas : la masse manquante/en trop est etalee en surface
    r -= (m-M)/(4*np.pi*r*r*S.EOS["manteau"]["r0"])
    return np.array([r, Rn, hi, Pcmb])

c = np.array([CIBLE["R"], CIBLE["Rn"], CIBLE["Pc"], CIBLE["Pcmb"]])
sol = least_squares(lambda x: (modele(x)-c)/c*np.array([40, 15, 10, 10]), [7.2, 1.0, 3.7, 1.0], diff_step=0.02,
                    bounds=([6.3, .5, 3.2, .5], [8.2, 1.8, 4.3, 2.2]), max_nfev=14)
print("parametres rho0_noyau, rigidite_noyau, rho0_manteau, rigidite_manteau :", np.round(sol.x, 4))
print("R, Rn, Pc, Pcmb :", np.round(modele(sol.x), 3), " cible", c)
json.dump(dict(r0n=sol.x[0], kn=sol.x[1], r0m=sol.x[2], km=sol.x[3]), open("calibre.json", "w"))
