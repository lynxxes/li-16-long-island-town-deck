/**
 * LI-16 Authentic 6-Channel GBA Orchestral Instrument Bank & Master Bus
 *
 * Modeled after Pokémon Ruby/Sapphire/Emerald, Golden Sun, and Final Fantasy Tactics Advance.
 * 100% procedural Web Audio API synthesis (zero external samples).
 *
 * Instrument Patches:
 *   - gba_brass     (French Horns, Hoenn Trumpets, Brass Stabs)
 *   - gba_bells     (Crystalline GBA Bells & Glockenspiel — 2-op inharmonic FM)
 *   - gba_chimes    (Tubular / Church Chimes — deep resonant FM)
 *   - gba_woodwind  (Warm Oboe & Breathy Pan Flute — triangle/pulse + breath onset + vibrato)
 *   - gba_pluck     (Pizzicato Strings, Harp, Acoustic Guitar, Harpsichord, Marimba, Steel Drum)
 *   - gba_pad       (GBA String Ensemble, Warm Rhodes, Brass Rhodes, Choral Pad)
 *   - gba_psg       (Legacy 25% Duty-Cycle Game Boy PSG Pulse Counter-Voice)
 *   - gba_drums     (Phone-Speaker-Shaped 16-Bit Kick/Snare/Hats/Shaker + Pitched GBA Timpani)
 *
 * Master Routing:
 *   - Melodic Dry Bus (Ch1 Lead, Ch2 Counter, Ch3 Arp, Ch5 Bass) -> GBA DAC Warmth -> 7.2kHz LPF -> Sum
 *   - Harmonic Bed Bus (Ch4 Pads/Chords) -> 40ms Micro-Ducker (-2.5dB on Kick/Snare) -> Melodic Dry Bus
 *   - Stereo Ping-Pong Delay Send (Ch1 Lead & Ch2 Bells ONLY, ~18% wet) -> Sum
 *   - Dedicated High-Impact Drum Bus (Ch6 Drums/Timpani — DRY, CENTERED, +5dB hotter, crisp GBA grit) -> Sum
 *   - Master DynamicsCompressor (-10dB, ratio 4, 3ms/150ms) -> Safety Soft-Clip -> MasterGain -> Analyser
 */

const noiseBufferCache = new WeakMap();
const pulseWaveCache = new WeakMap();
const curveCache = new Map();

export function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// =========================================================================
// CACHED NOISE BUFFERS, PULSE WAVES & SATURATION CURVES
// =========================================================================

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

/**
 * Exact band-limited Fourier pulse PeriodicWave for authentic 25% Game Boy PSG
 * and narrow-pulse Oboe/Woodwind blending.
 */
function getPulseWave(ctx, duty = 0.25) {
  let map = pulseWaveCache.get(ctx);
  if (!map) {
    map = new Map();
    pulseWaveCache.set(ctx, map);
  }
  const key = duty.toFixed(2);
  if (map.has(key)) return map.get(key);

  const harmonics = 32;
  const real = new Float32Array(harmonics + 1);
  const imag = new Float32Array(harmonics + 1);
  real[0] = 0;
  imag[0] = 0;
  for (let n = 1; n <= harmonics; n++) {
    // Classic pulse wave Fourier coefficients: (2 / (n*pi)) * sin(n * pi * duty)
    real[n] = (2 / (n * Math.PI)) * Math.sin(n * Math.PI * duty);
    imag[n] = 0;
  }
  const wave = ctx.createPeriodicWave(real, imag, { disableNormalization: false });
  map.set(key, wave);
  return wave;
}

function getGbaDacCurve(amount = 0.2) {
  const key = `dac_${amount}`;
  if (curveCache.has(key)) return curveCache.get(key);
  const samples = 2048;
  const curve = new Float32Array(samples);
  const levels = 384; // Subtle 12-bit DAC warmth without harsh aliasing fizz
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    const warm = Math.tanh(x * (1 + amount * 1.35)) / Math.tanh(1 + amount * 1.35);
    const quant = Math.round(warm * levels) / levels;
    curve[i] = warm * 0.86 + quant * 0.14;
  }
  curveCache.set(key, curve);
  return curve;
}

function getDrumPunchCurve() {
  const key = 'drum_punch';
  if (curveCache.has(key)) return curveCache.get(key);
  const samples = 2048;
  const curve = new Float32Array(samples);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    // Crisp GBA transient saturation (adds subtle punch harmonics without mushing transients)
    curve[i] = Math.tanh(x * 1.55) / Math.tanh(1.55);
  }
  curveCache.set(key, curve);
  return curve;
}

function getSafetyClipCurve() {
  const key = 'safety_clip';
  if (curveCache.has(key)) return curveCache.get(key);
  const samples = 2048;
  const curve = new Float32Array(samples);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    curve[i] = Math.tanh(x * 1.12) / Math.tanh(1.12);
  }
  curveCache.set(key, curve);
  return curve;
}

// =========================================================================
// STRICT NODE TRACKING & AUTOMATIC ON-ENDED DISCONNECT (MOBILE SAFARI SAFE)
// =========================================================================

function registerVoiceCleanup(tracker, primarySource, allNodes = []) {
  if (tracker) {
    for (const n of allNodes) {
      if (n) tracker.add(n);
    }
    if (primarySource) tracker.add(primarySource);
  }

  if (primarySource && 'onended' in primarySource) {
    const prev = primarySource.onended;
    primarySource.onended = () => {
      if (tracker) {
        tracker.delete(primarySource);
        for (const n of allNodes) {
          if (n) tracker.delete(n);
        }
      }
      for (const n of allNodes) {
        try {
          if (n && typeof n.disconnect === 'function') n.disconnect();
        } catch {
          // Already disconnected
        }
      }
      try {
        primarySource.disconnect();
      } catch {
        // Already disconnected
      }
      if (typeof prev === 'function') prev();
    };
  }
}

function makePan(ctx, panVal, dest, nodeBag = null) {
  if (typeof ctx.createStereoPanner === 'function') {
    const panner = ctx.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, panVal));
    panner.connect(dest);
    if (nodeBag) nodeBag.push(panner);
    return panner;
  }
  return dest;
}

const hallImpulseCache = new WeakMap();

/**
 * Generates a warm 1.2-second procedural stereo hall impulse response for ConvolverNode,
 * modeled after Final Fantasy Tactics Advance / Golden Sun spatial depth.
 */
function getGbaHallImpulse(ctx, durationSec = 1.2, decayRate = 2.6) {
  let cached = hallImpulseCache.get(ctx);
  if (cached) return cached;

  const sr = ctx.sampleRate;
  const length = Math.floor(sr * durationSec);
  const impulse = ctx.createBuffer(2, length, sr);

  // Deterministic pseudo-random for consistent live & offline WAV rendering
  let seed = 0x51a7c9e3;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return (seed / 0xffffffff) * 2 - 1;
  };

  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    let lp = 0;
    const damp = 0.34; // Warm hall high-frequency damping
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const env = Math.pow(1 - t, decayRate);
      const raw = rand();
      // Gentle one-pole lowpass so the hall tail sounds plush rather than metallic
      lp = lp + damp * (raw - lp);
      // Soft pre-delay ramp over first 14ms so initial instrument attacks stay crisp
      const pre = i < sr * 0.014 ? i / (sr * 0.014) : 1.0;
      data[i] = lp * env * pre * 0.65;
    }
    // Tasteful early room reflections (22ms, 37ms, 53ms — decorrelated L/R)
    const taps = ch === 0 ? [0.021, 0.036, 0.052] : [0.025, 0.041, 0.058];
    const gains = [0.22, 0.14, 0.09];
    taps.forEach((sec, idx) => {
      const pos = Math.min(length - 1, Math.floor(sec * sr));
      data[pos] += gains[idx] * (idx % 2 === 0 ? 1 : -1);
    });
  }

  hallImpulseCache.set(ctx, impulse);
  return impulse;
}

