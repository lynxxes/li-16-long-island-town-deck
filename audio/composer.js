/**
 * LI-16 Authentic GBA-Era JRPG Harmony & Motif-Based Composer
 *
 * Modeled after Motoi Sakuraba (Golden Sun), Nobuo Uematsu (Final Fantasy),
 * and Go Ichinose (Pokémon Ruby/Sapphire/Emerald).
 *
 * Zero pentatonic noodling:
 *   - 8 authentic functional JRPG 8-bar chord progressions with slash-chord basslines,
 *     borrowed minor iv6, tritone subs (bII7), diminished ii°7, and V7sus4/V13 cadences.
 *   - Voice-led 4-note chord voicings for string_ensemble_1 / electric_piano_1.
 *   - Strict Motif Memory (2-bar Hero Motif -> transposed lift -> climax build -> cadence)
 *     with 35%–45% breathing room (rests & held notes), strong-beat 3rd/7th/9th targeting,
 *     leading-tone resolutions (7->1, 4->3), and chromatic approach notes.
 *   - Sparkling 3-note Glockenspiel / Harp / Tubular Bells call-and-response during rests.
 *   - Stepwise slash-chord basslines with 8th-note scalar/chromatic pickups.
 *   - Human MIDI velocity curve (0.65–1.0) & staccato (50%) / legato (95%) articulation.
 *   - Full 32-bar A -> A' -> B Bridge -> Climax Return structure driven by Biome + Town DNA.
 */

import { BIOMES } from '../data/biomes.js';
import { resolveTownDna } from '../data/townDna.js';
import { createTownRng } from './prng.js';

// =========================================================================
// 8 AUTHENTIC JRPG 8-BAR CHORD PROGRESSIONS (Functional Harmony + Slash Bass)
// Intervals are semitones relative to tonic (0).
//   bass:    exact bass pitch class (supports slash inversions like V/7, I/3, i/b7, IV/6, V/4, i/5)
//   tones:   4-note harmonic voicing pitch classes
//   targets: prioritized emotional strong-beat melody targets (3rd, 7th, 9th, 6th)
//   mode:    diatonic scale pitch classes for smooth passing tones over this bar
// =========================================================================

const MAJOR_SCALE = [0, 2, 4, 5, 7, 9, 11];
const DORIAN_SCALE = [0, 2, 3, 5, 7, 9, 10];
const NAT_MINOR_SCALE = [0, 2, 3, 5, 7, 8, 10];
const HARM_MINOR_SCALE = [0, 2, 3, 5, 7, 8, 11];

