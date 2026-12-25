/**
 * LI-16 Deterministic 32-Bar 6-Channel GBA Orchestral + Town DNA Composer
 *
 * Generates a full 32-bar structured JRPG soundtrack:
 *   - Bars 0–7:   A-Section (immediate Beat-1 Hero Lead hook + full groove + Bar 4 & 8 fills)
 *   - Bars 8–15:  A' Variation (adds sparkling Ch 2 Counter-Melody Bells/PSG/Chimes + Bar 12 & 16 fills)
 *   - Bars 16–23: B-Section / Bridge (relative minor or bVI-bVII-I emotional lift + Bar 20 & 24 fills)
 *   - Bars 24–31: Climax Return (full 6-channel orchestral tutti + Bar 32 turnaround fill)
 *
 * Town DNA (`era`, `trait`, `signatureSfx`) dynamically shapes meter (`3/4`, `6/8`, `4/4`),
 * scale/mode (Natural Minor / Dorian / Lydian / Major), harmonic extensions (9ths/11ths/sus4/bVI-bVII),
 * counterpoint density, 16th-note propulsion, instrumentation, and signature landmark SFX cues.
 */

import { BIOMES } from '../data/biomes.js';
import { resolveTownDna } from '../data/townDna.js';
import { createTownRng } from './prng.js';

const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  naturalMinor: [0, 2, 3, 5, 7, 8, 10],
  harmonicMinor: [0, 2, 3, 5, 7, 8, 11],
};

// Rich 8-bar JRPG progressions (scale degrees 0..6; special strings 'bVI', 'bVII', 'Vsus4')
const PROGRESSIONS = {
  south_shore_bay: {
    A: [
      [0, 5, 1, 4, 0, 5, 3, 'Vsus4'],
      [3, 2, 1, 4, 0, 5, 1, 4],
    ],
    B: [
      [5, 3, 4, 2, 1, 4, 'bVI', 'bVII'],
      [3, 4, 2, 5, 1, 4, 3, 'Vsus4'],
    ],
  },
  north_shore_gold_coast: {
    A: [
      [0, 4, 5, 2, 3, 0, 1, 4],
      [0, 1, 2, 5, 3, 4, 0, 'Vsus4'],
    ],
    B: [
      [5, 2, 3, 0, 1, 5, 3, 4],
      [3, 4, 5, 2, 3, 0, 'bVI', 'bVII'],
    ],
  },
  east_end_montauk: {
    A: [
      [0, 1, 0, 4, 3, 0, 1, 'Vsus4'],
      [0, 4, 5, 3, 0, 1, 'bVI', 'bVII'],
    ],
    B: [
      [5, 3, 4, 0, 3, 4, 'bVI', 'bVII'],
    ],
  },
  north_fork_pastoral: {
    A: [
      [0, 3, 4, 0, 5, 1, 3, 4],
      [0, 4, 5, 3, 0, 3, 1, 'Vsus4'],
    ],
    B: [
      [5, 3, 0, 4, 3, 2, 1, 4],
    ],
  },
  mid_island_hub: {
    A: [
      [3, 4, 2, 5, 1, 4, 0, 'Vsus4'], // Iconic Royal Road IV -> V -> iii -> vi
      [1, 4, 0, 5, 3, 4, 2, 4],
    ],
    B: [
      [3, 2, 1, 0, 3, 4, 'bVI', 'bVII'],
    ],
  },
  barrier_beach: {
    A: [
      [0, 5, 3, 4, 0, 2, 3, 'Vsus4'],
      [3, 4, 0, 5, 1, 4, 3, 4],
    ],
    B: [
      [5, 3, 0, 4, 1, 3, 'bVI', 'bVII'],
    ],
  },
  beach_overworld: {
    A: [
      [0, 1, 3, 4, 0, 5, 'bVI', 'bVII'],
      [0, 4, 1, 3, 0, 5, 1, 'Vsus4'],
    ],
    B: [
      [5, 3, 4, 2, 3, 0, 'bVI', 'bVII'],
    ],
  },
  farm_harvest: {
    A: [
      [0, 3, 0, 4, 5, 3, 1, 4],
      [0, 5, 3, 4, 1, 4, 0, 'Vsus4'],
    ],
    B: [
      [3, 4, 2, 5, 3, 0, 1, 4],
    ],
  },
  landmark_sanctuary: {
    A: [
      [0, 5, 6, 0, 0, 3, 5, 4],
      [0, 3, 6, 4, 0, 5, 3, 4],
    ],
    B: [
      [3, 0, 5, 4, 6, 3, 1, 4],
    ],
  },
};

function scaleNote(rootMidi, scale, degree, octaveOffset = 0) {
  const len = scale.length;
  const norm = ((degree % len) + len) % len;
  const octShift = Math.floor(degree / len) + octaveOffset;
  return rootMidi + scale[norm] + octShift * 12;
}

function getChordRootMidi(rootMidi, scale, degToken, octaveOffset = -2) {
  if (degToken === 'bVI') return rootMidi + 8 + octaveOffset * 12;
  if (degToken === 'bVII') return rootMidi + 10 + octaveOffset * 12;
  if (degToken === 'Vsus4') return scaleNote(rootMidi, scale, 4, octaveOffset);
  return scaleNote(rootMidi, scale, degToken, octaveOffset);
}

