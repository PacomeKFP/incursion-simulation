// Sonification (l'espace est silencieux) : le grondement suit l'energie degagee, le ton suit la vitesse d'approche.
'use strict';
const SON = { actif: false };
{
  let c = null, g, bas, fil, osc = [], gT, contact = false, joue = false;
  const cree = () => {
    c = new (window.AudioContext || window.webkitAudioContext)(); g = c.createGain(); g.gain.value = 0; const cp = c.createDynamicsCompressor(); g.connect(cp); cp.connect(c.destination);
    const n = c.sampleRate * 4, b = c.createBuffer(2, n, c.sampleRate); for (let k = 0; k < 2; k++) { const d = b.getChannelData(k); let x = 0; for (let i = 0; i < n; i++) { x = (x + .02 * (Math.random() * 2 - 1)) / 1.02; d[i] = x * 3.2; } for (let i = 0; i < 4000; i++) { const w = i / 4000; d[i] = d[i] * w + d[n - 4000 + i] * (1 - w); } }
    const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.loopEnd = 4 - 4000 / c.sampleRate; fil = c.createBiquadFilter(); fil.type = 'lowpass'; fil.frequency.value = 90; bas = c.createGain(); bas.gain.value = .2; s.connect(fil); fil.connect(bas); bas.connect(g); s.start();
    gT = c.createGain(); gT.gain.value = .05; gT.connect(g); for (const f of [41.2, 41.5, 61.9]) { const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f; o.connect(gT); o.start(); osc.push([o, f]); }
  };
  SON.bascule = () => { try { if (!c) cree(); SON.actif = !SON.actif; c.resume(); g.gain.setTargetAtTime(SON.actif && joue ? .8 : 0, c.currentTime, .4); } catch (e) { SON.actif = false; } return SON.actif; };
  SON.joue = v => { joue = v; if (c) g.gain.setTargetAtTime(SON.actif && v ? .8 : 0, c.currentTime, .3); };
  SON.maj = (min, chaud, v) => { if (!c || !SON.actif) return; const t = c.currentTime, a = min < 0 ? .10 + .5 * Math.exp(min / 40) : .35 + .9 * Math.exp(-min / 55) + .25 * chaud; bas.gain.setTargetAtTime(a, t, .25); fil.frequency.setTargetAtTime(60 + 60 * Math.min(v, 14) * .5 + (min > 0 ? 420 * Math.exp(-min / 18) : 0), t, .2); gT.gain.setTargetAtTime(.05 + .05 * chaud, t, .5); osc.forEach(([o, f]) => o.frequency.setTargetAtTime(f * (1 + .02 * v), t, .5));
    if (min >= 0 && !contact) { contact = true; const o = c.createOscillator(), e = c.createGain(); o.frequency.setValueAtTime(62, t); o.frequency.exponentialRampToValueAtTime(19, t + 3.5); e.gain.setValueAtTime(.0001, t); e.gain.exponentialRampToValueAtTime(1.1, t + .03); e.gain.exponentialRampToValueAtTime(.0001, t + 5); o.connect(e); e.connect(g); o.start(t); o.stop(t + 5.2); } if (min < 0) contact = false; };
}
