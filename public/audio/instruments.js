/**
 * LI-16 GBA + Modern Fusion Instrument & Master Bus Synthesizer
 * Emulates the warm, compressed orchestral-synth character of Golden Sun,
 * Mario Golf: Advance Tour, and Final Fantasy Tactics Advance (zero external assets).
 */

const noiseBufferCache = new WeakMap();
const dacCurveCache = new Map();

export function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function getNoiseBuffer(ctx, type = 'white', seconds = 2.0) {
  let map = noiseBufferCache.get(ctx);
  if (!map) {
    map = new Map();
    noiseBufferCache.set(ctx, map);
  }
  const key = `${type}_${seconds}`;
  if (map.has(key)) return map.get(key);

  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);

  if (type === 'white') {
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
  } else if (type === 'pink') {
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
    }
  } else {
    // Brown noise for ocean swells & wind
    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.1;
    }
  }

  map.set(key, buffer);
  return buffer;
}

function getGbaDacCurve(amount = 0.18) {
  if (dacCurveCache.has(amount)) return dacCurveCache.get(amount);
  const samples = 2048;
  const curve = new Float32Array(samples);
  const levels = 360; // Subtle 12-bit-inspired micro-warmth without harsh fizz
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    const warm = Math.tanh(x * (1 + amount * 1.4)) / Math.tanh(1 + amount * 1.4);
    const quant = Math.round(warm * levels) / levels;
    curve[i] = warm * 0.85 + quant * 0.15;
  }
  dacCurveCache.set(amount, curve);
  return curve;
}

/**
 * Creates the full GBA master processing chain:
 * musicInput -> 12-bit DAC warmth -> 7.5kHz warm LPF -> Stereo Ping-Pong Delay ->
 * sum with foleyInput -> Broadcast Limiter/Compressor -> Analyser -> destination.
 */
export function createGbaMasterChain(ctx, bpm = 104, includeAnalyser = true) {
  const musicInput = ctx.createGain();
  musicInput.gain.value = 0.92;

  const foleyInput = ctx.createGain();
  foleyInput.gain.value = 0.45;

  // 1. Subtle 12-bit/DAC warmth saturation
  const dacShaper = ctx.createWaveShaper();
  dacShaper.curve = getGbaDacCurve(0.18);
  dacShaper.oversample = '2x';

  // 2. Warm mid presence + ~7.5kHz GBA low-pass filter
  const warmShelf = ctx.createBiquadFilter();
  warmShelf.type = 'peaking';
  warmShelf.frequency.value = 310;
  warmShelf.Q.value = 0.8;
  warmShelf.gain.value = 1.6;

  const gbaLpf = ctx.createBiquadFilter();
  gbaLpf.type = 'lowpass';
  gbaLpf.frequency.value = 7500;
  gbaLpf.Q.value = 0.68;

  // 3. Stereo ping-pong delay synced to dotted-eighth note
  const beatSec = 60 / bpm;
  const delayLTime = Math.min(0.65, beatSec * 0.75);
  const delayRTime = Math.min(0.65, beatSec * 0.5);

  const delayL = ctx.createDelay(1.0);
  const delayR = ctx.createDelay(1.0);
  delayL.delayTime.value = delayLTime;
  delayR.delayTime.value = delayRTime;

  const delayFilter = ctx.createBiquadFilter();
  delayFilter.type = 'lowpass';
  delayFilter.frequency.value = 3100;

  const fbL = ctx.createGain();
  const fbR = ctx.createGain();
  fbL.gain.value = 0.28;
  fbR.gain.value = 0.26;

  const wetGain = ctx.createGain();
  wetGain.gain.value = 0.21;

  const merger = ctx.createChannelMerger(2);

  // Music signal routing
  musicInput.connect(dacShaper);
  dacShaper.connect(warmShelf);
  warmShelf.connect(gbaLpf);

  // Ping-pong cross-feedback loop
  gbaLpf.connect(delayFilter);
  delayFilter.connect(delayL);
  delayL.connect(fbL);
  fbL.connect(delayR);
  delayR.connect(fbR);
  fbR.connect(delayL);

  delayL.connect(merger, 0, 0);
  delayR.connect(merger, 0, 1);
  merger.connect(wetGain);

  // Sum bus -> Broadcast Glue Compressor / Limiter
  const sumBus = ctx.createGain();
  sumBus.gain.value = 1.0;

  gbaLpf.connect(sumBus);
  wetGain.connect(sumBus);
  foleyInput.connect(sumBus);

  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -9;
  limiter.knee.value = 10;
  limiter.ratio.value = 7;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.14;

  const masterGain = ctx.createGain();
  masterGain.gain.value = 0.88;

  let analyser = null;
  sumBus.connect(limiter);
  limiter.connect(masterGain);

  if (includeAnalyser && typeof ctx.createAnalyser === 'function') {
    analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.78;
    masterGain.connect(analyser);
    analyser.connect(ctx.destination);
  } else {
    masterGain.connect(ctx.destination);
  }

  function updateDelayTempo(newBpm) {
    const now = ctx.currentTime;
    const bSec = 60 / Math.max(70, Math.min(150, newBpm));
    delayL.delayTime.setTargetAtTime(Math.min(0.65, bSec * 0.75), now, 0.05);
    delayR.delayTime.setTargetAtTime(Math.min(0.65, bSec * 0.5), now, 0.05);
  }

  function dispose() {
    try {
      musicInput.disconnect();
      foleyInput.disconnect();
      dacShaper.disconnect();
      warmShelf.disconnect();
      gbaLpf.disconnect();
      delayFilter.disconnect();
      delayL.disconnect();
      delayR.disconnect();
      fbL.disconnect();
      fbR.disconnect();
      merger.disconnect();
      wetGain.disconnect();
      sumBus.disconnect();
      limiter.disconnect();
      masterGain.disconnect();
      if (analyser) analyser.disconnect();
    } catch {
      // Ignore already disconnected
    }
  }

  return {
    musicInput,
    foleyInput,
    masterGain,
    analyser,
    updateDelayTempo,
    dispose,
  };
}

