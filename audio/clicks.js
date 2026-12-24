/**
 * Tactile Mechanical Micro-Switch, Heavy Power Switch,
 * 16-Bit GBA UI Blip & Crystalline Major 9th Startup Chime Synthesizer (Zero Assets)
 */

const noiseCache = new WeakMap();

function getClickNoise(ctx) {
  if (noiseCache.has(ctx)) return noiseCache.get(ctx);
  const len = Math.floor(ctx.sampleRate * 0.036);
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
    const isPower = variant === 'power-on' || variant === 'power-off';

    // 1. Crisp dome/slide micro-switch snap transient
    const src = ctx.createBufferSource();
    src.buffer = getClickNoise(ctx);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(
      variant === 'power-on'
        ? 1850
        : variant === 'power-off'
        ? 1450
        : variant === 'dpad'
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
    bp.Q.setValueAtTime(isPower ? 1.5 : 2.0, now);

    const nGain = ctx.createGain();
    const peak = isPower ? 0.24 : variant === 'dpad' ? 0.12 : variant === 'soft' ? 0.08 : 0.16;
    nGain.gain.setValueAtTime(peak, now);
    nGain.gain.exponentialRampToValueAtTime(0.0001, now + (isPower ? 0.032 : 0.02));

    src.connect(bp);
    bp.connect(nGain);
    nGain.connect(ctx.destination);
    src.start(now);
    src.stop(now + (isPower ? 0.035 : 0.024));

    // 2. Matte ABS housing thock (deeper double-detent for physical PWR switch!)
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    const baseFreq =
      variant === 'power-on'
        ? 220
        : variant === 'power-off'
        ? 175
        : variant === 'dpad'
        ? 290
        : variant === 'a'
        ? 370
        : variant === 'b'
        ? 250
        : 320;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(isPower ? 62 : 88, now + (isPower ? 0.03 : 0.017));

    const oGain = ctx.createGain();
    oGain.gain.setValueAtTime(isPower ? 0.16 : variant === 'dpad' ? 0.07 : 0.09, now);
    oGain.gain.exponentialRampToValueAtTime(0.0001, now + (isPower ? 0.032 : 0.019));

    osc.connect(oGain);
    oGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + (isPower ? 0.035 : 0.022));

    // Secondary metallic latch click 14ms later for tactile power switch detent
    if (isPower) {
      const latch = ctx.createOscillator();
      latch.type = 'sine';
      latch.frequency.setValueAtTime(variant === 'power-on' ? 920 : 640, now + 0.014);
      latch.frequency.exponentialRampToValueAtTime(280, now + 0.028);
      const lGain = ctx.createGain();
      lGain.gain.setValueAtTime(0.08, now + 0.014);
      lGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.03);
      latch.connect(lGain);
      lGain.connect(ctx.destination);
      latch.start(now + 0.014);
      latch.stop(now + 0.034);
    }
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
      tone(880, 0, 0.036, 0.065, 'triangle');
    } else if (kind === 'confirm') {
      tone(784, 0, 0.05, 0.075, 'triangle');
      tone(1046.5, 0.042, 0.085, 0.08, 'triangle');
    } else if (kind === 'back') {
      tone(659.25, 0, 0.045, 0.07, 'triangle');
      tone(493.88, 0.038, 0.07, 0.065, 'triangle');
    } else if (kind === 'menu') {
      tone(523.25, 0, 0.045, 0.07, 'triangle');
      tone(784, 0.038, 0.075, 0.075, 'triangle');
    } else if (kind === 'toggle') {
      tone(987.77, 0, 0.055, 0.07, 'sine');
    } else if (kind === 'roll') {
      tone(523.25, 0, 0.032, 0.06, 'triangle');
      tone(659.25, 0.028, 0.032, 0.065, 'triangle');
      tone(784, 0.056, 0.065, 0.07, 'triangle');
    }
  } catch {
    // Ignore audio context edge cases
  }
}

/**
 * Iconic 16-Bit GBA Crystalline Startup Chime (Zero Assets)
 * Layered FM bell / celesta Major 9th motif routed through the master stereo ping-pong delay.
 * Scheduled at ctx.currentTime + delayOffsetSec (e.g. 1.0s into boot sequence for exact glint sync).
 */
export function scheduleGbaBootChime(ctx, dest, startTime, tracker = null) {
  if (!ctx || !dest || ctx.state === 'closed') return;

  // Lush Fmaj9 crystalline sparkle: F5 -> A5 -> C6 -> E6 -> G6 (plus warm F4 root foundation)
  const notes = [
    { freq: 349.23, offset: 0.0, dur: 1.05, gain: 0.22, fmRatio: 2.0 }, // F4 warm body
    { freq: 698.46, offset: 0.0, dur: 0.85, gain: 0.24, fmRatio: 3.01 }, // F5
    { freq: 880.0, offset: 0.065, dur: 0.85, gain: 0.22, fmRatio: 3.01 }, // A5
    { freq: 1046.5, offset: 0.13, dur: 0.9, gain: 0.24, fmRatio: 3.01 }, // C6
    { freq: 1318.51, offset: 0.195, dur: 0.95, gain: 0.22, fmRatio: 3.01 }, // E6
    { freq: 1567.98, offset: 0.26, dur: 1.15, gain: 0.26, fmRatio: 4.01 }, // G6 (Major 9th sparkle!)
  ];

  for (const n of notes) {
    const t = startTime + n.offset;

    const carrier = ctx.createOscillator();
    carrier.type = 'sine';
    carrier.frequency.setValueAtTime(n.freq, t);

    // Subtle crystalline FM bell shimmer
    const mod = ctx.createOscillator();
    mod.type = 'sine';
    mod.frequency.setValueAtTime(n.freq * n.fmRatio, t);
    const modGain = ctx.createGain();
    modGain.gain.setValueAtTime(n.freq * 0.65, t);
    modGain.gain.exponentialRampToValueAtTime(0.5, t + 0.18);
    mod.connect(modGain);
    modGain.connect(carrier.frequency);

    // Secondary airy harmonic overtone
    const bell = ctx.createOscillator();
    bell.type = 'triangle';
    bell.frequency.setValueAtTime(n.freq * 2, t);
    const bellGain = ctx.createGain();
    bellGain.gain.setValueAtTime(n.gain * 0.24, t);
    bellGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(n.gain, t + 0.008);
    env.gain.exponentialRampToValueAtTime(n.gain * 0.35, t + 0.28);
    env.gain.exponentialRampToValueAtTime(0.0001, t + n.dur);

    carrier.connect(env);
    env.connect(dest);
    bell.connect(bellGain);
    bellGain.connect(dest);

    carrier.start(t);
    mod.start(t);
    bell.start(t);

    const stopAt = t + n.dur + 0.05;
    carrier.stop(stopAt);
    mod.stop(stopAt);
    bell.stop(t + 0.38);

    if (tracker) {
      tracker.add(carrier);
      tracker.add(mod);
      tracker.add(bell);
    }
  }
}
