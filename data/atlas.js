/**
 * LI-16: Complete Long Island Atlas Aggregator
 *
 * Imports all 4 modular /data/ shards, deduplicates strictly by `id`,
 * assigns each station its Tier-1 or Tier-2 `spriteType`, and precomputes
 * fast search indices for <10ms filtering across 350+ locations.
 */

import { BIOMES } from './biomes.js';
import { NASSAU_TOWNS } from './nassau.js';
import { SUFFOLK_WEST_TOWNS } from './suffolkWest.js';
import { SUFFOLK_EAST_TOWNS } from './suffolkEast.js';
import { LANDMARKS } from './landmarks.js';
import { TIER1_SPRITE_MAP } from '../engine/spriteRenderer.js';

export { BIOMES };

export const CATEGORIES = [
  { id: 'all', label: 'ALL' },
  { id: 'town', label: 'TOWNS' },
  { id: 'beach', label: 'BEACHES' },
  { id: 'farm', label: 'FARMS' },
  { id: 'landmark', label: 'LANDMARKS' },
];

// Merge all four shards cleanly starting with Western Suffolk (Babylon Village first),
// followed by Eastern Suffolk, Nassau County, and the 45-entry Landmarks pack.
const RAW_STATIONS = [
  ...SUFFOLK_WEST_TOWNS,
  ...SUFFOLK_EAST_TOWNS,
  ...NASSAU_TOWNS,
  ...LANDMARKS,
];

const seenIds = new Set();
const deduped = [];

for (const raw of RAW_STATIONS) {
  if (!raw || !raw.id || seenIds.has(raw.id)) continue;
  seenIds.add(raw.id);

  const biomeDef = BIOMES[raw.biome] || BIOMES.south_shore_bay;
  const effectiveBpm = Math.max(76, Math.min(138, biomeDef.baseBpm + (raw.bpmOffset || 0)));
  const countyNorm = String(raw.county || 'Suffolk').toUpperCase();
  const spriteType = raw.spriteType || TIER1_SPRITE_MAP[raw.id] || 'modular';

  deduped.push({
    ...raw,
    index: deduped.length,
    countyUpper: countyNorm,
    bpm: effectiveBpm,
    spriteType,
    searchText: `${raw.name} ${raw.township} ${raw.county} ${raw.category} ${biomeDef.name} ${biomeDef.shortName} ${raw.description}`.toLowerCase(),
  });
}

export const STATIONS = deduped;
export const STATION_BY_ID = new Map(STATIONS.map((s) => [s.id, s]));

export function getStationBpm(station) {
  const biomeDef = BIOMES[station.biome] || BIOMES.south_shore_bay;
  return Math.max(76, Math.min(138, biomeDef.baseBpm + (station.bpmOffset || 0)));
}