// =========================================================================
// GBA ROMPLER MASTER BUS + 1.2s CONVOLVER HALL REVERB + +4dB DRY DRUM BUS
// =========================================================================

export function createGbaMasterChain(ctx, bpm = 108, includeAnalyser = true) {
  // 1. Melodic Bus (Ch1 Hero Lead, Ch2 Counter-Melody, Ch5 Active Bass)
  const musicInput = ctx.createGain();
  musicInput.gain.value = 0.90;

  // 2. Arpeggiator Sub-Bus (Ch3 — Harp / Nylon Guitar / Harpsichord)
  const arpInput = ctx.createGain();
  arpInput.gain.value = 0.84;
  arpInput.connect(musicInput);

  // 3. Harmonic Bed Sub-Bus (Ch4 — String Ensemble / Rhodes) -> 40ms Micro-Ducker
  const chordBedInput = ctx.createGain();
  chordBedInput.gain.value = 0.82;

  const chordDuckGain = ctx.createGain();
  chordDuckGain.gain.value = 1.0;
  chordBedInput.connect(chordDuckGain);
  chordDuckGain.connect(musicInput);

  // 4. Dedicated Stereo Ping-Pong Delay Send (subtle shimmer on Leads & Bells)
  const delaySendInput = ctx.createGain();
  delaySendInput.gain.value = 1.0;

  // 5. Dedicated High-Impact Dry Drum Bus (Ch6 — +4 dB hot, minimal/zero reverb, crisp GBA grit)
  const drumBus = ctx.createGain();
  drumBus.gain.value = 1.58; // +4.0 dB over unity (~+5.7 dB over Ch3/Ch4 beds)

  const drumHpf = ctx.createBiquadFilter();
  drumHpf.type = 'highpass';
  drumHpf.frequency.value = 42;
  drumHpf.Q.value = 0.7;

  const drumBodyEq = ctx.createBiquadFilter();
  drumBodyEq.type = 'peaking';
  drumBodyEq.frequency.value = 128; // Small phone-speaker kick/timpani punch zone (110–140Hz)
  drumBodyEq.Q.value = 0.95;
  drumBodyEq.gain.value = 2.5;

  const drumGrit = ctx.createWaveShaper();
  drumGrit.curve = getDrumPunchCurve();
  drumGrit.oversample = '2x';

  const drumLpf = ctx.createBiquadFilter();
  drumLpf.type = 'lowpass';
  drumLpf.frequency.value = 7400;
  drumLpf.Q.value = 0.62;

  drumBus.connect(drumHpf);
  drumHpf.connect(drumBodyEq);
  drumBodyEq.connect(drumGrit);
  drumGrit.connect(drumLpf);

  // 6. Environmental Foley & Signature Landmark SFX Bus
  const foleyInput = ctx.createGain();
  foleyInput.gain.value = 0.42;

  // --- GBA Rompler DAC Chain: 45Hz HPF -> 12-bit Warmth -> Warm Presence -> 6.8kHz GBA LPF ---
  const gbaHpf = ctx.createBiquadFilter();
  gbaHpf.type = 'highpass';
  gbaHpf.frequency.value = 45;
  gbaHpf.Q.value = 0.7;

  const dacShaper = ctx.createWaveShaper();
  dacShaper.curve = getGbaDacCurve(0.18);
  dacShaper.oversample = '2x';

  const warmShelf = ctx.createBiquadFilter();
  warmShelf.type = 'peaking';
  warmShelf.frequency.value = 320;
  warmShelf.Q.value = 0.8;
  warmShelf.gain.value = 1.3;

  const gbaLpf = ctx.createBiquadFilter();
  gbaLpf.type = 'lowpass';
  gbaLpf.frequency.value = 6800; // Authentic GBA compressed sample-rate warmth (6.8kHz)
  gbaLpf.Q.value = 0.65;

  musicInput.connect(gbaHpf);
  gbaHpf.connect(dacShaper);
  dacShaper.connect(warmShelf);
  warmShelf.connect(gbaLpf);

  // --- Lush JRPG Space: Procedural 1.2s ConvolverNode Stereo Hall Reverb (22% Wet) ---
  const reverbSendInput = ctx.createGain();
  reverbSendInput.gain.value = 1.0;

  let reverbConvolver = null;
  let reverbWetGain = null;
  if (typeof ctx.createConvolver === 'function') {
    reverbConvolver = ctx.createConvolver();
    reverbConvolver.buffer = getGbaHallImpulse(ctx, 1.2, 2.6);

    reverbWetGain = ctx.createGain();
    reverbWetGain.gain.value = 0.22; // 22% wet FFTA orchestral bloom

    // Feed orchestral melodic bus + dedicated lead/bell send into hall reverb (NEVER drums!)
    gbaLpf.connect(reverbConvolver);
    reverbSendInput.connect(reverbConvolver);
    reverbConvolver.connect(reverbWetGain);
  }

  // --- Subtle Tempo-Synced Golden Sun Stereo Ping-Pong Delay (~13% wet on Leads & Bells) ---
  const beatSec = 60 / Math.max(70, Math.min(150, bpm));
  const delayL = ctx.createDelay(1.0);
  const delayR = ctx.createDelay(1.0);
  delayL.delayTime.value = Math.min(0.65, beatSec * 0.75);
  delayR.delayTime.value = Math.min(0.65, beatSec * 0.5);

  const delayFilter = ctx.createBiquadFilter();
  delayFilter.type = 'lowpass';
  delayFilter.frequency.value = 2900;

  const fbL = ctx.createGain();
  const fbR = ctx.createGain();
  fbL.gain.value = 0.22;
  fbR.gain.value = 0.20;

  const wetGain = ctx.createGain();
  wetGain.gain.value = 0.13;

  const merger = ctx.createChannelMerger(2);

  delaySendInput.connect(delayFilter);
  delayFilter.connect(delayL);
  delayL.connect(fbL);
  fbL.connect(delayR);
  delayR.connect(fbR);
  fbR.connect(delayL);

  delayL.connect(merger, 0, 0);
  delayR.connect(merger, 0, 1);
  merger.connect(wetGain);

  // --- Sum Bus -> Master Broadcast Compressor (-10dB, 4:1) -> Safety Clipper -> Analyser ---
  const sumBus = ctx.createGain();
  sumBus.gain.value = 0.94;

  gbaLpf.connect(sumBus);
  if (reverbWetGain) reverbWetGain.connect(sumBus);
  wetGain.connect(sumBus);
  drumLpf.connect(sumBus); // Dry, centered +4dB drums straight to master compressor!
  foleyInput.connect(sumBus);

  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -10;
  limiter.knee.value = 6;
  limiter.ratio.value = 4;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.15;

  const safetyClip = ctx.createWaveShaper();
  safetyClip.curve = getSafetyClipCurve();
  safetyClip.oversample = '2x';

  const masterGain = ctx.createGain();
  masterGain.gain.value = 0.90;

  sumBus.connect(limiter);
  limiter.connect(safetyClip);
  safetyClip.connect(masterGain);

  let analyser = null;
  if (includeAnalyser && typeof ctx.createAnalyser === 'function') {
    analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.78;
    masterGain.connect(analyser);
    analyser.connect(ctx.destination);
  } else {
    masterGain.connect(ctx.destination);
  }

  let lastDuckTime = -1;

  /**
   * Subtle 40ms anti-mud micro-ducking (-2.5 dB -> ~0.75) on Channel 4 Harmonic Bed
   * whenever Kick or Snare fires so drums cut through cleanly without limiter pumping.
   */
  function duckChordBed(time, depthGain = 0.748) {
    if (time <= lastDuckTime + 0.012) return;
    lastDuckTime = time;
    try {
      const g = chordDuckGain.gain;
      g.setValueAtTime(1.0, Math.max(0, time - 0.001));
      g.linearRampToValueAtTime(depthGain, time + 0.004);
      g.linearRampToValueAtTime(1.0, time + 0.044);
    } catch {
      // Ignore scheduling edge cases
    }
  }

  function updateDelayTempo(newBpm) {
    const now = ctx.currentTime;
    const bSec = 60 / Math.max(70, Math.min(150, newBpm));
    delayL.delayTime.setTargetAtTime(Math.min(0.65, bSec * 0.75), now, 0.05);
    delayR.delayTime.setTargetAtTime(Math.min(0.65, bSec * 0.5), now, 0.05);
  }

  function dispose() {
    const all = [
      musicInput,
      arpInput,
      chordBedInput,
      chordDuckGain,
      delaySendInput,
      reverbSendInput,
      reverbConvolver,
      reverbWetGain,
      drumBus,
      drumHpf,
      drumBodyEq,
      drumGrit,
      drumLpf,
      foleyInput,
      gbaHpf,
      dacShaper,
      warmShelf,
      gbaLpf,
      delayFilter,
      delayL,
      delayR,
      fbL,
      fbR,
      merger,
      wetGain,
      sumBus,
      limiter,
      safetyClip,
      masterGain,
      analyser,
    ];
    for (const node of all) {
      try {
        if (node) node.disconnect();
      } catch {
        // Ignore already disconnected
      }
    }
  }

  return {
    musicInput,
    arpInput,
    chordBedInput,
    delaySendInput,
    reverbSendInput,
    drumBus,
    foleyInput,
    masterGain,
    analyser,
    duckChordBed,
    updateDelayTempo,
    dispose,
  };
}