const JRPG_PROGRESSIONS = {
  // 1. The "Royal Road" (Cozy South Shore / Nostalgic Village)
  // IVmaj7 -> V7 -> iii7 -> vi7 -> ii7 -> V7 -> Imaj7 -> I7
  royal_road: {
    id: 'royal_road',
    quality: 'MAJ',
    bridgeAlt: 'borrowed_minor',
    bars: [
      { sym: 'IVmaj7', bass: 5, tones: [5, 9, 0, 4], targets: [9, 4, 7], scale: MAJOR_SCALE },
      { sym: 'V7',     bass: 7, tones: [7, 11, 2, 5], targets: [11, 5, 9], scale: MAJOR_SCALE },
      { sym: 'iii7',   bass: 4, tones: [4, 7, 11, 2], targets: [7, 2, 11], scale: MAJOR_SCALE },
      { sym: 'vi7',    bass: 9, tones: [9, 0, 4, 7], targets: [0, 7, 11], scale: MAJOR_SCALE },
      { sym: 'ii7',    bass: 2, tones: [2, 5, 9, 0], targets: [5, 0, 4], scale: MAJOR_SCALE },
      { sym: 'V7',     bass: 7, tones: [7, 11, 2, 5], targets: [11, 5, 9], scale: MAJOR_SCALE },
      { sym: 'Imaj7',  bass: 0, tones: [0, 4, 7, 11], targets: [4, 11, 2], scale: MAJOR_SCALE },
      { sym: 'I7',     bass: 0, tones: [0, 4, 7, 10], targets: [10, 4, 2], scale: [0, 2, 4, 5, 7, 9, 10] },
    ],
  },

  // 2. The Descending Walkdown (Classic Town / Bay Shore / Babylon)
  // I -> V/7 -> vi7 -> V -> IVmaj7 -> I/3 -> ii7 -> V7sus4  (Bass: C -> B -> A -> G -> F -> E -> D -> G)
  descending_walkdown: {
    id: 'descending_walkdown',
    quality: 'MAJ',
    bridgeAlt: 'royal_road',
    bars: [
      { sym: 'I',      bass: 0,  tones: [0, 4, 7, 2], targets: [4, 2, 7], scale: MAJOR_SCALE },
      { sym: 'V/7',    bass: -1, tones: [11, 2, 7, 9], targets: [2, 9, 11], scale: MAJOR_SCALE },
      { sym: 'vi7',    bass: -3, tones: [9, 0, 4, 7], targets: [0, 7, 11], scale: MAJOR_SCALE },
      { sym: 'V',      bass: -5, tones: [7, 11, 2, 9], targets: [11, 9, 2], scale: MAJOR_SCALE },
      { sym: 'IVmaj7', bass: -7, tones: [5, 9, 0, 4], targets: [9, 4, 7], scale: MAJOR_SCALE },
      { sym: 'I/3',    bass: -8, tones: [4, 7, 0, 2], targets: [7, 2, 4], scale: MAJOR_SCALE },
      { sym: 'ii7',    bass: -10, tones: [2, 5, 9, 0], targets: [5, 0, 4], scale: MAJOR_SCALE },
      { sym: 'V7sus4', bass: -5, tones: [7, 0, 2, 5], targets: [0, 5, 9], scale: MAJOR_SCALE },
    ],
  },

  // 3. The Bittersweet Borrowed Minor (Sunset / Coastal)
  // Imaj7 -> iii7 -> IVmaj7 -> iv6 (minor four!) -> I -> vi7 -> ii7 -> V7
  borrowed_minor: {
    id: 'borrowed_minor',
    quality: 'MAJ',
    bridgeAlt: 'descending_walkdown',
    bars: [
      { sym: 'Imaj7',  bass: 0, tones: [0, 4, 7, 11], targets: [4, 11, 2], scale: MAJOR_SCALE },
      { sym: 'iii7',   bass: 4, tones: [4, 7, 11, 2], targets: [7, 2, 11], scale: MAJOR_SCALE },
      { sym: 'IVmaj7', bass: 5, tones: [5, 9, 0, 4], targets: [9, 4, 7], scale: MAJOR_SCALE },
      { sym: 'iv6',    bass: 5, tones: [5, 8, 0, 2], targets: [8, 2, 0], scale: [0, 2, 4, 5, 7, 8, 11] },
      { sym: 'I',      bass: 0, tones: [0, 4, 7, 2], targets: [7, 4, 2], scale: MAJOR_SCALE },
      { sym: 'vi7',    bass: 9, tones: [9, 0, 4, 7], targets: [0, 7, 11], scale: MAJOR_SCALE },
      { sym: 'ii7',    bass: 2, tones: [2, 5, 9, 0], targets: [5, 0, 4], scale: MAJOR_SCALE },
      { sym: 'V7',     bass: 7, tones: [7, 11, 2, 5], targets: [11, 5, 9], scale: MAJOR_SCALE },
    ],
  },

  // 4. The Hoenn Heroic Lift (Montauk / Beaches / Aviation)
  // I -> V/7 -> bVII -> IV -> bVI -> bVII -> I -> Vsus4
  hoenn_heroic: {
    id: 'hoenn_heroic',
    quality: 'MAJ',
    bridgeAlt: 'borrowed_minor',
    bars: [
      { sym: 'I',     bass: 0,  tones: [0, 4, 7, 2], targets: [4, 7, 2], scale: MAJOR_SCALE },
      { sym: 'V/7',   bass: -1, tones: [11, 2, 7, 9], targets: [2, 9, 7], scale: MAJOR_SCALE },
      { sym: 'bVII',  bass: -2, tones: [10, 2, 5, 0], targets: [2, 0, 5], scale: [0, 2, 4, 5, 7, 9, 10] },
      { sym: 'IV',    bass: -7, tones: [5, 9, 0, 7], targets: [9, 7, 4], scale: MAJOR_SCALE },
      { sym: 'bVI',   bass: -4, tones: [8, 0, 3, 7], targets: [0, 7, 10], scale: NAT_MINOR_SCALE },
      { sym: 'bVII',  bass: -2, tones: [10, 2, 5, 0], targets: [2, 0, 9], scale: [0, 2, 4, 5, 7, 9, 10] },
      { sym: 'I',     bass: 0,  tones: [0, 4, 7, 11], targets: [4, 11, 7], scale: MAJOR_SCALE },
      { sym: 'Vsus4', bass: -5, tones: [7, 0, 2, 5], targets: [0, 5, 2], scale: MAJOR_SCALE },
    ],
  },

  // 5. The Golden Sun Dorian Adventure (Colonial / Farms)
  // i7 -> IV7 -> i7 -> bVII -> bVI -> bVII -> i -> V7
  golden_sun_dorian: {
    id: 'golden_sun_dorian',
    quality: 'DOR',
    bridgeAlt: 'baroque_manor',
    bars: [
      { sym: 'i7',   bass: 0,  tones: [0, 3, 7, 10], targets: [3, 10, 2], scale: DORIAN_SCALE },
      { sym: 'IV7',  bass: 5,  tones: [5, 9, 0, 3], targets: [9, 3, 7], scale: DORIAN_SCALE },
      { sym: 'i7',   bass: 0,  tones: [0, 3, 7, 10], targets: [3, 10, 2], scale: DORIAN_SCALE },
      { sym: 'bVII', bass: -2, tones: [10, 2, 5, 9], targets: [2, 9, 5], scale: DORIAN_SCALE },
      { sym: 'bVI',  bass: -4, tones: [8, 0, 3, 7], targets: [0, 7, 10], scale: NAT_MINOR_SCALE },
      { sym: 'bVII', bass: -2, tones: [10, 2, 5, 0], targets: [2, 0, 5], scale: DORIAN_SCALE },
      { sym: 'i',    bass: 0,  tones: [0, 3, 7, 2], targets: [3, 2, 7], scale: DORIAN_SCALE },
      { sym: 'V7',   bass: -5, tones: [7, 11, 2, 5], targets: [11, 5, 2], scale: HARM_MINOR_SCALE },
    ],
  },

  // 6. The Baroque Manor (North Shore / Gold Coast)
  // i -> V/7 -> i/b7 -> IV/6 -> bVI -> III -> ii°7 -> V7  (Bass: C -> B -> Bb -> A -> Ab -> Eb -> D -> G)
  baroque_manor: {
    id: 'baroque_manor',
    quality: 'MIN',
    bridgeAlt: 'golden_sun_dorian',
    bars: [
      { sym: 'i',     bass: 0,  tones: [0, 3, 7, 2], targets: [3, 2, 7], scale: HARM_MINOR_SCALE },
      { sym: 'V/7',   bass: -1, tones: [11, 2, 5, 7], targets: [11, 5, 2], scale: HARM_MINOR_SCALE },
      { sym: 'i/b7',  bass: -2, tones: [10, 0, 3, 7], targets: [3, 10, 7], scale: NAT_MINOR_SCALE },
      { sym: 'IV/6',  bass: -3, tones: [9, 0, 5, 7], targets: [9, 0, 5], scale: DORIAN_SCALE },
      { sym: 'bVI',   bass: -4, tones: [8, 0, 3, 7], targets: [0, 7, 3], scale: NAT_MINOR_SCALE },
      { sym: 'III',   bass: 3,  tones: [3, 7, 10, 2], targets: [7, 2, 10], scale: NAT_MINOR_SCALE },
      { sym: 'ii°7',  bass: 2,  tones: [2, 5, 8, 11], targets: [5, 8, 11], scale: HARM_MINOR_SCALE },
      { sym: 'V7',    bass: -5, tones: [7, 11, 2, 5], targets: [11, 5, 8], scale: HARM_MINOR_SCALE },
    ],
  },

  // 7. The City-Pop Commuter Groove (Mid-Island Hubs / Nightlife)
  // IVmaj7 -> V/4 -> iii7 -> vi7 -> bII7 (tritone sub) -> I6 -> ii9 -> V13
  city_pop_groove: {
    id: 'city_pop_groove',
    quality: 'MAJ',
    bridgeAlt: 'royal_road',
    bars: [
      { sym: 'IVmaj7', bass: 5, tones: [5, 9, 0, 4], targets: [9, 4, 7], scale: MAJOR_SCALE },
      { sym: 'V/4',    bass: 5, tones: [7, 11, 2, 9], targets: [11, 9, 2], scale: MAJOR_SCALE },
      { sym: 'iii7',   bass: 4, tones: [4, 7, 11, 2], targets: [7, 2, 11], scale: MAJOR_SCALE },
      { sym: 'vi7',    bass: 9, tones: [9, 0, 4, 7], targets: [0, 7, 11], scale: MAJOR_SCALE },
      { sym: 'bII7',   bass: 1, tones: [1, 5, 8, 11], targets: [5, 11, 3], scale: [1, 3, 5, 7, 8, 10, 11] },
      { sym: 'I6',     bass: 0, tones: [0, 4, 7, 9], targets: [4, 9, 2], scale: MAJOR_SCALE },
      { sym: 'ii9',    bass: 2, tones: [2, 5, 0, 4], targets: [5, 4, 0], scale: MAJOR_SCALE },
      { sym: 'V13',    bass: 7, tones: [7, 11, 5, 4], targets: [11, 4, 9], scale: MAJOR_SCALE },
    ],
  },

  // 8. The Sanctuary Dungeon (Amityville / Kings Park / Lighthouses)
  // i(add9) -> bVI(maj7) -> bIII -> bVII -> iv7 -> i/5 -> bII(maj7) -> V7
  sanctuary_dungeon: {
    id: 'sanctuary_dungeon',
    quality: 'HMIN',
    bridgeAlt: 'baroque_manor',
    bars: [
      { sym: 'i(add9)',  bass: 0,  tones: [0, 3, 7, 2], targets: [3, 2, 7], scale: NAT_MINOR_SCALE },
      { sym: 'bVImaj7',  bass: -4, tones: [8, 0, 3, 7], targets: [0, 7, 3], scale: NAT_MINOR_SCALE },
      { sym: 'bIII',     bass: 3,  tones: [3, 7, 10, 2], targets: [7, 2, 10], scale: NAT_MINOR_SCALE },
      { sym: 'bVII',     bass: -2, tones: [10, 2, 5, 0], targets: [2, 0, 5], scale: NAT_MINOR_SCALE },
      { sym: 'iv7',      bass: 5,  tones: [5, 8, 0, 3], targets: [8, 3, 0], scale: NAT_MINOR_SCALE },
      { sym: 'i/5',      bass: -5, tones: [7, 0, 3, 2], targets: [3, 2, 0], scale: HARM_MINOR_SCALE },
      { sym: 'bIImaj7',  bass: 1,  tones: [1, 5, 8, 0], targets: [5, 0, 8], scale: [0, 1, 3, 5, 7, 8, 10] },
      { sym: 'V7',       bass: -5, tones: [7, 11, 2, 5], targets: [11, 5, 8], scale: HARM_MINOR_SCALE },
    ],
  },
};