function trackNode(tracker, node) {
  if (!tracker || !node) return;
  tracker.add(node);
  if ('onended' in node) {
    const prev = node.onended;
    node.onended = () => {
      tracker.delete(node);
      if (typeof prev === 'function') prev();
    };
  }
}

function makePan(ctx, panVal, dest) {
  if (typeof ctx.createStereoPanner === 'function') {
    const panner = ctx.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, panVal));
    panner.connect(dest);
    return panner;
  }
  return dest;
}

// =========================================================================
// CHORD & PAD VOICES
// =========================================================================

export function playRhodes(ctx, dest, midiNotes, time, duration, velocity = 0.45, tracker = null) {
  const out = makePan(ctx, -0.1, dest);
  const perNote = (velocity * 0.34) / Math.max(2, Math.sqrt(midiNotes.length));

  midiNotes.forEach((midi, idx) => {
    const freq = midiToFreq(midi);
    const start = time + idx * 0.008; // Gentle human roll

    const carrier = ctx.createOscillator();
    carrier.type = 'sine';
    carrier.frequency.setValueAtTime(freq, start);

    const warmTri = ctx.createOscillator();
    warmTri.type = 'triangle';
    warmTri.frequency.setValueAtTime(freq * 1.0018, start);

    // Classic FM tine bell transient
    const mod = ctx.createOscillator();
    mod.type = 'sine';
    mod.frequency.setValueAtTime(freq * 7, start);
    const modGain = ctx.createGain();
    modGain.gain.setValueAtTime(freq * 0.85, start);
    modGain.gain.exponentialRampToValueAtTime(0.5, start + 0.16);

    mod.connect(modGain);
    modGain.connect(carrier.frequency);

    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.setValueAtTime(2800, start);
    lpf.frequency.exponentialRampToValueAtTime(980, start + duration);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(perNote, start + 0.015);
    env.gain.exponentialRampToValueAtTime(perNote * 0.55, start + duration * 0.55);
    env.gain.exponentialRampToValueAtTime(0.0001, start + duration + 0.16);

    const triGain = ctx.createGain();
    triGain.gain.value = 0.28;

    carrier.connect(lpf);
    warmTri.connect(triGain);
    triGain.connect(lpf);
    lpf.connect(env);
    env.connect(out);

    carrier.start(start);
    warmTri.start(start);
    mod.start(start);

    const stopAt = start + duration + 0.2;
    carrier.stop(stopAt);
    warmTri.stop(stopAt);
    mod.stop(stopAt);

    trackNode(tracker, carrier);
    trackNode(tracker, warmTri);
    trackNode(tracker, mod);
  });
}

export function playBrassRhodes(ctx, dest, midiNotes, time, duration, velocity = 0.45, tracker = null) {
  playRhodes(ctx, dest, midiNotes, time, duration, velocity * 0.88, tracker);
  // Add warm brassy upper stab sheen
  const out = makePan(ctx, 0.14, dest);
  const perNote = (velocity * 0.12) / Math.max(2, midiNotes.length);
  midiNotes.slice(1).forEach((midi) => {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(midiToFreq(midi), time);

    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.setValueAtTime(850, time);
    lpf.frequency.linearRampToValueAtTime(2400, time + 0.045);
    lpf.frequency.exponentialRampToValueAtTime(1100, time + duration);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(perNote, time + 0.025);
    env.gain.exponentialRampToValueAtTime(0.0001, time + duration + 0.08);

    osc.connect(lpf);
    lpf.connect(env);
    env.connect(out);
    osc.start(time);
    osc.stop(time + duration + 0.1);
    trackNode(tracker, osc);
  });
}

