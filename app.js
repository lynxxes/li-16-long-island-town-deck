/**
 * LI-16: Long Island Town Deck — 100% Button-Driven LCD Operating System
 *
 * Zero touch screen. Zero external HTML drawers.
 * Every feature—station tuning, LI Atlas browsing, Workshop theme switching,
 * Sound/Foley controls, Seed Re-Roll/Lock, REC VIEW, and 30s WAV export—runs
 * natively inside the recessed non-touch LCD driven by D-Pad, A, B, MENU,
 * PLAY/PAUSE, and RE-ROLL hardware controls.
 */

import { AREAS, BIOMES, CATEGORIES, STATIONS, STATION_BY_ID } from './data/atlas.js';
import { UNIFIED_THEMES, buildChassisVars, buildScreenVars } from './data/themes.js';
import { TownDeckEngine } from './engine/audioEngine.js';
import { formatSeedCode } from './audio/prng.js';
import { export30sWav } from './audio/wav-export.js';
import { LandmarkSpriteRenderer } from './engine/spriteRenderer.js';
import { BootScreenRenderer } from './engine/bootScreen.js';
import { SpectrumVisualizer } from './visuals/visualizer.js';

// =========================================================================
// STORAGE KEYS
// =========================================================================
const LS_THEME_ID = 'li16_unified_theme_v3';
const LS_CHASSIS_OVERRIDE = 'li16_chassis_override_v3';
const LS_SCREEN_OVERRIDE = 'li16_screen_override_v3';
const LS_LOCKED_SEEDS = 'li16_locked_seeds_v2';
const LS_VISITED = 'li16_visited_stations_v2';
const LS_LAST_STATION = 'li16_last_station_id';
const LS_FOLEY_ON = 'li16_foley_enabled';
const LS_FOLEY_VOL = 'li16_foley_volume';
const LS_PIXEL_GRID = 'li16_pixel_grid_overlay';

// =========================================================================
// CRISP 9x9 PIXEL-ART CATEGORY ICONS (SVG, ZERO ASSETS)
// =========================================================================
const CATEGORY_ICONS = {
  town: `<svg viewBox="0 0 9 9" shape-rendering="crispEdges" aria-hidden="true">
    <rect x="4" y="0" width="1" height="1" fill="currentColor"/>
    <rect x="3" y="1" width="3" height="1" fill="currentColor"/>
    <rect x="2" y="2" width="5" height="1" fill="currentColor"/>
    <rect x="1" y="3" width="7" height="1" fill="currentColor"/>
    <rect x="0" y="4" width="9" height="1" fill="currentColor"/>
    <rect x="1" y="5" width="7" height="4" fill="currentColor"/>
    <rect x="4" y="6" width="2" height="3" fill="var(--scr-bg)"/>
    <rect x="2" y="6" width="1" height="1" fill="var(--scr-accent)"/>
  </svg>`,
  beach: `<svg viewBox="0 0 9 9" shape-rendering="crispEdges" aria-hidden="true">
    <rect x="1" y="2" width="3" height="1" fill="currentColor"/>
    <rect x="0" y="3" width="2" height="1" fill="currentColor"/>
    <rect x="4" y="3" width="2" height="1" fill="currentColor"/>
    <rect x="6" y="2" width="3" height="1" fill="currentColor"/>
    <rect x="1" y="5" width="3" height="1" fill="var(--scr-accent)"/>
    <rect x="0" y="6" width="2" height="1" fill="var(--scr-accent)"/>
    <rect x="4" y="6" width="2" height="1" fill="var(--scr-accent)"/>
    <rect x="6" y="5" width="3" height="1" fill="var(--scr-accent)"/>
    <rect x="0" y="8" width="9" height="1" fill="currentColor"/>
  </svg>`,
  farm: `<svg viewBox="0 0 9 9" shape-rendering="crispEdges" aria-hidden="true">
    <rect x="3" y="1" width="3" height="1" fill="currentColor"/>
    <rect x="2" y="2" width="5" height="1" fill="currentColor"/>
    <rect x="1" y="3" width="7" height="2" fill="currentColor"/>
    <rect x="1" y="5" width="7" height="4" fill="currentColor"/>
    <rect x="3" y="5" width="3" height="4" fill="var(--scr-bg)"/>
    <rect x="4" y="6" width="1" height="2" fill="var(--scr-accent)"/>
    <rect x="4" y="2" width="1" height="1" fill="var(--scr-accent)"/>
  </svg>`,
  landmark: `<svg viewBox="0 0 9 9" shape-rendering="crispEdges" aria-hidden="true">
    <rect x="0" y="1" width="2" height="2" fill="currentColor"/>
    <rect x="3" y="1" width="3" height="2" fill="currentColor"/>
    <rect x="7" y="1" width="2" height="2" fill="currentColor"/>
    <rect x="0" y="3" width="9" height="6" fill="currentColor"/>
    <rect x="3" y="6" width="3" height="3" fill="var(--scr-bg)"/>
    <rect x="1" y="4" width="1" height="1" fill="var(--scr-accent)"/>
    <rect x="7" y="4" width="1" height="1" fill="var(--scr-accent)"/>
    <rect x="4" y="4" width="1" height="1" fill="var(--scr-accent)"/>
  </svg>`,
  business: `<svg viewBox="0 0 9 9" shape-rendering="crispEdges" aria-hidden="true">
    <rect x="0" y="1" width="9" height="2" fill="currentColor"/>
    <rect x="1" y="2" width="1" height="1" fill="var(--scr-accent)"/>
    <rect x="4" y="2" width="1" height="1" fill="var(--scr-accent)"/>
    <rect x="7" y="2" width="1" height="1" fill="var(--scr-accent)"/>
    <rect x="1" y="3" width="7" height="6" fill="currentColor"/>
    <rect x="2" y="4" width="3" height="3" fill="var(--scr-bg)"/>
    <rect x="3" y="5" width="1" height="1" fill="var(--scr-accent)"/>
    <rect x="6" y="5" width="1" height="4" fill="var(--scr-bg)"/>
  </svg>`,
  random: `<svg viewBox="0 0 9 9" shape-rendering="crispEdges" aria-hidden="true">
    <rect x="4" y="0" width="1" height="2" fill="currentColor"/>
    <rect x="3" y="2" width="3" height="1" fill="currentColor"/>
    <rect x="0" y="3" width="9" height="2" fill="currentColor"/>
    <rect x="2" y="5" width="5" height="1" fill="currentColor"/>
    <rect x="1" y="6" width="3" height="2" fill="currentColor"/>
    <rect x="5" y="6" width="3" height="2" fill="currentColor"/>
    <rect x="4" y="3" width="1" height="1" fill="var(--scr-bg)"/>
  </svg>`,
};

function getStationIcon(station) {
  const cat = String(station?.category || 'town').toLowerCase();
  if (cat === 'businesses' || cat === 'business' || station?.menuCategory === 'businesses') {
    return CATEGORY_ICONS.business;
  }
  return CATEGORY_ICONS[cat] || CATEGORY_ICONS.town;
}

// =========================================================================
// LCD OS DEFINITIONS
// =========================================================================
const MAIN_MENU_ITEMS = [
  {
    id: 'LI_ATLAS',
    label: 'LI ATLAS',
    desc: `Browse all ${STATIONS.length} Long Island towns, landmarks & businesses.`,
  },
  {
    id: 'WORKSHOP',
    label: 'WORKSHOP',
    desc: `Cycle ${UNIFIED_THEMES.length} unified hardware & LCD themes (plus mix & match).`,
  },
  {
    id: 'SOUND_FOLEY',
    label: 'SOUND / FOLEY',
    desc: 'Toggle Foley bus, Lock Seed & 1-Bit LCD Pixel Grid.',
  },
  {
    id: 'STUDIO_TOOLS',
    label: 'STUDIO TOOLS',
    desc: 'Toggle REC VIEW & Export broadcast 30s stereo WAV.',
  },
];

const MENU_MODE_TABS = [
  { id: 'LI_ATLAS', label: 'ATLAS' },
  { id: 'WORKSHOP', label: 'WORKSHOP' },
  { id: 'SOUND_FOLEY', label: 'FOLEY' },
  { id: 'STUDIO_TOOLS', label: 'STUDIO' },
];

const ATLAS_VISIBLE_ROWS = 5;

// =========================================================================
// SAFE LOCALSTORAGE HELPERS
// =========================================================================
function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

// =========================================================================
// OS STATE MACHINE
// =========================================================================
const state = {
  // Top-Level Hardware Power State: ALWAYS launches strictly 'OFF' ('OFF' | 'BOOTING' | 'ON')
  powerState: 'OFF',
  bootStartPerf: 0,

  // Active LCD OS View: 'NOW_PLAYING' | 'MAIN_MENU' | 'LI_ATLAS' | 'WORKSHOP' | 'SOUND_FOLEY' | 'STUDIO_TOOLS'
  view: 'NOW_PLAYING',

  // Station & Audio State
  stationIndex: 0,
  sessionSeeds: new Map(),
  lockedSeeds: readJson(LS_LOCKED_SEEDS, {}),
  visitedIds: new Set(readJson(LS_VISITED, [])),

  // 40 Unified Theme System (-1 override means SYNCED to unified preset)
  themeIdx: 0,
  chassisOverrideIdx: -1,
  screenOverrideIdx: -1,

  foleyEnabled: localStorage.getItem(LS_FOLEY_ON) !== 'false',
  foleyVolume: Number(localStorage.getItem(LS_FOLEY_VOL) || 55) / 100,
  pixelGridOn: localStorage.getItem(LS_PIXEL_GRID) !== 'false',
  recView: false,
  isExporting: false,

  // Menu Cursors, Search & Filter State
  mainMenuCursor: 0,
  atlasCategoryIdx: 0, // 0=ALL, 1=TOWNS, 2=LANDMARKS, 3=BUSINESSES
  atlasAreaIdx: 0,     // 0=ALL, 1=NASSAU, 2=SUFFOLK WEST, 3=SUFFOLK EAST, 4=SOUTH SHORE, 5=NORTH SHORE, 6=EAST END
  atlasSearch: '',
  atlasFocus: 'LIST',  // 'NAV' | 'CAT' | 'AREA' | 'LIST'
  atlasModeCursor: 0,  // 0=ATLAS, 1=WORKSHOP, 2=FOLEY, 3=STUDIO
  atlasCursor: 0,
  atlasScrollTop: 0,
  workshopCursor: 0, // 0 = THEME, 1 = CHASSIS OVERRIDE, 2 = SCREEN OVERRIDE, 3 = RESET TO PRESET
  soundCursor: 0, // 0 = FOLEY ON/OFF, 1 = FOLEY VOL, 2 = LOCK SEED, 3 = PIXEL GRID
  studioCursor: 0, // 0 = REC VIEW, 1 = EXPORT 30s WAV
};

