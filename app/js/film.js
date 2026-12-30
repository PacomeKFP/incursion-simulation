// Visite guidee : correspondance film <-> temps simule, cadrage automatique, plans, legendes.
'use strict';
const FILM = { duree: 0, plans: [], tc: 0, asp: 16 / 9, dec: 0, marge: { g: .92, d: .60, h: .84, b: .56 } };
{
  // temps du film (s) -> minutes apres le premier contact
  const S = [0, 14, 27, 40, 52, 64, 76, 98, 111, 129, 147, 157, 175, 193, 206, 226], M = [-2880, -2420, -300, -78, -30, -9, 0, 12, 25, 72, 200, 258, 398, 505, 655, 935];
  let f = null;
  FILM.prepare = () => {                                   // premier contact : premiere paire de centres a moins de deux rayons
    const T = D.meta.t; let k = 0; while (k < T.length - 1 && Math.min(...PH.paires(D.corps(T[k]).x)) > 2 * RT) k++;
    const d = t => Math.min(...PH.paires(D.corps(t).x)) - 2 * RT; let a = T[k - 1], b = T[k]; for (let i = 0; i < 30; i++) { const c = (a + b) / 2; if (d(c) > 0) a = c; else b = c; } FILM.tc = (a + b) / 2;
    const fin = (T[T.length - 1] - FILM.tc) / .06, m = M.slice(); if (fin < m[m.length - 1]) m[m.length - 1] = fin; f = monotone(S, m); FILM.duree = S[S.length - 1];
  };
  FILM.t = s => FILM.tc + f(s) * .06; FILM.minutes = s => f(s); FILM.s = min => f.inverse(min); FILM.sDeT = t => f.inverse((t - FILM.tc) / .06);
  FILM.reperes = () => [[-2880, '48 h'], [-1440, '24 h'], [-360, '6 h'], [-60, '1 h'], [0, 'Contact'], [30, '+30 min'], [120, '+2 h'], [360, '+6 h'], [720, '+12 h']].filter(r => r[0] <= f(S[S.length - 1])).map(([m, n]) => ({ s: f.inverse(m), nom: n, contact: m === 0 }));

  const rad = Math.PI / 180, doux = x => x * x * (3 - 2 * x), O = [0, 0, 0];
  FILM.orb = (c, d, az, el, fov, u) => { const a = az * rad, e = el * rad, r = d * RT; return { x: [c[0] + r * Math.cos(e) * Math.cos(a), c[1] + r * Math.cos(e) * Math.sin(a), c[2] + r * Math.sin(e)], c, u: u || [0, 0, 1], f: fov * rad }; };

  // ---------- cadrage : position la plus proche d'ou toutes les spheres tiennent dans les marges de l'ecran
  const mini = v => { const m = Math.min(...v), k = 1.1; let s = 0; for (const x of v) s += Math.exp(-(x - m) * k); return m - Math.log(s) / k; };
  const ajuste = (sph, B, T) => {
    const m = FILM.marge, tl = m.g * T * FILM.asp, tr = m.d * T * FILM.asp, tt = m.h * T, tb = m.b * T, q = (s, i, t, g) => s[i] * g + t * s[2] - s[3] * Math.sqrt(1 + t * t);
    const L = sph.map(([p, r]) => [V3.dot(p, B.r), V3.dot(p, B.u), V3.dot(p, B.f), r]), al = mini(L.map(s => q(s, 0, tl, 1))), ar = mini(L.map(s => q(s, 0, tr, -1))), ab = mini(L.map(s => q(s, 1, tb, 1))), at = mini(L.map(s => q(s, 1, tt, -1)));
    const z = Math.min((al + ar) / (tl + tr), (ab + at) / (tb + tt)); return [(al - tl * z + tr * z - ar) / 2, (ab - tb * z + tt * z - at) / 2, z];
  };
  // vue : 'reel', 'gravite', 'magnetique' ou 'coupe'. Moyenne glissante sur trois secondes de film : mouvement continu
  FILM.camera = (s, vue) => {
    const p = FILM.plan(s), u = borne((s - p.a) / (p.b - p.a), 0, 1), e = doux(u); if (p.cam && vue === p.vue) return p.cam(u, D.corps(FILM.t(s)));
    const o = { az: [-118, -100], el: [16, 20], fov: 38, ray: [1.05, 1.05], z: [1, 1], ...p.auto }; let el = mel(...o.el, e), ray = mel(...o.ray, e), z = mel(...o.z, e); const az = mel(...o.az, u), T = Math.tan(o.fov * rad / 2);
    if (vue !== p.vue) { if (vue === 'coupe') el = 64; else if (vue === 'gravite') el = Math.max(el, 30); else if (vue === 'magnetique') { ray = Math.max(ray, 1.9); el = Math.max(el, 16); } else if (el > 50) el = 24; }
    const a = az * rad, q = el * rad, d = [Math.cos(q) * Math.cos(a), Math.cos(q) * Math.sin(a), Math.sin(q)], B = { f: V3.mul(d, -1) }; B.r = V3.norm(V3.cross(B.f, [0, 0, 1])); B.u = V3.cross(B.r, B.f);
    let x = [0, 0, 0], C = [0, 0, 0], W = 0; for (let i = -3; i <= 3; i++) { const w = 4 - Math.abs(i), P = D.corps(FILM.t(borne(s + i * .5, p.a, p.b))).fer, L = P.map(c => [c, ray * RT]); if (vue === 'gravite') P.forEach(c => L.push([[c[0], c[1], -15], RT * .8])); const v = ajuste(L, B, T), g = V3.mul(V3.add(P[0], V3.add(P[1], P[2])), 1 / 3); for (let k = 0; k < 3; k++) { x[k] += w * v[k]; C[k] += w * g[k]; } W += w; }
    C = V3.mul(C, 1 / W); const G = [V3.dot(C, B.r), V3.dot(C, B.u), V3.dot(C, B.f)], X = [0, 1, 2].map(k => G[k] + (x[k] / W - G[k]) * z), pos = V3.add(V3.mul(B.r, X[0]), V3.add(V3.mul(B.u, X[1]), V3.mul(B.f, X[2])));
    return { x: pos, c: V3.mad(pos, B.f, Math.max(G[2] - X[2], RT)), u: [0, 0, 1], f: o.fov * rad };
  };

  // chaque plan : debut, fin, vue, cadrage, legendes [instant relatif, texte]
  const P = FILM.plans = [
    { a: 0, b: 14, vue: 'reel', cam: (u, c) => { const A = c.x[0], o = V3.norm(V3.mul(A, -1)), k = V3.cross([0, 0, 1], o), d = mel(4.5, 3.8, doux(u)) * RT, p = V3.add(A, V3.add(V3.mul(o, -d * .93), V3.add(V3.mul(k, mel(-.12, -.30, u) * d), [0, 0, d * .31]))); return { x: p, c: V3.add(p, V3.add(V3.mul(o, 10), V3.add(V3.mul(k, mel(.45, 1.15, u) - (FILM.asp > 1.3 ? 1.4 * FILM.dec : 0)), [0, 0, -1.55]))), u: [0, 0, 1], f: 52 * rad }; },
      txt: [[.4, 'Trois Terres identiques, à la distance de la Lune les unes des autres.'], [7.5, 'Chute libre, sous leur seule attraction mutuelle.']] },
    { a: 14, b: 27, vue: 'gravite', auto: { az: [-134, -112], el: [37, 30], fov: 40, ray: [1.3, 1.3] },
      txt: [[.4, 'Champ de gravité : un puits par planète, trois puits qui s\'additionnent.'], [7, 'Au centre du triangle, trois attractions qui se compensent : pesanteur nulle.']] },
    { a: 27, b: 40, vue: 'reel', auto: { az: [-114, -98], el: [9, 15], fov: 34, ray: [1.05, 1.05] },
      txt: [[.4, 'Marée d\'équilibre : près de 2 km de haut, 20 km une heure avant le contact.'], [7, 'Vitesse d\'approche : 5 km/s, en augmentation constante.']] },
    { a: 40, b: 52, vue: 'magnetique', auto: { az: [-118, -84], el: [13, 25], fov: 38, ray: [1.9, 1.8] },
      txt: [[.4, 'Champs magnétiques : lignes d\'une planète refermées sur les deux autres.'], [6.2, 'Aimants en mouvement, donc champ électrique induit : loi de Faraday, équations de Maxwell.']] },
    { a: 52, b: 64, vue: 'sol', auto: { az: [-108, -100], el: [14, 14], fov: 36 },
      txt: [[.4, 'Vue depuis l\'océan de la Terre B : les deux autres occupent le ciel.'], [6.2, 'Marée d\'équilibre au-delà de 100 km de haut, étirement de toute la planète.']] },
    { a: 64, b: 76, vue: 'reel', auto: { az: [-106, -97], el: [21, 13], fov: 36, ray: [1.02, 1.0], z: [.98, .88] },
      txt: [[.4, 'Planètes étirées par la marée, rayon de 5 800 à 6 700 km : croûte fracturée.'], [6.4, 'Impact imminent à 13 km/s, soit 47 000 km/h.']] },
    { a: 76, b: 98, vue: 'reel', auto: { az: [-97, -62], el: [13, 33], fov: 36, ray: [1.0, 1.55], z: [.88, .95] },
      txt: [[.2, 'Contact. Onde de choc plus rapide que le son dans la roche.'], [8, 'Roche comprimée à plusieurs centaines de gigapascals, puis en partie vaporisée.'], [15.5, 'Trois fronts de choc réunis au centre, jet de matière vers le haut.']] },
    { a: 98, b: 111, vue: 'coupe', champ: 0, auto: { az: [-78, -62], el: [68, 60], fov: 36, ray: [1.35, 1.45] },
      txt: [[.4, 'Coupe dans le plan de l\'impact : température interne.'], [6.5, 'Trois noyaux de fer encore distincts, manteau rocheux broyé entre eux.']] },
    { a: 111, b: 129, vue: 'reel', auto: { az: [-58, -16], el: [34, 20], fov: 36, ray: [1.5, 1.6] },
      txt: [[.4, 'Vitesse trop élevée pour fusionner au premier passage.'], [9, 'Derniers fragments de croûte à la surface de planètes en fusion.']] },
    { a: 129, b: 147, vue: 'reel', auto: { az: [-16, 24], el: [20, 40], fov: 36, ray: [1.6, 1.5] },
      txt: [[.4, 'Rebond. Trois astres liquides reliés par des ponts de magma.'], [9, 'Attraction plus forte que l\'élan : B et C freinées, puis en retombée.']] },
    { a: 147, b: 157, vue: 'gravite', auto: { az: [24, 44], el: [40, 32], fov: 40, ray: [1.5, 1.5] },
      txt: [[.4, 'Puits de B et C de nouveau en approche, Terre A au plus loin, à 46 000 km.'], [5.5, 'Énergie orbitale déjà convertie en chaleur : second choc inévitable.']] },
    { a: 157, b: 175, vue: 'reel', auto: { az: [44, 78], el: [30, 44], fov: 36, ray: [1.6, 1.7] },
      txt: [[.4, 'Second choc entre B et C, plus de quatre heures après le premier.'], [10, 'Noyaux de fer de B et C bientôt réunis, chute de la Terre A.']] },
    { a: 175, b: 193, vue: 'reel', auto: { az: [78, 112], el: [44, 30], fov: 36, ray: [1.9, 2.1] },
      txt: [[.4, 'Retour de la Terre A, troisième choc.'], [9, 'Bras de matière arrachés par les forces de marée.']] },
    { a: 193, b: 206, vue: 'coupe', champ: 1, auto: { az: [112, 130], el: [64, 58], fov: 36, ray: [1.9, 2.0] },
      txt: [[.4, 'Coupe : fer en gris, roche en brun.'], [5.5, 'Fer plus dense, donc chute des trois noyaux vers le centre commun.']] },
    { a: 206, b: 226.01, vue: 'reel', auto: { az: [130, 170], el: [27, 50], fov: 36, ray: [2.0, 2.7] },
      txt: [[.4, 'Une seule planète de 2,6 masses terrestres, liquide, un tour en moins de 3 heures.'], [11, 'Aplatie par sa rotation, entourée d\'un disque de débris de 26 masses lunaires.']] }
  ];
  FILM.plan = s => { for (const p of P) if (s < p.b) return p; return P[P.length - 1]; };
  FILM.legende = s => { const p = FILM.plan(s); let r = ''; for (const [d, x] of p.txt) if (s - p.a >= d) r = x; return s > p.b - .35 ? '' : r; };
}