// =========================================================================
// CURATED 2-BAR JRPG RHYTHMIC PHRASING TEMPLATES (35%–45% Breathing Room!)
// Notice deliberate 2-beat rests, dotted quarters, held half-notes & pickups!
//   step: 0..31 (4/4) or 0..23 (3/4 & 6/8)
//   dur:  note length in 16th steps
//   role: 'strong' (Beat 1/3 chord tone 3rd/7th/9th) | 'resolve' | 'approach' | 'pass'
//   artic: 0.50 (staccato) .. 0.95 (legato)
//   velMult: human velocity accent multiplier (mapped into 0.65..1.0)
// =========================================================================

const RHYTHM_TEMPLATES_44 = [
  // Template A: Classic Uematsu / Golden Sun Town (Beat-1 dotted quarter, lyrical lift, 2-beat rest at end of bar 2 for bells!)
  [
    { step: 0,  dur: 6, role: 'strong',   artic: 0.95, velMult: 0.96 }, // Dotted quarter on Beat 1
    { step: 6,  dur: 2, role: 'pass',     artic: 0.60, velMult: 0.72 }, // Syncopated 8th bounce
    { step: 8,  dur: 4, role: 'strong',   artic: 0.92, velMult: 0.88 }, // Beat 3 chord tone
    { step: 12, dur: 2, role: 'pass',     artic: 0.55, velMult: 0.74 }, // Crisp staccato
    { step: 14, dur: 2, role: 'approach', artic: 0.68, velMult: 0.70 }, // Chromatic pickup into Bar 2!
    { step: 16, dur: 6, role: 'strong',   artic: 0.95, velMult: 1.00 }, // Bar 2 singing dotted quarter peak
    { step: 22, dur: 2, role: 'resolve',  artic: 0.85, velMult: 0.80 }, // Half-step resolution
    // Steps 24..31: DELIBERATE 2-BEAT REST (glockenspiel/harp 3-note answer sparkles here!)
  ],
  // Template B: Hoenn Overworld Fanfare (Punchy dotted-8th + 16th hero hook, soaring held half-note)
  [
    { step: 0,  dur: 3, role: 'strong',   artic: 0.85, velMult: 0.98 },
    { step: 3,  dur: 1, role: 'pass',     artic: 0.50, velMult: 0.68 },
    { step: 4,  dur: 4, role: 'strong',   artic: 0.92, velMult: 0.88 },
    { step: 8,  dur: 6, role: 'resolve',  artic: 0.95, velMult: 0.92 }, // Held singing dotted quarter
    { step: 14, dur: 2, role: 'approach', artic: 0.58, velMult: 0.72 }, // Pickup into Bar 2
    { step: 16, dur: 8, role: 'strong',   artic: 0.95, velMult: 1.00 }, // Singing half-note!
    // Steps 24..31: 2-BEAT BREATHING REST for counter-melody response!
  ],
  // Template C: City-Pop / FFTA Syncopated Lounge (Off-beat charm + held 9th + clean rest)
  [
    { step: 0,  dur: 4, role: 'strong',   artic: 0.88, velMult: 0.94 },
    { step: 6,  dur: 2, role: 'pass',     artic: 0.52, velMult: 0.70 },
    { step: 8,  dur: 3, role: 'strong',   artic: 0.78, velMult: 0.86 },
    { step: 11, dur: 3, role: 'resolve',  artic: 0.85, velMult: 0.80 },
    { step: 14, dur: 2, role: 'approach', artic: 0.55, velMult: 0.68 },
    { step: 16, dur: 4, role: 'strong',   artic: 0.92, velMult: 0.98 },
    { step: 20, dur: 4, role: 'resolve',  artic: 0.95, velMult: 0.84 },
    // Steps 24..31: 2-beat rest
  ],
  // Template D: Bittersweet Sanctuary / Nocturne (Long singing notes with spacious silence)
  [
    { step: 0,  dur: 8, role: 'strong',   artic: 0.95, velMult: 0.92 }, // Held half-note on Beat 1
    { step: 8,  dur: 4, role: 'resolve',  artic: 0.92, velMult: 0.82 },
    { step: 14, dur: 2, role: 'approach', artic: 0.72, velMult: 0.68 },
    { step: 16, dur: 6, role: 'strong',   artic: 0.95, velMult: 0.98 },
    { step: 22, dur: 2, role: 'pass',     artic: 0.75, velMult: 0.74 },
    // Steps 24..31: 2-beat atmospheric silence for tubular bells / harp!
  ],
];

// 3/4 & 6/8 Colonial / Maritime Templates (2 bars = 24 sixteenth-note steps)
const RHYTHM_TEMPLATES_TRIPLE = [
  [
    { step: 0,  dur: 6, role: 'strong',   artic: 0.95, velMult: 0.96 }, // Dotted quarter
    { step: 6,  dur: 2, role: 'pass',     artic: 0.55, velMult: 0.72 },
    { step: 8,  dur: 2, role: 'resolve',  artic: 0.82, velMult: 0.82 },
    { step: 10, dur: 2, role: 'approach', artic: 0.58, velMult: 0.70 },
    { step: 12, dur: 6, role: 'strong',   artic: 0.95, velMult: 1.00 }, // Bar 2 singing dotted quarter
    // Steps 18..23: Half-bar rest for baroque bells / harp!
  ],
  [
    { step: 0,  dur: 4, role: 'strong',   artic: 0.92, velMult: 0.94 },
    { step: 4,  dur: 4, role: 'pass',     artic: 0.75, velMult: 0.80 },
    { step: 8,  dur: 2, role: 'resolve',  artic: 0.85, velMult: 0.82 },
    { step: 10, dur: 2, role: 'approach', artic: 0.55, velMult: 0.68 },
    { step: 12, dur: 8, role: 'strong',   artic: 0.95, velMult: 0.98 }, // Singing 2-beat hold
    // Steps 20..23: Clean rest
  ],
];

// =========================================================================
// HARMONIC & VOICE-LEADING HELPERS
// =========================================================================

function mod12(n) {
  return ((n % 12) + 12) % 12;
}

/**
 * Finds the MIDI note closest to `refMidi` that matches pitch class `targetPc` (0..11)
 * within [minMidi, maxMidi].
 */
function nearestPitchClass(targetPc, refMidi, minMidi = 60, maxMidi = 84) {
  const pc = mod12(targetPc);
  let best = minMidi + mod12(pc - minMidi);
  let bestDist = Infinity;
  for (let m = minMidi; m <= maxMidi; m++) {
    if (mod12(m) === pc) {
      const d = Math.abs(m - refMidi);
      if (d < bestDist) {
        bestDist = d;
        best = m;
      }
    }
  }
  return best;
}

/**
 * Smooth classical/JRPG 4-note chord voice leading in warm middle register (MIDI 53..73).
 */
function voiceLeadChord(prevVoicing, keyRootMidi, chordDef) {
  const pcs = chordDef.tones.map((semi) => mod12(keyRootMidi + semi));

  if (!prevVoicing || !prevVoicing.length) {
    // Anchor opening chord cleanly around MIDI 55..71
    const base = 55;
    return pcs
      .map((pc, idx) => {
        let m = base + idx * 3;
        m = nearestPitchClass(pc, m, 52, 72);
        return m;
      })
      .sort((a, b) => a - b);
  }

  // Greedily voice-lead each pitch class closest to the previous voicing's notes
  const used = [];
  for (let i = 0; i < pcs.length; i++) {
    const ref = prevVoicing[Math.min(i, prevVoicing.length - 1)];
    let candidate = nearestPitchClass(pcs[i], ref, 51, 74);
    while (used.includes(candidate) && candidate + 12 <= 76) candidate += 12;
    while (used.includes(candidate) && candidate - 12 >= 48) candidate -= 12;
    used.push(candidate);
  }
  return used.sort((a, b) => a - b);
}

