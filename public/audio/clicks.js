/**
 * Tactile Mechanical Hardware Click Synthesizer (Zero Assets)
 * Generates crisp dome-switch and toggle-switch acoustic clicks via Web Audio API.
 */

const noiseCache = new WeakMap();

function getClickNoise(ctx) {
  if (noiseCache.has(ctx)) return noiseCache.get(ctx);
  const len = Math.floor(ctx.sampleRate * 0.03);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const ch = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    const env = Math.pow(1 - i / len, 3.2);
    ch[i] = (Math.random() * 2 - 1) * env;
  }
  noiseCache.set(ctx, buf);
  return buf;
}

export function playMechanicalClick(ctx, variant = 'press') {
  if (!ctx || ctx.state === 'closed') return;
  const now = ctx.currentTime;

  try {
    // 1. Crisp transient noise burst (dome switch snap)
    const src = ctx.createBufferSource();
    src.buffer = getClickNoise(ctx);

    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(
      variant === 'toggle' ? 2800 : variant === 'roll' ? 3400 : variant === 'soft' ? 1900 : 2400,
      now
    );
    hp.Q.setValueAtTime(1.8, now);

    const nGain = ctx.createGain();
    const peak = variant === 'soft' ? 0.09 : variant === 'toggle' ? 0.17 : 0.14;
    nGain.gain.setValueAtTime(peak, now);
    nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.022);

    src.connect(hp);
    hp.connect(nGain);
    nGain.connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.025);

    // 2. Subtle matte ABS housing thock
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    const baseFreq =
      variant === 'toggle' ? 420 : variant === 'roll' ? 520 : variant === 'soft' ? 260 : 320;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.018);

    const oGain = ctx.createGain();
    oGain.gain.setValueAtTime(variant === 'soft' ? 0.05 : 0.09, now);
    oGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.02);

    osc.connect(oGain);
    oGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.024);
  } catch {
    // Ignore audio context edge errors prior to user gesture
  }
}
