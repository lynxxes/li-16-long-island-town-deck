/**
 * LI-16: Long Island Town Deck — Main Application Controller
 * Phase 1 + Phase 2 Complete Long Island Atlas
 */

import { BIOMES, CATEGORIES, STATIONS, STATION_BY_ID } from './data/atlas.js';
import { CHASSIS_THEMES, SCREEN_PALETTES } from './data/themes.js';
import { TownDeckEngine } from './audio/engine.js';
import { formatSeedCode } from './audio/prng.js';
import { export30sWav } from './audio/wav-export.js';
import { LandmarkSpriteRenderer } from './engine/spriteRenderer.js';
import { SpectrumVisualizer } from './visuals/visualizer.js';

// =========================================================================
// STORAGE KEYS
// =========================================================================
const LS_CHASSIS = 'li16_chassis_theme';
const LS_SCREEN = 'li16_screen_palette';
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
  // House for Town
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
  // Wave for Beach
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
  // Barn / Leaf for Farm
  farm: `<svg viewBox="0 0 9 9" shape-rendering="crispEdges" aria-hidden="true">
    <rect x="3" y="1" width="3" height="1" fill="currentColor"/>
    <rect x="2" y="2" width="5" height="1" fill="currentColor"/>
    <rect x="1" y="3" width="7" height="2" fill="currentColor"/>
    <rect x="1" y="5" width="7" height="4" fill="currentColor"/>
    <rect x="3" y="5" width="3" height="4" fill="var(--scr-bg)"/>
    <rect x="4" y="6" width="1" height="2" fill="var(--scr-accent)"/>
    <rect x="4" y="2" width="1" height="1" fill="var(--scr-accent)"/>
  </svg>`,
  // Castle / Star for Landmark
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
};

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
// APPLICATION STATE
// =========================================================================
const state = {
  stationIndex: 0,
  sessionSeeds: new Map(), // stationId -> active integer seed
  lockedSeeds: readJson(LS_LOCKED_SEEDS, {}),
  visitedIds: new Set(readJson(LS_VISITED, [])),
  chassisId: localStorage.getItem(LS_CHASSIS) || CHASSIS_THEMES[0].id,
  screenId: localStorage.getItem(LS_SCREEN) || SCREEN_PALETTES[0].id,
  foleyEnabled: localStorage.getItem(LS_FOLEY_ON) !== 'false',
  foleyVolume: Number(localStorage.getItem(LS_FOLEY_VOL) || 55) / 100,
  pixelGridOn: localStorage.getItem(LS_PIXEL_GRID) !== 'false',
  recView: false,
  isExporting: false,

  // Atlas Drawer Filters
  atlasSearch: '',
  atlasCategory: 'all',
  atlasCounty: 'ALL',
  workshopTab: 'chassis',
};

// Restore last station if stored
const savedLastId = localStorage.getItem(LS_LAST_STATION);
if (savedLastId && STATION_BY_ID.has(savedLastId)) {
  state.stationIndex = STATION_BY_ID.get(savedLastId).index;
}