/**
 * Selects the primary & bridge JRPG progressions based on Biome, Town DNA Era & Trait,
 * plus exact General MIDI `smplr` instrument assignments!
 */
function selectProgressionAndOrchestration(station, biome, dna, rng) {
  let progId = 'royal_road';

  // Trait & landmark identity override first (e.g., Amityville, Kings Park, Lighthouses -> Sanctuary Dungeon!)
  if (dna.trait === 'folklore_eerie' || biome.id === 'landmark_sanctuary') {
    progId = 'sanctuary_dungeon';
  } else if (station.id === 'babylon-village' || station.id === 'bay-shore' || station.id === 'sayville') {
    progId = 'descending_walkdown';
  } else if (biome.id === 'north_shore_gold_coast' && (dna.era === 'gilded_age' || dna.trait === 'academic_historic')) {
    progId = rng.chance(0.65) ? 'baroque_manor' : 'descending_walkdown';
  } else if (biome.id === 'east_end_montauk' || biome.id === 'beach_overworld' || dna.trait === 'aviation_rail') {
    progId = rng.chance(0.7) ? 'hoenn_heroic' : 'borrowed_minor';
  } else if (dna.era === 'colonial_1600s' || biome.id === 'farm_harvest' || biome.id === 'north_fork_pastoral') {
    progId = rng.chance(0.6) ? 'golden_sun_dorian' : 'royal_road';
  } else if (biome.id === 'mid_island_hub' || dna.trait === 'nightlife_arts') {
    progId = 'city_pop_groove';
  } else if (biome.id === 'barrier_beach') {
    progId = rng.chance(0.55) ? 'borrowed_minor' : 'hoenn_heroic';
  } else {
    progId = rng.pick(['royal_road', 'descending_walkdown', 'borrowed_minor']);
  }

  // GM Sampled Instrument Bank Mapping (smplr FluidR3_GM / MusyngKite) + fallback synth aliases
  const gm = {
    lead: 'pan_flute',
    bridgeLead: 'french_horn',
    counter: 'glockenspiel',
    arp: 'acoustic_guitar_nylon',
    chords: 'electric_piano_1',
    bass: 'electric_bass_finger',
    timpani: 'timpani',
  };

  // Biome base GM orchestration
  if (biome.id === 'south_shore_bay') {
    gm.lead = 'pan_flute';
    gm.bridgeLead = 'electric_piano_1';
    gm.counter = 'glockenspiel';
    gm.arp = 'acoustic_guitar_nylon';
    gm.chords = 'electric_piano_1';
    gm.bass = 'electric_bass_finger';
  } else if (biome.id === 'north_shore_gold_coast') {
    gm.lead = 'oboe';
    gm.bridgeLead = 'french_horn';
    gm.counter = 'glockenspiel';
    gm.arp = 'harpsichord';
    gm.chords = 'string_ensemble_1';
    gm.bass = 'acoustic_bass';
  } else if (biome.id === 'east_end_montauk') {
    gm.lead = 'french_horn';
    gm.bridgeLead = 'trumpet';
    gm.counter = 'pan_flute';
    gm.arp = 'orchestral_harp';
    gm.chords = 'string_ensemble_1';
    gm.bass = 'electric_bass_finger';
  } else if (biome.id === 'north_fork_pastoral' || biome.id === 'farm_harvest') {
    gm.lead = 'pan_flute';
    gm.bridgeLead = 'oboe';
    gm.counter = 'glockenspiel';
    gm.arp = 'acoustic_guitar_nylon';
    gm.chords = 'string_ensemble_1';
    gm.bass = 'acoustic_bass';
  } else if (biome.id === 'mid_island_hub') {
    gm.lead = 'trumpet';
    gm.bridgeLead = 'electric_piano_1';
    gm.counter = 'glockenspiel';
    gm.arp = 'acoustic_guitar_nylon';
    gm.chords = 'electric_piano_1';
    gm.bass = 'electric_bass_finger';
  } else if (biome.id === 'barrier_beach' || biome.id === 'beach_overworld') {
    gm.lead = 'trumpet';
    gm.bridgeLead = 'french_horn';
    gm.counter = 'glockenspiel';
    gm.arp = 'acoustic_guitar_nylon';
    gm.chords = 'electric_piano_1';
    gm.bass = 'electric_bass_finger';
  } else if (biome.id === 'landmark_sanctuary') {
    gm.lead = 'oboe';
    gm.bridgeLead = 'french_horn';
    gm.counter = 'tubular_bells';
    gm.arp = 'orchestral_harp';
    gm.chords = 'string_ensemble_1';
    gm.bass = 'acoustic_bass';
  }

  let stepsPerBar = 16;
  let meterLabel = '4/4';
  let swing = biome.swing;
  let drumStyle = biome.instruments.drums || 'lofi';
  let fillStyle = biome.instruments.fillStyle || 'snare_roll';
  let drumBoost = 1.0;
  let arpSixteenths = false;
  let counterpointMode = false;
  let eraBpmShift = 0;

  // Town DNA Era overrides
  if (dna.era === 'colonial_1600s') {
    stepsPerBar = 12;
    meterLabel = rng.chance(0.55) ? '3/4' : '6/8';
    gm.arp = 'harpsichord';
    gm.lead = 'oboe';
    gm.bridgeLead = 'pan_flute';
    gm.chords = 'string_ensemble_1';
    gm.bass = 'acoustic_bass';
    drumStyle = 'folk';
    fillStyle = 'timpani_roll';
    swing = 0.04;
    eraBpmShift = -4;
  } else if (dna.era === 'maritime_1800s') {
    const use68 = rng.chance(0.45);
    stepsPerBar = use68 ? 12 : 16;
    meterLabel = use68 ? '6/8' : '4/4';
    gm.counter = 'glockenspiel';
    gm.bass = 'acoustic_bass';
    if (use68) drumStyle = 'shanty68';
    swing = use68 ? 0.05 : Math.max(0.08, swing);
  } else if (dna.era === 'gilded_age') {
    gm.chords = 'string_ensemble_1';
    gm.lead = 'french_horn';
    gm.bridgeLead = 'oboe';
    gm.counter = 'glockenspiel';
    gm.arp = 'orchestral_harp';
    gm.bass = 'acoustic_bass';
    swing = 0.04;
  } else if (dna.era === 'midcentury_boom') {
    gm.chords = 'electric_piano_1';
    gm.bass = 'acoustic_bass';
    drumStyle = 'backbeat';
    swing = Math.max(0.13, swing);
    eraBpmShift = +2;
  } else if (dna.era === 'modern_hub') {
    gm.bass = 'electric_bass_finger';
    gm.chords = 'electric_piano_1';
    drumStyle = 'citypop';
    eraBpmShift = +4;
  }

  // Town DNA Trait overrides
  if (dna.trait === 'folklore_eerie') {
    gm.lead = 'oboe';
    gm.bridgeLead = 'french_horn';
    gm.counter = 'tubular_bells';
    gm.arp = 'orchestral_harp';
    gm.chords = 'string_ensemble_1';
    fillStyle = 'timpani_swell';
    eraBpmShift -= 4;
  } else if (dna.trait === 'nightlife_arts') {
    swing = Math.min(0.24, swing + 0.06);
    drumBoost = 1.12;
    gm.chords = 'electric_piano_1';
  } else if (dna.trait === 'aviation_rail') {
    arpSixteenths = true;
    gm.lead = 'trumpet';
    gm.bridgeLead = 'french_horn';
    fillStyle = 'march_fill';
    eraBpmShift += 4;
  } else if (dna.trait === 'academic_historic') {
    counterpointMode = true;
    gm.lead = 'oboe';
    gm.counter = 'glockenspiel';
    gm.arp = 'harpsichord';
  }

  // Map GM instruments back to clean procedural fallback names for offline / WAV parity
  const gmToFallback = {
    french_horn: 'french_horn',
    trumpet: 'hoenn_trumpet',
    oboe: 'oboe',
    pan_flute: 'pan_flute',
    glockenspiel: 'gba_bells',
    tubular_bells: 'gba_chimes',
    orchestral_harp: 'harp',
    acoustic_guitar_nylon: 'guitar',
    electric_piano_1: 'rhodes',
    string_ensemble_1: 'strings',
    harpsichord: 'harpsichord',
    electric_bass_finger: 'indieBass',
    acoustic_bass: 'woodBass',
    timpani: 'timpani',
  };

  return {
    progId,
    gm,
    fallback: {
      lead: gmToFallback[gm.lead] || 'pan_flute',
      bridgeLead: gmToFallback[gm.bridgeLead] || 'french_horn',
      counter: gmToFallback[gm.counter] || 'gba_bells',
      arp: gmToFallback[gm.arp] || 'guitar',
      chords: gmToFallback[gm.chords] || 'strings',
      bass: gmToFallback[gm.bass] || 'woodBass',
      drums: drumStyle,
      fillStyle,
    },
    stepsPerBar,
    meterLabel,
    swing,
    drumStyle,
    fillStyle,
    drumBoost,
    arpSixteenths,
    counterpointMode,
    eraBpmShift,
  };
}

