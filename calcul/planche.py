"""Planche-contact rapide : usage planche.py <sortie> <fichier png> <demi-largeur Mm> <run:image,image,...> ..."""
import sys, os, glob, json, numpy as np
from PIL import Image, ImageDraw
import structure as S, prepare as Q
def temp(rho, u, mat):
    T = np.zeros(len(rho))
    for k, n in ((0, "noyau"), (1, "manteau")):
        m = mat == k; T[m] = np.maximum(u[m]-S.u_froid(rho[m], n), 0)/S.EOS[n]["cv"]
    return T
def couleur(T, mat):
    x = np.clip((np.log10(np.maximum(T, 300))-3.1)/(4.5-3.1), 0, 1)[:, None]
    c = np.array([[60, 90, 130], [170, 50, 20], [255, 140, 30], [255, 240, 190], [210, 230, 255]], float); k = np.clip(x*4, 0, 3.999); i = k.astype(int)[:, 0]
    return c[i]*(1-(k-i[:, None]))+c[i+1]*(k-i[:, None])
def vue(a, mat, L, n=300, axe=2):
    x = a[:, :3]-0; T = temp(a[:, 6], a[:, 7], mat); col = couleur(T, mat); o = np.argsort(x[:, axe]); ax = [k for k in range(3) if k != axe]
    im = np.zeros((n, n, 3)); px = ((x[o][:, ax]/L*.5+.5)*n); sh = .55+.45*np.clip((x[o][:, axe]/8+1)/2, 0, 1); r = max(1, int(round(.30/L*n*(15000/len(a))**(1/3)*1.4)))
    for (u, v), c, s in zip(px, col[o], sh):
        i, j = int(n-1-v), int(u)
        if r <= i < n-r and r <= j < n-r: im[i-r:i+r+1, j-r:j+r+1] = c*s
    return im
if __name__ == "__main__":
    sortie, png, L = sys.argv[1], sys.argv[2], float(sys.argv[3]); lignes = []
    for spec in sys.argv[4:]:
        run, ims = spec.split(":"); D = os.path.join(sortie, run); mat = np.fromfile(os.path.join(D, "init.bin"), np.float32).reshape(-1, 9)[:, 8].astype(int)
        J = json.load(open(os.path.join(D, "journal.json"))); lig = []
        for k in ims.split(","):
            k = int(k); f = os.path.join(D, "f%04d.bin" % k)
            if not os.path.exists(f): continue
            a = np.fromfile(f, np.float32).reshape(-1, 8); im = Image.fromarray(vue(a, mat, L).astype(np.uint8)); ImageDraw.Draw(im).text((5, 4), f"{run} {J[k]['t']*1000/60:.0f} min", fill=(255, 255, 255)); lig.append(np.array(im))
        lignes.append(np.concatenate(lig, 1))
    w = max(l.shape[1] for l in lignes); lignes = [np.pad(l, ((0, 0), (0, w-l.shape[1]), (0, 0))) for l in lignes]
    Image.fromarray(np.concatenate(lignes, 0)).save(png)