// =========================================================================
// 1. GBA FRENCH HORNS & HOENN TRUMPETS (gba_brass)
// =========================================================================

export function playGbaBrass(
  ctx,
  dest,
  delaySend,
  midi,
  time,
  duration = 0.4,
  velocity = 0.55,
  style = 'hoenn_trumpet',
  tracker = null
) {
  const freq = midiToFreq(midi);
  const bag = [];
  const panPos = style === 'french_horn' ? -0.14 : style === 'brass_stab' ? 0.1 : 0.06;
  const out = makePan(ctx, panPos, dest, bag);

  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  osc1.type = 'sawtooth';
  osc2.type = 'sawtooth';

  const detuneRatio = style === 'french_horn' ? 0.0032 : 0.0038;
  osc1.frequency.setValueAtTime(freq * (1 - detuneRatio), time);
  osc2.frequency.setValueAtTime(freq * (1 + detuneRatio), time);

  // Subtle 5.5Hz LFO vibrato fading in gently after attack
  const vib = ctx.createOscillator();
  vib.type = 'sine';
  vib.frequency.setValueAtTime(5.5, time);
  const vibGain = ctx.createGain();
  const vibDepth = style === 'brass_stab' ? freq * 0.0025 : freq * 0.0055;
  vibGain.gain.setValueAtTime(0.0001, time);
  vibGain.gain.linearRampToValueAtTime(vibDepth, time + Math.min(0.16, duration * 0.45));
  vib.connect(vibGain);
  vibGain.connect(osc1.frequency);
  vibGain.connect(osc2.frequency);

  // Snappy low-pass filter envelope: fast brassy "blat" sweep settling into warm mid sustain
  const lpf = ctx.createBiquadFilter();
  lpf.type = 'lowpass';
  const startCut = style === 'french_horn' ? 480 : 680;
  const peakCut = style === 'french_horn' ? 2350 : style === 'brass_stab' ? 3900 : 3550;
  const sustainCut = style === 'french_horn' ? 1280 : style === 'brass_stab' ? 1550 : 1850;

  lpf.frequency.setValueAtTime(startCut, time);
  lpf.frequency.linearRampToValueAtTime(peakCut, time + 0.036);
  lpf.frequency.exponentialRampToValueAtTime(sustainCut, time + Math.min(0.19, duration * 0.6 + 0.04));
  lpf.Q.value = style === 'hoenn_trumpet' ? 2.1 : 1.5;

  const env = ctx.createGain();
  const peakGain = velocity * (style === 'french_horn' ? 0.28 : 0.25);
  const attackSec = style === 'french_horn' ? 0.032 : 0.018;
  const relSec = style === 'brass_stab' ? 0.06 : 0.11;

  env.gain.setValueAtTime(0.0001, time);
  env.gain.linearRampToValueAtTime(peakGain, time + attackSec);
  env.gain.exponentialRampToValueAtTime(peakGain * 0.78, time + Math.max(attackSec + 0.02, duration * 0.7));
  env.gain.exponentialRampToValueAtTime(0.0001, time + duration + relSec);

  osc1.connect(lpf);
  osc2.connect(lpf);
  lpf.connect(env);
  env.connect(out);

  if (delaySend) {
    const sendGain = ctx.createGain();
    sendGain.gain.value = style === 'brass_stab' ? 0.35 : 0.55;
    env.connect(sendGain);
    sendGain.connect(delaySend);
    bag.push(sendGain);
  }

  bag.push(osc2, vib, vibGain, lpf, env);

  const stopAt = time + duration + relSec + 0.03;
  osc1.start(time);
  osc2.start(time);
  vib.start(time);
  osc1.stop(stopAt);
  osc2.stop(stopAt);
  vib.stop(stopAt);

  registerVoiceCleanup(tracker, osc1, bag);
}

// =========================================================================
// 2. CRYSTALLINE GBA BELLS & GLOCKENSPIEL (gba_bells — 2-Op Inharmonic FM)
// =========================================================================

export function playGbaBells(
  ctx,
  dest,
  delaySend,
  midi,
  time,
  duration = 0.5,
  velocity = 0.45,
  variant = 'crystal',
  pan = 0.28,
  tracker = null
) {
  const freq = midiToFreq(midi);
  const bag = [];
  const out = makePan(ctx, pan, dest, bag);

  const carrier = ctx.createOscillator();
  carrier.type = 'sine';
  carrier.frequency.setValueAtTime(freq, time);

  // 2-op inharmonic FM ratio: 1:3.5 for glockenspiel sparkle, 1:2.76 for Golden Sun crystal bells
  const modRatio = variant === 'glockenspiel' ? 3.5 : 2.76;
  const mod = ctx.createOscillator();
  mod.type = 'sine';
  mod.frequency.setValueAtTime(freq * modRatio, time);

  const modGain = ctx.createGain();
  modGain.gain.setValueAtTime(freq * (variant === 'glockenspiel' ? 2.1 : 1.75), time);
  modGain.gain.exponentialRampToValueAtTime(1.0, time + Math.min(0.45, duration + 0.14));

  mod.connect(modGain);
  modGain.connect(carrier.frequency);

  // Gentle octave shimmer carrier for extra FFTA crystalline gleam
  const shimmer = ctx.createOscillator();
  shimmer.type = 'sine';
  shimmer.frequency.setValueAtTime(freq * 2.001, time);
  const shimGain = ctx.createGain();
  shimGain.gain.setValueAtTime(0.18, time);
  shimGain.gain.exponentialRampToValueAtTime(0.001, time + 0.18);

  const decaySec = Math.max(0.32, Math.min(1.15, duration + 0.42));
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, time);
  env.gain.linearRampToValueAtTime(velocity * 0.27, time + 0.003); // Sharp glassy mallet attack
  env.gain.exponentialRampToValueAtTime(0.0001, time + decaySec);

  carrier.connect(env);
  shimmer.connect(shimGain);
  shimGain.connect(env);
  env.connect(out);

  if (delaySend) {
    const sendGain = ctx.createGain();
    sendGain.gain.value = 0.72; // Bells get rich Golden Sun ping-pong shimmer
    env.connect(sendGain);
    sendGain.connect(delaySend);
    bag.push(sendGain);
  }

  bag.push(mod, modGain, shimmer, shimGain, env);

  const stopAt = time + decaySec + 0.04;
  carrier.start(time);
  mod.start(time);
  shimmer.start(time);
  carrier.stop(stopAt);
  mod.stop(stopAt);
  shimmer.stop(stopAt);

  registerVoiceCleanup(tracker, carrier, bag);
}

// =========================================================================
// 3. TUBULAR / CHURCH CHIMES (gba_chimes — Deep Resonant FM Bells)
// =========================================================================

