// Panneau « Lois et methode » : lois physiques avec valeur en direct, bilan d'energie, methode, limites, sources.
'use strict';
const LOIS = {};
{
  const $ = id => document.getElementById(id), nf = (x, d) => TRV.nf(x, d), sci = (x, d) => TRV.sci(x, d), J = 1e27, MT = 5.9722e24;
  const km = x => x >= 1 ? nf(x * 1000) + ' km' : nf(x * 1000) + ' km';

  // etat de choc de la roche (relations de Rankine-Hugoniot fermees par l'equation d'etat du calcul)
  LOIS.choc = up => { const e = D.meta.calcul.eos.manteau, u = up * up / 2, P = r => { const n = r / e.r0, m = n - 1; return (e.a + e.b / (u / (e.E0 * n * n) + 1)) * r * u + e.A * m + e.B * m * m; }; let a = e.r0 * 1.0001, b = e.r0 * 4; for (let i = 0; i < 50; i++) { const c = (a + b) / 2; if (P(c) * (1 / e.r0 - 1 / c) < up * up) a = c; else b = c; } const p = P(a); return { P: p, Us: p / (e.r0 * up), rho: a }; };

  const GR = [
    ['Mécanique et gravitation', [
      ['Gravitation universelle (Newton)', 'F = G m₁ m₂ / r²', x => sci(PH.force(x.d)) + ' N', x => `Force entre les Terres ${x.nom}, considérées comme deux points. Dans le calcul : somme sur les 5,2 milliards de paires de particules.`],
      ['Équation de Poisson', '∇²Φ = 4πGρ', x => nf(-x.phi, 0) + ' km²/s²', 'Profondeur du puits de potentiel au centre du système. Forme continue de la loi de Newton, à l\'origine de la nappe de la vue Gravité.'],
      ['Deuxième loi de Newton', 'm a = ΣF', x => nf(V3.len(x.acc[1]), 2) + ' m/s²', 'Accélération d\'ensemble de la Terre B vers les deux autres.'],
      ['Troisième loi et quantité de mouvement', 'Σ m v = constante', x => sci(x.j('P') * 1e24, 0) + ' kg·m/s', x => `Résultante des trois planètes, nulle au départ. Rapportée à la quantité de mouvement d'une seule Terre à 10 km/s : ${sci(x.j('P') * 1e24 / (MT * 1e4), 0)}.`],
      ['Conservation du moment cinétique', 'L = Σ r × m v', x => sci(x.j('Lz') * 1e30, 2) + ' kg·m²/s', x => `Écart depuis le début du calcul : ${sci(Math.abs(x.j('Lz') / D.meta.journal.Lz[0] - 1) * 100, 0)} %. Cause de la rotation rapide de la planète finale.`],
      ['Vitesse de libération mutuelle', 'v = √(2G(m₁+m₂) / r)', x => nf(Math.sqrt(4 * 398.6 / Math.max(x.d, .5)), 1) + ' km/s', x => `Vitesse relative actuelle : ${nf(x.v, 1)} km/s. Au contact, 11,2 km/s pour deux Terres seules ; la troisième ajoute le reste.`],
      ['Limite de Roche', 'd = 2,44 R (ρ₁/ρ₂)^⅓', x => nf(x.d / (2.44 * RT), 2) + ' fois la limite', x => `Limite de 15 500 km entre centres pour deux Terres : dislocation par les marées en dessous. Distance actuelle : ${km(x.d)}.`],
      ['Marée d\'équilibre', 'ζ = −W₂ / g', x => x.m < 0 ? (z => z < 1000 ? nf(z) + ' m' : nf(z / 1000, z < 1e4 ? 1 : 0) + ' km')(PH.maree(1, x.c.x)) : 'Croûte détruite', 'Hauteur de l\'océan de la Terre B sous l\'attraction des deux autres, à l\'équilibre. La Lune donne environ 0,5 m.']]],
    ['Fluides, chocs et chaleur', [
      ['Équilibre hydrostatique', 'dP/dr = −ρ g', () => '365 GPa', 'Pression au centre de chaque Terre avant le choc. Valeur du modèle sismologique PREM : 364 GPa.'],
      ['Conservation de la masse', 'dρ/dt = −ρ ∇·v', () => sci(3 * MT, 2) + ' kg', 'Trois masses terrestres, sans perte : 102 000 particules de 1,76 × 10²⁰ kg.'],
      ['Équation d\'Euler', 'ρ dv/dt = −∇P + ρ g', x => nf(x.j('vmax'), 1) + ' km/s', 'Vitesse maximale de la matière. Roche et fer se comportent comme des fluides à cette échelle d\'énergie.'],
      ['Équation d\'état (Tillotson)', 'P = P(ρ, u)', x => nf(x.j('Pmax')) + ' GPa', 'Pression maximale dans le système. Une loi pour le fer, une loi pour la roche, solide, liquide et vapeur comprises.'],
      ['Onde de choc (Rankine-Hugoniot)', 'P = ρ₀ U<sub>s</sub> u<sub>p</sub>', x => { const c = LOIS.choc(Math.max(x.v, .4) / 2); return nf(c.P) + ' GPa'; }, x => { const c = LOIS.choc(Math.max(x.v, .4) / 2); return `Pression de choc roche contre roche à la vitesse relative actuelle, front à ${nf(c.Us, 1)} km/s. Vitesse du son dans la croûte : environ 6 km/s.`; }],
      ['Premier principe', 'dU = δW + δQ', x => sci(Math.max(x.j('U') - x.U0, 0) * J) + ' J', 'Énergie interne gagnée par compression et par choc depuis le début du calcul.'],
      ['Second principe', 'dS ≥ 0', x => nf(100 * x.j('fondu')) + ' % fondu', 'Part du manteau au-dessus de 2 900 K. Conversion irréversible du mouvement en chaleur par les fronts de choc et la viscosité.'],
      ['Conservation de l\'énergie', 'K + U + W = constante', x => nf(100 * (x.j('E') / D.meta.journal.E[0] - 1), 3) + ' %', 'Écart sur l\'énergie totale depuis le début du calcul.']]],
    ['Électromagnétisme', [
      ['Maxwell-Gauss', '∇·E = ρ / ε₀', () => '0 V/m²', x => `Vide autour des planètes, sans charge. Résidu numérique relatif : ${sci(Math.abs(x.mx.divE) / x.mx.gE, 0)}.`],
      ['Maxwell-Thomson', '∇·B = 0', () => '0 T/m', x => `Absence de charge magnétique. Résidu numérique relatif : ${sci(Math.abs(x.mx.divB) / x.mx.gB, 0)}.`],
      ['Maxwell-Faraday', '∇×E = −∂B/∂t', x => sci(V3.len(x.mx.rotE), 2) + ' V/m²', x => `Second membre : ${sci(V3.len(x.mx.dBdt), 2)} T/s, écart relatif ${sci(x.mx.ecartFaraday, 0)}. Induction produite par les trois aimants en mouvement.`],
      ['Maxwell-Ampère', '∇×B = μ₀J + μ₀ε₀ ∂E/∂t', x => sci(V3.len(x.mx.rotB), 2) + ' T/m', x => `Second membre : ${sci(V3.len(x.mx.depl), 2)} T/m, écart relatif ${sci(x.mx.ecartAmpere, 0)}. Courant de déplacement seul, faute de courant de conduction dans le vide.`],
      ['Force de Lorentz', 'F = q (E + v × B)', x => nf(V3.len(x.mx.E) * 2 * RT, V3.len(x.mx.E) * 2 * RT < 10 ? 2 : 0) + ' MV', 'Tension induite sur un diamètre terrestre, au point sonde situé entre les Terres B et C.'],
      ['Interaction de deux dipôles', 'F = 3μ₀m² / 2πr⁴', x => sci(PH.forceMag(x.d)) + ' N', x => `Rapport avec la gravité : ${sci(PH.forceMag(x.d) / PH.force(x.d), 0)}. Effet nul sur les trajectoires, d'où un champ magnétique calculé à partir du mouvement, sans action en retour.`]]],
    ['Lumière et relativité', [
      ['Loi de Planck, déplacement de Wien', 'λ<sub>max</sub> = b / T', x => nf(PH.wien(x.T99)) + ' nm', x => `Pour les zones les plus chaudes, à ${nf(Math.round(x.T99 / 100) * 100)} K. Couleurs du magma intégrées sur le spectre de Planck.`],
      ['Loi de Stefan-Boltzmann', 'M = σ T⁴', () => nf(PH.sigma * 2300 ** 4 / 1e6, 1) + ' MW/m²', x => { const u = Math.max(x.j('U') - x.U0, 0) * J, y = u / (PH.sigma * 2300 ** 4 * 4 * Math.PI * (1.1e7) ** 2) / 3.156e7; return `Émission d'une surface à 2 300 K. Temps nécessaire pour évacuer la chaleur produite : ${y < 1 ? 'moins d\'un an' : 'environ ' + nf(+y.toPrecision(1)) + ' ans'}.`; }],
      ['Diffusion de Rayleigh', 'σ ∝ 1 / λ⁴', () => '4,4 fois', 'Bleu (450 nm) davantage diffusé que le rouge (650 nm) : liseré bleu des atmosphères, couchers de soleil rouges.'],
      ['Relativité générale, temps', 'Δt / t = Φ / c²', x => nf(PH.retard(x.phi)) + ' µs/jour', 'Retard d\'une horloge placée au centre du système. À la surface de la Terre actuelle : 60 µs par jour.'],
      ['Ondes gravitationnelles', 'P = (G / 5c⁵) ⟨Q‴²⟩', x => x.t < 0 ? 'Négligeables' : sci(x.j('Pog'), 0) + ' W', 'Puissance rayonnée par le système. La Terre autour du Soleil : environ 200 W.']]]
  ];

  const ctx = () => {
    const E = TRV.etat, c = E.corps, p = PH.paires(c.fer), i = p.indexOf(Math.min(...p)), [a, b] = [[0, 1], [1, 2], [2, 0]][i], t = E.t, now = performance.now();
    if (!LOIS.gT || now - LOIS.gT > 900) { LOIS.gT = now; LOIS.P = D.positions(t, LOIS.P); LOIS.phi = D.gravite(LOIS.P, [0, 0, 0], .06674 * D.meta.mp).phi; }
    return { t, m: E.min, c, d: p[i], nom: 'ABC'[a] + ' et ' + 'ABC'[b], v: V3.len(V3.sub(c.vfer[a], c.vfer[b])), acc: E.acc, j: k => D.journal(k, t), U0: D.meta.journal.U[0], T99: D.journal('T99', t), phi: LOIS.phi, mx: TRV.sonde(t, c).m };
  };
  LOIS.maj = () => { if (!LOIS.el) return; const x = ctx(); LOIS.el.forEach(([l, o, s]) => { const v = l[2](x); if (o.innerHTML !== v) o.innerHTML = v; if (typeof l[3] === 'function') { const w = l[3](x); if (s.textContent !== w) s.textContent = w; } }); LOIS.repere && LOIS.repere(); };

  // ---------- bilan d'energie : variations depuis le debut de la chute
  function bilan() {
    const M = D.meta, jr = M.journal, E3 = t => { const p = D.approche(t), d = PH.paires(p.x); return { K: .5 * 5972.2 * p.v.reduce((s, v) => s + V3.dot(v, v), 0), W: -398.6 * 5972.2 * d.reduce((s, r) => s + 1 / r, 0) }; }, z = E3(0), a = E3(-172.8), pts = [];
    for (let m = -240; ; m += 4) { const t = FILM.tc + m * .06; if (t >= 0) break; const e = E3(t); pts.push([m / 60, (e.K - a.K) / 1e5, 0, (e.W - a.W) / 1e5]); }
    for (let i = 0; i < M.t.length; i++) pts.push([(M.t[i] - FILM.tc) / 3.6, (jr.K[i] - jr.K[0] + z.K - a.K) / 1e5, (jr.U[i] - jr.U[0]) / 1e5, (jr.W[i] - jr.W[0] + z.W - a.W) / 1e5]);
    return pts.map(p => [...p, p[1] + p[2] + p[3]]);
  }
  LOIS.bilan = bilan;
  const SER = [['Énergie cinétique', 'var(--s1)', 1], ['Énergie interne : chaleur et compression', 'var(--s2)', 2], ['Énergie de gravitation', 'var(--s3)', 3], ['Total', 'var(--ink)', 4]];
  function graphe() {
    const el = $('grapheE'), W = el.clientWidth, H = el.clientHeight, P = LOIS.pts || (LOIS.pts = bilan()), fs = parseFloat(getComputedStyle(el).fontSize), g = { l: fs * 3, r: Math.min(W * .3, fs * 19), t: fs * .6, b: fs * 2 }, x0 = P[0][0], x1 = P[P.length - 1][0], ym = Math.ceil(Math.max(...P.flatMap(p => p.slice(1).map(Math.abs))) / 2) * 2;
    if (W < 640) g.r = fs * .5; const X = h => g.l + (h - x0) / (x1 - x0) * (W - g.l - g.r), Y = v => g.t + (ym - v) / (2 * ym) * (H - g.t - g.b), f = (v, d = 1) => (v > 0 ? '+' : v < 0 ? '−' : '') + nf(Math.abs(v), d);
    let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Variation des énergies cinétique, interne et gravitationnelle au cours du temps, total constant">`;
    for (let v = -ym; v <= ym; v += ym > 6 ? 4 : 2) s += `<path d="M${g.l} ${Y(v)}H${W - g.r}" stroke="rgba(238,242,243,${v ? .1 : .28})"/><text x="${g.l - fs * .5}" y="${Y(v) + fs * .3}" text-anchor="end">${f(v, 0)}</text>`;
    for (let h = Math.ceil(x0 / 3) * 3; h <= x1; h += 3) s += `<text x="${X(h)}" y="${H - fs * .3}" text-anchor="middle">${h === 0 ? 'Contact' : (h > 0 ? '+' : '−') + Math.abs(h) + ' h'}</text>`;
    s += `<path d="M${X(0)} ${g.t}V${H - g.b}" stroke="rgba(238,242,243,.28)"/>`;
    for (const [, c, k] of SER) s += `<path d="${P.map((p, i) => (i ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + Y(p[k]).toFixed(1)).join('')}" stroke="${c}" stroke-width="2" stroke-linejoin="round"${k === 4 ? ' stroke-dasharray="7 5"' : ''}/>`;
    if (W >= 640) { const L = SER.map(([n, c, k]) => ({ n, c, y: Y(P[P.length - 1][k]) })).sort((a, b) => a.y - b.y); for (let i = 1; i < L.length; i++) L[i].y = Math.max(L[i].y, L[i - 1].y + fs * 1.25); L.forEach(q => { const w = q.n.split(' : '); s += `<path d="M${W - g.r + fs * .5} ${q.y}h${fs * .8}" stroke="${q.c}" stroke-width="3"/><text class="nom" x="${W - g.r + fs * 1.6}" y="${q.y + fs * .3}">${w[0]}${w[1] ? ` <tspan fill="rgba(238,242,243,.6)">(${w[1]})</tspan>` : ''}</text>`; }); }
    s += `<path id="gNow" stroke="var(--acc)" stroke-width="1.5"/><path id="gX" stroke="rgba(238,242,243,.55)"/></svg><div class="info" hidden></div>`; el.innerHTML = s;
    const inf = el.querySelector('.info'), gx = el.querySelector('#gX'); LOIS.repere = () => { const h = TRV.etat.min / 60; el.querySelector('#gNow').setAttribute('d', h >= x0 && h <= x1 ? `M${X(h)} ${g.t}V${H - g.b}` : ''); }; LOIS.repere();
    el.onpointermove = ev => { const r = el.getBoundingClientRect(), px = ev.clientX - r.left, h = x0 + (px - g.l) / (W - g.l - g.r) * (x1 - x0); if (h < x0 || h > x1) return el.onpointerleave(); let p = P[0]; for (const q of P) if (Math.abs(q[0] - h) < Math.abs(p[0] - h)) p = q; const m = Math.round(Math.abs(p[0]) * 60); gx.setAttribute('d', `M${X(p[0])} ${g.t}V${H - g.b}`); inf.hidden = false;
      inf.innerHTML = `${p[0] < 0 ? '−' : '+'}${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}` + SER.map(([n, c, k]) => `<br><i style="background:${c}"></i>${n.split(' : ')[0]} : ${f(p[k], 2)}`).join(''); const w = inf.offsetWidth, lx = X(p[0]); inf.style.left = (lx + w + 14 > W ? lx - w - 10 : lx + 10) + 'px'; };
    el.onpointerleave = () => { inf.hidden = true; gx.setAttribute('d', ''); };
    const pas = [-4, -1, 0, .5, 1, 2, 4, 6, 8, 12, 15].filter(h => h <= x1 + .01); $('tabE').innerHTML = '<tr><th>Heure</th>' + SER.map(q => `<th>${q[0].split(' : ')[0]}</th>`).join('') + '</tr>' + pas.map(h => { let p = P[0]; for (const q of P) if (Math.abs(q[0] - h) < Math.abs(p[0] - h)) p = q; return `<tr><td>${h === 0 ? 'Contact' : (h > 0 ? '+' : '−') + nf(Math.abs(h), h % 1 ? 1 : 0) + ' h'}</td>${SER.map(q => `<td>${f(p[q[2]], 2)}</td>`).join('')}</tr>`; }).join('');
  }

  LOIS.ouvre = () => { graphe(); LOIS.gT = 0; LOIS.maj(); };
  LOIS.init = () => {
    const M = D.meta, c = M.calcul;
    $('docIntro').textContent = 'Valeurs calculées à l\'instant affiché du film. Les lois de la mécanique et des fluides pilotent la collision. L\'électromagnétisme, la lumière et la relativité sont évalués à partir du mouvement obtenu.';
    LOIS.el = []; const L = $('lois'); for (const [t, l] of GR) { const h = document.createElement('h3'); h.textContent = t; h.className = 'grp'; L.append(h); for (const q of l) { const d = document.createElement('div'); d.className = 'loi'; d.innerHTML = `<b>${q[0]}</b><i>${q[1]}</i><output></output><span>${typeof q[3] === 'string' ? q[3] : ''}</span>`; L.append(d); LOIS.el.push([q, d.children[2], d.children[3]]); } }
    $('figE').insertAdjacentHTML('beforeend', '<details><summary>Valeurs en tableau, en 10³² joules</summary><div class="scroll"><table id="tabE"></table></div></details>');
    const li = a => '<ul>' + a.map(([b, x]) => `<li><b>${b}.</b> ${x}</li>`).join('') + '</ul>';
    $('methode').innerHTML = li([
      ['Matière', `${nf(M.N)} particules, 34 000 par Terre, de 1,76 × 10²⁰ kg chacune. Finesse d'environ 360 km. Noyau de fer (32,5 % de la masse) et manteau de roche.`],
      ['Gravité', 'Somme directe de toutes les paires de particules, sans approximation à distance, toutes les 25 secondes simulées.'],
      ['Fluide', 'Hydrodynamique à particules lissées (SPH) : noyau de Wendland C2, viscosité de choc de Monaghan, limiteur de Balsara.'],
      ['Matériaux', 'Équation d\'état de Tillotson, quatre paramètres recalés sur le modèle sismologique PREM.'],
      ['Temps', `${nf(c.pasHydro)} pas hydrodynamiques et ${nf(c.pasGravite)} pas de gravité, sur le processeur graphique de cet ordinateur (WebGPU).`],
      ['Départ', 'Hypothèse de scénario : trois Terres à environ 385 000 km les unes des autres, 48 heures avant le contact, légère dissymétrie des distances et faible vitesse latérale. Chute intégrée comme un problème à trois corps, puis relais par le calcul fluide 64 minutes avant le contact.'],
      ['Image', 'Rendu WebGL2 en temps réel à partir des trajectoires calculées, 188 instants conservés et interpolés : croûte attachée aux particules, atmosphère de Rayleigh et de Mie, ombres portées entre planètes, magma coloré par le spectre de Planck.']])
      + `<h3>Contrôles</h3><div class="scroll"><table><tr><th>Grandeur</th><th>Calcul</th><th>Référence</th></tr>${[['Rayon de la Terre au repos', '6 366 km', '6 371 km'], ['Rayon du noyau', '3 564 km', '3 480 km'], ['Pesanteur au sol', '9,83 m/s²', '9,82 m/s²'], ['Pression à la base du manteau (profil initial)', '136 GPa', '136 GPa'], ['Pression au centre (profil initial)', '365 GPa', '364 GPa'], ['Dérive de l\'énergie totale sur toute la durée', nf(Math.max(...M.journal.E.map(e => Math.abs(e / M.journal.E[0] - 1))) * 100, 3) + ' %', '0'], ['Dérive du moment cinétique', sci(Math.max(...M.journal.Lz.map(e => Math.abs(e / M.journal.Lz[0] - 1))) * 100, 0) + ' %', '0']].map(r => `<tr>${r.map(v => `<td>${v}</td>`).join('')}</tr>`).join('')}</table></div>`;
    // etat final mesure par calcul/bilan_final.py sur la derniere image du calcul
    $('resultat').innerHTML = '<div class="scroll"><table>' + [['Planète finale', '2,64 masses terrestres'], ['Rayon', '11 300 km à l\'équateur, 5 800 km aux pôles'], ['Durée du jour', '2 h 50 environ'], ['Pesanteur ressentie', '4 m/s² à l\'équateur, 31 m/s² aux pôles'], ['Disque de débris en orbite', '0,32 masse terrestre, soit 26 masses lunaires, dont 4 % de fer'], ['Matière échappée', '0,03 masse terrestre, soit 2,5 masses lunaires'], ['Fer des trois noyaux dans la planète', '98,5 %']].map(q => `<tr><th>${q[0]}</th><td>${q[1]}</td></tr>`).join('') + '</table></div>';
    $('limites').innerHTML = li([
      ['Résistance des roches', 'Négligée. Hypothèse admise pour des corps de cette taille, moins juste pour les tout premiers éclats.'],
      ['Lune et Soleil', 'Attraction absente du calcul. Le Soleil sert uniquement d\'éclairage.'],
      ['Refroidissement', 'Rayonnement thermique absent de la dynamique : environ 3 000 ans seraient nécessaires pour évacuer la chaleur finale, à 2 300 K en surface.'],
      ['Températures', 'Déduites de l\'énergie interne avec une capacité thermique constante. Ordre de grandeur au-delà de 10 000 K.'],
      ['Pression au centre', 'Surestimée d\'environ 20 % sur les quelques particules centrales, effet de la résolution.'],
      ['Magnétisme', 'Un dipôle terrestre par noyau, figé dans le fer. Pas de dynamo recalculée après le choc.'],
      ['Océan et atmosphère', 'Effet visuel uniquement. Trop minces pour la finesse du calcul.'],
      ['Affichage', 'Luminosité du magma compressée pour l\'écran, relief terrestre exagéré 7 fois, nappe de gravité et lignes de champ ajoutées à l\'image.']]);
    $('sources').innerHTML = '<ul>' + ['Dziewonski et Anderson (1981), Preliminary reference Earth model, Physics of the Earth and Planetary Interiors 25.', 'Tillotson (1962), Metallic equations of state for hypervelocity impact, General Atomic GA-3216.', 'Benz et Asphaug (1999), Catastrophic disruptions revisited, Icarus 142.', 'Marinova, Aharonson et Asphaug (2011), Geophysical consequences of planetary-scale impacts into a Mars-like planet, Icarus 211.', 'Asphaug (2010), Similar-sized collisions and the diversity of planets, Chemie der Erde 70.', 'Monaghan (1992), Smoothed particle hydrodynamics, Annual Review of Astronomy and Astrophysics 30.', 'Balsara (1995), Von Neumann stability analysis of smoothed particle hydrodynamics, Journal of Computational Physics 121.', 'Dehnen et Aly (2012), Improving convergence in smoothed particle hydrodynamics simulations without pairing instability, MNRAS 425.', 'Zahnle et al. (2007), Emergence of a habitable planet, Space Science Reviews 129 : température de surface d\'une planète en fusion.', 'Alken et al. (2021), International Geomagnetic Reference Field, 13e génération, Earth, Planets and Space 73.', 'Wyman, Sloan et Shirley (2013), Simple analytic approximations to the CIE XYZ color matching functions, Journal of Computer Graphics Techniques 2.', '<b>Images.</b> Terre de jour : NASA Earth Observatory, Blue Marble Next Generation, juillet 2004. Terre de nuit : NASA Earth Observatory, Black Marble 2016. Nuages et relief : Solar System Scope, licence CC BY 4.0, assemblage du projet three.js, recadrés et recompressés.'].map(x => `<li>${x}</li>`).join('') + '</ul>';
    addEventListener('resize', () => { if (!$('doc').hidden) graphe(); });
  };
}
