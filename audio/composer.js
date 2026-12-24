/**
 * LI-16 Deterministic Procedural JRPG + Modern Fusion Song Composer
 *
 * Generates a full 16-bar structured track (256 sixteenth-note steps):
 *   - Bars 0–7:  A-Section (immediate Beat-1 melodic hook + full groove)
 *   - Bars 8–13: B-Section (harmonic lift + contrasting counter-melody)
 *   - Bars 14–15: Harmonic Turnaround leading cleanly back to Beat 1
 */

import { BIOMES } from '../data/biomes.js';
import { createTownRng } from './prng.js';

const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  harmonicMinor: [0, 2, 3, 5, 7, 8, 11],
};

// Curated neo-soul / JRPG / City-Pop / Sanctuary chord progressions (scale degrees 0-indexed)
const PROGRESSIONS = {
  south_shore_bay: {
    A: [
      [0, 5, 1, 4, 0, 5, 3, 4], // Imaj9 - vi9 - ii9 - V13
      [3, 2, 1, 4, 0, 5, 1, 4], // IVmaj9 - iii7 - ii9 - V13 (Neo-soul lo-fi classic)
    ],
    B: [
      [3, 4, 2, 5, 1, 4, 1, 4], // Lift to IVmaj9 -> V -> iii -> vi -> ii9 -> V13 turnaround
    ],
  },
  north_shore_gold_coast: {
    A: [
      [0, 4, 5, 2, 3, 0, 1, 4], // Pachelbel-inflected regal Baroque JRPG
      [0, 1, 2, 5, 3, 4, 0, 4],
    ],
    B: [
      [5, 2, 3, 0, 1, 5, 1, 4],
    ],
  },
  east_end_montauk: {
    A: [
      [0, 1, 0, 4, 3, 0, 1, 4], // Lydian coastal overworld lift (I -> II -> I -> V)
      [0, 4, 5, 3, 0, 1, 3, 4],
    ],
    B: [
      [3, 4, 5, 2, 3, 0, 1, 4],
    ],
  },
  north_fork_pastoral: {
    A: [
      [0, 3, 4, 0, 5, 1, 3, 4], // Golden Sun cheerful village cadence
      [0, 4, 5, 3, 0, 3, 1, 4],
    ],
    B: [
      [3, 0, 1, 4, 5, 3, 1, 4],
    ],
  },
  mid_island_hub: {
    A: [
      [3, 4, 2, 5, 1, 4, 0, 4], // Classic City-Pop Royal Road (IVmaj7 - V7 - iii7 - vi9)
      [1, 4, 0, 5, 3, 4, 2, 4],
    ],
    B: [
      [3, 2, 1, 0, 3, 4, 1, 4],
    ],
  },
  barrier_beach: {
    A: [
      [0, 5, 3, 4, 0, 2, 3, 4], // Breezy sunny beach synthwave
      [3, 4, 0, 5, 1, 4, 3, 4],
    ],
    B: [
      [5, 3, 0, 4, 1, 3, 1, 4],
    ],
  },
  beach_overworld: {
    A: [
      [0, 1, 3, 4, 0, 5, 3, 4], // Heroic coastal overworld progression (Lydian II lift!)
      [0, 4, 1, 3, 0, 5, 1, 4],
    ],
    B: [
      [3, 4, 5, 1, 3, 0, 1, 4],
    ],
  },
  farm_harvest: {
    A: [
      [0, 3, 0, 4, 5, 3, 1, 4], // Cozy GBA harvest festival progression
      [0, 5, 3, 4, 1, 4, 0, 4],
    ],
    B: [
      [3, 4, 2, 5, 3, 0, 1, 4],
    ],
  },
  landmark_sanctuary: {
    A: [
      [0, 3, 6, 0, 0, 5, 3, 4], // Mysterious Dorian / Harmonic Minor sanctuary cadence
      [0, 5, 3, 4, 0, 6, 3, 4],
    ],
    B: [
      [3, 0, 5, 4, 6, 3, 1, 4], // Deep dungeon shrine lift + tense V turnaround
    ],
  },
};

function scaleNote(rootMidi, scale, degree, octaveOffset = 0) {
  const len = scale.length;
  const norm = ((degree % len) + len) % len;
  const octShift = Math.floor(degree / len) + octaveOffset;
  return rootMidi + scale[norm] + octShift * 12;
}