function buildVoicing(rootMidi, scale, degToken, { isMinorMode, isJazz, isTurnaround }) {
  // Handle heroic chromatic JRPG borrow chords (bVI maj7 -> bVII add9 -> I)
  if (degToken === 'bVI') {
    const r = rootMidi + 8 - 12;
    return [r, r + 4, r + 7, r + 11, r + 14]
      .map((n) => (n > 74 ? n - 12 : n < 50 ? n + 12 : n))
      .sort((a, b) => a - b)
      .slice(0, 4);
  }
  if (degToken === 'bVII') {
    const r = rootMidi + 10 - 12;
    return [r, r + 4, r + 7, r + 10, r + 14]
      .map((n) => (n > 74 ? n - 12 : n < 50 ? n + 12 : n))
      .sort((a, b) => a - b)
      .slice(0, 4);
  }
  if (degToken === 'Vsus4') {
    const r = scaleNote(rootMidi, scale, 4, -1);
    const sus4 = r + 5;
    const fifth = r + 7;
    const seventh = r + 10;
    const ninth = r + 14;
    return [r + 12, sus4 + 12, fifth + 12, seventh, ninth]
      .map((n) => (n > 74 ? n - 12 : n < 50 ? n + 12 : n))
      .sort((a, b) => a - b)
      .slice(0, 4);
  }

  const deg = Number(degToken) || 0;
  const root = scaleNote(rootMidi, scale, deg, -1);
  const third = scaleNote(rootMidi, scale, deg + 2, 0);
  const fifth = scaleNote(rootMidi, scale, deg + 4, 0);
  const seventh = scaleNote(rootMidi, scale, deg + 6, 0);
  const ninth = scaleNote(rootMidi, scale, deg + 8, 0);
  const eleventh = scaleNote(rootMidi, scale, deg + 10, 0);

  if (isTurnaround && deg === 4 && isMinorMode) {
    // Tense harmonic minor V7(b9) turnaround
    return [root + 12, root + 16, root + 19, root + 22, root + 13]
      .map((n) => (n > 74 ? n - 12 : n < 50 ? n + 12 : n))
      .sort((a, b) => a - b)
      .slice(0, 4);
  }

  // Nightlife/Arts trait adds lush jazz 9th/11th voicings!
  const raw = isJazz ? [root + 12, third, seventh, ninth, eleventh] : [root + 12, third, fifth, seventh, ninth];
  const unique = [];
  for (const n of raw) {
    let x = n;
    while (x > 75) x -= 12;
    while (x < 49) x += 12;
    if (!unique.includes(x)) unique.push(x);
  }
  return unique.sort((a, b) => a - b).slice(0, isJazz ? 5 : 4);
}

/**
 * Applies Town DNA (`era` + `trait`) to select meter, scale, BPM nuance, swing,
 * and exact 6-channel instrument assignments.
 */
function resolveOrchestration(biome, dna, rng) {
  const inst = { ...biome.instruments };
  let stepsPerBar = 16;
  let meterLabel = '4/4';
  let scaleType = biome.scaleType || 'major';
  let swing = biome.swing;
  let drumBoost = 1.0;
  let arpSixteenths = false;
  let counterpointMode = false;
  let chromaticEerie = false;
  let jazzVoicings = false;
  let eraBpmShift = 0;

  // --- 1. ERA CONTROLS FORM, METER & CORE TIMBRE ---
  if (dna.era === 'colonial_1600s') {
    stepsPerBar = 12; // Authentic 3/4 or 6/8 colonial meter!
    meterLabel = rng.chance(0.55) ? '3/4' : '6/8';
    inst.arp = rng.chance(0.65) ? 'harpsichord' : 'harp';
    inst.lead = rng.chance(0.55) ? 'oboe' : 'pan_flute';
    inst.bridgeLead = inst.lead === 'oboe' ? 'pan_flute' : 'oboe';
    inst.chords = 'strings';
    inst.bass = 'pizzicatoBass';
    inst.drums = 'folk';
    inst.fillStyle = 'timpani_roll';
    swing = 0.04;
    eraBpmShift = -4;
  } else if (dna.era === 'maritime_1800s') {
    const use68 = rng.chance(0.5);
    stepsPerBar = use68 ? 12 : 16;
    meterLabel = use68 ? '6/8' : '4/4';
    if (biome.id !== 'east_end_montauk' && biome.id !== 'beach_overworld') {
      inst.lead = rng.chance(0.55) ? 'pan_flute' : 'oboe';
    }
    inst.counter = 'gba_bells'; // Bright nautical glockenspiel counter-melody
    inst.bass = 'woodBass'; // Walking nautical bass
    inst.drums = use68 ? 'shanty68' : inst.drums;
    swing = use68 ? 0.06 : Math.max(0.08, swing);
  } else if (dna.era === 'gilded_age') {
    stepsPerBar = 16;
    meterLabel = '4/4';
    inst.chords = 'strings'; // Sweeping GBA string ensemble
    inst.counter = 'gba_bells'; // Crystalline celesta bells
    inst.lead = 'french_horn'; // Regal French horn swells
    inst.bridgeLead = 'oboe';
    inst.arp = 'harp';
    if (scaleType === 'major') scaleType = 'lydian'; // Rich Maj7 / Lydian Gold Coast radiance
    swing = 0.05;
  } else if (dna.era === 'midcentury_boom') {
    stepsPerBar = 16;
    meterLabel = '4/4';
    inst.chords = 'rhodes'; // Warm Rhodes electric piano
    inst.bass = 'woodBass'; // Upbeat 1950s-80s walking bass
    if (biome.id !== 'barrier_beach' && biome.id !== 'beach_overworld') {
      inst.lead = rng.chance(0.55) ? 'hoenn_trumpet' : 'pan_flute';
    }
    inst.drums = 'backbeat'; // Punchy mid-century backbeat snare
    swing = Math.max(0.14, swing);
    eraBpmShift = +2;
  } else if (dna.era === 'modern_hub') {
    stepsPerBar = 16;
    meterLabel = '4/4';
    inst.bass = 'funkBass'; // Syncopated city-pop/funk bass
    inst.drums = 'citypop'; // Tight 16th hi-hat groove
    inst.counter = 'gba_psg'; // Bright 25% PSG pulse counter-melodies
    inst.lead = 'brass_stab';
    inst.bridgeLead = 'gba_psg';
    inst.chords = 'brass_rhodes';
    eraBpmShift = +4;
  }

  // --- 2. TRAIT CONTROLS SCALE, HARMONY & ENERGY ---
  if (dna.trait === 'folklore_eerie') {
    scaleType = rng.chance(0.55) ? 'dorian' : 'naturalMinor';
    chromaticEerie = true;
    inst.counter = 'gba_chimes'; // Resonant tubular chimes!
    inst.chords = 'choral';
    inst.lead = 'oboe';
    inst.bridgeLead = 'gba_chimes';
    inst.arp = 'harp';
    inst.fillStyle = 'timpani_swell';
    eraBpmShift -= 4;
  } else if (dna.trait === 'nightlife_arts') {
    jazzVoicings = true;
    swing = Math.min(0.28, swing + 0.07);
    drumBoost = 1.14; // Louder swing drums!
    if (stepsPerBar === 16 && dna.era !== 'modern_hub') {
      inst.chords = 'rhodes';
    }
  } else if (dna.trait === 'aviation_rail') {
    arpSixteenths = true; // Driving 16th-note arpeggio propulsion!
    inst.lead = 'hoenn_trumpet'; // Heroic Hoenn-style trumpet fanfares!
    inst.bridgeLead = 'french_horn';
    inst.fillStyle = 'march_fill';
    eraBpmShift += 4;
  } else if (dna.trait === 'academic_historic') {
    counterpointMode = true; // Crisp baroque two-voice counterpoint between Oboe and Bells!
    inst.lead = 'oboe';
    inst.counter = 'gba_bells';
    if (inst.arp !== 'harpsichord') inst.arp = 'harpsichord';
  } else if (dna.trait === 'surf_boardwalk') {
    if (biome.id === 'beach_overworld' || biome.id === 'east_end_montauk') {
      inst.lead = 'hoenn_trumpet';
      inst.counter = 'gba_bells';
    }
    drumBoost = 1.08;
  } else if (dna.trait === 'vineyard_farm') {
    if (dna.era !== 'colonial_1600s') {
      inst.lead = 'marimba';
      inst.arp = 'guitar';
      inst.counter = 'gba_bells';
    }
  }

  return {
    inst,
    stepsPerBar,
    meterLabel,
    scaleType,
    swing,
    drumBoost,
    arpSixteenths,
    counterpointMode,
    chromaticEerie,
    jazzVoicings,
    eraBpmShift,
  };
}

