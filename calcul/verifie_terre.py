"""Compare une Terre relaxee (SPH) au profil hydrostatique 1D et a PREM. usage : verifie_terre.py <run> [image]"""
import json, os, sys, glob, numpy as np
import structure as S, prepare as Q
D = os.path.join(sys.argv[2] if len(sys.argv) > 2 else "", sys.argv[1])
F = sorted(glob.glob(os.path.join(D, "f*.bin"))); a = np.fromfile(F[-1], np.float32).reshape(-1, 8)
i0 = np.fromfile(os.path.join(D, "init.bin"), np.float32).reshape(-1, 9); mat = i0[:, 8].astype(int); mp = json.load(open(os.path.join(D, "conf.json")))["mp"]
x = a[:, :3]-a[:, :3].mean(0); r = np.linalg.norm(x, axis=1); rho, u = a[:, 6], a[:, 7]
P = np.where(mat == 0, S.pression(rho, u, "noyau"), S.pression(rho, u, "manteau")); P = np.maximum(P, 0)
p = Q.profil(); print("  r km   rho SPH  rho 1D   P SPH   P 1D  (GPa)")
for lo in np.arange(0, 6.4, 0.8):
    k = (r >= lo) & (r < lo+.8)
    if k.sum() < 3: continue
    rm = r[k].mean(); print(f"{rm*1e3:6.0f}  {rho[k].mean():7.2f} {np.interp(rm, p[:,0], p[:,3]):7.2f}  {P[k].mean():7.1f} {np.interp(rm, p[:,0], p[:,2]):7.1f}")
esp = (mp/3.9)**(1/3); R = np.sort(r)[-len(r)//30:].mean()+esp/2
g = S.G*mp*len(r)/R**2
print(f"rayon {R*1e3:.0f} km (reel 6371) | noyau {np.sort(r[mat==0])[-60:].mean()*1e3+esp*400:.0f} km (reel 3480) | pression centre {np.sort(P)[-8:].mean():.0f} GPa (reel 364) | g surface {g:.2f} m/s2 (reel 9.82) | vitesse residuelle rms {np.sqrt((a[:,3:6]**2).sum(1).mean())*1e3:.0f} m/s")