function buildVoicing(rootMidi, scale, degree, isMinorSanctuary, isTurnaround) {
  // Neo-soul 7th/9th voicings for rich GBA harmonic fullness
  const root = scaleNote(rootMidi, scale, degree, -1);
  const third = scaleNote(rootMidi, scale, degree + 2, 0);
  const fifth = scaleNote(rootMidi, scale, degree + 4, 0);
  const seventh = scaleNote(rootMidi, scale, degree + 6, 0);
  const ninth = scaleNote(rootMidi, scale, degree + 8, 0);

  if (isTurnaround && degree === 4) {
    // Lush V13 / V7sus4 turnaround tension leading back to I
    if (isMinorSanctuary) {
      // Harmonic minor V7(b9) pull
      return [root, root + 4, root + 7, root + 10, root + 13].map((n, i) => (i === 0 ? n : n + 12));
    }
    return [root, third, seventh, ninth];
  }

  // Keep voicing compact in warm middle register (MIDI 52..76)
  const raw = [root + 12, third, fifth, seventh, ninth];
  return raw
    .map((n) => {
      let x = n;
      while (x > 74) x -= 12;
      while (x < 50) x += 12;
      return x;
    })
    .sort((a, b) => a - b)
    .slice(0, 4);
}

function generateMotif(rng, chordDegrees, scale, rootMidi, section, biomeId) {
  // Returns array of { step (0..127), midi, durSteps, vel }
  const events = [];
  const isHigh = section === 'B';
  const octaveBase = isHigh ? 1 : 0;

  // Build a memorable 2-bar rhythmic contour (32 steps) and develop across 8 bars!
  const rhythmTemplates =
    biomeId === 'landmark_sanctuary'
      ? [
          [0, 4, 6, 10, 14, 16, 20, 24, 28],
          [0, 3, 6, 8, 12, 16, 18, 22, 26],
        ]
      : biomeId === 'mid_island_hub'
      ? [
          [0, 3, 6, 8, 11, 14, 16, 19, 22, 24, 27, 30],
          [0, 2, 6, 10, 12, 16, 18, 22, 26, 28],
        ]
      : biomeId === 'south_shore_bay'
      ? [
          [0, 4, 6, 10, 12, 16, 20, 24, 26, 30],
          [0, 3, 6, 10, 16, 19, 22, 26, 28],
        ]
      : [
          [0, 2, 4, 8, 10, 12, 16, 18, 22, 24, 28],
          [0, 4, 6, 8, 12, 14, 16, 20, 24, 26],
        ];

  const baseRhythm = rng.pick(rhythmTemplates);

  // Choose an engaging melodic starting chord tone on Beat 1 (3rd, 5th, or 9th for instant JRPG warmth!)
  const startOffsets = [2, 4, 0, 6];
  let currentDeg = chordDegrees[0] + rng.pick(startOffsets);

  // Build 2-bar motif degree offsets relative to bar chord
  const motifOffsets = baseRhythm.map((_, idx) => {
    if (idx === 0) return rng.pick([2, 4, 0]);
    if (idx === baseRhythm.length - 1) return rng.pick([0, 2, 4]);
    return rng.pick([-2, -1, 0, 1, 2, 3, 4]);
  });

  for (let pair = 0; pair < 4; pair++) {
    const baseBar = pair * 2;
    const isFinalPair = pair === 3;

    for (let i = 0; i < baseRhythm.length; i++) {
      const localStep = baseRhythm[i];
      const step = baseBar * 16 + localStep;
      const barIdx = Math.floor(step / 16);
      const chordDeg = chordDegrees[barIdx];

      // Beat-1 Hook Rule: ALWAYS play on step 0 of section A & B!
      if (step !== 0 && !isFinalPair && rng.chance(0.11)) continue;

      const nextLocal = i + 1 < baseRhythm.length ? baseRhythm[i + 1] : 32;
      const gap = Math.max(1, nextLocal - localStep);
      const durSteps = Math.max(1, Math.min(8, gap - (gap > 2 && rng.chance(0.3) ? 1 : 0)));

      // Develop motif: bars 2-3 answer bars 0-1; bars 6-7 lift into turnaround!
      let targetDeg;
      if (localStep === 0) {
        // Land solidly on a strong chord tone (1st, 3rd, 5th, or 7th) on beat 1
        targetDeg = chordDeg + (pair % 2 === 0 ? motifOffsets[0] : rng.pick([4, 2, 6, 0]));
      } else {
        const delta = motifOffsets[i] + (pair === 2 ? 1 : pair === 3 ? 2 : 0);
        // Smooth voice-leading toward chord tone + scale neighbor
        const desired = chordDeg + delta;
        const diff = desired - currentDeg;
        if (Math.abs(diff) > 4) {
          targetDeg = currentDeg + Math.sign(diff) * rng.int(1, 3);
        } else {
          targetDeg = desired;
        }
      }

      // On final bar step >= 12 of Section B, resolve gracefully into leading tone / 5th for turnaround
      if (section === 'B' && barIdx === 7 && localStep >= 24) {
        targetDeg = chordDeg + (i === baseRhythm.length - 1 ? 2 : 4);
      }

      // Clamp comfortable melodic range
      while (targetDeg > 11) targetDeg -= 7;
      while (targetDeg < -2) targetDeg += 7;
      currentDeg = targetDeg;

      const midi = scaleNote(rootMidi, scale, targetDeg, octaveBase);
      const vel = localStep % 16 === 0 ? 0.56 : localStep % 4 === 0 ? 0.5 : 0.43;

      events.push({ step, midi, durSteps, vel });
    }
  }

  return events;
}