export function playGbaChimes(
  ctx,
  dest,
  delaySend,
  midi,
  time,
  duration = 0.9,
  velocity = 0.46,
  pan = -0.22,
  tracker = null
) {
  // Keep tubular chimes in rich mid-upper register
  const clampedMidi = midi > 79 ? midi - 12 : midi < 55 ? midi + 12 : midi;
  const freq = midiToFreq(clampedMidi);
  const bag = [];
  const out = makePan(ctx, pan, dest, bag);

  const carrier = ctx.createOscillator();
  carrier.type = 'sine';
  carrier.frequency.setValueAtTime(freq, time);

  // Dual inharmonic tubular overtones (2.76 & 5.40)
  const mod1 = ctx.createOscillator();
  mod1.type = 'sine';
  mod1.frequency.setValueAtTime(freq * 2.76, time);
  const mod1Gain = ctx.createGain();
  mod1Gain.gain.setValueAtTime(freq * 2.4, time);
  mod1Gain.gain.exponentialRampToValueAtTime(1.5, time + 0.65);

  const mod2 = ctx.createOscillator();
  mod2.type = 'sine';
  mod2.frequency.setValueAtTime(freq * 5.4, time);
  const mod2Gain = ctx.createGain();
  mod2Gain.gain.setValueAtTime(freq * 1.1, time);
  mod2Gain.gain.exponentialRampToValueAtTime(0.5, time + 0.25);

  mod1.connect(mod1Gain);
  mod2.connect(mod2Gain);
  mod1Gain.connect(carrier.frequency);
  mod2Gain.connect(carrier.frequency);

  // Warm sub-fundamental resonance
  const body = ctx.createOscillator();
  body.type = 'triangle';
  body.frequency.setValueAtTime(freq * 0.5, time);
  const bodyGain = ctx.createGain();
  bodyGain.gain.value = 0.22;

  const decaySec = Math.max(0.85, Math.min(1.85, duration + 0.85));
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, time);
  env.gain.linearRampToValueAtTime(velocity * 0.30, time + 0.006);
  env.gain.exponentialRampToValueAtTime(velocity * 0.14, time + decaySec * 0.35);
  env.gain.exponentialRampToValueAtTime(0.0001, time + decaySec);

  carrier.connect(env);
  body.connect(bodyGain);
  bodyGain.connect(env);
  env.connect(out);

  if (delaySend) {
    const sendGain = ctx.createGain();
    sendGain.gain.value = 0.78;
    env.connect(sendGain);
    sendGain.connect(delaySend);
    bag.push(sendGain);
  }

  bag.push(mod1, mod1Gain, mod2, mod2Gain, body, bodyGain, env);

  const stopAt = time + decaySec + 0.05;
  carrier.start(time);
  mod1.start(time);
  mod2.start(time);
  body.start(time);
  carrier.stop(stopAt);
  mod1.stop(stopAt);
  mod2.stop(stopAt);
  body.stop(stopAt);

  registerVoiceCleanup(tracker, carrier, bag);
}

// =========================================================================
// 4. WARM OBOE / PAN FLUTE (gba_woodwind)
// =========================================================================

export function playGbaWoodwind(
  ctx,
  dest,
  delaySend,
  midi,
  time,
  duration = 0.45,
  velocity = 0.48,
  style = 'pan_flute',
  pan = 0.08,
  tracker = null
) {
  const freq = midiToFreq(midi);
  const bag = [];
  const out = makePan(ctx, pan, dest, bag);

  const tri = ctx.createOscillator();
  tri.type = 'triangle';
  tri.frequency.setValueAtTime(freq, time);

  const pulse = ctx.createOscillator();
  pulse.setPeriodicWave(getPulseWave(ctx, style === 'oboe' ? 0.28 : 0.42));
  pulse.frequency.setValueAtTime(freq * 1.001, time);

  const pulseTrim = ctx.createGain();
  pulseTrim.gain.value = style === 'oboe' ? 0.62 : 0.18;

  // Smooth legato vibrato
  const vib = ctx.createOscillator();
  vib.type = 'sine';
  vib.frequency.setValueAtTime(style === 'oboe' ? 5.6 : 5.1, time);
  const vibGain = ctx.createGain();
  vibGain.gain.setValueAtTime(0.0001, time);
  vibGain.gain.linearRampToValueAtTime(freq * 0.0065, time + Math.min(0.18, duration * 0.5));
  vib.connect(vibGain);
  vibGain.connect(tri.frequency);
  vibGain.connect(pulse.frequency);

  // Tiny burst of band-passed breath noise on note onset
  const breath = ctx.createBufferSource();
  breath.buffer = getNoiseBuffer(ctx, 'white', 0.25);
  const breathBp = ctx.createBiquadFilter();
  breathBp.type = 'bandpass';
  breathBp.frequency.setValueAtTime(Math.min(4800, freq * 3.1), time);
  breathBp.Q.value = 2.6;
  const breathEnv = ctx.createGain();
  breathEnv.gain.setValueAtTime(0.0001, time);
  breathEnv.gain.linearRampToValueAtTime(velocity * (style === 'pan_flute' ? 0.11 : 0.05), time + 0.012);
  breathEnv.gain.exponentialRampToValueAtTime(0.0001, time + 0.055);
  breath.connect(breathBp);
  breathBp.connect(breathEnv);
  breathEnv.connect(out);

  // Tone filter (nasal reed peak for Oboe, warm airy low-pass for Pan Flute)
  const toneFilter = ctx.createBiquadFilter();
  if (style === 'oboe') {
    toneFilter.type = 'peaking';
    toneFilter.frequency.setValueAtTime(1180, time);
    toneFilter.Q.value = 2.2;
    toneFilter.gain.value = 5.5;
  } else {
    toneFilter.type = 'lowpass';
    toneFilter.frequency.setValueAtTime(2900, time);
    toneFilter.Q.value = 0.8;
  }

  const topLpf = ctx.createBiquadFilter();
  topLpf.type = 'lowpass';
  topLpf.frequency.setValueAtTime(style === 'oboe' ? 2800 : 3400, time);

  const env = ctx.createGain();
  const peakGain = velocity * (style === 'oboe' ? 0.26 : 0.34);
  env.gain.setValueAtTime(0.0001, time);
  env.gain.linearRampToValueAtTime(peakGain, time + 0.028);
  env.gain.setValueAtTime(peakGain * 0.86, time + Math.max(0.04, duration * 0.78));
  env.gain.exponentialRampToValueAtTime(0.0001, time + duration + 0.11);

  tri.connect(toneFilter);
  pulse.connect(pulseTrim);
  pulseTrim.connect(toneFilter);
  toneFilter.connect(topLpf);
  topLpf.connect(env);
  env.connect(out);

  if (delaySend) {
    const sendGain = ctx.createGain();
    sendGain.gain.value = 0.58;
    env.connect(sendGain);
    sendGain.connect(delaySend);
    bag.push(sendGain);
  }

  bag.push(pulse, pulseTrim, vib, vibGain, breath, breathBp, breathEnv, toneFilter, topLpf, env);

  const stopAt = time + duration + 0.14;
  tri.start(time);
  pulse.start(time);
  vib.start(time);
  breath.start(time);
  tri.stop(stopAt);
  pulse.stop(stopAt);
  vib.stop(stopAt);
  breath.stop(time + 0.07);

  registerVoiceCleanup(tracker, tri, bag);
}

// =========================================================================
// 5. PIZZICATO, HARP, GUITAR, HARPSICHORD, MARIMBA, STEEL DRUM (gba_pluck)
// =========================================================================

