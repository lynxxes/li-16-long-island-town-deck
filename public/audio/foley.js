/**
 * LI-16 Procedural Environmental Foley Synthesizer (Zero Assets)
 *
 * Works identically in both live AudioContext and OfflineAudioContext (WAV export),
 * with strict node tracking for instant, click-free disposal on station switches.
 */

import { getNoiseBuffer } from './instruments.js';
import { createTownRng } from './prng.js';

const CALM_SOUND_BEACH_IDS = new Set([
  'sunken-meadow-state-park',
  'orient-beach-state-park',
  'crab-meadow-beach',
]);

function scheduleGullOrBird(ctx, dest, time, kind, rng, nodes) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const panner = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
  if (panner) {
    panner.pan.setValueAtTime(rng.next() * 1.4 - 0.7, time);
  }

  if (kind === 'gull') {
    // Distant coastal gull cry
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
    // Cheerful meadow songbird chirp (2-note FM trill)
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
 * Starts procedural foley for a station's biome.
 * @param {BaseAudioContext} ctx
 * @param {AudioNode} dest
 * @param {object} station
 * @param {number} seedNumber
 * @param {number|null} offlineDurationSec - If set, schedules deterministic events across duration for OfflineAudioContext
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
    // Gentle bay breeze + distant gulls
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
    // Soft harbor wind through wooded bluffs
    addLoopNoise('pink', 'bandpass', 520, 1.4, 0.24, 0.11, 210);
    addLoopNoise('brown', 'lowpass', 200, 0.7, 0.18, 0.07, 65);
  } else if (biomeId === 'east_end_montauk') {
    // Rolling Atlantic surf
    const swell = addLoopNoise('brown', 'lowpass', 360, 0.8, 0.34, 0.13, 220);
    addLoopNoise('pink', 'bandpass', 1450, 0.7, 0.13, 0.13, 620);
    // Amplitude tide LFO on swell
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
    // Warm sunlit breeze + pulsed summer cicadas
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
    // Faint rhythmic LIRR commuter rail hum + distant rail clack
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

    // Subtle rhythmic rail motion hiss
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
    // Steady boardwalk ocean waves
    addLoopNoise('brown', 'lowpass', 320, 0.7, 0.28, 0.16, 175);
    addLoopNoise('pink', 'bandpass', 1200, 0.8, 0.11, 0.16, 480);
  } else if (biomeId === 'beach_overworld') {
    // Heavy Atlantic surf OR calm Long Island Sound waves depending on location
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
    // Gentle meadow wind + cheerful songbird chirps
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
    // landmark_sanctuary: Resonant mystical shrine/dungeon wind ambience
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
      }, 32);
    },
  };
}
