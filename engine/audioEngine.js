/**
 * LI-16 GBA Rompler & 6-Channel Sampled Orchestral Sound Engine (engine/audioEngine.js)
 *
 * Uses real General MIDI sampled orchestral instruments via `smplr` (https://esm.sh/smplr)
 * routed through the LI-16 GBA 16-Bit Warmth Master Bus (45Hz HPF, 6.8kHz GBA DAC LPF,
 * 1.2s procedural ConvolverNode stereo hall reverb @ 22% wet, +4dB dry hot drumBus,
 * 40ms harmonic-bed micro-ducking, and -10dB 4:1 master compressor).
 *
 * Includes:
 *   - Progressive Soundfont bank loading with live progress callbacks for the LCD boot bar
 *   - Browser CacheStorage caching for instant repeat boots
 *   - Seamless zero-gap procedural GBA synth fallback when offline or while lazy instruments load
 *   - iOS Safari & standalone PWA Silent-Mode playback unlock (navigator.audioSession + silent WAV loop)
 *   - Town DNA Signature Landmark SFX & continuous biome environmental foley
 */

import { composeTrack } from '../audio/composer.js';
import {
  createGbaMasterChain,
  playBass,
  playDrum,
  triggerArp,
  triggerChord,
  triggerCounter,
  triggerLead,
} from '../audio/instruments.js';
import { startBiomeFoley, triggerSignatureSfx } from '../audio/foley.js';
import { playMechanicalClick, playUiBlip, scheduleGbaBootChime } from '../audio/clicks.js';

const SMPLR_CDN_URL = 'https://esm.sh/smplr';

// Authentic GBA-Era Sampled GM Orchestral Instrument Bank
const GM_BANK_SPEC = {
  french_horn:           { bus: 'melodic',  pan: -0.12, volume: 112 },
  trumpet:               { bus: 'melodic',  pan: 0.10,  volume: 106 },
  oboe:                  { bus: 'melodic',  pan: -0.08, volume: 110 },
  pan_flute:             { bus: 'melodic',  pan: 0.08,  volume: 114 },
  glockenspiel:          { bus: 'melodic',  pan: 0.28,  volume: 94  },
  tubular_bells:         { bus: 'melodic',  pan: -0.24, volume: 96  },
  orchestral_harp:       { bus: 'arp',      pan: -0.22, volume: 94  },
  acoustic_guitar_nylon: { bus: 'arp',      pan: 0.22,  volume: 96  },
  electric_piano_1:      { bus: 'chordBed', pan: -0.08, volume: 94  },
  string_ensemble_1:     { bus: 'chordBed', pan: 0.0,   volume: 88  },
  harpsichord:           { bus: 'arp',      pan: 0.20,  volume: 90  },
  electric_bass_finger:  { bus: 'melodic',  pan: 0.0,   volume: 112 },
  acoustic_bass:         { bus: 'melodic',  pan: 0.0,   volume: 114 },
  timpani:               { bus: 'drums',    pan: 0.0,   volume: 118 },
};

const ALL_GM_NAMES = Object.keys(GM_BANK_SPEC);

/**
 * Supports both factory-style (`Soundfont(ctx, opts)`) and class-style (`new Soundfont(ctx, opts)`)
 * exports across smplr versions.
 */
function instantiateSmplr(Factory, ctx, opts) {
  try {
    return Factory(ctx, opts);
  } catch (err) {
    if (err instanceof TypeError) {
      return new Factory(ctx, opts);
    }
    throw err;
  }
}

async function awaitInstrumentReady(inst) {
  if (!inst) return;
  if (inst.ready && typeof inst.ready.then === 'function') {
    await inst.ready;
    return;
  }
  if (inst.load && typeof inst.load.then === 'function') {
    await inst.load;
    return;
  }
  if (typeof inst.loaded === 'function') {
    await inst.loaded();
  }
}

/**
 * Builds a valid 1-second 8kHz 16-bit mono silent PCM WAV data URI synchronously at load time.
 * Forces iOS Safari / standalone PWAs into 'playback' audio session even in Silent Mode.
 */
function buildSilentWavDataUri() {
  const sampleRate = 8000;
  const numSamples = sampleRate;
  const dataBytes = numSamples * 2;
  const buf = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buf);

  const writeAscii = (offset, str) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeAscii(36, 'data');
  view.setUint32(40, dataBytes, true);

  if (typeof btoa === 'function') {
    const bytes = new Uint8Array(buf);
    let binary = '';
    const chunkSize = 0x2000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }
    return `data:audio/wav;base64,${btoa(binary)}`;
  }
  return '';
}

const SILENT_WAV_DATA_URI = typeof window !== 'undefined' ? buildSilentWavDataUri() : '';