/**
 * Generates an 8-bar melodic Hero Lead motif (works cleanly in 12-step 3/4-6/8 AND 16-step 4/4).
 */
function generateHeroSection(rng, chordTokens, scale, rootMidi, section, stepsPerBar, opts) {
  const events = [];
  const isTriple = stepsPerBar === 12;
  const isBridge = section === 'B';
  const isClimax = section === 'CLIMAX';
  const octOffset = isBridge || isClimax ? 1 : 0;

  let templates;
  if (isTriple) {
    // 2-bar = 24 steps (3/4 waltz / 6/8 jig phrasing)
    templates = [
      [0, 3, 6, 9, 12, 16, 18, 21],
      [0, 2, 4, 6, 10, 12, 14, 18, 20],
      [0, 4, 6, 8, 12, 15, 18, 22],
    ];
  } else if (opts.jazzVoicings) {
    // Syncopated jazz/nightlife phrasing (2 bars = 32 steps)
    templates = [
      [0, 3, 6, 10, 14, 16, 19, 22, 26, 29],
      [0, 2, 6, 8, 11, 14, 16, 18, 22, 26, 30],
    ];
  } else if (opts.chromaticEerie) {
    // Mysterious sanctuary phrasing with expressive space for chimes
    templates = [
      [0, 4, 6, 10, 16, 20, 24, 28],
      [0, 3, 6, 8, 12, 16, 22, 26],
    ];
  } else {
    // Classic singable GBA JRPG overworld / town phrasing (Hoenn / Golden Sun)
    templates = [
      [0, 2, 4, 8, 10, 12, 16, 18, 22, 24, 28],
      [0, 4, 6, 8, 12, 14, 16, 20, 24, 26],
      [0, 3, 6, 8, 12, 16, 19, 22, 24, 28],
    ];
  }

  const baseRhythm = rng.pick(templates);
  const twoBarSteps = stepsPerBar * 2;
  const motifOffsets = baseRhythm.map((_, idx) => {
    if (idx === 0) return rng.pick([2, 4, 0]); // Beat-1 strong chord tone!
    if (idx === baseRhythm.length - 1) return rng.pick([0, 2, 4]);
    return rng.pick([-2, -1, 0, 1, 2, 3, 4]);
  });

  let currentDeg = (typeof chordTokens[0] === 'number' ? chordTokens[0] : 0) + motifOffsets[0];

  for (let pair = 0; pair < 4; pair++) {
    const baseBar = pair * 2;
    const isFinalPair = pair === 3;

    for (let i = 0; i < baseRhythm.length; i++) {
      const localStep = baseRhythm[i];
      const step = baseBar * stepsPerBar + localStep;
      const barIdx = Math.floor(step / stepsPerBar);
      const token = chordTokens[barIdx];
      const chordDeg = token === 'bVI' ? 5 : token === 'bVII' ? 6 : token === 'Vsus4' ? 4 : Number(token) || 0;

      // Beat-1 Hook Rule: ALWAYS sound cleanly on step 0 of every section!
      if (step !== 0 && !isFinalPair && rng.chance(0.1)) continue;

      const nextLocal = i + 1 < baseRhythm.length ? baseRhythm[i + 1] : twoBarSteps;
      const gap = Math.max(1, nextLocal - localStep);
      const durSteps = Math.max(1, Math.min(8, gap - (gap > 2 && rng.chance(0.28) ? 1 : 0)));

      let targetDeg;
      if (localStep === 0) {
        targetDeg = chordDeg + (pair % 2 === 0 ? motifOffsets[0] : rng.pick([4, 2, 6, 0]));
      } else {
        const lift = pair === 2 ? 1 : pair === 3 ? 2 : 0;
        const desired = chordDeg + motifOffsets[i] + lift;
        const diff = desired - currentDeg;
        targetDeg = Math.abs(diff) > 4 ? currentDeg + Math.sign(diff) * rng.int(1, 3) : desired;
      }

      if (isBridge && barIdx === 7 && localStep >= stepsPerBar + Math.floor(stepsPerBar / 2)) {
        targetDeg = chordDeg + (i === baseRhythm.length - 1 ? 2 : 4);
      }

      while (targetDeg > 11) targetDeg -= 7;
      while (targetDeg < -2) targetDeg += 7;
      currentDeg = targetDeg;

      let midi = scaleNote(rootMidi, scale, targetDeg, octOffset);

      // Subtle chromatic tension note for folklore_eerie (flat-2 or tritone neighbor on weak beat)
      if (opts.chromaticEerie && localStep % 4 === 2 && rng.chance(0.22)) {
        midi += rng.chance(0.5) ? -1 : 1;
      }

      // Slightly higher velocity on Beat 1 & Climax
      const baseVel = localStep % stepsPerBar === 0 ? 0.62 : localStep % 4 === 0 ? 0.54 : 0.46;
      const vel = isClimax ? Math.min(0.72, baseVel * 1.1) : baseVel;

      events.push({ step, midi, durSteps, vel, voiceOverride: isBridge ? 'bridge' : 'main' });
    }
  }

  return events;
}

