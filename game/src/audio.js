// Synthesised rink audio: granite rumble, brush swish, collision clack, chime & clutch heartbeat.
let ctx = null, rumbleGain = null, brushGain = null, muted = false;

export function toggleMute() {
  muted = !muted;
  if (muted) { if (rumbleGain) rumbleGain.gain.value = 0; if (brushGain) brushGain.gain.value = 0; }
  return muted;
}
export const isMuted = () => muted;

export function ensureAudio() {
  if (ctx) { if (ctx.state === "suspended") ctx.resume().catch(() => {}); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * 0.5;
    const mk = (type, freq, q) => {
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = buf; s.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = 0;
      s.connect(f).connect(g).connect(ctx.destination); s.start(); return g;
    };
    rumbleGain = mk("lowpass", 420, 0.6); brushGain = mk("bandpass", 2600, 0.8);
  } catch { ctx = null; }
}

export function setRumble(level, sweeping) {
  if (!ctx || !rumbleGain || muted) return;
  rumbleGain.gain.setTargetAtTime(Math.min(0.16, level), ctx.currentTime, 0.08);
  if (brushGain) brushGain.gain.setTargetAtTime(sweeping ? Math.max(0, 0.05 + 0.035 * Math.sin(ctx.currentTime * 22)) : 0, ctx.currentTime, 0.05);
}

export function clack(str = 1) {
  if (!ctx || muted) return;
  const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
  o.type = "triangle"; o.frequency.setValueAtTime(1500 + str * 700, t); o.frequency.exponentialRampToValueAtTime(640, t + 0.07);
  g.gain.setValueAtTime(0.24 * Math.max(0.15, str), t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
  o.connect(g).connect(ctx.destination); o.start(); o.stop(t + 0.12);
}

export function heartbeat(int = 1) {
  if (!ctx || muted) return;
  for (const [dl, f0, f1, amp] of [[0, 66, 40, 0.2], [0.19, 74, 44, 0.14]]) {
    const at = ctx.currentTime + dl, o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = "sine"; o.frequency.setValueAtTime(f0, at); o.frequency.exponentialRampToValueAtTime(f1, at + 0.14);
    f.type = "lowpass"; f.frequency.value = 140;
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(amp * Math.min(1.25, Math.max(0.5, int)), at + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0008, at + 0.17);
    o.connect(f).connect(g).connect(ctx.destination); o.start(at); o.stop(at + 0.19);
  }
}

export function chime(good) {
  if (!ctx || muted) return;
  (good ? [523, 659, 784] : [392, 330, 262]).forEach((freq, i) => {
    const o = ctx.createOscillator(), g = ctx.createGain(), at = ctx.currentTime + i * 0.13;
    o.type = "sine"; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.14, at + 0.03); g.gain.exponentialRampToValueAtTime(0.001, at + 0.5);
    o.connect(g).connect(ctx.destination); o.start(at); o.stop(at + 0.55);
  });
}