// Restore persisted unified theme & overrides
const savedThemeId = localStorage.getItem(LS_THEME_ID);
if (savedThemeId) {
  const idx = UNIFIED_THEMES.findIndex((t) => t.id === savedThemeId);
  if (idx >= 0) state.themeIdx = idx;
}

const savedChassisOverride = localStorage.getItem(LS_CHASSIS_OVERRIDE);
if (savedChassisOverride) {
  const idx = UNIFIED_THEMES.findIndex((t) => t.id === savedChassisOverride);
  if (idx >= 0) state.chassisOverrideIdx = idx;
}

const savedScreenOverride = localStorage.getItem(LS_SCREEN_OVERRIDE);
if (savedScreenOverride) {
  const idx = UNIFIED_THEMES.findIndex((t) => t.id === savedScreenOverride);
  if (idx >= 0) state.screenOverrideIdx = idx;
}

const savedLastId = localStorage.getItem(LS_LAST_STATION);
if (savedLastId && STATION_BY_ID.has(savedLastId)) {
  state.stationIndex = STATION_BY_ID.get(savedLastId).index;
}

// =========================================================================
// DOM REFERENCES
// =========================================================================
const els = {
  shell: document.getElementById('handheld-shell'),
  btnPower: document.getElementById('btn-power'),
  ledPower: document.getElementById('led-power'),
  ledBeat: document.getElementById('led-beat'),
  recBadge: document.getElementById('rec-badge'),
  recBadgeText: document.getElementById('rec-badge-text'),
  bezelReadout: document.getElementById('bezel-section-readout'),
  powerFlash: document.getElementById('lcd-power-flash'),
  bootView: document.getElementById('view-boot'),
  bootCanvas: document.getElementById('boot-canvas'),

  // LCD Views
  views: {
    NOW_PLAYING: document.getElementById('view-now-playing'),
    MAIN_MENU: document.getElementById('view-main-menu'),
    LI_ATLAS: document.getElementById('view-li-atlas'),
    WORKSHOP: document.getElementById('view-workshop'),
    SOUND_FOLEY: document.getElementById('view-sound-foley'),
    STUDIO_TOOLS: document.getElementById('view-studio-tools'),
  },

  // NOW_PLAYING Elements
  catIcon: document.getElementById('cat-pixel-icon'),
  statusCounty: document.getElementById('status-county'),
  statusBiome: document.getElementById('status-biome'),
  statusBpm: document.getElementById('status-bpm'),
  statusKey: document.getElementById('status-key'),
  statusSeed: document.getElementById('status-seed'),
  statusTownship: document.getElementById('status-township'),
  spriteViewport: document.getElementById('sprite-viewport'),
  spriteCanvas: document.getElementById('sprite-canvas'),
  vizCanvas: document.getElementById('viz-canvas'),
  rpgTownName: document.getElementById('rpg-town-name'),
  rpgSpotTag: document.getElementById('rpg-spot-tag'),
  rpgEraTag: document.getElementById('rpg-era-tag'),
  rpgIndexTag: document.getElementById('rpg-index-tag'),
  rpgFlavor: document.getElementById('rpg-flavor'),
  rpgCursor: document.getElementById('rpg-cursor'),
  foleyHud: document.getElementById('lcd-foley-hud'),
  foleyHudLabel: document.getElementById('foley-hud-label'),
  foleyHudPct: document.getElementById('foley-hud-pct'),
  foleyHudBar: document.getElementById('foley-hud-bar'),

  // MAIN_MENU Elements
  mainMenuList: document.getElementById('main-menu-list'),
  mainMenuDesc: document.getElementById('main-menu-desc'),
  mainMenuExplored: document.getElementById('main-menu-explored'),

  // MENU / LI_ATLAS Elements (Search + Category & Area Filters)
  atlasHeaderCount: document.getElementById('atlas-header-count'),
  atlasModeStrip: document.getElementById('atlas-mode-strip'),
  atlasSearchInput: document.getElementById('atlas-search-input'),
  atlasSearchClear: document.getElementById('atlas-search-clear'),
  atlasCatRow: document.getElementById('atlas-cat-row'),
  atlasAreaRow: document.getElementById('atlas-area-row'),
  atlasBody: document.getElementById('atlas-body'),
  atlasPixelList: document.getElementById('atlas-pixel-list'),
  atlasEmptyState: document.getElementById('atlas-empty-state'),
  atlasResetBtn: document.getElementById('atlas-reset-btn'),
  atlasScrollbar: document.getElementById('atlas-scrollbar'),
  atlasScrollThumb: document.getElementById('atlas-scroll-thumb'),

  // WORKSHOP Elements
  workshopHeaderMeta: document.getElementById('workshop-header-meta'),
  workshopList: document.getElementById('workshop-list'),
  workshopSwatches: document.getElementById('workshop-swatches'),
  workshopStyleNote: document.getElementById('workshop-style-note'),

  // SOUND_FOLEY & STUDIO_TOOLS Elements
  soundBiomeTag: document.getElementById('sound-biome-tag'),
  soundMenuList: document.getElementById('sound-menu-list'),
  soundMenuDesc: document.getElementById('sound-menu-desc'),
  studioMenuList: document.getElementById('studio-menu-list'),
  studioMenuDesc: document.getElementById('studio-menu-desc'),

  // In-LCD Toast
  lcdToast: document.getElementById('lcd-toast'),

  // Physical Hardware Buttons
  btnUp: document.getElementById('btn-dpad-up'),
  btnDown: document.getElementById('btn-dpad-down'),
  btnLeft: document.getElementById('btn-dpad-left'),
  btnRight: document.getElementById('btn-dpad-right'),
  btnA: document.getElementById('btn-a'),
  btnB: document.getElementById('btn-b'),
  btnMenu: document.getElementById('btn-menu'),
  btnPlay: document.getElementById('btn-play'),
  playIcon: document.getElementById('play-icon'),
  playLabel: document.getElementById('play-label'),
  btnReroll: document.getElementById('btn-reroll'),
};

// =========================================================================
// AUDIO ENGINE & 1-BIT VISUALIZERS
// =========================================================================
const engine = new TownDeckEngine();
engine.setFoleyEnabled(state.foleyEnabled);
engine.setFoleyVolume(state.foleyVolume);

const spriteRenderer = new LandmarkSpriteRenderer(els.spriteCanvas);
const bootScreen = new BootScreenRenderer(els.bootCanvas);
const spectrumViz = new SpectrumVisualizer(els.vizCanvas);

let beatFlashTimer = null;
engine.onBeat = ({ beat, bar, totalBars = 32, section, meter = '4/4' }) => {
  if (state.powerState !== 'ON' || document.hidden) return;
  els.ledBeat.classList.add('lit');
  els.ledBeat.classList.toggle('beat-one', beat === 0);
  if (beatFlashTimer) clearTimeout(beatFlashTimer);
  beatFlashTimer = setTimeout(() => {
    els.ledBeat.classList.remove('lit', 'beat-one');
  }, 115);

  els.bezelReadout.textContent = `${section} • ${String(bar).padStart(2, '0')}/${totalBars} • ${meter}`;
  spriteRenderer.onBeat(beat);
};

engine.onTrackLoaded = (track) => {
  els.statusBpm.textContent = `${track.bpm} BPM`;
  els.statusKey.textContent = track.keyName;
  spriteRenderer.setBpm(track.bpm);
};

// =========================================================================
// TYPEWRITER RPG DIALOGUE
// =========================================================================
let typewriterTimer = null;
let fullFlavorText = '';

function startTypewriter(text) {
  if (typewriterTimer) {
    clearInterval(typewriterTimer);
    typewriterTimer = null;
  }
  fullFlavorText = text;
  if (document.hidden) {
    els.rpgFlavor.textContent = fullFlavorText;
    els.rpgCursor.classList.add('visible');
    return;
  }
  els.rpgFlavor.textContent = '';
  els.rpgCursor.classList.remove('visible');

  let pos = 0;
  typewriterTimer = setInterval(() => {
    pos += 2;
    if (pos >= fullFlavorText.length) {
      els.rpgFlavor.textContent = fullFlavorText;
      els.rpgCursor.classList.add('visible');
      clearInterval(typewriterTimer);
      typewriterTimer = null;
    } else {
      els.rpgFlavor.textContent = fullFlavorText.slice(0, pos);
    }
  }, 24);
}

function finishTypewriterImmediately() {
  if (typewriterTimer) {
    clearInterval(typewriterTimer);
    typewriterTimer = null;
    els.rpgFlavor.textContent = fullFlavorText;
    els.rpgCursor.classList.add('visible');
    return true;
  }
  return false;
}

// =========================================================================
// TRANSIENT IN-LCD TOAST & LIVE FOLEY VOLUME HUD
// =========================================================================
let toastTimer = null;
function showLcdToast(msg) {
  els.lcdToast.textContent = msg;
  els.lcdToast.hidden = false;
  els.lcdToast.classList.add('show');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.lcdToast.classList.remove('show');
    setTimeout(() => {
      if (!els.lcdToast.classList.contains('show')) {
        els.lcdToast.hidden = true;
      }
    }, 180);
  }, 1700);
}

let foleyHudTimer = null;
function renderPixelMeter(pct) {
  const totalSegs = 12;
  const lit = Math.round((pct / 100) * totalSegs);
  let html = '';
  for (let i = 0; i < totalSegs; i++) {
    html += `<span class="meter-seg${i < lit ? ' lit' : ''}"></span>`;
  }
  return html;
}