// =========================================================================
// DOM REFERENCES
// =========================================================================
const els = {
  shell: document.getElementById('handheld-shell'),
  ledPower: document.getElementById('led-power'),
  ledBeat: document.getElementById('led-beat'),
  btnRecView: document.getElementById('btn-rec-view'),
  bezelReadout: document.getElementById('bezel-section-readout'),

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

  rpgDialogue: document.getElementById('rpg-dialogue'),
  rpgTownName: document.getElementById('rpg-town-name'),
  rpgIndexTag: document.getElementById('rpg-index-tag'),
  rpgFlavor: document.getElementById('rpg-flavor'),
  rpgCursor: document.getElementById('rpg-cursor'),

  btnPrev: document.getElementById('btn-prev'),
  btnPlay: document.getElementById('btn-play'),
  playIcon: document.getElementById('play-icon'),
  playLabel: document.getElementById('play-label'),
  btnNext: document.getElementById('btn-next'),

  btnFoleyToggle: document.getElementById('btn-foley-toggle'),
  foleyBiomeLabel: document.getElementById('foley-biome-label'),
  foleySlider: document.getElementById('foley-slider'),
  foleyVolPct: document.getElementById('foley-vol-pct'),

  btnReroll: document.getElementById('btn-reroll'),
  btnLockSeed: document.getElementById('btn-lock-seed'),
  lockSeedLabel: document.getElementById('lock-seed-label'),

  utilityRow: document.getElementById('utility-row'),
  btnOpenAtlas: document.getElementById('btn-open-atlas'),
  btnOpenWorkshop: document.getElementById('btn-open-workshop'),
  btnExportWav: document.getElementById('btn-export-wav'),
  exportWavLabel: document.getElementById('export-wav-label'),

  atlasBackdrop: document.getElementById('atlas-backdrop'),
  atlasDrawer: document.getElementById('atlas-drawer'),
  atlasCountLabel: document.getElementById('atlas-count-label'),
  btnRandomUnexplored: document.getElementById('btn-random-unexplored'),
  btnCloseAtlas: document.getElementById('btn-close-atlas'),
  atlasSearch: document.getElementById('atlas-search'),
  btnClearSearch: document.getElementById('btn-clear-search'),
  atlasCategoryPills: document.getElementById('atlas-category-pills'),
  atlasCountyToggle: document.getElementById('atlas-county-toggle'),
  atlasMatchStat: document.getElementById('atlas-match-stat'),
  atlasList: document.getElementById('atlas-list'),

  workshopBackdrop: document.getElementById('workshop-backdrop'),
  workshopDrawer: document.getElementById('workshop-drawer'),
  btnCloseWorkshop: document.getElementById('btn-close-workshop'),
  tabChassis: document.getElementById('tab-chassis'),
  tabScreen: document.getElementById('tab-screen'),
  workshopGrid: document.getElementById('workshop-grid'),

  toast: document.getElementById('deck-toast'),
};

// =========================================================================
// ENGINE & VISUALIZERS
// =========================================================================
const engine = new TownDeckEngine();
engine.setFoleyEnabled(state.foleyEnabled);
engine.setFoleyVolume(state.foleyVolume);

const spriteRenderer = new LandmarkSpriteRenderer(els.spriteCanvas);
const spectrumViz = new SpectrumVisualizer(els.vizCanvas);

let beatFlashTimer = null;
engine.onBeat = ({ beat, bar, section }) => {
  els.ledBeat.classList.add('lit');
  els.ledBeat.classList.toggle('beat-one', beat === 0);
  if (beatFlashTimer) clearTimeout(beatFlashTimer);
  beatFlashTimer = setTimeout(() => {
    els.ledBeat.classList.remove('lit', 'beat-one');
  }, 115);

  els.bezelReadout.textContent = `SEC ${section} • BAR ${String(bar).padStart(2, '0')}/16`;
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
  }
}

// =========================================================================
// TOAST FEEDBACK
// =========================================================================
let toastTimer = null;
function showToast(msg) {
  els.toast.textContent = msg;
  els.toast.hidden = false;
  els.toast.classList.add('show');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.toast.classList.remove('show');
    setTimeout(() => {
      if (!els.toast.classList.contains('show')) {
        els.toast.hidden = true;
      }
    }, 220);
  }, 2000);
}

