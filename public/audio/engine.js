/**
 * LI-16 Real-Time Web Audio Playback Engine
 *
 * Features:
 *   - High-precision lookahead scheduler (Beat-1 instant start)
 *   - Session-isolated voice tracking & 18ms de-click fade on rapid station switches
 *   - Zero audio bleed, zero lingering oscillators/LFOs, zero memory leaks
 */

import { composeTrack } from './composer.js';
import {
  createGbaMasterChain,
  playBass,
  playDrum,
  triggerArp,
  triggerChord,
  triggerLead,
} from './instruments.js';
import { startBiomeFoley } from './foley.js';
import { playMechanicalClick, playUiBlip, scheduleGbaBootChime } from './clicks.js';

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

    // Session isolation for instant, bleed-free switching
    this.sessionGain = null;
    this.activeVoices = new Set();
    this.bootVoices = new Set();
    this.schedulerTimer = null;
    this.currentStep = 0;
    this.nextStepTime = 0;

    this.onBeat = null;
    this.onTrackLoaded = null;
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
      this.master = createGbaMasterChain(this.ctx, 108, true);
      this._applyFoleyGain(true);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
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
    this.master.masterGain.gain.setValueAtTime(0.88, now);
    this.master.updateDelayTempo(108);
    scheduleGbaBootChime(ctx, this.master.musicInput, now + delayOffsetSec, this.bootVoices);
  }

  /**
   * Full hardware power-down: fades out and disposes of all oscillators, foley nodes,
   * boot chime voices, and resets the master delay chain so zero echo/bleed remains.
   */
  powerOff() {
    this.isPlaying = false;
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
      // Rebuild a clean master bus with empty delay buffers on next power-on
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
    };
  }

  /**
   * Cleanly disposes of the active playback session's GainNode, oscillators,
   * LFOs, scheduled timers, and foley sources with an 18ms anti-click ramp.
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

    const oldGain = this.sessionGain;
    const oldVoices = this.activeVoices;
    this.sessionGain = null;
    this.activeVoices = new Set();

    if (this.ctx && oldGain) {
      const now = this.ctx.currentTime;
      try {
        oldGain.gain.cancelScheduledValues(now);
        oldGain.gain.setValueAtTime(Math.max(0.0001, oldGain.gain.value), now);
        oldGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.018);
      } catch {
        // Ignore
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
            // Ignore
          }
        }
        oldVoices.clear();
        try {
          oldGain.disconnect();
        } catch {
          // Ignore
        }
      }, 24);
    } else {
      oldVoices.clear();
    }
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

    // Create fresh isolated session gain node
    this.sessionGain = this.ctx.createGain();
    this.sessionGain.gain.setValueAtTime(1.0, this.ctx.currentTime);
    this.sessionGain.connect(this.master.musicInput);

    this.isPlaying = true;
    this.currentStep = 0;
    // Start immediately on Beat 1 (+25ms safety scheduling cushion)
    this.nextStepTime = this.ctx.currentTime + 0.025;

    // Start biome foley if enabled
    this._syncFoleySession();

    // Launch high-precision lookahead scheduler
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
    if (!this.isPlaying || !this.currentTrack || !this.ctx || !this.sessionGain) return;

    const lookaheadSec = 0.115;
    const stepDur = 60 / this.currentTrack.bpm / 4; // 16th note duration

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
    const dest = this.sessionGain;
    const tracker = this.activeVoices;
    const inst = track.instruments;

    if (ev.chords.length) {
      for (const c of ev.chords) {
        triggerChord(this.ctx, dest, inst.chords, c.notes, time, c.durSteps * stepDur, c.vel, tracker);
      }
    }

    if (ev.bass.length) {
      for (const b of ev.bass) {
        playBass(this.ctx, dest, inst.bass, b.midi, time, b.durSteps * stepDur, b.vel, tracker);
      }
    }

    if (ev.arp.length) {
      for (const a of ev.arp) {
        triggerArp(this.ctx, dest, inst.arp, a.midi, time, a.durSteps * stepDur, a.vel, tracker);
      }
    }

    if (ev.lead.length) {
      for (const l of ev.lead) {
        triggerLead(this.ctx, dest, inst.lead, l.midi, time, l.durSteps * stepDur, l.vel, tracker);
      }
    }

    if (ev.drums.length) {
      for (const d of ev.drums) {
        playDrum(this.ctx, dest, d.piece, time, d.vel, tracker);
      }
    }

    // Trigger Beat LED callback on every quarter note (steps 0, 4, 8, 12)
    if (stepIdx % 4 === 0 && typeof this.onBeat === 'function') {
      const delayMs = Math.max(0, (time - this.ctx.currentTime) * 1000);
      const beatInBar = Math.floor((stepIdx % 16) / 4);
      const section = stepIdx < 128 ? 'A' : 'B';
      const bar = Math.floor(stepIdx / 16) + 1;
      setTimeout(() => {
        if (this.isPlaying && this.onBeat) {
          this.onBeat({ beat: beatInBar, bar, section });
        }
      }, delayMs);
    }
  }
}