/**
 * Channel 2: Generates Call-and-Response Counter-Melody (GBA Bells / Glockenspiel / PSG / Chimes)
 * answering rests in the Hero Lead & adding baroque counterpoint or sparkling upper harmonies!
 */
function generateCounterMelody(rng, leadEvents, chordTokens, scale, rootMidi, section, stepsPerBar, opts) {
  const events = [];
  const sectionSteps = stepsPerBar * 8;
  const leadMap = new Map(leadEvents.map((e) => [e.step, e]));

  for (let bar = 0; bar < 8; bar++) {
    const baseStep = bar * stepsPerBar;
    const token = chordTokens[bar];
    const chordDeg = token === 'bVI' ? 5 : token === 'bVII' ? 6 : token === 'Vsus4' ? 4 : Number(token) || 0;

    // Academic Historic: crisp baroque two-voice contrary-motion counterpoint across all sections!
    if (opts.counterpointMode) {
      const stride = 2; // 8th-note baroque counterpoint
      for (let off = 0; off < stepsPerBar; off += stride) {
        const s = baseStep + off;
        // Skip half the steps in Section A so A' and Climax blossom!
        if (section === 'A' && off % 4 !== 2) continue;
        const leadHere = leadMap.get(s);
        const degOffset = leadHere ? 2 : (off / 2) % 2 === 0 ? 4 : 2;
        const midi = scaleNote(rootMidi, scale, chordDeg + degOffset, section === 'A' ? 0 : 1);
        events.push({
          step: s,
          midi: Math.min(88, Math.max(62, midi)),
          durSteps: 2,
          vel: section === 'CLIMAX' ? 0.44 : 0.36,
        });
      }
      continue;
    }

    // Section A: tasteful sparse bell accents on bar downbeats (bars 2, 4, 6) so A' feels like an exciting lift
    if (section === 'A') {
      if (bar % 2 === 1) {
        const callStep = baseStep + Math.floor(stepsPerBar * 0.5);
        const midi = scaleNote(rootMidi, scale, chordDeg + 4, 1);
        events.push({ step: callStep, midi, durSteps: 3, vel: 0.32 });
        if (callStep + 2 < sectionSteps) {
          events.push({ step: callStep + 2, midi: scaleNote(rootMidi, scale, chordDeg + 6, 1), durSteps: 3, vel: 0.36 });
        }
      }
      continue;
    }

    // Sections A', B, and CLIMAX: full Call-and-Response sparkle answering Hero Lead rests!
    for (let off = 0; off < stepsPerBar; off += 2) {
      const s = baseStep + off;
      const leadActive = leadMap.has(s) || leadMap.has(s - 1);

      if (!leadActive) {
        // Fill rests with ascending/descending 2-note or 3-note crystalline bell / PSG response!
        if (off >= Math.floor(stepsPerBar * 0.5) || rng.chance(0.45)) {
          const deg = chordDeg + rng.pick([2, 4, 6, 7]);
          const midi = scaleNote(rootMidi, scale, deg, 1);
          events.push({
            step: s,
            midi: Math.min(91, midi),
            durSteps: 2,
            vel: section === 'CLIMAX' ? 0.45 : 0.38,
          });
        }
      } else if (section === 'CLIMAX' && off % 4 === 0) {
        // Harmonize hero lead a 3rd or 6th above on strong beats during Climax!
        const leadEv = leadMap.get(s);
        if (leadEv) {
          const harmMidi = Math.min(93, leadEv.midi + (rng.chance(0.5) ? 4 : 7));
          events.push({
            step: s,
            midi: harmMidi,
            durSteps: Math.min(4, leadEv.durSteps),
            vel: 0.36,
          });
        }
      }
    }
  }

  return events;
}

/**
 * Channel 6: Builds biome/era drum pattern + dynamic 1-bar transition fills (Bars 4, 8, 12, 16, 20, 24, 32)
 * with pitched GBA Timpani tuned directly to the bar's musical root & dominant!
 */