export function playAiryPad(ctx, dest, midiNotes, time, duration, velocity = 0.36, tracker = null) {
  const perNote = (velocity * 0.2) / Math.max(2, Math.sqrt(midiNotes.length));
  midiNotes.forEach((midi, i) => {
    const freq = midiToFreq(midi);
    const out = makePan(ctx, i % 2 === 0 ? -0.3 : 0.3, dest);

    const osc1 = ctx.createOscillator();
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(freq * 0.997, time);

    const osc2 = ctx.createOscillator();
    osc2.type = 'sawtooth';
    osc2.frequency.setValueAtTime(freq * 1.003, time);

    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.setValueAtTime(1150, time);
    lpf.frequency.linearRampToValueAtTime(2100, time + duration * 0.5);
    lpf.frequency.linearRampToValueAtTime(1000, time + duration + 0.25);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(perNote, time + Math.min(0.18, duration * 0.25));
    env.gain.setValueAtTime(perNote * 0.88, time + duration * 0.78);
    env.gain.exponentialRampToValueAtTime(0.0001, time + duration + 0.28);

    const sawTrim = ctx.createGain();
    sawTrim.gain.value = 0.42;

    osc1.connect(lpf);
    osc2.connect(sawTrim);
    sawTrim.connect(lpf);
    lpf.connect(env);
    env.connect(out);

    osc1.start(time);
    osc2.start(time);
    const stopAt = time + duration + 0.32;
    osc1.stop(stopAt);
    osc2.stop(stopAt);
    trackNode(tracker, osc1);
    trackNode(tracker, osc2);
  });
}

export function playChoralPad(ctx, dest, midiNotes, time, duration, velocity = 0.42, tracker = null) {
  // Mysterious JRPG sanctuary choir pad via dual vocal formant bandpass filters
  const perNote = (velocity * 0.26) / Math.max(2, Math.sqrt(midiNotes.length));

  midiNotes.forEach((midi, i) => {
    const freq = midiToFreq(midi);
    const out = makePan(ctx, i % 2 === 0 ? -0.35 : 0.35, dest);

    const osc1 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.setValueAtTime(freq * 0.996, time);

    const osc2 = ctx.createOscillator();
    osc2.type = 'sawtooth';
    osc2.frequency.setValueAtTime(freq * 1.004, time);

    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(freq, time);

    // Vocal formants ("oo" / "ah" choir blend)
    const form1 = ctx.createBiquadFilter();
    form1.type = 'bandpass';
    form1.frequency.setValueAtTime(620, time);
    form1.frequency.linearRampToValueAtTime(760, time + duration);
    form1.Q.value = 3.2;

    const form2 = ctx.createBiquadFilter();
    form2.type = 'bandpass';
    form2.frequency.setValueAtTime(1280, time);
    form2.Q.value = 4.0;

    const subGain = ctx.createGain();
    subGain.gain.value = 0.34;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(perNote, time + Math.min(0.24, duration * 0.3));
    env.gain.setValueAtTime(perNote * 0.9, time + duration * 0.8);
    env.gain.exponentialRampToValueAtTime(0.0001, time + duration + 0.35);

    osc1.connect(form1);
    osc2.connect(form1);
    osc1.connect(form2);
    osc2.connect(form2);
    form1.connect(env);
    form2.connect(env);
    sub.connect(subGain);
    subGain.connect(env);
    env.connect(out);

    osc1.start(time);
    osc2.start(time);
    sub.start(time);
    const stopAt = time + duration + 0.38;
    osc1.stop(stopAt);
    osc2.stop(stopAt);
    sub.stop(stopAt);
    trackNode(tracker, osc1);
    trackNode(tracker, osc2);
    trackNode(tracker, sub);
  });
}

// =========================================================================
// PLUCKED & ARPEGGIO VOICES
// =========================================================================

export function playGuitar(ctx, dest, midi, time, duration = 0.35, velocity = 0.38, pan = 0.22, tracker = null) {
  const freq = midiToFreq(midi);
  const out = makePan(ctx, pan, dest);

  const osc = ctx.createOscillator();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(freq, time);

  const body = ctx.createOscillator();
  body.type = 'triangle';
  body.frequency.setValueAtTime(freq, time);

  const lpf = ctx.createBiquadFilter();
  lpf.type = 'lowpass';
  lpf.frequency.setValueAtTime(3600, time);
  lpf.frequency.exponentialRampToValueAtTime(620, time + Math.min(0.32, duration + 0.08));
  lpf.Q.value = 1.2;

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, time);
  env.gain.linearRampToValueAtTime(velocity * 0.3, time + 0.006);
  env.gain.exponentialRampToValueAtTime(0.0001, time + duration + 0.14);

  const sawGain = ctx.createGain();
  sawGain.gain.value = 0.45;

  osc.connect(sawGain);
  sawGain.connect(lpf);
  body.connect(lpf);
  lpf.connect(env);
  env.connect(out);

  osc.start(time);
  body.start(time);
  const stopAt = time + duration + 0.18;
  osc.stop(stopAt);
  body.stop(stopAt);
  trackNode(tracker, osc);
  trackNode(tracker, body);
}