// =========================================================================
// STATION & SEED LOGIC
// =========================================================================
function getCurrentStation() {
  return STATIONS[state.stationIndex];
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

function updateLockButtonUI(station, seed) {
  const isLocked = state.lockedSeeds[station.id] === seed;
  els.btnLockSeed.setAttribute('aria-pressed', String(isLocked));
  els.btnLockSeed.classList.toggle('is-locked', isLocked);
  els.lockSeedLabel.textContent = isLocked ? '★ LOCKED' : '☆ LOCK SEED';
  els.statusSeed.textContent = `${formatSeedCode(seed)}${isLocked ? '★' : ''}`;
}

function updateTransportUI() {
  const playing = engine.isPlaying;
  els.btnPlay.classList.toggle('is-playing', playing);
  els.playIcon.textContent = playing ? '❚❚' : '▶';
  els.playLabel.textContent = playing ? 'PAUSE' : 'PLAY';
  els.ledPower.classList.toggle('active', playing);
  if (!playing) {
    els.bezelReadout.textContent = 'READY • 16 BARS';
    els.ledBeat.classList.remove('lit', 'beat-one');
  }
}

function selectStation(index, autoPlayIfPlaying = true, forcePlay = false) {
  const total = STATIONS.length;
  state.stationIndex = ((index % total) + total) % total;
  const station = getCurrentStation();
  const biome = BIOMES[station.biome] || BIOMES.south_shore_bay;
  const seed = getActiveSeed(station);

  markVisited(station.id);
  try {
    localStorage.setItem(LS_LAST_STATION, station.id);
  } catch {
    // Ignore
  }

  // Update LCD Status Bar
  els.catIcon.innerHTML = CATEGORY_ICONS[station.category] || CATEGORY_ICONS.town;
  els.catIcon.setAttribute('title', station.category.toUpperCase());
  els.statusCounty.textContent = station.countyUpper;
  els.statusBiome.textContent = biome.shortName;
  els.statusTownship.textContent = `${station.township} • ${station.category.toUpperCase()}`;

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

  // Update 1-Bit Landmark Sprite Viewport & Foley Label
  spriteRenderer.setStation(station, activeBpm);
  els.foleyBiomeLabel.textContent = biome.foleyLabel;

  // Update RPG Dialogue Box
  els.rpgTownName.textContent = station.name;
  els.rpgIndexTag.textContent = `${String(state.stationIndex + 1).padStart(3, '0')}/${STATIONS.length}`;
  startTypewriter(station.description);

  // Update Seed Lock UI
  updateLockButtonUI(station, seed);

  updateTransportUI();
}

// =========================================================================
// THEME APPLICATION (12 CHASSIS + 12 SCREEN PALETTES)
// =========================================================================
function applyChassisTheme(id) {
  const theme = CHASSIS_THEMES.find((t) => t.id === id) || CHASSIS_THEMES[0];
  state.chassisId = theme.id;
  localStorage.setItem(LS_CHASSIS, theme.id);

  const root = document.documentElement;
  for (const [k, v] of Object.entries(theme.vars)) {
    root.style.setProperty(k, v);
  }
  els.shell.classList.toggle('is-atomic', theme.vars['--translucency'] === '1');
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute('content', theme.vars['--chassis-bg']);
}

function applyScreenPalette(id) {
  const pal = SCREEN_PALETTES.find((p) => p.id === id) || SCREEN_PALETTES[0];
  state.screenId = pal.id;
  localStorage.setItem(LS_SCREEN, pal.id);

  const root = document.documentElement;
  for (const [k, v] of Object.entries(pal.vars)) {
    root.style.setProperty(k, v);
  }
  spriteRenderer.syncPaletteFromCss();
  spectrumViz.setPalette(pal.canvas);
}

// =========================================================================
// LI ATLAS DRAWER (INSTANT <10MS SEARCH & FILTER ACROSS ALL 298+ STATIONS)
// =========================================================================
function renderCategoryPills() {
  const frag = document.createDocumentFragment();
  for (const cat of CATEGORIES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `cat-pill${state.atlasCategory === cat.id ? ' active' : ''}`;
    btn.dataset.category = cat.id;
    btn.textContent = cat.label;
    frag.appendChild(btn);
  }
  els.atlasCategoryPills.innerHTML = '';
  els.atlasCategoryPills.appendChild(frag);
}

function getFilteredStations() {
  const q = state.atlasSearch.trim().toLowerCase();
  const cat = state.atlasCategory;
  const county = state.atlasCounty;

  const out = [];
  for (let i = 0; i < STATIONS.length; i++) {
    const s = STATIONS[i];
    if (cat !== 'all' && s.category !== cat) continue;
    if (county !== 'ALL' && s.countyUpper !== county) continue;
    if (q && !s.searchText.includes(q)) continue;
    out.push(s);
  }
  return out;
}

function renderAtlasList() {
  const filtered = getFilteredStations();
  const activeId = getCurrentStation().id;

  els.atlasCountLabel.textContent = `${STATIONS.length} LOCATIONS INDEXED`;
  els.atlasMatchStat.textContent = `${filtered.length} shown • ${state.visitedIds.size}/${STATIONS.length} explored`;

  const frag = document.createDocumentFragment();

  if (filtered.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'atlas-empty';
    empty.textContent = 'No Long Island locations match your filter.';
    frag.appendChild(empty);
  } else {
    for (let i = 0; i < filtered.length; i++) {
      const s = filtered[i];
      const biome = BIOMES[s.biome] || BIOMES.south_shore_bay;
      const isCurrent = s.id === activeId;
      const isLocked = typeof state.lockedSeeds[s.id] === 'number';
      const isVisited = state.visitedIds.has(s.id);

      const row = document.createElement('button');
      row.type = 'button';
      row.className = `atlas-row${isCurrent ? ' is-active' : ''}${isVisited ? ' is-visited' : ''}`;
      row.dataset.index = String(s.index);
      row.setAttribute('role', 'option');
      row.setAttribute('aria-selected', String(isCurrent));

      row.innerHTML = `
        <span class="atlas-row-icon">${CATEGORY_ICONS[s.category] || CATEGORY_ICONS.town}</span>
        <span class="atlas-row-main">
          <span class="atlas-row-name">${s.name}</span>
          <span class="atlas-row-meta">${s.township} • ${s.countyUpper} • ${biome.shortName}</span>
        </span>
        <span class="atlas-row-badges">
          ${isLocked ? '<span class="row-star" title="Seed Locked">★</span>' : ''}
          ${isVisited ? '<span class="row-dot visited" title="Explored"></span>' : '<span class="row-dot" title="Unexplored"></span>'}
        </span>
      `;
      frag.appendChild(row);
    }
  }

  els.atlasList.innerHTML = '';
  els.atlasList.appendChild(frag);
}

function openAtlasDrawer() {
  closeWorkshopDrawer();
  renderCategoryPills();
  renderAtlasList();
  els.atlasBackdrop.hidden = false;
  els.atlasDrawer.hidden = false;
  requestAnimationFrame(() => {
    els.atlasBackdrop.classList.add('open');
    els.atlasDrawer.classList.add('open');
  });
}

function closeAtlasDrawer() {
  els.atlasBackdrop.classList.remove('open');
  els.atlasDrawer.classList.remove('open');
  setTimeout(() => {
    els.atlasBackdrop.hidden = true;
    els.atlasDrawer.hidden = true;
  }, 210);
}

// =========================================================================
// WORKSHOP DRAWER (12 CHASSIS + 12 SCREEN PALETTES)
// =========================================================================
function renderWorkshopGrid() {
  const isChassis = state.workshopTab === 'chassis';
  const items = isChassis ? CHASSIS_THEMES : SCREEN_PALETTES;
  const activeId = isChassis ? state.chassisId : state.screenId;

  els.tabChassis.classList.toggle('active', isChassis);
  els.tabScreen.classList.toggle('active', !isChassis);

  const frag = document.createDocumentFragment();
  for (const item of items) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `theme-card${item.id === activeId ? ' is-selected' : ''}`;
    btn.dataset.themeId = item.id;
    btn.innerHTML = `
      <span class="theme-swatches">
        <i style="background:${item.swatch[0]}"></i>
        <i style="background:${item.swatch[1]}"></i>
        <i style="background:${item.swatch[2]}"></i>
      </span>
      <span class="theme-name">${item.name}</span>
    `;
    frag.appendChild(btn);
  }
  els.workshopGrid.innerHTML = '';
  els.workshopGrid.appendChild(frag);
}