export function playGbaPluck(
  ctx,
  dest,
  delaySend,
  midi,
  time,
  duration = 0.32,
  velocity = 0.4,
  style = 'harp',
  pan = 0.22,
  tracker = null
) {
  const freq = midiToFreq(midi);
  const bag = [];
  const out = makePan(ctx, pan, dest, bag);

  if (style === 'marimba' || style === 'steel_drum') {
    const carrier = ctx.createOscillator();
    carrier.type = 'sine';
    carrier.frequency.setValueAtTime(freq, time);

    const mod = ctx.createOscillator();
    mod.type = 'sine';
    mod.frequency.setValueAtTime(freq * (style === 'steel_drum' ? 2.0 : 4.0), time);
    const modGain = ctx.createGain();
    modGain.gain.setValueAtTime(freq * (style === 'steel_drum' ? 1.55 : 0.9), time);
    modGain.gain.exponentialRampToValueAtTime(0.6, time + (style === 'steel_drum' ? 0.15 : 0.065));

    mod.connect(modGain);
    modGain.connect(carrier.frequency);

    const decaySec = style === 'steel_drum' ? Math.max(0.28, duration + 0.14) : Math.max(0.22, duration + 0.08);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(velocity * 0.36, time + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, time + decaySec);

    carrier.connect(env);
    env.connect(out);

    if (delaySend) {
      const sendGain = ctx.createGain();
      sendGain.gain.value = style === 'steel_drum' ? 0.55 : 0.38;
      env.connect(sendGain);
      sendGain.connect(delaySend);
      bag.push(sendGain);
    }

    bag.push(mod, modGain, env);
    const stopAt = time + decaySec + 0.03;
    carrier.start(time);
    mod.start(time);
    carrier.stop(stopAt);
    mod.stop(stopAt);
    registerVoiceCleanup(tracker, carrier, bag);
    return;
  }

  // Pizzicato / Harp / Acoustic Guitar / Harpsichord
  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();

  if (style === 'harpsichord') {
    osc1.type = 'sawtooth';
    osc2.setPeriodicWave(getPulseWave(ctx, 0.25));
    osc1.frequency.setValueAtTime(freq, time);
    osc2.frequency.setValueAtTime(freq * 2.0, time);
  } else if (style === 'pizzicato') {
    osc1.type = 'triangle';
    osc2.type = 'sawtooth';
    osc1.frequency.setValueAtTime(freq, time);
    osc2.frequency.setValueAtTime(freq * 1.003, time);
  } else if (style === 'harp') {
    osc1.type = 'triangle';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(freq, time);
    osc2.frequency.setValueAtTime(freq * 2.0, time);
  } else {
    // guitar
    osc1.type = 'triangle';
    osc2.type = 'sawtooth';
    osc1.frequency.setValueAtTime(freq, time);
    osc2.frequency.setValueAtTime(freq * 0.999, time);
  }

  const osc2Trim = ctx.createGain();
  osc2Trim.gain.value = style === 'harpsichord' ? 0.28 : style === 'pizzicato' ? 0.36 : 0.26;

  const lpf = ctx.createBiquadFilter();
  lpf.type = 'lowpass';
  const startCut = style === 'harpsichord' ? 4600 : style === 'pizzicato' ? 2200 : 3400;
  const endCut = style === 'harpsichord' ? 1100 : style === 'pizzicato' ? 480 : 680;
  const decaySec =
    style === 'pizzicato'
      ? Math.min(0.24, duration + 0.06)
      : style === 'harp'
      ? Math.max(0.45, duration + 0.28)
      : Math.max(0.26, duration + 0.12);

  lpf.frequency.setValueAtTime(startCut, time);
  lpf.frequency.exponentialRampToValueAtTime(endCut, time + decaySec);
  lpf.Q.value = style === 'pizzicato' ? 1.8 : 0.9;

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, time);
  env.gain.linearRampToValueAtTime(velocity * 0.30, time + 0.005);
  env.gain.exponentialRampToValueAtTime(0.0001, time + decaySec);

  osc1.connect(lpf);
  osc2.connect(osc2Trim);
  osc2Trim.connect(lpf);
  lpf.connect(env);
  env.connect(out);

  if (delaySend && (style === 'harp' || style === 'harpsichord')) {
    const sendGain = ctx.createGain();
    sendGain.gain.value = 0.24;
    env.connect(sendGain);
    sendGain.connect(delaySend);
    bag.push(sendGain);
  }

  bag.push(osc2, osc2Trim, lpf, env);

  const stopAt = time + decaySec + 0.04;
  osc1.start(time);
  osc2.start(time);
  osc1.stop(stopAt);
  osc2.stop(stopAt);

  registerVoiceCleanup(tracker, osc1, bag);
}

// =========================================================================
// 6. GBA STRING ENSEMBLE, WARM RHODES & CHORAL PAD (gba_pad)
// =========================================================================

export function playGbaStrings(ctx, dest, midiNotes, time, duration, velocity = 0.4, tracker = null) {
  const perNote = (velocity * 0.22) / Math.max(2, Math.sqrt(midiNotes.length));

  midiNotes.forEach((midi, i) => {
    const freq = midiToFreq(midi);
    const bag = [];
    const out = makePan(ctx, i % 2 === 0 ? -0.34 : 0.34, dest, bag);

    const osc1 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.setValueAtTime(freq * 0.9965, time);

    const osc2 = ctx.createOscillator();
    osc2.type = 'sawtooth';
    osc2.frequency.setValueAtTime(freq * 1.0035, time);

    const warmSine = ctx.createOscillator();
    warmSine.type = 'sine';
    warmSine.frequency.setValueAtTime(freq, time);
    const sineTrim = ctx.createGain();
    sineTrim.gain.value = 0.45;

    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.setValueAtTime(1050, time);
    lpf.frequency.linearRampToValueAtTime(2250, time + duration * 0.45);
    lpf.frequency.linearRampToValueAtTime(1250, time + duration + 0.22);
    lpf.Q.value = 0.7;

    const env = ctx.createGain();
    const attack = Math.min(0.16, duration * 0.24);
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(perNote, time + attack);
    env.gain.setValueAtTime(perNote * 0.88, time + Math.max(attack + 0.02, duration * 0.78));
    env.gain.exponentialRampToValueAtTime(0.0001, time + duration + 0.24);

    osc1.connect(lpf);
    osc2.connect(lpf);
    warmSine.connect(sineTrim);
    sineTrim.connect(lpf);
    lpf.connect(env);
    env.connect(out);

    bag.push(osc2, warmSine, sineTrim, lpf, env);

    const stopAt = time + duration + 0.28;
    osc1.start(time);
    osc2.start(time);
    warmSine.start(time);
    osc1.stop(stopAt);
    osc2.stop(stopAt);
    warmSine.stop(stopAt);

    registerVoiceCleanup(tracker, osc1, bag);
  });
}

export function playGbaRhodes(ctx, dest, midiNotes, time, duration, velocity = 0.45, withBrassTop = false, tracker = null) {
  const perNote = (velocity * 0.30) / Math.max(2, Math.sqrt(midiNotes.length));

  midiNotes.forEach((midi, idx) => {
    const freq = midiToFreq(midi);
    const start = time + idx * 0.007;
    const bag = [];
    const out = makePan(ctx, -0.14 + (idx % 3) * 0.14, dest, bag);

    const carrier = ctx.createOscillator();
    carrier.type = 'sine';
    carrier.frequency.setValueAtTime(freq, start);

    const warmTri = ctx.createOscillator();
    warmTri.type = withBrassTop ? 'sawtooth' : 'triangle';
    warmTri.frequency.setValueAtTime(freq * 1.0018, start);
    const triGain = ctx.createGain();
    triGain.gain.value = withBrassTop ? 0.22 : 0.28;

    const mod = ctx.createOscillator();
    mod.type = 'sine';
    mod.frequency.setValueAtTime(freq * 7.0, start);
    const modGain = ctx.createGain();
    modGain.gain.setValueAtTime(freq * 0.8, start);
    modGain.gain.exponentialRampToValueAtTime(0.5, start + 0.15);
    mod.connect(modGain);
    modGain.connect(carrier.frequency);

    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.setValueAtTime(withBrassTop ? 3100 : 2500, start);
    lpf.frequency.exponentialRampToValueAtTime(920, start + duration);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(perNote, start + 0.014);
    env.gain.exponentialRampToValueAtTime(perNote * 0.56, start + duration * 0.58);
    env.gain.exponentialRampToValueAtTime(0.0001, start + duration + 0.15);

    carrier.connect(lpf);
    warmTri.connect(triGain);
    triGain.connect(lpf);
    lpf.connect(env);
    env.connect(out);

    bag.push(warmTri, triGain, mod, modGain, lpf, env);

    const stopAt = start + duration + 0.19;
    carrier.start(start);
    warmTri.start(start);
    mod.start(start);
    carrier.stop(stopAt);
    warmTri.stop(stopAt);
    mod.stop(stopAt);

    registerVoiceCleanup(tracker, carrier, bag);
  });
}