export function playHarpsichord(ctx, dest, midi, time, duration = 0.28, velocity = 0.34, pan = 0.2, tracker = null) {
  const freq = midiToFreq(midi);
  const out = makePan(ctx, pan, dest);

  const osc1 = ctx.createOscillator();
  osc1.type = 'sawtooth';
  osc1.frequency.setValueAtTime(freq, time);

  const osc2 = ctx.createOscillator();
  osc2.type = 'sawtooth';
  osc2.frequency.setValueAtTime(freq * 2, time);

  const hpf = ctx.createBiquadFilter();
  hpf.type = 'highpass';
  hpf.frequency.value = 260;

  const lpf = ctx.createBiquadFilter();
  lpf.type = 'lowpass';
  lpf.frequency.setValueAtTime(5200, time);
  lpf.frequency.exponentialRampToValueAtTime(1400, time + duration + 0.06);

  const o2Gain = ctx.createGain();
  o2Gain.gain.value = 0.32;

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, time);
  env.gain.linearRampToValueAtTime(velocity * 0.26, time + 0.004);
  env.gain.exponentialRampToValueAtTime(0.0001, time + duration + 0.09);

  osc1.connect(hpf);
  osc2.connect(o2Gain);
  o2Gain.connect(hpf);
  hpf.connect(lpf);
  lpf.connect(env);
  env.connect(out);

  osc1.start(time);
  osc2.start(time);
  const stopAt = time + duration + 0.12;
  osc1.stop(stopAt);
  osc2.stop(stopAt);
  trackNode(tracker, osc1);
  trackNode(tracker, osc2);
}

export function playHarp(ctx, dest, midi, time, duration = 0.55, velocity = 0.38, pan = -0.22, tracker = null) {
  const freq = midiToFreq(midi);
  const out = makePan(ctx, pan, dest);

  const osc1 = ctx.createOscillator();
  osc1.type = 'triangle';
  osc1.frequency.setValueAtTime(freq, time);

  const osc2 = ctx.createOscillator();
  osc2.type = 'sine';
  osc2.frequency.setValueAtTime(freq * 2, time);

  const lpf = ctx.createBiquadFilter();
  lpf.type = 'lowpass';
  lpf.frequency.setValueAtTime(3400, time);
  lpf.frequency.exponentialRampToValueAtTime(900, time + duration);

  const o2Gain = ctx.createGain();
  o2Gain.gain.setValueAtTime(0.45, time);
  o2Gain.gain.exponentialRampToValueAtTime(0.05, time + 0.18);

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, time);
  env.gain.linearRampToValueAtTime(velocity * 0.34, time + 0.006);
  env.gain.exponentialRampToValueAtTime(0.0001, time + duration + 0.25);

  osc1.connect(lpf);
  osc2.connect(o2Gain);
  o2Gain.connect(lpf);
  lpf.connect(env);
  env.connect(out);

  osc1.start(time);
  osc2.start(time);
  const stopAt = time + duration + 0.28;
  osc1.stop(stopAt);
  osc2.stop(stopAt);
  trackNode(tracker, osc1);
  trackNode(tracker, osc2);
}

// =========================================================================
// LEAD VOICES
// =========================================================================