function openWorkshopDrawer() {
  closeAtlasDrawer();
  renderWorkshopGrid();
  els.workshopBackdrop.hidden = false;
  els.workshopDrawer.hidden = false;
  requestAnimationFrame(() => {
    els.workshopBackdrop.classList.add('open');
    els.workshopDrawer.classList.add('open');
  });
}

function closeWorkshopDrawer() {
  els.workshopBackdrop.classList.remove('open');
  els.workshopDrawer.classList.remove('open');
  setTimeout(() => {
    els.workshopBackdrop.hidden = true;
    els.workshopDrawer.hidden = true;
  }, 210);
}

// =========================================================================
// EVENT HANDLERS
// =========================================================================
els.btnPlay.addEventListener('click', () => {
  engine.click('press');
  const station = getCurrentStation();
  const seed = getActiveSeed(station);
  engine.togglePlay(station, seed);
  updateTransportUI();
});

els.btnPrev.addEventListener('click', () => {
  engine.click('press');
  selectStation(state.stationIndex - 1, true, false);
});

els.btnNext.addEventListener('click', () => {
  engine.click('press');
  selectStation(state.stationIndex + 1, true, false);
});

els.btnReroll.addEventListener('click', () => {
  engine.click('roll');
  const station = getCurrentStation();
  const current = getActiveSeed(station);
  const nextSeed = current + 1;
  state.sessionSeeds.set(station.id, nextSeed);
  updateLockButtonUI(station, nextSeed);

  if (engine.isPlaying) {
    engine.loadAndPlay(station, nextSeed, true);
  } else {
    const meta = engine.previewMetadata(station, nextSeed);
    els.statusBpm.textContent = `${meta.bpm} BPM`;
    els.statusKey.textContent = meta.keyName;
  }
  showToast(`Seed rolled → ${formatSeedCode(nextSeed)}`);
});

