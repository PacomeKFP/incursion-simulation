// Chargement et decodage des trajectoires calculees, interpolation dans le temps.
'use strict';
const D = { meta: null, pret: 0, images: [], LT: 320 };
{
  // version autonome (fichier unique) : les donnees sont deja dans la page, en base64
  const brut = async (nom) => {
    if (window.EMBARQUE && window.EMBARQUE[nom]) { const s = atob(window.EMBARQUE[nom]), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); window.EMBARQUE[nom] = null; return a; }
    const r = await fetch(nom); if (!r.ok) throw new Error('fichier absent : ' + nom); return new Uint8Array(await r.arrayBuffer());
  };
  D.image = async (nom, opt) => createImageBitmap(new Blob([await brut(nom)], { type: 'image/jpeg' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none', ...opt });
  const degonfle = async (u8) => {
    if (u8[0] !== 0x1f || u8[1] !== 0x8b) return u8;                 // deja decompresse par le serveur
    return new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  };
  const dz = v => (v >>> 1) ^ -(v & 1);

  function decode(num, o) {
    const m = D.meta, N = m.N, B = m.imagesParBloc, nb = Math.min(B, m.t.length - num * B), taille = D.LT * D.HT * 4; let c = 0;
    const T = m.t.slice(num * B, num * B + nb); let p1 = null, p2 = null;
    for (let k = 0; k < nb; k++) {
      const a = new Int16Array(taille), lo = c, hi = c + 3 * N, pt = c + 6 * N, pr = c + 7 * N, ph = c + 8 * N; c += 9 * N;
      for (let q = 0; q < 3; q++) {
        const L = lo + q * N, H = hi + q * N;
        if (k === 0) { let s = 0; for (let i = 0, j = q; i < N; i++, j += 4) { s += dz(o[L + i] | (o[H + i] << 8)); a[j] = s; } }
        else if (k === 1) { let d = 0; for (let i = 0, j = q; i < N; i++, j += 4) { const v = p1[j] + d + dz(o[L + i] | (o[H + i] << 8)); a[j] = v; d = v - p1[j]; } }
        else { const r = (T[k] - T[k - 1]) / (T[k - 1] - T[k - 2]); for (let i = 0, j = q; i < N; i++, j += 4) a[j] = Math.floor(p1[j] + (p1[j] - p2[j]) * r + .5) + dz(o[L + i] | (o[H + i] << 8)); }
      }
      let st = 0, sr = 0;
      for (let i = 0, j = 3; i < N; i++, j += 4) {
        const dt = dz(o[pt + i] | (o[ph + i] << 8)), dr = dz(o[pr + i]);
        if (k === 0) { st += dt; sr += dr; } else { const v = p1[j]; st = (v & 255) + dt; sr = ((v >> 8) & 255) + dr; }
        a[j] = (st & 255) | (sr << 8);
      }
      D.images[num * B + k] = a; p2 = p1; p1 = a;
    }
  }

  D.charge = async (suivi) => {
    const dec = new TextDecoder(); const m = D.meta = JSON.parse(dec.decode(await brut('data/meta.json')));
    m.t = m.t.map(t => +t); D.N = m.N; D.n = m.n; D.HT = Math.ceil(m.N / D.LT);
    const s = await brut('data/modele.bin'), q = new Int16Array(s.buffer.slice(s.byteOffset, s.byteOffset + 6 * m.n));
    D.X = new Float32Array(3 * m.n); for (let i = 0; i < 3 * m.n; i++) D.X[i] = q[i] / 1000;
    D.mat = s.slice(6 * m.n, 7 * m.n);
    const tot = m.octets.reduce((a, b) => a + b, 0); let recu = 0;
    const un = async (b) => { const g = await brut(`data/bloc-${String(b).padStart(2, '0')}.bin`); recu += g.length; suivi(recu / tot); decode(b, await degonfle(g)); D.pret = 0; while (D.images[D.pret]) D.pret++; };
    await un(0); D.reste = (async () => { for (let b = 1; b < m.blocs; b += 2) await Promise.all([un(b), b + 1 < m.blocs ? un(b + 1) : 0]); })();
  };

  D.pas = i => D.meta.pasBloc[Math.floor(i / D.meta.imagesParBloc)];     // pas de position (Mm) de l'image i

  // ---- interpolation : x(t) = somme a_i x_i sur quatre images, tangentes a trois points (pas de temps inegaux)
  D.cadre = (t) => {
    const T = D.meta.t, M = Math.max(2, D.pret) - 1; if (t <= T[0]) return null; t = Math.min(t, T[M] - 1e-6);
    let a = 0, b = M; while (b - a > 1) { const c = (a + b) >> 1; if (T[c] <= t) a = c; else b = c; }
    const i0 = Math.max(0, a - 1), i3 = Math.min(M, b + 1), t0 = T[i0], t1 = T[a], t2 = T[b], t3 = T[i3], h = t2 - t1, s = (t - t1) / h, s2 = s * s, s3 = s2 * s;
    // tangentes m1 (sur i0,a,b) et m2 (sur a,b,i3) en poids sur [x0,x1,x2,x3]
    const m1 = [0, 0, 0, 0], m2 = [0, 0, 0, 0], h0 = t1 - t0, h1 = t3 - t2;
    if (h0 > 0) { const k = 1 / (h0 + h); m1[0] = -h / h0 * k; m1[2] = h0 / h * k; m1[1] = -m1[0] - m1[2]; } else { m1[1] = -1 / h; m1[2] = 1 / h; }
    if (h1 > 0) { const k = 1 / (h1 + h); m2[1] = -h1 / h * k; m2[3] = h / h1 * k; m2[2] = -m2[1] - m2[3]; } else { m2[1] = -1 / h; m2[2] = 1 / h; }
    const A = 2 * s3 - 3 * s2 + 1, Bq = (s3 - 2 * s2 + s) * h, C = 3 * s2 - 2 * s3, E = (s3 - s2) * h, A1 = (6 * s2 - 6 * s) / h, B1 = 3 * s2 - 4 * s + 1, E1 = 3 * s2 - 2 * s;
    const w = [0, 1, 2, 3].map(i => Bq * m1[i] + E * m2[i]), v = [0, 1, 2, 3].map(i => B1 * m1[i] + E1 * m2[i]);
    w[1] += A; w[2] += C; v[1] += A1; v[2] -= A1;
    const q = [i0, a, b, i3].map(D.pas); return { i: [i0, a, b, i3], w: w.map((x, k) => x * q[k]), v: v.map((x, k) => x * q[k]), s, t };
  };

  // ---- approche a trois corps (avant le calcul fluide) : Hermite sur la table du meta
  D.approche = (t) => {
    const A = D.meta.approche, T = A.t; t = borne(t, T[0], 0); let a = 0, b = T.length - 1; while (b - a > 1) { const c = (a + b) >> 1; if (T[c] <= t) a = c; else b = c; }
    const h = T[b] - T[a], s = (t - T[a]) / h, s2 = s * s, s3 = s2 * s, x = [], v = [];
    for (let e = 0; e < 3; e++) { x[e] = []; v[e] = []; for (let q = 0; q < 3; q++) { const i = a * 9 + e * 3 + q, j = b * 9 + e * 3 + q, p0 = A.x[i], p1 = A.x[j], v0 = A.v[i], v1 = A.v[j];
      x[e][q] = (2 * s3 - 3 * s2 + 1) * p0 + (s3 - 2 * s2 + s) * h * v0 + (3 * s2 - 2 * s3) * p1 + (s3 - s2) * h * v1;
      v[e][q] = ((6 * s2 - 6 * s) * (p0 - p1)) / h + (3 * s2 - 4 * s + 1) * v0 + (3 * s2 - 2 * s) * v1; } }
    return { x, v };
  };
  // orientation de la Terre e a l'instant t : rotation propre autour de son axe
  D.rot = (e, t) => M3.mm(D.meta.terre.rot[e], M3.rz(D.meta.terre.omega * t));

  // ---- journal du calcul (energies, coeurs...) interpole lineairement
  D.journal = (cle, t, dim = 1) => {
    const T = D.meta.t, J = D.meta.journal[cle], M = T.length - 1; t = borne(t, T[0], T[M]); let a = 0, b = M; while (b - a > 1) { const c = (a + b) >> 1; if (T[c] <= t) a = c; else b = c; }
    const s = (t - T[a]) / (T[b] - T[a]); if (dim === 1) return mel(J[a], J[b], s);
    const o = new Array(dim); for (let i = 0; i < dim; i++) o[i] = mel(J[a * dim + i], J[b * dim + i], s); return o;
  };
  // etat des trois Terres : centre de masse, vitesse, noyau de fer
  D.corps = (t) => {
    if (t < 0) { const p = D.approche(t); return { x: p.x, v: p.v, fer: p.x, vfer: p.v }; }
    const c = D.journal('centre', t, 9), f = D.journal('coeur', t, 9), g = D.journal('vcoeur', t, 9), k = a => [a.slice(0, 3), a.slice(3, 6), a.slice(6, 9)];
    return { x: k(c), v: k(g), fer: k(f), vfer: k(g) };
  };
  // positions de toutes les particules sur le processeur (pour les mesures)
  D.positions = (t, sortie) => {
    const N = D.N, n = D.n, o = sortie || new Float32Array(3 * N), c = D.cadre(t);
    if (!c) { const p = D.approche(t), X = D.X; for (let e = 0; e < 3; e++) { const R = D.rot(e, t), x = p.x[e]; for (let i = 0, j = 3 * e * n; i < 3 * n; i += 3, j += 3) { const a = X[i], b = X[i + 1], d = X[i + 2]; o[j] = x[0] + R[0][0] * a + R[0][1] * b + R[0][2] * d; o[j + 1] = x[1] + R[1][0] * a + R[1][1] * b + R[1][2] * d; o[j + 2] = x[2] + R[2][0] * a + R[2][1] * b + R[2][2] * d; } } return o; }
    const [A, B, C, E] = c.i.map(i => D.images[i]), [a, b, d, f] = c.w;
    for (let i = 0, j = 0, k = 0; i < N; i++, j += 4, k += 3) { o[k] = a * A[j] + b * B[j] + d * C[j] + f * E[j]; o[k + 1] = a * A[j + 1] + b * B[j + 1] + d * C[j + 1] + f * E[j + 1]; o[k + 2] = a * A[j + 2] + b * B[j + 2] + d * C[j + 2] + f * E[j + 2]; }
    return o;
  };
  // gravitation newtonienne en un point : somme directe sur toutes les particules (m/s2 et potentiel km2/s2)
  D.gravite = (P, p, Gm, eps2 = .04) => {
    let gx = 0, gy = 0, gz = 0, f = 0; const x = p[0], y = p[1], z = p[2], L = P.length;
    for (let i = 0; i < L; i += 3) { const a = P[i] - x, b = P[i + 1] - y, c = P[i + 2] - z, q = 1 / Math.sqrt(a * a + b * b + c * c + eps2), k = q * q * q; gx += a * k; gy += b * k; gz += c * k; f -= q; }
    return { g: [gx * Gm, gy * Gm, gz * Gm], phi: f * Gm };        // Mm/ks2 = m/s2
  };
}
