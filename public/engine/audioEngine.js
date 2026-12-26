/**
 * LI-16 Full 6-Channel GBA Orchestral Sound Engine (engine/audioEngine.js)
 *
 * Modeled after Pokémon Ruby/Sapphire/Emerald, Golden Sun, and Final Fantasy Tactics Advance.
 * 100% procedural Web Audio API synthesis (zero external audio assets).
 *
 * 6-Channel Architecture:
 *   Ch 1 — Hero Lead          (Brass, Oboe, Pan Flute, Marimba, Steel Drum, Rhodes) -> Melodic Bus + Delay Send
 *   Ch 2 — Counter-Melody     (GBA Bells, Glockenspiel, Tubular Chimes, 25% PSG)    -> Melodic Bus + Delay Send
 *   Ch 3 — Rhythmic Arp       (Harp, Pizzicato, Guitar, Harpsichord)                -> Arp Sub-Bus
 *   Ch 4 — Harmonic Bed       (GBA Strings, Warm Rhodes, Choral Pad)                -> Micro-Ducked Bed Bus (-2.5dB/40ms on Kick/Snare)
 *   Ch 5 — Active Bassline    (Walking, Pizzicato, Funk Octave, Timpani Bass)       -> Melodic Bus (Dry)
 *   Ch 6 — Dynamic Percussion (Phone-Speaker-Tuned Kick/Snare/Hats + Pitched Timpani)-> Hot Dry Drum Bus (+5dB, Zero Delay)
 *
 * Town DNA Integration:
 *   Reads station.era, station.trait, station.foundedYear, and station.signatureSfx
 *   to shape meter (3/4, 6/8, 4/4), scale, voicings, orchestration, and bar-synced landmark SFX.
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

/**
 * Builds a valid 1-second 8kHz 16-bit mono silent PCM WAV data URI synchronously at load time.
 * Used as the universal iOS Safari / standalone PWA fallback to force the AVAudioSession
 * into 'playback' category so Web Audio plays even when the iPhone hardware mute switch is ON.
 */
