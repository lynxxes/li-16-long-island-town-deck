/**
 * LI-16 Procedural Environmental Foley & Signature Landmark SFX Synthesizer (Zero Assets)
 *
 * Works identically in both live AudioContext and OfflineAudioContext (WAV export),
 * with strict node tracking for instant, click-free disposal on station switches.
 *
 * Includes 8 Town DNA Signature Landmark SFX triggered tastefully every 8–12 bars:
 *   foghorn | lirr_chime | carousel_organ | church_bell |
 *   duck_pond | harbor_bell | vintage_propeller | lighthouse_wind
 */

import { getNoiseBuffer } from './instruments.js';
import { createTownRng } from './prng.js';

const CALM_SOUND_BEACH_IDS = new Set([
  'sunken-meadow-state-park',
  'orient-beach-state-park',
  'crab-meadow-beach',
]);

function makeSafePanner(ctx, panVal, dest, nodes) {
  if (typeof ctx.createStereoPanner === 'function') {
    const panner = ctx.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, panVal));
    panner.connect(dest);
    if (nodes) nodes.push(panner);
    return panner;
  }
  return dest;
}

function autoDisconnectOnEnd(primary, allNodes, trackerSet) {
  if (trackerSet) {
    if (primary) trackerSet.add(primary);
    for (const n of allNodes) {
      if (n) trackerSet.add(n);
    }
  }
  if (primary && 'onended' in primary) {
    primary.onended = () => {
      if (trackerSet) {
        trackerSet.delete(primary);
        for (const n of allNodes) {
          if (n) trackerSet.delete(n);
        }
      }
      for (const n of allNodes) {
        try {
          if (n && typeof n.disconnect === 'function') n.disconnect();
        } catch {
          // Ignore
        }
      }
      try {
        primary.disconnect();
      } catch {
        // Ignore
      }
    };
  }
}

// =========================================================================
// SIGNATURE LANDMARK FOLEY SFX (Triggered tastefully every 8–12 bars)
// =========================================================================