function buildDrumGroove(drumStyle, fillStyle, stepsPerBar, drumBoost, rng) {
  const isTriple = stepsPerBar === 12;
  const pattern = Array.from({ length: stepsPerBar }, () => []);
  const boost = (v) => Math.min(1.0, v * drumBoost);

  if (isTriple) {
    // 3/4 Colonial Folk or 6/8 Maritime Shanty groove (12 sixteenth-note steps)
    if (drumStyle === 'shanty68') {
      // Brisk 6/8 jig/shanty: kick on 0 & 6, snare/rim on 6 & 10, hats/shaker on every 8th
      pattern[0].push({ piece: 'kick', vel: boost(0.82) });
      pattern[6].push({ piece: 'snare', vel: boost(0.70) });
      pattern[10].push({ piece: 'kick', vel: boost(0.62) });
      for (let s = 0; s < 12; s += 2) {
        pattern[s].push({ piece: s % 6 === 0 ? 'hat' : 'shaker', vel: boost(s % 6 === 0 ? 0.54 : 0.42) });
      }
    } else {
      // Colonial 1600s 3/4 folk timpani + frame-drum rim/shaker
      pattern[0].push({ piece: 'timpani', vel: boost(0.76), pitchRole: 'root' });
      pattern[0].push({ piece: 'kick', vel: boost(0.58) });
      pattern[4].push({ piece: 'rim', vel: boost(0.64) });
      pattern[8].push({ piece: 'rim', vel: boost(0.56) });
      for (let s = 0; s < 12; s += 2) {
        pattern[s].push({ piece: 'shaker', vel: boost(s === 0 ? 0.52 : 0.36) });
      }
    }
  } else if (drumStyle === 'lofi') {
    // Warm boom-bap GBA groove (South Shore Bay)
    [0, 7, 10].forEach((s) => pattern[s].push({ piece: 'kick', vel: boost(s === 0 ? 0.84 : 0.68) }));
    [4, 12].forEach((s) => pattern[s].push({ piece: 'snare', vel: boost(0.76) }));
    for (let s = 0; s < 16; s += 2) {
      pattern[s].push({ piece: s === 14 ? 'openHat' : 'hat', vel: boost(s % 4 === 0 ? 0.52 : 0.38) });
    }
    if (rng.chance(0.5)) pattern[15].push({ piece: 'rim', vel: boost(0.42) });
  } else if (drumStyle === 'baroque') {
    // Crisp FFTA baroque percussion
    [0, 6, 8].forEach((s) => pattern[s].push({ piece: 'kick', vel: boost(0.76) }));
    [4, 12].forEach((s) => pattern[s].push({ piece: 'snare', vel: boost(0.66) }));
    [4, 12].forEach((s) => pattern[s].push({ piece: 'rim', vel: boost(0.52) }));
    for (let s = 0; s < 16; s += 2) {
      pattern[s].push({ piece: 'hat', vel: boost(s % 4 === 0 ? 0.48 : 0.34) });
    }
  } else if (drumStyle === 'overworld') {
    // Hoenn adventurous overworld pulse + timpani accents
    [0, 6, 10].forEach((s) => pattern[s].push({ piece: 'kick', vel: boost(0.84) }));
    [4, 12].forEach((s) => pattern[s].push({ piece: 'marchSnare', vel: boost(0.76) }));
    pattern[0].push({ piece: 'timpani', vel: boost(0.54), pitchRole: 'root' });
    for (let s = 0; s < 16; s += 2) {
      pattern[s].push({ piece: s % 4 === 2 ? 'shaker' : 'hat', vel: boost(0.46) });
    }
  } else if (drumStyle === 'village' || drumStyle === 'harvest') {
    // Golden Sun upbeat village groove
    [0, 6, 8, 14].forEach((s) => pattern[s].push({ piece: 'kick', vel: boost(s === 0 || s === 8 ? 0.78 : 0.6) }));
    [4, 12].forEach((s) => pattern[s].push({ piece: 'snare', vel: boost(0.62) }));
    [4, 12].forEach((s) => pattern[s].push({ piece: 'rim', vel: boost(0.54) }));
    for (let s = 0; s < 16; s += 2) {
      pattern[s].push({ piece: 'shaker', vel: boost(s % 4 === 0 ? 0.56 : 0.38) });
    }
  } else if (drumStyle === 'citypop') {
    // Tight 16th hi-hat City-Pop / Modern Hub pocket
    [0, 3, 8, 10].forEach((s) => pattern[s].push({ piece: 'kick', vel: boost(s === 0 ? 0.88 : 0.72) }));
    [4, 12].forEach((s) => pattern[s].push({ piece: 'snare', vel: boost(0.82) }));
    for (let s = 0; s < 16; s++) {
      if (s % 2 === 0 || s === 7 || s === 11 || s === 15) {
        pattern[s].push({ piece: s === 14 ? 'openHat' : 'hat', vel: boost(s % 4 === 0 ? 0.56 : 0.36) });
      }
    }
  } else if (drumStyle === 'backbeat') {
    // Mid-century nostalgic punchy backbeat
    [0, 6, 8, 10].forEach((s) => pattern[s].push({ piece: 'kick', vel: boost(s === 0 ? 0.84 : 0.66) }));
    [4, 12].forEach((s) => pattern[s].push({ piece: 'snare', vel: boost(0.84) }));
    for (let s = 0; s < 16; s += 2) {
      pattern[s].push({ piece: s === 10 ? 'openHat' : 'hat', vel: boost(s % 4 === 0 ? 0.52 : 0.36) });
    }
  } else if (drumStyle === 'overworldSnare') {
    // Driving adventurous coastal snare cadence
    [0, 6, 8, 11].forEach((s) => pattern[s].push({ piece: 'kick', vel: boost(0.84) }));
    [4, 12].forEach((s) => pattern[s].push({ piece: 'marchSnare', vel: boost(0.82) }));
    [7, 9, 15].forEach((s) => pattern[s].push({ piece: 'marchSnare', vel: boost(0.42) }));
    for (let s = 0; s < 16; s += 2) {
      pattern[s].push({ piece: 'hat', vel: boost(0.46) });
    }
  } else if (drumStyle === 'sanctuary') {
    // Deep dramatic sanctuary timpani + crisp ceremonial rim/shaker
    pattern[0].push({ piece: 'timpani', vel: boost(0.86), pitchRole: 'root' });
    pattern[10].push({ piece: 'timpani', vel: boost(0.68), pitchRole: 'fifth' });
    pattern[0].push({ piece: 'kick', vel: boost(0.62) });
    pattern[8].push({ piece: 'rim', vel: boost(0.56) });
    [4, 12].forEach((s) => pattern[s].push({ piece: 'shaker', vel: boost(0.44) }));
  } else {
    // beach / default
    [0, 6, 8, 14].forEach((s) => pattern[s].push({ piece: 'kick', vel: boost(0.8) }));
    [4, 12].forEach((s) => pattern[s].push({ piece: 'snare', vel: boost(0.74) }));
    for (let s = 0; s < 16; s += 2) {
      pattern[s].push({ piece: s === 10 ? 'openHat' : 'hat', vel: boost(0.48) });
    }
    [2, 10].forEach((s) => pattern[s].push({ piece: 'shaker', vel: boost(0.44) }));
  }

  // Helper to generate a +2 dB boosted 1-bar transition fill (Bars 4, 8, 16, 24, 32)
  function makeFillBar(isMajorSectionEnd) {
    const bar = pattern.map((arr) => arr.map((ev) => ({ ...ev })));
    const startFill = isTriple ? 6 : 8;

    if (fillStyle === 'timpani_swell' || fillStyle === 'timpani_roll') {
      // Dramatic pitched GBA Timpani crescendo roll!
      for (let s = startFill; s < stepsPerBar; s += 2) {
        const prog = (s - startFill) / Math.max(1, stepsPerBar - startFill);
        bar[s].push({
          piece: 'timpani',
          vel: boost(0.58 + prog * 0.34),
          pitchRole: s >= stepsPerBar - 4 ? 'fifth' : 'root',
          isFill: true,
        });
      }
      if (isMajorSectionEnd && stepsPerBar - 1 > startFill) {
        bar[stepsPerBar - 1].push({ piece: 'timpani', vel: boost(0.92), pitchRole: 'fifth', isFill: true });
      }
    } else if (fillStyle === 'march_fill' || fillStyle === 'funk_fill') {
      // High-energy Hoenn snare / funk transition fill!
      const piece = fillStyle === 'march_fill' ? 'marchSnare' : 'snare';
      const hits = isTriple ? [6, 8, 9, 10, 11] : isMajorSectionEnd ? [8, 10, 11, 12, 13, 14, 15] : [10, 12, 14, 15];
      hits.forEach((s, i) => {
        bar[s].push({ piece, vel: boost(0.56 + (i / hits.length) * 0.34), isFill: true });
      });
      bar[stepsPerBar - 2].push({ piece: 'kick', vel: boost(0.84), isFill: true });
    } else {
      // Classic snappy 16-bit snare + timpani/rim turnaround fill
      const hits = isTriple ? [8, 10, 11] : isMajorSectionEnd ? [10, 12, 13, 14, 15] : [12, 14, 15];
      hits.forEach((s, i) => {
        bar[s].push({
          piece: i === hits.length - 1 ? 'snare' : i % 2 === 0 ? 'snare' : 'rim',
          vel: boost(0.62 + (i / hits.length) * 0.28),
          isFill: true,
        });
      });
      if (isMajorSectionEnd) {
        bar[stepsPerBar - 4].push({ piece: 'timpani', vel: boost(0.74), pitchRole: 'fifth', isFill: true });
      }
    }
    return bar;
  }

  return {
    pattern,
    minorFill: makeFillBar(false),
    majorFill: makeFillBar(true),
  };
}

