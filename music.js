/* "For Warren" — an original, slow hymn in D major, synthesized live with the Web Audio API.
   Soft pads and bass, a plucked ukulele-like arpeggio (Warren loved his ukulele),
   and a simple bell melody on every other pass. No audio files, nothing licensed. */
(function () {
  'use strict';
  const AC = window.AudioContext || window.webkitAudioContext;
  const BEAT = 1.05;                 // seconds per beat (~57 bpm)
  const BAR = BEAT * 4;
  // [bass, pad tones...] as MIDI notes
  const CHORDS = [
    [50, 57, 62, 66], // D
    [47, 54, 59, 62], // Bm
    [43, 55, 59, 62], // G
    [45, 57, 61, 64], // A
    [42, 57, 62, 66], // D/F#
    [43, 55, 59, 62], // G
    [40, 55, 59, 64], // Em
    [45, 57, 62, 64]  // Asus4 (resolves on beat 3)
  ];
  const MELODY = [
    [69, null, 74, 73], [71, null, null, 66], [67, 71, 74, null], [73, null, 76, null],
    [74, null, 73, 71], [71, null, 67, null], [67, 71, 69, 67], [69, null, null, null]
  ];
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

  let ctx = null, master, wet, dry, playing = false, timer = null, nextBar = 0, barIdx = 0, pass = 0;
  const pluckCache = {};

  function setup() {
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 3;
    master.connect(comp); comp.connect(ctx.destination);
    // generated hall reverb
    const len = ctx.sampleRate * 3.6, ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
    const verb = ctx.createConvolver(); verb.buffer = ir;
    wet = ctx.createGain(); wet.gain.value = 0.55; dry = ctx.createGain(); dry.gain.value = 0.75;
    verb.connect(wet); wet.connect(master); dry.connect(master);
    dry.verb = verb;
  }
  function out(node) { node.connect(dry); node.connect(dry.verb); }

  function pad(notes, t, dur) {
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 850; lp.Q.value = 0.3;
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.05, t + 1.6); g.gain.setValueAtTime(0.05, t + dur - 0.4); g.gain.linearRampToValueAtTime(0, t + dur + 1.8);
    lp.connect(g); out(g);
    notes.forEach((m) => [-5, 5].forEach((cents) => {
      const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = hz(m); o.detune.value = cents;
      o.connect(lp); o.start(t); o.stop(t + dur + 2);
    }));
  }
  function bass(m, t, dur) {
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = hz(m - 12);
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.09, t + 0.8); g.gain.linearRampToValueAtTime(0, t + dur + 1);
    o.connect(g); out(g); o.start(t); o.stop(t + dur + 1.2);
  }
  // Karplus–Strong plucked string, cached per pitch
  function pluckBuffer(m) {
    if (pluckCache[m]) return pluckCache[m];
    const sr = ctx.sampleRate, n = Math.round(sr / hz(m)), total = Math.floor(sr * 2.6);
    const b = ctx.createBuffer(1, total, sr), d = b.getChannelData(0);
    let prev = 0;
    for (let i = 0; i < n; i++) { const r = Math.random() * 2 - 1; prev = prev * 0.55 + r * 0.45; d[i] = prev; } // soft, nylon-ish attack
    for (let i = n; i < total; i++) d[i] = 0.4975 * (d[i - n] + d[i - n - 1 < 0 ? 0 : i - n - 1]);
    return (pluckCache[m] = b);
  }
  function pluck(m, t, vel) {
    const s = ctx.createBufferSource(); s.buffer = pluckBuffer(m);
    const g = ctx.createGain(); g.gain.value = vel;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600;
    s.connect(lp); lp.connect(g); out(g); s.start(t);
  }
  function bell(m, t, vel, len) {
    [[1, 1], [2.0, 0.25], [3.01, 0.08]].forEach(([mult, amp]) => {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = hz(m) * mult;
      const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel * amp, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + (len || 2.8) / mult);
      o.connect(g); out(g); o.start(t); o.stop(t + (len || 2.8) + 0.1);
    });
  }

  function scheduleBar(i, t) {
    const ch = CHORDS[i];
    pad(ch.slice(1), t, BAR); bass(ch[0], t, BAR);
    const up = ch.slice(1).map((x) => x + 12);
    [0, 1, 2, 1].forEach((k, beat) => pluck(up[k], t + beat * BEAT + (beat ? 0.012 * Math.random() : 0), beat === 0 ? 0.22 : 0.15));
    if (i === 7) pluck(73, t + 2 * BEAT + 0.5, 0.12); // the sus4 resolves to C#
    if (pass % 2 === 1) MELODY[i].forEach((m, beat) => { if (m) bell(m, t + beat * BEAT, 0.05); });
  }
  function scheduler() {
    while (nextBar < ctx.currentTime + 1.5) {
      scheduleBar(barIdx, nextBar);
      nextBar += BAR; barIdx = (barIdx + 1) % CHORDS.length; if (barIdx === 0) pass++;
    }
  }

  function start() {
    if (!AC) return false;
    if (!ctx) setup();
    if (ctx.state === 'suspended') ctx.resume();
    if (playing) return true;
    playing = true;
    const t = ctx.currentTime;
    master.gain.cancelScheduledValues(t); master.gain.setValueAtTime(master.gain.value, t); master.gain.linearRampToValueAtTime(0.9, t + 4);
    if (!timer) { nextBar = t + 0.1; barIdx = 0; pass = 0; timer = setInterval(scheduler, 250); scheduler(); }
    emit(); return true;
  }
  function stop() {
    if (!ctx || !playing) return;
    playing = false;
    const t = ctx.currentTime;
    master.gain.cancelScheduledValues(t); master.gain.setValueAtTime(master.gain.value, t); master.gain.linearRampToValueAtTime(0, t + 1.5);
    setTimeout(() => { if (!playing) { clearInterval(timer); timer = null; ctx.suspend(); } }, 1700);
    emit();
  }
  function chime() { if (playing) { const t = ctx.currentTime + 0.05; bell(86, t, 0.07, 5); bell(81, t + 0.35, 0.05, 5); bell(78, t + 0.7, 0.05, 5); } }
  function emit() { window.dispatchEvent(new CustomEvent('memorial-music', { detail: { playing } })); }

  document.addEventListener('visibilitychange', () => { if (!ctx || !playing) return; document.hidden ? ctx.suspend() : ctx.resume(); });
  window.addEventListener('snowball-finish', chime);
  window.MemorialMusic = { start, stop, toggle: () => (playing ? stop() : start()), get playing() { return playing; }, supported: !!AC };
})();
