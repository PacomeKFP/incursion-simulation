// Solveur gravite + hydrodynamique compressible (SPH) sur carte graphique (WebGPU).
//
// Equations resolues pour chaque particule i :
//   gravitation (Newton)    g_i   = G somme_j m_j r_ij / (r_ij^2 + eps^2)^(3/2)       toutes les paires, sans approximation
//   continuite              drho/dt = rho_i somme_j m_j/rho_j v_ij . grad W
//   mouvement (Euler)       dv/dt = - somme_j m_j [ (P_i+P_j)/(rho_i rho_j) + Pi_ij ] grad W + g_i
//   premier principe        du/dt = somme_j m_j [ P_i/(rho_i rho_j) + Pi_ij/2 ] v_ij . grad W
//   equation d'etat         P(rho,u) de Tillotson, fer et manteau
//   chocs                   viscosite artificielle Pi_ij (Monaghan) avec limiteur de Balsara
// Integration : pas multiples symplectiques. Impulsions de gravite toutes les DT ; entre deux, n pas hydrodynamiques
// derive / impulsion / derive de duree dt = DT/n (condition CFL), dont les taux sont evalues au milieu du pas.

const WGSL = /* wgsl */`
struct Par { N:u32, M:u32, off:u32, cnt:u32,  dt:f32, DT:f32, eps2:f32, G:f32,  cell:f32, hmax:f32, eta:f32, al:f32,  be:f32, damp:f32, mp:f32, x:f32 };
struct Mat { r0:f32, A:f32, B:f32, E0:f32, Eiv:f32, Ecv:f32, a:f32, b:f32 };
@group(0) @binding(0) var<uniform> P: Par;
@group(0) @binding(1) var<uniform> MAT: array<Mat,2>;

fn eos(rho:f32, u0:f32, k:u32) -> vec2f {
  let m = MAT[k]; let u = max(u0, 0.0);
  let eta = rho/m.r0; let mu = eta-1.0; let w = 1.0+u/(m.E0*eta*eta);
  let pc = (m.a+m.b/w)*rho*u + m.A*mu + m.B*mu*mu;
  let cc = m.a*u + m.b*u*(3.0*w-2.0)/(w*w) + (m.A+2.0*m.B*mu)/m.r0 + pc/(rho*rho)*(m.a*rho+m.b*rho/(w*w));
  if (eta >= 1.0 || u <= m.Eiv) { return vec2f(max(pc,0.0), max(cc,0.1)); }
  let nu = 1.0/eta-1.0; let ge = exp(-min(5.0*nu*nu,60.0)); let la = exp(-min(5.0*nu,60.0)); let dn = m.r0/(rho*rho);
  let br = m.b*rho*u/w + m.A*mu*la;
  let pe = m.a*rho*u + br*ge;
  let ce = m.a*u + (m.b*u*(3.0*w-2.0)/(w*w) + m.A*la/m.r0 + 5.0*m.A*mu*la*dn)*ge + br*ge*10.0*nu*dn + pe/(rho*rho)*(m.a*rho+m.b*rho/(w*w)*ge);
  let x = clamp((u-m.Eiv)/(m.Ecv-m.Eiv), 0.0, 1.0);
  return vec2f(max(mix(pc,pe,x),0.0), max(mix(cc,ce,x),0.1));
}
fn cellule(x:vec3f) -> vec3i { return vec3i(floor(x/P.cell)); }
fn hache(c:vec3i) -> u32 { return ((u32(c.x)*73856093u) ^ (u32(c.y)*19349663u) ^ (u32(c.z)*83492791u)) & (P.M-1u); }
`;