export function playPanFlute(ctx, dest, midi, time, duration, velocity = 0.52, tracker = null) {
  const freq = midiToFreq(midi);
  const out = makePan(ctx, 0.08, dest);

  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(freq, time);

  const sineBody = ctx.createOscillator();
  sineBody.type = 'sine';
  sineBody.frequency.setValueAtTime(freq * 2, time);

  // Expressive delayed vibrato (signature GBA JRPG lead touch)
  const vib = ctx.createOscillator();
  vib.frequency.setValueAtTime(5.4, time);
  const vibGain = ctx.createGain();
  vibGain.gain.setValueAtTime(0, time);
  vibGain.gain.linearRampToValueAtTime(freq * 0.009, time + Math.min(0.24, duration * 0.6));
  vib.connect(vibGain);
  vibGain.connect(osc.frequency);

  // Subtle airy breath transient
  const breath = ctx.createBufferSource();
  breath.buffer = getNoiseBuffer(ctx, 'white', 0.5);
  const bFilter = ctx.createBiquadFilter();
  bFilter.type = 'bandpass';
  bFilter.frequency.setValueAtTime(Math.min(4800, freq * 2.5), time);
  bFilter.Q.value = 3.0;
  const bGain = ctx.createGain();
  bGain.gain.setValueAtTime(velocity * 0.09, time);
  bGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.075);

  const lpf = ctx.createBiquadFilter();
  lpf.type = 'lowpass';
  lpf.frequency.setValueAtTime(3200, time);

  const h2Gain = ctx.createGain();
  h2Gain.gain.value = 0.16;

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, time);
  env.gain.linearRampToValueAtTime(velocity * 0.36, time + 0.032);
  env.gain.setValueAtTime(velocity * 0.32, time + Math.max(0.04, duration * 0.78));
  env.gain.exponentialRampToValueAtTime(0.0001, time + duration + 0.09);

  osc.connect(lpf);
  sineBody.connect(h2Gain);
  h2Gain.connect(lpf);
  lpf.connect(env);
  env.connect(out);

  breath.connect(bFilter);
  bFilter.connect(bGain);
  bGain.connect(out);

  osc.start(time);
  sineBody.start(time);
  vib.start(time);
  breath.start(time);

  const stopAt = time + duration + 0.12;
  osc.stop(stopAt);
  sineBody.stop(stopAt);
  vib.stop(stopAt);
  breath.stop(time + 0.09);

  trackNode(tracker, osc);
  trackNode(tracker, sineBody);
  trackNode(tracker, vib);
  trackNode(tracker, breath);
}

export function playOboe(ctx, dest, midi, time, duration, velocity = 0.48, tracker = null) {
  const freq = midiToFreq(midi);
  const out = makePan(ctx, -0.06, dest);

  const osc = ctx.createOscillator();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(freq, time);

  const vib = ctx.createOscillator();
  vib.frequency.setValueAtTime(5.8, time);
  const vibGain = ctx.createGain();
  vibGain.gain.setValueAtTime(0, time);
  vibGain.gain.linearRampToValueAtTime(freq * 0.008, time + 0.18);
  vib.connect(vibGain);
  vibGain.connect(osc.frequency);

  // Double-reed nasal formant
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(1450, time);
  bp.Q.value = 1.9;

  const lpf = ctx.createBiquadFilter();
  lpf.type = 'lowpass';
  lpf.frequency.setValueAtTime(3100, time);

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, time);
  env.gain.linearRampToValueAtTime(velocity * 0.4, time + 0.025);
  env.gain.setValueAtTime(velocity * 0.34, time + Math.max(0.04, duration * 0.8));
  env.gain.exponentialRampToValueAtTime(0.0001, time + duration + 0.07);

  osc.connect(bp);
  bp.connect(lpf);
  lpf.connect(env);
  env.connect(out);

  osc.start(time);
  vib.start(time);
  const stopAt = time + duration + 0.1;
  osc.stop(stopAt);
  vib.stop(stopAt);

  trackNode(tracker, osc);
  trackNode(tracker, vib);
}

export function playBrassLead(ctx, dest, midi, time, duration, velocity = 0.5, tracker = null) {
  const freq = midiToFreq(midi);
  const out = makePan(ctx, 0.1, dest);

  const osc1 = ctx.createOscillator();
  osc1.type = 'sawtooth';
  osc1.frequency.setValueAtTime(freq * 0.998, time);

  const osc2 = ctx.createOscillator();
  osc2.type = 'sawtooth';
  osc2.frequency.setValueAtTime(freq * 1.002, time);

  const lpf = ctx.createBiquadFilter();
  lpf.type = 'lowpass';
  lpf.frequency.setValueAtTime(650, time);
  lpf.frequency.linearRampToValueAtTime(3400, time + 0.045);
  lpf.frequency.exponentialRampToValueAtTime(1600, time + duration + 0.04);
  lpf.Q.value = 1.5;

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, time);
  env.gain.linearRampToValueAtTime(velocity * 0.25, time + 0.02);
  env.gain.setValueAtTime(velocity * 0.22, time + Math.max(0.03, duration * 0.78));
  env.gain.exponentialRampToValueAtTime(0.0001, time + duration + 0.08);

  osc1.connect(lpf);
  osc2.connect(lpf);
  lpf.connect(env);
  env.connect(out);

  osc1.start(time);
  osc2.start(time);
  const stopAt = time + duration + 0.11;
  osc1.stop(stopAt);
  osc2.stop(stopAt);

  trackNode(tracker, osc1);
  trackNode(tracker, osc2);
}

export function playHeroicBrassFlute(ctx, dest, midi, time, duration, velocity = 0.52, tracker = null) {
  // Sun-drenched coastal overworld dual-layer lead (brass warmth + soaring flute)
  playBrassLead(ctx, dest, midi, time, duration, velocity * 0.72, tracker);
  playPanFlute(ctx, dest, midi, time, duration, velocity * 0.78, tracker);
}

