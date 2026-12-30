"""Etat final : masse du corps central, disque lie, matiere echappee, periode de rotation. usage : bilan_final.py <dossier du run> [image]"""
import json, sys, numpy as np
import structure as St
D = sys.argv[1]; J = json.load(open(D+"/journal.json")); k = int(sys.argv[2]) if len(sys.argv) > 2 else len(J)-1
a = np.fromfile(D+"/f%04d.bin" % k, np.float32).reshape(-1, 8); mp = json.load(open(D+"/conf.json"))["mp"]; N = len(a); G = St.G; RT = 6.371
mat = np.fromfile(D+"/init.bin", np.float32).reshape(-1, 9)[:, 8].astype(int); x, v = a[:, :3].astype(float), a[:, 3:6].astype(float)
dens = a[:, 6] > 2.2; c = np.median(x[dens], 0); vc = v[np.linalg.norm(x-c, axis=1) < RT].mean(0)
for _ in range(5): m = np.linalg.norm(x-c, axis=1) < 1.5*RT; c = x[m].mean(0); vc = v[m].mean(0)
r = x-c; w = v-vc; d = np.linalg.norm(r, axis=1); o = np.argsort(d); Mr = np.empty(N); Mr[o] = np.arange(1, N+1)*mp
L = np.cross(r, w); lz = L[:, 2]; E = .5*(w**2).sum(1)-G*Mr/np.maximum(d, .3)
# rayon circulaire equivalent : r_c = lz^2/(G M). Particule dans le disque si r_c > rayon equatorial, liee, sinon planete
M = (d < 2.2*RT).sum()*mp; Req = 2.0*RT
for _ in range(30):
    rc = (L**2).sum(1)/(G*M); lie = E < 0; disque = lie & (rc > Req) & (d > .8*Req); pl = lie & ~disque; M = pl.sum()*mp
    q = pl & (np.abs(r[:, 2]) < .12*RT) & dens; Req = np.percentile(np.hypot(r[q, 0], r[q, 1]), 98)
R3 = np.percentile(np.abs(r[pl & dens & (np.hypot(r[:, 0], r[:, 1]) < .15*RT), 2]), 97)
om = lambda s: (lz[s]).sum()/(r[s, 0]**2+r[s, 1]**2).sum(); Me = 5972.2; Ml = 73.42
i1 = pl & (np.hypot(r[:, 0], r[:, 1]) < .5*RT); i2 = pl & dens
print(f"image {k}, T {(J[k]['t']-3.8297)/.06:+.0f} min")
print(f"planete {M/Me:.3f} M_Terre, rayon equatorial {Req*1e3:.0f} km, polaire {R3*1e3:.0f} km")
print(f"disque lie {disque.sum()*mp/Me:.4f} M_Terre = {disque.sum()*mp/Ml:.2f} M_Lune, dont fer {100*(disque & (mat == 0)).sum()/max(disque.sum(), 1):.1f} %")
print(f"echappe {(~lie).sum()*mp/Me:.4f} M_Terre = {(~lie).sum()*mp/Ml:.2f} M_Lune")
print(f"periode de rotation : ensemble {2*np.pi/om(i2)/3.6:.2f} h, coeur {2*np.pi/om(i1)/3.6:.2f} h")
gs = G*M/Req**2; print(f"pesanteur a l'equateur {gs-(om(i2)**2)*Req:.1f} m/s2 (attraction {gs:.1f}), au pole {G*M/R3**2:.1f}")
b = np.bincount(np.arange(N)//34000, pl); print("part de chaque Terre dans la planete", np.round(b/34000, 3)); fer = mat == 0; print("part du fer dans la planete", round((pl & fer).sum()/fer.sum(), 4))