export function playGbaChoralPad(ctx, dest, midiNotes, time, duration, velocity = 0.42, tracker = null) {
  const perNote = (velocity * 0.25) / Math.max(2, Math.sqrt(midiNotes.length));

  midiNotes.forEach((midi, i) => {
    const freq = midiToFreq(midi);
    const bag = [];
    const out = makePan(ctx, i % 2 === 0 ? -0.36 : 0.36, dest, bag);

    const osc1 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.setValueAtTime(freq * 0.996, time);

    const osc2 = ctx.createOscillator();
    osc2.type = 'sawtooth';
    osc2.frequency.setValueAtTime(freq * 1.004, time);

    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(freq, time);
    const subGain = ctx.createGain();
    subGain.gain.value = 0.35;

    const form1 = ctx.createBiquadFilter();
    form1.type = 'bandpass';
    form1.frequency.setValueAtTime(600, time);
    form1.frequency.linearRampToValueAtTime(780, time + duration);
    form1.Q.value = 3.0;

    const form2 = ctx.createBiquadFilter();
    form2.type = 'bandpass';
    form2.frequency.setValueAtTime(1260, time);
    form2.Q.value = 3.8;

    const env = ctx.createGain();
    const attack = Math.min(0.22, duration * 0.28);
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(perNote, time + attack);
    env.gain.setValueAtTime(perNote * 0.88, time + Math.max(attack + 0.02, duration * 0.8));
    env.gain.exponentialRampToValueAtTime(0.0001, time + duration + 0.30);

    osc1.connect(form1);
    osc2.connect(form1);
    osc1.connect(form2);
    osc2.connect(form2);
    form1.connect(env);
    form2.connect(env);
    sub.connect(subGain);
    subGain.connect(env);
    env.connect(out);

    bag.push(osc2, sub, subGain, form1, form2, env);

    const stopAt = time + duration + 0.34;
    osc1.start(time);
    osc2.start(time);
    sub.start(time);
    osc1.stop(stopAt);
    osc2.stop(stopAt);
    sub.stop(stopAt);

    registerVoiceCleanup(tracker, osc1, bag);
  });
}

// =========================================================================
// 7. LEGACY PSG 25% DUTY-CYCLE PULSE COUNTER-VOICE (gba_psg)
// =========================================================================

export function playGbaPsg(
  ctx,
  dest,
  delaySend,
  midi,
  time,
  duration = 0.24,
  velocity = 0.36,
  pan = -0.26,
  tracker = null
) {
  const freq = midiToFreq(midi);
  const bag = [];
  const out = makePan(ctx, pan, dest, bag);

  const osc = ctx.createOscillator();
  osc.setPeriodicWave(getPulseWave(ctx, 0.25)); // Authentic 25% Game Boy PSG duty cycle
  osc.frequency.setValueAtTime(freq, time);

  // Subtle classic vibrato on held PSG notes
  const vib = ctx.createOscillator();
  vib.type = 'sine';
  vib.frequency.setValueAtTime(6.0, time);
  const vibGain = ctx.createGain();
  vibGain.gain.setValueAtTime(0.0001, time);
  vibGain.gain.linearRampToValueAtTime(freq * 0.005, time + 0.14);
  vib.connect(vibGain);
  vibGain.connect(osc.frequency);

  const lpf = ctx.createBiquadFilter();
  lpf.type = 'lowpass';
  lpf.frequency.setValueAtTime(4200, time);

  // Tucked cleanly in the mix for nostalgic Pokémon harmonic sparkle
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, time);
  env.gain.linearRampToValueAtTime(velocity * 0.17, time + 0.004);
  env.gain.exponentialRampToValueAtTime(velocity * 0.11, time + duration * 0.72);
  env.gain.exponentialRampToValueAtTime(0.0001, time + duration + 0.05);

  osc.connect(lpf);
  lpf.connect(env);
  env.connect(out);

  if (delaySend) {
    const sendGain = ctx.createGain();
    sendGain.gain.value = 0.45;
    env.connect(sendGain);
    sendGain.connect(delaySend);
    bag.push(sendGain);
  }

  bag.push(vib, vibGain, lpf, env);

  const stopAt = time + duration + 0.07;
  osc.start(time);
  vib.start(time);
  osc.stop(stopAt);
  vib.stop(stopAt);

  registerVoiceCleanup(tracker, osc, bag);
}

// =========================================================================
// CHANNEL 5: ACTIVE MELODIC / WALKING / PIZZICATO / FUNK BASS
// =========================================================================

export function playBass(ctx, dest, type, midi, time, duration = 0.3, velocity = 0.65, tracker = null) {
  const freq = midiToFreq(midi);
  const bag = [];

  if (type === 'pizzicatoBass') {
    const osc1 = ctx.createOscillator();
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, time);
    const osc2 = ctx.createOscillator();
    osc2.type = 'sawtooth';
    osc2.frequency.setValueAtTime(freq * 2.0, time);
    const o2Trim = ctx.createGain();
    o2Trim.gain.value = 0.24;

    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.setValueAtTime(1400, time);
    lpf.frequency.exponentialRampToValueAtTime(280, time + Math.min(0.22, duration + 0.05));

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(velocity * 0.46, time + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, time + Math.min(0.32, duration + 0.08));

    osc1.connect(lpf);
    osc2.connect(o2Trim);
    o2Trim.connect(lpf);
    lpf.connect(env);
    env.connect(dest);

    bag.push(osc2, o2Trim, lpf, env);
    const stopAt = time + Math.min(0.35, duration + 0.1);
    osc1.start(time);
    osc2.start(time);
    osc1.stop(stopAt);
    osc2.stop(stopAt);
    registerVoiceCleanup(tracker, osc1, bag);
    return;
  }

  if (type === 'timpaniBass') {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * 1.24, time);
    osc.frequency.exponentialRampToValueAtTime(freq, time + 0.065);

    const body = ctx.createOscillator();
    body.type = 'triangle';
    body.frequency.setValueAtTime(freq * 1.5, time);
    const bodyGain = ctx.createGain();
    bodyGain.gain.setValueAtTime(0.2, time);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, time + 0.16);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(velocity * 0.46, time + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, time + Math.max(0.4, duration + 0.18));

    osc.connect(env);
    body.connect(bodyGain);
    bodyGain.connect(env);
    env.connect(dest);

    bag.push(body, bodyGain, env);
    const stopAt = time + Math.max(0.44, duration + 0.22);
    osc.start(time);
    body.start(time);
    osc.stop(stopAt);
    body.stop(stopAt);
    registerVoiceCleanup(tracker, osc, bag);
    return;
  }

  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();

  if (type === 'funkBass') {
    osc1.type = 'sawtooth';
    osc2.setPeriodicWave(getPulseWave(ctx, 0.25));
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
  const startCut = type === 'funkBass' ? 1950 : type === 'indieBass' ? 1400 : type === 'woodBass' ? 920 : 820;
  const endCut = type === 'funkBass' ? 340 : 250;
  lpf.frequency.setValueAtTime(startCut, time);
  lpf.frequency.exponentialRampToValueAtTime(endCut, time + Math.min(0.24, duration + 0.04));
  lpf.Q.value = type === 'funkBass' ? 3.0 : 1.1;

  const o2Gain = ctx.createGain();
  o2Gain.gain.value = type === 'funkBass' ? 0.22 : 0.32;

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, time);
  env.gain.linearRampToValueAtTime(velocity * 0.44, time + 0.007);
  env.gain.exponentialRampToValueAtTime(velocity * 0.30, time + duration * 0.65);
  env.gain.exponentialRampToValueAtTime(0.0001, time + duration + 0.055);

  osc1.connect(lpf);
  osc2.connect(o2Gain);
  o2Gain.connect(lpf);
  lpf.connect(env);
  env.connect(dest);

  bag.push(osc2, o2Gain, lpf, env);
  const stopAt = time + duration + 0.075;
  osc1.start(time);
  osc2.start(time);
  osc1.stop(stopAt);
  osc2.stop(stopAt);

  registerVoiceCleanup(tracker, osc1, bag);
}