function buildDrumPattern(biomeId, rng) {
  // Returns 16-step pattern + turnaround fill for bar 7 & bar 15
  const pattern = Array.from({ length: 16 }, () => []);
  const fill = Array.from({ length: 16 }, () => []);

  if (biomeId === 'south_shore_bay') {
    // Mellow lo-fi hip-hop JRPG groove
    [0, 7, 10].forEach((s) => pattern[s].push({ piece: 'kick', vel: s === 0 ? 0.72 : 0.56 }));
    [4, 12].forEach((s) => pattern[s].push({ piece: 'snare', vel: 0.58 }));
    for (let s = 0; s < 16; s += 2) {
      pattern[s].push({ piece: s === 14 ? 'openHat' : 'hat', vel: s % 4 === 0 ? 0.48 : 0.34 });
    }
    if (rng.chance(0.5)) pattern[15].push({ piece: 'rim', vel: 0.32 });
  } else if (biomeId === 'north_shore_gold_coast') {
    // Crisp indie-baroque groove
    [0, 6, 8].forEach((s) => pattern[s].push({ piece: 'kick', vel: 0.65 }));
    [4, 12].forEach((s) => pattern[s].push({ piece: 'rim', vel: 0.58 }));
    [12].forEach((s) => pattern[s].push({ piece: 'snare', vel: 0.36 }));
    for (let s = 0; s < 16; s += 2) {
      pattern[s].push({ piece: 'hat', vel: s % 4 === 0 ? 0.42 : 0.28 });
    }
  } else if (biomeId === 'east_end_montauk') {
    // Expansive coastal overworld pulse
    [0, 6, 10].forEach((s) => pattern[s].push({ piece: 'kick', vel: 0.7 }));
    [4, 12].forEach((s) => pattern[s].push({ piece: 'snare', vel: 0.52 }));
    for (let s = 0; s < 16; s += 2) {
      pattern[s].push({ piece: s % 4 === 2 ? 'shaker' : 'hat', vel: 0.38 });
    }
  } else if (biomeId === 'north_fork_pastoral' || biomeId === 'farm_harvest') {
    // Upbeat Golden Sun / harvest village bounce
    [0, 6, 8, 14].forEach((s) => pattern[s].push({ piece: 'kick', vel: s === 0 || s === 8 ? 0.64 : 0.45 }));
    [4, 12].forEach((s) => pattern[s].push({ piece: 'rim', vel: 0.55 }));
    for (let s = 0; s < 16; s += 2) {
      pattern[s].push({ piece: 'shaker', vel: s % 4 === 0 ? 0.52 : 0.34 });
    }
  } else if (biomeId === 'mid_island_hub') {
    // Energetic City-Pop / Funk JRPG pocket
    [0, 3, 8, 10].forEach((s) => pattern[s].push({ piece: 'kick', vel: s === 0 ? 0.78 : 0.62 }));
    [4, 12].forEach((s) => pattern[s].push({ piece: 'snare', vel: 0.68 }));
    for (let s = 0; s < 16; s++) {
      if (s % 2 === 0 || s === 7 || s === 15) {
        pattern[s].push({ piece: s === 14 ? 'openHat' : 'hat', vel: s % 4 === 0 ? 0.5 : 0.32 });
      }
    }
  } else if (biomeId === 'barrier_beach') {
    // Breezy boardwalk synthwave-GBA beach beat
    [0, 6, 8, 14].forEach((s) => pattern[s].push({ piece: 'kick', vel: 0.68 }));
    [4, 12].forEach((s) => pattern[s].push({ piece: 'snare', vel: 0.56 }));
    for (let s = 0; s < 16; s += 2) {
      pattern[s].push({ piece: s === 10 ? 'openHat' : 'hat', vel: 0.42 });
    }
    [2, 10].forEach((s) => pattern[s].push({ piece: 'shaker', vel: 0.42 }));
  } else if (biomeId === 'beach_overworld') {
    // Heroic driving coastal overworld snare groove
    [0, 6, 8, 11].forEach((s) => pattern[s].push({ piece: 'kick', vel: 0.74 }));
    [4, 12].forEach((s) => pattern[s].push({ piece: 'marchSnare', vel: 0.68 }));
    [7, 9, 15].forEach((s) => pattern[s].push({ piece: 'marchSnare', vel: 0.3 }));
    for (let s = 0; s < 16; s += 2) {
      pattern[s].push({ piece: 'hat', vel: 0.4 });
    }
  } else {
    // landmark_sanctuary: Deep dramatic timpani & ceremonial pulse
    [0, 10].forEach((s) => pattern[s].push({ piece: 'timpani', vel: s === 0 ? 0.76 : 0.54 }));
    [8].forEach((s) => pattern[s].push({ piece: 'rim', vel: 0.42 }));
    [4, 12].forEach((s) => pattern[s].push({ piece: 'shaker', vel: 0.32 }));
  }

  // Turnaround fill bar
  for (let s = 0; s < 16; s++) {
    fill[s] = [...pattern[s]];
  }
  if (biomeId === 'landmark_sanctuary') {
    fill[12].push({ piece: 'timpani', vel: 0.64 });
    fill[14].push({ piece: 'timpani', vel: 0.74 });
  } else {
    fill[12].push({ piece: 'snare', vel: 0.55 });
    fill[14].push({ piece: 'snare', vel: 0.62 });
    fill[15].push({ piece: 'rim', vel: 0.52 });
  }

  return { pattern, fill };
}