export function triggerSignatureSfx(ctx, dest, sfxType, time, tracker = null) {
  if (!sfxType || sfxType === 'none' || !ctx || !dest) return;
  const bag = [];

  if (sfxType === 'foghorn') {
    // Low resonant distant coastal brassy dual-tone foghorn (A2 + D3 fifth) with phone-speaker mid warmth
    const out = makeSafePanner(ctx, -0.38, dest, bag);
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc2.type = 'sawtooth';
    osc1.frequency.setValueAtTime(110, time);
    osc1.frequency.linearRampToValueAtTime(107.5, time + 2.3);
    osc2.frequency.setValueAtTime(146.8, time);
    osc2.frequency.linearRampToValueAtTime(144.2, time + 2.3);

    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.setValueAtTime(460, time);
    lpf.frequency.linearRampToValueAtTime(640, time + 0.5);
    lpf.frequency.exponentialRampToValueAtTime(280, time + 2.4);
    lpf.Q.value = 1.7;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(0.30, time + 0.32);
    env.gain.setValueAtTime(0.27, time + 1.55);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 2.45);

    osc1.connect(lpf);
    osc2.connect(lpf);
    lpf.connect(env);
    env.connect(out);
    bag.push(osc2, lpf, env);

    osc1.start(time);
    osc2.start(time);
    osc1.stop(time + 2.52);
    osc2.stop(time + 2.52);
    autoDisconnectOnEnd(osc1, bag, tracker);
    return;
  }

  if (sfxType === 'lirr_chime') {
    // Classic Long Island Rail Road two-tone station chime (G5 -> E5)
    const out = makeSafePanner(ctx, 0.32, dest, bag);
    const freqs = [783.99, 659.25];
    freqs.forEach((f, idx) => {
      const t0 = time + idx * 0.24;
      const noteBag = [];
      const car = ctx.createOscillator();
      car.type = 'sine';
      car.frequency.setValueAtTime(f, t0);

      const mod = ctx.createOscillator();
      mod.type = 'sine';
      mod.frequency.setValueAtTime(f * 2.0, t0);
      const mg = ctx.createGain();
      mg.gain.setValueAtTime(f * 0.45, t0);
      mg.gain.exponentialRampToValueAtTime(1, t0 + 0.28);
      mod.connect(mg);
      mg.connect(car.frequency);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(0.28, t0 + 0.01);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.72);

      car.connect(env);
      env.connect(out);
      noteBag.push(mod, mg, env);
      car.start(t0);
      mod.start(t0);
      car.stop(t0 + 0.76);
      mod.stop(t0 + 0.76);
      autoDisconnectOnEnd(car, idx === 1 ? [...noteBag, ...bag] : noteBag, tracker);
    });
    return;
  }

  if (sfxType === 'carousel_organ') {
    // Nostalgic distant vintage carousel calliope shimmer (4-note warm pipe flutter)
    const out = makeSafePanner(ctx, 0.28, dest, bag);
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, idx) => {
      const t0 = time + idx * 0.13;
      const noteBag = [];
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t0);

      const vib = ctx.createOscillator();
      vib.type = 'sine';
      vib.frequency.setValueAtTime(6.2, t0);
      const vg = ctx.createGain();
      vg.gain.value = f * 0.009;
      vib.connect(vg);
      vg.connect(osc.frequency);

      const lpf = ctx.createBiquadFilter();
      lpf.type = 'lowpass';
      lpf.frequency.value = 2200;

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(0.22, t0 + 0.02);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.44);

      osc.connect(lpf);
      lpf.connect(env);
      env.connect(out);
      noteBag.push(vib, vg, lpf, env);
      osc.start(t0);
      vib.start(t0);
      osc.stop(t0 + 0.47);
      vib.stop(t0 + 0.47);
      autoDisconnectOnEnd(osc, idx === notes.length - 1 ? [...noteBag, ...bag] : noteBag, tracker);
    });
    return;
  }

  if (sfxType === 'church_bell') {
    // Distant historic Long Island steeple toll (warm low-passed FM bell double-toll)
    const out = makeSafePanner(ctx, -0.3, dest, bag);
    [0, 1.05].forEach((offset, idx) => {
      const t0 = time + offset;
      const noteBag = [];
      const base = 329.63; // E4 distant bell
      const car = ctx.createOscillator();
      car.type = 'sine';
      car.frequency.setValueAtTime(base, t0);

      const mod = ctx.createOscillator();
      mod.type = 'sine';
      mod.frequency.setValueAtTime(base * 2.76, t0);
      const mg = ctx.createGain();
      mg.gain.setValueAtTime(base * 1.9, t0);
      mg.gain.exponentialRampToValueAtTime(1.0, t0 + 0.8);
      mod.connect(mg);
      mg.connect(car.frequency);

      const lpf = ctx.createBiquadFilter();
      lpf.type = 'lowpass';
      lpf.frequency.value = 1850;

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(idx === 0 ? 0.27 : 0.20, t0 + 0.015);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.65);

      car.connect(lpf);
      lpf.connect(env);
      env.connect(out);
      noteBag.push(mod, mg, lpf, env);
      car.start(t0);
      mod.start(t0);
      car.stop(t0 + 1.7);
      mod.stop(t0 + 1.7);
      autoDisconnectOnEnd(car, idx === 1 ? [...noteBag, ...bag] : noteBag, tracker);
    });
    return;
  }

  if (sfxType === 'duck_pond') {
    // Gentle distant Babylon/Flanders duck pond double quack
    const out = makeSafePanner(ctx, 0.34, dest, bag);
    [0, 0.22].forEach((offset, idx) => {
      const t0 = time + offset;
      const noteBag = [];
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(idx === 0 ? 310 : 285, t0);
      osc.frequency.exponentialRampToValueAtTime(215, t0 + 0.13);

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1180, t0);
      bp.frequency.exponentialRampToValueAtTime(640, t0 + 0.13);
      bp.Q.value = 4.0;

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(0.25, t0 + 0.015);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.14);

      osc.connect(bp);
      bp.connect(env);
      env.connect(out);
      noteBag.push(bp, env);
      osc.start(t0);
      osc.stop(t0 + 0.16);
      autoDisconnectOnEnd(osc, idx === 1 ? [...noteBag, ...bag] : noteBag, tracker);
    });
    return;
  }

  if (sfxType === 'harbor_bell') {
    // Swaying coastal channel buoy bell (two off-tempo bronze clangs)
    const out = makeSafePanner(ctx, -0.35, dest, bag);
    [0, 0.62].forEach((offset, idx) => {
      const t0 = time + offset;
      const noteBag = [];
      const base = 587.33; // D5 buoy bell
      const car = ctx.createOscillator();
      car.type = 'sine';
      car.frequency.setValueAtTime(base, t0);

      const mod = ctx.createOscillator();
      mod.type = 'sine';
      mod.frequency.setValueAtTime(base * 2.41, t0);
      const mg = ctx.createGain();
      mg.gain.setValueAtTime(base * 1.4, t0);
      mg.gain.exponentialRampToValueAtTime(1.0, t0 + 0.45);
      mod.connect(mg);
      mg.connect(car.frequency);

      const lpf = ctx.createBiquadFilter();
      lpf.type = 'lowpass';
      lpf.frequency.value = 2300;

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(idx === 0 ? 0.24 : 0.17, t0 + 0.008);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.05);

      car.connect(lpf);
      lpf.connect(env);
      env.connect(out);
      noteBag.push(mod, mg, lpf, env);
      car.start(t0);
      mod.start(t0);
      car.stop(t0 + 1.1);
      mod.stop(t0 + 1.1);
      autoDisconnectOnEnd(car, idx === 1 ? [...noteBag, ...bag] : noteBag, tracker);
    });
    return;
  }

  if (sfxType === 'vintage_propeller') {
    // Warm distant Bethpage/Farmingdale Grumman radial prop flyby hum with Doppler pan
    const panner = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
    if (panner) {
      panner.pan.setValueAtTime(-0.65, time);
      panner.pan.linearRampToValueAtTime(0.65, time + 2.4);
      panner.connect(dest);
      bag.push(panner);
    }
    const out = panner || dest;

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(84, time);
    osc.frequency.linearRampToValueAtTime(76, time + 2.4);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(320, time);
    bp.Q.value = 1.6;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(0.28, time + 1.1);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 2.45);

    osc.connect(bp);
    bp.connect(env);
    env.connect(out);
    bag.push(bp, env);
    osc.start(time);
    osc.stop(time + 2.5);
    autoDisconnectOnEnd(osc, bag, tracker);
    return;
  }

  if (sfxType === 'lighthouse_wind') {
    // Whistling Atlantic cliffside lighthouse gust
    const out = makeSafePanner(ctx, 0.25, dest, bag);
    const noise = ctx.createBufferSource();
    noise.buffer = getNoiseBuffer(ctx, 'pink', 2.8);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(560, time);
    bp.frequency.linearRampToValueAtTime(1040, time + 1.1);
    bp.frequency.exponentialRampToValueAtTime(440, time + 2.4);
    bp.Q.value = 7.0;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(0.24, time + 0.75);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 2.5);

    noise.connect(bp);
    bp.connect(env);
    env.connect(out);
    bag.push(bp, env);
    noise.start(time);
    noise.stop(time + 2.55);
    autoDisconnectOnEnd(noise, bag, tracker);
    return;
  }

  if (sfxType === 'cafe_chime') {
    // Gentle two-note vintage corner-store brass door bell (warm B5 -> E6 shimmer)
    const out = makeSafePanner(ctx, 0.24, dest, bag);
    const notes = [
      { freq: 987.77, offset: 0.0, peak: 0.17, decay: 1.05 },   // B5
      { freq: 1318.51, offset: 0.17, peak: 0.15, decay: 1.35 }, // E6
    ];

    notes.forEach(({ freq, offset, peak, decay }, idx) => {
      const t0 = time + offset;
      const noteBag = [];

      const car = ctx.createOscillator();
      car.type = 'sine';
      car.frequency.setValueAtTime(freq, t0);

      // Soft brass bell FM overtone (gentle 2.756 ratio for vintage shop bell warmth)
      const mod = ctx.createOscillator();
      mod.type = 'sine';
      mod.frequency.setValueAtTime(freq * 2.756, t0);

      const modGain = ctx.createGain();
      modGain.gain.setValueAtTime(freq * 0.42, t0);
      modGain.gain.exponentialRampToValueAtTime(1.0, t0 + 0.35);

      const lpf = ctx.createBiquadFilter();
      lpf.type = 'lowpass';
      lpf.frequency.setValueAtTime(3800, t0);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(peak, t0 + 0.006);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + decay);

      mod.connect(modGain);
      modGain.connect(car.frequency);
      car.connect(lpf);
      lpf.connect(env);
      env.connect(out);

      noteBag.push(mod, modGain, lpf, env);
      car.start(t0);
      mod.start(t0);
      car.stop(t0 + decay + 0.06);
      mod.stop(t0 + decay + 0.06);
      autoDisconnectOnEnd(car, idx === 1 ? [...noteBag, ...bag] : noteBag, tracker);
    });
  }
}