// =========================================================================
// 8. PUNCHY 16-BIT DRUM & PITCHED TIMPANI KIT (gba_drums — Phone-Speaker Tuned)
// =========================================================================

export function playDrum(
  ctx,
  drumBus,
  piece,
  time,
  velocity = 0.65,
  tracker = null,
  { midi = null, isFill = false } = {}
) {
  // Boost 1-bar transition fills (Bars 4, 8, 16, 24, 32) by +2 dB (~1.26x)
  const fillBoost = isFill ? 1.26 : 1.0;
  const vel = Math.min(1.25, velocity * fillBoost);
  const bag = [];

  if (piece === 'kick') {
    // Phone-speaker transient shaping: fast 180Hz -> 55Hz pitch drop + 110-140Hz punch body + beater click
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(182, time);
    osc.frequency.exponentialRampToValueAtTime(118, time + 0.022);
    osc.frequency.exponentialRampToValueAtTime(55, time + 0.068);

    // Slight body boost around 110Hz-140Hz for audible small-speaker hit
    const bodyPeak = ctx.createBiquadFilter();
    bodyPeak.type = 'peaking';
    bodyPeak.frequency.setValueAtTime(125, time);
    bodyPeak.Q.value = 1.1;
    bodyPeak.gain.value = 4.2;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(vel * 0.78, time + 0.002);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.19);

    osc.connect(bodyPeak);
    bodyPeak.connect(env);
    env.connect(drumBus);

    // Crisp transient click beater (cuts through mobile speakers immediately)
    const clickOsc = ctx.createOscillator();
    clickOsc.type = 'triangle';
    clickOsc.frequency.setValueAtTime(1650, time);
    clickOsc.frequency.exponentialRampToValueAtTime(240, time + 0.012);
    const clickEnv = ctx.createGain();
    clickEnv.gain.setValueAtTime(vel * 0.24, time);
    clickEnv.gain.exponentialRampToValueAtTime(0.0001, time + 0.015);
    clickOsc.connect(clickEnv);
    clickEnv.connect(drumBus);

    bag.push(bodyPeak, env, clickOsc, clickEnv);
    osc.start(time);
    clickOsc.start(time);
    osc.stop(time + 0.21);
    clickOsc.stop(time + 0.02);
    registerVoiceCleanup(tracker, osc, bag);
    return;
  }

  if (piece === 'snare' || piece === 'marchSnare') {
    // Layer 1: Crisp band-passed white-noise snap centered in 2.5kHz–4.5kHz (3400Hz)
    const noise = ctx.createBufferSource();
    noise.buffer = getNoiseBuffer(ctx, 'white', 0.45);

    const snapBp = ctx.createBiquadFilter();
    snapBp.type = 'bandpass';
    snapBp.frequency.setValueAtTime(piece === 'marchSnare' ? 3700 : 3350, time);
    snapBp.Q.value = 1.05;

    const nEnv = ctx.createGain();
    nEnv.gain.setValueAtTime(0.0001, time);
    nEnv.gain.linearRampToValueAtTime(vel * (piece === 'marchSnare' ? 0.56 : 0.48), time + 0.002);
    nEnv.gain.exponentialRampToValueAtTime(0.0001, time + (piece === 'marchSnare' ? 0.135 : 0.125));

    noise.connect(snapBp);
    snapBp.connect(nEnv);
    nEnv.connect(drumBus);

    // Layer 2: Punchy 200Hz tonal snare body
    const body = ctx.createOscillator();
    body.type = 'triangle';
    body.frequency.setValueAtTime(208, time);
    body.frequency.exponentialRampToValueAtTime(142, time + 0.052);

    const bEnv = ctx.createGain();
    bEnv.gain.setValueAtTime(0.0001, time);
    bEnv.gain.linearRampToValueAtTime(vel * 0.46, time + 0.002);
    bEnv.gain.exponentialRampToValueAtTime(0.0001, time + 0.088);

    body.connect(bEnv);
    bEnv.connect(drumBus);

    bag.push(snapBp, nEnv, body, bEnv);
    noise.start(time);
    body.start(time);
    noise.stop(time + 0.16);
    body.stop(time + 0.10);
    registerVoiceCleanup(tracker, noise, bag);
    return;
  }

  if (piece === 'rim') {
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(540, time);
    osc.frequency.exponentialRampToValueAtTime(280, time + 0.022);
    const env = ctx.createGain();
    env.gain.setValueAtTime(vel * 0.38, time);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.042);

    osc.connect(env);
    env.connect(drumBus);
    bag.push(env);
    osc.start(time);
    osc.stop(time + 0.05);
    registerVoiceCleanup(tracker, osc, bag);
    return;
  }

  if (piece === 'hat' || piece === 'openHat') {
    const dur = piece === 'openHat' ? 0.17 : 0.042;
    const noise = ctx.createBufferSource();
    noise.buffer = getNoiseBuffer(ctx, 'white', 0.4);

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(5800, time);

    const env = ctx.createGain();
    env.gain.setValueAtTime(vel * (piece === 'openHat' ? 0.22 : 0.18), time);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    noise.connect(hp);
    hp.connect(env);
    env.connect(drumBus);
    bag.push(hp, env);
    noise.start(time);
    noise.stop(time + dur + 0.02);
    registerVoiceCleanup(tracker, noise, bag);
    return;
  }

  if (piece === 'shaker') {
    const noise = ctx.createBufferSource();
    noise.buffer = getNoiseBuffer(ctx, 'pink', 0.35);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(4600, time);
    bp.Q.value = 1.5;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(vel * 0.26, time + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.062);

    noise.connect(bp);
    bp.connect(env);
    env.connect(drumBus);
    bag.push(bp, env);
    noise.start(time);
    noise.stop(time + 0.075);
    registerVoiceCleanup(tracker, noise, bag);
    return;
  }

  if (piece === 'timpani') {
    // Pitched GBA Timpani tuned to bar's musical root/dominant!
    const targetFreq = midi ? midiToFreq(midi) : 98; // Default G2
    const safeFreq = Math.max(65, Math.min(185, targetFreq));

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(safeFreq * 1.42, time);
    osc.frequency.exponentialRampToValueAtTime(safeFreq, time + 0.085);

    // Authentic kettle overtone (~1.5x fifth mode) for audible pitch on small speakers
    const overtone = ctx.createOscillator();
    overtone.type = 'triangle';
    overtone.frequency.setValueAtTime(safeFreq * 1.505, time);
    const ovGain = ctx.createGain();
    ovGain.gain.setValueAtTime(vel * 0.24, time);
    ovGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.22);

    // Felt mallet thump
    const mallet = ctx.createBufferSource();
    mallet.buffer = getNoiseBuffer(ctx, 'pink', 0.2);
    const mLpf = ctx.createBiquadFilter();
    mLpf.type = 'bandpass';
    mLpf.frequency.setValueAtTime(750, time);
    mLpf.Q.value = 1.4;
    const mEnv = ctx.createGain();
    mEnv.gain.setValueAtTime(vel * 0.26, time);
    mEnv.gain.exponentialRampToValueAtTime(0.0001, time + 0.038);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(vel * 0.72, time + 0.005);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.46);

    osc.connect(env);
    overtone.connect(ovGain);
    ovGain.connect(drumBus);
    mallet.connect(mLpf);
    mLpf.connect(mEnv);
    mEnv.connect(drumBus);
    env.connect(drumBus);

    bag.push(overtone, ovGain, mallet, mLpf, mEnv, env);
    osc.start(time);
    overtone.start(time);
    mallet.start(time);
    osc.stop(time + 0.5);
    overtone.stop(time + 0.25);
    mallet.stop(time + 0.05);
    registerVoiceCleanup(tracker, osc, bag);
  }
}

