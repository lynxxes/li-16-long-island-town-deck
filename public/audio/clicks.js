/**
 * Tactile Mechanical Micro-Switch & 16-Bit GBA LCD OS Blip Synthesizer (Zero Assets)
 *
 * Every physical button press triggers:
 *   1. Crisp Web Audio mechanical dome-switch click
 *   2. Subtle 16-bit GBA JRPG UI cursor blip ('move', 'confirm', 'back', 'toggle', 'roll', 'menu')
 */

const noiseCache = new WeakMap();

function getClickNoise(ctx) {
  if (noiseCache.has(ctx)) return noiseCache.get(ctx);
  const len = Math.floor(ctx.sampleRate * 0.028);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const ch = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    const env = Math.pow(1 - i / len, 3.4);
    ch[i] = (Math.random() * 2 - 1) * env;
  }
  noiseCache.set(ctx, buf);
  return buf;
}

export function playMechanicalClick(ctx, variant = 'press') {
  if (!ctx || ctx.state === 'closed') return;
  const now = ctx.currentTime;

  try {
    // 1. Crisp dome micro-switch snap transient
    const src = ctx.createBufferSource();
    src.buffer = getClickNoise(ctx);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(
      variant === 'dpad'
        ? 2600
        : variant === 'a'
        ? 3100
        : variant === 'b'
        ? 2100
        : variant === 'menu'
        ? 2900
        : variant === 'roll'
        ? 3500
        : 2450,
      now
    );
    bp.Q.setValueAtTime(2.0, now);

    const nGain = ctx.createGain();
    const peak = variant === 'dpad' ? 0.12 : variant === 'soft' ? 0.08 : 0.16;
    nGain.gain.setValueAtTime(peak, now);
    nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.02);

    src.connect(bp);
    bp.connect(nGain);
    nGain.connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.024);

    // 2. Subtle matte ABS housing thock
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    const baseFreq = variant === 'dpad' ? 290 : variant === 'a' ? 370 : variant === 'b' ? 250 : 320;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(88, now + 0.017);

    const oGain = ctx.createGain();
    oGain.gain.setValueAtTime(variant === 'dpad' ? 0.07 : 0.09, now);
    oGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.019);

    osc.connect(oGain);
    oGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.022);
  } catch {
    // Ignore prior to gesture
  }
}

/**
 * Classic warm 16-bit GBA JRPG menu cursor blips (Golden Sun / FFTA vibe)
 * @param {AudioContext} ctx
 * @param {'move'|'confirm'|'back'|'menu'|'toggle'|'roll'} kind
 */
export function playUiBlip(ctx, kind = 'move') {
  if (!ctx || ctx.state === 'closed') return;
  const now = ctx.currentTime;

  try {
    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.setValueAtTime(4200, now);
    lpf.connect(ctx.destination);

    const tone = (freq, startOffset, dur, gainVal, type = 'triangle') => {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + startOffset);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now + startOffset);
      g.gain.linearRampToValueAtTime(gainVal, now + startOffset + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + dur);
      osc.connect(g);
      g.connect(lpf);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + dur + 0.01);
    };

    if (kind === 'move') {
      // Soft crisp GBA cursor tick
      tone(880, 0, 0.036, 0.065, 'triangle');
    } else if (kind === 'confirm') {
      // Warm rising 2-note JRPG confirm chime (G5 -> C6)
      tone(784, 0, 0.05, 0.075, 'triangle');
      tone(1046.5, 0.042, 0.085, 0.08, 'triangle');
    } else if (kind === 'back') {
      // Soft descending cancel blip (E5 -> B4)
      tone(659.25, 0, 0.045, 0.07, 'triangle');
      tone(493.88, 0.038, 0.07, 0.065, 'triangle');
    } else if (kind === 'menu') {
      // Crisp 2-note menu open chime (C5 -> G5)
      tone(523.25, 0, 0.045, 0.07, 'triangle');
      tone(784, 0.038, 0.075, 0.075, 'triangle');
    } else if (kind === 'toggle') {
      // Snappy harmonic pip
      tone(987.77, 0, 0.055, 0.07, 'sine');
    } else if (kind === 'roll') {
      // Quick 3-note dice arpeggio (C5 -> E5 -> G5)
      tone(523.25, 0, 0.032, 0.06, 'triangle');
      tone(659.25, 0.028, 0.032, 0.065, 'triangle');
      tone(784, 0.056, 0.065, 0.07, 'triangle');
    }
  } catch {
    // Ignore audio context edge cases
  }
}
