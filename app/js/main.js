// Boucle principale, camera, commandes et affichage des mesures.
'use strict';
const TRV = {};
{
  const $ = id => document.getElementById(id), cv = $('scene');
  const E = TRV.etat = { s: 0, joue: false, vit: 1, vue: '', libre: null, champ: 0, ech: 1, saut: 2, dern: 0, dt: 17, ref: 99, lent: 0, nI: 0, tEch: 0, tMonte: -1e9, bloc: 0, pan: [1e9, 0], pret: false, vueAct: '', depuis: 0, plan: null, der: 0, mes: 0 };
  const SOLEIL = V3.norm([-0.8655, 0.0302, 0.5000]), LON = [.02, .30, .60], VIT = [.25, .5, 1, 2, 4], CTR = [0, 0, 0]; let dip = null;

  // ---------- formats francais
  const nf = (x, d = 0) => x.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
  const sup = n => String(n).replace(/-/g, '⁻').replace(/\d/g, c => '⁰¹²³⁴⁵⁶⁷⁸⁹'[c]);
  const sci = TRV.sci = (x, d = 1) => { if (!isFinite(x) || x === 0) return '0'; let e = Math.floor(Math.log10(Math.abs(x))), m = x / 10 ** e; if (+Math.abs(m).toFixed(d) >= 10) { m /= 10; e++; } return `${nf(m, d)} × 10${sup(e)}`; };
  TRV.nf = nf;
  const duree = m => { const a = Math.abs(m), h = Math.floor(a / 60), r = Math.floor(a % 60), s = Math.floor(a * 60 % 60), z = x => String(x).padStart(2, '0'); return a < 60 ? `${z(r)} min ${z(s)} s` : `${h} h ${z(r)} min`; };
  const long = mm => mm >= 1 ? nf(mm * 1000, 0) + ' <small>km</small>' : nf(mm * 1000, 0) + ' <small>km</small>';

  // ---------- observateur : ocean de la Terre B, position fixe sur le globe
  let obsB = null;
  const zenith = t => { if (!obsB) { const tr = FILM.tc - 16 * .06, c = D.corps(tr).x, d = V3.norm(V3.sub(V3.mul(V3.add(c[0], c[2]), .5), c[1])), i = 43 * Math.PI / 180; obsB = M3.tv(D.rot(1, tr), V3.norm(V3.add([0, 0, Math.cos(i)], V3.mul(d, Math.sin(i))))); } return M3.mv(D.rot(1, t), obsB); };
  function vueSol(t, corps, min) {
    const ze = zenith(t), obs = V3.mad(corps.x[1], ze, RT + 2e-5), a = V3.norm(V3.sub(corps.x[0], obs)), c = V3.norm(V3.sub(corps.x[2], obs)); let m = V3.add(a, c); m = V3.norm(V3.mad(m, ze, -V3.dot(m, ze)));
    const L = E.libre, az = (L ? L.saz : 0) || 0, el = ((L ? L.sel : 0) || 0) + .27; let av = V3.add(V3.mul(m, Math.cos(az)), V3.mul(V3.cross(m, ze), Math.sin(az))); av = V3.norm(V3.add(V3.mul(av, Math.cos(el)), V3.mul(ze, Math.sin(el))));
    const fis = lisse(-34, -4, min), k = fis * fis * .0045, q = E.s * 23; av = V3.norm(V3.add(av, [k * Math.sin(q), k * Math.sin(q * 1.3 + 1), k * Math.sin(q * .9 + 2)]));
    return { obs, ze, av, dr: V3.norm(V3.cross(av, ze)), moi: 1, fov: (L && L.sfov) || 1.14, fis, g: TRV.pesanteur(1, ze, corps, E.acc) };
  }
  TRV.sonde = (t, corps) => { const c = corps.fer, dip = PH.dipoles(t), q = V3.add(V3.mix(c[1], c[2], .5), [0, 0, E.min > 0 ? 9 : Math.max(1.5, V3.len(V3.sub(c[1], c[2])) * .22)]); return { q, m: PH.maxwell(dip, q) }; };
  TRV.pesanteur = (e, ze, corps, acc) => { const p = V3.mad(corps.x[e], ze, RT); let g = [0, 0, 0]; for (let k = 0; k < 3; k++) { const d = V3.sub(corps.x[k], p), r = Math.max(V3.len(d), RT); g = V3.mad(g, d, 398.6 / r ** 3); } return V3.len(V3.sub(g, acc[e])); };

  // ---------- une image
  const cadre = (s, w, h, cw, ch) => {
    FILM.asp = cw / ch; FILM.marge = document.body.classList.contains('nu') ? { g: .86, d: .86, h: .84, b: .84 } : cw / ch < 1.05 || innerWidth < 821 ? { g: .92, d: .92, h: .28, b: .46 } : { g: .92, d: .60, h: .84, b: .56 };
    const plan = FILM.plan(s), t = FILM.t(s), min = FILM.minutes(s), corps = D.corps(t); let vue = E.vue || plan.vue; if (vue === 'sol' && min > -1.2) vue = 'reel';
    if (plan !== E.plan || vue !== E.vueAct) { E.saut = 2; if (vue !== E.vueAct) { E.depuis = performance.now(); E.vueAct = vue; TRV.lentille(vue); } E.plan = plan; }
    const nat = E.fixe ? 1 : lisse(0, 900, performance.now() - E.depuis), acc = PH.accel(t); let cam;
    if (E.libre) { const L = E.libre, c = L.sujet >= 0 ? corps.x[L.sujet] : CTR; cam = FILM.orb(c, L.d, L.az, L.el, L.fov); } else cam = FILM.camera(s, vue);
    E.cam = cam; E.t = t; E.min = min; E.corps = corps; E.acc = acc; R.taille(w, h);
    const Tc = 2.4, ph = (s / Tc) % 1, p2 = (ph + .5) % 1, f0 = borne(s, 0, FILM.duree), fl = p => borne(t - FILM.t(borne(f0 - (p - .5) * Tc, 0, FILM.duree)), -.6, .6);
    const lum = PH.lumieres(t, corps), ch0 = lisse(0, .34, PH.chaud || 0), ch1 = lisse(.30, .62, PH.chaud || 0), dmax = Math.max(...PH.paires(corps.x));
    const e = { t, cam, sol: SOLEIL, corps, lon: LON, lum, acc, expo: mel(1.42, .86, ch0) * mel(1, .66, ch1) * (1 + .32 * lisse(-300, -900, min)), film: s, flux: [fl(ph), fl(p2), Math.abs(1 - 2 * ph)], mode: vue, carte: min < 9 ? 1 : 0, ctr: CTR, etC: 24, etN: borne(dmax * 1.25, 72, 620), nid: .48 * Math.min(...PH.paires(corps.fer)), noy: corps.fer.flatMap(x => [x[0], x[1]]), bas: -8.5, prof: .115, pasN: dmax > 260 ? 25 : dmax > 90 ? 10 : 5, zc: 0, champ: E.vue === 'coupe' || E.libre ? E.champ : plan.champ || E.champ, saut: E.saut > 0, nat, nua: s * .00004, bloom: .034, tChaud: FILM.tc - .12, sous: E.ech < .6 ? 4 : 6 };
    if (vue === 'gravite') PH.amas(t); if (vue === 'magnetique') { dip = PH.dipoles(t); PH.lignes(dip); }
    if (vue === 'sol') { e.sol3 = vueSol(t, corps, min); e.expo = 1.5; e.bloom = .05; R.solMer(e, null, cw, ch); } else R.image(e, null, cw, ch); if (E.saut > 0) E.saut--;
    return e;
  };
  TRV.image = (s, w = 1600, h = 900) => { if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } E.saut = 1; E.fixe = true; FILM.dec = 1; const e = cadre(s, w, h, w, h); E.fixe = false; GLX.gl.finish(); return e; };

  const ECH = [1, .86, .74, .62, .52, .44];
  function boucle(now) {
    requestAnimationFrame(boucle); if (!E.pret || document.hidden) { E.dern = now; return; } const dt = Math.min(120, now - E.dern); E.dern = now;
    FILM.dec += ((document.body.classList.contains('accueil') ? 0 : 1) - FILM.dec) * (1 - Math.exp(-dt / 1100));
    if (E.joue) { E.s += dt / 1000 * E.vit; if (E.s >= FILM.duree) { E.s = FILM.duree; TRV.joue(false); } }
    const lim = D.pret < D.meta.t.length ? FILM.sDeT(D.meta.t[Math.max(1, D.pret - 2)]) : FILM.duree; if (E.s > lim) E.s = lim;
    // resolution interne ajustee a la carte graphique : cadence de l'ecran tant que l'image reste fine, 30 images par seconde au moins ensuite
    E.dt += (dt - E.dt) * .06; if (++E.nI > 60) E.ref = Math.min(E.ref, E.dt); const i = ECH.indexOf(E.ech), seuil = Math.max(i < 3 ? 22.5 : 38, Math.min(E.ref, 33.4) * 1.15); E.lent += ((dt > seuil ? 1 : 0) - E.lent) * .03;
    if (now - E.tEch > 1400) { if (E.lent > .4 && i < ECH.length - 1) { if (now - E.tMonte < 9000) E.bloc = now + 6e4; E.ech = ECH[i + 1]; E.tEch = now; E.lent = 0; } else if (E.lent < .04 && i > 0 && now - E.tEch > 9000 && now > E.bloc) { E.ech = ECH[i - 1]; E.tEch = E.tMonte = now; E.lent = 0; } }
    const pr = Math.min(devicePixelRatio || 1, 1920 / Math.max(innerWidth, 1) > 1 ? 1.5 : 1), cw = Math.round(innerWidth * pr), ch = Math.round(innerHeight * pr); if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
    const k = E.ech * Math.min(1, Math.sqrt(2.1e6 / (cw * ch))); E.dim = [Math.round(cw * k), Math.round(ch * k), cw, ch]; cadre(E.s, ...E.dim); noms();
    if (now - E.mes > 180) { E.mes = now; mesures(); }
  }

  // ---------- etiquettes des planetes
  const NS = [...$('noms').children].slice(0, 3), SONDE = $('noms').children[3];
  function noms() { const vis = E.vueAct !== 'sol' && E.vueAct !== 'coupe' && E.min < 240, as = innerWidth / innerHeight, VP = M4.mul(M4.persp(E.cam.f, as, .1, 5000), M4.vue(E.cam.x, E.cam.c, E.cam.u));
    NS.forEach((n, i) => { const c = E.corps.fer[i], d = V3.len(V3.sub(E.cam.x, c)), q = M4.pt(VP, V3.add(c, [0, 0, RT * 1.18])), ok = vis && q[2] > 0 && Math.abs(q[0]) < 1.05 && Math.abs(q[1]) < 1.02 && d > RT * 2.4 && !((q[0] * .5 + .5) * innerWidth > E.pan[0] && (.5 - q[1] * .5) * innerHeight < E.pan[1]); n.style.opacity = ok ? .9 : 0; if (ok) n.style.transform = `translate(${((q[0] * .5 + .5) * innerWidth).toFixed(1)}px,${((.5 - q[1] * .5) * innerHeight).toFixed(1)}px) translate(-50%,-110%)`; });
    const mg = E.vueAct === 'magnetique', q = mg ? M4.pt(VP, TRV.sonde(E.t, E.corps).q) : null, ok = q && q[2] > 0 && Math.abs(q[0]) < 1 && Math.abs(q[1]) < 1; SONDE.style.opacity = ok ? 1 : 0; if (ok) SONDE.style.transform = `translate(${((q[0] * .5 + .5) * innerWidth).toFixed(1)}px,${((.5 - q[1] * .5) * innerHeight).toFixed(1)}px) translate(-.5em,-50%)`; }

  // ---------- mesures
  let cles = ''; const L = $('lignes');
  const rangs = R0 => { const k = R0.map(r => r[0]).join('|'); if (k !== cles) { cles = k; L.replaceChildren(...R0.map(r => { const d = document.createElement('div'), a = document.createElement('dt'), b = document.createElement('dd'); a.textContent = r[0]; d.append(a, b); return d; })); } R0.forEach((r, i) => { const b = L.children[i].lastChild; if (b.innerHTML !== r[1]) b.innerHTML = r[1]; }); };
  function mesures() {
    const m = E.min, c = E.corps, t = E.t; $('hTemps').textContent = duree(m); $('hSens').textContent = m < 0 ? 'avant le contact' : 'après le contact';
    const lg = E.libre || E.vue ? '' : FILM.legende(E.s); if ($('legende').textContent !== lg) $('legende').textContent = lg;
    const p = PH.paires(c.fer), i = p.indexOf(Math.min(...p)), [a, b] = [[0, 1], [1, 2], [2, 0]][i], v = V3.len(V3.sub(c.vfer[a], c.vfer[b]));
    if (m < 0) { const dA = V3.sub(c.x[0], c.x[1]), dC = V3.sub(c.x[2], c.x[1]), g = E.g = TRV.pesanteur(1, V3.norm(V3.len(dA) < V3.len(dC) ? dA : dC), c, E.acc), z = PH.maree(1, c.x);
      rangs([['Distance entre centres, paire la plus proche', long(p[i])], ['Vitesse relative de cette paire', nf(v, 1) + ' <small>km/s</small>'], ['Pesanteur sur la Terre B, côté tourné vers sa voisine', nf(g, 2) + ` <small>m/s²</small><em>Balance : ${nf(70 * g / 9.82, 0)} kg pour une personne de 70 kg</em>`], ['Marée d\'équilibre sur la Terre B', z < 1000 ? nf(z, 0) + ' <small>m</small>' : nf(z / 1000, z < 1e4 ? 1 : 0) + ' <small>km</small>'], ['Force entre les deux Terres les plus proches', sci(PH.force(p[i])) + ' <small>N</small>']]); }
    else { const u = D.journal('U', t) - D.meta.journal.U[0], j = u * 1e27 / 3.828e26 / 86400; if (E.vueAct === 'gravite') E.gm = PH.gMax();
      rangs([['Distance entre noyaux, paire la plus proche', long(p[i])], ['Manteau rocheux en fusion', nf(100 * D.journal('fondu', t), 0) + ' <small>%</small>'], ['Température des zones les plus chaudes', nf(Math.round(D.journal('T99', t) / 100) * 100, 0) + ' <small>K</small>'], ['Pression maximale', nf(D.journal('Pmax', t), 0) + ` <small>GPa</small><em>${nf(D.journal('Pmax', t) / 364, 1)} fois la pression au centre de la Terre</em>`], ['Énergie convertie en chaleur et compression', sci(Math.max(u, 0) * 1e27) + ` <small>J</small><em>${nf(j, j < 10 ? 1 : 0)} jours de rayonnement du Soleil</em>`]]); }
    const r = $('temps'); if (document.activeElement !== r || !E.gliss) r.value = 1000 * E.s / FILM.duree; r.style.setProperty('--p', (100 * E.s / FILM.duree).toFixed(2) + '%'); r.setAttribute('aria-valuetext', duree(m) + (m < 0 ? ' avant le contact' : ' après le contact'));
    const pn = $('mesures').getBoundingClientRect(); E.pan = document.body.classList.contains('nu') || innerWidth < 821 ? [1e9, 0] : [pn.left - 40, pn.bottom]; majLentille(); if (!$('doc').hidden) LOIS.maj(); SON.maj(m, PH.chaud || 0, v);
  }

  // ---------- panneau propre a chaque vue
  const T = $('lentille'), GR = 'linear-gradient(to right,#4c5fc0,#86a9d6 38%,#8a9094 64%,#e2a566 82%,#c8432a)', CH = 'linear-gradient(to right,#1d1436,#8a2a78 25%,#ef7a4a 50%,#fdd27c 75%,#fffbe8)';
  TRV.lentille = v => { document.body.dataset.vue = v;
    if (v === 'gravite') T.innerHTML = `<h3>Champ de gravité</h3><div id="gC"><div class="ech" style="background:${GR}"></div><div class="gra"><span>0</span><span>3</span><span>6</span><span>9,8</span><span>12 m/s²</span></div><p>Couleur des planètes : pesanteur ressentie au sol.</p></div><p class="long">Nappe : potentiel gravitationnel, profondeur proportionnelle. Une ligne tous les 10 km²/s².</p><div class="eq"><b>g = Σ G m r / r³</b><span id="lG"></span></div>`;
    else if (v === 'magnetique') T.innerHTML = '<h3>Équations de Maxwell, au point sonde</h3><div class="eq"><b>∇·E = ρ/ε₀</b><span id="x1"></span></div><div class="eq"><b>∇·B = 0</b><span id="x2"></span></div><div class="eq"><b>∇×E = −∂B/∂t</b><span id="x3"></span></div><div class="eq"><b>∇×B = μ₀J + μ₀ε₀ ∂E/∂t</b><span id="x4"></span></div><p class="long" id="x5"></p>';
    else if (v === 'coupe') { T.innerHTML = '<h3>Coupe dans le plan de l\'impact</h3><div id="cEch"></div><div class="seg gr" role="group" aria-label="Grandeur affichée"><button data-c="0">Température</button><button data-c="1">Fer et roche</button><button data-c="2">Densité</button></div>'; T.querySelectorAll('button').forEach(b => { b.style.pointerEvents = 'auto'; b.onclick = () => { E.champ = +b.dataset.c; echCoupe(); }; }); echCoupe(); }
    else if (v === 'sol') T.innerHTML = '<h3>Vue depuis l\'océan, Terre B</h3><p id="lS"></p>';
    else T.textContent = '';
  };
  const echCoupe = () => { const q = $('cEch'); if (!q) return; q.innerHTML = [`<div class="ech" style="background:${CH}"></div><div class="gra"><span>1 200</span><span>5 400</span><span>24 000 K</span></div>`, '<div class="ech" style="background:linear-gradient(to right,#6b3a22,#c98548 49%,#8b9aa8 51%,#eef3f6)"></div><div class="gra"><span>Roche</span><span>Fer</span></div>', '<div class="ech" style="background:linear-gradient(to right,#2a2470,#1f9aa2 50%,#fbf5b0)"></div><div class="gra"><span>2</span><span>8</span><span>13,5 g/cm³</span></div>'][E.champ]; T.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.c === E.champ)); };
  function majLentille() {
    const v = E.vueAct;
    if (v === 'gravite') { $('gC').hidden = E.min >= 9; const c = PH.champAmas(CTR); $('lG').textContent = `Au centre du système : ${nf(V3.len(c.g), 2)} m/s², horloge ralentie de ${nf(PH.retard(c.phi), 0)} µs par jour.` + (E.min >= 0 && E.gm ? ` Gravité maximale : ${nf(E.gm, 1)} m/s².` : ''); }
    else if (v === 'magnetique' && dip) {
      const c = E.corps.fer, m = TRV.sonde(E.t, E.corps).m;
      const nul = (a, g) => { const q = Math.abs(a) / g; return q < 1e-15 ? 'à la précision machine' : `à ${sci(q, 0)} près`; };
      $('x1').textContent = `Vide, ρ = 0. Divergence nulle ${nul(m.divE, m.gE)}.`; $('x2').textContent = `Divergence nulle ${nul(m.divB, m.gB)}.`;
      $('x3').textContent = `${sci(V3.len(m.rotE), 2)} = ${sci(V3.len(m.dBdt), 2)} V/m², écart ${sci(m.ecartFaraday, 0)}.`; $('x4').textContent = `Vide, J = 0. ${sci(V3.len(m.rotB), 2)} = ${sci(V3.len(m.depl), 2)} T/m, écart ${sci(m.ecartAmpere, 0)}.`;
      const dBC = V3.len(V3.sub(c[1], c[2])), b = V3.len(m.B) * 1e6, el = V3.len(m.E) * 1000; $('x5').textContent = `Sonde entre B et C : champ magnétique ${nf(b, b < 10 ? 2 : 0)} µT, champ électrique induit ${nf(el, el < 10 ? 2 : 0)} mV/m. Force entre les deux aimants : ${sci(PH.forceMag(dBC) / PH.force(dBC), 0)} fois leur gravité.`;
    } else if (v === 'sol') { const o = V3.mad(E.corps.x[1], zenith(E.t), RT), f = k => 2 * Math.asin(Math.min(1, RT / V3.len(V3.sub(E.corps.x[k], o)))) * 180 / Math.PI, a = f(0), b = f(2); $('lS').textContent = `Diamètre apparent : ${nf(a, a < 10 ? 1 : 0)}° pour la Terre A, ${nf(b, b < 10 ? 1 : 0)}° pour la Terre C. La pleine Lune en fait 0,5. Pesanteur à cet endroit : ${nf(TRV.pesanteur(1, zenith(E.t), E.corps, E.acc), 1)} m/s².`; }
  }

  // ---------- commandes
  TRV.joue = v => { E.joue = v; $('iJouer').setAttribute('d', v ? 'M6 4.5h4v15H6zM14 4.5h4v15h-4z' : 'M7 4.5v15l12.5-7.5z'); $('bJouer').setAttribute('aria-label', v ? 'Pause' : 'Lecture'); SON.joue(v); };
  const bulle = TRV.bulle = x => { const b = $('bulle'); b.textContent = x; b.classList.add('vu'); clearTimeout(b.h); b.h = setTimeout(() => b.classList.remove('vu'), 3600); };
  const majVues = () => $('vues').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === E.vue && !(b.dataset.v === '' && E.libre)));
  TRV.vue = v => { if (v === 'sol' && E.min > -1.2) { bulle('Observateur au sol disponible seulement avant le contact.'); return; } E.vue = v; if (v === '') E.libre = null; else if (E.libre) E.libre.saz = E.libre.sel = 0; E.saut = 2; E.mes = 0; majVues(); };
  const va = s => { E.s = borne(s, 0, FILM.duree); E.saut = 2; E.mes = 0; };
  TRV.va = va;
  const plein = () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => bulle('Plein écran refusé par cette fenêtre. Ouvrez la page dans son propre onglet, ou appuyez sur F11.')); };
  const lib = () => { if (!E.libre) { const c = E.cam, d = V3.sub(c.x, c.c), r = V3.len(d); E.libre = { sujet: -1, d: V3.len(c.x) / RT, az: Math.atan2(c.x[1], c.x[0]) * 180 / Math.PI, el: Math.asin(c.x[2] / V3.len(c.x)) * 180 / Math.PI, fov: borne(c.f * 180 / Math.PI, 20, 46), saz: 0, sel: 0, sfov: 1.14 };
      if (r < RT * 12 && V3.len(c.x) > RT * 30) { const i = E.corps.x.map(x => V3.len(V3.sub(x, c.x))); const k = i.indexOf(Math.min(...i)), q = V3.sub(c.x, E.corps.x[k]); Object.assign(E.libre, { sujet: k, d: V3.len(q) / RT, az: Math.atan2(q[1], q[0]) * 180 / Math.PI, el: Math.asin(q[2] / V3.len(q)) * 180 / Math.PI }); }
      if (!E.vue) E.vue = E.vueAct; majVues(); bulle('Caméra libre. Bouton « Visite guidée » pour reprendre le film.'); } return E.libre; };
  function commandes() {
    $('bJouer').onclick = () => { if (!E.joue && E.s >= FILM.duree - .01) va(0); TRV.joue(!E.joue); }; $('bDebut').onclick = () => { va(0); }; $('bVit').onclick = () => { E.vit = VIT[(VIT.indexOf(E.vit) + 1) % VIT.length]; $('bVit').textContent = '× ' + nf(E.vit, E.vit < 1 ? (E.vit === .5 ? 1 : 2) : 0); };
    $('vues').querySelectorAll('button').forEach(b => b.onclick = () => TRV.vue(b.dataset.v)); $('bLois').onclick = () => { $('doc').hidden = false; document.body.classList.add('lit'); LOIS.ouvre(); $('bFermer').focus(); }; $('bFermer').onclick = () => { $('doc').hidden = true; document.body.classList.remove('lit'); $('bLois').focus(); };
    $('bSon').onclick = () => { const v = SON.bascule(); $('bSon').textContent = v ? 'Son actif' : 'Son coupé'; $('bSon').setAttribute('aria-pressed', v); }; $('bPlein').onclick = plein; document.onfullscreenchange = () => { $('bPlein').textContent = document.fullscreenElement ? 'Quitter' : 'Plein écran'; };
    const nu = v => { document.body.classList.toggle('nu', v); }; $('bMasque').onclick = () => { nu(true); bulle('Touche H ou clic pour réafficher les commandes.'); };
    const t = $('temps'); t.oninput = () => { E.gliss = true; va(t.value / 1000 * FILM.duree); }; t.onchange = () => { E.gliss = false; };
    addEventListener('keydown', ev => { if (ev.ctrlKey || ev.metaKey || ev.altKey) return; const k = ev.key; if (document.body.classList.contains('accueil')) { if ((k === ' ' || k === 'Enter') && !$('bLancer').disabled) { ev.preventDefault(); $('bLancer').click(); } return; } if (!$('doc').hidden) { if (k === 'Escape') $('bFermer').click(); return; } if (ev.target.tagName === 'BUTTON' && (k === ' ' || k === 'Enter')) return;
      if (k === ' ') { ev.preventDefault(); $('bJouer').click(); } else if (ev.target.id !== 'temps' && k === 'ArrowRight') va(E.s + 4); else if (ev.target.id !== 'temps' && k === 'ArrowLeft') va(E.s - 4); else if (k >= '0' && k <= '5') TRV.vue(['', 'reel', 'gravite', 'magnetique', 'coupe', 'sol'][+k]); else if (k === 'f' || k === 'F') plein(); else if (k === 'l' || k === 'L') $('bLois').click(); else if (k === 'h' || k === 'H') nu(!document.body.classList.contains('nu')); else if (k === 's' || k === 'S') $('bSon').click(); });
    // orbite a la souris ou au doigt, zoom a la molette ou au pincement
    const pt = new Map(); let ec = 0, bouge = 0; cv.onpointerdown = ev => { cv.setPointerCapture(ev.pointerId); pt.set(ev.pointerId, [ev.clientX, ev.clientY]); bouge = 0; }; const fin = ev => { if (pt.delete(ev.pointerId) && bouge < 4 && document.body.classList.contains('nu')) nu(false); ec = 0; }; cv.onpointerup = fin; cv.onpointercancel = fin;
    cv.onpointermove = ev => { const a = pt.get(ev.pointerId); if (!a) return; const dx = ev.clientX - a[0], dy = ev.clientY - a[1]; bouge += Math.abs(dx) + Math.abs(dy); if (bouge < 4) return; const l = lib(); if (pt.size === 1) { if (E.vueAct === 'sol') { l.saz = borne(l.saz - dx * .0016, -2.6, 2.6); l.sel = borne(l.sel + dy * .0014, -.35, .8); } else { l.az -= dx * .22; l.el = borne(l.el + dy * .18, -86, 86); } } a[0] = ev.clientX; a[1] = ev.clientY;
      if (pt.size === 2) { const [p, q] = [...pt.values()], d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (ec) zoom(ec / d); ec = d; } };
    const zoom = k => { const l = lib(); if (E.vueAct === 'sol') l.sfov = borne(l.sfov * k, .3, 1.5); else l.d = borne(l.d * k, l.sujet >= 0 ? 1.25 : 2.2, 400); }; cv.addEventListener('wheel', ev => { ev.preventDefault(); zoom(Math.exp(borne(ev.deltaY, -120, 120) * .0011)); }, { passive: false });
    cv.ondblclick = ev => { const q = [ev.clientX / innerWidth * 2 - 1, 1 - ev.clientY / innerHeight * 2], VP = M4.mul(M4.persp(E.cam.f, innerWidth / innerHeight, .1, 5000), M4.vue(E.cam.x, E.cam.c, E.cam.u)); let k = -1, m = .3; E.corps.fer.forEach((c, i) => { const p = M4.pt(VP, c), d = Math.hypot((p[0] - q[0]) * innerWidth / innerHeight, p[1] - q[1]); if (p[2] > 0 && d < m) { m = d; k = i; } }); const l = lib(); l.sujet = k; l.d = k >= 0 ? 4.2 : 12; E.saut = 2; bulle(k >= 0 ? `Caméra centrée sur la Terre ${'ABC'[k]}.` : 'Caméra centrée sur le système.'); };
    let rep; const actif = () => { clearTimeout(rep); document.body.style.cursor = ''; }; addEventListener('pointermove', actif);
  }

  // ---------- demarrage
  (async () => {
    const et = $('etat'), barre = $('charge').firstChild;
    try {
      if (!window.WebGL2RenderingContext || !R.init(cv)) { et.textContent = 'Cette simulation demande WebGL2 avec cibles de rendu flottantes. Essayez Chrome, Edge ou Firefox récent sur un ordinateur.'; return; }
      let a = 0, b = 0; const maj = () => { const p = a * .9 + b * .1; barre.style.width = (100 * p).toFixed(1) + '%'; et.textContent = `Chargement des trajectoires : ${Math.round(100 * p)} %`; };
      const tx = R.textures().then(() => { b = 1; maj(); }); await D.charge(p => { a = p; maj(); }); await tx; et.textContent = 'Préparation de la croûte'; await new Promise(r => setTimeout(r, 30)); R.donnees(); FILM.prepare();
      const m = D.meta; $('fiche').textContent = `Collision calculée avec ${nf(m.N)} particules et ${nf(m.calcul.pasHydro)} pas de temps : gravité de Newton paire par paire, fluide compressible, ondes de choc, équation d'état du fer et de la roche.`;
      const rp = () => $('reperes').replaceChildren(...FILM.reperes().map(r => { const s = document.createElement('span'); s.textContent = r.nom; s.style.left = 100 * r.s / FILM.duree + '%'; if (r.contact) s.className = 'contact'; return s; })); rp();
      LOIS.init(); commandes(); majVues(); TRV.lentille('reel'); E.pret = true; const h = +new URLSearchParams(location.search).get('s'); if (h) va(h); mesuresPretes(); requestAnimationFrame(t => { E.dern = t; boucle(t); });
      D.reste.then(() => { if (E.dim && document.body.classList.contains('accueil')) { for (const p of FILM.plans) cadre((p.a + p.b) / 2, ...E.dim); E.saut = 2; cadre(E.s, ...E.dim); } // premiere execution de chaque vue pendant l'accueil : pas d'a-coup ensuite
        barre.style.width = '100%'; et.textContent = 'Prêt. Commandes : souris pour tourner, molette pour zoomer, espace pour mettre en pause.'; }).catch(e => { et.textContent = 'Chargement incomplet : ' + e.message; });
    } catch (e) { console.error(e); et.textContent = 'Erreur au démarrage : ' + e.message; }
  })();
  function mesuresPretes() { const b = $('bLancer'); b.disabled = false; b.onclick = () => { document.body.classList.remove('accueil'); $('accueil').classList.add('parti'); setTimeout(() => $('accueil').hidden = true, 900); va(0); TRV.joue(true); cv.focus(); }; }
}