// =========================================================================
// MOTIF-BASED JRPG MELODY GENERATOR (Chord-Tone Targeting + Chromatic Spice)
// =========================================================================

function generateJrpgHeroSection(rng, bars8, keyRootMidi, section, stepsPerBar, template) {
  const events = [];
  const isBridge = section === 'B';
  const isClimax = section === 'CLIMAX';
  const minMidi = isBridge || isClimax ? 67 : 62;
  const maxMidi = isBridge || isClimax ? 84 : 79;

  // Build memorable 2-bar motif contour (index into target tones & relative pitch contour)
  const contour = template.map((slot, idx) => {
    if (idx === 0) return { targetIdx: rng.int(0, 2), stepShift: 0 };
    if (slot.role === 'strong') return { targetIdx: rng.int(0, 2), stepShift: rng.pick([-2, 0, 2, 3, 4]) };
    if (slot.role === 'resolve') return { targetIdx: 0, stepShift: rng.pick([-1, 1]) };
    return { targetIdx: 0, stepShift: rng.pick([-2, -1, 1, 2]) };
  });

  // 4 pairs of 2 bars = 8 bars:
  //   Pair 0 (Bars 1-2): Establish Hero Motif
  //   Pair 1 (Bars 3-4): Repeat EXACT rhythm transposed cleanly with slight melodic lift (+2)
  //   Pair 2 (Bars 5-6): Build higher (+4 lift, expressive climax velocity)
  //   Pair 3 (Bars 7-8): Resolve smoothly on classic JRPG cadence
  let anchorMidi = isBridge || isClimax ? 72 : 69;

  for (let pair = 0; pair < 4; pair++) {
    const pairOffset = pair * 2 * stepsPerBar;
    const phraseLift = pair === 0 ? 0 : pair === 1 ? 2 : pair === 2 ? 4 : 1;

    for (let i = 0; i < template.length; i++) {
      const slot = template[i];
      const localBar = Math.floor(slot.step / stepsPerBar);
      const barIdx = pair * 2 + localBar;
      const chord = bars8[barIdx];
      const nextChord = bars8[(barIdx + 1) % 8];
      const scalePcs = chord.scale.map((s) => mod12(keyRootMidi + s));
      const targetPcs = chord.targets.map((s) => mod12(keyRootMidi + s));

      let midi;
      if (slot.role === 'strong') {
        // Strict Strong-Beat Chord Tone (3rd, 7th, or 9th — NEVER flat root-bouncing!)
        const tPc = targetPcs[contour[i].targetIdx % targetPcs.length];
        midi = nearestPitchClass(tPc, anchorMidi + phraseLift + contour[i].stepShift, minMidi, maxMidi);
      } else if (slot.role === 'approach') {
        // Chromatic approach note (±1 semitone) sliding directly into the 3rd of the NEXT chord!
        const next3rdPc = mod12(keyRootMidi + nextChord.targets[0]);
        const next3rdMidi = nearestPitchClass(next3rdPc, anchorMidi, minMidi, maxMidi);
        midi = next3rdMidi - 1; // Classic JRPG half-step lower chromatic approach!
        if (midi < minMidi) midi = next3rdMidi + 1;
      } else if (slot.role === 'resolve') {
        // Explicit half-step leading-tone / 4->3 / b6->5 resolution onto a chord tone
        const chordTonePcs = chord.tones.map((s) => mod12(keyRootMidi + s));
        const resPc = chordTonePcs[pair === 3 && localBar === 1 ? 0 : 1 % chordTonePcs.length];
        midi = nearestPitchClass(resPc, anchorMidi + contour[i].stepShift, minMidi, maxMidi);
      } else {
        // Smooth diatonic passing tone connecting stepwise toward the next target
        const desired = anchorMidi + contour[i].stepShift;
        let best = desired;
        let bestDist = Infinity;
        for (let m = Math.max(minMidi, desired - 3); m <= Math.min(maxMidi, desired + 3); m++) {
          if (scalePcs.includes(mod12(m)) && m !== anchorMidi) {
            const d = Math.abs(m - desired);
            if (d < bestDist) {
              bestDist = d;
              best = m;
            }
          }
        }
        midi = best;
      }

      // On final note of Bar 8, land squarely on a singing resolution tone
      if (pair === 3 && i === template.length - 1) {
        const resPc = mod12(keyRootMidi + chord.targets[0]);
        midi = nearestPitchClass(resPc, anchorMidi, minMidi, maxMidi);
      }

      anchorMidi = midi;

      // Expressive human MIDI velocity curve (0.65 .. 1.00)
      const peakBonus = pair === 2 ? 0.06 : isClimax ? 0.07 : 0;
      const vel = Math.max(0.65, Math.min(1.0, slot.velMult * 0.94 + peakBonus));
      const durSteps = Math.max(1, slot.dur * slot.artic);

      events.push({
        step: pairOffset + slot.step,
        midi,
        durSteps,
        vel,
        artic: slot.artic,
        voiceOverride: isBridge ? 'bridge' : 'main',
      });
    }
  }

  return events;
}

/**
 * Channel 2: Sparkling 3-Note Glockenspiel / Harp / Tubular Bells Answer Phrases
 * Strictly enters during Hero Lead rests & sustained holds so melodies breathe!
 */
