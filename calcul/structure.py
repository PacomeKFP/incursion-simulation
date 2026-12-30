"""Structure interne d'une Terre : equilibre hydrostatique + equation d'etat de Tillotson.

Unites internes : longueur 1000 km (Mm), temps 1000 s (ks), masse 1e21 kg.
On en deduit : vitesse km/s, densite g/cm3, pression GPa, energie massique MJ/kg.
"""
import json
import numpy as np

G = 0.06674            # Mm^3 / (1e21 kg . ks^2)
M_TERRE = 5972.2       # 1e21 kg
R_TERRE = 6.371        # Mm
FRACTION_NOYAU = 0.325

# rho0, A, B, E0, Eiv, Ecv, a, b, alpha, beta, cv
EOS = {
    "fer":     dict(r0=7.86, A=128.0, B=105.0, E0=9.5,   Eiv=1.42, Ecv=8.45, a=.5, b=1.5, al=5., be=5., cv=0.75e-3),
    "dunite":  dict(r0=3.32, A=131.0, B=49.0,  E0=550.0, Eiv=4.50, Ecv=15.0, a=.5, b=1.4, al=5., be=5., cv=1.20e-3),
    "granite": dict(r0=2.70, A=18.0,  B=18.0,  E0=16.0,  Eiv=3.50, Ecv=18.0, a=.5, b=1.3, al=5., be=5., cv=1.20e-3),
    "basalte": dict(r0=2.70, A=26.7,  B=26.7,  E0=487.0, Eiv=4.72, Ecv=18.2, a=.5, b=1.5, al=5., be=5., cv=1.20e-3),
}


def pression(rho, u, m):
    p = EOS[m]
    eta = rho / p["r0"]
    mu = eta - 1.0
    w0 = 1.0 + u / (p["E0"] * eta * eta)
    pc = (p["a"] + p["b"] / w0) * rho * u + p["A"] * mu + p["B"] * mu * mu
    nu = 1.0 / eta - 1.0
    ge = np.exp(-p["al"] * nu * nu)
    pe = p["a"] * rho * u + (p["b"] * rho * u / w0 + p["A"] * mu * np.exp(-p["be"] * nu)) * ge
    x = np.clip((u - p["Eiv"]) / (p["Ecv"] - p["Eiv"]), 0, 1)
    return np.where(eta >= 1, pc, (1 - x) * pc + x * pe)


def courbe_froide(m, rmax=30.0, n=6000):
    """Energie a T=0 le long de du/drho = P/rho^2, depuis rho0."""
    p = EOS[m]
    haut = np.linspace(p["r0"], rmax, n)
    uh = np.zeros(n)
    for i in range(1, n):
        d = haut[i] - haut[i - 1]
        k1 = pression(haut[i - 1], uh[i - 1], m) / haut[i - 1] ** 2
        rm = haut[i - 1] + d / 2
        k2 = pression(rm, uh[i - 1] + k1 * d / 2, m) / rm ** 2
        uh[i] = uh[i - 1] + k2 * d
    return haut, uh


FROID = {m: courbe_froide(m) for m in EOS}


def u_froid(rho, m):
    r, u = FROID[m]
    return np.interp(rho, r, u, left=0.0)


def geotherme(r, R, Rn):
    """Temperature (K) : lithosphere, adiabat du manteau, saut a la base, noyau."""
    if r > Rn:
        prof = (R - r) * 1000.0
        if prof < 100:
            return 300 + 13.0 * prof
        x = (prof - 100) / max((R - Rn) * 1000.0 - 100, 1)
        return 1600 + 1000 * x + 1200 * max(0.0, (x - 0.93) / 0.07) ** 2
    return 4000 + 1500 * (1 - (r / Rn) ** 2)


def densite(P, T, m, r_devine):
    """Inverse P(rho, u_froid(rho)+cv T) par Newton amorti."""
    r = r_devine
    cv = EOS[m]["cv"]
    for _ in range(60):
        f = pression(r, u_froid(r, m) + cv * T, m) - P
        dr = 1e-4 * r
        g = (pression(r + dr, u_froid(r + dr, m) + cv * T, m) - P - f) / dr
        pas = np.clip(f / g, -0.2 * r, 0.2 * r)
        r -= pas
        if abs(pas) < 1e-9 * r:
            break
    return float(r)


def integre(Pc, manteau, M=M_TERRE, fn=FRACTION_NOYAU, dr=0.004, Rg=6.4, Rng=3.5):
    r, m, P, mat = 1e-6, 0.0, Pc, "fer"
    rho = densite(P, 5500, mat, 13.0)
    prof = []
    Rn = None
    while P > 0 and r < 12:
        T = geotherme(r, Rg, Rn if Rn else Rng) if mat == "fer" else geotherme(r, Rg, Rn)
        if mat == "fer" and m >= fn * M:
            mat, Rn = manteau, r
            rho = densite(P, T, mat, 5.5)
        rho = densite(P, T, mat, rho)
        prof.append((r, m, P, rho, T, 0 if mat == "fer" else 1))
        g = G * m / r ** 2
        # point milieu
        rm = r + dr / 2
        mm = m + 4 * np.pi * r * r * rho * dr / 2
        Pm = P - rho * g * dr / 2
        rhom = densite(max(Pm, 0), T, mat, rho)
        m += 4 * np.pi * rm * rm * rhom * dr
        P -= rhom * G * mm / rm ** 2 * dr
        r += dr
        if m > M:
            break
    return np.array(prof), m, P, r, Rn


def resout(manteau):
    Rg, Rng = 6.4, 3.5
    lo, hi = 150.0, 700.0
    for _ in range(26):
        Pc = 0.5 * (lo + hi)
        prof, m, P, R, Rn = integre(Pc, manteau, Rg=Rg, Rng=Rng, dr=0.01)
        if P <= 0:      # surface atteinte avant toute la masse : pression centrale trop faible
            lo = Pc
        else:
            hi = Pc
        Rg, Rng = R, Rn or Rng
    prof, m, P, R, Rn = integre(hi, manteau, Rg=Rg, Rng=Rng, dr=0.004)
    return hi, prof, m, R, Rn


if __name__ == "__main__":
    print("reference PREM : R 6371 km, noyau 3480 km, P centre 364 GPa, rho centre 13.09")
    best = None
    for man in ("dunite", "basalte", "granite"):
        Pc, prof, m, R, Rn = resout(man)
        print(f"{man:8s} R {R*1000:6.0f} km  noyau {Rn*1000:5.0f} km  Pc {Pc:5.0f} GPa  rho_c {prof[0,3]:5.2f}"
              f"  P(CMB) {prof[prof[:,5]==0][-1,2]:4.0f} GPa  rho manteau {prof[prof[:,5]==1][0,3]:.2f}->{prof[-1,3]:.2f}"
              f"  M {m/M_TERRE:.4f}  g {G*m/R**2:.2f} m/s2")
        if best is None:
            best = (man, Pc, prof, m, R, Rn)
    man, Pc, prof, m, R, Rn = best
    np.save("calcul/profil.npy", prof)
    json.dump(dict(manteau=man, R_km=R * 1000, Rnoyau_km=Rn * 1000, Pc_GPa=Pc, rho_c=float(prof[0, 3]),
                   g=float(G * m / R ** 2), M=float(m)), open("calcul/profil.json", "w"), indent=1)