export function composeTrack(station, seedNumber) {
  const biome = BIOMES[station.biome] || BIOMES.south_shore_bay;
  const rng = createTownRng(station.id, seedNumber);

  // Pick key signature deterministically from biome's curated keys
  const keyIdx = rng.int(0, biome.keys.length - 1);
  const keyName = biome.keys[keyIdx];
  const rootMidi = biome.rootMidis[keyIdx];

  let scale = SCALES.major;
  let isMinorSanctuary = false;
  if (biome.scaleType === 'lydian') {
    scale = SCALES.lydian;
  } else if (biome.scaleType === 'sanctuary') {
    isMinorSanctuary = true;
    scale = keyName.includes('HMIN') ? SCALES.harmonicMinor : SCALES.dorian;
  }

  const progPool = PROGRESSIONS[biome.id] || PROGRESSIONS.south_shore_bay;
  const chordsA = rng.pick(progPool.A);
  const chordsB = rng.pick(progPool.B);
  const allBarDegrees = [...chordsA, ...chordsB]; // 16 bars

  const bpm = Math.max(76, Math.min(138, biome.baseBpm + (station.bpmOffset || 0) + rng.int(-2, 2)));
  const swing = biome.swing;

  // Build 256-step timeline
  const steps = Array.from({ length: 256 }, () => ({
    chords: [],
    bass: [],
    arp: [],
    lead: [],
    drums: [],
  }));

  // 1. Chords, Bass & Arpeggios per bar
  const arpPatterns = [
    [0, 1, 2, 3, 2, 1, 2, 3],
    [0, 2, 1, 3, 0, 2, 3, 2],
    [3, 2, 1, 0, 1, 2, 3, 2],
  ];
  const arpSeq = rng.pick(arpPatterns);

  for (let bar = 0; bar < 16; bar++) {
    const baseStep = bar * 16;
    const deg = allBarDegrees[bar];
    const isTurnaround = bar >= 14;
    const voicing = buildVoicing(rootMidi, scale, deg, isMinorSanctuary, isTurnaround);
    const bassRoot = scaleNote(rootMidi, scale, deg, -2);
    const bassFifth = scaleNote(rootMidi, scale, deg + 4, -2);
    const bassOct = bassRoot + 12;

    // Beat-1 chord hit + optional syncopated modern comping
    if (biome.id === 'mid_island_hub') {
      steps[baseStep].chords.push({ notes: voicing, durSteps: 5, vel: 0.46 });
      steps[baseStep + 6].chords.push({ notes: voicing, durSteps: 4, vel: 0.36 });
      steps[baseStep + 10].chords.push({ notes: voicing, durSteps: 5, vel: 0.4 });
    } else if (biome.id === 'south_shore_bay') {
      steps[baseStep].chords.push({ notes: voicing, durSteps: 9, vel: 0.48 });
      steps[baseStep + 10].chords.push({ notes: voicing, durSteps: 6, vel: 0.34 });
    } else if (biome.id === 'landmark_sanctuary' || biome.id === 'east_end_montauk') {
      steps[baseStep].chords.push({ notes: voicing, durSteps: 15, vel: 0.44 });
    } else {
      steps[baseStep].chords.push({ notes: voicing, durSteps: 7, vel: 0.44 });
      steps[baseStep + 8].chords.push({ notes: voicing, durSteps: 7, vel: 0.38 });
    }

    // Bassline pattern matched to biome
    if (biome.id === 'mid_island_hub') {
      // Syncopated city-pop slap/octave bass
      steps[baseStep].bass.push({ midi: bassRoot, durSteps: 3, vel: 0.72 });
      steps[baseStep + 3].bass.push({ midi: bassOct, durSteps: 2, vel: 0.56 });
      steps[baseStep + 6].bass.push({ midi: bassRoot, durSteps: 2, vel: 0.62 });
      steps[baseStep + 8].bass.push({ midi: bassFifth, durSteps: 3, vel: 0.66 });
      steps[baseStep + 12].bass.push({ midi: bassOct, durSteps: 2, vel: 0.58 });
      steps[baseStep + 14].bass.push({ midi: bassFifth, durSteps: 2, vel: 0.54 });
    } else if (biome.id === 'farm_harvest' || biome.id === 'north_fork_pastoral') {
      // Playful walking bass
      const walk2 = scaleNote(rootMidi, scale, deg + 2, -2);
      const walk3 = scaleNote(rootMidi, scale, deg + 4, -2);
      const nextDeg = allBarDegrees[(bar + 1) % 16];
      const approach = scaleNote(rootMidi, scale, nextDeg - 1, -2);
      steps[baseStep].bass.push({ midi: bassRoot, durSteps: 3, vel: 0.68 });
      steps[baseStep + 4].bass.push({ midi: walk2, durSteps: 3, vel: 0.58 });
      steps[baseStep + 8].bass.push({ midi: walk3, durSteps: 3, vel: 0.62 });
      steps[baseStep + 12].bass.push({ midi: approach, durSteps: 3, vel: 0.58 });
    } else if (biome.id === 'landmark_sanctuary') {
      steps[baseStep].bass.push({ midi: bassRoot, durSteps: 9, vel: 0.72 });
      steps[baseStep + 10].bass.push({ midi: bassFifth, durSteps: 5, vel: 0.54 });
    } else {
      steps[baseStep].bass.push({ midi: bassRoot, durSteps: 5, vel: 0.68 });
      steps[baseStep + 6].bass.push({ midi: bassRoot, durSteps: 2, vel: 0.52 });
      steps[baseStep + 8].bass.push({ midi: bassFifth, durSteps: 4, vel: 0.6 });
      steps[baseStep + 14].bass.push({ midi: bassOct, durSteps: 2, vel: 0.5 });
    }

    // Plucked arpeggios (8th notes, lifted slightly in B-section)
    for (let eighth = 0; eighth < 8; eighth++) {
      const s = baseStep + eighth * 2;
      if (biome.id === 'south_shore_bay' && eighth % 2 === 1 && bar < 8) continue;
      const note = voicing[arpSeq[eighth] % voicing.length] + (bar >= 8 && eighth % 4 === 3 ? 12 : 0);
      steps[s].arp.push({
        midi: note,
        durSteps: biome.id === 'landmark_sanctuary' ? 4 : 2,
        vel: bar >= 8 ? 0.34 : 0.28,
      });
    }
  }

  // 2. Melodic Lead (A-Section bars 0-7, B-Section bars 8-15)
  const leadA = generateMotif(rng, chordsA, scale, rootMidi, 'A', biome.id);
  const leadB = generateMotif(rng, chordsB, scale, rootMidi, 'B', biome.id);

  leadA.forEach((ev) => {
    steps[ev.step].lead.push(ev);
  });
  leadB.forEach((ev) => {
    steps[128 + ev.step].lead.push(ev);
  });

  // 3. Drums across 16 bars (with fills at bar 7 and bar 15)
  const { pattern, fill } = buildDrumPattern(biome.id, rng);
  for (let bar = 0; bar < 16; bar++) {
    const src = bar === 7 || bar === 15 ? fill : pattern;
    for (let s = 0; s < 16; s++) {
      if (src[s].length) {
        steps[bar * 16 + s].drums.push(...src[s]);
      }
    }
  }

  return {
    stationId: station.id,
    biomeId: biome.id,
    seedNumber,
    bpm,
    swing,
    keyName,
    instruments: biome.instruments,
    totalSteps: 256,
    steps,
  };
}
