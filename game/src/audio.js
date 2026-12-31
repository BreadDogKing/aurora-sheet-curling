// Synthesised rink audio: granite rumble, brush swish, collision clack, chime & clutch heartbeat.
let ctx = null, rumbleGain = null, brushGain = null, muted = false;

export function toggleMute() {
  muted = !muted;
  if (muted) {
    if (rumbleGain) rumbleGain.gain.value = 0;
    if (brushGain) brushGain.gain.value = 0;
  }
  return muted;
}
export const isMuted = () => muted;

export function ensureAudio() {
  if (ctx) { if (ctx.state === "suspended") ctx.resume().catch(() => {}); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * 0.5;
    const makeLoop = (type, freq, q) => {
      const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
      source.buffer = buffer; source.loop = true;
      filter.type = type; filter.frequency.value = freq; filter.Q.value = q; gain.gain.value = 0;
      source.connect(filter).connect(gain).connect(ctx.destination); source.start();
      return gain;
    };
    rumbleGain = makeLoop("lowpass", 420, 0.6);
    brushGain = makeLoop("bandpass", 2600, 0.8);
  } catch { ctx = null; }
}

export function setRumble(level, sweeping) {
  if (!ctx || !rumbleGain || muted) return;
  rumbleGain.gain.setTargetAtTime(Math.min(0.16, level), ctx.currentTime, 0.08);
  if (brushGain) {
    const swish = sweeping ? 0.05 + 0.035 * Math.sin(ctx.currentTime * 22) : 0;
    brushGain.gain.setTargetAtTime(Math.max(0, swish), ctx.currentTime, 0.05);
  }
}

export function clack(strength = 1) {
  if (!ctx || muted) return;
  const osc = ctx.createOscillator(), gain = ctx.createGain();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(1500 + strength * 700, ctx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(640, ctx.currentTime + 0.07);
  gain.gain.setValueAtTime(0.24 * Math.max(0.15, strength), ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.11);
  osc.connect(gain).connect(ctx.destination); osc.start(); osc.stop(ctx.currentTime + 0.12);
}

export function heartbeat(intensity = 1) {
  if (!ctx || muted) return;
  for (const [delay, f0, f1, amp] of [[0, 66, 40, 0.20], [0.19, 74, 44, 0.14]]) {
    const at = ctx.currentTime + delay, osc = ctx.createOscillator(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
    osc.type = "sine"; osc.frequency.setValueAtTime(f0, at); osc.frequency.exponentialRampToValueAtTime(f1, at + 0.14);
    filter.type = "lowpass"; filter.frequency.value = 140;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(amp * Math.min(1.25, Math.max(0.5, intensity)), at + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0008, at + 0.17);
    osc.connect(filter).connect(gain).connect(ctx.destination); osc.start(at); osc.stop(at + 0.19);
  }
}

export function chime(good) {
  if (!ctx || muted) return;
  (good ? [523, 659, 784] : [392, 330, 262]).forEach((freq, i) => {
    const osc = ctx.createOscillator(), gain = ctx.createGain(), at = ctx.currentTime + i * 0.13;
    osc.type = "sine"; osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, at); gain.gain.exponentialRampToValueAtTime(0.14, at + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, at + 0.5);
    osc.connect(gain).connect(ctx.destination); osc.start(at); osc.stop(at + 0.55);
  });
}
