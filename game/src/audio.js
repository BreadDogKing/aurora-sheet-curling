// Synthesised rink sounds: stone rumble, brush swish and the clack of granite.
let ctx = null;
let rumbleGain = null;
let muted = false;
export function toggleMute() { muted = !muted; if (muted && rumbleGain) rumbleGain.gain.value = 0; return muted; }
export function isMuted() { return muted; }

export function ensureAudio() {
  if (ctx) return;
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * 0.5;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 420;
    rumbleGain = ctx.createGain();
    rumbleGain.gain.value = 0;
    source.connect(filter).connect(rumbleGain).connect(ctx.destination);
    source.start();
  } catch {
    ctx = null;
  }
}

export function setRumble(level, sweeping) {
  if (!ctx || !rumbleGain || muted) return;
  const target = Math.min(0.16, level * (sweeping ? 1.7 : 1));
  rumbleGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
}

export function clack(strength = 1) {
  if (!ctx || muted) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(1900, ctx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(640, ctx.currentTime + 0.07);
  gain.gain.setValueAtTime(0.22 * strength, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.11);
  osc.connect(gain).connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + 0.12);
}

export function chime(good) {
  if (!ctx || muted) return;
  const notes = good ? [523, 659, 784] : [392, 330, 262];
  notes.forEach((freq, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const at = ctx.currentTime + i * 0.13;
    osc.type = "sine";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.14, at + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, at + 0.5);
    osc.connect(gain).connect(ctx.destination);
    osc.start(at);
    osc.stop(at + 0.55);
  });
}