const PASSES = {
  gravite: /* wgsl */`
@group(1) @binding(0) var<storage,read> pos: array<vec4f>;
@group(1) @binding(1) var<storage,read_write> grav: array<vec4f>;
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= P.cnt) { return; }
  let i = id.x+P.off; let x = pos[i].xyz; var g = vec4f(0.0);
  let n4 = P.N & ~3u;
  for (var j=0u; j<n4; j+=4u) {
    let a = pos[j]; let b = pos[j+1u]; let c = pos[j+2u]; let d = pos[j+3u];
    let da = a.xyz-x; let db = b.xyz-x; let dc = c.xyz-x; let dd = d.xyz-x;
    let q = inverseSqrt(vec4f(dot(da,da),dot(db,db),dot(dc,dc),dot(dd,dd))+P.eps2);
    let m = vec4f(a.w,b.w,c.w,d.w)*q; let f = m*q*q;
    g += vec4f(da*f.x+db*f.y+dc*f.z+dd*f.w, -(m.x+m.y+m.z+m.w));
  }
  for (var j=n4; j<P.N; j++) { let a = pos[j]; let d = a.xyz-x; let q = inverseSqrt(dot(d,d)+P.eps2); let m = a.w*q; g += vec4f(d*(m*q*q), -m); }
  g.w += pos[i].w/sqrt(P.eps2);
  grav[i] = g*P.G;
}`,
  coup: /* wgsl */`
@group(1) @binding(0) var<storage,read_write> vel: array<vec4f>;
@group(1) @binding(1) var<storage,read> grav: array<vec4f>;
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x; if (i >= P.N) { return; }
  vel[i] = vec4f((vel[i].xyz + grav[i].xyz*P.DT*0.5)*P.damp, vel[i].w);
}`,
  avance: /* wgsl */`
@group(1) @binding(0) var<storage,read_write> pos: array<vec4f>;
@group(1) @binding(1) var<storage,read> vel: array<vec4f>;
@group(1) @binding(2) var<storage,read> st: array<vec4f>;     // rho, h, mat, -
@group(1) @binding(3) var<storage,read> acc: array<vec4f>;    // a, du/dt
@group(1) @binding(4) var<storage,read> aux: array<vec4f>;    // dlnrho/dt, balsara, dt, -
@group(1) @binding(5) var<storage,read_write> pre: array<vec4f>;  // v predit, u predit
@group(1) @binding(6) var<storage,read_write> prs: array<vec4f>;  // rho, h, P, c
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x; if (i >= P.N) { return; }
  let a = acc[i]; let v = vel[i];
  pos[i] = vec4f(pos[i].xyz + v.xyz*P.dt*0.5, pos[i].w);
  let u = max(v.w + a.w*P.dt*0.5, 1e-6);
  let rho = clamp(st[i].x*exp(clamp(aux[i].x*P.dt*0.5,-0.5,0.5)), 1e-4, 60.0);
  pre[i] = vec4f(v.xyz + a.xyz*P.dt*0.5, u);
  let e = eos(rho, u, u32(st[i].z));
  prs[i] = vec4f(rho, min(P.eta*pow(P.mp/rho,1.0/3.0), P.hmax), e.x, sqrt(e.y));
}`,
  vide: /* wgsl */`
@group(1) @binding(0) var<storage,read_write> cnt: array<u32>;
@compute @workgroup_size(256) fn main(@builtin(global_invocation_id) id: vec3u) { if (id.x <= P.M) { cnt[id.x] = 0u; } }`,
  compte: /* wgsl */`
@group(1) @binding(0) var<storage,read> pos: array<vec4f>;
@group(1) @binding(1) var<storage,read_write> cnt: array<atomic<u32>>;
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x; if (i >= P.N) { return; } atomicAdd(&cnt[hache(cellule(pos[i].xyz))], 1u);
}`,
  somme1: /* wgsl */`
@group(1) @binding(0) var<storage,read> cnt: array<u32>;
@group(1) @binding(1) var<storage,read_write> blo: array<u32>;
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
  let b = id.x; if (b >= P.M/256u) { return; } var s = 0u;
  for (var k=0u; k<256u; k++) { s += cnt[b*256u+k]; } blo[b] = s;
}`,
  somme2: /* wgsl */`
@group(1) @binding(0) var<storage,read_write> blo: array<u32>;
@compute @workgroup_size(1) fn main() { var s = 0u; for (var b=0u; b<P.M/256u; b++) { let t = blo[b]; blo[b] = s; s += t; } }`,
  somme3: /* wgsl */`
@group(1) @binding(0) var<storage,read> cnt: array<u32>;
@group(1) @binding(1) var<storage,read> blo: array<u32>;
@group(1) @binding(2) var<storage,read_write> deb: array<u32>;
@group(1) @binding(3) var<storage,read_write> cur: array<u32>;
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
  let b = id.x; if (b >= P.M/256u) { return; } var s = blo[b];
  for (var k=0u; k<256u; k++) { let c = b*256u+k; deb[c] = s; cur[c] = s; s += cnt[c]; }
  if (b == P.M/256u-1u) { deb[P.M] = s; }
}`,
  range: /* wgsl */`
@group(1) @binding(0) var<storage,read> pos: array<vec4f>;
@group(1) @binding(1) var<storage,read> pre: array<vec4f>;
@group(1) @binding(2) var<storage,read> prs: array<vec4f>;
@group(1) @binding(3) var<storage,read> aux: array<vec4f>;
@group(1) @binding(4) var<storage,read_write> cur: array<atomic<u32>>;
@group(1) @binding(5) var<storage,read_write> sPos: array<vec4f>;
@group(1) @binding(6) var<storage,read_write> sVel: array<vec4f>;
@group(1) @binding(7) var<storage,read_write> sSt: array<vec4f>;
@group(1) @binding(8) var<storage,read_write> sId: array<vec2f>;   // indice d'origine, balsara
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x; if (i >= P.N) { return; }
  let s = atomicAdd(&cur[hache(cellule(pos[i].xyz))], 1u);
  sPos[s] = pos[i]; sVel[s] = pre[i]; sSt[s] = prs[i]; sId[s] = vec2f(bitcast<f32>(i), aux[i].y);
}`,
  forces: /* wgsl */`
@group(1) @binding(0) var<storage,read> sPos: array<vec4f>;
@group(1) @binding(1) var<storage,read> sVel: array<vec4f>;
@group(1) @binding(2) var<storage,read> sSt: array<vec4f>;
@group(1) @binding(3) var<storage,read> sId: array<vec2f>;
@group(1) @binding(4) var<storage,read> deb: array<u32>;
@group(1) @binding(5) var<storage,read_write> acc2: array<vec4f>;
@group(1) @binding(6) var<storage,read_write> aux2: array<vec4f>;
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
  let a = id.x+P.off; if (id.x >= P.cnt || a >= P.N) { return; }
  let xi = sPos[a].xyz; let vi = sVel[a].xyz; let si = sSt[a]; let fi = sId[a].y;
  let c0 = cellule(xi); let rmax = si.y+P.hmax; let rm2 = rmax*rmax;
  var f = vec3f(0.0); var du = 0.0; var dv = 0.0; var cu = vec3f(0.0); var mm = 0.0; var nn = 0.0;
  for (var z=-1; z<=1; z++) { for (var y=-1; y<=1; y++) { for (var x=-1; x<=1; x++) {
    let c = c0+vec3i(x,y,z); let lo = vec3f(c)*P.cell;
    let e = xi-clamp(xi, lo, lo+P.cell); if (dot(e,e) > rm2) { continue; }
    let k = hache(c); let fin = deb[k+1u];
    for (var b=deb[k]; b<fin; b++) {
      let pj = sPos[b]; let d = xi-pj.xyz; let r2 = dot(d,d);
      if (r2 >= rm2 || r2 < 1e-12) { continue; }
      let sj = sSt[b]; let hs = si.y+sj.y;
      if (r2 >= hs*hs) { continue; }
      if (any(cellule(pj.xyz) != c)) { continue; }
      let h = 0.5*hs; let r = sqrt(r2); let q = r/h; let t = 1.0-0.5*q; let h2 = h*h;
      let F = -(105.0/(16.0*3.14159265))*t*t*t/(h2*h2*h);      // grad W = F d   (Wendland C2)
      let v = vi-sVel[b].xyz; let vd = dot(v,d); let vf = vd*F;
      var pij = 0.0;
      if (vd < 0.0) {
        let mu = h*vd/(r2+0.01*h2); mm = max(mm, -mu);
        pij = 0.5*(fi+sId[b].y)*(-P.al*0.5*(si.w+sj.w)*mu+P.be*mu*mu)/(0.5*(si.x+sj.x));
      }
      let ir = 1.0/(si.x*sj.x);
      f -= pj.w*((si.z+sj.z)*ir+pij)*F*d;
      du += pj.w*(si.z*ir+0.5*pij)*vf;
      let vol = pj.w/sj.x; dv += vol*vf; cu += vol*F*cross(v,d); nn += 1.0;
    }
  }}}
  let i = bitcast<u32>(sId[a].x); let ad = abs(dv);
  acc2[i] = vec4f(f, du);
  aux2[i] = vec4f(dv, ad/(ad+length(cu)+1e-3*si.w/si.y+1e-9), 0.3*si.y/(si.w+0.6*(P.al*si.w+P.be*mm)), nn);
}`,
  corrige: /* wgsl */`
@group(1) @binding(0) var<storage,read_write> vel: array<vec4f>;
@group(1) @binding(1) var<storage,read_write> st: array<vec4f>;
@group(1) @binding(2) var<storage,read_write> acc: array<vec4f>;
@group(1) @binding(3) var<storage,read_write> aux: array<vec4f>;
@group(1) @binding(4) var<storage,read> acc2: array<vec4f>;
@group(1) @binding(5) var<storage,read> aux2: array<vec4f>;
@group(1) @binding(6) var<storage,read_write> dtm: atomic<u32>;
@group(1) @binding(7) var<storage,read_write> pos: array<vec4f>;
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x; if (i >= P.N) { return; }
  let a = acc2[i]; let v = vel[i]; let vn = v.xyz+a.xyz*P.dt;
  vel[i] = vec4f(vn, max(v.w+a.w*P.dt, 1e-6));
  pos[i] = vec4f(pos[i].xyz+vn*P.dt*0.5, pos[i].w);
  st[i].x = clamp(st[i].x*exp(clamp(aux2[i].x*P.dt,-0.5,0.5)), 1e-4, 60.0);
  acc[i] = a; aux[i] = aux2[i];
  atomicMin(&dtm, bitcast<u32>(aux2[i].z));
}`
};

