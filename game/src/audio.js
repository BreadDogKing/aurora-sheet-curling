// Synthesised rink audio: granite modal clack, rhythmic twin-brush swish, crowd applause & heartbeat.
let ctx = null, noiseBuf = null, rumbleGain = null, brushGain = null, brushFilt = null, muted = false;

export function ensureAudio() {
  if (ctx) { if (ctx.state === "suspended") ctx.resume().catch(() => {}); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * 0.5;
    const mk = (type, freq, q) => {
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = noiseBuf; s.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = 0;
      s.connect(f).connect(g).connect(ctx.destination); s.start(); return { f, g };
    };
    rumbleGain = mk("lowpass", 420, 0.6).g;
    const br = mk("bandpass", 2550, 0.9); brushFilt = br.f; brushGain = br.g;
  } catch { ctx = null; }
}

export function setRumble(level, sweeping, turbo = false, scrubbing = false) {
  if (!ctx || !rumbleGain || muted) return;
  const t = ctx.currentTime;
  rumbleGain.gain.setTargetAtTime(Math.min(0.16, level), t, 0.08);
  if (brushGain && brushFilt) {
    const pulse = Math.max(0, (turbo ? 0.075 : 0.052) + 0.042 * Math.sin(t * (turbo ? 34 : 23)));
    brushFilt.frequency.setTargetAtTime(scrubbing ? 3250 : turbo ? 2950 : 2550, t, 0.05);
    brushGain.gain.setTargetAtTime(sweeping ? pulse : 0, t, 0.04);
  }
}

export function clack(str = 1) {
  if (!ctx || muted) return;
  const t = ctx.currentTime, amp = Math.max(0.16, Math.min(1.1, str));
  [[1460, 620, 0.21, 0.12, "triangle"], [2410, 1180, 0.12, 0.085, "sine"], [3780, 1960, 0.065, 0.05, "sine"]].forEach(([f0, f1, a, dur, tp]) => tone(tp, t, f0 + amp * 340, f1, 0, a * amp, dur));
  if (noiseBuf) noiseBurst(t, 3100, 1.6, 0.14 * amp, 0.002, 0.034);
}

export function applause(intensity = 1) {
  if (!ctx || !noiseBuf || muted) return;
  const t = ctx.currentTime, pk = 0.085 * Math.min(1.3, Math.max(0.5, intensity));
  noiseBurst(t, 1150, 0.9, pk, 0.22, 1.35); noiseBurst(t, 2350, 1.3, pk * 0.7, 0.22, 1.35);
}

export function heartbeat(int = 1) {
  if (!ctx || muted) return;
  const k = Math.min(1.25, Math.max(0.5, int));
  for (const [dl, f0, f1, amp] of [[0, 66, 40, 0.2], [0.19, 74, 44, 0.14]]) tone("sine", ctx.currentTime + dl, f0, f1, 0.025, amp * k, 0.17, 140);
}

export function chime(good) {
  if (!ctx || muted) return;
  (good ? [523, 659, 784] : [392, 330, 262]).forEach((f, i) => tone("sine", ctx.currentTime + i * 0.13, f, 0, 0.03, 0.14, 0.5));
}

export function toggleMute() {
  muted = !muted;
  if (muted) { if (rumbleGain) rumbleGain.gain.value = 0; if (brushGain) brushGain.gain.value = 0; }
  return muted;
}
export const isMuted = () => muted;

function tone(tp, at, f0, f1, atk, pk, dur, lp = 0) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = tp; o.frequency.setValueAtTime(f0, at); if (f1) o.frequency.exponentialRampToValueAtTime(f1, at + dur * 0.75);
  if (atk) { g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(pk, at + atk); } else g.gain.setValueAtTime(pk, at);
  g.gain.exponentialRampToValueAtTime(0.0008, at + dur);
  if (lp) { const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = lp; o.connect(f).connect(g); } else o.connect(g);
  g.connect(ctx.destination); o.start(at); o.stop(at + dur + 0.02);
}

function noiseBurst(t, freq, q, pk, atk, dur) {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noiseBuf; s.loop = true; f.type = "bandpass"; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(0.0005, t); g.gain.linearRampToValueAtTime(pk, t + atk); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  s.connect(f).connect(g).connect(ctx.destination); s.start(t, Math.random()); s.stop(t + dur + 0.02);
}