function scheduleGullOrBird(ctx, dest, time, kind, rng, nodes) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const panner = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
  if (panner) {
    panner.pan.setValueAtTime(rng.next() * 1.4 - 0.7, time);
  }

  if (kind === 'gull') {
    osc.type = 'sine';
    const base = 1650 + rng.next() * 480;
    osc.frequency.setValueAtTime(base * 0.85, time);
    osc.frequency.linearRampToValueAtTime(base * 1.15, time + 0.14);
    osc.frequency.exponentialRampToValueAtTime(base * 0.72, time + 0.42);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(0.032, time + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.44);

    if (panner) {
      osc.connect(gain);
      gain.connect(panner);
      panner.connect(dest);
    } else {
      osc.connect(gain);
      gain.connect(dest);
    }
    osc.start(time);
    osc.stop(time + 0.48);
    nodes.push(osc, gain);
    if (panner) nodes.push(panner);
  } else {
    osc.type = 'sine';
    const base = 2600 + rng.next() * 900;
    osc.frequency.setValueAtTime(base, time);
    osc.frequency.exponentialRampToValueAtTime(base * 1.32, time + 0.06);
    osc.frequency.setValueAtTime(base * 1.1, time + 0.09);
    osc.frequency.exponentialRampToValueAtTime(base * 1.45, time + 0.16);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(0.034, time + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.19);

    if (panner) {
      osc.connect(gain);
      gain.connect(panner);
      panner.connect(dest);
    } else {
      osc.connect(gain);
      gain.connect(dest);
    }
    osc.start(time);
    osc.stop(time + 0.22);
    nodes.push(osc, gain);
    if (panner) nodes.push(panner);
  }
}

