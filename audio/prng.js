/**
 * LI-16 Strong Deterministic PRNG & 6-Axis Sub-Seed Hashing Utilities
 *
 * Uses FNV-1a (32-bit) string hashing feeding independent Mulberry32 generators
 * hashed directly from `station.id + ":" + station.name` so adjacent stations never
 * share predictable numeric-seed patterns.
 */

export function fnv1a(str) {
  let h = 0x811c9dc5;
  const s = String(str);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

// Backwards-compatible alias
export const hashString = fnv1a;

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createSeededRng(seedInt) {
  const next = mulberry32(seedInt >>> 0);
  return {
    next,
    int(min, max) {
      return Math.floor(next() * (max - min + 1)) + min;
    },
    pick(arr) {
      return arr[Math.floor(next() * arr.length)];
    },
    weightedPick(entries) {
      let total = 0;
      for (const e of entries) total += Math.max(0, e.weight);
      if (total <= 0) return entries[0].item;
      let r = next() * total;
      for (const e of entries) {
        r -= Math.max(0, e.weight);
        if (r <= 0) return e.item;
      }
      return entries[entries.length - 1].item;
    },
    chance(prob) {
      return next() < prob;
    },
  };
}

/**
 * Derives 6 completely independent deterministic sub-seeds (plus motif/fx sub-seed)
 * hashed directly from `station.id + ":" + station.name` (plus reroll offset when re-rolled).
 */
export function deriveStationSubSeeds(station, seedNumber = null) {
  const idPart = `${station.id || 'li16'}:${station.name || 'Long Island'}`;
  const defaultSeed = typeof station.seed === 'number' ? station.seed : 0;
  const rerollDelta = typeof seedNumber === 'number' && seedNumber !== defaultSeed ? seedNumber - defaultSeed : 0;
  const baseKey = rerollDelta === 0 ? idPart : `${idPart}#reroll:${rerollDelta}`;

  return {
    key:         fnv1a(`${baseKey}|axis:1:key`),
    tempoFeel:   fnv1a(`${baseKey}|axis:2:tempoFeel`),
    groove:      fnv1a(`${baseKey}|axis:3:groove`),
    pairing:     fnv1a(`${baseKey}|axis:4:pairing`),
    contour:     fnv1a(`${baseKey}|axis:5:contour`),
    progression: fnv1a(`${baseKey}|axis:6:progression`),
    motif:       fnv1a(`${baseKey}|axis:7:motif`),
  };
}

export function createTownRng(stationId, seedNumber) {
  const hash = fnv1a(`${stationId}::seed::${seedNumber}`);
  return createSeededRng(hash);
}

export function formatSeedCode(seedNumber) {
  const n = Math.abs(Math.floor(seedNumber)) % 999;
  const num = String((n % 99) + 1).padStart(2, '0');
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const letter = letters[Math.floor(n / 7) % letters.length];
  return `#${num}${letter}`;
}