// =========================================================================
// 6-CHANNEL DISPATCHERS
// =========================================================================

export function triggerChord(ctx, chordBedDest, voice, notes, time, dur, vel, tracker) {
  switch (voice) {
    case 'strings':
      playGbaStrings(ctx, chordBedDest, notes, time, dur, vel, tracker);
      break;
    case 'rhodes':
      playGbaRhodes(ctx, chordBedDest, notes, time, dur, vel, false, tracker);
      break;
    case 'brass_rhodes':
    case 'brassRhodes':
      playGbaRhodes(ctx, chordBedDest, notes, time, dur, vel, true, tracker);
      break;
    case 'choral':
    case 'choralPad':
      playGbaChoralPad(ctx, chordBedDest, notes, time, dur, vel, tracker);
      break;
    case 'harpsichord':
      notes.forEach((n, i) =>
        playGbaPluck(ctx, chordBedDest, null, n, time + i * 0.011, dur * 0.75, vel * 0.7, 'harpsichord', -0.2 + i * 0.13, tracker)
      );
      break;
    case 'guitar':
      notes.forEach((n, i) =>
        playGbaPluck(ctx, chordBedDest, null, n, time + i * 0.013, dur * 0.82, vel * 0.72, 'guitar', -0.2 + i * 0.13, tracker)
      );
      break;
    default:
      playGbaStrings(ctx, chordBedDest, notes, time, dur, vel, tracker);
  }
}

export function triggerLead(ctx, melodicDest, delaySend, voice, midi, time, dur, vel, tracker) {
  switch (voice) {
    case 'hoenn_trumpet':
    case 'trumpet':
    case 'brassLead':
    case 'heroicBrassFlute':
      playGbaBrass(ctx, melodicDest, delaySend, midi, time, dur, vel, 'hoenn_trumpet', tracker);
      break;
    case 'french_horn':
      playGbaBrass(ctx, melodicDest, delaySend, midi, time, dur, vel, 'french_horn', tracker);
      break;
    case 'brass_stab':
      playGbaBrass(ctx, melodicDest, delaySend, midi, time, dur, vel, 'brass_stab', tracker);
      break;
    case 'pan_flute':
    case 'panflute':
      playGbaWoodwind(ctx, melodicDest, delaySend, midi, time, dur, vel, 'pan_flute', 0.06, tracker);
      break;
    case 'oboe':
      playGbaWoodwind(ctx, melodicDest, delaySend, midi, time, dur, vel, 'oboe', -0.06, tracker);
      break;
    case 'rhodes_lead':
    case 'rhodes':
    case 'electric_piano_1':
      playGbaRhodes(ctx, melodicDest, [midi, midi - 12], time, dur, vel * 1.12, false, tracker);
      break;
    case 'guitar':
    case 'acoustic_guitar_nylon':
      playGbaPluck(ctx, melodicDest, delaySend, midi, time, dur, vel * 1.12, 'guitar', 0.08, tracker);
      break;
    case 'harpsichord':
      playGbaPluck(ctx, melodicDest, delaySend, midi, time, dur, vel * 1.05, 'harpsichord', -0.08, tracker);
      break;
    case 'harp':
    case 'orchestral_harp':
      playGbaPluck(ctx, melodicDest, delaySend, midi, time, dur, vel * 1.08, 'harp', 0.05, tracker);
      break;
    case 'strings':
    case 'string_ensemble_1':
      playGbaStrings(ctx, melodicDest, [midi], time, dur, vel * 1.25, tracker);
      break;
    case 'marimba':
      playGbaPluck(ctx, melodicDest, delaySend, midi, time, dur, vel, 'marimba', 0.06, tracker);
      break;
    case 'steel_drum':
    case 'steelDrum':
      playGbaPluck(ctx, melodicDest, delaySend, midi, time, dur, vel, 'steel_drum', 0.08, tracker);
      break;
    case 'gba_bells':
    case 'glockenspiel':
    case 'celesta':
      playGbaBells(ctx, melodicDest, delaySend, midi, time, dur, vel, 'crystal', 0.12, tracker);
      break;
    case 'gba_chimes':
    case 'tubular_bells':
      playGbaChimes(ctx, melodicDest, delaySend, midi, time, dur, vel, -0.1, tracker);
      break;
    case 'gba_psg':
      playGbaPsg(ctx, melodicDest, delaySend, midi, time, dur, vel * 1.25, 0.08, tracker);
      break;
    default:
      playGbaWoodwind(ctx, melodicDest, delaySend, midi, time, dur, vel, 'pan_flute', 0.06, tracker);
  }
}

export function triggerCounter(ctx, melodicDest, delaySend, voice, midi, time, dur, vel, tracker) {
  switch (voice) {
    case 'gba_bells':
    case 'glockenspiel':
      playGbaBells(ctx, melodicDest, delaySend, midi, time, dur, vel, 'glockenspiel', 0.30, tracker);
      break;
    case 'gba_chimes':
    case 'tubular_bells':
      playGbaChimes(ctx, melodicDest, delaySend, midi, time, dur, vel, -0.28, tracker);
      break;
    case 'harp':
    case 'orchestral_harp':
      playGbaPluck(ctx, melodicDest, delaySend, midi, time, dur, vel * 0.92, 'harp', -0.28, tracker);
      break;
    case 'harpsichord':
      playGbaPluck(ctx, melodicDest, delaySend, midi, time, dur, vel * 0.86, 'harpsichord', 0.26, tracker);
      break;
    case 'oboe':
      playGbaWoodwind(ctx, melodicDest, delaySend, midi, time, dur, vel * 0.84, 'oboe', -0.26, tracker);
      break;
    case 'trumpet':
    case 'hoenn_trumpet':
      playGbaBrass(ctx, melodicDest, delaySend, midi, time, dur, vel * 0.78, 'hoenn_trumpet', tracker);
      break;
    case 'strings':
    case 'string_ensemble_1':
      playGbaStrings(ctx, melodicDest, [midi], time, dur, vel * 0.95, tracker);
      break;
    case 'gba_psg':
      playGbaPsg(ctx, melodicDest, delaySend, midi, time, dur, vel, -0.28, tracker);
      break;
    case 'pan_flute':
      playGbaWoodwind(ctx, melodicDest, delaySend, midi, time, dur, vel * 0.85, 'pan_flute', -0.28, tracker);
      break;
    case 'french_horn':
      playGbaBrass(ctx, melodicDest, delaySend, midi, time, dur, vel * 0.82, 'french_horn', tracker);
      break;
    default:
      playGbaBells(ctx, melodicDest, delaySend, midi, time, dur, vel, 'crystal', 0.28, tracker);
  }
}

export function triggerArp(ctx, arpDest, delaySend, voice, midi, time, dur, vel, tracker) {
  switch (voice) {
    case 'harpsichord':
      playGbaPluck(ctx, arpDest, delaySend, midi, time, dur, vel, 'harpsichord', 0.26, tracker);
      break;
    case 'harp':
      playGbaPluck(ctx, arpDest, delaySend, midi, time, dur, vel, 'harp', -0.26, tracker);
      break;
    case 'pizzicato':
      playGbaPluck(ctx, arpDest, null, midi, time, dur, vel, 'pizzicato', 0.24, tracker);
      break;
    case 'marimba':
      playGbaPluck(ctx, arpDest, null, midi, time, dur, vel * 0.88, 'marimba', -0.24, tracker);
      break;
    default:
      playGbaPluck(ctx, arpDest, null, midi, time, dur, vel, 'guitar', 0.24, tracker);
  }
}