/**
 * Starts continuous procedural biome foley for a station.
 * Note: Bar-synced signature landmark SFX (`signatureSfx`) are scheduled directly
 * by `audioEngine.js` & `wav-export.js` onto the Foley bus every 8–12 bars.
 */
export function startBiomeFoley(ctx, dest, station, seedNumber = 1, offlineDurationSec = null) {
  const biomeId = station.biome || 'south_shore_bay';
  const rng = createTownRng(`${station.id}:foley`, seedNumber);
  const now = ctx.currentTime;
  const nodes = [];
  const timers = [];
  let stopped = false;

  const sessionGain = ctx.createGain();
  sessionGain.gain.setValueAtTime(offlineDurationSec ? 1.0 : 0.0001, now);
  if (!offlineDurationSec) {
    sessionGain.gain.linearRampToValueAtTime(1.0, now + 0.18);
  }
  sessionGain.connect(dest);
  nodes.push(sessionGain);

  const addLoopNoise = (type, filterType, freq, q, gainVal, lfoHz = 0, lfoDepth = 0) => {
    const src = ctx.createBufferSource();
    src.buffer = getNoiseBuffer(ctx, type, 4.0);
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freq, now);
    filter.Q.setValueAtTime(q, now);

    const g = ctx.createGain();
    g.gain.setValueAtTime(gainVal, now);

    src.connect(filter);
    filter.connect(g);
    g.connect(sessionGain);

    src.start(now);
    if (offlineDurationSec) src.stop(now + offlineDurationSec);
    nodes.push(src, filter, g);

    if (lfoHz > 0) {
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(lfoHz, now);
      const lfoGain = ctx.createGain();
      lfoGain.gain.setValueAtTime(lfoDepth, now);
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      lfo.start(now);
      if (offlineDurationSec) lfo.stop(now + offlineDurationSec);
      nodes.push(lfo, lfoGain);
    }

    return { src, filter, gain: g };
  };

  if (biomeId === 'south_shore_bay') {
    addLoopNoise('pink', 'lowpass', 620, 0.7, 0.24, 0.14, 240);
    addLoopNoise('brown', 'lowpass', 240, 0.6, 0.14, 0.09, 80);

    if (offlineDurationSec) {
      for (let t = 2.2; t < offlineDurationSec - 1; t += 4.5 + rng.next() * 4.5) {
        scheduleGullOrBird(ctx, sessionGain, t, 'gull', rng, nodes);
      }
    } else {
      const loopGull = () => {
        if (stopped) return;
        scheduleGullOrBird(ctx, sessionGain, ctx.currentTime + 0.05, 'gull', rng, nodes);
        timers.push(setTimeout(loopGull, 3800 + rng.next() * 5200));
      };
      timers.push(setTimeout(loopGull, 1800 + rng.next() * 2400));
    }
  } else if (biomeId === 'north_shore_gold_coast') {
    addLoopNoise('pink', 'bandpass', 520, 1.4, 0.24, 0.11, 210);
    addLoopNoise('brown', 'lowpass', 200, 0.7, 0.18, 0.07, 65);
  } else if (biomeId === 'east_end_montauk') {
    const swell = addLoopNoise('brown', 'lowpass', 360, 0.8, 0.34, 0.13, 220);
    addLoopNoise('pink', 'bandpass', 1450, 0.7, 0.13, 0.13, 620);
    const ampLfo = ctx.createOscillator();
    ampLfo.frequency.setValueAtTime(0.13, now);
    const ampDepth = ctx.createGain();
    ampDepth.gain.setValueAtTime(0.12, now);
    ampLfo.connect(ampDepth);
    ampDepth.connect(swell.gain.gain);
    ampLfo.start(now);
    if (offlineDurationSec) ampLfo.stop(now + offlineDurationSec);
    nodes.push(ampLfo, ampDepth);
  } else if (biomeId === 'north_fork_pastoral') {
    addLoopNoise('pink', 'lowpass', 480, 0.7, 0.15, 0.12, 160);
    const cicada = addLoopNoise('white', 'bandpass', 4650, 5.5, 0.048, 0.45, 380);
    const pulseLfo = ctx.createOscillator();
    pulseLfo.frequency.setValueAtTime(4.2, now);
    const pulseDepth = ctx.createGain();
    pulseDepth.gain.setValueAtTime(0.026, now);
    pulseLfo.connect(pulseDepth);
    pulseDepth.connect(cicada.gain.gain);
    pulseLfo.start(now);
    if (offlineDurationSec) pulseLfo.stop(now + offlineDurationSec);
    nodes.push(pulseLfo, pulseDepth);
  } else if (biomeId === 'mid_island_hub') {
    const hum = ctx.createOscillator();
    hum.type = 'sawtooth';
    hum.frequency.setValueAtTime(62, now);
    const humLpf = ctx.createBiquadFilter();
    humLpf.type = 'lowpass';
    humLpf.frequency.setValueAtTime(165, now);
    const humGain = ctx.createGain();
    humGain.gain.setValueAtTime(0.085, now);
    hum.connect(humLpf);
    humLpf.connect(humGain);
    humGain.connect(sessionGain);
    hum.start(now);
    if (offlineDurationSec) hum.stop(now + offlineDurationSec);
    nodes.push(hum, humLpf, humGain);

    const rail = addLoopNoise('pink', 'bandpass', 780, 1.8, 0.11, 1.85, 220);
    const clackLfo = ctx.createOscillator();
    clackLfo.type = 'square';
    clackLfo.frequency.setValueAtTime(1.9, now);
    const clackDepth = ctx.createGain();
    clackDepth.gain.setValueAtTime(0.042, now);
    clackLfo.connect(clackDepth);
    clackDepth.connect(rail.gain.gain);
    clackLfo.start(now);
    if (offlineDurationSec) clackLfo.stop(now + offlineDurationSec);
    nodes.push(clackLfo, clackDepth);
  } else if (biomeId === 'barrier_beach') {
    addLoopNoise('brown', 'lowpass', 320, 0.7, 0.28, 0.16, 175);
    addLoopNoise('pink', 'bandpass', 1200, 0.8, 0.11, 0.16, 480);
  } else if (biomeId === 'beach_overworld') {
    const isCalmSound = CALM_SOUND_BEACH_IDS.has(station.id);
    const rate = isCalmSound ? 0.18 : 0.11;
    const swell = addLoopNoise(
      'brown',
      'lowpass',
      isCalmSound ? 280 : 410,
      0.8,
      isCalmSound ? 0.24 : 0.38,
      rate,
      isCalmSound ? 120 : 250
    );
    addLoopNoise(
      'pink',
      'bandpass',
      isCalmSound ? 980 : 1650,
      0.7,
      isCalmSound ? 0.09 : 0.16,
      rate,
      isCalmSound ? 320 : 720
    );
    const ampLfo = ctx.createOscillator();
    ampLfo.frequency.setValueAtTime(rate, now);
    const ampDepth = ctx.createGain();
    ampDepth.gain.setValueAtTime(isCalmSound ? 0.07 : 0.14, now);
    ampLfo.connect(ampDepth);
    ampDepth.connect(swell.gain.gain);
    ampLfo.start(now);
    if (offlineDurationSec) ampLfo.stop(now + offlineDurationSec);
    nodes.push(ampLfo, ampDepth);
  } else if (biomeId === 'farm_harvest') {
    addLoopNoise('pink', 'lowpass', 560, 0.8, 0.19, 0.13, 210);
    if (offlineDurationSec) {
      for (let t = 1.6; t < offlineDurationSec - 1; t += 2.8 + rng.next() * 3.4) {
        scheduleGullOrBird(ctx, sessionGain, t, 'bird', rng, nodes);
      }
    } else {
      const loopBird = () => {
        if (stopped) return;
        scheduleGullOrBird(ctx, sessionGain, ctx.currentTime + 0.04, 'bird', rng, nodes);
        timers.push(setTimeout(loopBird, 2400 + rng.next() * 3800));
      };
      timers.push(setTimeout(loopBird, 1200 + rng.next() * 1800));
    }
  } else {
    addLoopNoise('pink', 'bandpass', 420, 4.2, 0.22, 0.08, 220);
    addLoopNoise('brown', 'bandpass', 240, 3.5, 0.24, 0.06, 110);
    addLoopNoise('white', 'bandpass', 1180, 6.5, 0.04, 0.09, 340);
  }

  return {
    stop() {
      if (stopped) return;
      stopped = true;
      timers.forEach((t) => clearTimeout(t));
      timers.length = 0;

      try {
        const tNow = ctx.currentTime;
        sessionGain.gain.cancelScheduledValues(tNow);
        sessionGain.gain.setValueAtTime(Math.max(0.0001, sessionGain.gain.value), tNow);
        sessionGain.gain.exponentialRampToValueAtTime(0.0001, tNow + 0.025);
      } catch {
        // Ignore
      }

      setTimeout(() => {
        for (const node of nodes) {
          try {
            if (typeof node.stop === 'function') node.stop();
          } catch {
            // Already stopped
          }
          try {
            if (typeof node.disconnect === 'function') node.disconnect();
          } catch {
            // Already disconnected
          }
        }
        nodes.length = 0;
      }, 35);
    },
  };
}
