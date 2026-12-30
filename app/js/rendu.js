// Moteur de rendu : enchaine les passes et tient les ressources graphiques.
'use strict';
const R = { ech: 1, stats: {} };
{
  let gl, P = {}, T = {}, F = {}, W = 0, H = 0, nInd = 0, vaoT, vaoN, nNappe = 0, vaoE, nEt = 0, vaoR, bufR, nRub = 0, cacheL = [], horl = 0, prec = null;
  const K = 20, NC = 72, M = NC + 3;

  // ---- table du corps noir : Planck x fonctions colorimetriques CIE 1931 (ajustement de Wyman, Sloan et Shirley 2013)
  function corpsNoir() {
    const g = (x, m, a, b) => Math.exp(-.5 * ((x - m) / (x < m ? a : b)) ** 2), o = new Float32Array(1024);
    const X = l => 1.056 * g(l, 599.8, 37.9, 31) + .362 * g(l, 442, 16, 26.7) - .065 * g(l, 501.1, 20.4, 26.2), Y = l => .821 * g(l, 568.8, 46.9, 40.5) + .286 * g(l, 530.9, 16.3, 31.1), Z = l => 1.217 * g(l, 437, 11.8, 36) + .681 * g(l, 459, 26, 13.8);
    const sp = (T, f) => { let s = 0; for (let l = 380; l <= 780; l += 5) s += f(l) * 1e16 / (l ** 5 * (Math.exp(1.4387769e7 / (l * T)) - 1)); return s; }, ref = sp(2050, Y);
    for (let i = 0; i < 256; i++) { const T = 500 * 100 ** (i / 255), x = sp(T, X), y = sp(T, Y), z = sp(T, Z);
      let c = [3.2406 * x - 1.5372 * y - .4986 * z, -.9689 * x + 1.8758 * y + .0415 * z, .0557 * x - .2040 * y + 1.0570 * z].map(v => Math.max(v, 0) / y);
      const e = (y / ref) ** .36;                      // dynamique reelle (1 a 10^6) comprimee pour l'ecran
      o.set([c[0] * e, c[1] * e, c[2] * e, 1], 4 * i); }
    return o;
  }
  R.photo = T => T < 1700 ? T : 1700 + 1050 * (1 - Math.exp(-(T - 1700) / 7000)) + Math.max(0, T - 16000) * .06;

  // ---- bruit 3D periodique : R Perlin fractal, G cellules, B aretes de cellules, A Perlin fin
  function bruit(n = 64) {
    const o = new Uint8Array(n * n * n * 4), rnd = (() => { let s = 1234567; return () => ((s = Math.imul(s ^ s >>> 15, 2246822519) + 0x6d2b79f5 | 0) >>> 0) / 4294967296; })();
    const grille = f => { const g = new Float32Array(f * f * f * 3); for (let i = 0; i < f * f * f; i++) { const z = rnd() * 2 - 1, a = rnd() * 6.2832, s = Math.sqrt(1 - z * z); g[3 * i] = s * Math.cos(a); g[3 * i + 1] = s * Math.sin(a); g[3 * i + 2] = z; } return g; };
    const fr = [4, 8, 16, 32].map(f => [f, grille(f)]), L = [4, 8, 16].map(f => [f, grille(f)]), q = t => t * t * t * (t * (t * 6 - 15) + 10);
    const per = (f, g, x, y, z) => { x *= f; y *= f; z *= f; const X = x | 0, Y = y | 0, Z = z | 0, a = x - X, b = y - Y, c = z - Z, u = q(a), v = q(b), w = q(c); let s = 0;
      for (let k = 0; k < 8; k++) { const i = k & 1, j = k >> 1 & 1, l = k >> 2, h = 3 * (((X + i) % f) + f * (((Y + j) % f) + f * ((Z + l) % f))); s += (g[h] * (a - i) + g[h + 1] * (b - j) + g[h + 2] * (c - l)) * (i ? u : 1 - u) * (j ? v : 1 - v) * (l ? w : 1 - w); } return s; };
    const fw = 7, pw = new Float32Array(fw ** 3 * 3).map(() => rnd());
    for (let z = 0, p = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++, p += 4) {
      const a = (x + .5) / n, b = (y + .5) / n, c = (z + .5) / n; let s = 0, t = 0, k = 1; for (const [f, g] of fr) { s += k * per(f, g, a, b, c); k *= .55; } k = 1; for (const [f, g] of L.slice(1)) { t += k * per(f, g, a, b, c); k *= .6; }
      let d1 = 9, d2 = 9; const X = a * fw, Y = b * fw, Z = c * fw, i0 = X | 0, j0 = Y | 0, k0 = Z | 0;
      for (let k = -1; k < 2; k++) for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const h = 3 * (((i0 + i + fw) % fw) + fw * (((j0 + j + fw) % fw) + fw * ((k0 + k + fw) % fw))), u = i0 + i + pw[h] - X, v = j0 + j + pw[h + 1] - Y, w = k0 + k + pw[h + 2] - Z, d = u * u + v * v + w * w; if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
      d1 = Math.sqrt(d1); d2 = Math.sqrt(d2); o[p] = 255 * borne(.5 + s * .62, 0, 1); o[p + 1] = 255 * borne(1 - d1, 0, 1); o[p + 2] = 255 * borne(d2 - d1, 0, 1); o[p + 3] = 255 * borne(.5 + t * .75, 0, 1);
    }
    const id = gl.createTexture(); gl.bindTexture(gl.TEXTURE_3D, id); gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, n, n, n, 0, gl.RGBA, gl.UNSIGNED_BYTE, o); gl.generateMipmap(gl.TEXTURE_3D);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); return { id, cible: gl.TEXTURE_3D };
  }

  // ---- croute : maillage cube-sphere lie aux particules par moindres carres mobiles
  function croute() {
    const n = D.n, X = D.X, nv = 6 * M * M, c = .5, G = 28, o0 = -7, tete = new Int32Array(G ** 3).fill(-1), suiv = new Int32Array(n), cel = (x, y, z) => ((x - o0) / c | 0) + G * (((y - o0) / c | 0) + G * ((z - o0) / c | 0));
    for (let i = 0; i < n; i++) { const x = X[3 * i], y = X[3 * i + 1], z = X[3 * i + 2]; if (x * x + y * y + z * z < 26) continue; const h = cel(x, y, z); suiv[i] = tete[h]; tete[h] = i; }
    const F6 = [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [0, 0, 1], [1, 0, 0]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [0, 1, 0], [1, 0, 0]]];
    const dir = (f, i, j) => { const a = Math.tan((-1 + 2 * (i - 1) / NC) * Math.PI / 4), b = Math.tan((-1 + 2 * (j - 1) / NC) * Math.PI / 4), [N, U, V] = F6[f]; return V3.norm([N[0] + a * U[0] + b * V[0], N[1] + a * U[1] + b * V[1], N[2] + a * U[2] + b * V[2]]); };
    const att = new Float32Array(nv * 9), peau = new Float32Array(nv * K * 2), ind = [], best = [];
    for (let f = 0; f < 6; f++) for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
      const col = f * M + i, v = j * 6 * M + col, d = dir(f, i, j), x = d[0] * RT, y = d[1] * RT, z = d[2] * RT; best.length = 0;
      const a = (x - o0) / c | 0, b = (y - o0) / c | 0, e = (z - o0) / c | 0;
      for (let r = Math.max(0, e - 2); r <= Math.min(G - 1, e + 2); r++) for (let q = Math.max(0, b - 2); q <= Math.min(G - 1, b + 2); q++) for (let p = Math.max(0, a - 2); p <= Math.min(G - 1, a + 2); p++) for (let k = tete[p + G * (q + G * r)]; k >= 0; k = suiv[k]) { const u = X[3 * k] - x, w = X[3 * k + 1] - y, t = X[3 * k + 2] - z, s = u * u + w * w + t * t; if (s < 1.3) best.push([s, k, u, w, t]); }
      best.sort((p, q) => p[0] - q[0]); const L = best.slice(0, K), h2 = L[L.length - 1][0] * 1.12, h = Math.sqrt(h2), A = [0, 1, 2, 3].map(() => [0, 0, 0, 0, 0]); A[0][4] = 1;
      for (const s of L) { const w = (1 - s[0] / h2) ** 2, p = [1, s[2] / h, s[3] / h, s[4] / h]; s[5] = w; s[6] = p; for (let r = 0; r < 4; r++) for (let q = 0; q < 4; q++) A[r][q] += w * p[r] * p[q]; }
      for (let r = 0; r < 4; r++) { let m = r; for (let q = r + 1; q < 4; q++) if (Math.abs(A[q][r]) > Math.abs(A[m][r])) m = q; [A[r], A[m]] = [A[m], A[r]]; for (let q = 0; q < 4; q++) if (q !== r) { const k = A[q][r] / A[r][r]; for (let s = r; s < 5; s++) A[q][s] -= k * A[r][s]; } }
      L.forEach((s, k) => { const t = 2 * ((j * K + k) * 6 * M + col); peau[t] = s[1]; peau[t + 1] = s[5] * (s[6][0] * A[0][4] / A[0][0] + s[6][1] * A[1][4] / A[1][1] + s[6][2] * A[2][4] / A[2][2] + s[6][3] * A[3][4] / A[3][3]); });
      const E = Math.hypot(d[0], d[1]) < 1e-6 ? [1, 0, 0] : V3.norm([-d[1], d[0], 0]), No = V3.cross(d, E), tu = V3.mul(V3.sub(dir(f, i + 1, j), dir(f, i - 1, j)), RT), tv = V3.mul(V3.sub(dir(f, i, j + 1), dir(f, i, j - 1)), RT);
      att.set([col, j, d[0], d[1], d[2], V3.dot(tu, E), V3.dot(tu, No), V3.dot(tv, E), V3.dot(tv, No)], 9 * v);
      if (i >= 1 && i <= NC && j >= 1 && j <= NC) { const q = v + 6 * M; ind.push(v, v + 1, q + 1, v, q + 1, q); }
    }
    T.peau = GLX.tex(6 * M, M * K, gl.RG32F, gl.RG, gl.FLOAT, { donnees: peau }); nInd = ind.length;
    vaoT = gl.createVertexArray(); gl.bindVertexArray(vaoT); const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, att, gl.STATIC_DRAW);
    [[0, 2, 0], [1, 3, 8], [2, 4, 20]].forEach(([l, s, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, s, gl.FLOAT, false, 36, o); });
    const e = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, e); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(ind), gl.STATIC_DRAW); gl.bindVertexArray(null);
  }

  function nappe(n = 170) {
    const v = new Float32Array((n + 1) ** 2 * 2), ind = new Uint32Array(n * n * 6); let p = 0, q = 0; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { v[p++] = -1 + 2 * i / n; v[p++] = -1 + 2 * j / n; }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + n + 1; ind.set([a, a + 1, b + 1, a, b + 1, b], q); q += 6; } nNappe = q;
    vaoN = gl.createVertexArray(); gl.bindVertexArray(vaoN); const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ind, gl.STATIC_DRAW); gl.bindVertexArray(null);
  }
  // etoiles : 9000 astres, loi de magnitude 10^(0,5 m), couleur de corps noir, densite accrue vers le plan galactique
  function etoiles(n = 9000) {
    let s = 77; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, d = new Float32Array(7 * n), N = V3.norm([.42, -.52, .74]), cn = T.cnBrut;
    for (let i = 0; i < n; i++) { let v; do { const z = r() * 2 - 1, a = r() * 6.2832, q = Math.sqrt(1 - z * z); v = [q * Math.cos(a), q * Math.sin(a), z]; } while (r() > .35 + .65 * Math.exp(-((V3.dot(v, N) / .28) ** 2)));
      const e = Math.min(1.6, .035 * Math.pow(r() + .0008, -.62)), Tk = 3000 + 9000 * r() ** 2.2, k = 4 * Math.round(255 * Math.log(Tk / 500) / Math.log(100)), m = Math.max(cn[k], cn[k + 1], cn[k + 2]); d.set([...v, e, cn[k] / m, cn[k + 1] / m, cn[k + 2] / m], 7 * i); }
    nEt = n; vaoE = gl.createVertexArray(); gl.bindVertexArray(vaoE); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 28, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 28, 16); gl.bindVertexArray(null);
  }

  R.init = (canvas) => {
    gl = GLX.init(canvas); if (!gl) return false; const S = SH, VS = GLX.VS;
    P.interp = GLX.prog('interp', VS, S.COM + S.interp); P.peau = GLX.prog('peau', VS, S.COM + S.peau);
    P.terre = GLX.prog('terre', S.COM + S.terreVS, S.COM + S.CN + S.ATM + S.SURF + S.terreFS); P.halo = GLX.prog('halo', S.COM + S.terreVS, S.COM + S.ATM + S.SURF + S.haloFS);
    P.gz = GLX.prog('goutteZ', S.COM + S.PART + S.goutteVS, S.goutteZ); P.ga = GLX.prog('goutteA', S.COM + S.PART + S.goutteVS, S.goutteA);
    P.lisse = GLX.prog('lisse', VS, S.lisseFS); P.zmoy = GLX.prog('zmoy', VS, S.zmoyFS); P.ouvre = GLX.prog('ouvre', VS, S.ouvreFS); P.magma = GLX.prog('magma', VS, S.COM + S.CN + S.magmaFS);
    P.debris = GLX.prog('debris', S.COM + S.CN + S.PART + S.debrisVS, S.debrisFS); P.vapeur = GLX.prog('vapeur', S.COM + S.CN + S.PART + S.vapeurVS, S.vapeurFS); P.ajoute = GLX.prog('ajoute', VS, S.ajouteFS);
    P.voie = GLX.prog('voie', VS, S.voieFS); P.ciel = GLX.prog('ciel', VS, S.cielFS); P.etoile = GLX.prog('etoile', S.etoileVS, S.etoileFS); P.nappe = GLX.prog('nappe', S.COM + S.MASSES + S.nappeVS, S.nappeFS); P.ruban = GLX.prog('ruban', S.rubanVS, S.rubanFS);
    P.planche = GLX.prog('planche', S.COM + S.plancheVS, S.plancheFS); P.coupe = GLX.prog('coupe', S.coupeVS, S.coupeFS);
    P.sol = GLX.prog('sol', VS, S.COM + S.ATM + S.SURF + S.solCom + S.solFS); P.pano = GLX.prog('pano', VS, S.COM + S.ATM + S.SURF + S.solCom + S.panoFS); P.air = GLX.prog('air', VS, S.COM + S.ATM + S.SURF + S.solCom + S.airFS);
    { const w = 1024, h = 384, t = GLX.tex(w, h, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, { filtre: gl.LINEAR_MIPMAP_LINEAR, boucleS: gl.REPEAT, aniso: 16 }); F.pano = GLX.fbo([t]); F.air = GLX.fbo([GLX.tex(192, 96, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, { filtre: gl.LINEAR, boucleS: gl.REPEAT })]); }
    P.reduit = GLX.prog('reduit', VS, S.reduitFS); P.agrandit = GLX.prog('agrandit', VS, S.agranditFS); P.fin = GLX.prog('fin', VS, S.COM + S.finFS); P.fxaa = GLX.prog('fxaa', VS, S.fxaaFS);
    T.cnBrut = corpsNoir(); T.cn = GLX.tex(256, 1, gl.RGBA32F, gl.RGBA, gl.FLOAT, { donnees: T.cnBrut, filtre: gl.LINEAR }); T.bruit = bruit(); etoiles(); nappe();
    { T.voie = GLX.tex(2048, 1024, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, { filtre: gl.LINEAR, boucleS: gl.REPEAT }); const f = GLX.fbo([T.voie]); GLX.vers(f); P.voie.met({ uBruit: T.bruit }); GLX.plein(); }
    T.am = GLX.f32(64, 16, null); T.noir = GLX.f16(1, 1);
    vaoR = gl.createVertexArray(); bufR = gl.createBuffer(); gl.bindVertexArray(vaoR); gl.bindBuffer(gl.ARRAY_BUFFER, bufR); [0, 1].forEach(l => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 4, gl.FLOAT, false, 32, 16 * l); gl.vertexAttribDivisor(l, 1); }); gl.bindVertexArray(null);
    F.coupe = GLX.fbo([GLX.f16(900, 900)]); return true;
  };
  R.textures = async () => {
    const o = { boucleS: gl.REPEAT, filtre: gl.LINEAR_MIPMAP_LINEAR, aniso: 4 }, [a, b, c] = await Promise.all(['textures/jour.jpg', 'textures/nuit.jpg', 'textures/masques.jpg'].map(n => D.image(n)));
    T.jour = GLX.tex(0, 0, gl.RGB8, gl.RGB, gl.UNSIGNED_BYTE, { ...o, image: a }); T.nuit = GLX.tex(0, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, { ...o, image: b }); T.masq = GLX.tex(0, 0, gl.RGB8, gl.RGB, gl.UNSIGNED_BYTE, { ...o, image: c }); [a, b, c].forEach(i => i.close());
  };
  R.donnees = () => {
    const w = D.LT, h = D.HT, n = D.n, m = new Float32Array(w * h * 4), t0 = new Float32Array(w * h * 4), I = D.images[0];
    for (let i = 0; i < n; i++) { const a = D.X[3 * i], b = D.X[3 * i + 1], c = D.X[3 * i + 2]; m.set([a, b, c, D.mat[i]], 4 * i); t0.set([(I[4 * i + 3] & 255) / 16, Math.hypot(a, b, c), D.mat[i] === 0 ? 1 : 0, 0], 4 * i); }
    T.mod = GLX.f32(w, h, m); T.t0 = GLX.f32(w, h, t0); T.tr = GLX.tex(w, h, gl.RGBA16I, 0, 0, { couches: 8 }); cacheL = new Array(8).fill(null).map(() => ({ i: -1, u: 0 }));
    F.pos = GLX.fbo([GLX.f32(w, h, null), GLX.f16(w, h, false)]); F.geo = GLX.fbo([GLX.f32(6 * M, 3 * M, null)]); croute();
  };
  const couche = i => { let k = cacheL.findIndex(c => c.i === i); if (k < 0) { k = 0; for (let j = 1; j < 8; j++) if (cacheL[j].u < cacheL[k].u) k = j; gl.bindTexture(gl.TEXTURE_2D_ARRAY, T.tr.id); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 2); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, k, D.LT, D.HT, 1, gl.RGBA_INTEGER, gl.SHORT, D.images[i]); cacheL[k].i = i; } cacheL[k].u = ++horl; return k; };

  // particules utiles entre deux images gardees : gouttes proches d'une surface (l'interieur dense est cache), matiere diluee, voisinage du plan de coupe
  const li = { cle: '', G: null, E: null, C: null }, liste = () => { const v = gl.createVertexArray(), b = gl.createBuffer(); gl.bindVertexArray(v); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, 4 * D.N, gl.DYNAMIC_DRAW); gl.bindVertexArray(null); return { v, a: new Uint32Array(D.N), n: 0 }; };
  const listes = (c, coupe, zc) => {
    const k = c.i[1] + '-' + c.i[2] + '-' + (coupe ? zc : ''); if (k === li.cle) return; li.cle = k; if (!li.G) for (const q of 'GEC') li[q] = liste();
    const A = D.images[c.i[1]], B = D.images[c.i[2]], { G, E, C } = li, pa = D.pas(c.i[1]), pb = D.pas(c.i[2]); G.n = E.n = C.n = 0;
    for (let i = 0, j = 3; i < D.N; i++, j += 4) {
      const a = A[j] & 65535, b = B[j] & 65535, da = a >> 8, db = b >> 8, t = Math.max(a & 255, b & 255), lo = Math.min(da, db), hi = Math.max(da, db);
      if (t >= 31 && hi >= 43 && lo <= 49) G.a[G.n++] = i; if (t >= 19 && lo <= 45) E.a[E.n++] = i;
      if (coupe) { const za = A[j - 1] * pa - zc, zb = B[j - 1] * pb - zc; if (Math.min(za, zb) < 1.6 && Math.max(za, zb) > -1.6) C.a[C.n++] = i; }
    }
    for (const q of [G, E, C]) if (q.n) { gl.bindVertexArray(q.v); gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, 0, q.a, 0, q.n); } gl.bindVertexArray(null);
  };
  const points = (q, m) => { gl.bindVertexArray(q.v); if (m) gl.drawElementsInstanced(gl.POINTS, q.n, gl.UNSIGNED_INT, 0, m); else gl.drawElements(gl.POINTS, q.n, gl.UNSIGNED_INT, 0); };
  R.li = li;

  R.taille = (w, h) => {
    w = Math.max(16, w | 0); h = Math.max(16, h | 0); if (w === W && h === H) return; W = w; H = h; for (const k of ['hdr', 'gz', 'zo', 'zm', 'z1', 'z2', 'ga', 'vap', 'ldr']) GLX.libere(F[k]); (F.bl || []).forEach(GLX.libere); prec = null;
    const r32 = (a, b) => GLX.tex(a, b, gl.RG32F, gl.RG, gl.FLOAT), a = Math.ceil(w / 2), b = Math.ceil(h / 2);
    F.hdr = GLX.fbo([GLX.f16(w, h)], GLX.prof(w, h)); F.gz = GLX.fbo([r32(a, b)], GLX.prof(a, b)); F.zo = GLX.fbo([r32(a, b)]); F.zm = GLX.fbo([r32(a, b)]); F.z1 = GLX.fbo([r32(a, b)]); F.z2 = GLX.fbo([r32(a, b)]); F.ga = GLX.fbo([GLX.f16(a, b), GLX.f16(a, b)]); F.vap = GLX.fbo([GLX.f16(Math.ceil(w / 4), Math.ceil(h / 4))]);
    F.ldr = GLX.fbo([GLX.tex(w, h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, { filtre: gl.LINEAR })]); F.bl = []; let x = a, y = b; for (let i = 0; i < 7 && Math.min(x, y) > 6; i++) { F.bl.push(GLX.fbo([GLX.f16(x, y)])); x = Math.ceil(x / 2); y = Math.ceil(y / 2); }
  };
  R.amas = (a, n) => { gl.bindTexture(gl.TEXTURE_2D, T.am.id); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 64, 16, gl.RGBA, gl.FLOAT, a); R.nA = n; };
  R.rubans = (a, n) => { gl.bindBuffer(gl.ARRAY_BUFFER, bufR); gl.bufferData(gl.ARRAY_BUFFER, a.subarray(0, 8 * n), gl.DYNAMIC_DRAW); nRub = n; };
  R.nA = 0; R.fbos = F; R.progs = P; R.tex = T;

  // ---- une image. e : {t, cam:{x,c,u,f}, sol, corps, lon[3], mode, lum:{p,c}, acc[3], expo, film, phases...}
  R.image = (e, cible, cw, ch) => {
    const c = D.cadre(e.t), N = D.N, cam = e.cam, as = W / H; let d0 = 1e9, d1 = 0; for (const x of e.corps.x) { const d = V3.len(V3.sub(cam.x, x)); d0 = Math.min(d0, d); d1 = Math.max(d1, d); }
    const pr = Math.max(.02, Math.min((d0 - RT * 1.35) * .5, 60, V3.len(V3.sub(cam.x, cam.c)) * .1)), lo = Math.max(500, d1 * 3), PM = M4.persp(cam.f, as, pr, lo), VM = M4.vue(cam.x, cam.c, cam.u), VP = M4.mul(PM, VM), rot0 = VM.slice(); rot0[12] = rot0[13] = rot0[14] = 0;
    const IV = inv(VM), IVP = inv(VP), cen = e.corps.x.flat();
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.depthMask(true);
    // 1. positions des particules a l'instant t
    GLX.vers(F.pos); let u; if (!c) { const a = D.approche(e.t), rot = [], om = []; for (let k = 0; k < 3; k++) { const r = D.rot(k, e.t); rot.push(...M3.col(r)); om.push(...V3.mul([r[0][2], r[1][2], r[2][2]], D.meta.terre.omega)); } u = { uRig: 1, uRot: rot, uCen: a.x.flat(), uVit: a.v.flat(), uOm: om, uL: [couche(0), 0, 0, 0] }; }
    else { const L = c.i.map(couche); u = { uRig: 0, uL: L, uW: c.w, uDW: c.v, uS: c.s }; }
    P.interp.met({ uTr: T.tr, uMod: T.mod, uN: N, uNe: D.n, uQ: 1, ...u }); GLX.plein(); const pos = F.pos.cs[0], vel = F.pos.cs[1];
    // 2. croute
    GLX.vers(F.geo); P.peau.met({ uPos: pos, uPeau: T.peau, uT0: T.t0, uNe: D.n, uM: M, uK: K }); GLX.plein();
    // 3. ciel puis Terres
    const coupe = e.mode === 'coupe' ? 1 : 0, zc = e.zc || 0; GLX.vers(F.hdr); gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT);
    P.ciel.met({ uIVP: IVP, uCam: cam.x, uSol: e.sol, uVoie: T.voie, uSolK: e.solK ?? 1 }); GLX.plein(); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.bindVertexArray(vaoE); P.etoile.met({ uVPr: M4.mul(PM, rot0), uT: H / 1080 }); gl.drawArrays(gl.POINTS, 0, nEt); gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.bindVertexArray(vaoT); const carte = e.mode === 'gravite' && e.carte ? 1 : 0;
    const com = { uGeo: F.geo.cs[0], uM: M, uVP: VP, uCam: cam.x, uSol: e.sol, uCen: cen, uEp: 1.15, uCoupe: coupe, uZc: zc, uBruit: T.bruit };
    P.terre.met({ ...com, uAlt: 0, uJour: T.jour, uNuit: T.nuit, uMasq: T.masq, uCN: T.cn, uLP: e.lum.p, uLC: e.lum.c, uAtm: 1, uCarte: carte, uNua: e.nua || 0, uNat: e.nat ?? 1 });
    // faces avant de la planete la plus proche d'abord ; l'envers de la croute n'est dessine qu'une fois les planetes ouvertes
    const chaud = c && e.t > (e.tChaud ?? 0), ord = [0, 1, 2].sort((a, b) => V3.len(V3.sub(cam.x, e.corps.x[a])) - V3.len(V3.sub(cam.x, e.corps.x[b]))); gl.enable(gl.CULL_FACE);
    for (const f of chaud || coupe ? [gl.BACK, gl.FRONT] : [gl.BACK]) { gl.cullFace(f); for (const k of ord) { P.terre.met({ uE: k, uLon: e.lon[k], uAcc: e.acc[k] }); gl.drawElements(gl.TRIANGLES, nInd, gl.UNSIGNED_INT, 0); } } gl.disable(gl.CULL_FACE);
    if (c) listes(c, coupe, zc);
    // 4. matiere fondue (demi-resolution), seulement quand elle existe
    if (chaud) {
      const a = F.gz.w, b = F.gz.h, g = { uPos: pos, uVel: vel, uFer: T.t0, uV: VM, uP: PM, uRes: [a, b], uRay: .300, uCoupe: coupe, uZc: zc, uNe: D.n, uZm: F.hdr.prof, uZp: F.z2.cs[0], uCull: prec && !e.saut ? 1 : 0, uSeuil: 1150, uVp: prec ? prec.VM : VM, uPp: prec ? prec.PM : PM };
      GLX.vers(F.gz); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); P.gz.met({ ...g, uLarge: 1 }); points(li.G); gl.disable(gl.DEPTH_TEST);
      GLX.vers(F.zo); P.ouvre.met({ uZ: F.gz.cs[0], uEch: PM[5] * b * .5 }); GLX.plein();
      GLX.vers(F.ga); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); P.ga.met({ ...g, uZ: F.zo.cs[0], uLarge: 2.35 }); points(li.G); gl.disable(gl.BLEND);
      GLX.vers(F.zm); P.zmoy.met({ uZ: F.zo.cs[0], uA: F.ga.cs[0], uB: F.ga.cs[1] }); GLX.plein(); let s = F.zm.cs[0]; for (let i = 0; i < 2; i++) { GLX.vers(F.z1); P.lisse.met({ uZ: s, uPrem: i ? 0 : 1, uDir: [1, 0], uEch: PM[5] * b * .5, uTaille: 1.55 }); GLX.plein(); GLX.vers(F.z2); P.lisse.met({ uZ: F.z1.cs[0], uPrem: 0, uDir: [0, 1] }); GLX.plein(); s = F.z2.cs[0]; }
      GLX.vers(F.hdr); gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      P.magma.met({ uZ: s, uA: F.ga.cs[0], uB: F.ga.cs[1], uBruit: T.bruit, uCN: T.cn, uP: PM, uIV: IV, uCam: cam.x, uSol: e.sol, uCen: cen, uRes: [W, H], uP1: e.flux[0], uP2: e.flux[1], uM1: e.flux[2], uGain: e.gain ?? .30, uCouleur: 0 }); GLX.plein(); prec = { VM, PM };
    } else prec = null;
    gl.enable(gl.BLEND); gl.enable(gl.DEPTH_TEST);
    // 5. plan de coupe
    if (coupe) {
      gl.disable(gl.DEPTH_TEST); GLX.vers(F.coupe); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.blendFunc(gl.ONE, gl.ONE); P.planche.met({ uPos: pos, uVel: vel, uFer: T.t0, uCtr: e.ctr, uEt: e.etC, uZc: zc, uPx: F.coupe.w, uNe: D.n }); if (c) points(li.C); else { gl.bindVertexArray(GLX.vide); gl.drawArrays(gl.POINTS, 0, N); }
      gl.bindVertexArray(GLX.vide); GLX.vers(F.hdr); gl.enable(gl.DEPTH_TEST); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); P.coupe.met({ uVP: VP, uCtr: e.ctr, uEt: e.etC, uZc: zc, uT: F.coupe.cs[0], uMode: e.champ | 0 }); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    gl.depthMask(false);
    // 6. halos atmospheriques
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.enable(gl.CULL_FACE); gl.cullFace(gl.FRONT); gl.bindVertexArray(vaoT); P.halo.met({ ...com, uAlt: .0862, uAtm: 1 }); for (let k = 0; k < 3; k++) { P.halo.met({ uE: k }); gl.drawElements(gl.TRIANGLES, nInd, gl.UNSIGNED_INT, 0); } gl.disable(gl.CULL_FACE);
    // 7. vapeur et ejectas
    if (chaud) {
      const g = { uPos: pos, uVel: vel, uFer: T.t0, uV: VM, uP: PM, uCN: T.cn, uRay: .245, uCoupe: coupe, uZc: zc, uNe: D.n };
      gl.blendFunc(gl.ONE, gl.ONE); gl.disable(gl.DEPTH_TEST); GLX.vers(F.vap); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); P.vapeur.met({ ...g, uRes: [F.vap.w, F.vap.h], uZs: F.z2.cs[0], uZm: F.hdr.prof, uExp: e.vap ?? .0034, uBruit: T.bruit }); points(li.E);
      GLX.vers(F.hdr); P.ajoute.met({ uT: F.vap.cs[0], uK: 1 }); GLX.plein(); gl.enable(gl.DEPTH_TEST); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); const q = e.sous || 6; P.debris.met({ ...g, uRes: [W, H], uSol: e.sol, uPxMin: 1.4 * H / 1080, uExp: .26, uSousN: q }); points(li.E, q);
    }
    // 8. couches scientifiques
    if (e.mode === 'gravite' && R.nA) { gl.bindVertexArray(vaoN); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); P.nappe.met({ uVP: VP, uNid: e.nid, uNoy: e.noy, uAm: T.am, uNA: R.nA, uCtr: e.ctr, uEt: e.etN, uBas: e.bas, uProf: e.prof, uAl: e.nat ?? 1, uPas: e.pasN }); gl.drawElements(gl.TRIANGLES, nNappe, gl.UNSIGNED_INT, 0); }
    if (e.mode === 'magnetique' && nRub) { gl.bindVertexArray(vaoR); gl.blendFunc(gl.ONE, gl.ONE); P.ruban.met({ uVP: VP, uRes: [W, H], uLa: 1.35 * H / 1080, uTps: e.film, uAl: .55 * (e.nat ?? 1) }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, nRub); }
    gl.depthMask(true); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    R.finition(F.hdr.cs[0], e, cible, cw, ch);
  };
  // vue depuis la mer : e.sol3 = {obs, ze, av, dr, moi, fov, fis, tang}
  R.solMer = (e, cible, cw, ch) => {
    const q = e.sol3, rt = [], cen = e.corps.x.flat(); for (let k = 0; k < 3; k++) { const r = D.rot(k, e.t); rt.push(r[0][0], r[0][1], r[0][2], r[1][0], r[1][1], r[1][2], r[2][0], r[2][1], r[2][2]); }
    // uRT = transposee de la rotation : colonnes GLSL = lignes de R
    const u = { uJour: T.jour, uNuit: T.nuit, uMasq: T.masq, uBruit: T.bruit, uSol: e.sol, uCen: cen, uEp: 1.15, uObs: q.obs, uZe: q.ze, uAv: q.av, uDr: q.dr, uFov: q.fov, uAsp: W / H, uTps: e.film, uFis: q.fis, uExpS: 1, uTang: q.tang || 0, uG: q.g || 9.8, uRT: colonnes(rt), uLons: e.lon, uMoi: q.moi };
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); GLX.vers(F.air); P.air.met(u); GLX.plein(); u.uAir = F.air.cs[0]; GLX.vers(F.pano); P.pano.met(u); GLX.plein(); gl.bindTexture(gl.TEXTURE_2D, F.pano.cs[0].id); gl.generateMipmap(gl.TEXTURE_2D);
    GLX.vers(F.hdr); P.sol.met({ ...u, uPano: F.pano.cs[0], uPx: q.fov / H }); GLX.plein(); prec = null; R.finition(F.hdr.cs[0], e, cible, cw, ch);
  };
  const colonnes = l => { const o = []; for (let k = 0; k < 3; k++) { const m = l.slice(9 * k, 9 * k + 9); o.push(m[0], m[1], m[2], m[3], m[4], m[5], m[6], m[7], m[8]); } return o; };
  R.finition = (src, e, cible, cw, ch) => {
    let s = src; F.bl.forEach((f, i) => { GLX.vers(f); P.reduit.met({ uT: s, uPrem: i ? 0 : 1 }); GLX.plein(); s = f.cs[0]; }); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = F.bl.length - 1; i > 0; i--) { GLX.vers(F.bl[i - 1]); P.agrandit.met({ uT: F.bl[i].cs[0], uK: .82 }); GLX.plein(); } gl.disable(gl.BLEND);
    GLX.vers(F.ldr); P.fin.met({ uT: src, uBl: F.bl[0].cs[0], uExpo: e.expo, uBloom: e.bloom ?? .035, uTps: e.film || 0, uVoile: e.voile || 0, uGris: 0 }); GLX.plein(); GLX.vers(cible || null, cw, ch); P.fxaa.met({ uT: F.ldr.cs[0] }); GLX.plein();
  };
  function inv(m) { // inverse 4x4 generale
    const a = m, b = [], o = new Float32Array(16); b[0] = a[0] * a[5] - a[1] * a[4]; b[1] = a[0] * a[6] - a[2] * a[4]; b[2] = a[0] * a[7] - a[3] * a[4]; b[3] = a[1] * a[6] - a[2] * a[5]; b[4] = a[1] * a[7] - a[3] * a[5]; b[5] = a[2] * a[7] - a[3] * a[6]; b[6] = a[8] * a[13] - a[9] * a[12]; b[7] = a[8] * a[14] - a[10] * a[12]; b[8] = a[8] * a[15] - a[11] * a[12]; b[9] = a[9] * a[14] - a[10] * a[13]; b[10] = a[9] * a[15] - a[11] * a[13]; b[11] = a[10] * a[15] - a[11] * a[14];
    const d = 1 / (b[0] * b[11] - b[1] * b[10] + b[2] * b[9] + b[3] * b[8] - b[4] * b[7] + b[5] * b[6]);
    o[0] = (a[5] * b[11] - a[6] * b[10] + a[7] * b[9]) * d; o[1] = (a[2] * b[10] - a[1] * b[11] - a[3] * b[9]) * d; o[2] = (a[13] * b[5] - a[14] * b[4] + a[15] * b[3]) * d; o[3] = (a[10] * b[4] - a[9] * b[5] - a[11] * b[3]) * d; o[4] = (a[6] * b[8] - a[4] * b[11] - a[7] * b[7]) * d; o[5] = (a[0] * b[11] - a[2] * b[8] + a[3] * b[7]) * d; o[6] = (a[14] * b[2] - a[12] * b[5] - a[15] * b[1]) * d; o[7] = (a[8] * b[5] - a[10] * b[2] + a[11] * b[1]) * d;
    o[8] = (a[4] * b[10] - a[5] * b[8] + a[7] * b[6]) * d; o[9] = (a[1] * b[8] - a[0] * b[10] - a[3] * b[6]) * d; o[10] = (a[12] * b[4] - a[13] * b[2] + a[15] * b[0]) * d; o[11] = (a[9] * b[2] - a[8] * b[4] - a[11] * b[0]) * d; o[12] = (a[5] * b[7] - a[4] * b[9] - a[6] * b[6]) * d; o[13] = (a[0] * b[9] - a[1] * b[7] + a[2] * b[6]) * d; o[14] = (a[13] * b[1] - a[12] * b[3] - a[14] * b[0]) * d; o[15] = (a[8] * b[3] - a[9] * b[1] + a[10] * b[0]) * d; return o;
  }
  R.inv = inv;
}
const RT = 6.371;