function buildSilentWavDataUri() {
  const sampleRate = 8000;
  const numSamples = sampleRate; // 1.0 second of exact digital silence
  const dataBytes = numSamples * 2; // 16-bit signed mono PCM (all zeros)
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
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // Byte rate
  view.setUint16(32, 2, true); // Block align
  view.setUint16(34, 16, true); // Bits per sample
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

export class TownDeckEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.isPlaying = false;
    this.currentStation = null;
    this.currentSeed = 1;
    this.currentTrack = null;

    this.foleyEnabled = true;
    this.foleyVolume = 0.55;
    this.foleyHandle = null;

    // iOS Silent-Mode Playback Session Unlock state
    this.silentAudio = null;
    this.iosPlaybackActive = false;
    this.needsIosReengage = false;

    // Session-isolated channel gain buses for instant, click-free, zero-bleed switching
    this.sessionBuses = null;
    this.activeVoices = new Set();
    this.bootVoices = new Set();
    this.schedulerTimer = null;
    this.currentStep = 0;
    this.nextStepTime = 0;

    this.onBeat = null;
    this.onTrackLoaded = null;
  }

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

  /**
   * Forces iOS Safari & standalone PWAs into the 'playback' audio session so Web Audio
   * plays audibly even when the iPhone hardware ringer/mute switch is in Silent Mode.
   * Must be invoked synchronously inside a direct pointerdown / click / touchend handler.
   */
  unlockIosAudioSession() {
    this.iosPlaybackActive = true;
    this.needsIosReengage = false;

    // 1. Modern Safari Web AudioSession API (iOS 17+)
    if (typeof navigator !== 'undefined' && 'audioSession' in navigator && navigator.audioSession) {
      try {
        navigator.audioSession.type = 'playback';
      } catch {
        // Ignore unsupported audioSession assignment
      }
    }

    // 2. Universal iOS Fallback: unmuted looping 1s silent <audio> element at volume 0.01
    const audio = this._ensureSilentAudioElement();
    if (audio) {
      try {
        audio.muted = false;
        audio.volume = 0.01;
        const playPromise = audio.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(() => {
            // Browser policy may block non-gesture synthetic calls; will retry on next gesture
            this.needsIosReengage = true;
          });
        }
      } catch {
        this.needsIosReengage = true;
      }
    }

    // 3. Synchronously initialize and resume Web AudioContext inside the exact same gesture
    this.ensureContext();
  }

  /**
   * Releases the iOS media playback session cleanly on Power-Off so iOS does not
   * leave a ghost media player widget on the Lock Screen or Control Center.
   */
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

  /**
   * Called on document visibilitychange -> hidden so returning from another app
   * cleanly re-engages iOS playback on resume or next hardware button press.
   */
  onVisibilityHidden() {
    if (this.iosPlaybackActive) {
      this.needsIosReengage = true;
    }
  }

  /**
   * Called on document visibilitychange -> visible. Attempts an immediate resume
   * and keeps needsIosReengage armed if iOS kept the AudioContext suspended.
   */
  onVisibilityVisible() {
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

    if (this.silentAudio && this.silentAudio.paused) {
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
  }

  /**
   * Synchronously re-engages iOS playback session & AudioContext on the next
   * hardware button press after backgrounding/returning to the PWA.
   */
  reengageIosAudioIfNeeded() {
    if (!this.iosPlaybackActive) return;
    const ctxSuspended = Boolean(this.ctx && this.ctx.state === 'suspended');
    const silentPaused = Boolean(this.silentAudio && this.silentAudio.paused);
    if (this.needsIosReengage || ctxSuspended || silentPaused) {
      this.unlockIosAudioSession();
    }
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
      this.master = createGbaMasterChain(this.ctx, 108, true);
      this._applyFoleyGain(true);
    }
    if (this.ctx.state === 'suspended') {
      const res = this.ctx.resume();
      if (res && typeof res.catch === 'function') res.catch(() => {});
    }
    return this.ctx;
  }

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
    if (!this.master) {
      this.master = createGbaMasterChain(ctx, 108, true);
      this._applyFoleyGain(true);
    }
    const now = ctx.currentTime;
    this.master.masterGain.gain.cancelScheduledValues(now);
    this.master.masterGain.gain.setValueAtTime(0.90, now);
    this.master.updateDelayTempo(108);
    // Feed both dry melodic bus and stereo ping-pong delay for crystalline GBA boot sparkle
    scheduleGbaBootChime(ctx, this.master.musicInput, now + delayOffsetSec, this.bootVoices);
    scheduleGbaBootChime(ctx, this.master.delaySendInput, now + delayOffsetSec, this.bootVoices);
  }

  /**
   * Full hardware power-down: immediately fades out & disposes all music oscillators,
   * foley noise/LFOs, boot voices, delay buffers, and pauses the silent iOS unlock
   * <audio> element so iOS releases the Lock Screen media playback session cleanly.
   */
  powerOff() {
    this.isPlaying = false;
    this.releaseIosAudioSession();
    this._disposeSession();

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
      meterLabel: track.meterLabel,
      totalBars: track.totalBars,
      dna: track.dna,
    };
  }

  /**
   * Cleanly disposes of all 6 session sub-buses, active oscillators/LFOs, timers, and foley
   * with an 18ms anti-click exponential ramp so rapid station switches never pop or leak CPU.
   */
  _disposeSession() {
    if (this.schedulerTimer) {
      clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }

    if (this.foleyHandle) {
      this.foleyHandle.stop();
      this.foleyHandle = null;
    }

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
    drums.connect(this.master.drumBus); // 100% Dry & Centered Hot Drum Bus!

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
    if (!this.master) {
      this.master = createGbaMasterChain(this.ctx, this.currentTrack.bpm, true);
      this._applyFoleyGain(true);
    }
    this._disposeSession();

    this.master.updateDelayTempo(this.currentTrack.bpm);
    this.sessionBuses = this._createSessionBuses();

    this.isPlaying = true;
    this.currentStep = 0;
    // Start immediately on Beat 1 (+25ms precision lookahead cushion)
    this.nextStepTime = this.ctx.currentTime + 0.025;

    this._syncFoleySession();

    this._scheduleLookahead();
    this.schedulerTimer = setInterval(() => this._scheduleLookahead(), 25);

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

    const lookaheadSec = 0.115;
    const stepDur = 60 / this.currentTrack.bpm / 4; // 16th-note resolution

    while (this.nextStepTime < this.ctx.currentTime + lookaheadSec) {
      const stepIdx = this.currentStep;
      const isOffSixteenth = stepIdx % 2 === 1;
      const swingShift = isOffSixteenth ? stepDur * this.currentTrack.swing * 0.65 : 0;
      const playTime = this.nextStepTime + swingShift;

      this._triggerStep(stepIdx, playTime, stepDur);

      this.nextStepTime += stepDur;
      this.currentStep = (this.currentStep + 1) % this.currentTrack.totalSteps;
    }
  }

  _triggerStep(stepIdx, time, stepDur) {
    const track = this.currentTrack;
    const ev = track.steps[stepIdx];
    const buses = this.sessionBuses;
    const tracker = this.activeVoices;
    const inst = track.instruments;

    // Channel 4: Harmonic Bed (Strings / Rhodes / Choral) -> Micro-Ducked Chord Bed Bus
    if (ev.chords.length) {
      for (const c of ev.chords) {
        triggerChord(this.ctx, buses.chordBed, inst.chords, c.notes, time, c.durSteps * stepDur, c.vel, tracker);
      }
    }

    // Channel 5: Active Melodic / Walking / Funk Bass -> Dry Melodic Bus (Zero Delay)
    if (ev.bass.length) {
      for (const b of ev.bass) {
        playBass(this.ctx, buses.melodic, inst.bass, b.midi, time, b.durSteps * stepDur, b.vel, tracker);
      }
    }

    // Channel 3: Rhythmic Arpeggiator -> Arp Sub-Bus (with subtle harp/harpsichord sheen)
    if (ev.arp.length) {
      for (const a of ev.arp) {
        triggerArp(this.ctx, buses.arp, buses.delaySend, inst.arp, a.midi, time, a.durSteps * stepDur, a.vel, tracker);
      }
    }

    // Channel 1: Hero Lead -> Melodic Bus + Golden Sun Stereo Ping-Pong Delay Send
    if (ev.lead.length) {
      for (const l of ev.lead) {
        const voice = l.voiceOverride === 'bridge' && inst.bridgeLead ? inst.bridgeLead : inst.lead;
        triggerLead(this.ctx, buses.melodic, buses.delaySend, voice, l.midi, time, l.durSteps * stepDur, l.vel, tracker);
      }
    }

    // Channel 2: Call-and-Response Counter-Melody (Bells / Chimes / PSG / Flute) -> Melodic + Delay Send
    if (ev.counter && ev.counter.length) {
      for (const ct of ev.counter) {
        triggerCounter(this.ctx, buses.melodic, buses.delaySend, inst.counter, ct.midi, time, ct.durSteps * stepDur, ct.vel, tracker);
      }
    }

    // Channel 6: High-Impact Dry Drum Bus (+5dB hotter, zero delay) + 40ms Micro-Ducking on Ch 4!
    if (ev.drums.length) {
      let shouldDuck = false;
      for (const d of ev.drums) {
        playDrum(this.ctx, buses.drums, d.piece, time, d.vel, tracker, {
          midi: d.midi,
          isFill: Boolean(d.isFill),
        });
        if (d.piece === 'kick' || d.piece === 'snare' || d.piece === 'marchSnare' || (d.piece === 'timpani' && d.vel >= 0.72)) {
          shouldDuck = true;
        }
      }
      if (shouldDuck && this.master) {
        this.master.duckChordBed(time, 0.748); // Transparent 40ms -2.5 dB dip on Harmonic Bed
      }
    }

    // Town DNA Signature Landmark Foley SFX (fires once every 8–12 bars on Foley bus when enabled)
    if (ev.sfx && this.foleyEnabled && this.master) {
      triggerSignatureSfx(this.ctx, this.master.foleyInput, ev.sfx, time, tracker);
    }

    // Beat LED & 32-Bar Section Readout Callback
    const spb = track.stepsPerBar || 16;
    const beatStride = spb === 12 ? 4 : 4; // Quarter-note pulse in 3/4 & 4/4
    if (stepIdx % beatStride === 0 && typeof this.onBeat === 'function') {
      const delayMs = Math.max(0, (time - this.ctx.currentTime) * 1000);
      const barZeroIdx = Math.floor(stepIdx / spb);
      const beatInBar = Math.floor((stepIdx % spb) / beatStride);
      const bar = barZeroIdx + 1;
      const section = barZeroIdx < 8 ? 'A' : barZeroIdx < 16 ? "A'" : barZeroIdx < 24 ? 'B' : 'CLX';
      setTimeout(() => {
        if (this.isPlaying && this.onBeat) {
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