function generateCallAndResponse(rng, leadEvents, bars8, keyRootMidi, section, stepsPerBar, counterpointMode) {
  const events = [];
  const totalSecSteps = stepsPerBar * 8;

  // Build occupancy map of Hero Lead active steps
  const leadOnsetSet = new Set(leadEvents.map((e) => e.step));

  for (let bar = 0; bar < 8; bar++) {
    const baseStep = bar * stepsPerBar;
    const chord = bars8[bar];
    const targetPcs = chord.targets.map((s) => mod12(keyRootMidi + s));
    const tonePcs = chord.tones.map((s) => mod12(keyRootMidi + s));

    // Academic Historic: baroque two-voice counterpoint during A', B, and Climax
    if (counterpointMode && section !== 'A') {
      for (let off = 2; off < stepsPerBar; off += 4) {
        const s = baseStep + off;
        if (leadOnsetSet.has(s)) continue;
        const pc = tonePcs[(off / 2) % tonePcs.length];
        const midi = nearestPitchClass(pc, 78, 72, 88);
        events.push({
          step: s,
          midi,
          durSteps: 1.8,
          vel: section === 'CLIMAX' ? 0.80 : 0.72,
        });
      }
      continue;
    }

    // Even bars (Bars 2, 4, 6, 8) have the deliberate 2-beat rest window at the back half!
    const answerStart = baseStep + Math.floor(stepsPerBar * 0.5);
    const isEvenBar = bar % 2 === 1;

    if (isEvenBar && (section !== 'A' || bar === 3 || bar === 7)) {
      // Sparkling 3-note ascending or arching Glockenspiel / Harp / Bell answer!
      const rise = rng.chance(0.6);
      const ansSteps = stepsPerBar === 12 ? [0, 2, 4] : [0, 2, 4];
      const baseRef = section === 'CLIMAX' ? 81 : 78;

      ansSteps.forEach((delta, idx) => {
        const s = answerStart + delta;
        if (s < totalSecSteps) {
          const pc = targetPcs[(rise ? idx : 2 - idx) % targetPcs.length];
          const midi = nearestPitchClass(pc, baseRef + (rise ? idx * 2 : -idx * 2), 72, 91);
          events.push({
            step: s,
            midi,
            durSteps: idx === 2 ? 3.2 : 1.7,
            vel: idx === 2 ? 0.84 : 0.68 + idx * 0.05,
          });
        }
      });
    } else if (section === 'CLIMAX' && !isEvenBar) {
      // Delicate single bell chime on Beat 1 downbeat during Climax for orchestral gleam
      const pc = targetPcs[0];
      const midi = nearestPitchClass(pc, 82, 74, 91);
      events.push({
        step: baseStep,
        midi,
        durSteps: 3.5,
        vel: 0.78,
      });
    }
  }

  return events;
}

// =========================================================================
// CHANNEL 6: DYNAMIC 16-BIT DRUMS + PITCHED TIMPANI + +2dB TRANSITION FILLS
// =========================================================================