// Inline Web Worker clock (50ms tick) — resists iOS Safari background timer throttling
const SCHEDULER_WORKER_SOURCE = `
let timerId = null;
self.onmessage = function (e) {
  const msg = e.data || {};
  if (msg.cmd === 'start') {
    const intervalMs = typeof msg.intervalMs === 'number' ? msg.intervalMs : 50;
    if (timerId !== null) clearInterval(timerId);
    timerId = setInterval(function () {
      self.postMessage('tick');
    }, intervalMs);
  } else if (msg.cmd === 'stop') {
    if (timerId !== null) {
      clearInterval(timerId);
      timerId = null;
    }
  }
};
`;

export class TownDeckEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.busAnchors = null; // Persistent GainNodes that smplr instruments connect to once!
    this.isPlaying = false;
    this.currentStation = null;
    this.currentSeed = 1;
    this.currentTrack = null;

    this.foleyEnabled = true;
    this.foleyVolume = 0.55;
    this.foleyHandle = null;

    // smplr GM Soundfont & DrumMachine Bank state
    this.smplrMod = null;
    this.smplrStorage = null;
    this.gmBank = new Map(); // name -> { inst, ready, loadingPromise }
    this.drumMachine = null;
    this.drumMachineReady = false;
    this.drumPadMap = null;
    this.soundfontStatus = 'idle'; // 'idle' | 'loading' | 'ready' | 'fallback'
    this.soundfontProgress = 0; // 0..1
    this.onSoundfontProgress = null;

    // iOS Silent-Mode Playback Session Unlock state
    this.silentAudio = null;
    this.iosPlaybackActive = false;
    this.needsIosReengage = false;
    this.isPageHidden = typeof document !== 'undefined' ? Boolean(document.hidden) : false;

    // Inline Web Worker sequencer clock (with graceful fallback timer)
    this.schedulerWorker = null;
    this.schedulerWorkerUrl = null;
    this.schedulerFallbackTimer = null;

    // Session-isolated fallback voice tracking
    this.sessionBuses = null;
    this.activeVoices = new Set();
    this.bootVoices = new Set();
    this.currentStep = 0;
    this.nextStepTime = 0;

    this.onBeat = null;
    this.onTrackLoaded = null;
  }

  // =========================================================================
  // iOS SAFARI / STANDALONE PWA SILENT-MODE PLAYBACK UNLOCK
  // =========================================================================

  _ensureSilentAudioElement() {
    if (this.silentAudio || typeof document === 'undefined' || !SILENT_WAV_DATA_URI) {
      return this.silentAudio;
    }
    const audio = document.createElement('audio');
    audio.id = 'li16-ios-playback-unlock';
    audio.src = SILENT_WAV_DATA_URI;
    audio.loop = true;
    audio.preload = 'auto';
    audio.muted = false; // Critical: muted elements do NOT switch iOS AVAudioSession to 'playback'
    audio.volume = 0.01;
    audio.playsInline = true;
    audio.setAttribute('playsinline', '');
    audio.setAttribute('webkit-playsinline', '');
    audio.setAttribute('aria-hidden', 'true');
    audio.style.display = 'none';
    if (document.body) {
      document.body.appendChild(audio);
    }
    this.silentAudio = audio;
    return audio;
  }

  unlockIosAudioSession() {
    this.iosPlaybackActive = true;
    this.needsIosReengage = false;

    if (typeof navigator !== 'undefined' && 'audioSession' in navigator && navigator.audioSession) {
      try {
        navigator.audioSession.type = 'playback';
      } catch {
        // Ignore unsupported audioSession assignment
      }
    }

    const audio = this._ensureSilentAudioElement();
    if (audio) {
      try {
        audio.muted = false;
        audio.volume = 0.01;
        const playPromise = audio.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(() => {
            this.needsIosReengage = true;
          });
        }
      } catch {
        this.needsIosReengage = true;
      }
    }

    this.ensureContext();
  }

  releaseIosAudioSession() {
    this.iosPlaybackActive = false;
    this.needsIosReengage = false;

    if (this.silentAudio) {
      try {
        this.silentAudio.pause();
        this.silentAudio.currentTime = 0;
      } catch {
        // Ignore
      }
    }

    if (typeof navigator !== 'undefined' && 'audioSession' in navigator && navigator.audioSession) {
      try {
        navigator.audioSession.type = 'auto';
      } catch {
        // Ignore
      }
    }
  }

  onVisibilityHidden() {
    this.isPageHidden = true;
    if (this.iosPlaybackActive) {
      this.needsIosReengage = true;
    }
    // Immediately pre-fill the 1.5s Web Audio hardware lookahead buffer BEFORE iOS throttles background timers
    if (this.isPlaying) {
      this._scheduleLookahead();
    }
  }

  onVisibilityVisible() {
    this.isPageHidden = false;
    if (!this.iosPlaybackActive) return;

    if (typeof navigator !== 'undefined' && 'audioSession' in navigator && navigator.audioSession) {
      try {
        navigator.audioSession.type = 'playback';
      } catch {
        // Ignore
      }
    }

    if (this.ctx && this.ctx.state === 'suspended') {
      try {
        const res = this.ctx.resume();
        if (res && typeof res.catch === 'function') res.catch(() => {});
      } catch {
        // Ignore
      }
    }

    if (this.isPlaying && this.silentAudio && this.silentAudio.paused) {
      try {
        const p = this.silentAudio.play();
        if (p && typeof p.catch === 'function') {
          p.catch(() => {
            this.needsIosReengage = true;
          });
        }
      } catch {
        this.needsIosReengage = true;
      }
    }

    if (this.isPlaying) {
      this._scheduleLookahead();
    }
  }

  reengageIosAudioIfNeeded() {
    if (!this.iosPlaybackActive) return;
    const ctxSuspended = Boolean(this.ctx && this.ctx.state === 'suspended');
    const silentPaused = Boolean(this.silentAudio && this.silentAudio.paused);
    if (this.needsIosReengage || ctxSuspended || silentPaused) {
      this.unlockIosAudioSession();
    }
  }

  // =========================================================================
  // AUDIO CONTEXT & PERSISTENT BUS ANCHORS (FOR SMPLR ROUTING)
  // =========================================================================

  _ensureBusAnchors() {
    if (!this.ctx) return null;
    if (!this.busAnchors) {
      this.busAnchors = {
        melodic: this.ctx.createGain(),
        arp: this.ctx.createGain(),
        chordBed: this.ctx.createGain(),
        drums: this.ctx.createGain(),
      };
    }
    return this.busAnchors;
  }

  _connectAnchorsToMaster() {
    if (!this.master || !this.busAnchors) return;
    const now = this.ctx.currentTime;
    for (const anchor of Object.values(this.busAnchors)) {
      try {
        anchor.disconnect();
      } catch {
        // Ignore
      }
      anchor.gain.cancelScheduledValues(now);
      anchor.gain.setValueAtTime(1.0, now);
    }
    this.busAnchors.melodic.connect(this.master.musicInput);
    this.busAnchors.melodic.connect(this.master.reverbSendInput);
    this.busAnchors.arp.connect(this.master.arpInput);
    this.busAnchors.chordBed.connect(this.master.chordBedInput);
    this.busAnchors.drums.connect(this.master.drumBus); // Dry +4dB drum bus!
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
      this._ensureBusAnchors();
      this.master = createGbaMasterChain(this.ctx, 108, true);
      this._connectAnchorsToMaster();
      this._applyFoleyGain(true);
    } else if (!this.master) {
      this._ensureBusAnchors();
      this.master = createGbaMasterChain(this.ctx, 108, true);
      this._connectAnchorsToMaster();
      this._applyFoleyGain(true);
    }
    if (this.ctx.state === 'suspended') {
      const res = this.ctx.resume();
      if (res && typeof res.catch === 'function') res.catch(() => {});
    }
    return this.ctx;
  }

  // =========================================================================
  // SMPLR GENERAL MIDI SOUNDFONT BANK LOADER (WITH LIVE PROGRESS & FALLBACK)
  // =========================================================================

  _emitProgress(ratio, label) {
    this.soundfontProgress = Math.max(0, Math.min(1, ratio));
    if (typeof this.onSoundfontProgress === 'function') {
      this.onSoundfontProgress({
        progress: this.soundfontProgress,
        status: this.soundfontStatus,
        label,
      });
    }
  }

  async _ensureSmplrModule() {
    if (this.smplrMod) return this.smplrMod;
    try {
      const mod = await import(SMPLR_CDN_URL);
      this.smplrMod = mod;
      if (typeof mod.CacheStorage === 'function') {
        try {
          this.smplrStorage = instantiateSmplr(mod.CacheStorage, undefined, undefined);
        } catch {
          try {
            this.smplrStorage = mod.CacheStorage();
          } catch {
            this.smplrStorage = null;
          }
        }
      }
      return mod;
    } catch {
      this.soundfontStatus = 'fallback';
      return null;
    }
  }

  _loadSingleGmInstrument(name) {
    const existing = this.gmBank.get(name);
    if (existing) return existing.loadingPromise;

    const spec = GM_BANK_SPEC[name];
    if (!spec || !this.smplrMod || !this.smplrMod.Soundfont || !this.ctx) {
      return Promise.resolve(false);
    }

    const anchors = this._ensureBusAnchors();
    const destination = anchors[spec.bus] || anchors.melodic;

    const entry = { inst: null, ready: false, loadingPromise: null };
    const opts = {
      instrument: name,
      kit: 'FluidR3_GM',
      destination,
      volume: spec.volume,
      pan: spec.pan,
    };
    if (this.smplrStorage) opts.storage = this.smplrStorage;

    entry.loadingPromise = (async () => {
      try {
        const inst = instantiateSmplr(this.smplrMod.Soundfont, this.ctx, opts);
        entry.inst = inst;
        await awaitInstrumentReady(inst);
        entry.ready = true;
        return true;
      } catch {
        entry.ready = false;
        return false;
      }
    })();

    this.gmBank.set(name, entry);
    return entry.loadingPromise;
  }

  _loadDrumMachine() {
    if (this.drumMachineReady) return Promise.resolve(true);
    if (!this.smplrMod || !this.smplrMod.DrumMachine || !this.ctx) return Promise.resolve(false);
    const anchors = this._ensureBusAnchors();

    return (async () => {
      for (const kitName of ['LM-2', 'TR-808']) {
        try {
          const opts = {
            instrument: kitName,
            destination: anchors.drums,
            volume: 112,
          };
          if (this.smplrStorage) opts.storage = this.smplrStorage;
          const dm = instantiateSmplr(this.smplrMod.DrumMachine, this.ctx, opts);
          await awaitInstrumentReady(dm);
          const groupNames = typeof dm.getGroupNames === 'function' ? dm.getGroupNames() : [];
          const pickPad = (candidates) => {
            if (!groupNames.length) return candidates[0];
            for (const c of candidates) {
              if (groupNames.includes(c)) return c;
            }
            return null;
          };
          this.drumMachine = dm;
          this.drumPadMap = {
            kick: pickPad(['kick', 'bd', 'bassdrum']),
            snare: pickPad(['snare', 'sd']),
            marchSnare: pickPad(['snare', 'sd']),
            rim: pickPad(['rim', 'rimshot', 'clap', 'cp']),
            hat: pickPad(['hihat-close', 'ch', 'hihat', 'hh']),
            openHat: pickPad(['hihat-open', 'oh', 'hihat']),
            shaker: pickPad(['shaker', 'cabasa', 'maracas', 'tambourine']),
          };
          this.drumMachineReady = true;
          return true;
        } catch {
          // Try next kit
        }
      }
      return false;
    })();
  }

  /**
   * Loads priority GM Soundfont instruments for the active station during the boot sequence
   * (updating the 1-bit LCD `LOADING SOUNDFONT...` progress bar), then quietly caches
   * the rest of the 14-instrument orchestral bank in the background!
   */
  async preloadSoundfontsForStation(station, seedNumber, maxWaitMs = 2600) {
    this.ensureContext();
    if (this.soundfontStatus === 'ready') {
      this._emitProgress(1, 'SOUNDFONT READY');
      return true;
    }

    this.soundfontStatus = 'loading';
    this._emitProgress(0.08, 'LOADING SOUNDFONT...');

    const track = composeTrack(station, seedNumber);
    const prioritySet = new Set([
      track.gmInstruments.lead,
      track.gmInstruments.bridgeLead,
      track.gmInstruments.counter,
      track.gmInstruments.leitmotif,
      track.gmInstruments.arp,
      track.gmInstruments.chords,
      track.gmInstruments.bass,
      'timpani',
    ]);
    const priorityList = Array.from(prioritySet).filter((n) => Boolean(GM_BANK_SPEC[n]));

    const mod = await Promise.race([
      this._ensureSmplrModule(),
      new Promise((resolve) => setTimeout(() => resolve(null), Math.min(1800, maxWaitMs))),
    ]);

    if (!mod) {
      this.soundfontStatus = 'fallback';
      this._emitProgress(1, 'GBA SYNTH ENGINE');
      return false;
    }

    this._emitProgress(0.22, 'LOADING SOUNDFONT...');

    let completed = 0;
    const totalPriority = priorityList.length + 1; // +1 for DrumMachine

    const markDone = () => {
      completed++;
      const pct = 0.22 + (completed / totalPriority) * 0.78;
      this._emitProgress(pct, completed >= totalPriority ? 'SOUNDFONT READY' : 'LOADING SOUNDFONT...');
    };

    const priorityPromises = [
      ...priorityList.map((name) => this._loadSingleGmInstrument(name).finally(markDone)),
      this._loadDrumMachine().finally(markDone),
    ];

    // Wait up to maxWaitMs so boot stays snappy even on slow cellular connections
    await Promise.race([
      Promise.allSettled(priorityPromises),
      new Promise((resolve) => setTimeout(resolve, maxWaitMs)),
    ]);

    const loadedCount = Array.from(this.gmBank.values()).filter((e) => e.ready).length;
    this.soundfontStatus = loadedCount > 0 ? 'ready' : 'fallback';
    this._emitProgress(1, loadedCount > 0 ? 'SOUNDFONT READY' : 'GBA SYNTH READY');

    // Background-preload remaining orchestral instruments (non-blocking)
    const remaining = ALL_GM_NAMES.filter((n) => !prioritySet.has(n));
    for (const name of remaining) {
      this._loadSingleGmInstrument(name);
    }

    return loadedCount > 0;
  }

  _stopAllSmplrVoices() {
    for (const entry of this.gmBank.values()) {
      if (entry.inst && typeof entry.inst.stop === 'function') {
        try {
          entry.inst.stop();
        } catch {
          // Ignore
        }
      }
    }
    if (this.drumMachine && typeof this.drumMachine.stop === 'function') {
      try {
        this.drumMachine.stop();
      } catch {
        // Ignore
      }
    }
  }

  /**
   * Plays a note on a sampled smplr GM instrument if loaded; returns true if handled.
   */
  _playSmplrNote(gmName, midi, time, durationSec, vel01) {
    const entry = this.gmBank.get(gmName);
    if (!entry || !entry.ready || !entry.inst) return false;
    try {
      const midiVel = Math.max(40, Math.min(127, Math.round(vel01 * 127)));
      entry.inst.start({
        note: Math.max(24, Math.min(108, Math.round(midi))),
        time,
        duration: Math.max(0.06, durationSec),
        velocity: midiVel,
      });
      return true;
    } catch {
      return false;
    }
  }

  // =========================================================================
  // HARDWARE CLICKS, BOOT CHIME & POWER-OFF
  // =========================================================================

  click(variant = 'press', blipKind = null) {
    const ctx = this.ensureContext();
    playMechanicalClick(ctx, variant);
    if (blipKind) {
      playUiBlip(ctx, blipKind);
    }
  }

  uiBlip(kind = 'move') {
    const ctx = this.ensureContext();
    playUiBlip(ctx, kind);
  }

  playBootChime(delayOffsetSec = 0) {
    const ctx = this.ensureContext();
    const now = ctx.currentTime;
    this.master.masterGain.gain.cancelScheduledValues(now);
    this.master.masterGain.gain.setValueAtTime(0.90, now);
    this.master.updateDelayTempo(108);
    scheduleGbaBootChime(ctx, this.master.musicInput, now + delayOffsetSec, this.bootVoices);
    scheduleGbaBootChime(ctx, this.master.delaySendInput, now + delayOffsetSec, this.bootVoices);
  }

  powerOff() {
    this.isPlaying = false;
    this.releaseIosAudioSession();
    this._stopAllSmplrVoices();
    this._disposeSession();
    this._terminateSchedulerWorker();

    const oldBoot = this.bootVoices;
    this.bootVoices = new Set();
    for (const node of oldBoot) {
      try {
        if (typeof node.stop === 'function') node.stop();
      } catch {
        // Ignore
      }
      try {
        if (typeof node.disconnect === 'function') node.disconnect();
      } catch {
        // Ignore
      }
    }
    oldBoot.clear();

    if (this.ctx && this.master) {
      const oldMaster = this.master;
      const now = this.ctx.currentTime;
      try {
        oldMaster.masterGain.gain.cancelScheduledValues(now);
        oldMaster.masterGain.gain.setValueAtTime(Math.max(0.0001, oldMaster.masterGain.gain.value), now);
        oldMaster.masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.025);
      } catch {
        // Ignore
      }
      if (this.busAnchors) {
        for (const anchor of Object.values(this.busAnchors)) {
          try {
            anchor.disconnect();
          } catch {
            // Ignore
          }
        }
      }
      this.master = null;
      setTimeout(() => {
        oldMaster.dispose();
      }, 35);
    }
  }

  getAnalyser() {
    return this.master ? this.master.analyser : null;
  }

  previewMetadata(station, seedNumber) {
    const track = composeTrack(station, seedNumber);
    return {
      bpm: track.bpm,
      keyName: track.keyName,
      keyIndex: track.keyIndex,
      meterLabel: track.meterLabel,
      totalBars: track.totalBars,
      progressionId: track.progressionId,
      grooveId: track.grooveId,
      contourId: track.contourId,
      pairingId: track.pairingId,
      regionId: track.regionId,
      feelId: track.feelId,
      dna: track.dna,
    };
  }

  // =========================================================================
  // INLINE BLOB WEB WORKER CLOCK (50ms TICK, iOS BACKGROUND-RESISTANT)
  // =========================================================================

  _ensureSchedulerWorker() {
    if (this.schedulerWorker) return this.schedulerWorker;
    if (typeof Worker === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined') {
      return null;
    }
    try {
      const blob = new Blob([SCHEDULER_WORKER_SOURCE], { type: 'application/javascript' });
      const url = URL.createObjectURL(blob);
      const worker = new Worker(url);
      worker.onmessage = (e) => {
        if (e.data === 'tick') {
          this._scheduleLookahead();
        }
      };
      worker.onerror = () => {
        // If worker ever errors, seamlessly fall back to a 50ms timer so audio never dies
        this._terminateSchedulerWorker();
        if (this.isPlaying && !this.schedulerFallbackTimer) {
          this.schedulerFallbackTimer = setInterval(() => this._scheduleLookahead(), 50);
        }
      };
      this.schedulerWorker = worker;
      this.schedulerWorkerUrl = url;
      return worker;
    } catch {
      return null;
    }
  }

  _startSchedulerClock() {
    this._stopSchedulerClock();
    const worker = this._ensureSchedulerWorker();
    if (worker) {
      worker.postMessage({ cmd: 'start', intervalMs: 50 });
    } else {
      this.schedulerFallbackTimer = setInterval(() => this._scheduleLookahead(), 50);
    }
  }

  _stopSchedulerClock() {
    if (this.schedulerWorker) {
      try {
        this.schedulerWorker.postMessage({ cmd: 'stop' });
      } catch {
        // Ignore
      }
    }
    if (this.schedulerFallbackTimer) {
      clearInterval(this.schedulerFallbackTimer);
      this.schedulerFallbackTimer = null;
    }
  }

  _terminateSchedulerWorker() {
    this._stopSchedulerClock();
    if (this.schedulerWorker) {
      try {
        this.schedulerWorker.terminate();
      } catch {
        // Ignore
      }
      this.schedulerWorker = null;
    }
    if (this.schedulerWorkerUrl) {
      try {
        URL.revokeObjectURL(this.schedulerWorkerUrl);
      } catch {
        // Ignore
      }
      this.schedulerWorkerUrl = null;
    }
  }

  // =========================================================================
  // SESSION ISOLATION & REAL-TIME 6-CHANNEL SCHEDULER
  // =========================================================================

  _disposeSession() {
    this._stopSchedulerClock();

    if (this.foleyHandle) {
      this.foleyHandle.stop();
      this.foleyHandle = null;
    }

    this._stopAllSmplrVoices();

    const oldBuses = this.sessionBuses;
    const oldVoices = this.activeVoices;
    this.sessionBuses = null;
    this.activeVoices = new Set();

    if (this.ctx && oldBuses) {
      const now = this.ctx.currentTime;
      for (const bus of Object.values(oldBuses)) {
        try {
          bus.gain.cancelScheduledValues(now);
          bus.gain.setValueAtTime(Math.max(0.0001, bus.gain.value), now);
          bus.gain.exponentialRampToValueAtTime(0.0001, now + 0.018);
        } catch {
          // Ignore
        }
      }

      setTimeout(() => {
        for (const node of oldVoices) {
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
        oldVoices.clear();
        for (const bus of Object.values(oldBuses)) {
          try {
            bus.disconnect();
          } catch {
            // Ignore
          }
        }
      }, 25);
    } else {
      oldVoices.clear();
    }
  }

  _createSessionBuses() {
    const now = this.ctx.currentTime;
    const melodic = this.ctx.createGain();
    const arp = this.ctx.createGain();
    const chordBed = this.ctx.createGain();
    const delaySend = this.ctx.createGain();
    const drums = this.ctx.createGain();

    melodic.gain.setValueAtTime(1.0, now);
    arp.gain.setValueAtTime(1.0, now);
    chordBed.gain.setValueAtTime(1.0, now);
    delaySend.gain.setValueAtTime(1.0, now);
    drums.gain.setValueAtTime(1.0, now);

    melodic.connect(this.master.musicInput);
    arp.connect(this.master.arpInput);
    chordBed.connect(this.master.chordBedInput);
    delaySend.connect(this.master.delaySendInput);
    drums.connect(this.master.drumBus);

    return { melodic, arp, chordBed, delaySend, drums };
  }

  loadAndPlay(station, seedNumber, autoStart = true) {
    this.currentStation = station;
    this.currentSeed = seedNumber;
    this.currentTrack = composeTrack(station, seedNumber);

    if (typeof this.onTrackLoaded === 'function') {
      this.onTrackLoaded(this.currentTrack);
    }

    if (!autoStart) {
      this.stop();
      return this.currentTrack;
    }

    this.ensureContext();
    this._disposeSession();

    // Keep iOS Lock Screen silent media session active while playing
    if (this.iosPlaybackActive && this.silentAudio && this.silentAudio.paused) {
      try {
        const p = this.silentAudio.play();
        if (p && typeof p.catch === 'function') {
          p.catch(() => {
            this.needsIosReengage = true;
          });
        }
      } catch {
        this.needsIosReengage = true;
      }
    }

    // Ensure any station-needed GM Soundfonts are requested if online
    if (this.smplrMod) {
      const gm = this.currentTrack.gmInstruments;
      for (const name of [gm.lead, gm.bridgeLead, gm.counter, gm.leitmotif, gm.arp, gm.chords, gm.bass, 'timpani']) {
        if (name && GM_BANK_SPEC[name]) this._loadSingleGmInstrument(name);
      }
    }

    this.master.updateDelayTempo(this.currentTrack.bpm);
    this.sessionBuses = this._createSessionBuses();

    this.isPlaying = true;
    this.currentStep = 0;
    this.nextStepTime = this.ctx.currentTime + 0.025;

    this._syncFoleySession();

    this._scheduleLookahead();
    this._startSchedulerClock();

    return this.currentTrack;
  }

  togglePlay(station, seedNumber) {
    if (this.isPlaying) {
      this.stop();
      return false;
    }
    this.loadAndPlay(station, seedNumber, true);
    return true;
  }

  stop() {
    this.isPlaying = false;
    this._disposeSession();
    // Pause silent keepalive audio so iOS Lock Screen reflects paused state cleanly
    if (this.silentAudio && !this.silentAudio.paused) {
      try {
        this.silentAudio.pause();
      } catch {
        // Ignore
      }
    }
  }

  setFoleyEnabled(enabled) {
    this.foleyEnabled = Boolean(enabled);
    this._applyFoleyGain(false);
    if (this.isPlaying) {
      this._syncFoleySession();
    }
  }

  setFoleyVolume(vol) {
    this.foleyVolume = Math.max(0, Math.min(1, Number(vol)));
    this._applyFoleyGain(false);
  }

  _applyFoleyGain(immediate = false) {
    if (!this.ctx || !this.master) return;
    const target = this.foleyEnabled ? this.foleyVolume * 0.72 : 0.0001;
    const now = this.ctx.currentTime;
    try {
      this.master.foleyInput.gain.cancelScheduledValues(now);
      if (immediate) {
        this.master.foleyInput.gain.setValueAtTime(target, now);
      } else {
        this.master.foleyInput.gain.setTargetAtTime(target, now, 0.03);
      }
    } catch {
      // Ignore
    }
  }

  _syncFoleySession() {
    if (this.foleyHandle) {
      this.foleyHandle.stop();
      this.foleyHandle = null;
    }
    if (this.isPlaying && this.foleyEnabled && this.currentStation && this.ctx && this.master) {
      this._applyFoleyGain(true);
      this.foleyHandle = startBiomeFoley(
        this.ctx,
        this.master.foleyInput,
        this.currentStation,
        this.currentSeed,
        null
      );
    }
  }

  _scheduleLookahead() {
    if (!this.isPlaying || !this.currentTrack || !this.ctx || !this.sessionBuses) return;

    if (this.ctx.state === 'suspended') {
      try {
        const res = this.ctx.resume();
        if (res && typeof res.catch === 'function') res.catch(() => {});
      } catch {
        // Ignore
      }
    }

    const isHidden =
      (typeof document !== 'undefined' && Boolean(document.hidden)) || this.isPageHidden;
    // Dynamic Background Lookahead: 0.15s screen-on, 1.5s when iPhone screen is locked/hidden
    const lookaheadSec = isHidden ? 1.5 : 0.15;
    const now = this.ctx.currentTime;

    // Anti-Burst Catch-Up Guard: if we wake up after a gap > 1.5s, reset cleanly
    // instead of dumping piled-up missed notes into a burst!
    if (now - this.nextStepTime > 1.5) {
      this.nextStepTime = now + 0.05;
    }

    const stepDur = 60 / this.currentTrack.bpm / 4;
    let scheduledCount = 0;
    const maxStepsPerTick = 64;

    while (this.nextStepTime < now + lookaheadSec && scheduledCount < maxStepsPerTick) {
      const stepIdx = this.currentStep;
      const isOffSixteenth = stepIdx % 2 === 1;
      const swingShift = isOffSixteenth ? stepDur * this.currentTrack.swing * 0.65 : 0;
      const playTime = Math.max(now + 0.005, this.nextStepTime + swingShift);

      this._triggerStep(stepIdx, playTime, stepDur, isHidden);

      this.nextStepTime += stepDur;
      this.currentStep = (this.currentStep + 1) % this.currentTrack.totalSteps;
      scheduledCount++;
    }
  }

  _triggerStep(stepIdx, time, stepDur, isHidden = false) {
    const track = this.currentTrack;
    const ev = track.steps[stepIdx];
    const buses = this.sessionBuses;
    const tracker = this.activeVoices;
    const gm = track.gmInstruments;
    const fb = track.instruments;

    // Channel 4: Sustained Voice-Led 4-Note Harmonic Bed (String Ensemble / Rhodes -> Micro-Ducked Bus)
    if (ev.chords.length) {
      for (const c of ev.chords) {
        const durSec = c.durSteps * stepDur;
        const entry = this.gmBank.get(gm.chords);
        if (entry && entry.ready && entry.inst) {
          c.notes.forEach((n, idx) => {
            this._playSmplrNote(gm.chords, n, time + idx * 0.008, durSec, c.vel * 0.72);
          });
        } else {
          triggerChord(this.ctx, buses.chordBed, fb.chords, c.notes, time, durSec, c.vel * 0.62, tracker);
        }
      }
    }

    // Channel 5: Active Stepwise Slash-Chord Bass (electric_bass_finger / acoustic_bass)
    if (ev.bass.length) {
      for (const b of ev.bass) {
        const durSec = b.durSteps * stepDur;
        if (!this._playSmplrNote(gm.bass, b.midi, time, durSec, b.vel * 0.90)) {
          playBass(this.ctx, buses.melodic, fb.bass, b.midi, time, durSec, b.vel * 0.78, tracker);
        }
      }
    }

    // Channel 3: Rolling Broken-Chord Arpeggiator (orchestral_harp / acoustic_guitar_nylon / harpsichord)
    if (ev.arp.length) {
      for (const a of ev.arp) {
        const durSec = a.durSteps * stepDur;
        if (!this._playSmplrNote(gm.arp, a.midi, time, durSec, a.vel * 0.72)) {
          triggerArp(this.ctx, buses.arp, buses.delaySend, fb.arp, a.midi, time, durSec, a.vel * 0.45, tracker);
        }
      }
    }

    // Channel 1: Motif-Based Hero Lead (french_horn / trumpet / oboe / pan_flute)
    if (ev.lead.length) {
      for (const l of ev.lead) {
        const durSec = l.durSteps * stepDur;
        const gmLead = l.voiceOverride === 'bridge' && gm.bridgeLead ? gm.bridgeLead : gm.lead;
        if (!this._playSmplrNote(gmLead, l.midi, time, durSec, l.vel)) {
          const fbVoice = l.voiceOverride === 'bridge' && fb.bridgeLead ? fb.bridgeLead : fb.lead;
          triggerLead(this.ctx, buses.melodic, buses.delaySend, fbVoice, l.midi, time, durSec, l.vel * 0.72, tracker);
        }
      }
    }

    // Channel 2: Sparkling Call-and-Response Counter-Melody + Bars 15–16 Regional Leitmotif Echo
    if (ev.counter && ev.counter.length) {
      for (const ct of ev.counter) {
        const durSec = ct.durSteps * stepDur;
        const gmCounter = ct.gmOverride || gm.counter;
        const fbCounter = ct.gmOverride || fb.counter;
        const smplrScale = ct.isRegionalLeitmotif ? 0.78 : 0.85;
        const fbScale = ct.isRegionalLeitmotif ? 0.48 : 0.52;
        if (!this._playSmplrNote(gmCounter, ct.midi, time, durSec, ct.vel * smplrScale)) {
          triggerCounter(this.ctx, buses.melodic, buses.delaySend, fbCounter, ct.midi, time, durSec, ct.vel * fbScale, tracker);
        }
      }
    }

    // Channel 6: Hot Dry Drum Bus (+4dB, Zero Reverb) + Sampled Timpani + 40ms Micro-Ducking on Ch 4!
    if (ev.drums.length) {
      let shouldDuck = false;
      for (const d of ev.drums) {
        const fillMult = d.isFill ? 1.26 : 1.0; // +2 dB transition fill boost
        if (d.piece === 'timpani') {
          const playedSampled = this._playSmplrNote('timpani', d.midi || 45, time, 0.55, Math.min(1.0, d.vel * fillMult));
          if (!playedSampled) {
            playDrum(this.ctx, buses.drums, 'timpani', time, d.vel, tracker, { midi: d.midi, isFill: Boolean(d.isFill) });
          }
        } else {
          let playedSampledDrum = false;
          if (this.drumMachineReady && this.drumMachine && this.drumPadMap) {
            const pad = this.drumPadMap[d.piece];
            if (pad) {
              try {
                const midiVel = Math.max(45, Math.min(127, Math.round(d.vel * fillMult * 120)));
                this.drumMachine.start({ note: pad, time, velocity: midiVel });
                playedSampledDrum = true;
              } catch {
                // Fall back cleanly
              }
            }
          }
          // Layer tight phone-speaker punch on kick/snare (or full procedural kit when offline)
          const synthVel = playedSampledDrum ? (d.piece === 'kick' || d.piece === 'snare' || d.piece === 'marchSnare' ? d.vel * 0.42 : 0) : d.vel;
          if (synthVel > 0) {
            playDrum(this.ctx, buses.drums, d.piece, time, synthVel, tracker, { midi: d.midi, isFill: Boolean(d.isFill) });
          }
        }

        if (d.piece === 'kick' || d.piece === 'snare' || d.piece === 'marchSnare' || (d.piece === 'timpani' && d.vel >= 0.72)) {
          shouldDuck = true;
        }
      }
      if (shouldDuck && this.master) {
        this.master.duckChordBed(time, 0.748);
      }
    }

    // Town DNA Signature Landmark Foley SFX (once every 8–12 bars on Foley bus when enabled)
    if (ev.sfx && this.foleyEnabled && this.master) {
      triggerSignatureSfx(this.ctx, this.master.foleyInput, ev.sfx, time, tracker);
    }

    // Beat LED & 32-Bar Section Readout Callback (skip DOM timers completely while screen is locked/hidden!)
    if (isHidden) return;

    const spb = track.stepsPerBar || 16;
    const beatStride = 4;
    if (stepIdx % beatStride === 0 && typeof this.onBeat === 'function') {
      const delayMs = Math.max(0, (time - this.ctx.currentTime) * 1000);
      const barZeroIdx = Math.floor(stepIdx / spb);
      const beatInBar = Math.floor((stepIdx % spb) / beatStride);
      const bar = barZeroIdx + 1;
      const section = barZeroIdx < 8 ? 'A' : barZeroIdx < 16 ? "A'" : barZeroIdx < 24 ? 'B' : 'CLX';
      setTimeout(() => {
        if (this.isPlaying && this.onBeat && !(typeof document !== 'undefined' && document.hidden)) {
          this.onBeat({
            beat: beatInBar,
            bar,
            totalBars: track.totalBars || 32,
            section,
            meter: track.meterLabel || '4/4',
          });
        }
      }, delayMs);
    }
  }
}

export { TownDeckEngine as AudioEngine };