els.btnLockSeed.addEventListener('click', () => {
  engine.click('toggle');
  const station = getCurrentStation();
  const seed = getActiveSeed(station);
  if (state.lockedSeeds[station.id] === seed) {
    delete state.lockedSeeds[station.id];
    showToast(`Seed unlocked for ${station.name}`);
  } else {
    state.lockedSeeds[station.id] = seed;
    showToast(`Locked ${formatSeedCode(seed)} for ${station.name}`);
  }
  writeJson(LS_LOCKED_SEEDS, state.lockedSeeds);
  updateLockButtonUI(station, seed);
});

// Foley physical toggle switch & volume slider
function syncFoleyUI() {
  els.btnFoleyToggle.setAttribute('aria-checked', String(state.foleyEnabled));
  els.btnFoleyToggle.classList.toggle('is-on', state.foleyEnabled);
  const pct = Math.round(state.foleyVolume * 100);
  els.foleySlider.value = String(pct);
  els.foleyVolPct.textContent = `${pct}%`;
  els.foleySlider.disabled = !state.foleyEnabled;
}

els.btnFoleyToggle.addEventListener('click', () => {
  engine.click('toggle');
  state.foleyEnabled = !state.foleyEnabled;
  localStorage.setItem(LS_FOLEY_ON, String(state.foleyEnabled));
  engine.setFoleyEnabled(state.foleyEnabled);
  syncFoleyUI();
});

els.foleySlider.addEventListener('input', (e) => {
  const pct = Number(e.target.value);
  state.foleyVolume = pct / 100;
  els.foleyVolPct.textContent = `${pct}%`;
  localStorage.setItem(LS_FOLEY_VOL, String(pct));
  engine.setFoleyVolume(state.foleyVolume);
});

// REC VIEW clean recording toggle
els.btnRecView.addEventListener('click', () => {
  engine.click('soft');
  state.recView = !state.recView;
  els.shell.classList.toggle('rec-view', state.recView);
  els.btnRecView.setAttribute('aria-pressed', String(state.recView));
  if (state.recView) {
    closeAtlasDrawer();
    closeWorkshopDrawer();
  }
});

// Tap RPG dialogue box to finish typewriter immediately
els.rpgDialogue.addEventListener('click', finishTypewriterImmediately);

// Export 30s Broadcast WAV
els.btnExportWav.addEventListener('click', async () => {
  if (state.isExporting) return;
  engine.click('press');
  state.isExporting = true;
  els.btnExportWav.disabled = true;
  els.exportWavLabel.textContent = 'RENDERING...';

  try {
    const station = getCurrentStation();
    const seed = getActiveSeed(station);
    const { filename } = await export30sWav(station, seed, state.foleyEnabled, state.foleyVolume);
    showToast(`Saved ${filename}`);
  } catch (err) {
    console.error('WAV export failed:', err);
    showToast('WAV export error — try again');
  } finally {
    state.isExporting = false;
    els.btnExportWav.disabled = false;
    els.exportWavLabel.textContent = '⬇ 30s WAV';
  }
});

// Atlas Drawer events
els.btnOpenAtlas.addEventListener('click', () => {
  engine.click('press');
  openAtlasDrawer();
});
els.btnCloseAtlas.addEventListener('click', () => {
  engine.click('soft');
  closeAtlasDrawer();
});
els.atlasBackdrop.addEventListener('click', closeAtlasDrawer);

els.atlasSearch.addEventListener('input', (e) => {
  state.atlasSearch = e.target.value;
  els.btnClearSearch.hidden = state.atlasSearch.length === 0;
  renderAtlasList();
});

els.btnClearSearch.addEventListener('click', () => {
  engine.click('soft');
  state.atlasSearch = '';
  els.atlasSearch.value = '';
  els.btnClearSearch.hidden = true;
  renderAtlasList();
  els.atlasSearch.focus();
});

els.atlasCategoryPills.addEventListener('click', (e) => {
  const btn = e.target.closest('.cat-pill');
  if (!btn) return;
  engine.click('soft');
  state.atlasCategory = btn.dataset.category;
  renderCategoryPills();
  renderAtlasList();
});

