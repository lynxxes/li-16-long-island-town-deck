/**
 * LI-16 6-Axis Town Uniqueness Matrix & JRPG Motif Composer
 *
 * Ensures every single Long Island town has an unmistakably distinct musical identity
 * (like Pokémon Ruby/Sapphire towns) with zero neighboring-station clones:
 *   - Strong deterministic FNV-1a -> Mulberry32 hashing from `station.id + ":" + station.name`
 *   - 6 independent sub-seeds across:
 *       1. All 12 Chromatic Keys (C through B)
 *       2. 5 Tempo & Time Signature Feels (68–136 BPM, 4/4, 3/4, 6/8)
 *       3. 10 Distinct Drum & Bass Grooves
 *       4. 12 Distinct Lead + Counter-Melody GM Soundfont Pairings
 *       5. 10 Contrasting Melodic Contour Archetypes (no shared motifs)
 *       6. 10 Functional JRPG Chord Progressions (slash-chords, iv6, bII7, Lydian, Dorian)
 *   - Adjacent-Station Anti-Collision Guard: station `i` NEVER shares `leadInstrument`,
 *     `grooveId`, or `keyIndex` with station `i - 1` in the master atlas.
 *   - 5 Subtle Regional Leitmotifs (South Shore, North Shore, Mid-Island, East End, North Fork)
 *     woven softly on glockenspiel or orchestral_harp strictly at Bars 15–16 heading into Bridge.
 */

import { BIOMES } from '../data/biomes.js';
import { STATIONS } from '../data/atlas.js';
import { resolveTownDna } from '../data/townDna.js';
import { createSeededRng, deriveStationSubSeeds } from './prng.js';

// =========================================================================
// AXIS 1: ALL 12 CHROMATIC KEYS (Full Spread C through B)
// =========================================================================
const CHROMATIC_KEYS = [
  { name: 'C',  rootMidi: 60 },
  { name: 'Db', rootMidi: 61 },
  { name: 'D',  rootMidi: 62 },
  { name: 'Eb', rootMidi: 63 },
  { name: 'E',  rootMidi: 64 },
  { name: 'F',  rootMidi: 65 },
  { name: 'Gb', rootMidi: 66 },
  { name: 'G',  rootMidi: 67 },
  { name: 'Ab', rootMidi: 68 },
  { name: 'A',  rootMidi: 69 },
  { name: 'Bb', rootMidi: 70 },
  { name: 'B',  rootMidi: 71 },
];

// =========================================================================
// AXIS 2: 5 TEMPO & TIME SIGNATURE FEELS (68–136 BPM)
// =========================================================================
const TEMPO_FEELS = [
  { id: 'slow_ballad',     label: 'Ballad',    minBpm: 70,  maxBpm: 82,  stepsPerBar: 16, meters: ['4/4'],        swing: 0.06 },
  { id: 'village_waltz',   label: 'Waltz',     minBpm: 88,  maxBpm: 104, stepsPerBar: 12, meters: ['3/4', '6/8'], swing: 0.04 },
  { id: 'jrpg_promenade',  label: 'Promenade', minBpm: 96,  maxBpm: 112, stepsPerBar: 16, meters: ['4/4'],        swing: 0.04 },
  { id: 'swung_shuffle',   label: 'Shuffle',   minBpm: 106, maxBpm: 120, stepsPerBar: 16, meters: ['4/4'],        swing: 0.21 },
  { id: 'overworld_march', label: 'March',     minBpm: 122, maxBpm: 136, stepsPerBar: 16, meters: ['4/4'],        swing: 0.06 },
];

// =========================================================================
// AXIS 3: 10 DISTINCT DRUM & BASS GROOVES
// =========================================================================
const GROOVES = [
  { id: 'bossa_lite',          label: 'Bossa-Lite South Shore', fillStyle: 'snare_roll'    },
  { id: 'waltz_brush',         label: '3/4 Waltz Brush',        fillStyle: 'timpani_roll'  },
  { id: 'hoenn_march',         label: 'Hoenn Snare March',      fillStyle: 'march_fill'    },
  { id: 'boom_bap_commuter',   label: 'Boom-Bap Commuter',      fillStyle: 'snare_roll'    },
  { id: 'syncopated_citypop',  label: 'Syncopated City-Pop',    fillStyle: 'funk_fill'     },
  { id: 'timpani_pastoral',    label: 'Timpani Pastoral',       fillStyle: 'timpani_swell' },
  { id: 'halftime_dreamy',     label: 'Half-Time Dreamy',       fillStyle: 'timpani_roll'  },
  { id: 'jazzy_ride_swing',    label: 'Jazzy Ride Swing',       fillStyle: 'snare_roll'    },
  { id: 'driving_rail_16th',   label: 'Driving 16th-Note Rail', fillStyle: 'funk_fill'     },
  { id: 'sparse_acoustic_tap', label: 'Sparse Acoustic Tap',    fillStyle: 'snare_roll'    },
];

// =========================================================================
// AXIS 4: 12 DISTINCT LEAD + COUNTER-MELODY GM SOUNDFONT PAIRINGS
// =========================================================================
const PAIRINGS = [
  { id: 'flute_glock',     lead: 'pan_flute',             counter: 'glockenspiel',      bridgeLead: 'electric_piano_1',      arp: 'acoustic_guitar_nylon', chords: 'electric_piano_1',  bass: 'electric_bass_finger' },
  { id: 'horn_harp',       lead: 'french_horn',           counter: 'orchestral_harp',   bridgeLead: 'trumpet',               arp: 'orchestral_harp',       chords: 'string_ensemble_1', bass: 'acoustic_bass'        },
  { id: 'rhodes_trumpet',  lead: 'electric_piano_1',      counter: 'trumpet',           bridgeLead: 'pan_flute',             arp: 'acoustic_guitar_nylon', chords: 'string_ensemble_1', bass: 'electric_bass_finger' },
  { id: 'oboe_harpsi',     lead: 'oboe',                  counter: 'harpsichord',       bridgeLead: 'french_horn',           arp: 'harpsichord',           chords: 'string_ensemble_1', bass: 'acoustic_bass'        },
  { id: 'guitar_flute',    lead: 'acoustic_guitar_nylon', counter: 'pan_flute',         bridgeLead: 'oboe',                  arp: 'orchestral_harp',       chords: 'electric_piano_1',  bass: 'acoustic_bass'        },
  { id: 'trumpet_strings', lead: 'trumpet',               counter: 'string_ensemble_1', bridgeLead: 'french_horn',           arp: 'acoustic_guitar_nylon', chords: 'electric_piano_1',  bass: 'electric_bass_finger' },
  { id: 'glock_oboe',      lead: 'glockenspiel',          counter: 'oboe',              bridgeLead: 'pan_flute',             arp: 'orchestral_harp',       chords: 'string_ensemble_1', bass: 'acoustic_bass'        },
  { id: 'harpsi_chimes',   lead: 'harpsichord',           counter: 'tubular_bells',     bridgeLead: 'oboe',                  arp: 'orchestral_harp',       chords: 'string_ensemble_1', bass: 'acoustic_bass'        },
  { id: 'horn_glock',      lead: 'french_horn',           counter: 'glockenspiel',      bridgeLead: 'oboe',                  arp: 'acoustic_guitar_nylon', chords: 'string_ensemble_1', bass: 'electric_bass_finger' },
  { id: 'oboe_chimes',     lead: 'oboe',                  counter: 'tubular_bells',     bridgeLead: 'french_horn',           arp: 'orchestral_harp',       chords: 'string_ensemble_1', bass: 'acoustic_bass'        },
  { id: 'flute_harp',      lead: 'pan_flute',             counter: 'orchestral_harp',   bridgeLead: 'acoustic_guitar_nylon', arp: 'acoustic_guitar_nylon', chords: 'string_ensemble_1', bass: 'acoustic_bass'        },
  { id: 'trumpet_glock',   lead: 'trumpet',               counter: 'glockenspiel',      bridgeLead: 'electric_piano_1',      arp: 'harpsichord',           chords: 'electric_piano_1',  bass: 'electric_bass_finger' },
  { id: 'rhodes_flute',    lead: 'electric_piano_1',      counter: 'pan_flute',         bridgeLead: 'glockenspiel',          arp: 'acoustic_guitar_nylon', chords: 'electric_piano_1',  bass: 'acoustic_bass'        },
];