function buildDrumGroove(drumStyle, fillStyle, stepsPerBar, drumBoost, rng) {
  const isTriple = stepsPerBar === 12;
  const pattern = Array.from({ length: stepsPerBar }, () => []);
  const boost = (v) => Math.min(1.0, v * drumBoost);

  if (isTriple) {
    if (drumStyle === 'shanty68') {
      pattern[0].push({ piece: 'kick', vel: boost(0.88) });
      pattern[6].push({ piece: 'snare', vel: boost(0.76) });
      pattern[10].push({ piece: 'kick', vel: boost(0.68) });
      for (let s = 0; s < 12; s += 2) {
        pattern[s].push({ piece: s % 6 === 0 ? 'hat' : 'shaker', vel: boost(s % 6 === 0 ? 0.56 : 0.42) });
      }
    } else {
      pattern[0].push({ piece: 'timpani', vel: boost(0.80), pitchRole: 'root' });
      pattern[0].push({ piece: 'kick', vel: boost(0.64) });
      pattern[4].push({ piece: 'rim', vel: boost(0.68) });
      pattern[8].push({ piece: 'rim', vel: boost(0.58) });
      for (let s = 0; s < 12; s += 2) {
        pattern[s].push({ piece: 'shaker', vel: boost(s === 0 ? 0.54 : 0.38) });
      }
    }
  } else if (drumStyle === 'lofi') {
    [0, 7, 10].forEach((s) => pattern[s].push({ piece: 'kick', vel: boost(s === 0 ? 0.90 : 0.72) }));
    [4, 12].forEach((s) => pattern[s].push({ piece: 'snare', vel: boost(0.82) }));
    for (let s = 0; s < 16; s += 2) {
      pattern[s].push({ piece: s === 14 ? 'openHat' : 'hat', vel: boost(s % 4 === 0 ? 0.56 : 0.40) });
    }
    if (rng.chance(0.5)) pattern[15].push({ piece: 'rim', vel: boost(0.45) });
  } else if (drumStyle === 'baroque') {
    [0, 6, 8].forEach((s) => pattern[s].push({ piece: 'kick', vel: boost(0.80) }));
    [4, 12].forEach((s) => pattern[s].push({ piece: 'snare', vel: boost(0.72) }));
    [4, 12].forEach((s) => pattern[s].push({ piece: 'rim', vel: boost(0.54) }));
    for (let s = 0; s < 16; s += 2) {
      pattern[s].push({ piece: 'hat', vel: boost(s % 4 === 0 ? 0.50 : 0.36) });
    }
  } else if (drumStyle === 'overworld') {
    [0, 6, 10].forEach((s) => pattern[s].push({ piece: 'kick', vel: boost(0.88) }));
    [4, 12].forEach((s) => pattern[s].push({ piece: 'marchSnare', vel: boost(0.80) }));
    pattern[0].push({ piece: 'timpani', vel: boost(0.60), pitchRole: 'root' });
    for (let s = 0; s < 16; s += 2) {
      pattern[s].push({ piece: s % 4 === 2 ? 'shaker' : 'hat', vel: boost(0.48) });
    }
  } else if (drumStyle === 'village' || drumStyle === 'harvest') {
    [0, 6, 8, 14].forEach((s) => pattern[s].push({ piece: 'kick', vel: boost(s === 0 || s === 8 ? 0.84 : 0.64) }));
    [4, 12].forEach((s) => pattern[s].push({ piece: 'snare', vel: boost(0.68) }));
    [4, 12].forEach((s) => pattern[s].push({ piece: 'rim', vel: boost(0.56) }));
    for (let s = 0; s < 16; s += 2) {
      pattern[s].push({ piece: 'shaker', vel: boost(s % 4 === 0 ? 0.58 : 0.40) });
    }
  } else if (drumStyle === 'citypop') {
    [0, 3, 8, 10].forEach((s) => pattern[s].push({ piece: 'kick', vel: boost(s === 0 ? 0.92 : 0.76) }));
    [4, 12].forEach((s) => pattern[s].push({ piece: 'snare', vel: boost(0.86) }));
    for (let s = 0; s < 16; s++) {
      if (s % 2 === 0 || s === 7 || s === 11 || s === 15) {
        pattern[s].push({ piece: s === 14 ? 'openHat' : 'hat', vel: boost(s % 4 === 0 ? 0.58 : 0.38) });
      }
    }
  } else if (drumStyle === 'backbeat') {
    [0, 6, 8, 10].forEach((s) => pattern[s].push({ piece: 'kick', vel: boost(s === 0 ? 0.88 : 0.70) }));
    [4, 12].forEach((s) => pattern[s].push({ piece: 'snare', vel: boost(0.86) }));
    for (let s = 0; s < 16; s += 2) {
      pattern[s].push({ piece: s === 10 ? 'openHat' : 'hat', vel: boost(s % 4 === 0 ? 0.54 : 0.38) });
    }
  } else if (drumStyle === 'overworldSnare') {
    [0, 6, 8, 11].forEach((s) => pattern[s].push({ piece: 'kick', vel: boost(0.88) }));
    [4, 12].forEach((s) => pattern[s].push({ piece: 'marchSnare', vel: boost(0.86) }));
    [7, 9, 15].forEach((s) => pattern[s].push({ piece: 'marchSnare', vel: boost(0.46) }));
    for (let s = 0; s < 16; s += 2) {
      pattern[s].push({ piece: 'hat', vel: boost(0.48) });
    }
  } else if (drumStyle === 'sanctuary') {
    pattern[0].push({ piece: 'timpani', vel: boost(0.90), pitchRole: 'root' });
    pattern[10].push({ piece: 'timpani', vel: boost(0.72), pitchRole: 'fifth' });
    pattern[0].push({ piece: 'kick', vel: boost(0.68) });
    pattern[8].push({ piece: 'rim', vel: boost(0.60) });
    [4, 12].forEach((s) => pattern[s].push({ piece: 'shaker', vel: boost(0.46) }));
  } else {
    [0, 6, 8, 14].forEach((s) => pattern[s].push({ piece: 'kick', vel: boost(0.84) }));
    [4, 12].forEach((s) => pattern[s].push({ piece: 'snare', vel: boost(0.78) }));
    for (let s = 0; s < 16; s += 2) {
      pattern[s].push({ piece: s === 10 ? 'openHat' : 'hat', vel: boost(0.50) });
    }
    [2, 10].forEach((s) => pattern[s].push({ piece: 'shaker', vel: boost(0.46) }));
  }

  function makeFillBar(isMajorSectionEnd) {
    const bar = pattern.map((arr) => arr.map((ev) => ({ ...ev })));
    const startFill = isTriple ? 6 : 8;

    if (fillStyle === 'timpani_swell' || fillStyle === 'timpani_roll') {
      for (let s = startFill; s < stepsPerBar; s += 2) {
        const prog = (s - startFill) / Math.max(1, stepsPerBar - startFill);
        bar[s].push({
          piece: 'timpani',
          vel: boost(0.62 + prog * 0.34),
          pitchRole: s >= stepsPerBar - 4 ? 'fifth' : 'root',
          isFill: true,
        });
      }
      if (isMajorSectionEnd && stepsPerBar - 1 > startFill) {
        bar[stepsPerBar - 1].push({ piece: 'timpani', vel: boost(0.95), pitchRole: 'fifth', isFill: true });
      }
    } else if (fillStyle === 'march_fill' || fillStyle === 'funk_fill') {
      const piece = fillStyle === 'march_fill' ? 'marchSnare' : 'snare';
      const hits = isTriple ? [6, 8, 9, 10, 11] : isMajorSectionEnd ? [8, 10, 11, 12, 13, 14, 15] : [10, 12, 14, 15];
      hits.forEach((s, i) => {
        bar[s].push({ piece, vel: boost(0.62 + (i / hits.length) * 0.34), isFill: true });
      });
      bar[stepsPerBar - 2].push({ piece: 'kick', vel: boost(0.88), isFill: true });
    } else {
      const hits = isTriple ? [8, 10, 11] : isMajorSectionEnd ? [10, 12, 13, 14, 15] : [12, 14, 15];
      hits.forEach((s, i) => {
        bar[s].push({
          piece: i === hits.length - 1 ? 'snare' : i % 2 === 0 ? 'snare' : 'rim',
          vel: boost(0.65 + (i / hits.length) * 0.30),
          isFill: true,
        });
      });
      if (isMajorSectionEnd) {
        bar[stepsPerBar - 4].push({ piece: 'timpani', vel: boost(0.78), pitchRole: 'fifth', isFill: true });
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

// =========================================================================
// MAIN 32-BAR JRPG ORCHESTRAL COMPOSER
// =========================================================================

export function composeTrack(station, seedNumber) {
  const biome = BIOMES[station.biome] || BIOMES.south_shore_bay;
  const dna = resolveTownDna(station);
  const rng = createTownRng(station.id, seedNumber);

  const orch = selectProgressionAndOrchestration(station, biome, dna, rng);
  const { stepsPerBar, meterLabel, gm, fallback } = orch;

  const mainProg = JRPG_PROGRESSIONS[orch.progId] || JRPG_PROGRESSIONS.royal_road;
  const bridgeProg = JRPG_PROGRESSIONS[mainProg.bridgeAlt] || JRPG_PROGRESSIONS.borrowed_minor;

  // Pick tonic key signature cleanly from biome's curated pool
  const keyIdx = rng.int(0, biome.keys.length - 1);
  const tonicLetter = biome.keys[keyIdx].split(' ')[0];
  const keyRootMidi = biome.rootMidis[keyIdx];
  const keyName = `${tonicLetter} ${mainProg.quality}`;

  const bpm = Math.max(
    78,
    Math.min(138, biome.baseBpm + (station.bpmOffset || 0) + orch.eraBpmShift + rng.int(-2, 2))
  );

  // Full 32-bar chord schedule: A (8) -> A' (8) -> B Bridge (8) -> Climax Return (8)
  const barsA = mainProg.bars;
  const barsAPrime = mainProg.bars;
  const barsB = bridgeProg.bars;
  const barsClimax = mainProg.bars;
  const all32Bars = [...barsA, ...barsAPrime, ...barsB, ...barsClimax];

  const totalBars = 32;
  const totalSteps = totalBars * stepsPerBar;

  const steps = Array.from({ length: totalSteps }, () => ({
    chords: [],  // Ch 4: Sustained voice-led 4-note String Ensemble / Rhodes bed
    bass: [],    // Ch 5: Active stepwise slash-chord bass with 8th-note pickups
    arp: [],     // Ch 3: Rolling broken-chord Harp / Nylon Guitar / Harpsichord arp
    lead: [],    // Ch 1: Motif-based Hero Lead (chord-tone targeted, human velocity & articulation)
    counter: [], // Ch 2: Sparkling 3-note Glockenspiel / Harp / Tubular Bells call-and-response
    drums: [],   // Ch 6: Hot dry sampled drums + pitched timpani
    sfx: null,   // Town DNA Signature Landmark SFX
  }));

  const arpPatterns = [
    [0, 1, 2, 3, 2, 1, 2, 3],
    [0, 2, 1, 3, 2, 3, 1, 2],
    [0, 1, 3, 2, 1, 2, 3, 2],
  ];
  const arpSeq = rng.pick(arpPatterns);

  // --- CHANNELS 3 (ARP), 4 (VOICE-LED BED), 5 (STEPWISE SLASH BASS) ---
  // Anchor song tonic bass in MIDI 44..53 so descending slash-chord walkdowns never octave-wrap mid-phrase!
  let bassAnchor = keyRootMidi - 12;
  while (bassAnchor > 53) bassAnchor -= 12;
  while (bassAnchor < 44) bassAnchor += 12;

  let prevVoicing = null;
  for (let bar = 0; bar < totalBars; bar++) {
    const baseStep = bar * stepsPerBar;
    const chord = all32Bars[bar];
    const nextChord = all32Bars[(bar + 1) % totalBars];
    const isBridge = bar >= 16 && bar < 24;
    const isClimax = bar >= 24;

    const voicing = voiceLeadChord(prevVoicing, keyRootMidi, chord);
    prevVoicing = voicing;

    // Continuous slash-chord bassline preserving exact stepwise motion (e.g. C -> B -> A -> G -> F -> E -> D -> G)
    const bassMidi = Math.max(33, Math.min(58, bassAnchor + chord.bass));
    const nextBassMidi = Math.max(33, Math.min(58, bassAnchor + nextChord.bass));

    // Stepwise scalar / chromatic 8th-note pickup into the next bar's slash bass note!
    const bassDiff = nextBassMidi - bassMidi;
    const pickup1 = bassMidi + (chord.tones[1] ? mod12(chord.tones[1] - chord.bass) : 7);
    const clampedPickup1 = pickup1 > 56 ? pickup1 - 12 : pickup1;
    const approachPickup =
      Math.abs(bassDiff) <= 2
        ? nextBassMidi - Math.sign(bassDiff || 1)
        : bassDiff > 0
        ? nextBassMidi - 2
        : nextBassMidi + 2;

    // Channel 4: Sustained voice-led 4-note Harmonic Bed (legato 95% sustain, human velocity)
    if (stepsPerBar === 12) {
      steps[baseStep].chords.push({
        notes: voicing,
        durSteps: 11.4,
        vel: isClimax ? 0.80 : 0.72,
      });
    } else if (gm.chords === 'electric_piano_1' && (biome.id === 'mid_island_hub' || dna.trait === 'nightlife_arts')) {
      steps[baseStep].chords.push({ notes: voicing, durSteps: 7.4, vel: 0.78 });
      steps[baseStep + 8].chords.push({ notes: voicing, durSteps: 7.2, vel: 0.70 });
    } else {
      steps[baseStep].chords.push({
        notes: voicing,
        durSteps: 15.2,
        vel: isClimax ? 0.82 : isBridge ? 0.78 : 0.72,
      });
    }

    // Channel 5: Active Stepwise Slash-Chord Bass with rhythmic 8th-note pickups!
    if (stepsPerBar === 12) {
      steps[baseStep].bass.push({ midi: bassMidi, durSteps: 5.5, vel: 0.90 });
      steps[baseStep + 6].bass.push({ midi: clampedPickup1, durSteps: 3.0, vel: 0.74 });
      steps[baseStep + 10].bass.push({ midi: approachPickup, durSteps: 1.5, vel: 0.78 }); // 8th-note pickup!
    } else if (gm.bass === 'electric_bass_finger' && (biome.id === 'mid_island_hub' || dna.era === 'modern_hub')) {
      steps[baseStep].bass.push({ midi: bassMidi, durSteps: 3.4, vel: 0.94 });
      steps[baseStep + 6].bass.push({ midi: bassMidi + 12, durSteps: 1.6, vel: 0.72 }); // Staccato octave pop
      steps[baseStep + 8].bass.push({ midi: bassMidi, durSteps: 3.6, vel: 0.84 });
      steps[baseStep + 12].bass.push({ midi: clampedPickup1, durSteps: 1.5, vel: 0.74 });
      steps[baseStep + 14].bass.push({ midi: approachPickup, durSteps: 1.6, vel: 0.80 }); // Stepwise pickup!
    } else {
      // Classic singing JRPG stepwise bassline tracking slash inversions + 8th pickup
      steps[baseStep].bass.push({ midi: bassMidi, durSteps: 5.6, vel: 0.92 });
      steps[baseStep + 6].bass.push({ midi: bassMidi, durSteps: 1.6, vel: 0.72 });
      steps[baseStep + 8].bass.push({ midi: clampedPickup1, durSteps: 3.5, vel: 0.80 });
      steps[baseStep + 12].bass.push({ midi: bassMidi, durSteps: 1.6, vel: 0.72 });
      steps[baseStep + 14].bass.push({ midi: approachPickup, durSteps: 1.6, vel: 0.82 }); // 8th pickup into next slash chord!
    }

    // Channel 3: Rolling Broken-Chord Harp / Nylon Guitar / Harpsichord Arpeggiator
    const use16ths = orch.arpSixteenths && (bar >= 8);
    const arpStride = use16ths ? 1 : 2;
    for (let off = 0; off < stepsPerBar; off += arpStride) {
      const idx = Math.floor(off / arpStride);
      if (biome.id === 'south_shore_bay' && !use16ths && bar < 8 && idx % 2 === 1) continue;
      const baseNote = voicing[arpSeq[idx % arpSeq.length] % voicing.length];
      const octLift = (isBridge || isClimax) && idx % 4 === 3 ? 12 : 0;
      const accent = off % 4 === 0 ? 0.78 : 0.66;
      steps[baseStep + off].arp.push({
        midi: baseNote + octLift,
        durSteps: gm.arp === 'orchestral_harp' ? 3.4 : use16ths ? 1.1 : 1.7,
        vel: isClimax ? Math.min(0.86, accent + 0.06) : accent,
      });
    }
  }

  // --- CHANNELS 1 (HERO LEAD) & 2 (CALL-AND-RESPONSE COUNTER-MELODY) ---
  const templatePool = stepsPerBar === 12 ? RHYTHM_TEMPLATES_TRIPLE : RHYTHM_TEMPLATES_44;
  const mainTemplate = rng.pick(templatePool);
  const bridgeTemplate = rng.pick(templatePool.filter((t) => t !== mainTemplate).length ? templatePool.filter((t) => t !== mainTemplate) : templatePool);

  const leadA = generateJrpgHeroSection(rng, barsA, keyRootMidi, 'A', stepsPerBar, mainTemplate);
  // A' keeps the signature Hero Motif intact with gentle upper ornaments!
  const leadAPrime = leadA.map((ev, idx) => ({
    ...ev,
    vel: Math.min(1.0, ev.vel + 0.04),
    midi: idx % 6 === 4 && ev.midi < 79 ? ev.midi + 2 : ev.midi,
  }));
  const leadB = generateJrpgHeroSection(rng, barsB, keyRootMidi, 'B', stepsPerBar, bridgeTemplate);
  const leadClimax = leadA.map((ev) => ({
    ...ev,
    midi: ev.midi <= 74 ? ev.midi + 12 : ev.midi, // Soaring orchestral octave lift!
    vel: Math.min(1.0, ev.vel + 0.07),
    voiceOverride: 'main',
  }));

  const sections = [
    { offset: 0, sec: 'A', bars: barsA, events: leadA },
    { offset: stepsPerBar * 8, sec: 'A_PRIME', bars: barsAPrime, events: leadAPrime },
    { offset: stepsPerBar * 16, sec: 'B', bars: barsB, events: leadB },
    { offset: stepsPerBar * 24, sec: 'CLIMAX', bars: barsClimax, events: leadClimax },
  ];

  for (const s of sections) {
    for (const ev of s.events) {
      const targetStep = s.offset + ev.step;
      if (targetStep < totalSteps) {
        steps[targetStep].lead.push(ev);
      }
    }
    const counterEvents = generateCallAndResponse(
      rng,
      s.events,
      s.bars,
      keyRootMidi,
      s.sec,
      stepsPerBar,
      orch.counterpointMode
    );
    for (const cev of counterEvents) {
      const targetStep = s.offset + cev.step;
      if (targetStep < totalSteps) {
        steps[targetStep].counter.push(cev);
      }
    }
  }

  // --- CHANNEL 6: DYNAMIC PERCUSSION + PITCHED TIMPANI FILLS (BARS 4, 8, 12, 16, 20, 24, 32) ---
  const { pattern, minorFill, majorFill } = buildDrumGroove(
    orch.drumStyle,
    orch.fillStyle,
    stepsPerBar,
    orch.drumBoost,
    rng
  );

  for (let bar = 0; bar < totalBars; bar++) {
    const isMajorFill = bar === 7 || bar === 15 || bar === 23 || bar === 31;
    const isMinorFill = bar === 3 || bar === 11 || bar === 19;
    const src = isMajorFill ? majorFill : isMinorFill ? minorFill : pattern;

    let timpRoot = keyRootMidi - 24 + all32Bars[bar].bass;
    while (timpRoot < 40) timpRoot += 12;
    while (timpRoot > 54) timpRoot -= 12;
    const timpFifth = timpRoot + 7;

    for (let s = 0; s < stepsPerBar; s++) {
      if (src[s].length) {
        for (const d of src[s]) {
          steps[bar * stepsPerBar + s].drums.push({
            piece: d.piece,
            vel: bar >= 24 ? Math.min(1.0, d.vel * 1.06) : d.vel,
            isFill: Boolean(d.isFill),
            midi: d.piece === 'timpani' ? (d.pitchRole === 'fifth' ? timpFifth : timpRoot) : null,
          });
        }
      }
    }
  }

  // --- TOWN DNA SIGNATURE LANDMARK SFX (Once every 8–12 bars on Foley bus) ---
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
    progressionId: mainProg.id,
    bridgeProgressionId: bridgeProg.id,
    seedNumber,
    bpm,
    keyName,
    meterLabel,
    stepsPerBar,
    totalBars,
    swing: orch.swing,
    gmInstruments: gm,
    instruments: fallback,
    dna,
    steps,
    totalSteps,
  };
}