export function playMarimba(ctx, dest, midi, time, duration = 0.28, velocity = 0.5, pan = 0.12, tracker = null) {
  const freq = midiToFreq(midi);
  const out = makePan(ctx, pan, dest);

  const carrier = ctx.createOscillator();
  carrier.type = 'sine';
  carrier.frequency.setValueAtTime(freq, time);

  const mod = ctx.createOscillator();
  mod.type = 'sine';
  mod.frequency.setValueAtTime(freq * 4, time);
  const modGain = ctx.createGain();
  modGain.gain.setValueAtTime(freq * 1.4, time);
  modGain.gain.exponentialRampToValueAtTime(1, time + 0.04);

  mod.connect(modGain);
  modGain.connect(carrier.frequency);

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, time);
  env.gain.linearRampToValueAtTime(velocity * 0.44, time + 0.005);
  env.gain.exponentialRampToValueAtTime(0.0001, time + Math.min(0.45, duration + 0.16));

  carrier.connect(env);
  env.connect(out);

  carrier.start(time);
  mod.start(time);
  const stopAt = time + Math.min(0.48, duration + 0.2);
  carrier.stop(stopAt);
  mod.stop(stopAt);

  trackNode(tracker, carrier);
  trackNode(tracker, mod);
}

export function playSteelDrum(ctx, dest, midi, time, duration = 0.34, velocity = 0.48, tracker = null) {
  const freq = midiToFreq(midi);
  const out = makePan(ctx, 0.06, dest);

  const osc1 = ctx.createOscillator();
  osc1.type = 'triangle';
  osc1.frequency.setValueAtTime(freq * 0.992, time);
  osc1.frequency.linearRampToValueAtTime(freq, time + 0.018);

  const mod = ctx.createOscillator();
  mod.type = 'sine';
  mod.frequency.setValueAtTime(freq * 2.0, time);
  const modGain = ctx.createGain();
  modGain.gain.setValueAtTime(freq * 1.6, time);
  modGain.gain.exponentialRampToValueAtTime(1, time + 0.12);
  mod.connect(modGain);
  modGain.connect(osc1.frequency);

  const overtone = ctx.createOscillator();
  overtone.type = 'sine';
  overtone.frequency.setValueAtTime(freq * 2.99, time);
  const otGain = ctx.createGain();
  otGain.gain.setValueAtTime(velocity * 0.14, time);
  otGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.14);

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, time);
  env.gain.linearRampToValueAtTime(velocity * 0.38, time + 0.006);
  env.gain.exponentialRampToValueAtTime(0.0001, time + duration + 0.16);

  osc1.connect(env);
  env.connect(out);
  overtone.connect(otGain);
  otGain.connect(out);

  osc1.start(time);
  mod.start(time);
  overtone.start(time);
  const stopAt = time + duration + 0.2;
  osc1.stop(stopAt);
  mod.stop(stopAt);
  overtone.stop(stopAt);

  trackNode(tracker, osc1);
  trackNode(tracker, mod);
  trackNode(tracker, overtone);
}

export function playCelesta(ctx, dest, midi, time, duration = 0.5, velocity = 0.48, tracker = null) {
  const freq = midiToFreq(midi);
  const out = makePan(ctx, 0.08, dest);

  const carrier = ctx.createOscillator();
  carrier.type = 'sine';
  carrier.frequency.setValueAtTime(freq, time);

  const shimmer = ctx.createOscillator();
  shimmer.type = 'sine';
  shimmer.frequency.setValueAtTime(freq * 3.005, time);

  const sGain = ctx.createGain();
  sGain.gain.setValueAtTime(velocity * 0.15, time);
  sGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.28);

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, time);
  env.gain.linearRampToValueAtTime(velocity * 0.38, time + 0.006);
  env.gain.exponentialRampToValueAtTime(0.0001, time + duration + 0.35);

  carrier.connect(env);
  env.connect(out);
  shimmer.connect(sGain);
  sGain.connect(out);

  carrier.start(time);
  shimmer.start(time);
  const stopAt = time + duration + 0.38;
  carrier.stop(stopAt);
  shimmer.stop(stopAt);

  trackNode(tracker, carrier);
  trackNode(tracker, shimmer);
}

// =========================================================================
// BASS & TIMPANI VOICES
// =========================================================================