const GM_TO_FALLBACK = {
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

// =========================================================================
// AXIS 5: 10 CONTRASTING MELODIC CONTOUR ARCHETYPES (No Shared Motifs)
// Each defines distinct 4/4 & 3/4-6/8 2-bar rhythmic phrasing, interval contour,
// articulation profile, and breathing rests.
// =========================================================================
const CONTOURS = [
  {
    id: 'ascending_fanfare_leap',
    bias: +3,
    counterpoint: false,
    r44: [
      { step: 0,  dur: 3, role: 'strong',   artic: 0.88, velMult: 0.98, dir: 0  },
      { step: 3,  dur: 1, role: 'pass',     artic: 0.52, velMult: 0.72, dir: +2 },
      { step: 4,  dur: 4, role: 'strong',   artic: 0.92, velMult: 0.94, dir: +5 },
      { step: 8,  dur: 6, role: 'resolve',  artic: 0.95, velMult: 0.96, dir: +2 },
      { step: 14, dur: 2, role: 'approach', artic: 0.58, velMult: 0.74, dir: +1 },
      { step: 16, dur: 8, role: 'strong',   artic: 0.95, velMult: 1.00, dir: +3 },
    ],
    r12: [
      { step: 0,  dur: 4, role: 'strong',   artic: 0.90, velMult: 0.98, dir: 0  },
      { step: 4,  dur: 2, role: 'pass',     artic: 0.55, velMult: 0.74, dir: +4 },
      { step: 6,  dur: 4, role: 'strong',   artic: 0.92, velMult: 0.94, dir: +3 },
      { step: 10, dur: 2, role: 'approach', artic: 0.60, velMult: 0.72, dir: +1 },
      { step: 12, dur: 6, role: 'strong',   artic: 0.95, velMult: 1.00, dir: +2 },
    ],
  },
  {
    id: 'descending_nostalgic_cascade',
    bias: +4,
    counterpoint: false,
    r44: [
      { step: 0,  dur: 6, role: 'strong',   artic: 0.95, velMult: 0.96, dir: 0  },
      { step: 6,  dur: 2, role: 'pass',     artic: 0.72, velMult: 0.76, dir: -2 },
      { step: 8,  dur: 4, role: 'strong',   artic: 0.92, velMult: 0.88, dir: -2 },
      { step: 12, dur: 4, role: 'resolve',  artic: 0.90, velMult: 0.82, dir: -2 },
      { step: 16, dur: 6, role: 'strong',   artic: 0.95, velMult: 0.92, dir: -1 },
      { step: 22, dur: 2, role: 'resolve',  artic: 0.85, velMult: 0.76, dir: -2 },
    ],
    r12: [
      { step: 0,  dur: 6, role: 'strong',   artic: 0.95, velMult: 0.96, dir: 0  },
      { step: 6,  dur: 2, role: 'pass',     artic: 0.72, velMult: 0.74, dir: -2 },
      { step: 8,  dur: 4, role: 'resolve',  artic: 0.90, velMult: 0.84, dir: -2 },
      { step: 12, dur: 6, role: 'strong',   artic: 0.95, velMult: 0.92, dir: -2 },
    ],
  },
  {
    id: 'syncopated_call_response',
    bias: 0,
    counterpoint: false,
    r44: [
      { step: 0,  dur: 3, role: 'strong',   artic: 0.75, velMult: 0.96, dir: 0  },
      { step: 3,  dur: 3, role: 'pass',     artic: 0.65, velMult: 0.78, dir: +2 },
      { step: 6,  dur: 2, role: 'strong',   artic: 0.55, velMult: 0.84, dir: +2 },
      { step: 8,  dur: 4, role: 'resolve',  artic: 0.90, velMult: 0.90, dir: -1 },
      { step: 14, dur: 2, role: 'approach', artic: 0.52, velMult: 0.70, dir: +1 },
      { step: 16, dur: 4, role: 'strong',   artic: 0.88, velMult: 0.98, dir: +2 },
      // Steps 20..31: wide breathing rest for bold Counter-Melody response!
    ],
    r12: [
      { step: 0,  dur: 3, role: 'strong',   artic: 0.78, velMult: 0.96, dir: 0  },
      { step: 3,  dur: 3, role: 'pass',     artic: 0.60, velMult: 0.76, dir: +2 },
      { step: 6,  dur: 4, role: 'resolve',  artic: 0.88, velMult: 0.86, dir: -1 },
      { step: 12, dur: 4, role: 'strong',   artic: 0.90, velMult: 0.98, dir: +2 },
    ],
  },
  {
    id: 'playful_staccato_skip',
    bias: +1,
    counterpoint: false,
    r44: [
      { step: 0,  dur: 2, role: 'strong',   artic: 0.52, velMult: 0.94, dir: 0  },
      { step: 4,  dur: 2, role: 'pass',     artic: 0.50, velMult: 0.76, dir: +4 },
      { step: 6,  dur: 2, role: 'strong',   artic: 0.55, velMult: 0.84, dir: -3 },
      { step: 8,  dur: 2, role: 'strong',   artic: 0.52, velMult: 0.90, dir: +5 },
      { step: 12, dur: 2, role: 'resolve',  artic: 0.58, velMult: 0.80, dir: -2 },
      { step: 16, dur: 2, role: 'strong',   artic: 0.52, velMult: 0.98, dir: +3 },
      { step: 20, dur: 4, role: 'resolve',  artic: 0.85, velMult: 0.86, dir: -2 },
    ],
    r12: [
      { step: 0,  dur: 2, role: 'strong',   artic: 0.52, velMult: 0.94, dir: 0  },
      { step: 4,  dur: 2, role: 'pass',     artic: 0.50, velMult: 0.76, dir: +4 },
      { step: 8,  dur: 2, role: 'resolve',  artic: 0.55, velMult: 0.84, dir: -2 },
      { step: 12, dur: 2, role: 'strong',   artic: 0.52, velMult: 0.98, dir: +3 },
      { step: 16, dur: 4, role: 'resolve',  artic: 0.85, velMult: 0.86, dir: -2 },
    ],
  },
  {
    id: 'sweeping_long_legato',
    bias: +2,
    counterpoint: false,
    r44: [
      { step: 0,  dur: 8, role: 'strong',   artic: 0.96, velMult: 0.94, dir: 0  },
      { step: 8,  dur: 6, role: 'resolve',  artic: 0.95, velMult: 0.86, dir: +3 },
      { step: 14, dur: 2, role: 'approach', artic: 0.80, velMult: 0.72, dir: +1 },
      { step: 16, dur: 8, role: 'strong',   artic: 0.96, velMult: 1.00, dir: +2 },
    ],
    r12: [
      { step: 0,  dur: 8, role: 'strong',   artic: 0.96, velMult: 0.94, dir: 0  },
      { step: 8,  dur: 4, role: 'approach', artic: 0.85, velMult: 0.78, dir: +2 },
      { step: 12, dur: 8, role: 'strong',   artic: 0.96, velMult: 1.00, dir: +2 },
    ],
  },
  {
    id: 'arpeggiated_harp_hook',
    bias: -1,
    counterpoint: false,
    r44: [
      { step: 0,  dur: 2, role: 'strong',   artic: 0.88, velMult: 0.92, dir: 0  },
      { step: 2,  dur: 2, role: 'pass',     artic: 0.85, velMult: 0.76, dir: +3 },
      { step: 4,  dur: 2, role: 'strong',   artic: 0.88, velMult: 0.84, dir: +4 },
      { step: 6,  dur: 2, role: 'pass',     artic: 0.85, velMult: 0.80, dir: +3 },
      { step: 8,  dur: 6, role: 'strong',   artic: 0.95, velMult: 0.98, dir: +2 },
      { step: 16, dur: 6, role: 'resolve',  artic: 0.95, velMult: 0.92, dir: -3 },
    ],
    r12: [
      { step: 0,  dur: 2, role: 'strong',   artic: 0.88, velMult: 0.92, dir: 0  },
      { step: 2,  dur: 2, role: 'pass',     artic: 0.85, velMult: 0.76, dir: +3 },
      { step: 4,  dur: 2, role: 'strong',   artic: 0.88, velMult: 0.86, dir: +4 },
      { step: 6,  dur: 6, role: 'resolve',  artic: 0.95, velMult: 0.96, dir: +2 },
      { step: 12, dur: 6, role: 'strong',   artic: 0.95, velMult: 0.90, dir: -3 },
    ],
  },
  {
    id: 'jazzy_pickup_groove',
    bias: 0,
    counterpoint: false,
    r44: [
      { step: 0,  dur: 4, role: 'strong',   artic: 0.82, velMult: 0.94, dir: 0  },
      { step: 6,  dur: 2, role: 'approach', artic: 0.55, velMult: 0.72, dir: +2 },
      { step: 8,  dur: 3, role: 'strong',   artic: 0.76, velMult: 0.90, dir: +1 },
      { step: 11, dur: 3, role: 'pass',     artic: 0.68, velMult: 0.78, dir: -2 },
      { step: 14, dur: 2, role: 'approach', artic: 0.55, velMult: 0.70, dir: +1 },
      { step: 16, dur: 5, role: 'strong',   artic: 0.92, velMult: 0.98, dir: +2 },
      { step: 21, dur: 3, role: 'resolve',  artic: 0.80, velMult: 0.82, dir: -1 },
    ],
    r12: [
      { step: 0,  dur: 4, role: 'strong',   artic: 0.82, velMult: 0.94, dir: 0  },
      { step: 6,  dur: 2, role: 'approach', artic: 0.55, velMult: 0.72, dir: +2 },
      { step: 8,  dur: 2, role: 'resolve',  artic: 0.74, velMult: 0.84, dir: -1 },
      { step: 10, dur: 2, role: 'approach', artic: 0.55, velMult: 0.70, dir: +1 },
      { step: 12, dur: 6, role: 'strong',   artic: 0.92, velMult: 0.98, dir: +2 },
    ],
  },
  {
    id: 'question_answer_duet',
    bias: +1,
    counterpoint: false,
    r44: [
      { step: 0,  dur: 4, role: 'strong',   artic: 0.90, velMult: 0.92, dir: 0  },
      { step: 4,  dur: 4, role: 'pass',     artic: 0.85, velMult: 0.84, dir: +2 },
      { step: 8,  dur: 4, role: 'strong',   artic: 0.92, velMult: 0.96, dir: +3 }, // Bar 1 upward question!
      { step: 16, dur: 4, role: 'strong',   artic: 0.90, velMult: 0.94, dir: -2 }, // Bar 2 warm resolving answer!
      { step: 20, dur: 2, role: 'pass',     artic: 0.75, velMult: 0.78, dir: -2 },
      { step: 22, dur: 4, role: 'resolve',  artic: 0.95, velMult: 0.88, dir: -1 },
    ],
    r12: [
      { step: 0,  dur: 4, role: 'strong',   artic: 0.90, velMult: 0.92, dir: 0  },
      { step: 4,  dur: 4, role: 'strong',   artic: 0.92, velMult: 0.96, dir: +3 },
      { step: 12, dur: 4, role: 'strong',   artic: 0.90, velMult: 0.94, dir: -2 },
      { step: 16, dur: 4, role: 'resolve',  artic: 0.95, velMult: 0.88, dir: -2 },
    ],
  },
  {
    id: 'baroque_stepwise_counterpoint',
    bias: +1,
    counterpoint: true,
    r44: [
      { step: 0,  dur: 4, role: 'strong',   artic: 0.86, velMult: 0.94, dir: 0  },
      { step: 4,  dur: 2, role: 'pass',     artic: 0.72, velMult: 0.78, dir: +2 },
      { step: 6,  dur: 2, role: 'pass',     artic: 0.72, velMult: 0.80, dir: +1 },
      { step: 8,  dur: 4, role: 'strong',   artic: 0.90, velMult: 0.92, dir: +2 },
      { step: 12, dur: 2, role: 'pass',     artic: 0.70, velMult: 0.76, dir: -2 },
      { step: 14, dur: 2, role: 'approach', artic: 0.70, velMult: 0.74, dir: -1 },
      { step: 16, dur: 6, role: 'resolve',  artic: 0.94, velMult: 0.98, dir: +1 },
    ],
    r12: [
      { step: 0,  dur: 4, role: 'strong',   artic: 0.86, velMult: 0.94, dir: 0  },
      { step: 4,  dur: 2, role: 'pass',     artic: 0.72, velMult: 0.78, dir: +2 },
      { step: 6,  dur: 2, role: 'pass',     artic: 0.72, velMult: 0.80, dir: +1 },
      { step: 8,  dur: 2, role: 'resolve',  artic: 0.78, velMult: 0.84, dir: -2 },
      { step: 10, dur: 2, role: 'approach', artic: 0.70, velMult: 0.74, dir: -1 },
      { step: 12, dur: 6, role: 'strong',   artic: 0.94, velMult: 0.98, dir: +1 },
    ],
  },
  {
    id: 'dorian_folk_jig',
    bias: 0,
    counterpoint: false,
    r44: [
      { step: 0,  dur: 4, role: 'strong',   artic: 0.84, velMult: 0.96, dir: 0  },
      { step: 4,  dur: 2, role: 'pass',     artic: 0.62, velMult: 0.76, dir: +2 },
      { step: 6,  dur: 2, role: 'resolve',  artic: 0.65, velMult: 0.82, dir: -2 },
      { step: 8,  dur: 4, role: 'strong',   artic: 0.88, velMult: 0.92, dir: +5 },
      { step: 14, dur: 2, role: 'approach', artic: 0.58, velMult: 0.74, dir: -2 },
      { step: 16, dur: 6, role: 'strong',   artic: 0.92, velMult: 0.98, dir: -1 },
    ],
    r12: [
      { step: 0,  dur: 3, role: 'strong',   artic: 0.82, velMult: 0.96, dir: 0  },
      { step: 3,  dur: 1, role: 'pass',     artic: 0.52, velMult: 0.70, dir: +2 },
      { step: 4,  dur: 2, role: 'pass',     artic: 0.60, velMult: 0.80, dir: +2 },
      { step: 6,  dur: 4, role: 'strong',   artic: 0.88, velMult: 0.92, dir: +3 },
      { step: 10, dur: 2, role: 'approach', artic: 0.58, velMult: 0.74, dir: -2 },
      { step: 12, dur: 6, role: 'resolve',  artic: 0.92, velMult: 0.98, dir: -1 },
    ],
  },
];

// =========================================================================
// AXIS 6: 10 FUNCTIONAL JRPG 8-BAR CHORD PROGRESSIONS
// =========================================================================
const MAJOR_SCALE = [0, 2, 4, 5, 7, 9, 11];
const LYDIAN_SCALE = [0, 2, 4, 6, 7, 9, 11];
const DORIAN_SCALE = [0, 2, 3, 5, 7, 9, 10];
const NAT_MINOR_SCALE = [0, 2, 3, 5, 7, 8, 10];
const HARM_MINOR_SCALE = [0, 2, 3, 5, 7, 8, 11];

const JRPG_PROGRESSIONS = {
  royal_road: {
    id: 'royal_road',
    quality: 'MAJ',
    isMinor: false,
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
  descending_walkdown: {
    id: 'descending_walkdown',
    quality: 'MAJ',
    isMinor: false,
    bridgeAlt: 'royal_road',
    bars: [
      { sym: 'I',      bass: 0,   tones: [0, 4, 7, 2], targets: [4, 2, 7], scale: MAJOR_SCALE },
      { sym: 'V/7',    bass: -1,  tones: [11, 2, 7, 9], targets: [2, 9, 11], scale: MAJOR_SCALE },
      { sym: 'vi7',    bass: -3,  tones: [9, 0, 4, 7], targets: [0, 7, 11], scale: MAJOR_SCALE },
      { sym: 'V',      bass: -5,  tones: [7, 11, 2, 9], targets: [11, 9, 2], scale: MAJOR_SCALE },
      { sym: 'IVmaj7', bass: -7,  tones: [5, 9, 0, 4], targets: [9, 4, 7], scale: MAJOR_SCALE },
      { sym: 'I/3',    bass: -8,  tones: [4, 7, 0, 2], targets: [7, 2, 4], scale: MAJOR_SCALE },
      { sym: 'ii7',    bass: -10, tones: [2, 5, 9, 0], targets: [5, 0, 4], scale: MAJOR_SCALE },
      { sym: 'V7sus4', bass: -5,  tones: [7, 0, 2, 5], targets: [0, 5, 9], scale: MAJOR_SCALE },
    ],
  },
  borrowed_minor: {
    id: 'borrowed_minor',
    quality: 'MAJ',
    isMinor: false,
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
  hoenn_heroic: {
    id: 'hoenn_heroic',
    quality: 'MAJ',
    isMinor: false,
    bridgeAlt: 'lydian_wonder',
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
  golden_sun_dorian: {
    id: 'golden_sun_dorian',
    quality: 'DOR',
    isMinor: true,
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
  baroque_manor: {
    id: 'baroque_manor',
    quality: 'MIN',
    isMinor: true,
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
  city_pop_groove: {
    id: 'city_pop_groove',
    quality: 'MAJ',
    isMinor: false,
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
  sanctuary_dungeon: {
    id: 'sanctuary_dungeon',
    quality: 'HMIN',
    isMinor: true,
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
  // 9. Lydian Coastal Wonder (#4 Sunrise Lift!)
  lydian_wonder: {
    id: 'lydian_wonder',
    quality: 'LYD',
    isMinor: false,
    bridgeAlt: 'hoenn_heroic',
    bars: [
      { sym: 'Imaj7',  bass: 0,  tones: [0, 4, 7, 11], targets: [4, 11, 6], scale: LYDIAN_SCALE },
      { sym: 'II/1',   bass: 0,  tones: [2, 6, 9, 0],  targets: [6, 9, 2],  scale: LYDIAN_SCALE },
      { sym: 'Imaj7',  bass: 0,  tones: [0, 4, 7, 11], targets: [11, 6, 4], scale: LYDIAN_SCALE },
      { sym: 'II7',    bass: 2,  tones: [2, 6, 9, 0],  targets: [6, 0, 9],  scale: LYDIAN_SCALE },
      { sym: '#ivø7',  bass: 6,  tones: [6, 9, 0, 4],  targets: [9, 4, 0],  scale: LYDIAN_SCALE },
      { sym: 'IVmaj7', bass: 5,  tones: [5, 9, 0, 4],  targets: [9, 4, 7],  scale: MAJOR_SCALE  },
      { sym: 'ii7',    bass: 2,  tones: [2, 5, 9, 0],  targets: [5, 0, 4],  scale: MAJOR_SCALE  },
      { sym: 'V7sus4', bass: -5, tones: [7, 0, 2, 5],  targets: [0, 5, 9],  scale: MAJOR_SCALE  },
    ],
  },
  // 10. Classic JRPG Town Waltz / Pastoral Nostalgia
  waltz_nostalgia: {
    id: 'waltz_nostalgia',
    quality: 'MAJ',
    isMinor: false,
    bridgeAlt: 'borrowed_minor',
    bars: [
      { sym: 'Imaj7',  bass: 0,  tones: [0, 4, 7, 11], targets: [4, 11, 2], scale: MAJOR_SCALE },
      { sym: 'vi7',    bass: -3, tones: [9, 0, 4, 7],  targets: [0, 7, 4],  scale: MAJOR_SCALE },
      { sym: 'IVmaj7', bass: -7, tones: [5, 9, 0, 4],  targets: [9, 4, 7],  scale: MAJOR_SCALE },
      { sym: 'V/4',    bass: -7, tones: [7, 11, 2, 9], targets: [11, 9, 2], scale: MAJOR_SCALE },
      { sym: 'iii7',   bass: -8, tones: [4, 7, 11, 2], targets: [7, 2, 11], scale: MAJOR_SCALE },
      { sym: 'vi7',    bass: -3, tones: [9, 0, 4, 7],  targets: [0, 7, 11], scale: MAJOR_SCALE },
      { sym: 'ii9',    bass: -10,tones: [2, 5, 0, 4],  targets: [5, 4, 0],  scale: MAJOR_SCALE },
      { sym: 'V7',     bass: -5, tones: [7, 11, 2, 5], targets: [11, 5, 9], scale: MAJOR_SCALE },
    ],
  },
};

const PROGRESSION_IDS = Object.keys(JRPG_PROGRESSIONS);

// =========================================================================
// 5 SUBTLE REGIONAL LEITMOTIFS (Area Thread — Woven softly at Bars 15–16 ONLY!)
// 4-note pitch motifs in semitone intervals relative to tonic (auto-adapted for minor keys)
// =========================================================================
const REGIONAL_LEITMOTIFS = {
  south_shore: {
    id: 'south_shore',
    name: 'South Shore',
    instrument: 'glockenspiel',
    notesMajor: [4, 7, 11, 14], // Warm sunlit Maj9 bay shimmer (3 -> 5 -> 7 -> 9)
    notesMinor: [3, 7, 10, 14],
  },
  north_shore: {
    id: 'north_shore',
    name: 'North Shore',
    instrument: 'orchestral_harp',
    notesMajor: [0, 7, 11, 12], // Regal Gold Coast rising 5th-7th-octave chime
    notesMinor: [0, 7, 10, 12],
  },
  mid_island: {
    id: 'mid_island',
    name: 'Mid-Island',
    instrument: 'glockenspiel',
    notesMajor: [2, 5, 9, 12],  // Crisp commuter 4-note rising urban chime
    notesMinor: [2, 5, 8, 12],
  },
  east_end: {
    id: 'east_end',
    name: 'East End',
    instrument: 'orchestral_harp',
    notesMajor: [0, 2, 7, 9],   // Expansive Atlantic horizon open-fifth echo
    notesMinor: [0, 2, 7, 10],
  },
  north_fork: {
    id: 'north_fork',
    name: 'North Fork',
    instrument: 'glockenspiel',
    notesMajor: [4, 2, 7, 12],  // Golden Sun pastoral harvest chime
    notesMinor: [3, 2, 7, 12],
  },
};

function getStationRegion(station) {
  const b = station.biome || 'south_shore_bay';
  if (b === 'north_shore_gold_coast') return 'north_shore';
  if (b === 'mid_island_hub') return 'mid_island';
  if (b === 'north_fork_pastoral' || b === 'farm_harvest') return 'north_fork';
  if (b === 'east_end_montauk') return 'east_end';
  if (b === 'landmark_sanctuary') {
    const t = String(station.township || '').toLowerCase();
    if (t.includes('east hampton') || t.includes('southampton')) return 'east_end';
    if (t.includes('southold') || t.includes('riverhead')) return 'north_fork';
    if (t.includes('huntington') || t.includes('oyster bay') || t.includes('north hempstead') || t.includes('smithtown')) {
      return 'north_shore';
    }
    return 'south_shore';
  }
  return 'south_shore';
}

// =========================================================================
// GENTLE BIOME/ERA WEIGHTING (Never hardcoded to a single preset!)
// =========================================================================

function pickKeyIndex(subSeed) {
  const rng = createSeededRng(subSeed);
  return rng.int(0, 11);
}

function pickTempoFeel(subSeed, biomeId, dna) {
  const rng = createSeededRng(subSeed);
  const weights = TEMPO_FEELS.map((feel) => {
    let w = 1.0; // Every feel stays reachable for true town-by-town surprise!
    if (dna.era === 'colonial_1600s' && feel.id === 'village_waltz') w += 2.2;
    if (dna.era === 'maritime_1800s' && (feel.id === 'village_waltz' || feel.id === 'jrpg_promenade')) w += 1.2;
    if (dna.era === 'gilded_age' && (feel.id === 'slow_ballad' || feel.id === 'village_waltz')) w += 1.4;
    if (dna.era === 'midcentury_boom' && (feel.id === 'swung_shuffle' || feel.id === 'jrpg_promenade')) w += 1.4;
    if (dna.era === 'modern_hub' && (feel.id === 'overworld_march' || feel.id === 'swung_shuffle')) w += 1.5;
    if (biomeId === 'south_shore_bay' && (feel.id === 'slow_ballad' || feel.id === 'swung_shuffle')) w += 1.1;
    if ((biomeId === 'east_end_montauk' || biomeId === 'beach_overworld') && feel.id === 'overworld_march') w += 1.3;
    if (dna.trait === 'folklore_eerie' && feel.id === 'slow_ballad') w += 1.8;
    if (dna.trait === 'aviation_rail' && feel.id === 'overworld_march') w += 1.6;
    return { item: feel, weight: w };
  });
  const feel = rng.weightedPick(weights);
  const bpm = rng.int(feel.minBpm, feel.maxBpm);
  const meterLabel = rng.pick(feel.meters);
  return { feel, bpm, meterLabel };
}

function pickGroove(subSeed, biomeId, dna, stepsPerBar) {
  const rng = createSeededRng(subSeed);
  const weights = GROOVES.map((g) => {
    let w = 1.0;
    if (stepsPerBar === 12 && (g.id === 'waltz_brush' || g.id === 'timpani_pastoral' || g.id === 'sparse_acoustic_tap')) w += 2.2;
    if (biomeId === 'south_shore_bay' && (g.id === 'bossa_lite' || g.id === 'boom_bap_commuter' || g.id === 'jazzy_ride_swing')) w += 1.4;
    if (biomeId === 'mid_island_hub' && (g.id === 'syncopated_citypop' || g.id === 'driving_rail_16th' || g.id === 'boom_bap_commuter')) w += 1.5;
    if ((biomeId === 'beach_overworld' || biomeId === 'east_end_montauk') && (g.id === 'hoenn_march' || g.id === 'bossa_lite')) w += 1.4;
    if ((biomeId === 'north_fork_pastoral' || biomeId === 'farm_harvest') && (g.id === 'timpani_pastoral' || g.id === 'sparse_acoustic_tap')) w += 1.4;
    if (dna.trait === 'folklore_eerie' && (g.id === 'halftime_dreamy' || g.id === 'timpani_pastoral')) w += 1.5;
    if (dna.trait === 'nightlife_arts' && (g.id === 'jazzy_ride_swing' || g.id === 'syncopated_citypop')) w += 1.5;
    if (dna.trait === 'aviation_rail' && (g.id === 'driving_rail_16th' || g.id === 'hoenn_march')) w += 1.5;
    return { item: g, weight: w };
  });
  return rng.weightedPick(weights);
}

function pickPairing(subSeed, biomeId, dna) {
  const rng = createSeededRng(subSeed);
  const weights = PAIRINGS.map((p) => {
    let w = 1.0;
    if (dna.era === 'colonial_1600s' && (p.id === 'oboe_harpsi' || p.id === 'harpsi_chimes' || p.id === 'guitar_flute')) w += 1.6;
    if (dna.era === 'gilded_age' && (p.id === 'horn_harp' || p.id === 'glock_oboe' || p.id === 'oboe_harpsi')) w += 1.5;
    if (dna.era === 'modern_hub' && (p.id === 'rhodes_trumpet' || p.id === 'trumpet_strings' || p.id === 'trumpet_glock')) w += 1.5;
    if (biomeId === 'south_shore_bay' && (p.id === 'flute_glock' || p.id === 'rhodes_trumpet' || p.id === 'guitar_flute')) w += 1.4;
    if (biomeId === 'east_end_montauk' && (p.id === 'horn_harp' || p.id === 'horn_glock' || p.id === 'trumpet_strings')) w += 1.5;
    if (dna.trait === 'folklore_eerie' && (p.id === 'oboe_chimes' || p.id === 'harpsi_chimes')) w += 2.2;
    if (dna.trait === 'aviation_rail' && (p.id === 'trumpet_strings' || p.id === 'trumpet_glock' || p.id === 'horn_glock')) w += 1.6;
    if (dna.trait === 'academic_historic' && (p.id === 'oboe_harpsi' || p.id === 'glock_oboe')) w += 1.5;
    return { item: p, weight: w };
  });
  return rng.weightedPick(weights);
}

function pickContour(subSeed, dna) {
  const rng = createSeededRng(subSeed);
  const weights = CONTOURS.map((c) => {
    let w = 1.0;
    if (dna.trait === 'academic_historic' && c.id === 'baroque_stepwise_counterpoint') w += 1.6;
    if (dna.trait === 'nightlife_arts' && (c.id === 'jazzy_pickup_groove' || c.id === 'syncopated_call_response')) w += 1.5;
    if (dna.trait === 'aviation_rail' && c.id === 'ascending_fanfare_leap') w += 1.5;
    if (dna.era === 'colonial_1600s' && (c.id === 'dorian_folk_jig' || c.id === 'baroque_stepwise_counterpoint')) w += 1.4;
    if (dna.trait === 'folklore_eerie' && (c.id === 'sweeping_long_legato' || c.id === 'descending_nostalgic_cascade')) w += 1.4;
    return { item: c, weight: w };
  });
  return rng.weightedPick(weights);
}

function pickProgression(subSeed, biomeId, dna) {
  const rng = createSeededRng(subSeed);
  const weights = PROGRESSION_IDS.map((pid) => {
    if (dna.trait === 'folklore_eerie') {
      if (pid === 'sanctuary_dungeon' || pid === 'baroque_manor') return { item: pid, weight: 5.0 };
      if (pid === 'golden_sun_dorian' || pid === 'borrowed_minor') return { item: pid, weight: 3.0 };
      return { item: pid, weight: 0.1 };
    }
    let w = 1.0;
    if (biomeId === 'south_shore_bay' && (pid === 'royal_road' || pid === 'descending_walkdown' || pid === 'borrowed_minor')) w += 1.4;
    if (biomeId === 'north_shore_gold_coast' && (pid === 'baroque_manor' || pid === 'waltz_nostalgia' || pid === 'lydian_wonder')) w += 1.4;
    if ((biomeId === 'east_end_montauk' || biomeId === 'beach_overworld') && (pid === 'hoenn_heroic' || pid === 'lydian_wonder' || pid === 'borrowed_minor')) w += 1.5;
    if ((biomeId === 'north_fork_pastoral' || biomeId === 'farm_harvest') && (pid === 'golden_sun_dorian' || pid === 'waltz_nostalgia' || pid === 'royal_road')) w += 1.5;
    if (biomeId === 'mid_island_hub' && (pid === 'city_pop_groove' || pid === 'royal_road' || pid === 'hoenn_heroic')) w += 1.5;
    return { item: pid, weight: w };
  });
  return rng.weightedPick(weights);
}

// =========================================================================
// ADJACENT-STATION ANTI-COLLISION GUARD (Zero Neighbor Clones Across Atlas!)
// =========================================================================

let atlasIdentityCache = null;

function resolveStationIdentityRaw(station, seedNumber, prevIdentity = null) {
  const biomeId = station.biome || 'south_shore_bay';
  const dna = resolveTownDna(station);
  const sub = deriveStationSubSeeds(station, seedNumber);
  const isCornerCafe = dna.signatureSfx === 'cafe_chime' || station.spriteType === 'corner_cafe';

  // Axis 2: Tempo & Meter Feel (cozy 88–98 BPM mellow café sway for corner_cafe businesses)
  let { feel, bpm, meterLabel } = pickTempoFeel(sub.tempoFeel, biomeId, dna);
  if (isCornerCafe) {
    feel = TEMPO_FEELS.find((f) => f.id === 'swung_shuffle') || feel;
    const cafeRng = createSeededRng(sub.tempoFeel);
    bpm = cafeRng.int(88, 98);
    meterLabel = '4/4';
  }

  // Axis 1: Key (guaranteed != prev.keyIndex)
  let keyBump = 0;
  let keyIndex = pickKeyIndex(sub.key);
  while (prevIdentity && keyIndex === prevIdentity.keyIndex && keyBump < 24) {
    keyBump++;
    keyIndex = pickKeyIndex((sub.key + Math.imul(keyBump, 0x9e3779b1)) >>> 0);
  }

  // Axis 3: Drum & Bass Groove (guaranteed != prev.grooveId)
  let grooveBump = 0;
  let groove = isCornerCafe
    ? GROOVES.find((g) => g.id === 'jazzy_ride_swing') || pickGroove(sub.groove, biomeId, dna, feel.stepsPerBar)
    : pickGroove(sub.groove, biomeId, dna, feel.stepsPerBar);
  if (isCornerCafe && prevIdentity && groove.id === prevIdentity.grooveId) {
    groove = GROOVES.find((g) => g.id === 'bossa_lite') || groove;
  }
  while (prevIdentity && groove.id === prevIdentity.grooveId && grooveBump < 24) {
    grooveBump++;
    groove = pickGroove((sub.groove + Math.imul(grooveBump, 0x9e3779b1)) >>> 0, biomeId, dna, feel.stepsPerBar);
  }

  // Axis 4: Lead + Counter-Melody Pairing (guaranteed leadInstrument != prev.leadInstrument)
  let pairingBump = 0;
  let pairing = isCornerCafe
    ? PAIRINGS.find((p) => p.id === 'rhodes_flute') || pickPairing(sub.pairing, biomeId, dna)
    : pickPairing(sub.pairing, biomeId, dna);
  if (isCornerCafe && prevIdentity && pairing.lead === prevIdentity.leadInstrument) {
    pairing = PAIRINGS.find((p) => p.id === 'flute_glock') || pairing;
  }
  while (prevIdentity && pairing.lead === prevIdentity.leadInstrument && pairingBump < 24) {
    pairingBump++;
    pairing = pickPairing((sub.pairing + Math.imul(pairingBump, 0x9e3779b1)) >>> 0, biomeId, dna);
  }

  // Axis 5: Melodic Contour Archetype (also avoid adjacent duplicate motifs!)
  let contourBump = 0;
  let contour = isCornerCafe
    ? CONTOURS.find((c) => c.id === 'jazzy_pickup_groove') || pickContour(sub.contour, dna)
    : pickContour(sub.contour, dna);
  if (isCornerCafe && prevIdentity && contour.id === prevIdentity.contourId) {
    contour = CONTOURS.find((c) => c.id === 'syncopated_call_response') || contour;
  }
  while (prevIdentity && contour.id === prevIdentity.contourId && contourBump < 24) {
    contourBump++;
    contour = pickContour((sub.contour + Math.imul(contourBump, 0x9e3779b1)) >>> 0, dna);
  }

  // Axis 6: Functional JRPG Chord Progression (jazzy 9th/Maj7 progressions for corner_cafe)
  let progBump = 0;
  let progressionId = isCornerCafe ? 'city_pop_groove' : pickProgression(sub.progression, biomeId, dna);
  if (isCornerCafe && prevIdentity && progressionId === prevIdentity.progressionId) {
    progressionId = 'royal_road';
  }
  while (prevIdentity && progressionId === prevIdentity.progressionId && progBump < 24) {
    progBump++;
    progressionId = pickProgression((sub.progression + Math.imul(progBump, 0x9e3779b1)) >>> 0, biomeId, dna);
  }

  return {
    keyIndex,
    keyObj: CHROMATIC_KEYS[keyIndex],
    feel,
    bpm,
    meterLabel,
    stepsPerBar: feel.stepsPerBar,
    grooveId: groove.id,
    groove,
    pairingId: pairing.id,
    pairing,
    leadInstrument: pairing.lead,
    counterInstrument: pairing.counter,
    contourId: contour.id,
    contour,
    progressionId,
    regionId: getStationRegion(station),
    motifSeed: sub.motif,
    dna,
  };
}

function getAtlasIdentityTable() {
  if (atlasIdentityCache) return atlasIdentityCache;
  const table = new Map();
  let prev = null;
  for (let i = 0; i < STATIONS.length; i++) {
    const st = STATIONS[i];
    const resolved = resolveStationIdentityRaw(st, st.seed, prev);
    table.set(st.id, resolved);
    prev = resolved;
  }
  atlasIdentityCache = table;
  return table;
}

export function resolveStationIdentity(station, seedNumber) {
  const table = getAtlasIdentityTable();
  const isDefaultSeed = typeof seedNumber !== 'number' || seedNumber === station.seed;
  if (isDefaultSeed && table.has(station.id)) {
    return table.get(station.id);
  }
  // On RE-ROLL: still guard against colliding with previous station i - 1!
  const idx = typeof station.index === 'number' ? station.index : STATIONS.findIndex((s) => s.id === station.id);
  const prevStation = idx > 0 ? STATIONS[idx - 1] : null;
  const prevIdentity = prevStation ? table.get(prevStation.id) : null;
  return resolveStationIdentityRaw(station, seedNumber, prevIdentity);
}

// =========================================================================
// HARMONIC & VOICE-LEADING HELPERS
// =========================================================================

function mod12(n) {
  return ((n % 12) + 12) % 12;
}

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

function voiceLeadChord(prevVoicing, keyRootMidi, chordDef) {
  const pcs = chordDef.tones.map((semi) => mod12(keyRootMidi + semi));
  if (!prevVoicing || !prevVoicing.length) {
    const base = 55;
    return pcs.map((pc, idx) => nearestPitchClass(pc, base + idx * 3, 52, 72)).sort((a, b) => a - b);
  }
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

// =========================================================================
// MOTIF-BASED HERO MELODY GENERATOR (Driven by 10 Contour Archetypes)
// =========================================================================

function generateContourMelody(rng, bars8, keyRootMidi, section, stepsPerBar, contour) {
  const events = [];
  const template = stepsPerBar === 12 ? contour.r12 : contour.r44;
  const isBridge = section === 'B';
  const isClimax = section === 'CLIMAX';
  const minMidi = isBridge || isClimax ? 67 : 62;
  const maxMidi = isBridge || isClimax ? 84 : 79;

  // Deterministic 2-bar motif contour built uniquely from archetype's directional shape
  const slotShape = template.map((slot, idx) => ({
    targetIdx: idx === 0 ? rng.int(0, 2) : rng.int(0, 2),
    dirJitter: slot.dir + rng.pick([-1, 0, 0, 1]),
  }));

  let anchorMidi = (isBridge || isClimax ? 72 : 69) + contour.bias;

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
        const tPc = targetPcs[slotShape[i].targetIdx % targetPcs.length];
        midi = nearestPitchClass(tPc, anchorMidi + phraseLift + slotShape[i].dirJitter, minMidi, maxMidi);
      } else if (slot.role === 'approach') {
        const next3rdPc = mod12(keyRootMidi + nextChord.targets[0]);
        const next3rdMidi = nearestPitchClass(next3rdPc, anchorMidi, minMidi, maxMidi);
        midi = next3rdMidi - 1;
        if (midi < minMidi) midi = next3rdMidi + 1;
      } else if (slot.role === 'resolve') {
        const chordTonePcs = chord.tones.map((s) => mod12(keyRootMidi + s));
        const resPc = chordTonePcs[pair === 3 && localBar === 1 ? 0 : 1 % chordTonePcs.length];
        midi = nearestPitchClass(resPc, anchorMidi + slotShape[i].dirJitter, minMidi, maxMidi);
      } else {
        const desired = anchorMidi + slotShape[i].dirJitter;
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

      if (pair === 3 && i === template.length - 1) {
        const resPc = mod12(keyRootMidi + chord.targets[0]);
        midi = nearestPitchClass(resPc, anchorMidi, minMidi, maxMidi);
      }

      anchorMidi = midi;
      const peakBonus = pair === 2 ? 0.05 : isClimax ? 0.06 : 0;
      const vel = Math.max(0.65, Math.min(1.0, slot.velMult * 0.94 + peakBonus));
      const durSteps = Math.max(0.9, slot.dur * slot.artic);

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
 * Channel 2: Sparkling Call-and-Response Counter-Melody answering Hero Lead rests.
 * Leaves Bars 15–16 (A' bars 6–7) spacious for the Regional Leitmotif echo!
 */
function generateCounterMelody(rng, leadEvents, bars8, keyRootMidi, section, stepsPerBar, counterpointMode) {
  const events = [];
  const totalSecSteps = stepsPerBar * 8;
  const leadOnsets = new Set(leadEvents.map((e) => e.step));

  for (let bar = 0; bar < 8; bar++) {
    // Leave Bars 15–16 (section A', bars 6 & 7) open for the subtle Regional Leitmotif echo!
    if (section === 'A_PRIME' && (bar === 6 || bar === 7)) continue;

    const baseStep = bar * stepsPerBar;
    const chord = bars8[bar];
    const targetPcs = chord.targets.map((s) => mod12(keyRootMidi + s));
    const tonePcs = chord.tones.map((s) => mod12(keyRootMidi + s));

    if (counterpointMode && section !== 'A') {
      for (let off = 2; off < stepsPerBar; off += 4) {
        const s = baseStep + off;
        if (leadOnsets.has(s)) continue;
        const pc = tonePcs[(off / 2) % tonePcs.length];
        events.push({
          step: s,
          midi: nearestPitchClass(pc, 78, 70, 88),
          durSteps: 1.8,
          vel: section === 'CLIMAX' ? 0.80 : 0.72,
        });
      }
      continue;
    }

    const answerStart = baseStep + Math.floor(stepsPerBar * 0.5);
    const isEvenBar = bar % 2 === 1;

    if (isEvenBar && (section !== 'A' || bar === 3 || bar === 7)) {
      const rise = rng.chance(0.58);
      const ansSteps = [0, 2, 4];
      const baseRef = section === 'CLIMAX' ? 81 : 78;
      ansSteps.forEach((delta, idx) => {
        const s = answerStart + delta;
        if (s < totalSecSteps) {
          const pc = targetPcs[(rise ? idx : 2 - idx) % targetPcs.length];
          events.push({
            step: s,
            midi: nearestPitchClass(pc, baseRef + (rise ? idx * 2 : -idx * 2), 70, 90),
            durSteps: idx === 2 ? 3.2 : 1.7,
            vel: idx === 2 ? 0.84 : 0.68 + idx * 0.05,
          });
        }
      });
    } else if (section === 'CLIMAX' && !isEvenBar) {
      events.push({
        step: baseStep,
        midi: nearestPitchClass(targetPcs[0], 82, 74, 91),
        durSteps: 3.5,
        vel: 0.78,
      });
    }
  }

  return events;
}

// =========================================================================
// 10 DISTINCT DRUM & BASS GROOVE GENERATORS
// =========================================================================

function buildTenGrooveDrums(grooveId, fillStyle, stepsPerBar, drumBoost) {
  const isTriple = stepsPerBar === 12;
  const p = Array.from({ length: stepsPerBar }, () => []);
  const b = (v) => Math.min(1.0, v * drumBoost);

  if (grooveId === 'bossa_lite') {
    if (isTriple) {
      [0, 6, 10].forEach((s) => p[s].push({ piece: 'kick', vel: b(s === 0 ? 0.84 : 0.64) }));
      [2, 5, 8, 10].forEach((s) => p[s].push({ piece: 'rim', vel: b(0.70) }));
      for (let s = 0; s < 12; s += 2) p[s].push({ piece: 'shaker', vel: b(0.46) });
    } else {
      [0, 6, 8, 14].forEach((s) => p[s].push({ piece: 'kick', vel: b(s === 0 ? 0.86 : 0.68) }));
      [0, 3, 6, 10, 12].forEach((s) => p[s].push({ piece: 'rim', vel: b(0.74) }));
      for (let s = 0; s < 16; s += 2) p[s].push({ piece: 'shaker', vel: b(s % 4 === 0 ? 0.50 : 0.36) });
    }
  } else if (grooveId === 'waltz_brush') {
    if (isTriple) {
      p[0].push({ piece: 'kick', vel: b(0.84) });
      p[0].push({ piece: 'timpani', vel: b(0.62), pitchRole: 'root' });
      [4, 8].forEach((s) => p[s].push({ piece: 'snare', vel: b(0.58) }));
      for (let s = 0; s < 12; s += 2) p[s].push({ piece: 'shaker', vel: b(s === 0 ? 0.54 : 0.40) });
    } else {
      [0, 6, 10].forEach((s) => p[s].push({ piece: 'kick', vel: b(0.80) }));
      [4, 12].forEach((s) => p[s].push({ piece: 'snare', vel: b(0.68) }));
      for (let s = 0; s < 16; s += 2) p[s].push({ piece: 'shaker', vel: b(s % 4 === 0 ? 0.52 : 0.36) });
    }
  } else if (grooveId === 'hoenn_march') {
    if (isTriple) {
      [0, 6].forEach((s) => p[s].push({ piece: 'kick', vel: b(0.88) }));
      [4, 8, 10].forEach((s) => p[s].push({ piece: 'marchSnare', vel: b(s === 10 ? 0.52 : 0.80) }));
      for (let s = 0; s < 12; s += 2) p[s].push({ piece: 'hat', vel: b(0.48) });
    } else {
      [0, 6, 8, 11].forEach((s) => p[s].push({ piece: 'kick', vel: b(0.88) }));
      [4, 12].forEach((s) => p[s].push({ piece: 'marchSnare', vel: b(0.86) }));
      [7, 9, 15].forEach((s) => p[s].push({ piece: 'marchSnare', vel: b(0.48) }));
      for (let s = 0; s < 16; s += 2) p[s].push({ piece: 'hat', vel: b(0.48) });
    }
  } else if (grooveId === 'boom_bap_commuter') {
    if (isTriple) {
      [0, 5, 8].forEach((s) => p[s].push({ piece: 'kick', vel: b(0.88) }));
      [6].forEach((s) => p[s].push({ piece: 'snare', vel: b(0.84) }));
      for (let s = 0; s < 12; s += 2) p[s].push({ piece: s === 10 ? 'openHat' : 'hat', vel: b(0.50) });
    } else {
      [0, 7, 10].forEach((s) => p[s].push({ piece: 'kick', vel: b(s === 0 ? 0.92 : 0.76) }));
      [4, 12].forEach((s) => p[s].push({ piece: 'snare', vel: b(0.86) }));
      for (let s = 0; s < 16; s += 2) p[s].push({ piece: s === 14 ? 'openHat' : 'hat', vel: b(s % 4 === 0 ? 0.56 : 0.40) });
    }
  } else if (grooveId === 'syncopated_citypop') {
    if (isTriple) {
      [0, 3, 6, 10].forEach((s) => p[s].push({ piece: 'kick', vel: b(0.86) }));
      [4, 10].forEach((s) => p[s].push({ piece: 'snare', vel: b(0.82) }));
      for (let s = 0; s < 12; s++) if (s % 2 === 0 || s === 9) p[s].push({ piece: 'hat', vel: b(0.48) });
    } else {
      [0, 3, 8, 10].forEach((s) => p[s].push({ piece: 'kick', vel: b(s === 0 ? 0.92 : 0.78) }));
      [4, 12].forEach((s) => p[s].push({ piece: 'snare', vel: b(0.88) }));
      for (let s = 0; s < 16; s++) {
        if (s % 2 === 0 || s === 7 || s === 11 || s === 15) {
          p[s].push({ piece: s === 14 ? 'openHat' : 'hat', vel: b(s % 4 === 0 ? 0.58 : 0.38) });
        }
      }
    }
  } else if (grooveId === 'timpani_pastoral') {
    if (isTriple) {
      p[0].push({ piece: 'timpani', vel: b(0.88), pitchRole: 'root' });
      p[6].push({ piece: 'timpani', vel: b(0.68), pitchRole: 'fifth' });
      p[4].push({ piece: 'rim', vel: b(0.66) });
      p[8].push({ piece: 'rim', vel: b(0.60) });
      for (let s = 0; s < 12; s += 2) p[s].push({ piece: 'shaker', vel: b(0.46) });
    } else {
      p[0].push({ piece: 'timpani', vel: b(0.90), pitchRole: 'root' });
      p[10].push({ piece: 'timpani', vel: b(0.72), pitchRole: 'fifth' });
      p[0].push({ piece: 'kick', vel: b(0.70) });
      [4, 12].forEach((s) => p[s].push({ piece: 'rim', vel: b(0.72) }));
      for (let s = 0; s < 16; s += 2) p[s].push({ piece: 'shaker', vel: b(s % 4 === 0 ? 0.54 : 0.38) });
    }
  } else if (grooveId === 'halftime_dreamy') {
    if (isTriple) {
      p[0].push({ piece: 'kick', vel: b(0.88) });
      p[6].push({ piece: 'snare', vel: b(0.84) });
      for (let s = 0; s < 12; s += 2) p[s].push({ piece: s === 10 ? 'openHat' : 'hat', vel: b(0.44) });
    } else {
      [0, 6].forEach((s) => p[s].push({ piece: 'kick', vel: b(s === 0 ? 0.90 : 0.68) }));
      p[8].push({ piece: 'snare', vel: b(0.88) }); // Spacious half-time Beat 3 backbeat!
      for (let s = 0; s < 16; s += 2) p[s].push({ piece: s === 14 ? 'openHat' : 'hat', vel: b(0.46) });
    }
  } else if (grooveId === 'jazzy_ride_swing') {
    if (isTriple) {
      [0, 8].forEach((s) => p[s].push({ piece: 'kick', vel: b(0.78) }));
      [4, 10].forEach((s) => p[s].push({ piece: 'rim', vel: b(0.72) }));
      [0, 4, 6, 8, 10].forEach((s) => p[s].push({ piece: 'hat', vel: b(s % 4 === 0 ? 0.58 : 0.42) }));
    } else {
      [0, 10].forEach((s) => p[s].push({ piece: 'kick', vel: b(0.80) }));
      [4, 12].forEach((s) => p[s].push({ piece: 'snare', vel: b(0.72) }));
      [4, 12].forEach((s) => p[s].push({ piece: 'rim', vel: b(0.62) }));
      // Swung jazz ride cymbal pattern: 1, 2, &-of-2, 3, 4, &-of-4
      [0, 4, 6, 8, 12, 14].forEach((s) => p[s].push({ piece: s === 6 || s === 14 ? 'openHat' : 'hat', vel: b(0.56) }));
    }
  } else if (grooveId === 'driving_rail_16th') {
    if (isTriple) {
      [0, 4, 8].forEach((s) => p[s].push({ piece: 'kick', vel: b(0.86) }));
      [6].forEach((s) => p[s].push({ piece: 'snare', vel: b(0.84) }));
      for (let s = 0; s < 12; s++) p[s].push({ piece: 'hat', vel: b(s % 2 === 0 ? 0.52 : 0.34) });
    } else {
      [0, 4, 8, 12].forEach((s) => p[s].push({ piece: 'kick', vel: b(s === 0 || s === 8 ? 0.90 : 0.72) }));
      [4, 12].forEach((s) => p[s].push({ piece: 'snare', vel: b(0.86) }));
      // Relentless 16th-note rail propulsion
      for (let s = 0; s < 16; s++) {
        p[s].push({ piece: s % 4 === 2 ? 'shaker' : 'hat', vel: b(s % 4 === 0 ? 0.54 : 0.34) });
      }
    }
  } else {
    // sparse_acoustic_tap
    if (isTriple) {
      p[0].push({ piece: 'kick', vel: b(0.82) });
      p[6].push({ piece: 'rim', vel: b(0.74) });
      [4, 10].forEach((s) => p[s].push({ piece: 'shaker', vel: b(0.46) }));
    } else {
      [0, 10].forEach((s) => p[s].push({ piece: 'kick', vel: b(0.82) }));
      [4, 12].forEach((s) => p[s].push({ piece: 'rim', vel: b(0.78) }));
      [2, 6, 10, 14].forEach((s) => p[s].push({ piece: 'shaker', vel: b(0.46) }));
    }
  }

  function makeFillBar(isMajor) {
    const bar = p.map((arr) => arr.map((ev) => ({ ...ev })));
    const startFill = isTriple ? 6 : 8;
    if (fillStyle === 'timpani_swell' || fillStyle === 'timpani_roll') {
      for (let s = startFill; s < stepsPerBar; s += 2) {
        const prog = (s - startFill) / Math.max(1, stepsPerBar - startFill);
        bar[s].push({
          piece: 'timpani',
          vel: b(0.64 + prog * 0.32),
          pitchRole: s >= stepsPerBar - 4 ? 'fifth' : 'root',
          isFill: true,
        });
      }
      if (isMajor && stepsPerBar - 1 > startFill) {
        bar[stepsPerBar - 1].push({ piece: 'timpani', vel: b(0.95), pitchRole: 'fifth', isFill: true });
      }
    } else if (fillStyle === 'march_fill' || fillStyle === 'funk_fill') {
      const piece = fillStyle === 'march_fill' ? 'marchSnare' : 'snare';
      const hits = isTriple ? [6, 8, 9, 10, 11] : isMajor ? [8, 10, 11, 12, 13, 14, 15] : [10, 12, 14, 15];
      hits.forEach((s, i) => bar[s].push({ piece, vel: b(0.62 + (i / hits.length) * 0.34), isFill: true }));
      bar[stepsPerBar - 2].push({ piece: 'kick', vel: b(0.88), isFill: true });
    } else {
      const hits = isTriple ? [8, 10, 11] : isMajor ? [10, 12, 13, 14, 15] : [12, 14, 15];
      hits.forEach((s, i) =>
        bar[s].push({ piece: i % 2 === 0 || i === hits.length - 1 ? 'snare' : 'rim', vel: b(0.66 + (i / hits.length) * 0.28), isFill: true })
      );
      if (isMajor) bar[stepsPerBar - 4].push({ piece: 'timpani', vel: b(0.78), pitchRole: 'fifth', isFill: true });
    }
    return bar;
  }

  return { pattern: p, minorFill: makeFillBar(false), majorFill: makeFillBar(true) };
}

function populateGrooveBass(steps, baseStep, stepsPerBar, grooveId, bassMidi, chordMidMidi, approachPickup) {
  if (stepsPerBar === 12) {
    steps[baseStep].bass.push({ midi: bassMidi, durSteps: 5.5, vel: 0.92 });
    steps[baseStep + 6].bass.push({ midi: chordMidMidi, durSteps: 3.0, vel: 0.76 });
    steps[baseStep + 10].bass.push({ midi: approachPickup, durSteps: 1.6, vel: 0.80 });
    return;
  }

  if (grooveId === 'syncopated_citypop') {
    steps[baseStep].bass.push({ midi: bassMidi, durSteps: 2.6, vel: 0.94 });
    steps[baseStep + 3].bass.push({ midi: bassMidi + 12, durSteps: 1.5, vel: 0.74 });
    steps[baseStep + 6].bass.push({ midi: bassMidi, durSteps: 1.8, vel: 0.82 });
    steps[baseStep + 8].bass.push({ midi: chordMidMidi, durSteps: 3.0, vel: 0.86 });
    steps[baseStep + 12].bass.push({ midi: bassMidi + 12, durSteps: 1.5, vel: 0.74 });
    steps[baseStep + 14].bass.push({ midi: approachPickup, durSteps: 1.6, vel: 0.82 });
  } else if (grooveId === 'jazzy_ride_swing') {
    // Classic walking 4-beat jazz bassline!
    steps[baseStep].bass.push({ midi: bassMidi, durSteps: 3.5, vel: 0.90 });
    steps[baseStep + 4].bass.push({ midi: chordMidMidi, durSteps: 3.4, vel: 0.80 });
    steps[baseStep + 8].bass.push({ midi: bassMidi + 7 > 58 ? bassMidi - 5 : bassMidi + 7, durSteps: 3.4, vel: 0.84 });
    steps[baseStep + 12].bass.push({ midi: approachPickup, durSteps: 3.4, vel: 0.82 });
  } else if (grooveId === 'driving_rail_16th') {
    // Pumping 8th-note commuter rail bassline
    for (let off = 0; off < 16; off += 2) {
      const m = off === 14 ? approachPickup : off % 4 === 2 ? chordMidMidi : bassMidi;
      steps[baseStep + off].bass.push({ midi: m, durSteps: 1.5, vel: off % 4 === 0 ? 0.90 : 0.72 });
    }
  } else if (grooveId === 'halftime_dreamy') {
    steps[baseStep].bass.push({ midi: bassMidi, durSteps: 11.2, vel: 0.90 });
    steps[baseStep + 12].bass.push({ midi: chordMidMidi, durSteps: 1.8, vel: 0.74 });
    steps[baseStep + 14].bass.push({ midi: approachPickup, durSteps: 1.7, vel: 0.80 });
  } else if (grooveId === 'bossa_lite') {
    steps[baseStep].bass.push({ midi: bassMidi, durSteps: 5.2, vel: 0.90 });
    steps[baseStep + 6].bass.push({ midi: chordMidMidi, durSteps: 1.6, vel: 0.74 });
    steps[baseStep + 8].bass.push({ midi: chordMidMidi, durSteps: 5.0, vel: 0.82 });
    steps[baseStep + 14].bass.push({ midi: approachPickup, durSteps: 1.6, vel: 0.78 });
  } else {
    // Classic active JRPG slash bass + 8th pickup
    steps[baseStep].bass.push({ midi: bassMidi, durSteps: 5.5, vel: 0.92 });
    steps[baseStep + 6].bass.push({ midi: bassMidi, durSteps: 1.6, vel: 0.72 });
    steps[baseStep + 8].bass.push({ midi: chordMidMidi, durSteps: 3.6, vel: 0.82 });
    steps[baseStep + 12].bass.push({ midi: bassMidi, durSteps: 1.5, vel: 0.74 });
    steps[baseStep + 14].bass.push({ midi: approachPickup, durSteps: 1.6, vel: 0.82 });
  }
}

// =========================================================================
// MAIN 32-BAR COMPOSER
// =========================================================================

export function composeTrack(station, seedNumber) {
  const biome = BIOMES[station.biome] || BIOMES.south_shore_bay;
  const id = resolveStationIdentity(station, seedNumber);
  const rng = createSeededRng(id.motifSeed);

  const { stepsPerBar, meterLabel, bpm, pairing, groove, contour, dna } = id;
  const keyRootMidi = id.keyObj.rootMidi;

  const mainProg = JRPG_PROGRESSIONS[id.progressionId] || JRPG_PROGRESSIONS.royal_road;
  const bridgeProg = JRPG_PROGRESSIONS[mainProg.bridgeAlt] || JRPG_PROGRESSIONS.borrowed_minor;
  const keyName = `${id.keyObj.name} ${mainProg.quality}`;

  const barsA = mainProg.bars;
  const barsAPrime = mainProg.bars;
  const barsB = bridgeProg.bars;
  const barsClimax = mainProg.bars;
  const all32Bars = [...barsA, ...barsAPrime, ...barsB, ...barsClimax];

  const totalBars = 32;
  const totalSteps = totalBars * stepsPerBar;

  const steps = Array.from({ length: totalSteps }, () => ({
    chords: [],
    bass: [],
    arp: [],
    lead: [],
    counter: [],
    drums: [],
    sfx: null,
  }));

  const arpSeq = rng.pick([
    [0, 1, 2, 3, 2, 1, 2, 3],
    [0, 2, 1, 3, 2, 3, 1, 2],
    [0, 1, 3, 2, 1, 2, 3, 2],
  ]);

  // Continuous slash-chord bassline anchor (MIDI 44..53 -> never octave-wraps mid-walkdown!)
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

    const bassMidi = Math.max(33, Math.min(58, bassAnchor + chord.bass));
    const nextBassMidi = Math.max(33, Math.min(58, bassAnchor + nextChord.bass));
    const bassDiff = nextBassMidi - bassMidi;
    const rawMid = bassMidi + (chord.tones[1] ? mod12(chord.tones[1] - chord.bass) : 7);
    const chordMidMidi = rawMid > 58 ? rawMid - 12 : rawMid;
    const approachPickup =
      Math.abs(bassDiff) <= 2
        ? nextBassMidi - Math.sign(bassDiff || 1)
        : bassDiff > 0
        ? nextBassMidi - 2
        : nextBassMidi + 2;

    // Channel 4: Sustained voice-led 4-note Harmonic Bed
    if (stepsPerBar === 12) {
      steps[baseStep].chords.push({ notes: voicing, durSteps: 11.4, vel: isClimax ? 0.80 : 0.72 });
    } else if (groove.id === 'syncopated_citypop' || groove.id === 'bossa_lite') {
      steps[baseStep].chords.push({ notes: voicing, durSteps: 7.4, vel: 0.78 });
      steps[baseStep + 8].chords.push({ notes: voicing, durSteps: 7.2, vel: 0.70 });
    } else {
      steps[baseStep].chords.push({ notes: voicing, durSteps: 15.2, vel: isClimax ? 0.82 : isBridge ? 0.78 : 0.72 });
    }

    // Channel 5: Active Stepwise Slash-Chord Bass matched to Groove
    populateGrooveBass(steps, baseStep, stepsPerBar, groove.id, bassMidi, chordMidMidi, approachPickup);

    // Channel 3: Rolling Broken-Chord Arpeggiator
    const use16ths = (dna.trait === 'aviation_rail' || groove.id === 'driving_rail_16th') && bar >= 8;
    const arpStride = use16ths ? 1 : 2;
    for (let off = 0; off < stepsPerBar; off += arpStride) {
      const idx = Math.floor(off / arpStride);
      if (groove.id === 'halftime_dreamy' && bar < 8 && idx % 2 === 1) continue;
      const baseNote = voicing[arpSeq[idx % arpSeq.length] % voicing.length];
      const octLift = (isBridge || isClimax) && idx % 4 === 3 ? 12 : 0;
      const accent = off % 4 === 0 ? 0.78 : 0.66;
      steps[baseStep + off].arp.push({
        midi: baseNote + octLift,
        durSteps: pairing.arp === 'orchestral_harp' ? 3.4 : use16ths ? 1.1 : 1.7,
        vel: isClimax ? Math.min(0.86, accent + 0.06) : accent,
      });
    }
  }

  // --- CHANNELS 1 (HERO LEAD) & 2 (COUNTER-MELODY) ---
  const bridgeContour = CONTOURS[(CONTOURS.findIndex((c) => c.id === contour.id) + 3) % CONTOURS.length];

  const leadA = generateContourMelody(rng, barsA, keyRootMidi, 'A', stepsPerBar, contour);
  const leadAPrime = leadA.map((ev, idx) => ({
    ...ev,
    vel: Math.min(1.0, ev.vel + 0.04),
    midi: idx % 6 === 4 && ev.midi < 79 ? ev.midi + 2 : ev.midi,
  }));
  const leadB = generateContourMelody(rng, barsB, keyRootMidi, 'B', stepsPerBar, bridgeContour);
  const leadClimax = leadA.map((ev) => ({
    ...ev,
    midi: ev.midi <= 74 ? ev.midi + 12 : ev.midi,
    vel: Math.min(1.0, ev.vel + 0.07),
    voiceOverride: 'main',
  }));

  const sections = [
    { offset: 0,               sec: 'A',       bars: barsA,      events: leadA      },
    { offset: stepsPerBar * 8, sec: 'A_PRIME', bars: barsAPrime, events: leadAPrime },
    { offset: stepsPerBar * 16,sec: 'B',       bars: barsB,      events: leadB      },
    { offset: stepsPerBar * 24,sec: 'CLIMAX',  bars: barsClimax, events: leadClimax },
  ];

  const useCounterpoint = contour.counterpoint || dna.trait === 'academic_historic';

  for (const s of sections) {
    for (const ev of s.events) {
      const targetStep = s.offset + ev.step;
      if (targetStep < totalSteps) steps[targetStep].lead.push(ev);
    }
    const counterEvents = generateCounterMelody(rng, s.events, s.bars, keyRootMidi, s.sec, stepsPerBar, useCounterpoint);
    for (const cev of counterEvents) {
      const targetStep = s.offset + cev.step;
      if (targetStep < totalSteps) steps[targetStep].counter.push(cev);
    }
  }

  // --- SUBTLE REGIONAL LEITMOTIF ("Area Thread") AT BARS 15–16 ONLY (0-indexed bars 14 & 15) ---
  const regionMotif = REGIONAL_LEITMOTIFS[id.regionId] || REGIONAL_LEITMOTIFS.south_shore;
  const motifIntervals = mainProg.isMinor ? regionMotif.notesMinor : regionMotif.notesMajor;
  const bar15Start = 14 * stepsPerBar;
  const leitmotifOffsets = stepsPerBar === 12 ? [0, 4, 8, 12] : [0, 4, 8, 16];
  const leitmotifDurs = stepsPerBar === 12 ? [3.6, 3.6, 3.6, 6.0] : [3.8, 3.8, 7.2, 8.0];

  motifIntervals.forEach((semi, idx) => {
    const targetStep = bar15Start + leitmotifOffsets[idx];
    if (targetStep < totalSteps) {
      // Place softly in crystalline upper-mid register transposed to town's active key
      let midi = keyRootMidi + 12 + semi;
      while (midi > 88) midi -= 12;
      while (midi < 72) midi += 12;
      steps[targetStep].counter.push({
        midi,
        durSteps: leitmotifDurs[idx],
        vel: idx === 3 ? 0.74 : 0.66,
        gmOverride: regionMotif.instrument, // glockenspiel or orchestral_harp
        isRegionalLeitmotif: true,
      });
    }
  });

  // --- CHANNEL 6: DYNAMIC 10-GROOVE PERCUSSION + PITCHED TIMPANI FILLS ---
  const drumBoost = dna.trait === 'nightlife_arts' ? 1.12 : dna.trait === 'surf_boardwalk' ? 1.06 : 1.0;
  const { pattern, minorFill, majorFill } = buildTenGrooveDrums(groove.id, groove.fillStyle, stepsPerBar, drumBoost);

  for (let bar = 0; bar < totalBars; bar++) {
    const isMajorFill = bar === 7 || bar === 15 || bar === 23 || bar === 31;
    const isMinorFill = bar === 3 || bar === 11 || bar === 19;
    const src = isMajorFill ? majorFill : isMinorFill ? minorFill : pattern;

    let timpRoot = bassAnchor + all32Bars[bar].bass;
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

  // --- TOWN DNA SIGNATURE LANDMARK SFX (cafe_chime every 12–16 bars; others every 8–12 bars on Foley bus) ---
  if (dna.signatureSfx && dna.signatureSfx !== 'none') {
    const isCafeChime = dna.signatureSfx === 'cafe_chime';
    const firstBar = isCafeChime ? rng.int(3, 5) : rng.int(4, 6);
    const interval = isCafeChime ? rng.int(12, 16) : rng.int(9, 11);
    for (let b = firstBar; b < totalBars; b += interval) {
      const cueStep = b * stepsPerBar + 2;
      if (cueStep < totalSteps) steps[cueStep].sfx = dna.signatureSfx;
    }
  }

  const gmInstruments = {
    lead: pairing.lead,
    bridgeLead: pairing.bridgeLead,
    counter: pairing.counter,
    arp: pairing.arp,
    chords: pairing.chords,
    bass: pairing.bass,
    timpani: 'timpani',
    leitmotif: regionMotif.instrument,
  };

  const fallbackInstruments = {
    lead: GM_TO_FALLBACK[pairing.lead] || 'pan_flute',
    bridgeLead: GM_TO_FALLBACK[pairing.bridgeLead] || 'french_horn',
    counter: GM_TO_FALLBACK[pairing.counter] || 'gba_bells',
    arp: GM_TO_FALLBACK[pairing.arp] || 'guitar',
    chords: GM_TO_FALLBACK[pairing.chords] || 'strings',
    bass: GM_TO_FALLBACK[pairing.bass] || 'woodBass',
    drums: groove.id,
    fillStyle: groove.fillStyle,
  };

  return {
    stationId: station.id,
    biomeId: biome.id,
    regionId: id.regionId,
    progressionId: mainProg.id,
    bridgeProgressionId: bridgeProg.id,
    grooveId: groove.id,
    contourId: contour.id,
    pairingId: pairing.id,
    feelId: id.feel.id,
    keyIndex: id.keyIndex,
    seedNumber,
    bpm,
    keyName,
    meterLabel,
    stepsPerBar,
    totalBars,
    swing: id.feel.swing,
    gmInstruments,
    instruments: fallbackInstruments,
    dna,
    steps,
    totalSteps,
  };
}