function showFoleyHud() {
  const station = getCurrentStation();
  const biome = BIOMES[station.biome] || BIOMES.south_shore_bay;
  const pct = state.foleyEnabled ? Math.round(state.foleyVolume * 100) : 0;

  els.foleyHudLabel.textContent = state.foleyEnabled
    ? `FOLEY: ${biome.foleyLabel.toUpperCase()}`
    : 'FOLEY: MUTED';
  els.foleyHudPct.textContent = `${pct}%`;
  els.foleyHudBar.innerHTML = renderPixelMeter(pct);

  els.foleyHud.hidden = false;
  els.foleyHud.classList.add('show');
  if (foleyHudTimer) clearTimeout(foleyHudTimer);
  foleyHudTimer = setTimeout(() => {
    els.foleyHud.classList.remove('show');
    setTimeout(() => {
      if (!els.foleyHud.classList.contains('show')) {
        els.foleyHud.hidden = true;
      }
    }, 180);
  }, 1800);
}

// =========================================================================
// STATION, FILTER & SEED HELPERS
// =========================================================================
function getCurrentStation() {
  return STATIONS[state.stationIndex];
}

function getFilteredStations() {
  const catId = (CATEGORIES[state.atlasCategoryIdx] || CATEGORIES[0]).id;
  const areaId = (AREAS[state.atlasAreaIdx] || AREAS[0]).id;
  const query = state.atlasSearch.trim().toLowerCase();

  return STATIONS.filter((s) => {
    if (catId !== 'all' && s.menuCategory !== catId) return false;
    if (areaId !== 'all' && (!s.areas || !s.areas.includes(areaId))) return false;
    if (query) {
      const hay = `${s.name} ${s.township || ''} ${s.town || ''} ${s.handle || ''} ${s.description || ''}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });
}

function getActiveSeed(station) {
  if (state.sessionSeeds.has(station.id)) {
    return state.sessionSeeds.get(station.id);
  }
  if (typeof state.lockedSeeds[station.id] === 'number') {
    state.sessionSeeds.set(station.id, state.lockedSeeds[station.id]);
    return state.lockedSeeds[station.id];
  }
  state.sessionSeeds.set(station.id, station.seed);
  return station.seed;
}

function markVisited(stationId) {
  if (!state.visitedIds.has(stationId)) {
    state.visitedIds.add(stationId);
    writeJson(LS_VISITED, Array.from(state.visitedIds));
  }
}

function updateSeedBadge(station, seed) {
  const isLocked = state.lockedSeeds[station.id] === seed;
  els.statusSeed.textContent = `${formatSeedCode(seed)}${isLocked ? '★' : ''}`;
}

// =========================================================================
// NATIVE iOS LOCK SCREEN CONTROLS (navigator.mediaSession)
// =========================================================================
function updateMediaSession() {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator) || !navigator.mediaSession) {
    return;
  }

  if (state.powerState === 'OFF') {
    try {
      navigator.mediaSession.metadata = null;
      navigator.mediaSession.playbackState = 'none';
    } catch {
      // Ignore unsupported mediaSession mutations
    }
    return;
  }

  const station = getCurrentStation();
  const biome = BIOMES[station.biome] || BIOMES.south_shore_bay;

  if (typeof MediaMetadata !== 'undefined') {
    let artwork = [];
    try {
      artwork = [
        { src: new URL('./icon-192.png', window.location.href).href, sizes: '192x192', type: 'image/png' },
        { src: new URL('./icon-512.png', window.location.href).href, sizes: '512x512', type: 'image/png' },
      ];
    } catch {
      artwork = [];
    }

    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: station.name,
        artist: 'LI-16 Town Deck',
        album: `${station.county} • ${biome.name}`,
        artwork,
      });
    } catch {
      // Ignore
    }
  }

  try {
    navigator.mediaSession.playbackState = engine.isPlaying ? 'playing' : 'paused';
  } catch {
    // Ignore
  }
}

function registerMediaSessionHandlers() {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator) || !navigator.mediaSession) {
    return;
  }
  const safeSetHandler = (action, fn) => {
    try {
      navigator.mediaSession.setActionHandler(action, fn);
    } catch {
      // Action not supported on this browser version
    }
  };

  safeSetHandler('play', () => {
    if (state.powerState === 'OFF') {
      powerOnSequence();
      return;
    }
    if (state.powerState === 'ON' && !engine.isPlaying) {
      engine.reengageIosAudioIfNeeded();
      const station = getCurrentStation();
      engine.loadAndPlay(station, getActiveSeed(station), true);
      updateTransportUI();
    }
  });

  safeSetHandler('pause', () => {
    if (engine.isPlaying) {
      engine.stop();
      updateTransportUI();
    }
  });

  safeSetHandler('previoustrack', () => {
    if (state.powerState === 'ON') {
      engine.reengageIosAudioIfNeeded();
      tuneRelativeInFilter(-1, true);
    }
  });

  safeSetHandler('nexttrack', () => {
    if (state.powerState === 'ON') {
      engine.reengageIosAudioIfNeeded();
      tuneRelativeInFilter(+1, true);
    }
  });
}

function updateTransportUI() {
  const playing = engine.isPlaying;
  els.btnPlay.classList.toggle('is-playing', playing);
  els.playIcon.textContent = playing ? '❚❚' : '▶';
  els.playLabel.textContent = playing ? 'PAUSE' : 'PLAY';
  els.ledPower.classList.toggle('active', playing);
  if (!playing) {
    els.bezelReadout.textContent = 'READY • 32 BARS';
    els.ledBeat.classList.remove('lit', 'beat-one');
  }
  updateMediaSession();
}

function selectStation(index, autoPlayIfPlaying = true, forcePlay = false) {
  const total = STATIONS.length;
  state.stationIndex = ((index % total) + total) % total;
  const station = getCurrentStation();
  const biome = BIOMES[station.biome] || BIOMES.south_shore_bay;
  const seed = getActiveSeed(station);
  const isBusiness =
    station.menuCategory === 'businesses' ||
    String(station.category || '').toLowerCase() === 'businesses' ||
    String(station.category || '').toLowerCase() === 'business';

  markVisited(station.id);
  try {
    localStorage.setItem(LS_LAST_STATION, station.id);
  } catch {
    // Ignore
  }

  // Update LCD Status Bar
  els.catIcon.innerHTML = getStationIcon(station);
  els.statusCounty.textContent = station.countyUpper;
  els.statusBiome.textContent = isBusiness ? 'LOCAL SPOT' : biome.shortName;
  els.statusTownship.textContent = isBusiness
    ? `${station.town || station.township} • LOCAL SPOT`
    : `${station.township} • ${String(station.category || 'town').toUpperCase()}`;

  // Audio playback or metadata preview
  const shouldPlay = forcePlay || (autoPlayIfPlaying && engine.isPlaying);
  let activeBpm = station.bpm;
  if (shouldPlay) {
    const track = engine.loadAndPlay(station, seed, true);
    activeBpm = track.bpm;
  } else {
    const meta = engine.previewMetadata(station, seed);
    activeBpm = meta.bpm;
    els.statusBpm.textContent = `${meta.bpm} BPM`;
    els.statusKey.textContent = meta.keyName;
  }

  // Update 1-Bit Landmark Sprite Viewport
  spriteRenderer.setStation(station, activeBpm);

  // Update RPG Dialogue Box + LOCAL SPOT / @handle + Historical Founding Year Badge (EST. YYYY)
  els.rpgTownName.textContent = station.name;
  if (els.rpgSpotTag) {
    if (isBusiness) {
      els.rpgSpotTag.textContent = station.handle || 'LOCAL SPOT';
      els.rpgSpotTag.hidden = false;
    } else {
      els.rpgSpotTag.hidden = true;
    }
  }
  els.rpgEraTag.textContent = `EST. ${station.foundedYear || 1850}`;
  els.rpgIndexTag.textContent = `${String(state.stationIndex + 1).padStart(3, '0')}/${STATIONS.length}`;
  els.rpgIndexTag.hidden = isBusiness;
  startTypewriter(station.description);

  updateSeedBadge(station, seed);
  updateTransportUI();
}

function tuneRelativeInFilter(delta, forcePlay = false) {
  const list = getFilteredStations();
  const pool = list.length ? list : STATIONS;
  const curr = getCurrentStation();
  const pos = pool.findIndex((s) => s.id === curr.id);
  const nextPos = pos === -1 ? 0 : (pos + delta + pool.length) % pool.length;
  selectStation(pool[nextPos].index, true, forcePlay);
}

function adjustFoleyVolume(deltaPct) {
  const currentPct = Math.round(state.foleyVolume * 100);
  const nextPct = Math.max(0, Math.min(100, currentPct + deltaPct));
  state.foleyVolume = nextPct / 100;
  if (nextPct > 0 && !state.foleyEnabled) {
    state.foleyEnabled = true;
    localStorage.setItem(LS_FOLEY_ON, 'true');
    engine.setFoleyEnabled(true);
  }
  localStorage.setItem(LS_FOLEY_VOL, String(nextPct));
  engine.setFoleyVolume(state.foleyVolume);
}

function toggleFoleyBus() {
  state.foleyEnabled = !state.foleyEnabled;
  localStorage.setItem(LS_FOLEY_ON, String(state.foleyEnabled));
  engine.setFoleyEnabled(state.foleyEnabled);
}

function toggleLockSeed() {
  const station = getCurrentStation();
  const seed = getActiveSeed(station);
  if (state.lockedSeeds[station.id] === seed) {
    delete state.lockedSeeds[station.id];
    showLcdToast(`UNLOCKED ${formatSeedCode(seed)}`);
  } else {
    state.lockedSeeds[station.id] = seed;
    showLcdToast(`LOCKED ${formatSeedCode(seed)} ★`);
  }
  writeJson(LS_LOCKED_SEEDS, state.lockedSeeds);
  updateSeedBadge(station, seed);
}

function togglePixelGrid() {
  state.pixelGridOn = !state.pixelGridOn;
  localStorage.setItem(LS_PIXEL_GRID, String(state.pixelGridOn));
  els.spriteViewport.classList.toggle('pixel-grid-on', state.pixelGridOn);
}

function toggleRecView() {
  state.recView = !state.recView;
  els.shell.classList.toggle('rec-view', state.recView);
  els.recBadgeText.textContent = state.recView ? 'REC' : 'OS v2.0';
}

function rerollCurrentSeed() {
  const station = getCurrentStation();
  const current = getActiveSeed(station);
  const nextSeed = current + 1;
  state.sessionSeeds.set(station.id, nextSeed);
  updateSeedBadge(station, nextSeed);

  if (engine.isPlaying) {
    engine.loadAndPlay(station, nextSeed, true);
  } else {
    const meta = engine.previewMetadata(station, nextSeed);
    els.statusBpm.textContent = `${meta.bpm} BPM`;
    els.statusKey.textContent = meta.keyName;
    spriteRenderer.setBpm(meta.bpm);
  }
  showLcdToast(`SEED ROLLED → ${formatSeedCode(nextSeed)}`);
}

async function runExportWav() {
  if (state.isExporting) return;
  state.isExporting = true;
  renderActiveView();
  showLcdToast('RENDERING 30s WAV...');

  try {
    const station = getCurrentStation();
    const seed = getActiveSeed(station);
    const { filename } = await export30sWav(station, seed, state.foleyEnabled, state.foleyVolume);
    showLcdToast(`SAVED: ${filename.slice(0, 26)}`);
  } catch (err) {
    console.error('WAV export failed:', err);
    showLcdToast('WAV EXPORT ERROR');
  } finally {
    state.isExporting = false;
    renderActiveView();
  }
}

// =========================================================================
// 25 UNIFIED THEME ENGINE (LIVE CHASSIS + MATERIAL + SCREEN SHADER SYNC)
// =========================================================================
function getEffectiveChassisTheme() {
  const idx = state.chassisOverrideIdx >= 0 ? state.chassisOverrideIdx : state.themeIdx;
  return UNIFIED_THEMES[idx] || UNIFIED_THEMES[0];
}

function getEffectiveScreenTheme() {
  const idx = state.screenOverrideIdx >= 0 ? state.screenOverrideIdx : state.themeIdx;
  return UNIFIED_THEMES[idx] || UNIFIED_THEMES[0];
}

function persistThemeState() {
  try {
    const base = UNIFIED_THEMES[state.themeIdx] || UNIFIED_THEMES[0];
    localStorage.setItem(LS_THEME_ID, base.id);
    if (state.chassisOverrideIdx >= 0) {
      localStorage.setItem(LS_CHASSIS_OVERRIDE, UNIFIED_THEMES[state.chassisOverrideIdx].id);
    } else {
      localStorage.removeItem(LS_CHASSIS_OVERRIDE);
    }
    if (state.screenOverrideIdx >= 0) {
      localStorage.setItem(LS_SCREEN_OVERRIDE, UNIFIED_THEMES[state.screenOverrideIdx].id);
    } else {
      localStorage.removeItem(LS_SCREEN_OVERRIDE);
    }
  } catch {
    // Ignore storage errors
  }
}

function applyCurrentTheme() {
  const chassisTheme = getEffectiveChassisTheme();
  const screenTheme = getEffectiveScreenTheme();

  const root = document.documentElement;
  const chassisVars = buildChassisVars(chassisTheme);
  for (const [k, v] of Object.entries(chassisVars)) {
    root.style.setProperty(k, v);
  }

  const { vars: screenVars, canvas: vizPalette } = buildScreenVars(screenTheme);
  for (const [k, v] of Object.entries(screenVars)) {
    root.style.setProperty(k, v);
  }

  // Apply material & display shader hooks to the hardware shell
  els.shell.dataset.material = chassisTheme.materialStyle || 'matte_grain';
  els.shell.dataset.screen = screenTheme.screenStyle || 'ips_crisp';

  // Sync iOS/Android browser chrome & full-bleed backdrop color
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute('content', chassisTheme.chassisBg);

  // Instant zero-flicker 1-bit sprite, boot screen & spectrum recoloring
  spriteRenderer.syncPaletteFromCss();
  bootScreen.syncPaletteFromCss();
  spectrumViz.setPalette(vizPalette);
  persistThemeState();
}

function cycleUnifiedTheme(delta) {
  const len = UNIFIED_THEMES.length;
  state.themeIdx = (state.themeIdx + delta + len) % len;
  applyCurrentTheme();
}

function cycleChassisOverride(delta) {
  const len = UNIFIED_THEMES.length;
  // Cycle: -1 (SYNCED) -> 0 .. 24 -> -1
  const current = state.chassisOverrideIdx;
  if (current === -1) {
    state.chassisOverrideIdx = delta > 0 ? (state.themeIdx + 1) % len : (state.themeIdx - 1 + len) % len;
  } else {
    const next = current + delta;
    if (next < 0 || next >= len) {
      state.chassisOverrideIdx = -1;
    } else {
      state.chassisOverrideIdx = next;
    }
  }
  applyCurrentTheme();
}

function cycleScreenOverride(delta) {
  const len = UNIFIED_THEMES.length;
  const current = state.screenOverrideIdx;
  if (current === -1) {
    state.screenOverrideIdx = delta > 0 ? (state.themeIdx + 1) % len : (state.themeIdx - 1 + len) % len;
  } else {
    const next = current + delta;
    if (next < 0 || next >= len) {
      state.screenOverrideIdx = -1;
    } else {
      state.screenOverrideIdx = next;
    }
  }
  applyCurrentTheme();
}

function resetWorkshopToPreset() {
  state.chassisOverrideIdx = -1;
  state.screenOverrideIdx = -1;
  applyCurrentTheme();
  showLcdToast('RESET TO PRESET');
}

// =========================================================================
// LCD OS VIEW SWITCHING & RENDERING
// =========================================================================
function setView(viewName) {
  state.view = viewName;
  for (const [name, el] of Object.entries(els.views)) {
    el.hidden = name !== viewName;
  }
  els.btnMenu.classList.toggle('is-active', viewName !== 'NOW_PLAYING');
  renderActiveView();
}

function renderActiveView() {
  switch (state.view) {
    case 'MAIN_MENU':
      renderMainMenu();
      break;
    case 'LI_ATLAS':
      renderAtlasView();
      break;
    case 'WORKSHOP':
      renderWorkshopView();
      break;
    case 'SOUND_FOLEY':
      renderSoundView();
      break;
    case 'STUDIO_TOOLS':
      renderStudioView();
      break;
    default:
      break;
  }
}

function renderMainMenu() {
  els.mainMenuExplored.textContent = `${state.visitedIds.size}/${STATIONS.length}`;
  els.mainMenuList.innerHTML = MAIN_MENU_ITEMS.map((item, idx) => {
    const active = idx === state.mainMenuCursor;
    return `<li class="os-menu-row${active ? ' is-selected' : ''}">
      <span class="os-cursor">${active ? '▶' : ' '}</span>
      <span class="os-row-label">${item.label}</span>
    </li>`;
  }).join('');
  els.mainMenuDesc.textContent = MAIN_MENU_ITEMS[state.mainMenuCursor].desc;
}

function isAtlasUnfiltered() {
  return state.atlasCategoryIdx === 0 && state.atlasAreaIdx === 0 && state.atlasSearch.trim() === '';
}

function getAtlasRows() {
  const stations = getFilteredStations();
  if (stations.length === 0) return [];
  if (isAtlasUnfiltered()) {
    return [{ isRandom: true, name: '★ RANDOM UNEXPLORED', category: 'random' }, ...stations];
  }
  return stations;
}

function resetAtlasFilters() {
  state.atlasSearch = '';
  state.atlasCategoryIdx = 0;
  state.atlasAreaIdx = 0;
  state.atlasCursor = 0;
  state.atlasScrollTop = 0;
  state.atlasFocus = 'LIST';
  if (els.atlasSearchInput) els.atlasSearchInput.value = '';
  renderAtlasView();
}

function openMenuAtlasView() {
  state.atlasFocus = 'LIST';
  state.atlasModeCursor = 0;
  const rows = getAtlasRows();
  const currId = getCurrentStation().id;
  const foundIdx = rows.findIndex((r) => !r.isRandom && r.id === currId);
  state.atlasCursor = foundIdx >= 0 ? foundIdx : 0;
  state.atlasScrollTop = Math.max(0, state.atlasCursor - 1);
  setView('LI_ATLAS');
}

function activateAtlasRow(chosen) {
  if (!chosen) {
    resetAtlasFilters();
    return;
  }
  if (els.atlasSearchInput && document.activeElement === els.atlasSearchInput) {
    els.atlasSearchInput.blur();
  }
  if (chosen.isRandom) {
    engine.click('a', 'roll');
    let pool = getFilteredStations().filter((s) => !state.visitedIds.has(s.id));
    if (pool.length === 0) {
      pool = STATIONS.filter((s) => !state.visitedIds.has(s.id));
    }
    if (pool.length === 0) {
      state.visitedIds.clear();
      writeJson(LS_VISITED, []);
      pool = STATIONS;
    }
    const pick = pool[Math.floor(Math.random() * pool.length)];
    setView('NOW_PLAYING');
    selectStation(pick.index, true, true);
    showLcdToast(`★ DISCOVERED: ${pick.name.toUpperCase()}`);
    return;
  }
  engine.click('a', 'confirm');
  setView('NOW_PLAYING');
  selectStation(chosen.index, true, true);
}

function renderAtlasView() {
  const matches = getFilteredStations();
  const rows = getAtlasRows();
  const totalCount = rows.length;

  // Live Match Counter (e.g. "14 FOUND")
  els.atlasHeaderCount.textContent = `${matches.length} FOUND`;

  // Sync search clear button & input value without clobbering active typing cursor
  if (els.atlasSearchInput && els.atlasSearchInput.value !== state.atlasSearch) {
    els.atlasSearchInput.value = state.atlasSearch;
  }
  if (els.atlasSearchClear) {
    els.atlasSearchClear.hidden = state.atlasSearch.length === 0;
  }

  // Highlight active D-pad focus zone
  els.atlasModeStrip.classList.toggle('is-focus-zone', state.atlasFocus === 'NAV');
  els.atlasCatRow.classList.toggle('is-focus-zone', state.atlasFocus === 'CAT');
  els.atlasAreaRow.classList.toggle('is-focus-zone', state.atlasFocus === 'AREA');
  els.atlasBody.classList.toggle('is-focus-zone', state.atlasFocus === 'LIST');

  // Render Quick System Submenu Strip (ATLAS | WORKSHOP | FOLEY | STUDIO)
  els.atlasModeStrip.innerHTML = MENU_MODE_TABS.map((m, i) => {
    const isActive = m.id === 'LI_ATLAS';
    const isCursor = state.atlasFocus === 'NAV' && i === state.atlasModeCursor;
    return `<button type="button" class="os-mode-btn${isActive ? ' is-active' : ''}${isCursor ? ' is-cursor' : ''}" data-mode-view="${m.id}" role="tab" aria-selected="${isActive}">${m.label}</button>`;
  }).join('');

  // Render Category Row: ALL | TOWNS | LANDMARKS | BUSINESSES
  els.atlasCatRow.innerHTML = CATEGORIES.map((c, i) => {
    const active = i === state.atlasCategoryIdx;
    return `<button type="button" class="os-filter-pill${active ? ' is-active' : ''}" data-cat-idx="${i}" aria-pressed="${active}">${c.label}</button>`;
  }).join('');

  // Render Area Row: ALL | NASSAU | SUFFOLK WEST | SUFFOLK EAST | SOUTH SHORE | NORTH SHORE | EAST END
  els.atlasAreaRow.innerHTML = AREAS.map((a, i) => {
    const active = i === state.atlasAreaIdx;
    return `<button type="button" class="os-filter-pill${active ? ' is-active' : ''}" data-area-idx="${i}" aria-pressed="${active}">${a.label}</button>`;
  }).join('');

  // Auto-scroll active Area pill into view horizontally when cycling via D-pad
  const activeAreaEl = els.atlasAreaRow.querySelector('.os-filter-pill.is-active');
  if (activeAreaEl && typeof activeAreaEl.scrollIntoView === 'function') {
    activeAreaEl.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  // Handle Zero Matches with Quick RESET Button
  if (totalCount === 0) {
    els.atlasPixelList.hidden = true;
    els.atlasScrollbar.hidden = true;
    els.atlasEmptyState.hidden = false;
    state.atlasCursor = 0;
    state.atlasScrollTop = 0;
    return;
  }

  els.atlasEmptyState.hidden = true;
  els.atlasPixelList.hidden = false;
  els.atlasScrollbar.hidden = false;

  // Clamp cursor & sliding 5-row window
  state.atlasCursor = Math.max(0, Math.min(totalCount - 1, state.atlasCursor));
  if (state.atlasCursor < state.atlasScrollTop) {
    state.atlasScrollTop = state.atlasCursor;
  } else if (state.atlasCursor >= state.atlasScrollTop + ATLAS_VISIBLE_ROWS) {
    state.atlasScrollTop = state.atlasCursor - ATLAS_VISIBLE_ROWS + 1;
  }
  const maxScroll = Math.max(0, totalCount - ATLAS_VISIBLE_ROWS);
  state.atlasScrollTop = Math.max(0, Math.min(maxScroll, state.atlasScrollTop));

  const activeStationId = getCurrentStation().id;
  const slice = rows.slice(state.atlasScrollTop, state.atlasScrollTop + ATLAS_VISIBLE_ROWS);

  els.atlasPixelList.innerHTML = slice
    .map((item, localIdx) => {
      const globalIdx = state.atlasScrollTop + localIdx;
      const isSelected = state.atlasFocus === 'LIST' && globalIdx === state.atlasCursor;

      if (item.isRandom) {
        return `<li class="os-atlas-row os-random-row${isSelected ? ' is-selected' : ''}" data-row-idx="${globalIdx}">
          <span class="os-cursor">${isSelected ? '▶' : ' '}</span>
          <span class="os-cat-mini">${CATEGORY_ICONS.random}</span>
          <span class="os-atlas-name">RANDOM UNEXPLORED</span>
          <span class="os-atlas-flag">✦</span>
        </li>`;
      }

      const isCurrent = item.id === activeStationId;
      const isLocked = typeof state.lockedSeeds[item.id] === 'number';
      const isVisited = state.visitedIds.has(item.id);
      const flag = isCurrent ? '♪' : isLocked ? '★' : isVisited ? '•' : '';
      const subTag = item.handle ? `<span class="os-atlas-sub">${item.handle}</span>` : '';

      return `<li class="os-atlas-row${isSelected ? ' is-selected' : ''}${isCurrent ? ' is-playing-row' : ''}" data-row-idx="${globalIdx}">
        <span class="os-cursor">${isSelected ? '▶' : ' '}</span>
        <span class="os-cat-mini">${getStationIcon(item)}</span>
        <span class="os-atlas-name">${item.name}</span>
        ${subTag}
        <span class="os-atlas-flag">${flag}</span>
      </li>`;
    })
    .join('');

  // Update 1-bit pixel scrollbar thumb
  const thumbPct = Math.max(12, Math.min(100, (ATLAS_VISIBLE_ROWS / Math.max(1, totalCount)) * 100));
  const topPct = maxScroll > 0 ? (state.atlasScrollTop / maxScroll) * (100 - thumbPct) : 0;
  els.atlasScrollThumb.style.height = `${thumbPct}%`;
  els.atlasScrollThumb.style.top = `${topPct}%`;
}

function formatShaderName(code) {
  return String(code || '').replace(/_/g, ' ').toUpperCase();
}

function renderWorkshopView() {
  const baseTheme = UNIFIED_THEMES[state.themeIdx];
  const effChassis = getEffectiveChassisTheme();
  const effScreen = getEffectiveScreenTheme();
  const hasOverride = state.chassisOverrideIdx >= 0 || state.screenOverrideIdx >= 0;

  els.workshopHeaderMeta.textContent = hasOverride ? 'CUSTOM MIX' : baseTheme.index;

  const chassisLabel =
    state.chassisOverrideIdx >= 0
      ? `${effChassis.index} ${effChassis.name.toUpperCase()}`
      : 'SYNCED';
  const screenLabel =
    state.screenOverrideIdx >= 0
      ? `${effScreen.index} ${effScreen.name.toUpperCase()}`
      : 'SYNCED';

  const rows = [
    {
      label: 'THEME',
      value: `◀ ${baseTheme.index} ${baseTheme.name.toUpperCase()} ▶`,
      count: baseTheme.index,
      isReset: false,
    },
    {
      label: 'CHASSIS OVERRIDE',
      value: `◀ ${chassisLabel} ▶`,
      count: state.chassisOverrideIdx >= 0 ? 'MIX' : 'AUTO',
      isReset: false,
    },
    {
      label: 'SCREEN OVERRIDE',
      value: `◀ ${screenLabel} ▶`,
      count: state.screenOverrideIdx >= 0 ? 'MIX' : 'AUTO',
      isReset: false,
    },
    {
      label: 'RESET TO PRESET',
      value: hasOverride ? '[PRESS A]' : '[SYNCED]',
      count: '',
      isReset: true,
    },
  ];

  els.workshopList.innerHTML = rows
    .map((r, i) => {
      const active = i === state.workshopCursor;
      if (r.isReset) {
        return `<li class="os-workshop-row ws-reset-row${active ? ' is-selected' : ''}">
          <span class="ws-row-head">
            <span class="os-cursor">${active ? '▶' : ' '}</span>
            <span>${r.label}</span>
          </span>
          <span class="ws-row-count">${r.value}</span>
        </li>`;
      }
      return `<li class="os-workshop-row${active ? ' is-selected' : ''}">
        <div class="ws-row-head">
          <span class="os-cursor">${active ? '▶' : ' '}</span>
          <span class="ws-row-key">${r.label}</span>
          <span class="ws-row-count">${r.count}</span>
        </div>
        <div class="ws-row-val">${r.value}</div>
      </li>`;
    })
    .join('');

  els.workshopSwatches.innerHTML = [effChassis.chassisBg, effChassis.btnABg, effScreen.screenBg, effScreen.screenFg]
    .map((c) => `<span class="ws-swatch" style="background:${c}"></span>`)
    .join('');

  els.workshopStyleNote.textContent = `${formatShaderName(effChassis.materialStyle)} • ${formatShaderName(effScreen.screenStyle)}`;
}

function renderSoundView() {
  const station = getCurrentStation();
  const biome = BIOMES[station.biome] || BIOMES.south_shore_bay;
  const seed = getActiveSeed(station);
  const isLocked = state.lockedSeeds[station.id] === seed;
  const volPct = Math.round(state.foleyVolume * 100);

  els.soundBiomeTag.textContent = biome.shortName;

  const rows = [
    { label: 'FOLEY BUS', value: state.foleyEnabled ? 'ON' : 'OFF', desc: `Ambience: ${biome.foleyLabel}.` },
    {
      label: 'FOLEY VOL',
      value: `${volPct}%`,
      desc: 'Use ◀ / ▶ to adjust environmental foley level.',
    },
    {
      label: 'LOCK SEED',
      value: isLocked ? `★ ${formatSeedCode(seed)}` : 'OFF',
      desc: `Save favorite seed for ${station.name}.`,
    },
    {
      label: 'PIXEL GRID',
      value: state.pixelGridOn ? 'ON' : 'OFF',
      desc: 'Toggle retro 1-bit LCD matrix grid overlay.',
    },
  ];

  els.soundMenuList.innerHTML = rows
    .map((r, i) => {
      const active = i === state.soundCursor;
      return `<li class="os-menu-row os-kv-row${active ? ' is-selected' : ''}">
        <span class="os-cursor">${active ? '▶' : ' '}</span>
        <span class="os-row-label">${r.label}</span>
        <span class="os-row-val">[${r.value}]</span>
      </li>`;
    })
    .join('');

  els.soundMenuDesc.textContent = rows[state.soundCursor].desc;
}

function renderStudioView() {
  const rows = [
    {
      label: 'REC VIEW',
      value: state.recView ? 'ON' : 'OFF',
      desc: 'Clean recording mode: hides OS badge & LCD hints.',
    },
    {
      label: 'EXPORT 30s WAV',
      value: state.isExporting ? 'WAIT...' : 'GO',
      desc: 'Render 30s stereo GBA synth + foley WAV without clipping.',
    },
  ];

  els.studioMenuList.innerHTML = rows
    .map((r, i) => {
      const active = i === state.studioCursor;
      return `<li class="os-menu-row os-kv-row${active ? ' is-selected' : ''}">
        <span class="os-cursor">${active ? '▶' : ' '}</span>
        <span class="os-row-label">${r.label}</span>
        <span class="os-row-val">[${r.value}]</span>
      </li>`;
    })
    .join('');

  els.studioMenuDesc.textContent = rows[state.studioCursor].desc;
}

// =========================================================================
// TOP-LEVEL HARDWARE POWER STATE MACHINE (OFF -> BOOTING -> ON -> OFF)
// =========================================================================
let bootCompleteTimer = null;
let powerFlashTimer = null;
let shutoffHideTimer = null;

function hideAllLcdViews() {
  els.bootView.hidden = true;
  for (const el of Object.values(els.views)) {
    el.hidden = true;
  }
  els.foleyHud.hidden = true;
  els.foleyHud.classList.remove('show');
  els.lcdToast.hidden = true;
  els.lcdToast.classList.remove('show');
}

function triggerPowerFlash(className, durationMs) {
  if (powerFlashTimer) {
    clearTimeout(powerFlashTimer);
    powerFlashTimer = null;
  }
  els.powerFlash.classList.remove('flash-on', 'flash-off');
  // Force reflow so rapid power cycles re-trigger CSS keyframe cleanly
  void els.powerFlash.offsetWidth;
  els.powerFlash.classList.add(className);
  powerFlashTimer = setTimeout(() => {
    els.powerFlash.classList.remove(className);
    powerFlashTimer = null;
  }, durationMs);
}

function clearPowerTimers() {
  if (bootCompleteTimer) {
    clearTimeout(bootCompleteTimer);
    bootCompleteTimer = null;
  }
  if (shutoffHideTimer) {
    clearTimeout(shutoffHideTimer);
    shutoffHideTimer = null;
  }
}

/**
 * Turning ON (OFF -> BOOTING -> ON):
 * Runs synchronously inside PWR button's pointerdown/click gesture so iOS Safari
 * unlocks Web Audio immediately and plays the 16-bit GBA startup chime cleanly,
 * while preloading the real GM sampled orchestral instruments via smplr.
 */
function powerOnSequence() {
  clearPowerTimers();

  // Synchronously force iOS 'playback' audio session (navigator.audioSession + silent <audio>.play())
  // AND unlock/resume Web AudioContext on the exact PWR gesture so Silent Mode plays audibly!
  engine.unlockIosAudioSession();
  engine.click('power-on');

  // Schedule GBA crystalline Major 9th startup chime at +1.0s (exact sync with diagonal glint!)
  engine.playBootChime(1.0);

  state.powerState = 'BOOTING';
  state.bootStartPerf = performance.now();

  els.shell.dataset.power = 'booting';
  els.btnPower.setAttribute('aria-pressed', 'true');
  els.recBadgeText.textContent = 'BOOT';
  els.bezelReadout.textContent = 'LOADING SOUNDFONT...';

  hideAllLcdViews();
  bootScreen.syncPaletteFromCss();
  bootScreen.setLoadProgress(0.05, 'LOADING SOUNDFONT...');
  bootScreen.renderFrame(0);
  els.bootView.hidden = false;

  engine.onSoundfontProgress = ({ progress, label }) => {
    bootScreen.setLoadProgress(progress, label);
    if (state.powerState === 'BOOTING') {
      els.bezelReadout.textContent = label;
    }
  };

  // 0.0s – 0.2s: Brief horizontal LCD polarization flash
  triggerPowerFlash('flash-on', 220);

  // Kick off smplr GM Soundfont preload in parallel with the 2.2s boot animation (capped cleanly so offline boots fast)
  const bootStation = getCurrentStation();
  const bootSeed = getActiveSeed(bootStation);
  const soundfontReadyPromise = engine
    .preloadSoundfontsForStation(bootStation, bootSeed, 2400)
    .catch(() => false);

  // 2.2s minimum boot animation + wait for priority soundfonts (max +0.3s extra) -> NOW_PLAYING on Beat 1!
  bootCompleteTimer = setTimeout(async () => {
    bootCompleteTimer = null;
    await Promise.race([
      soundfontReadyPromise,
      new Promise((resolve) => setTimeout(resolve, 450)),
    ]);
    if (state.powerState !== 'BOOTING') return;

    state.powerState = 'ON';
    els.shell.dataset.power = 'on';
    els.bootView.hidden = true;
    els.recBadgeText.textContent = state.recView ? 'REC' : 'OS v2.0';

    setView('NOW_PLAYING');
    selectStation(state.stationIndex, true, true);
  }, 2200);
}

/**
 * Clean Power-Down Reset (ON / BOOTING -> OFF):
 * Disposes all Web Audio oscillators, foley noise/LFOs, and delay buffers immediately,
 * plays mechanical power-off click, runs 150ms horizontal LCD collapse, extinguishes LEDs.
 */
function powerOffSequence() {
  clearPowerTimers();
  if (typewriterTimer) {
    clearInterval(typewriterTimer);
    typewriterTimer = null;
  }

  engine.powerOff();
  engine.click('power-off');

  state.powerState = 'OFF';
  state.view = 'NOW_PLAYING';
  els.shell.dataset.power = 'shutting-down';
  els.btnPower.setAttribute('aria-pressed', 'false');
  els.btnMenu.classList.remove('is-active');
  els.btnPlay.classList.remove('is-playing');
  els.playIcon.textContent = '▶';
  els.playLabel.textContent = 'PLAY';
  els.ledPower.classList.remove('active');
  els.ledBeat.classList.remove('lit', 'beat-one');
  els.bezelReadout.textContent = 'POWER OFF';
  els.recBadgeText.textContent = 'OFF';

  // Quick 150ms horizontal LCD shutoff collapse before resting in dark unlit glass state
  triggerPowerFlash('flash-off', 165);
  updateMediaSession();

  shutoffHideTimer = setTimeout(() => {
    shutoffHideTimer = null;
    if (state.powerState !== 'OFF') return;
    hideAllLcdViews();
    els.shell.dataset.power = 'off';
  }, 150);
}

function handlePowerToggle() {
  if (state.powerState === 'OFF') {
    powerOnSequence();
  } else {
    powerOffSequence();
  }
}

function enterStrictOffState() {
  clearPowerTimers();
  state.powerState = 'OFF';
  els.shell.dataset.power = 'off';
  els.btnPower.setAttribute('aria-pressed', 'false');
  els.btnMenu.classList.remove('is-active');
  els.btnPlay.classList.remove('is-playing');
  els.playIcon.textContent = '▶';
  els.playLabel.textContent = 'PLAY';
  els.ledPower.classList.remove('active');
  els.ledBeat.classList.remove('lit', 'beat-one');
  els.bezelReadout.textContent = 'POWER OFF';
  els.recBadgeText.textContent = 'OFF';
  hideAllLcdViews();
  updateMediaSession();
}

// =========================================================================
// HARDWARE INPUT ROUTER (D-PAD, A, B, MENU, PLAY, RE-ROLL)
// While powerState !== 'ON': buttons remain mechanically clickable (sound + travel)
// but do NOTHING on the LCD.
// =========================================================================
function handleUp() {
  if (state.powerState !== 'ON') {
    engine.click('dpad');
    return;
  }
  if (state.view === 'NOW_PLAYING') {
    engine.click('dpad', 'move');
    adjustFoleyVolume(+5);
    showFoleyHud();
    return;
  }
  if (state.view === 'MAIN_MENU') {
    engine.click('dpad', 'move');
    state.mainMenuCursor = (state.mainMenuCursor - 1 + MAIN_MENU_ITEMS.length) % MAIN_MENU_ITEMS.length;
    renderMainMenu();
    return;
  }
  if (state.view === 'LI_ATLAS') {
    engine.click('dpad', 'move');
    if (state.atlasFocus === 'LIST') {
      const total = getAtlasRows().length;
      if (total === 0 || state.atlasCursor === 0) {
        state.atlasFocus = 'AREA';
      } else {
        state.atlasCursor = Math.max(0, state.atlasCursor - 1);
      }
    } else if (state.atlasFocus === 'AREA') {
      state.atlasFocus = 'CAT';
    } else if (state.atlasFocus === 'CAT') {
      state.atlasFocus = 'NAV';
    } else if (state.atlasFocus === 'NAV') {
      const total = getAtlasRows().length;
      state.atlasFocus = 'LIST';
      if (total > 0) state.atlasCursor = total - 1;
    }
    renderAtlasView();
    return;
  }
  if (state.view === 'WORKSHOP') {
    engine.click('dpad', 'move');
    state.workshopCursor = (state.workshopCursor - 1 + 4) % 4;
    renderWorkshopView();
    return;
  }
  if (state.view === 'SOUND_FOLEY') {
    engine.click('dpad', 'move');
    state.soundCursor = (state.soundCursor - 1 + 4) % 4;
    renderSoundView();
    return;
  }
  if (state.view === 'STUDIO_TOOLS') {
    engine.click('dpad', 'move');
    state.studioCursor = state.studioCursor === 0 ? 1 : 0;
    renderStudioView();
  }
}

function handleDown() {
  if (state.powerState !== 'ON') {
    engine.click('dpad');
    return;
  }
  if (state.view === 'NOW_PLAYING') {
    engine.click('dpad', 'move');
    adjustFoleyVolume(-5);
    showFoleyHud();
    return;
  }
  if (state.view === 'MAIN_MENU') {
    engine.click('dpad', 'move');
    state.mainMenuCursor = (state.mainMenuCursor + 1) % MAIN_MENU_ITEMS.length;
    renderMainMenu();
    return;
  }
  if (state.view === 'LI_ATLAS') {
    engine.click('dpad', 'move');
    if (state.atlasFocus === 'NAV') {
      state.atlasFocus = 'CAT';
    } else if (state.atlasFocus === 'CAT') {
      state.atlasFocus = 'AREA';
    } else if (state.atlasFocus === 'AREA') {
      state.atlasFocus = 'LIST';
      state.atlasCursor = 0;
      state.atlasScrollTop = 0;
    } else {
      const total = getAtlasRows().length;
      if (total > 0) {
        state.atlasCursor = (state.atlasCursor + 1) % total;
      }
    }
    renderAtlasView();
    return;
  }
  if (state.view === 'WORKSHOP') {
    engine.click('dpad', 'move');
    state.workshopCursor = (state.workshopCursor + 1) % 4;
    renderWorkshopView();
    return;
  }
  if (state.view === 'SOUND_FOLEY') {
    engine.click('dpad', 'move');
    state.soundCursor = (state.soundCursor + 1) % 4;
    renderSoundView();
    return;
  }
  if (state.view === 'STUDIO_TOOLS') {
    engine.click('dpad', 'move');
    state.studioCursor = state.studioCursor === 0 ? 1 : 0;
    renderStudioView();
  }
}

function handleLeft() {
  if (state.powerState !== 'ON') {
    engine.click('dpad');
    return;
  }
  if (state.view === 'NOW_PLAYING') {
    engine.click('dpad', 'move');
    tuneRelativeInFilter(-1);
    return;
  }
  if (state.view === 'LI_ATLAS') {
    engine.click('dpad', 'move');
    if (state.atlasFocus === 'NAV') {
      state.atlasModeCursor = (state.atlasModeCursor - 1 + MENU_MODE_TABS.length) % MENU_MODE_TABS.length;
    } else if (state.atlasFocus === 'AREA') {
      state.atlasAreaIdx = (state.atlasAreaIdx - 1 + AREAS.length) % AREAS.length;
      state.atlasCursor = 0;
      state.atlasScrollTop = 0;
    } else {
      // CAT or LIST -> cycle Category pills cleanly
      state.atlasCategoryIdx = (state.atlasCategoryIdx - 1 + CATEGORIES.length) % CATEGORIES.length;
      state.atlasCursor = 0;
      state.atlasScrollTop = 0;
    }
    renderAtlasView();
    return;
  }
  if (state.view === 'WORKSHOP') {
    if (state.workshopCursor === 0) {
      engine.click('dpad', 'toggle');
      cycleUnifiedTheme(-1);
      renderWorkshopView();
    } else if (state.workshopCursor === 1) {
      engine.click('dpad', 'toggle');
      cycleChassisOverride(-1);
      renderWorkshopView();
    } else if (state.workshopCursor === 2) {
      engine.click('dpad', 'toggle');
      cycleScreenOverride(-1);
      renderWorkshopView();
    }
    return;
  }
  if (state.view === 'SOUND_FOLEY') {
    engine.click('dpad', 'toggle');
    if (state.soundCursor === 0) toggleFoleyBus();
    else if (state.soundCursor === 1) adjustFoleyVolume(-5);
    else if (state.soundCursor === 2) toggleLockSeed();
    else if (state.soundCursor === 3) togglePixelGrid();
    renderSoundView();
    return;
  }
  if (state.view === 'STUDIO_TOOLS' && state.studioCursor === 0) {
    engine.click('dpad', 'toggle');
    toggleRecView();
    renderStudioView();
  }
}

function handleRight() {
  if (state.powerState !== 'ON') {
    engine.click('dpad');
    return;
  }
  if (state.view === 'NOW_PLAYING') {
    engine.click('dpad', 'move');
    tuneRelativeInFilter(+1);
    return;
  }
  if (state.view === 'LI_ATLAS') {
    engine.click('dpad', 'move');
    if (state.atlasFocus === 'NAV') {
      state.atlasModeCursor = (state.atlasModeCursor + 1) % MENU_MODE_TABS.length;
    } else if (state.atlasFocus === 'AREA') {
      state.atlasAreaIdx = (state.atlasAreaIdx + 1) % AREAS.length;
      state.atlasCursor = 0;
      state.atlasScrollTop = 0;
    } else {
      state.atlasCategoryIdx = (state.atlasCategoryIdx + 1) % CATEGORIES.length;
      state.atlasCursor = 0;
      state.atlasScrollTop = 0;
    }
    renderAtlasView();
    return;
  }
  if (state.view === 'WORKSHOP') {
    if (state.workshopCursor === 0) {
      engine.click('dpad', 'toggle');
      cycleUnifiedTheme(+1);
      renderWorkshopView();
    } else if (state.workshopCursor === 1) {
      engine.click('dpad', 'toggle');
      cycleChassisOverride(+1);
      renderWorkshopView();
    } else if (state.workshopCursor === 2) {
      engine.click('dpad', 'toggle');
      cycleScreenOverride(+1);
      renderWorkshopView();
    }
    return;
  }
  if (state.view === 'SOUND_FOLEY') {
    engine.click('dpad', 'toggle');
    if (state.soundCursor === 0) toggleFoleyBus();
    else if (state.soundCursor === 1) adjustFoleyVolume(+5);
    else if (state.soundCursor === 2) toggleLockSeed();
    else if (state.soundCursor === 3) togglePixelGrid();
    renderSoundView();
    return;
  }
  if (state.view === 'STUDIO_TOOLS' && state.studioCursor === 0) {
    engine.click('dpad', 'toggle');
    toggleRecView();
    renderStudioView();
  }
}

function handleConfirmA() {
  if (state.powerState !== 'ON') {
    engine.click('a');
    return;
  }
  if (state.view === 'NOW_PLAYING') {
    engine.click('a', 'confirm');
    if (!finishTypewriterImmediately()) {
      openMenuAtlasView();
    }
    return;
  }

  if (state.view === 'MAIN_MENU') {
    engine.click('a', 'confirm');
    const target = MAIN_MENU_ITEMS[state.mainMenuCursor].id;
    if (target === 'LI_ATLAS') {
      openMenuAtlasView();
    } else {
      setView(target);
    }
    return;
  }

  if (state.view === 'LI_ATLAS') {
    if (state.atlasFocus === 'NAV') {
      const target = MENU_MODE_TABS[state.atlasModeCursor]?.id || 'LI_ATLAS';
      engine.click('a', 'confirm');
      if (target === 'LI_ATLAS') {
        state.atlasFocus = 'LIST';
        renderAtlasView();
      } else {
        setView(target);
      }
      return;
    }
    if (state.atlasFocus === 'CAT') {
      engine.click('a', 'toggle');
      state.atlasCategoryIdx = (state.atlasCategoryIdx + 1) % CATEGORIES.length;
      state.atlasCursor = 0;
      state.atlasScrollTop = 0;
      renderAtlasView();
      return;
    }
    if (state.atlasFocus === 'AREA') {
      engine.click('a', 'toggle');
      state.atlasAreaIdx = (state.atlasAreaIdx + 1) % AREAS.length;
      state.atlasCursor = 0;
      state.atlasScrollTop = 0;
      renderAtlasView();
      return;
    }

    const rows = getAtlasRows();
    if (rows.length === 0) {
      engine.click('a', 'confirm');
      resetAtlasFilters();
      return;
    }
    activateAtlasRow(rows[state.atlasCursor]);
    return;
  }

  if (state.view === 'WORKSHOP') {
    if (state.workshopCursor === 0) {
      engine.click('a', 'toggle');
      cycleUnifiedTheme(+1);
    } else if (state.workshopCursor === 1) {
      engine.click('a', 'toggle');
      cycleChassisOverride(+1);
    } else if (state.workshopCursor === 2) {
      engine.click('a', 'toggle');
      cycleScreenOverride(+1);
    } else {
      engine.click('a', 'confirm');
      resetWorkshopToPreset();
    }
    renderWorkshopView();
    return;
  }

  if (state.view === 'SOUND_FOLEY') {
    engine.click('a', 'toggle');
    if (state.soundCursor === 0) toggleFoleyBus();
    else if (state.soundCursor === 1) adjustFoleyVolume(+10);
    else if (state.soundCursor === 2) toggleLockSeed();
    else if (state.soundCursor === 3) togglePixelGrid();
    renderSoundView();
    return;
  }

  if (state.view === 'STUDIO_TOOLS') {
    engine.click('a', 'confirm');
    if (state.studioCursor === 0) {
      toggleRecView();
      renderStudioView();
      if (state.recView) {
        setView('NOW_PLAYING');
      }
    } else {
      runExportWav();
    }
  }
}

function handleBackB() {
  if (state.powerState !== 'ON') {
    engine.click('b');
    return;
  }
  if (state.view === 'NOW_PLAYING') {
    engine.click('b', 'back');
    if (state.recView) {
      toggleRecView();
      showLcdToast('REC VIEW: OFF');
    }
    return;
  }
  if (els.atlasSearchInput && document.activeElement === els.atlasSearchInput) {
    els.atlasSearchInput.blur();
  }
  engine.click('b', 'back');
  if (state.view === 'LI_ATLAS' || state.view === 'MAIN_MENU') {
    setView('NOW_PLAYING');
  } else {
    openMenuAtlasView();
  }
}

function handleMenuToggle() {
  if (state.powerState !== 'ON') {
    engine.click('menu');
    return;
  }
  if (els.atlasSearchInput && document.activeElement === els.atlasSearchInput) {
    els.atlasSearchInput.blur();
  }
  if (state.view === 'NOW_PLAYING') {
    engine.click('menu', 'menu');
    openMenuAtlasView();
  } else {
    engine.click('menu', 'back');
    setView('NOW_PLAYING');
  }
}

function handlePlayPause() {
  if (state.powerState !== 'ON') {
    engine.click('press');
    return;
  }
  engine.click('a', 'toggle');
  const station = getCurrentStation();
  const seed = getActiveSeed(station);
  engine.togglePlay(station, seed);
  updateTransportUI();
}

function handleReroll() {
  if (state.powerState !== 'ON') {
    engine.click('roll');
    return;
  }
  engine.click('roll', 'roll');
  rerollCurrentSeed();
}

// =========================================================================
// PHYSICAL BUTTON BINDER WITH HOLD-TO-SCROLL ACCELERATION
// =========================================================================
function bindHardwareButton(el, onTrigger, { repeatable = false } = {}) {
  let holdDelayTimer = null;
  let repeatTimer = null;
  let repeatCount = 0;
  let isDown = false;

  const stopHold = () => {
    isDown = false;
    el.classList.remove('is-pressed');
    if (holdDelayTimer) {
      clearTimeout(holdDelayTimer);
      holdDelayTimer = null;
    }
    if (repeatTimer) {
      clearTimeout(repeatTimer);
      repeatTimer = null;
    }
    repeatCount = 0;
  };

  const scheduleNextRepeat = () => {
    if (!isDown) return;
    repeatCount++;
    const nextInterval = repeatCount < 5 ? 125 : repeatCount < 14 ? 65 : 34;
    repeatTimer = setTimeout(() => {
      if (!isDown) return;
      onTrigger();
      scheduleNextRepeat();
    }, nextInterval);
  };

  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (el.setPointerCapture) {
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture edge cases
      }
    }
    stopHold();
    isDown = true;
    el.classList.add('is-pressed');
    if (el !== els.btnPower && state.powerState !== 'OFF') {
      engine.reengageIosAudioIfNeeded();
    }
    onTrigger();

    if (repeatable) {
      holdDelayTimer = setTimeout(() => {
        if (!isDown) return;
        onTrigger();
        scheduleNextRepeat();
      }, 280);
    }
  });

  el.addEventListener('pointerup', stopHold);
  el.addEventListener('pointercancel', stopHold);
  el.addEventListener('lostpointercapture', stopHold);

  el.addEventListener('click', (e) => {
    if (e.detail === 0) {
      el.classList.add('is-pressed');
      if (el !== els.btnPower && state.powerState !== 'OFF') {
        engine.reengageIosAudioIfNeeded();
      }
      onTrigger();
      setTimeout(() => el.classList.remove('is-pressed'), 110);
    }
  });
}

bindHardwareButton(els.btnPower, handlePowerToggle);
// Secondary touchend/click fallback on PWR for older iOS WebKit builds that require touchend for <audio>.play()
els.btnPower.addEventListener(
  'touchend',
  () => {
    if (state.powerState !== 'OFF') {
      engine.reengageIosAudioIfNeeded();
    }
  },
  { passive: true }
);
els.btnPower.addEventListener('click', () => {
  if (state.powerState !== 'OFF') {
    engine.reengageIosAudioIfNeeded();
  }
});

// Freeze GPU/canvas loops & switch Web Audio lookahead to 1.5s when screen locks / hides
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    stopVisualLoop();
    engine.onVisibilityHidden();
  } else {
    startVisualLoop();
    if (state.powerState !== 'OFF') {
      engine.onVisibilityVisible();
      updateMediaSession();
    }
  }
});

bindHardwareButton(els.btnUp, handleUp, { repeatable: true });
bindHardwareButton(els.btnDown, handleDown, { repeatable: true });
bindHardwareButton(els.btnLeft, handleLeft, { repeatable: true });
bindHardwareButton(els.btnRight, handleRight, { repeatable: true });
bindHardwareButton(els.btnA, handleConfirmA);
bindHardwareButton(els.btnB, handleBackB);
bindHardwareButton(els.btnMenu, handleMenuToggle);
bindHardwareButton(els.btnPlay, handlePlayPause);
bindHardwareButton(els.btnReroll, handleReroll);

// Keyboard mirroring (visibly depresses physical buttons on desktop recordings!)
const KEY_MAP = {
  KeyP: { el: els.btnPower, fn: handlePowerToggle },
  ArrowUp: { el: els.btnUp, fn: handleUp },
  KeyW: { el: els.btnUp, fn: handleUp },
  ArrowDown: { el: els.btnDown, fn: handleDown },
  KeyS: { el: els.btnDown, fn: handleDown },
  ArrowLeft: { el: els.btnLeft, fn: handleLeft },
  KeyA: { el: els.btnLeft, fn: handleLeft },
  ArrowRight: { el: els.btnRight, fn: handleRight },
  KeyD: { el: els.btnRight, fn: handleRight },
  Enter: { el: els.btnA, fn: handleConfirmA },
  KeyZ: { el: els.btnA, fn: handleConfirmA },
  Escape: { el: els.btnB, fn: handleBackB },
  Backspace: { el: els.btnB, fn: handleBackB },
  KeyX: { el: els.btnB, fn: handleBackB },
  KeyM: { el: els.btnMenu, fn: handleMenuToggle },
  Space: { el: els.btnPlay, fn: handlePlayPause },
  KeyR: { el: els.btnReroll, fn: handleReroll },
};

// =========================================================================
// LCD-ONLY MENU OVERLAY TAP & SEARCH INPUT BINDINGS
// =========================================================================
function bindAtlasOverlayControls() {
  if (els.atlasSearchInput) {
    els.atlasSearchInput.addEventListener('input', (e) => {
      state.atlasSearch = e.target.value || '';
      state.atlasCursor = 0;
      state.atlasScrollTop = 0;
      state.atlasFocus = 'LIST';
      renderAtlasView();
    });

    els.atlasSearchInput.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        els.atlasSearchInput.blur();
        state.atlasFocus = 'LIST';
        renderAtlasView();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const rows = getAtlasRows();
        if (rows.length > 0) {
          activateAtlasRow(rows[state.atlasCursor] || rows[0]);
        } else {
          engine.click('a', 'confirm');
          resetAtlasFilters();
        }
      } else if (e.key === 'Escape') {
        e.preventDefault();
        if (state.atlasSearch) {
          state.atlasSearch = '';
          els.atlasSearchInput.value = '';
          state.atlasCursor = 0;
          state.atlasScrollTop = 0;
          renderAtlasView();
        } else {
          els.atlasSearchInput.blur();
          handleBackB();
        }
      }
    });
  }

  if (els.atlasSearchClear) {
    els.atlasSearchClear.addEventListener('click', () => {
      engine.click('b', 'back');
      state.atlasSearch = '';
      if (els.atlasSearchInput) {
        els.atlasSearchInput.value = '';
        els.atlasSearchInput.focus();
      }
      state.atlasCursor = 0;
      state.atlasScrollTop = 0;
      renderAtlasView();
    });
  }

  if (els.atlasResetBtn) {
    els.atlasResetBtn.addEventListener('click', () => {
      engine.click('a', 'confirm');
      resetAtlasFilters();
    });
  }

  if (els.atlasModeStrip) {
    els.atlasModeStrip.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-mode-view]');
      if (!btn || state.powerState !== 'ON') return;
      const target = btn.dataset.modeView;
      engine.click('a', 'confirm');
      if (els.atlasSearchInput && document.activeElement === els.atlasSearchInput) {
        els.atlasSearchInput.blur();
      }
      if (target === 'LI_ATLAS') {
        state.atlasFocus = 'LIST';
        renderAtlasView();
      } else {
        setView(target);
      }
    });
  }

  if (els.atlasCatRow) {
    els.atlasCatRow.addEventListener('click', (e) => {
      const pill = e.target.closest('[data-cat-idx]');
      if (!pill || state.powerState !== 'ON') return;
      const idx = Number(pill.dataset.catIdx);
      if (Number.isNaN(idx)) return;
      engine.click('dpad', 'toggle');
      state.atlasCategoryIdx = idx;
      state.atlasCursor = 0;
      state.atlasScrollTop = 0;
      state.atlasFocus = 'LIST';
      renderAtlasView();
    });
  }

  if (els.atlasAreaRow) {
    els.atlasAreaRow.addEventListener('click', (e) => {
      const pill = e.target.closest('[data-area-idx]');
      if (!pill || state.powerState !== 'ON') return;
      const idx = Number(pill.dataset.areaIdx);
      if (Number.isNaN(idx)) return;
      engine.click('dpad', 'toggle');
      state.atlasAreaIdx = idx;
      state.atlasCursor = 0;
      state.atlasScrollTop = 0;
      state.atlasFocus = 'LIST';
      renderAtlasView();
    });
  }

  if (els.atlasPixelList) {
    els.atlasPixelList.addEventListener('click', (e) => {
      const row = e.target.closest('[data-row-idx]');
      if (!row || state.powerState !== 'ON') return;
      const idx = Number(row.dataset.rowIdx);
      const rows = getAtlasRows();
      if (Number.isNaN(idx) || !rows[idx]) return;
      state.atlasCursor = idx;
      activateAtlasRow(rows[idx]);
    });

    els.atlasPixelList.addEventListener(
      'wheel',
      (e) => {
        if (state.view !== 'LI_ATLAS') return;
        const rows = getAtlasRows();
        if (rows.length <= ATLAS_VISIBLE_ROWS) return;
        e.preventDefault();
        const dir = e.deltaY > 0 ? 1 : -1;
        state.atlasFocus = 'LIST';
        state.atlasCursor = Math.max(0, Math.min(rows.length - 1, state.atlasCursor + dir));
        renderAtlasView();
      },
      { passive: false }
    );
  }
}

bindAtlasOverlayControls();

window.addEventListener('keydown', (e) => {
  if (els.atlasSearchInput && document.activeElement === els.atlasSearchInput) {
    return;
  }
  const binding = KEY_MAP[e.code];
  if (!binding) return;
  e.preventDefault();
  binding.el.classList.add('is-pressed');
  binding.fn();
});

window.addEventListener('keyup', (e) => {
  if (els.atlasSearchInput && document.activeElement === els.atlasSearchInput) {
    return;
  }
  const binding = KEY_MAP[e.code];
  if (!binding) return;
  binding.el.classList.remove('is-pressed');
});

// =========================================================================
// 60FPS ANIMATION LOOP (PAUSES COMPLETELY ON document.hidden TO PREVENT iOS SUSPENSION)
// =========================================================================
let visualRafId = null;
let lastFrame = performance.now();

function stopVisualLoop() {
  if (visualRafId !== null) {
    cancelAnimationFrame(visualRafId);
    visualRafId = null;
  }
  if (beatFlashTimer) {
    clearTimeout(beatFlashTimer);
    beatFlashTimer = null;
  }
  finishTypewriterImmediately();
}

function tick(now) {
  if (document.hidden) {
    visualRafId = null;
    return;
  }
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;

  if (state.powerState === 'BOOTING') {
    const elapsedSec = (now - state.bootStartPerf) / 1000;
    bootScreen.renderFrame(elapsedSec);
  } else if (state.powerState === 'ON') {
    spriteRenderer.tick(dt, engine.isPlaying);
    spectrumViz.render(dt, engine.getAnalyser(), engine.isPlaying);
  }

  visualRafId = requestAnimationFrame(tick);
}

function startVisualLoop() {
  if (document.hidden || visualRafId !== null) return;
  lastFrame = performance.now();
  visualRafId = requestAnimationFrame(tick);
}

// =========================================================================
// BOOTSTRAP — ALWAYS LAUNCHES STRICTLY POWERED OFF (powerState = 'OFF')
// =========================================================================
applyCurrentTheme();
els.spriteViewport.classList.toggle('pixel-grid-on', state.pixelGridOn);
registerMediaSessionHandlers();
enterStrictOffState();
startVisualLoop();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}
