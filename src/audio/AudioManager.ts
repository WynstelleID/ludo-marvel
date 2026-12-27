import type { FactionId } from '../config/factions';
import { ProceduralMusic } from './music';
import {
  playCapture,
  playDefeat,
  playDiceReveal,
  playDiceRoll,
  playExtraTurn,
  playFinish,
  playInvalid,
  playNoMoves,
  playSkillReady,
  playSkillSound,
  playTokenMove,
  playUiClick,
  playVictory,
} from './sfx';

interface AudioSettings {
  musicVolume: number;
  sfxVolume: number;
  musicMuted: boolean;
  sfxMuted: boolean;
}

const DEFAULT_SETTINGS: AudioSettings = {
  musicVolume: 0.35,
  sfxVolume: 0.7,
  musicMuted: false,
  sfxMuted: false,
};

class AudioManager {
  private ctx: AudioContext | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private music: ProceduralMusic | null = null;
  private settings: AudioSettings = { ...DEFAULT_SETTINGS };
  private visibilityHidden = false;
  private unlocking: Promise<void> | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (this.ctx) return this.ctx;
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctor) return null;
    const ctx = new Ctor();
    const musicGain = ctx.createGain();
    const sfxGain = ctx.createGain();
    musicGain.connect(ctx.destination);
    sfxGain.connect(ctx.destination);
    this.ctx = ctx;
    this.musicGain = musicGain;
    this.sfxGain = sfxGain;
    this.music = new ProceduralMusic(ctx, musicGain);
    this.applyGains();
    return ctx;
  }

  private applyGains(): void {
    if (!this.ctx || !this.musicGain || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const musicTarget = this.settings.musicMuted ? 0 : this.settings.musicVolume;
    const sfxTarget = this.settings.sfxMuted ? 0 : this.settings.sfxVolume;
    this.musicGain.gain.setTargetAtTime(musicTarget, now, 0.04);
    this.sfxGain.gain.setTargetAtTime(sfxTarget, now, 0.02);
    this.syncMusicLoop();
  }

  private syncMusicLoop(): void {
    if (!this.ctx || !this.music) return;
    const shouldPlay =
      this.ctx.state === 'running' &&
      !this.visibilityHidden &&
      !this.settings.musicMuted &&
      this.settings.musicVolume > 0.001;
    if (shouldPlay) this.music.start();
    else this.music.stop();
  }

  async unlock(): Promise<void> {
    if (this.unlocking) return this.unlocking;
    this.unlocking = (async () => {
      const ctx = this.ensureContext();
      if (!ctx) return;
      try {
        if (ctx.state !== 'running') await ctx.resume();
      } catch {
        // Autoplay policy blocked before a real gesture; next gesture retries.
      }
      this.applyGains();
    })();
    try {
      await this.unlocking;
    } finally {
      this.unlocking = null;
    }
  }

  syncSettings(settings: AudioSettings): void {
    this.settings = { ...settings };
    this.applyGains();
  }

  async suspend(): Promise<void> {
    this.visibilityHidden = true;
    this.music?.stop();
    if (this.ctx && this.ctx.state === 'running') {
      try {
        await this.ctx.suspend();
      } catch {
        // Ignore suspension races during tab switches.
      }
    }
  }

  async resume(): Promise<void> {
    this.visibilityHidden = false;
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume();
      } catch {
        // Resume requires an active gesture in some browsers; next interaction retries.
      }
    }
    this.applyGains();
  }

  private running(): AudioContext | null {
    if (!this.ctx || !this.sfxGain) return null;
    if (this.ctx.state !== 'running') return null;
    return this.ctx;
  }

  playDice(durationMs: number): void {
    const ctx = this.running();
    if (ctx && this.sfxGain) playDiceRoll(ctx, this.sfxGain, durationMs);
  }

  playDiceReveal(factionId: FactionId): void {
    const ctx = this.running();
    if (ctx && this.sfxGain) playDiceReveal(ctx, this.sfxGain, factionId);
  }

  playMove(steps: number, exitsBase: boolean): void {
    const ctx = this.running();
    if (ctx && this.sfxGain) playTokenMove(ctx, this.sfxGain, steps, exitsBase);
  }

  playCapture(factionId: FactionId): void {
    const ctx = this.running();
    if (ctx && this.sfxGain) playCapture(ctx, this.sfxGain, factionId);
  }

  playFinish(factionId: FactionId): void {
    const ctx = this.running();
    if (ctx && this.sfxGain) playFinish(ctx, this.sfxGain, factionId);
  }

  playSkill(factionId: FactionId): void {
    const ctx = this.running();
    if (ctx && this.sfxGain) playSkillSound(ctx, this.sfxGain, factionId);
  }

  playUltimate(factionId: FactionId): void {
    const ctx = this.running();
    if (!ctx || !this.sfxGain) return;
    playSkillSound(ctx, this.sfxGain, factionId);
    playExtraTurn(ctx, this.sfxGain);
  }

  playGaugeGain(factionId: FactionId): void {
    const ctx = this.running();
    if (ctx && this.sfxGain) playSkillReady(ctx, this.sfxGain, factionId);
  }

  playGaugeSpend(factionId: FactionId): void {
    const ctx = this.running();
    if (ctx && this.sfxGain) playNoMoves(ctx, this.sfxGain);
    void factionId;
  }

  playSkillReady(factionId: FactionId): void {
    const ctx = this.running();
    if (ctx && this.sfxGain) playSkillReady(ctx, this.sfxGain, factionId);
  }

  playVictory(factionId: FactionId): void {
    const ctx = this.running();
    if (!ctx || !this.sfxGain) return;
    playVictory(ctx, this.sfxGain, factionId);
    window.setTimeout(() => {
      const lateCtx = this.running();
      if (lateCtx && this.sfxGain) playDefeat(lateCtx, this.sfxGain);
    }, 1750);
  }

  playExtraTurn(): void {
    const ctx = this.running();
    if (ctx && this.sfxGain) playExtraTurn(ctx, this.sfxGain);
  }

  playNoMoves(): void {
    const ctx = this.running();
    if (ctx && this.sfxGain) playNoMoves(ctx, this.sfxGain);
  }

  playInvalid(): void {
    const ctx = this.running();
    if (ctx && this.sfxGain) playInvalid(ctx, this.sfxGain);
  }

  playClick(): void {
    const ctx = this.running();
    if (ctx && this.sfxGain) playUiClick(ctx, this.sfxGain);
  }
}

export const audioManager = new AudioManager();
export type { AudioSettings };