const LIENS = {
  gravite: ['pos', 'grav'], coup: ['vel', 'grav'], avance: ['pos', 'vel', 'st', 'acc', 'aux', 'pre', 'prs'], vide: ['cnt'],
  compte: ['pos', 'cnt'], somme1: ['cnt', 'blo'], somme2: ['blo'], somme3: ['cnt', 'blo', 'deb', 'cur'],
  range: ['pos', 'pre', 'prs', 'aux', 'cur', 'sPos', 'sVel', 'sSt', 'sId'], forces: ['sPos', 'sVel', 'sSt', 'sId', 'deb', 'acc2', 'aux2'],
  corrige: ['vel', 'st', 'acc', 'aux', 'acc2', 'aux2', 'dtm', 'pos']
};

async function solveur(nom, dire) {
  const conf = await (await fetch(`/sortie/${nom}/conf.json`)).json();
  const brut = new Float32Array(await (await fetch(`/sortie/${nom}/init.bin`)).arrayBuffer());
  const N = conf.N, M = 65536;
  const ad = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
  const dev = await ad.requestDevice({ requiredLimits: { maxStorageBuffersPerShaderStage: 12 } });
  let perdu = null; dev.lost.then(i => { perdu = i.message || 'carte graphique perdue'; });
  const S = GPUBufferUsage;
  const B = {}; const cree = (n, t, u = 0) => B[n] = dev.createBuffer({ size: t, usage: S.STORAGE | S.COPY_DST | S.COPY_SRC | u });
  for (const n of ['pos', 'vel', 'st', 'acc', 'aux', 'pre', 'prs', 'grav', 'sPos', 'sVel', 'sSt', 'acc2', 'aux2']) cree(n, 16 * N);
  cree('sId', 8 * N); cree('cnt', 4 * (M + 1)); cree('deb', 4 * (M + 1)); cree('cur', 4 * (M + 1)); cree('blo', 4 * M / 256); cree('dtm', 16);

  const p = new Float32Array(4 * N), v = new Float32Array(4 * N), s = new Float32Array(4 * N), ax = new Float32Array(4 * N);
  for (let i = 0; i < N; i++) {
    const o = 9 * i, q = 4 * i;
    p[q] = brut[o]; p[q + 1] = brut[o + 1]; p[q + 2] = brut[o + 2]; p[q + 3] = conf.mp;
    v[q] = brut[o + 3]; v[q + 1] = brut[o + 4]; v[q + 2] = brut[o + 5]; v[q + 3] = brut[o + 7];
    s[q] = brut[o + 6]; s[q + 2] = brut[o + 8]; ax[q + 1] = 1;
  }
  dev.queue.writeBuffer(B.pos, 0, p); dev.queue.writeBuffer(B.vel, 0, v); dev.queue.writeBuffer(B.st, 0, s); dev.queue.writeBuffer(B.aux, 0, ax);

  // uniformes : une tranche de 256 octets par variante (decalages dynamiques)
  const TR = 256, NBT = 512, uPar = dev.createBuffer({ size: TR * NBT, usage: S.UNIFORM | S.COPY_DST });
  const uMat = dev.createBuffer({ size: 64, usage: S.UNIFORM | S.COPY_DST });
  const mt = ['noyau', 'manteau'].flatMap(n => { const e = conf.eos[n]; return [e.r0, e.A, e.B, e.E0, e.Eiv, e.Ecv, e.a, e.b]; });
  dev.queue.writeBuffer(uMat, 0, new Float32Array(mt));
  const parBuf = new ArrayBuffer(TR * NBT), pU = new Uint32Array(parBuf), pF = new Float32Array(parBuf);
  const tranche = (k, o) => { const b = k * TR / 4; pU[b] = N; pU[b + 1] = M; pU[b + 2] = o.off || 0; pU[b + 3] = o.cnt || N;
    pF[b + 4] = o.dt || 0; pF[b + 5] = conf.DT; pF[b + 6] = conf.eps * conf.eps; pF[b + 7] = conf.G; pF[b + 8] = 2 * conf.hmax; pF[b + 9] = conf.hmax;
    pF[b + 10] = conf.eta; pF[b + 11] = conf.alpha; pF[b + 12] = conf.beta; pF[b + 13] = o.damp ?? 1; pF[b + 14] = conf.mp; };

  const g0 = dev.createBindGroupLayout({ entries: [{ binding: 0, visibility: 4, buffer: { type: 'uniform', hasDynamicOffset: true, minBindingSize: 64 } }, { binding: 1, visibility: 4, buffer: { type: 'uniform' } }] });
  const bg0 = dev.createBindGroup({ layout: g0, entries: [{ binding: 0, resource: { buffer: uPar, size: 64 } }, { binding: 1, resource: { buffer: uMat } }] });
  const pipe = {}, bg = {};
  for (const n in PASSES) {
    const lec = [...PASSES[n].matchAll(/var<storage,(read_write|read)>/g)].map(m => m[1] === 'read' ? 'read-only-storage' : 'storage');
    const g1 = dev.createBindGroupLayout({ entries: lec.map((t, i) => ({ binding: i, visibility: 4, buffer: { type: t } })) });
    const mod = dev.createShaderModule({ code: WGSL + PASSES[n] });
    const inf = await mod.getCompilationInfo(); for (const m of inf.messages) if (m.type === 'error') throw new Error(`${n} l.${m.lineNum} ${m.message}`);
    pipe[n] = await dev.createComputePipelineAsync({ layout: dev.createPipelineLayout({ bindGroupLayouts: [g0, g1] }), compute: { module: mod, entryPoint: 'main' } });
    bg[n] = dev.createBindGroup({ layout: g1, entries: LIENS[n].map((b, i) => ({ binding: i, resource: { buffer: B[b] } })) });
  }
  const g64 = Math.ceil(N / 64), nb = M / 256;
  const go = (e, n, k, w) => { e.setPipeline(pipe[n]); e.setBindGroup(0, bg0, [k * TR]); e.setBindGroup(1, bg[n]); e.dispatchWorkgroups(w); };

  // decoupage : aucune soumission ne depasse quelques dizaines de ms, pour laisser l'ecran fluide
  const LOTG = Math.max(4096, Math.min(N, Math.floor(1.1e9 / N / 64) * 64)), nG = Math.ceil(N / LOTG);
  const K0 = 4;                                  // tranches 0..3 generales, puis gravite
  const majPar = (dt, damp) => {
    tranche(0, { dt }); tranche(1, { dt: 0 }); tranche(2, { damp });
    for (let k = 0; k < nG; k++) tranche(K0 + k, { off: k * LOTG, cnt: Math.min(LOTG, N - k * LOTG) });
    dev.queue.writeBuffer(uPar, 0, parBuf, 0, TR * (K0 + nG));
  };
  const hydro = (e, k) => { go(e, 'avance', k, g64); go(e, 'vide', 0, Math.ceil((M + 1) / 256)); go(e, 'compte', 0, g64); go(e, 'somme1', 0, Math.ceil(nb / 64));
    go(e, 'somme2', 0, 1); go(e, 'somme3', 0, Math.ceil(nb / 64)); go(e, 'range', 0, g64); go(e, 'forces', 0, g64); go(e, 'corrige', k, g64); };
  const soumet = f => { const c = dev.createCommandEncoder(), e = c.beginComputePass(); f(e); e.end(); dev.queue.submit([c.finish()]); };
  const gravite = async () => { for (let k = 0; k < nG; k++) { soumet(e => go(e, 'gravite', K0 + k, Math.ceil(LOTG / 64))); if (k % 4 === 3) await dev.queue.onSubmittedWorkDone(); } };

  const LIRE = ['pos', 'vel', 'st', 'grav'], tamp = dev.createBuffer({ size: 64 * N + 16, usage: S.MAP_READ | S.COPY_DST });
  const pt = dev.createBuffer({ size: 16, usage: S.MAP_READ | S.COPY_DST });
  const lireDt = async () => { const c = dev.createCommandEncoder(); c.copyBufferToBuffer(B.dtm, 0, pt, 0, 16); dev.queue.submit([c.finish()]);
    await pt.mapAsync(1); const r = new Float32Array(pt.getMappedRange().slice(0))[0]; pt.unmap(); dev.queue.writeBuffer(B.dtm, 0, new Uint32Array([0x7f000000, 0, 0, 0])); return r; };
  const lireTout = async () => { const c = dev.createCommandEncoder(); LIRE.forEach((n, i) => c.copyBufferToBuffer(B[n], 0, tamp, 16 * N * i, 16 * N)); dev.queue.submit([c.finish()]);
    await tamp.mapAsync(1); const r = new Float32Array(tamp.getMappedRange().slice(0)); tamp.unmap(); return LIRE.map((_, i) => r.subarray(4 * N * i, 4 * N * (i + 1))); };

  const bilan = ([x, w, st, g], t) => {
    let K = 0, U = 0, W = 0, px = 0, py = 0, pz = 0, lx = 0, ly = 0, lz = 0, umax = 0, rmax = 0, vmax = 0;
    for (let i = 0; i < N; i++) { const q = 4 * i, a = w[q], b = w[q + 1], c = w[q + 2], X = x[q], Y = x[q + 1], Z = x[q + 2], v2 = a * a + b * b + c * c;
      K += v2; U += w[q + 3]; W += g[q + 3]; px += a; py += b; pz += c; lx += Y * c - Z * b; ly += Z * a - X * c; lz += X * b - Y * a;
      if (w[q + 3] > umax) umax = w[q + 3]; if (st[q] > rmax) rmax = st[q]; if (v2 > vmax) vmax = v2; }
    const m = conf.mp; K *= .5 * m; U *= m; W *= .5 * m;          // unite : 1e27 J
    return { t, K, U, W, E: K + U + W, P: [px * m, py * m, pz * m], L: [lx * m, ly * m, lz * m], umax, rmax, vmax: Math.sqrt(vmax) };
  };
  const envoie = (f, d) => fetch(`/sauve/${nom}/${f}`, { method: 'POST', body: d });

  // amorcage : grille + forces a dt = 0
  dev.queue.writeBuffer(B.dtm, 0, new Uint32Array([0x7f000000, 0, 0, 0]));
  majPar(0, 1); soumet(e => hydro(e, 1)); await gravite(); let dtc = await lireDt();
  let t = conf.t0 || 0, pas = 0, sous = 0, img = 0; const debut = performance.now(), jour = [];
  const cad = tt => { for (const [a, b, d] of conf.images) if (tt >= a - 1e-9 && tt < b) return d; return conf.images.at(-1)[2]; };
  let proch = t; const T0 = t;
  while (true) {
    if (t >= proch - 1e-6) {
      const L = await lireTout(), b = bilan(L, t); b.pas = pas; b.sous = sous; b.mur = (performance.now() - debut) / 1000;
      const o = new Float32Array(8 * N); for (let i = 0; i < N; i++) { const q = 4 * i, r = 8 * i; o[r] = L[0][q]; o[r + 1] = L[0][q + 1]; o[r + 2] = L[0][q + 2]; o[r + 3] = L[1][q]; o[r + 4] = L[1][q + 1]; o[r + 5] = L[1][q + 2]; o[r + 6] = L[2][q]; o[r + 7] = L[1][q + 3]; }
      await envoie(`f${String(img).padStart(4, '0')}.bin`, o); jour.push(b);
      await envoie('journal.json', JSON.stringify(jour));
      const l = `t ${(t * 1000 / 60).toFixed(1)} min | image ${img} | pas ${pas}/${sous} | E ${b.E.toFixed(2)} dE/E ${((b.E / jour[0].E - 1) * 100).toFixed(3)}% | K ${b.K.toFixed(1)} | vmax ${b.vmax.toFixed(2)} km/s | rhomax ${b.rmax.toFixed(2)} | dt ${(dtc * 1000).toFixed(2)} s | ${b.mur.toFixed(0)} s`;
      dire(l); await envoie('suivi.log', l + '\n'); img++; proch += cad(t);
    }
    if (t >= conf.fin - 1e-6 || perdu) break;
    const n = Math.max(1, Math.ceil(conf.DT / Math.min(dtc, 0.2))), dt = conf.DT / n;
    let damp = 1; for (const [a, b, tau] of conf.amorti || []) if (t >= a && t < b) damp = Math.exp(-conf.DT / tau);
    majPar(dt, damp); soumet(e => go(e, 'coup', 0, g64));
    for (let k = 0; k < n; k++) { soumet(e => hydro(e, 0)); if (k % 6 === 5) await dev.queue.onSubmittedWorkDone(); }
    await gravite(); soumet(e => go(e, 'coup', 2, g64)); dtc = await lireDt();
    t += conf.DT; pas++; sous += n;
    if (!(dtc > 0) || !isFinite(dtc)) { dire('dt invalide : ' + dtc); await envoie('suivi.log', 'ERREUR dt invalide\n'); break; }
  }
  const fin = perdu ? 'ERREUR ' + perdu : `TERMINE ${img} images, ${pas} pas de gravite, ${sous} pas hydro, ${((performance.now() - debut) / 1000).toFixed(0)} s`;
  dire(fin); await envoie('suivi.log', fin + '\n'); dev.destroy();
}
