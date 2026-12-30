// Mesures physiques faites en direct pendant la lecture : gravite, marees, Maxwell, relativite, rayonnement.
'use strict';
const PH = {
  G: 6.6743e-11, c: 299792458, mu0: 4e-7 * Math.PI, eps0: 8.8541878128e-12, sigma: 5.670374e-8,
  M: 5.9722e24, R: 6.371e6, mDip: 7.71e22        // moment magnetique terrestre (IGRF 2020), A.m2
};
{
  const GMu = 398.6, Gm = () => 0.06674 * D.meta.mp;               // Mm3/ks2

  // ---- masses regroupees en amas pour la carte graphique. Approche : trois planetes, chacune en deux spheres homogenes (manteau, exces du noyau).
  // Ensuite : cellules de 1,9 Mm autour des noyaux, plus larges au loin ; composition refaite a chaque image gardee, mouvement suivi en continu.
  const am = new Float32Array(64 * 16 * 4), tab = new Int32Array(3 << 18), som = new Float64Array(13 * 4096), BOULES = [[.809, 6.371], [.191, 3.48]]; let ivl = '', ordre = [];
  const groupe = c => {
    const [F0, A, F2, F3] = c.i.map(i => D.images[i]), q = D.pas(c.i[1]), f = D.corps(D.meta.t[c.i[1]]).fer, hors = (Q, j) => Q[j] > 32000 || Q[j] < -32000 || Q[j + 1] > 32000 || Q[j + 1] < -32000; let n = 0; tab.fill(0); som.fill(0);
    for (let j = 0; j < 4 * D.N; j += 4) {
      if (hors(A, j) || hors(F2, j) || hors(F3, j)) continue; const x = A[j] * q, y = A[j + 1] * q, z = A[j + 2] * q; let d = 1e9, l = 1.9, b = 0; for (const u of f) { const a = x - u[0], e = y - u[1], g = z - u[2]; d = Math.min(d, a * a + e * e + g * g); }
      const r = Math.max(Math.abs(x), Math.abs(y), Math.abs(z)); if (d > 81 || r > 58) { if (r < 60) { l = 5; b = 1; } else if (r < 900) { l = 32; b = 2; } else continue; }
      const k = (b << 18) + ((Math.floor(x / l) + 32) << 12) + ((Math.floor(y / l) + 32) << 6) + Math.floor(z / l) + 32; let o = tab[k]; if (!o) { if (n > 4094) continue; o = tab[k] = ++n; } o = 13 * (o - 1);
      som[o] += F0[j]; som[o + 1] += F0[j + 1]; som[o + 2] += F0[j + 2]; som[o + 3] += A[j]; som[o + 4] += A[j + 1]; som[o + 5] += A[j + 2]; som[o + 6] += F2[j]; som[o + 7] += F2[j + 1]; som[o + 8] += F2[j + 2]; som[o + 9] += F3[j]; som[o + 10] += F3[j + 1]; som[o + 11] += F3[j + 2]; som[o + 12]++;
    }
    ordre = Array.from({ length: n }, (_, i) => 13 * i); if (n > 1024) { ordre.sort((a, b) => som[b + 12] - som[a + 12]); ordre.length = 1024; } PH.nbAmas = n;
  };
  PH.amas = t => {
    const c = D.cadre(t), g = Gm(); if (!c) { ivl = ''; D.approche(t).x.forEach((x, e) => am.set([x[0], x[1], x[2], -GMu], 4 * e)); PH.nAmas = 3; R.amas(am, 3); return; }
    const k = c.i.join(), [a, b, d, e] = c.w; if (k !== ivl) { ivl = k; groupe(c); }
    ordre.forEach((o, i) => { const m = som[o + 12]; for (let q = 0; q < 3; q++) am[4 * i + q] = (a * som[o + q] + b * som[o + 3 + q] + d * som[o + 6 + q] + e * som[o + 9 + q]) / m; am[4 * i + 3] = m * g; }); PH.nAmas = ordre.length; R.amas(am, PH.nAmas);
  };
  PH.champAmas = (p, eps = .35) => { let x = 0, y = 0, z = 0, f = 0; for (let i = 0; i < PH.nAmas; i++) { const a = am[4 * i] - p[0], b = am[4 * i + 1] - p[1], c = am[4 * i + 2] - p[2], w = am[4 * i + 3], r2 = a * a + b * b + c * c;
    if (w < 0) { for (const [u, L] of BOULES) { const m = -w * u; let k; if (r2 < L * L) { k = m / L ** 3; f -= .5 * k * (3 * L * L - r2); } else { const q = 1 / Math.sqrt(r2); f -= m * q; k = m * q * q * q; } x += a * k; y += b * k; z += c * k; } continue; }
    const q = 1 / Math.sqrt(r2 + eps), k = w * q; f -= k; x += a * k * q * q; y += b * k * q * q; z += c * k * q * q; } return { g: [x, y, z], phi: f }; };
  PH.gMax = () => { let m = 0; for (let i = 0; i < PH.nAmas; i += 5) m = Math.max(m, V3.len(PH.champAmas([am[4 * i], am[4 * i + 1], am[4 * i + 2]], 2.2).g)); return m; };

  // ---- acceleration du centre de masse de chaque Terre (difference centree) : sert a la pesanteur ressentie
  PH.accel = (t) => { const h = t < .2 ? .05 : .12, a = D.corps(t - h), b = D.corps(t), c = D.corps(t + h); return [0, 1, 2].map(e => t < .2 ? [0, 1, 2].map(q => (c.v[e][q] - a.v[e][q]) / (2 * h)) : [0, 1, 2].map(q => (c.x[e][q] - 2 * b.x[e][q] + a.x[e][q]) / (h * h))); };

  // ---- magnetisme : un dipole par noyau de fer, champ gele dans le metal (nombre de Reynolds magnetique tres grand)
  PH.dipoles = (t) => { const c = D.corps(t); return [0, 1, 2].map(e => { const R3 = D.rot(e, t), ax = M3.mv(R3, [.1700, -.0300, -.9850]); return { x: c.fer[e], v: c.vfer[e], m: V3.mul(ax, 7.71) }; }); };
  // B en teslas ; positions en Mm ; m en 1e22 A.m2 : mu0/4pi m / r^3 = 1e-7 * 1e22 / 1e18 = 1e-3 T
  PH.B = (dip, p, coeur = 1.6) => { let x = 0, y = 0, z = 0; for (const d of dip) { const a = p[0] - d.x[0], b = p[1] - d.x[1], c = p[2] - d.x[2], r2 = a * a + b * b + c * c + coeur, q = 1 / Math.sqrt(r2), q3 = q * q * q * 1e-3, k = 3 * (a * d.m[0] + b * d.m[1] + c * d.m[2]) * q * q; x += (k * a - d.m[0]) * q3; y += (k * b - d.m[1]) * q3; z += (k * c - d.m[2]) * q3; } return [x, y, z]; };
  // champ exact d'un dipole en translation uniforme (transformation de Lorentz du dipole au repos), temps h en ks, B en T, E en V/m :
  // B parallele inchange, B transverse multiplie par gamma, E = - gamma v x B'. Solution exacte des quatre equations dans le vide.
  const CK = 299792.458;                                    // vitesse de la lumiere en km/s = Mm/ks
  const champs = (dip, p, h) => { const B = [0, 0, 0], E = [0, 0, 0]; for (const d of dip) {
    const v = d.v, v2 = V3.dot(v, v), gm = 1 / Math.sqrt(1 - v2 / CK ** 2), r = [p[0] - d.x[0] - v[0] * h, p[1] - d.x[1] - v[1] * h, p[2] - d.x[2] - v[2] * h], u = v2 > 0 ? V3.mul(v, 1 / Math.sqrt(v2)) : [1, 0, 0], q = V3.mad(r, u, (gm - 1) * V3.dot(r, u));
    const r2 = V3.dot(q, q), i1 = 1 / Math.sqrt(r2), i3 = i1 * i1 * i1 * 1e-3, k = 3 * V3.dot(q, d.m) / r2, b = [(k * q[0] - d.m[0]) * i3, (k * q[1] - d.m[1]) * i3, (k * q[2] - d.m[2]) * i3], bp = V3.dot(b, u), w = V3.cross(v, b);
    for (let c = 0; c < 3; c++) { B[c] += gm * b[c] + (1 - gm) * bp * u[c]; E[c] -= gm * w[c] * 1e3; } } return { B, E }; };
  // les quatre equations de Maxwell evaluees numeriquement au point p (differences centrees d'ordre 12)
  const C12 = [6 / 7, -15 / 56, 5 / 63, -1 / 56, 1 / 385, -1 / 5544];
  PH.maxwell = (dip, p) => {
    let dm = 1e9, vm = 1e-6; for (const d of dip) { dm = Math.min(dm, V3.len(V3.sub(p, d.x))); vm = Math.max(vm, V3.len(d.v)); }
    const h = dm * .015, dt = h / vm, der = (f, e, ech) => { const s = { B: [0, 0, 0], E: [0, 0, 0] }; C12.forEach((c, k) => { const a = f((k + 1) * e), b = f(-(k + 1) * e); for (let q = 0; q < 3; q++) { s.B[q] += c * (a.B[q] - b.B[q]); s.E[q] += c * (a.E[q] - b.E[q]); } }); for (let q = 0; q < 3; q++) { s.B[q] /= e * ech; s.E[q] /= e * ech; } return s; };
    const d = [0, 1, 2].map(q => der(x => { const z = p.slice(); z[q] += x; return champs(dip, z, 0); }, h, 1e6)), T = der(x => champs(dip, p, x), dt, 1e3), o = champs(dip, p, 0);
    const rot = F => [d[1][F][2] - d[2][F][1], d[2][F][0] - d[0][F][2], d[0][F][1] - d[1][F][0]], div = F => d[0][F][0] + d[1][F][1] + d[2][F][2], gB = Math.hypot(...d.flatMap(x => x.B)), gE = Math.hypot(...d.flatMap(x => x.E));
    const rE = rot('E'), rB = rot('B'), depl = V3.mul(T.E, PH.mu0 * PH.eps0);
    return { B: o.B, E: o.E, divE: div('E'), divB: div('B'), gB, gE, rotE: rE, dBdt: T.B, ecartFaraday: V3.len(V3.add(rE, T.B)) / Math.max(V3.len(T.B), 1e-40), rotB: rB, depl, ecartAmpere: V3.len(V3.sub(rB, depl)) / Math.max(V3.len(depl), 1e-40) };
  };
  // lignes de champ : Runge-Kutta d'ordre 2, pas proportionnel a la distance au dipole le plus proche
  const seg = new Float32Array(8 * 42000);
  PH.lignes = (dip, nl = 13, lat = [22, 34, 47]) => {
    const d = new Float64Array(18), mx = 41990, L10 = 1 / Math.LN10; dip.forEach((u, k) => { d.set(u.x, 6 * k); d.set(u.m, 6 * k + 3); }); let n = 0, bx = 0, by = 0, bz = 0;
    const B = (x, y, z) => { bx = by = bz = 0; for (let k = 0; k < 18; k += 6) { const a = x - d[k], b = y - d[k + 1], c = z - d[k + 2], q = 1 / Math.sqrt(a * a + b * b + c * c + 1.6), q3 = q * q * q * 1e-3, m = 3 * (a * d[k + 3] + b * d[k + 4] + c * d[k + 5]) * q * q; bx += (m * a - d[k + 3]) * q3; by += (m * b - d[k + 4]) * q3; bz += (m * c - d[k + 5]) * q3; } return Math.sqrt(bx * bx + by * by + bz * bz); };
    const teinte = v => borne((Math.log(v) * L10 + 8.2) / 4.2, 0, .98) * .98;
    dip.forEach((d0, e) => { const N = V3.mul(V3.norm(d0.m), -1), U = V3.norm(V3.cross(N, Math.abs(N[2]) < .9 ? [0, 0, 1] : [1, 0, 0])), W = V3.cross(N, U);
      for (const c of lat) for (let k = 0; k < nl; k++) for (const s of [1, -1]) {
        if (s < 0 && c > 40) continue; const a = 2 * Math.PI * (k + c * .037) / nl, q = c * Math.PI / 180, dir = V3.add(V3.mul(N, Math.cos(q) * s), V3.add(V3.mul(U, Math.sin(q) * Math.cos(a)), V3.mul(W, Math.sin(q) * Math.sin(a))));
        let [x, y, z] = V3.mad(d0.x, dir, 6.45), l = B(x, y, z), ph = (e * 97 + k * 31) % 200, tp = teinte(l); const sg = bx * dir[0] + by * dir[1] + bz * dir[2] > 0 ? 1 : -1;
        for (let i = 0; i < 130 && n < mx; i++) {
          let r2 = 1e9; for (let g = 0; g < 18; g += 6) { const u = x - d[g], v = y - d[g + 1], w = z - d[g + 2]; r2 = Math.min(r2, u * u + v * v + w * w); } const r = Math.sqrt(r2); if (i > 3 && r < 6.38 || r > 150) break; const h = borne(r * .062, .14, 5) * sg;
          let g = h * .5 / l; const lm = B(x + bx * g, y + by * g, z + bz * g); g = h / lm; const x2 = x + bx * g, y2 = y + by * g, z2 = z + bz * g, l2 = B(x2, y2, z2), o = 8 * n; ph += Math.abs(h) * 1.1; const f = Math.floor(ph), t2 = teinte(l2);
          seg[o] = x; seg[o + 1] = y; seg[o + 2] = z; seg[o + 3] = f + tp; seg[o + 4] = x2; seg[o + 5] = y2; seg[o + 6] = z2; seg[o + 7] = f + t2; n++; x = x2; y = y2; z = z2; l = l2; tp = t2;
        } } });
    R.rubans(seg, n); return n;
  };

  // ---- foyers lumineux : une source par Terre, au barycentre de sa roche fortement chauffee
  PH.lumieres = (t) => {
    const c = D.cadre(t), p = new Array(9).fill(0), q = new Array(9).fill(0); PH.chaud = 0; if (!c) return { p, c: q }; const A = D.images[c.i[1]], B = D.images[c.i[2]], T0 = D.images[0], s = c.s, n = D.n, kA = D.pas(c.i[1]), kB = D.pas(c.i[2]);
    for (let e = 0; e < 3; e++) { let x = 0, y = 0, z = 0, w = 0; for (let i = 0; i < n; i += 5) { if (D.mat[i] === 0) continue; const j = 4 * (e * n + i), T = 300 * 2 ** (((A[j + 3] & 255) * (1 - s) + (B[j + 3] & 255) * s) / 16), d = T - 300 * 2 ** ((T0[j + 3] & 255) / 16); if (d < 900) continue; const a = Math.min(d / 6000, 1); x += a * mel(A[j] * kA, B[j] * kB, s); y += a * mel(A[j + 1] * kA, B[j + 1] * kB, s); z += a * mel(A[j + 2] * kA, B[j + 2] * kB, s); w += a; }
      if (w > 3) { const g = w * 5 / n; PH.chaud += g / 3; const L = 2.6 * Math.pow(g, .55); p[3 * e] = x / w; p[3 * e + 1] = y / w; p[3 * e + 2] = z / w; q[3 * e] = L; q[3 * e + 1] = L * .47; q[3 * e + 2] = L * .13; } }
    return { p, c: q };
  };

  // ---- longueur d'onde du maximum d'emission (Wien), nm
  PH.wien = T => 2.897771955e6 / T;
  // ---- quantites globales
  PH.paires = (x) => [[0, 1], [1, 2], [2, 0]].map(([a, b]) => V3.len(V3.sub(x[a], x[b])));
  PH.force = d => PH.G * PH.M * PH.M / (d * 1e6) ** 2;                                       // N
  PH.forceMag = d => 3 * PH.mu0 * PH.mDip ** 2 / (2 * Math.PI * (d * 1e6) ** 4);             // N, dipoles alignes
  // maree d'equilibre d'un ocean global, somme des deux astres : zeta = - W2/g avec W2 potentiel quadrupolaire
  PH.maree = (e, x) => { let q = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; for (let k = 0; k < 3; k++) if (k !== e) { const d = V3.sub(x[k], x[e]), r = V3.len(d), u = V3.mul(d, 1 / r), c = GMu / (r * r * r); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) q[i][j] += c * (1.5 * u[i] * u[j] - (i === j ? .5 : 0)); }
    // plus grande valeur propre du tenseur de maree (symetrique, trace nulle) par la formule trigonometrique
    const p2 = q.flat().reduce((a, b) => a + b * b, 0) / 6, pp = Math.sqrt(p2); if (!(pp > 0)) return 0; const b = q.map(l => l.map(z => z / pp)), det = b[0][0] * (b[1][1] * b[2][2] - b[1][2] * b[2][1]) - b[0][1] * (b[1][0] * b[2][2] - b[1][2] * b[2][0]) + b[0][2] * (b[1][0] * b[2][1] - b[1][1] * b[2][0]);
    return 2 * pp * Math.cos(Math.acos(borne(det / 2, -1, 1)) / 3) * RT * RT / 9.82 * 1e6; };      // metres
  // dilatation du temps gravitationnelle, microsecondes par jour
  PH.retard = phi => -phi * 1e6 / PH.c ** 2 * 86400 * 1e6;
}
