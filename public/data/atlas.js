/**
 * LI-16: Complete Long Island Atlas Aggregator
 *
 * Imports all 5 modular /data/ shards (Suffolk West, Suffolk East, Nassau,
 * Landmarks, Businesses), deduplicates strictly by `id`, attaches Town DNA
 * (`foundedYear`, `era`, `trait`, `signatureSfx`), assigns `menuCategory`
 * (`towns` | `landmarks` | `businesses`) and regional `areas`, and precomputes
 * fast search indices.
 */

import { BIOMES } from './biomes.js';
import { NASSAU_TOWNS } from './nassau.js';
import { SUFFOLK_WEST_TOWNS } from './suffolkWest.js';
import { SUFFOLK_EAST_TOWNS } from './suffolkEast.js';
import { LANDMARKS } from './landmarks.js';
import { BUSINESSES } from './businesses.js';
import { resolveTownDna } from './townDna.js';
import { TIER1_SPRITE_MAP } from '../engine/spriteRenderer.js';

export { BIOMES };

export const CATEGORIES = [
  { id: 'all', label: 'ALL' },
  { id: 'towns', label: 'TOWNS' },
  { id: 'landmarks', label: 'LANDMARKS' },
  { id: 'businesses', label: 'BUSINESSES' },
];

export const AREAS = [
  { id: 'all', label: 'ALL' },
  { id: 'nassau', label: 'NASSAU' },
  { id: 'suffolk_west', label: 'SUFFOLK WEST' },
  { id: 'suffolk_east', label: 'SUFFOLK EAST' },
  { id: 'south_shore', label: 'SOUTH SHORE' },
  { id: 'north_shore', label: 'NORTH SHORE' },
  { id: 'east_end', label: 'EAST END' },
];

const SUFFOLK_WEST_TOWNSHIPS = new Set(['babylon', 'huntington', 'islip', 'smithtown', 'lindenhurst']);
const SUFFOLK_EAST_TOWNSHIPS = new Set([
  'brookhaven',
  'riverhead',
  'shelter island',
  'southampton',
  'southold',
  'east hampton',
]);
const EAST_END_TOWNSHIPS = new Set([
  'riverhead',
  'shelter island',
  'southampton',
  'southold',
  'east hampton',
]);
const NORTH_SHORE_TOWNSHIPS = new Set(['north hempstead', 'huntington', 'smithtown', 'glen cove']);

const AREA_LABEL_TO_ID = {
  nassau: 'nassau',
  'suffolk west': 'suffolk_west',
  suffolk_west: 'suffolk_west',
  'suffolk east': 'suffolk_east',
  suffolk_east: 'suffolk_east',
  'south shore': 'south_shore',
  south_shore: 'south_shore',
  'north shore': 'north_shore',
  north_shore: 'north_shore',
  'east end': 'east_end',
  east_end: 'east_end',
};

function computeStationAreas(raw, countyUpper, sourceShard) {
  const areas = new Set();
  const township = String(raw.township || raw.town || '').toLowerCase();
  const biome = String(raw.biome || '');

  if (raw.area) {
    const mapped = AREA_LABEL_TO_ID[String(raw.area).trim().toLowerCase()];
    if (mapped) areas.add(mapped);
  }

  if (countyUpper === 'NASSAU' || sourceShard === 'nassau') {
    areas.add('nassau');
  } else {
    if (sourceShard === 'suffolk_west' || SUFFOLK_WEST_TOWNSHIPS.has(township)) {
      areas.add('suffolk_west');
    } else if (sourceShard === 'suffolk_east' || SUFFOLK_EAST_TOWNSHIPS.has(township)) {
      areas.add('suffolk_east');
    } else if (!areas.has('suffolk_west')) {
      areas.add('suffolk_east');
    }
  }

  // East End (Twin Forks, Shelter Island, Montauk, Riverhead)
  if (
    biome === 'east_end_montauk' ||
    biome === 'north_fork_pastoral' ||
    EAST_END_TOWNSHIPS.has(township)
  ) {
    areas.add('east_end');
  }

  // South Shore (South Shore Bay, Barrier Beaches, Ocean Beaches outside East End / North Shore)
  if (
    biome === 'south_shore_bay' ||
    biome === 'barrier_beach' ||
    (biome === 'beach_overworld' && !NORTH_SHORE_TOWNSHIPS.has(township) && !EAST_END_TOWNSHIPS.has(township)) ||
    (biome === 'landmark_sanctuary' && (township === 'babylon' || township === 'islip' || township === 'hempstead'))
  ) {
    areas.add('south_shore');
  }

  // North Shore (Gold Coast, Sound beaches, North Hempstead / Huntington / Smithtown / Oyster Bay North)
  if (
    biome === 'north_shore_gold_coast' ||
    (biome === 'beach_overworld' && (NORTH_SHORE_TOWNSHIPS.has(township) || township === 'oyster bay')) ||
    (biome === 'landmark_sanctuary' && (NORTH_SHORE_TOWNSHIPS.has(township) || township === 'oyster bay'))
  ) {
    areas.add('north_shore');
  }

  return Array.from(areas);
}

const RAW_SHARDS = [
  { items: SUFFOLK_WEST_TOWNS, menuCategory: 'towns', sourceShard: 'suffolk_west' },
  { items: SUFFOLK_EAST_TOWNS, menuCategory: 'towns', sourceShard: 'suffolk_east' },
  { items: NASSAU_TOWNS, menuCategory: 'towns', sourceShard: 'nassau' },
  { items: LANDMARKS, menuCategory: 'landmarks', sourceShard: 'landmarks' },
  { items: BUSINESSES, menuCategory: 'businesses', sourceShard: 'businesses' },
];

const seenIds = new Set();
const deduped = [];

for (const shard of RAW_SHARDS) {
  for (const raw of shard.items) {
    if (!raw || !raw.id || seenIds.has(raw.id)) continue;
    seenIds.add(raw.id);

    const biomeDef = BIOMES[raw.biome] || BIOMES.south_shore_bay;
    const effectiveBpm = Math.max(76, Math.min(138, biomeDef.baseBpm + (raw.bpmOffset || 0)));
    const countyNorm = String(raw.county || 'Suffolk').toUpperCase();
    const spriteType = raw.spriteType || TIER1_SPRITE_MAP[raw.id] || 'modular';
    const dna = resolveTownDna(raw);
    const areas = computeStationAreas(raw, countyNorm, shard.sourceShard);

    deduped.push({
      ...raw,
      ...dna,
      index: deduped.length,
      countyUpper: countyNorm,
      menuCategory: shard.menuCategory,
      areas,
      bpm: effectiveBpm,
      spriteType,
      searchText: `${raw.name} ${raw.handle || ''} ${raw.town || ''} ${raw.township} ${raw.area || ''} ${raw.county} ${raw.category} ${shard.menuCategory} ${areas.join(' ')} ${biomeDef.name} ${biomeDef.shortName} est ${dna.foundedYear} ${dna.era} ${dna.trait} ${raw.description}`.toLowerCase(),
    });
  }
}

export const STATIONS = deduped;
export const STATION_BY_ID = new Map(STATIONS.map((s) => [s.id, s]));

export function getStationBpm(station) {
  const biomeDef = BIOMES[station.biome] || BIOMES.south_shore_bay;
  return Math.max(76, Math.min(138, biomeDef.baseBpm + (station.bpmOffset || 0)));
}