export function playBass(ctx, dest, type, midi, time, duration, velocity = 0.65, tracker = null) {
  const freq = midiToFreq(midi);

  if (type === 'timpaniBass') {
    // Deep resonant orchestral timpani + dark bass sustain
    const timp = ctx.createOscillator();
    timp.type = 'sine';
    timp.frequency.setValueAtTime(freq * 1.18, time);
    timp.frequency.exponentialRampToValueAtTime(freq, time + 0.075);

    const body = ctx.createOscillator();
    body.type = 'triangle';
    body.frequency.setValueAtTime(freq, time);

    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.setValueAtTime(420, time);
    lpf.frequency.exponentialRampToValueAtTime(160, time + duration + 0.25);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(velocity * 0.56, time + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, time + duration + 0.32);

    timp.connect(lpf);
    body.connect(lpf);
    lpf.connect(env);
    env.connect(dest);

    timp.start(time);
    body.start(time);
    const stopAt = time + duration + 0.36;
    timp.stop(stopAt);
    body.stop(stopAt);
    trackNode(tracker, timp);
    trackNode(tracker, body);
    return;
  }

  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();

  if (type === 'funkBass') {
    osc1.type = 'sawtooth';
    osc2.type = 'square';
  } else if (type === 'indieBass') {
    osc1.type = 'sawtooth';
    osc2.type = 'triangle';
  } else if (type === 'woodBass') {
    osc1.type = 'triangle';
    osc2.type = 'sine';
  } else {
    osc1.type = 'triangle';
    osc2.type = 'sawtooth';
  }

  osc1.frequency.setValueAtTime(freq, time);
  osc2.frequency.setValueAtTime(freq * (type === 'woodBass' ? 1 : 0.5), time);

  const lpf = ctx.createBiquadFilter();
  lpf.type = 'lowpass';
  const startCut = type === 'funkBass' ? 1800 : type === 'indieBass' ? 1350 : type === 'woodBass' ? 880 : 760;
  const endCut = type === 'funkBass' ? 320 : 240;
  lpf.frequency.setValueAtTime(startCut, time);
  lpf.frequency.exponentialRampToValueAtTime(endCut, time + Math.min(0.24, duration + 0.04));
  lpf.Q.value = type === 'funkBass' ? 3.2 : 1.1;

  const o2Gain = ctx.createGain();
  o2Gain.gain.value = type === 'funkBass' ? 0.22 : 0.35;

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, time);
  env.gain.linearRampToValueAtTime(velocity * 0.48, time + 0.008);
  env.gain.exponentialRampToValueAtTime(velocity * 0.32, time + duration * 0.65);
  env.gain.exponentialRampToValueAtTime(0.0001, time + duration + 0.06);

  osc1.connect(lpf);
  osc2.connect(o2Gain);
  o2Gain.connect(lpf);
  lpf.connect(env);
  env.connect(dest);

  osc1.start(time);
  osc2.start(time);
  const stopAt = time + duration + 0.08;
  osc1.stop(stopAt);
  osc2.stop(stopAt);

  trackNode(tracker, osc1);
  trackNode(tracker, osc2);
}

// =========================================================================
// TIGHT LO-FI / GBA PERCUSSION KIT
// =========================================================================