/**
 * Composes a complete deterministic 32-bar 6-channel GBA orchestral score for any Long Island station.
 */
export function composeTrack(station, seedNumber) {
  const biome = BIOMES[station.biome] || BIOMES.south_shore_bay;
  const dna = resolveTownDna(station);
  const rng = createTownRng(station.id, seedNumber);

  const orch = resolveOrchestration(biome, dna, rng);
  const { stepsPerBar, meterLabel, inst } = orch;

  // Deterministic key selection from biome's curated palette
  const keyIdx = rng.int(0, biome.keys.length - 1);
  let keyName = biome.keys[keyIdx];
  const rootMidi = biome.rootMidis[keyIdx];

  let scale = SCALES.major;
  let isMinorMode = false;
  if (orch.scaleType === 'lydian') {
    scale = SCALES.lydian;
    if (!keyName.includes('LYD')) keyName = `${keyName.split(' ')[0]} LYD`;
  } else if (orch.scaleType === 'dorian') {
    scale = SCALES.dorian;
    isMinorMode = true;
    keyName = `${keyName.split(' ')[0]} DOR`;
  } else if (orch.scaleType === 'naturalMinor') {
    scale = SCALES.naturalMinor;
    isMinorMode = true;
    keyName = `${keyName.split(' ')[0]} MIN`;
  } else if (orch.scaleType === 'sanctuary') {
    isMinorMode = true;
    scale = keyName.includes('HMIN') ? SCALES.harmonicMinor : SCALES.dorian;
  }

  // 32-Bar Chord Plan: A (8) -> A' (8) -> B Bridge (8) -> Climax Return (8)
  const progPool = PROGRESSIONS[biome.id] || PROGRESSIONS.south_shore_bay;
  const chordsA = rng.pick(progPool.A);
  const chordsAPrime = [...chordsA.slice(0, 6), chordsA[6], 'Vsus4']; // Subtle harmonic lift into Bridge
  const chordsB = rng.pick(progPool.B);
  const chordsClimax = [...chordsA.slice(0, 6), 'bVI', 'bVII']; // Heroic JRPG bVI -> bVII -> I climax turnaround!
  const allBarTokens = [...chordsA, ...chordsAPrime, ...chordsB, ...chordsClimax];

  const bpm = Math.max(
    78,
    Math.min(140, biome.baseBpm + (station.bpmOffset || 0) + orch.eraBpmShift + rng.int(-2, 2))
  );
  const totalBars = 32;
  const totalSteps = totalBars * stepsPerBar;

  const steps = Array.from({ length: totalSteps }, () => ({
    chords: [],  // Channel 4: Harmonic Bed (Strings / Rhodes / Choral) — micro-ducked
    bass: [],    // Channel 5: Active Melodic / Walking / Funk Bass
    arp: [],     // Channel 3: Rhythmic Arpeggiator (Harp / Guitar / Harpsichord / Pizzicato)
    lead: [],    // Channel 1: Hero Lead (Brass / Woodwind / Marimba / Steel Drum)
    counter: [], // Channel 2: Call-and-Response Counter-Melody (GBA Bells / Chimes / PSG / Flute)
    drums: [],   // Channel 6: Hot Dry Percussion & Pitched Timpani
    sfx: null,   // Town DNA Signature Landmark SFX (triggered every 8–12 bars on Foley bus)
  }));

  const arpPatterns = [
    [0, 1, 2, 3, 2, 1, 2, 3],
    [0, 2, 1, 3, 0, 2, 3, 2],
    [3, 2, 1, 0, 1, 2, 3, 2],
  ];
  const arpSeq = rng.pick(arpPatterns);

  // --- POPULATE CHANNELS 3, 4, 5 ACROSS ALL 32 BARS ---
  for (let bar = 0; bar < totalBars; bar++) {
    const baseStep = bar * stepsPerBar;
    const token = allBarTokens[bar];
    const nextToken = allBarTokens[(bar + 1) % totalBars];
    const isTurnaround = bar % 8 === 7;
    const isBridge = bar >= 16 && bar < 24;
    const isClimax = bar >= 24;

    const voicing = buildVoicing(rootMidi, scale, token, {
      isMinorMode,
      isJazz: orch.jazzVoicings,
      isTurnaround,
    });

    const bassRoot = getChordRootMidi(rootMidi, scale, token, -2);
    const bassFifth = bassRoot + 7;
    const bassThird = bassRoot + (isMinorMode ? 3 : 4);
    const bassOct = bassRoot + 12;
    const nextRoot = getChordRootMidi(rootMidi, scale, nextToken, -2);
    const approachNote = nextRoot > bassRoot ? nextRoot - 1 : nextRoot + 2;

    // Channel 4: Harmonic Bed comping
    if (stepsPerBar === 12) {
      // 3/4 or 6/8 sweeping harmonic swell
      steps[baseStep].chords.push({ notes: voicing, durSteps: 11, vel: isClimax ? 0.50 : 0.44 });
    } else if (biome.id === 'mid_island_hub' || dna.era === 'modern_hub') {
      steps[baseStep].chords.push({ notes: voicing, durSteps: 5, vel: 0.46 });
      steps[baseStep + 6].chords.push({ notes: voicing, durSteps: 4, vel: 0.36 });
      steps[baseStep + 10].chords.push({ notes: voicing, durSteps: 5, vel: 0.42 });
    } else if (biome.id === 'south_shore_bay' || dna.era === 'midcentury_boom') {
      steps[baseStep].chords.push({ notes: voicing, durSteps: 9, vel: 0.48 });
      steps[baseStep + 10].chords.push({ notes: voicing, durSteps: 6, vel: 0.36 });
    } else if (inst.chords === 'strings' || inst.chords === 'choral') {
      // Sweeping sustained orchestral bed
      steps[baseStep].chords.push({ notes: voicing, durSteps: 15, vel: isClimax ? 0.52 : isBridge ? 0.48 : 0.44 });
    } else {
      steps[baseStep].chords.push({ notes: voicing, durSteps: 7, vel: 0.46 });
      steps[baseStep + 8].chords.push({ notes: voicing, durSteps: 7, vel: 0.40 });
    }

    // Channel 5: Active Melodic / Walking / Syncopated Bassline (never static!)
    if (stepsPerBar === 12) {
      steps[baseStep].bass.push({ midi: bassRoot, durSteps: 4, vel: 0.72 });
      steps[baseStep + 4].bass.push({ midi: bassFifth, durSteps: 3, vel: 0.60 });
      steps[baseStep + 8].bass.push({ midi: bassThird, durSteps: 2, vel: 0.58 });
      steps[baseStep + 10].bass.push({ midi: approachNote, durSteps: 2, vel: 0.60 });
    } else if (inst.bass === 'funkBass') {
      // Syncopated city-pop octave bass
      steps[baseStep].bass.push({ midi: bassRoot, durSteps: 3, vel: 0.76 });
      steps[baseStep + 3].bass.push({ midi: bassOct, durSteps: 2, vel: 0.60 });
      steps[baseStep + 6].bass.push({ midi: bassRoot, durSteps: 2, vel: 0.66 });
      steps[baseStep + 8].bass.push({ midi: bassFifth, durSteps: 3, vel: 0.70 });
      steps[baseStep + 12].bass.push({ midi: bassOct, durSteps: 2, vel: 0.62 });
      steps[baseStep + 14].bass.push({ midi: approachNote, durSteps: 2, vel: 0.58 });
    } else if (inst.bass === 'woodBass' || inst.bass === 'pizzicatoBass') {
      // Playful walking bass connecting smoothly to next bar
      steps[baseStep].bass.push({ midi: bassRoot, durSteps: 3, vel: 0.72 });
      steps[baseStep + 4].bass.push({ midi: bassThird, durSteps: 3, vel: 0.62 });
      steps[baseStep + 8].bass.push({ midi: bassFifth, durSteps: 3, vel: 0.66 });
      steps[baseStep + 12].bass.push({ midi: approachNote, durSteps: 3, vel: 0.62 });
    } else if (inst.bass === 'timpaniBass') {
      steps[baseStep].bass.push({ midi: bassRoot, durSteps: 8, vel: 0.74 });
      steps[baseStep + 10].bass.push({ midi: bassFifth, durSteps: 4, vel: 0.60 });
      steps[baseStep + 14].bass.push({ midi: approachNote, durSteps: 2, vel: 0.56 });
    } else {
      // Melodic JRPG bass locking with kick + octave/approach lift
      steps[baseStep].bass.push({ midi: bassRoot, durSteps: 5, vel: 0.72 });
      steps[baseStep + 6].bass.push({ midi: bassRoot, durSteps: 2, vel: 0.58 });
      steps[baseStep + 8].bass.push({ midi: bassFifth, durSteps: 4, vel: 0.64 });
      steps[baseStep + 12].bass.push({ midi: bassThird, durSteps: 2, vel: 0.56 });
      steps[baseStep + 14].bass.push({ midi: isClimax ? bassOct : approachNote, durSteps: 2, vel: 0.58 });
    }

    // Channel 3: Rhythmic Arpeggiator (8th notes, or driving 16th-note propulsion for aviation_rail / Climax!)
    const use16ths = orch.arpSixteenths && (bar >= 8);
    const arpStride = use16ths ? 1 : 2;
    for (let off = 0; off < stepsPerBar; off += arpStride) {
      const idx = Math.floor(off / arpStride);
      // Slight breathing room in A-section for chill South Shore Bay
      if (biome.id === 'south_shore_bay' && !use16ths && bar < 8 && idx % 2 === 1) continue;
      const baseNote = voicing[arpSeq[idx % arpSeq.length] % voicing.length];
      const liftOct = (isBridge || isClimax) && idx % 4 === 3 ? 12 : 0;
      steps[baseStep + off].arp.push({
        midi: baseNote + liftOct,
        durSteps: inst.arp === 'harp' ? 4 : use16ths ? 1 : 2,
        vel: isClimax ? 0.36 : bar >= 8 ? 0.32 : 0.28,
      });
    }
  }

  // --- POPULATE CHANNELS 1 (HERO LEAD) & 2 (COUNTER-MELODY) ACROSS ALL 4 SECTIONS ---
  const leadA = generateHeroSection(rng, chordsA, scale, rootMidi, 'A', stepsPerBar, orch);
  // A' keeps the iconic A motif recognizable while adding tasteful ornamentation!
  const leadAPrime = leadA.map((ev, idx) => ({
    ...ev,
    midi: idx % 5 === 3 ? ev.midi + 2 : ev.midi,
    vel: Math.min(0.68, ev.vel * 1.04),
  }));
  const leadB = generateHeroSection(rng, chordsB, scale, rootMidi, 'B', stepsPerBar, orch);
  const leadClimax = leadA.map((ev) => ({
    ...ev,
    midi: ev.midi + (ev.midi < 76 ? 12 : 0), // Soaring octave climax!
    vel: Math.min(0.72, ev.vel * 1.12),
    voiceOverride: 'main',
  }));

  const sectionLeads = [
    { offset: 0, sec: 'A', tokens: chordsA, events: leadA },
    { offset: stepsPerBar * 8, sec: 'A_PRIME', tokens: chordsAPrime, events: leadAPrime },
    { offset: stepsPerBar * 16, sec: 'B', tokens: chordsB, events: leadB },
    { offset: stepsPerBar * 24, sec: 'CLIMAX', tokens: chordsClimax, events: leadClimax },
  ];

  for (const s of sectionLeads) {
    for (const ev of s.events) {
      const targetStep = s.offset + ev.step;
      if (targetStep < totalSteps) {
        steps[targetStep].lead.push(ev);
      }
    }
    const counterEvents = generateCounterMelody(rng, s.events, s.tokens, scale, rootMidi, s.sec, stepsPerBar, orch);
    for (const cev of counterEvents) {
      const targetStep = s.offset + cev.step;
      if (targetStep < totalSteps) {
        steps[targetStep].counter.push(cev);
      }
    }
  }

  // --- POPULATE CHANNEL 6 (DYNAMIC PERCUSSION + PITCHED TIMPANI FILLS AT BARS 4, 8, 12, 16, 20, 24, 32) ---
  const { pattern, minorFill, majorFill } = buildDrumGroove(
    inst.drums,
    inst.fillStyle || 'snare_roll',
    stepsPerBar,
    orch.drumBoost,
    rng
  );

  for (let bar = 0; bar < totalBars; bar++) {
    // Bars 4, 12, 20 (idx 3, 11, 19) = minor transition fill; Bars 8, 16, 24, 32 (idx 7, 15, 23, 31) = major fill!
    const isMajorFill = bar === 7 || bar === 15 || bar === 23 || bar === 31;
    const isMinorFill = bar === 3 || bar === 11 || bar === 19;
    const src = isMajorFill ? majorFill : isMinorFill ? minorFill : pattern;

    const barRootMidi = getChordRootMidi(rootMidi, scale, allBarTokens[bar], -2);
    const timpRoot = barRootMidi < 38 ? barRootMidi + 12 : barRootMidi;
    const timpFifth = timpRoot + 7;

    for (let s = 0; s < stepsPerBar; s++) {
      if (src[s].length) {
        for (const d of src[s]) {
          steps[bar * stepsPerBar + s].drums.push({
            piece: d.piece,
            vel: bar >= 24 ? Math.min(1.0, d.vel * 1.08) : d.vel,
            isFill: Boolean(d.isFill),
            midi: d.piece === 'timpani' ? (d.pitchRole === 'fifth' ? timpFifth : timpRoot) : null,
          });
        }
      }
    }
  }

  // --- SCHEDULE TOWN DNA SIGNATURE LANDMARK SFX ONCE EVERY 8–12 BARS ---
  if (dna.signatureSfx && dna.signatureSfx !== 'none') {
    const firstBar = rng.int(4, 6);
    const interval = rng.int(9, 11);
    for (let b = firstBar; b < totalBars; b += interval) {
      const cueStep = b * stepsPerBar + 2;
      if (cueStep < totalSteps) {
        steps[cueStep].sfx = dna.signatureSfx;
      }
    }
  }

  return {
    stationId: station.id,
    biomeId: biome.id,
    seedNumber,
    bpm,
    keyName,
    meterLabel,
    stepsPerBar,
    totalBars,
    swing: orch.swing,
    instruments: inst,
    dna,
    steps,
    totalSteps,
  };
}