els.atlasCountyToggle.addEventListener('click', (e) => {
  const btn = e.target.closest('.county-btn');
  if (!btn) return;
  engine.click('soft');
  state.atlasCounty = btn.dataset.county;
  els.atlasCountyToggle.querySelectorAll('.county-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.county === state.atlasCounty);
  });
  renderAtlasList();
});

els.atlasList.addEventListener('click', (e) => {
  const row = e.target.closest('.atlas-row');
  if (!row) return;
  engine.click('press');
  const idx = Number(row.dataset.index);
  selectStation(idx, true, true);
  closeAtlasDrawer();
});

els.btnRandomUnexplored.addEventListener('click', () => {
  engine.click('roll');
  // Prefer unexplored stations matching current filters; fallback to all unexplored; fallback to any
  let pool = getFilteredStations().filter((s) => !state.visitedIds.has(s.id));
  if (pool.length === 0) {
    pool = STATIONS.filter((s) => !state.visitedIds.has(s.id));
  }
  if (pool.length === 0) {
    // All 298 explored! Reset exploration log and pick a fresh station
    state.visitedIds.clear();
    writeJson(LS_VISITED, []);
    pool = STATIONS;
    showToast('All 298 explored! Atlas reset.');
  }
  const pick = pool[Math.floor(Math.random() * pool.length)];
  selectStation(pick.index, true, true);
  closeAtlasDrawer();
  showToast(`Discovered: ${pick.name}`);
});

// Workshop Drawer events
els.btnOpenWorkshop.addEventListener('click', () => {
  engine.click('press');
  openWorkshopDrawer();
});
els.btnCloseWorkshop.addEventListener('click', () => {
  engine.click('soft');
  closeWorkshopDrawer();
});
els.workshopBackdrop.addEventListener('click', closeWorkshopDrawer);

els.tabChassis.addEventListener('click', () => {
  engine.click('soft');
  state.workshopTab = 'chassis';
  renderWorkshopGrid();
});
els.tabScreen.addEventListener('click', () => {
  engine.click('soft');
  state.workshopTab = 'screen';
  renderWorkshopGrid();
});

els.workshopGrid.addEventListener('click', (e) => {
  const card = e.target.closest('.theme-card');
  if (!card) return;
  engine.click('toggle');
  const id = card.dataset.themeId;
  if (state.workshopTab === 'chassis') {
    applyChassisTheme(id);
  } else {
    applyScreenPalette(id);
  }
  renderWorkshopGrid();
});

// Tap 1-Bit Sprite Viewport to toggle Pixel Grid / LCD Scanline overlay
function syncPixelGridUI() {
  els.spriteViewport.classList.toggle('pixel-grid-on', state.pixelGridOn);
  els.spriteViewport.setAttribute('aria-pressed', String(state.pixelGridOn));
}

function togglePixelGrid() {
  engine.click('soft');
  state.pixelGridOn = !state.pixelGridOn;
  localStorage.setItem(LS_PIXEL_GRID, String(state.pixelGridOn));
  syncPixelGridUI();
  showToast(`LCD Pixel Grid: ${state.pixelGridOn ? 'ON' : 'OFF'}`);
}

els.spriteViewport.addEventListener('click', togglePixelGrid);
els.spriteViewport.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    togglePixelGrid();
  }
});

// Keyboard shortcuts for desktop creator auditioning
window.addEventListener('keydown', (e) => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
  if (e.code === 'Space') {
    e.preventDefault();
    els.btnPlay.click();
  } else if (e.code === 'ArrowRight') {
    els.btnNext.click();
  } else if (e.code === 'ArrowLeft') {
    els.btnPrev.click();
  } else if (e.key.toLowerCase() === 'r') {
    els.btnReroll.click();
  }
});

// =========================================================================
// 60FPS ANIMATION LOOP (1-BIT SPRITE VIEWPORT + LIVE 16-BIT SPECTRUM)
// =========================================================================
let lastFrame = performance.now();
function tick(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;

  spriteRenderer.tick(dt, engine.isPlaying);
  spectrumViz.render(dt, engine.getAnalyser(), engine.isPlaying);

  requestAnimationFrame(tick);
}

// =========================================================================
// BOOTSTRAP & PWA SERVICE WORKER REGISTRATION
// =========================================================================
applyChassisTheme(state.chassisId);
applyScreenPalette(state.screenId);
syncFoleyUI();
syncPixelGridUI();
selectStation(state.stationIndex, false, false);
requestAnimationFrame(tick);

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}