export function playDrum(ctx, dest, piece, time, velocity = 0.6, tracker = null) {
  if (piece === 'kick') {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(148, time);
    osc.frequency.exponentialRampToValueAtTime(46, time + 0.075);

    const env = ctx.createGain();
    env.gain.setValueAtTime(velocity * 0.72, time);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.19);

    osc.connect(env);
    env.connect(dest);
    osc.start(time);
    osc.stop(time + 0.21);
    trackNode(tracker, osc);
    return;
  }

  if (piece === 'snare' || piece === 'marchSnare') {
    const noise = ctx.createBufferSource();
    noise.buffer = getNoiseBuffer(ctx, 'white', 0.5);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(piece === 'marchSnare' ? 2400 : 1850, time);
    bp.Q.value = 0.9;

    const nEnv = ctx.createGain();
    nEnv.gain.setValueAtTime(velocity * (piece === 'marchSnare' ? 0.34 : 0.28), time);
    nEnv.gain.exponentialRampToValueAtTime(0.0001, time + (piece === 'marchSnare' ? 0.14 : 0.12));

    noise.connect(bp);
    bp.connect(nEnv);
    nEnv.connect(dest);
    noise.start(time);
    noise.stop(time + 0.16);
    trackNode(tracker, noise);

    // Snare tonal body
    const body = ctx.createOscillator();
    body.type = 'triangle';
    body.frequency.setValueAtTime(215, time);
    body.frequency.exponentialRampToValueAtTime(128, time + 0.06);
    const bEnv = ctx.createGain();
    bEnv.gain.setValueAtTime(velocity * 0.26, time);
    bEnv.gain.exponentialRampToValueAtTime(0.0001, time + 0.08);

    body.connect(bEnv);
    bEnv.connect(dest);
    body.start(time);
    body.stop(time + 0.1);
    trackNode(tracker, body);
    return;
  }

  if (piece === 'rim') {
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(490, time);
    osc.frequency.exponentialRampToValueAtTime(260, time + 0.025);
    const env = ctx.createGain();
    env.gain.setValueAtTime(velocity * 0.28, time);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.04);
    osc.connect(env);
    env.connect(dest);
    osc.start(time);
    osc.stop(time + 0.05);
    trackNode(tracker, osc);
    return;
  }

  if (piece === 'hat' || piece === 'openHat') {
    const dur = piece === 'openHat' ? 0.18 : 0.045;
    const noise = ctx.createBufferSource();
    noise.buffer = getNoiseBuffer(ctx, 'white', 0.4);

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(6200, time);

    const env = ctx.createGain();
    env.gain.setValueAtTime(velocity * (piece === 'openHat' ? 0.14 : 0.12), time);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    const out = makePan(ctx, 0.16, dest);
    noise.connect(hp);
    hp.connect(env);
    env.connect(out);
    noise.start(time);
    noise.stop(time + dur + 0.02);
    trackNode(tracker, noise);
    return;
  }

  if (piece === 'shaker') {
    const noise = ctx.createBufferSource();
    noise.buffer = getNoiseBuffer(ctx, 'pink', 0.4);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(4800, time);
    bp.Q.value = 1.6;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(velocity * 0.18, time + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.065);

    const out = makePan(ctx, -0.2, dest);
    noise.connect(bp);
    bp.connect(env);
    env.connect(out);
    noise.start(time);
    noise.stop(time + 0.08);
    trackNode(tracker, noise);
    return;
  }

  if (piece === 'timpani') {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(118, time);
    osc.frequency.exponentialRampToValueAtTime(76, time + 0.12);

    const env = ctx.createGain();
    env.gain.setValueAtTime(velocity * 0.62, time);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.48);

    osc.connect(env);
    env.connect(dest);
    osc.start(time);
    osc.stop(time + 0.52);
    trackNode(tracker, osc);
  }
}

export function triggerChord(ctx, dest, voice, notes, time, dur, vel, tracker) {
  switch (voice) {
    case 'rhodes':
      playRhodes(ctx, dest, notes, time, dur, vel, tracker);
      break;
    case 'brassRhodes':
      playBrassRhodes(ctx, dest, notes, time, dur, vel, tracker);
      break;
    case 'harpsichord':
      notes.forEach((n, i) => playHarpsichord(ctx, dest, n, time + i * 0.012, dur * 0.8, vel * 0.72, -0.18 + i * 0.12, tracker));
      break;
    case 'guitar':
      notes.forEach((n, i) => playGuitar(ctx, dest, n, time + i * 0.014, dur * 0.88, vel * 0.72, -0.18 + i * 0.12, tracker));
      break;
    case 'airyPad':
      playAiryPad(ctx, dest, notes, time, dur, vel, tracker);
      break;
    case 'choralPad':
      playChoralPad(ctx, dest, notes, time, dur, vel, tracker);
      break;
    default:
      playRhodes(ctx, dest, notes, time, dur, vel, tracker);
  }
}

export function triggerLead(ctx, dest, voice, midi, time, dur, vel, tracker) {
  switch (voice) {
    case 'panflute':
      playPanFlute(ctx, dest, midi, time, dur, vel, tracker);
      break;
    case 'oboe':
      playOboe(ctx, dest, midi, time, dur, vel, tracker);
      break;
    case 'brassLead':
      playBrassLead(ctx, dest, midi, time, dur, vel, tracker);
      break;
    case 'heroicBrassFlute':
      playHeroicBrassFlute(ctx, dest, midi, time, dur, vel, tracker);
      break;
    case 'marimba':
      playMarimba(ctx, dest, midi, time, dur, vel, 0.08, tracker);
      break;
    case 'steelDrum':
      playSteelDrum(ctx, dest, midi, time, dur, vel, tracker);
      break;
    case 'celesta':
      playCelesta(ctx, dest, midi, time, dur, vel, tracker);
      break;
    default:
      playPanFlute(ctx, dest, midi, time, dur, vel, tracker);
  }
}

export function triggerArp(ctx, dest, voice, midi, time, dur, vel, tracker) {
  switch (voice) {
    case 'harpsichord':
      playHarpsichord(ctx, dest, midi, time, dur, vel, 0.24, tracker);
      break;
    case 'harp':
      playHarp(ctx, dest, midi, time, dur, vel, -0.24, tracker);
      break;
    case 'marimba':
      playMarimba(ctx, dest, midi, time, dur, vel * 0.85, -0.22, tracker);
      break;
    case 'rhodes':
      playRhodes(ctx, dest, [midi], time, dur, vel * 0.78, tracker);
      break;
    default:
      playGuitar(ctx, dest, midi, time, dur, vel, 0.24, tracker);
  }
}
