import type { DialogTone, SimEvent } from './types';

export interface VolumeSettings {
  master: number; // 0..1
  sfx: number;    // 0..1
  voice: number;  // 0..1
}

export class GameAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private keyCatchAudio: HTMLAudioElement | null = null;
  private muted = false;
  private volumes: VolumeSettings = { master: 0.85, sfx: 0.9, voice: 0.9 };
  private chaseLoopActive = false;
  private defeatLoopActive = false;
  private voiceGain: GainNode | null = null;
  private voiceCommsIn: AudioNode | null = null;
  private voiceBufferCache = new Map<string, AudioBuffer>();
  private voiceFetchCache = new Map<string, Promise<ArrayBuffer | null>>();
  private activeVoiceSource: AudioBufferSourceNode | null = null;
  private activeVoiceHtmlAudio: HTMLAudioElement | null = null;
  private activeVoiceUrl: string | null = null;
  private voiceSeq = 0;
  private lastSpokenText = '';
  private lastSpokenMs = 0;
  private lastVoiceError = '';
  private heartbeatTimer = 0;
  private keyStepTimer = 0;
  public onVoiceError: ((msg: string) => void) | null = null;

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyGainVolumes();
    if (muted) {
      this.stopClips();
      this.stopVoice();
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setVolumes(next: Partial<VolumeSettings>): void {
    if (typeof next.master === 'number') this.volumes.master = Math.max(0, Math.min(1, next.master));
    if (typeof next.sfx === 'number') this.volumes.sfx = Math.max(0, Math.min(1, next.sfx));
    if (typeof next.voice === 'number') this.volumes.voice = Math.max(0, Math.min(1, next.voice));
    this.applyGainVolumes();
  }

  public getVolumes(): VolumeSettings {
    return { ...this.volumes };
  }

  private applyGainVolumes(): void {
    const sfxLevel = this.muted ? 0 : this.volumes.master * this.volumes.sfx;
    const voiceLevel = this.muted ? 0 : this.volumes.master * this.volumes.voice;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(sfxLevel, this.ctx.currentTime, 0.02);
    }
    if (this.voiceGain && this.ctx) {
      this.voiceGain.gain.setTargetAtTime(voiceLevel * 1.15, this.ctx.currentTime, 0.02);
    }
    if (this.keyCatchAudio) {
      this.keyCatchAudio.volume = Math.max(0, Math.min(1, sfxLevel * 0.92));
    }
    if (this.activeVoiceHtmlAudio) {
      this.activeVoiceHtmlAudio.volume = Math.max(0, Math.min(1, voiceLevel));
    }
  }

  private getOutputNode(ctx: AudioContext): AudioNode {
    if (!this.masterGain) {
      this.masterGain = ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volumes.master * this.volumes.sfx;
      this.masterGain.connect(ctx.destination);
    }
    return this.masterGain;
  }

  private getVoiceCommsInput(ctx: AudioContext): AudioNode {
    if (!this.voiceCommsIn || !this.voiceGain) {
      // Studio-grade warm tactical headset voice chain (preserves deep baritone warmth & crisp consonant clarity)
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 75;

      const warmth = ctx.createBiquadFilter();
      warmth.type = 'lowshelf';
      warmth.frequency.value = 190;
      warmth.gain.value = 1.6;

      const presence = ctx.createBiquadFilter();
      presence.type = 'peaking';
      presence.frequency.value = 2600;
      presence.Q.value = 0.8;
      presence.gain.value = 1.8;

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 12000;

      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -18;
      comp.knee.value = 14;
      comp.ratio.value = 2.5;
      comp.attack.value = 0.008;
      comp.release.value = 0.14;

      const vGain = ctx.createGain();
      vGain.gain.value = this.muted ? 0 : this.volumes.master * this.volumes.voice * 1.2;

      hp.connect(warmth);
      warmth.connect(presence);
      presence.connect(lp);
      lp.connect(comp);
      comp.connect(vGain);
      vGain.connect(ctx.destination);

      this.voiceCommsIn = hp;
      this.voiceGain = vGain;
    }
    return this.voiceCommsIn;
  }

  private ensureContext(allowWhenSfxZero = false): AudioContext | null {
    if (this.muted || this.volumes.master <= 0 || (!allowWhenSfxZero && this.volumes.sfx <= 0)) {
      return null;
    }
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtor) {
        this.ctx = new AudioCtor();
      }
    }
    if (this.ctx) {
      this.getOutputNode(this.ctx);
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }
    return this.ctx;
  }

  private ensureKeyCatchAudio(): HTMLAudioElement | null {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
    if (!this.keyCatchAudio) {
      const audio = new Audio('/assets/aistudio/audiomass-output__1__b947eeaa.mp3');
      audio.preload = 'auto';
      audio.volume = this.muted ? 0 : Math.max(0, Math.min(1, this.volumes.master * this.volumes.sfx * 0.92));
      this.keyCatchAudio = audio;
    }
    return this.keyCatchAudio;
  }

  public unlock(): void {
    this.ensureContext(true);
    this.ensureKeyCatchAudio();
  }

  private playRadioMicSquelch(tone: DialogTone): void {
    if (this.muted || this.volumes.master <= 0.05 || this.volumes.voice <= 0.05) return;
    const ctx = this.ensureContext(true);
    if (!ctx) return;
    const out = this.getVoiceCommsInput(ctx);
    const now = ctx.currentTime;

    // Subtle 24ms physical push-to-talk headset static click (no robotic synth tones)
    const len = Math.floor(ctx.sampleRate * 0.028);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      ch[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.009));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = tone === 'urgent' ? 1900 : 1450;
    bp.Q.value = 1.8;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.026);
    noise.connect(bp).connect(g).connect(out);
    noise.start(now);
  }

  private speakWithBrowserVoice(text: string, tone: DialogTone): boolean {
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
      return false;
    }
    try {
      const synth = window.speechSynthesis;
      synth.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      const voices = synth.getVoices?.() ?? [];
      if (voices.length > 0) {
        const preferredNames =
          tone === 'tape'
            ? ['google us english', 'samantha', 'karen', 'daniel', 'natural', 'en-us', 'en_us']
            : ['google uk english male', 'microsoft andrew', 'microsoft guy', 'daniel', 'alex', 'aaron', 'google us english', 'natural', 'en-us', 'en_us'];
        let chosen = voices.find((v) =>
          preferredNames.some((p) => v.name.toLowerCase().includes(p)),
        );
        if (!chosen) {
          chosen = voices.find((v) => v.lang.toLowerCase().startsWith('en'));
        }
        if (chosen) utter.voice = chosen;
      }
      utter.rate = tone === 'urgent' ? 1.04 : tone === 'tape' ? 0.94 : 0.97;
      utter.pitch = tone === 'tape' ? 0.96 : tone === 'urgent' ? 0.9 : 0.88;
      utter.volume = this.muted ? 0 : Math.max(0, Math.min(1, this.volumes.master * this.volumes.voice));
      synth.speak(utter);
      return true;
    } catch {
      return false;
    }
  }

  private fetchHumanVoiceBytes(text: string, tone: DialogTone): Promise<ArrayBuffer | null> {
    if (typeof fetch === 'undefined') return Promise.resolve(null);
    const cacheKey = `${tone}|${text}`;
    const existing = this.voiceFetchCache.get(cacheKey);
    if (existing) return existing;

    const job = (async () => {
      try {
        const res = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text, tone }),
        });
        if (!res.ok) {
          this.voiceFetchCache.delete(cacheKey);
          return null;
        }
        this.lastVoiceError = '';
        return await res.arrayBuffer();
      } catch {
        this.voiceFetchCache.delete(cacheKey);
        return null;
      }
    })();

    if (this.voiceFetchCache.size > 90) {
      const oldest = this.voiceFetchCache.keys().next().value;
      if (oldest) this.voiceFetchCache.delete(oldest);
    }
    this.voiceFetchCache.set(cacheKey, job);
    return job;
  }

  public prefetchGuideLine(text: string, tone: DialogTone = 'commander'): void {
    const clean = text.trim();
    if (!clean) return;
    const cacheKey = `${tone}|${clean}`;
    if (this.voiceBufferCache.has(cacheKey) || this.voiceFetchCache.has(cacheKey)) return;
    void this.fetchHumanVoiceBytes(clean, tone);
  }

  public speakGuideLine(text: string, tone: DialogTone = 'commander'): void {
    const clean = text.trim();
    if (!clean) return;
    if (this.muted || this.volumes.master <= 0.05 || this.volumes.voice <= 0.05) return;
    const nowMs = Date.now();
    if (clean === this.lastSpokenText && nowMs - this.lastSpokenMs < 260) return;
    this.lastSpokenText = clean;
    this.lastSpokenMs = nowMs;

    const reqId = ++this.voiceSeq;
    this.stopCurrentVoiceNodes();
    this.playRadioMicSquelch(tone);

    const cacheKey = `${tone}|${clean}`;
    const cachedBuf = this.voiceBufferCache.get(cacheKey);
    const ctx = this.ensureContext(true);
    if (cachedBuf && ctx) {
      this.playDecodedVoiceBuffer(cachedBuf, ctx);
      return;
    }

    void this.fetchAndPlayHumanVoice(clean, tone, reqId);
  }

  private async fetchAndPlayHumanVoice(
    text: string,
    tone: DialogTone,
    reqId: number,
  ): Promise<void> {
    const bytes = await this.fetchHumanVoiceBytes(text, tone);
    if (reqId !== this.voiceSeq || this.muted) return;
    if (!bytes) {
      const spoke = this.speakWithBrowserVoice(text, tone);
      if (!spoke && 'Voice unavailable' !== this.lastVoiceError) {
        this.lastVoiceError = 'Voice unavailable';
        this.onVoiceError?.('Voice synthesis unavailable in this browser.');
      }
      return;
    }

    const ctx = this.ensureContext(true);
    if (ctx) {
      try {
        const cacheKey = `${tone}|${text}`;
        let audioBuf = this.voiceBufferCache.get(cacheKey);
        if (!audioBuf) {
          audioBuf = await ctx.decodeAudioData(bytes.slice(0));
          if (this.voiceBufferCache.size > 60) {
            const oldest = this.voiceBufferCache.keys().next().value;
            if (oldest) this.voiceBufferCache.delete(oldest);
          }
          this.voiceBufferCache.set(cacheKey, audioBuf);
        }
        if (reqId !== this.voiceSeq || this.muted) return;
        this.playDecodedVoiceBuffer(audioBuf, ctx);
        return;
      } catch {
        // Fall through to HTMLAudio Blob fallback if WebAudio decode rejects
      }
    }

    if (typeof Blob !== 'undefined' && typeof URL !== 'undefined' && typeof Audio !== 'undefined') {
      const blobUrl = URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' }));
      const el = new Audio(blobUrl);
      el.volume = this.muted ? 0 : Math.max(0, Math.min(1, this.volumes.master * this.volumes.voice));
      this.activeVoiceHtmlAudio = el;
      this.activeVoiceUrl = blobUrl;
      el.onended = () => {
        if (this.activeVoiceUrl === blobUrl) {
          URL.revokeObjectURL(blobUrl);
          this.activeVoiceUrl = null;
          this.activeVoiceHtmlAudio = null;
        }
      };
      el.play().catch(() => {});
    }
  }

  private playDecodedVoiceBuffer(audioBuf: AudioBuffer, ctx: AudioContext): void {
    this.stopCurrentVoiceNodes();
    const out = this.getVoiceCommsInput(ctx);
    const src = ctx.createBufferSource();
    src.buffer = audioBuf;
    src.connect(out);
    src.onended = () => {
      if (this.activeVoiceSource === src) {
        this.activeVoiceSource = null;
      }
    };
    this.activeVoiceSource = src;
    src.start();
  }

  private stopCurrentVoiceNodes(): void {
    if (this.activeVoiceSource) {
      try {
        this.activeVoiceSource.stop();
        this.activeVoiceSource.disconnect();
      } catch {
        // Ignore already-stopped nodes
      }
      this.activeVoiceSource = null;
    }
    if (this.activeVoiceHtmlAudio) {
      try {
        this.activeVoiceHtmlAudio.pause();
      } catch {
        // Ignore pause errors
      }
      this.activeVoiceHtmlAudio = null;
    }
    if (this.activeVoiceUrl && typeof URL !== 'undefined') {
      URL.revokeObjectURL(this.activeVoiceUrl);
      this.activeVoiceUrl = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore cancel errors
      }
    }
  }

  public stopVoice(): void {
    this.voiceSeq++;
    this.stopCurrentVoiceNodes();
  }

  public stopClips(): void {
    this.chaseLoopActive = false;
    this.defeatLoopActive = false;
    if (this.keyCatchAudio) {
      this.keyCatchAudio.loop = false;
      this.keyCatchAudio.pause();
      try {
        this.keyCatchAudio.currentTime = 0;
      } catch {
        // Ignore seek errors before metadata loads
      }
    }
  }

  /**
   * Loops the Key-Face chase song continuously whenever super-big Key sentinels are actively chasing.
   */
  public setChaseAudioActive(active: boolean): void {
    if (this.muted) return;
    if (this.defeatLoopActive) return;
    if (active === this.chaseLoopActive) return;
    this.chaseLoopActive = active;

    const audio = this.ensureKeyCatchAudio();
    if (!audio) return;

    if (active) {
      audio.loop = true;
      if (audio.paused || audio.ended) {
        audio.play().catch(() => {});
      }
    } else {
      audio.loop = false;
      audio.pause();
      try {
        audio.currentTime = 0;
      } catch {
        // Ignore seek errors before metadata loads
      }
    }
  }

  public playEvents(events: SimEvent[]): void {
    for (const ev of events) {
      switch (ev.type) {
        case 'drawer_open':
          this.playDrawerSlide(true);
          break;
        case 'drawer_close':
          this.playDrawerSlide(false);
          break;
        case 'pickup_gun':
          this.playGunEquip();
          break;
        case 'pickup_battery':
        case 'battery_reload':
          this.playBatterySnap();
          break;
        case 'pickup_medkit':
          this.playMedkitSound(false);
          break;
        case 'use_medkit':
          this.playMedkitSound(true);
          break;
        case 'pickup_fuse':
          this.playFuseGrab();
          break;
        case 'door_unlock':
          this.playUnlockBulkhead();
          break;
        case 'hide_enter':
          this.playClickTone(240, 110, 0.14);
          break;
        case 'hide_exit':
          this.playClickTone(130, 260, 0.12);
          break;
        case 'climb_start':
          this.playClickTone(320, 460, 0.08);
          break;
        case 'climb_exit':
          this.playClickTone(260, 180, 0.08);
          break;
        case 'story_log':
          this.playTapeDeck();
          break;
        case 'guide_talk':
          this.playGuideChime();
          break;
        case 'dialog_line':
          if (ev.dialogText) {
            this.speakGuideLine(ev.dialogText, ev.dialogTone ?? 'commander');
          }
          break;
        case 'prop_grab':
          this.playHandGrabSound(true);
          break;
        case 'prop_throw':
          this.playHandGrabSound(false);
          break;
        case 'hand_reach':
          this.playClickTone(440, 260, 0.08);
          break;
        case 'plate_activate':
          this.playPlateLock();
          break;
        case 'chapter_complete':
          this.playTaskComplete();
          break;
        case 'intro_finish':
          this.playClickTone(380, 620, 0.16);
          break;
        case 'charge_flashlight':
          this.playPowerSurge();
          break;
        case 'task_complete':
          this.playTaskComplete();
          break;
        case 'pickup_ammo':
          this.playClickTone(580, 820, 0.09);
          break;
        case 'shoot':
          this.playGunshot();
          break;
        case 'chaser_hit':
          this.playImpact(310, 0.12);
          break;
        case 'chaser_ko':
          this.playChaserKo();
          break;
        case 'chaser_spot':
          this.playChaserSpotScream();
          break;
        case 'jumpscare':
          this.playJumpscareScream();
          break;
        case 'player_hurt':
          this.playHurt();
          this.playKeyCatchClip(false);
          break;
        case 'defeat':
          this.defeatLoopActive = true;
          this.playKeyCatchClip(true);
          break;
        case 'lights_on':
        case 'flashlight_on':
          this.playClickTone(620, 920, 0.06);
          break;
        case 'lights_off':
        case 'flashlight_off':
          this.playClickTone(440, 220, 0.06);
          break;
        case 'power_depleted':
          this.playPowerDown();
          break;
        case 'exit_unlocked':
          this.playUnlockBulkhead();
          break;
        case 'cutscene_launch':
          this.stopClips();
          this.playLaunchRoar();
          break;
        case 'cutscene_land':
          this.playLandingChime();
          break;
        case 'cutscene_news':
          this.playNewsJingle();
          break;
        case 'victory':
          this.playVictoryFanfare();
          break;
        case 'locked_hint':
          this.playClickTone(180, 140, 0.11);
          break;
        case 'switch_flip':
          this.playClickTone(ev.amount ? 740 : 420, ev.amount ? 960 : 210, 0.085);
          break;
      }
    }
  }

  private playHandGrabSound(isGrab: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const out = this.getOutputNode(ctx);
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = isGrab ? 'triangle' : 'sawtooth';
    osc.frequency.setValueAtTime(isGrab ? 240 : 540, now);
    osc.frequency.exponentialRampToValueAtTime(isGrab ? 680 : 120, now + 0.16);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain).connect(out);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  private playPlateLock(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const out = this.getOutputNode(ctx);
    const now = ctx.currentTime;
    [220, 440, 660].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + i * 0.045);
      gain.gain.setValueAtTime(0.12, now + i * 0.045);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.045 + 0.2);
      osc.connect(gain).connect(out);
      osc.start(now + i * 0.045);
      osc.stop(now + i * 0.045 + 0.22);
    });
  }

  private playKeyCatchClip(loopForever: boolean): void {
    if (this.muted) return;
    const audio = this.ensureKeyCatchAudio();
    if (!audio) return;
    if (loopForever) {
      audio.loop = true;
      if (audio.paused || audio.ended) {
        try {
          audio.currentTime = 0;
        } catch {
          // Ignore seek errors before metadata loads
        }
        audio.play().catch(() => {});
      }
      return;
    }
    if (!audio.paused && !audio.ended) return;
    audio.loop = false;
    try {
      audio.currentTime = 0;
    } catch {
      // Ignore seek errors before metadata loads
    }
    audio.play().catch(() => {});
  }

  private playJumpscareScream(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const out = this.getOutputNode(ctx);
    const now = ctx.currentTime;

    // 1. Heavy dual sub-bass concussion slam
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sawtooth';
    sub.frequency.setValueAtTime(165, now);
    sub.frequency.exponentialRampToValueAtTime(24, now + 0.95);
    subGain.gain.setValueAtTime(0.45, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.98);
    sub.connect(subGain).connect(out);
    sub.start(now);
    sub.stop(now + 1.0);

    // 2. Piercing dissonant brass-horror screech stack
    [590, 655, 920, 1280, 1740, 2240].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx % 2 === 0 ? 'sawtooth' : 'square';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.55, now + 0.14);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.48, now + 1.08);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.12);
      osc.connect(gain).connect(out);
      osc.start(now);
      osc.stop(now + 1.15);
    });

    // 3. Harsh metallic white-noise roar burst
    const bufLen = Math.floor(ctx.sampleRate * 0.85);
    const noiseBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.38));
    }
    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = noiseBuf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.Q.value = 1.6;
    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.32, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.84);
    noiseSrc.connect(filter).connect(noiseGain).connect(out);
    noiseSrc.start(now);

    // 4. Distorted antique-brass metallic gong clang
    [98, 233, 419].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = idx === 0 ? 'triangle' : 'square';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.78, now + 0.9);
      g.gain.setValueAtTime(0.11, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.92);
      osc.connect(g).connect(out);
      osc.start(now);
      osc.stop(now + 0.95);
    });
  }

  private playChaserSpotScream(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const out = this.getOutputNode(ctx);
    const now = ctx.currentTime;
    [340, 495, 735, 1180].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx % 2 === 0 ? 'sawtooth' : 'square';
      osc.frequency.setValueAtTime(freq * 0.82, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.45, now + 0.09);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.65, now + 0.42);
      gain.gain.setValueAtTime(0.085, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
      osc.connect(gain).connect(out);
      osc.start(now);
      osc.stop(now + 0.46);
    });
  }

  public updateHorrorTension(
    dt: number,
    nearestDist: number,
    nearRedAlert: boolean,
    isChased: boolean,
    isHunting: boolean,
    inDarkRoom: boolean,
  ): void {
    if (this.muted || this.volumes.master <= 0 || this.volumes.sfx <= 0) return;

    if (nearestDist <= 9.0 || nearRedAlert || isChased) {
      this.heartbeatTimer -= dt;
      const interval = isChased ? 0.36 : nearRedAlert ? 0.52 : 0.78;
      if (this.heartbeatTimer <= 0) {
        this.heartbeatTimer = interval;
        const intensity = isChased ? 1.0 : Math.max(0.25, 1 - nearestDist / 9.5);
        this.playHeartbeatThump(intensity);
      }
    } else {
      this.heartbeatTimer = 0.08;
    }

    if (nearestDist <= 12.5) {
      this.keyStepTimer -= dt;
      const stepInterval = isChased ? 0.27 : isHunting ? 0.41 : 0.62;
      if (this.keyStepTimer <= 0) {
        this.keyStepTimer = stepInterval;
        const gain = Math.max(0.02, (1 - nearestDist / 13.0) * (inDarkRoom ? 0.14 : 0.1));
        this.playKeyClankStep(gain);
      }
    } else {
      this.keyStepTimer = 0.12;
    }
  }

  private playHeartbeatThump(intensity: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const out = this.getOutputNode(ctx);
    const now = ctx.currentTime;
    const gainVal = 0.075 + intensity * 0.12;

    [0, 0.14].forEach((offset, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(idx === 0 ? 72 : 58, now + offset);
      osc.frequency.exponentialRampToValueAtTime(28, now + offset + 0.12);
      gain.gain.setValueAtTime(gainVal * (idx === 0 ? 1 : 0.78), now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.13);
      osc.connect(gain).connect(out);
      osc.start(now + offset);
      osc.stop(now + offset + 0.14);
    });
  }

  private playKeyClankStep(volume: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const out = this.getOutputNode(ctx);
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.1);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(gain).connect(out);
    osc.start(now);
    osc.stop(now + 0.12);

    const clang = ctx.createOscillator();
    const clangGain = ctx.createGain();
    clang.type = 'square';
    clang.frequency.setValueAtTime(620, now);
    clang.frequency.exponentialRampToValueAtTime(290, now + 0.055);
    clangGain.gain.setValueAtTime(volume * 0.35, now);
    clangGain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    clang.connect(clangGain).connect(out);
    clang.start(now);
    clang.stop(now + 0.07);
  }

  private playGuideChime(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const out = this.getOutputNode(ctx);
    const now = ctx.currentTime;
    [523.25, 659.25, 987.77].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + i * 0.055);
      gain.gain.setValueAtTime(0.09, now + i * 0.055);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.22);
      osc.connect(gain).connect(out);
      osc.start(now + i * 0.055);
      osc.stop(now + i * 0.055 + 0.24);
    });
  }

  private playFuseGrab(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [340, 520, 880].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + i * 0.05);
      gain.gain.setValueAtTime(0.11, now + i * 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.05 + 0.16);
      osc.connect(gain).connect(this.getOutputNode(ctx));
      osc.start(now + i * 0.05);
      osc.stop(now + i * 0.05 + 0.18);
    });
  }

  private playTapeDeck(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [220, 440].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(f, now + i * 0.08);
      gain.gain.setValueAtTime(0.06, now + i * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.14);
      osc.connect(gain).connect(this.getOutputNode(ctx));
      osc.start(now + i * 0.08);
      osc.stop(now + i * 0.08 + 0.16);
    });
  }

  private playDrawerSlide(opening: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const pitch = opening ? 160 : 220;
    const endPitch = opening ? 240 : 140;
    osc.frequency.setValueAtTime(pitch * (0.94 + Math.random() * 0.12), now);
    osc.frequency.exponentialRampToValueAtTime(endPitch, now + 0.14);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain).connect(this.getOutputNode(ctx));
    osc.start(now);
    osc.stop(now + 0.17);
  }

  private playGunEquip(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [320, 480, 720].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now + i * 0.055);
      gain.gain.setValueAtTime(0.06, now + i * 0.055);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.09);
      osc.connect(gain).connect(this.getOutputNode(ctx));
      osc.start(now + i * 0.055);
      osc.stop(now + i * 0.055 + 0.1);
    });
  }

  private playBatterySnap(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [420, 760].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.045);
      gain.gain.setValueAtTime(0.09, now + i * 0.045);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.045 + 0.11);
      osc.connect(gain).connect(this.getOutputNode(ctx));
      osc.start(now + i * 0.045);
      osc.stop(now + i * 0.045 + 0.12);
    });
  }

  private playGunshot(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(420 * (0.94 + Math.random() * 0.12), now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.13);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain).connect(this.getOutputNode(ctx));
    osc.start(now);
    osc.stop(now + 0.15);
  }

  private playPowerSurge(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.34);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    osc.connect(gain).connect(this.getOutputNode(ctx));
    osc.start(now);
    osc.stop(now + 0.38);
  }

  private playTaskComplete(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + idx * 0.06);
      gain.gain.setValueAtTime(0.1, now + idx * 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.06 + 0.24);
      osc.connect(gain).connect(this.getOutputNode(ctx));
      osc.start(now + idx * 0.06);
      osc.stop(now + idx * 0.06 + 0.26);
    });
  }

  private playPowerDown(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(360, now);
    osc.frequency.exponentialRampToValueAtTime(65, now + 0.45);
    gain.gain.setValueAtTime(0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    osc.connect(gain).connect(this.getOutputNode(ctx));
    osc.start(now);
    osc.stop(now + 0.5);
  }

  private playImpact(freq: number, dur: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(90, now + dur);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain).connect(this.getOutputNode(ctx));
    osc.start(now);
    osc.stop(now + dur + 0.01);
  }

  private playChaserKo(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [520, 260, 110].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, now + idx * 0.07);
      gain.gain.setValueAtTime(0.1, now + idx * 0.07);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.07 + 0.16);
      osc.connect(gain).connect(this.getOutputNode(ctx));
      osc.start(now + idx * 0.07);
      osc.stop(now + idx * 0.07 + 0.18);
    });
  }

  private playHurt(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.24);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(gain).connect(this.getOutputNode(ctx));
    osc.start(now);
    osc.stop(now + 0.28);
  }

  private playClickTone(f1: number, f2: number, dur: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(f1, now);
    osc.frequency.exponentialRampToValueAtTime(f2, now + dur);
    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain).connect(this.getOutputNode(ctx));
    osc.start(now);
    osc.stop(now + dur + 0.01);
  }

  private playUnlockBulkhead(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [392, 523.25, 659.25, 783.99].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + idx * 0.08);
      gain.gain.setValueAtTime(0.11, now + idx * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.28);
      osc.connect(gain).connect(this.getOutputNode(ctx));
      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 0.3);
    });
  }

  private playLaunchRoar(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(75, now);
    osc.frequency.exponentialRampToValueAtTime(280, now + 1.4);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.6);
    osc.connect(gain).connect(this.getOutputNode(ctx));
    osc.start(now);
    osc.stop(now + 1.65);
  }

  private playLandingChime(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [440, 554.37, 659.25].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.09);
      gain.gain.setValueAtTime(0.1, now + idx * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.09 + 0.36);
      osc.connect(gain).connect(this.getOutputNode(ctx));
      osc.start(now + idx * 0.09);
      osc.stop(now + idx * 0.09 + 0.38);
    });
  }

  private playNewsJingle(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [587.33, 587.33, 880, 1174.66].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + idx * 0.09);
      gain.gain.setValueAtTime(0.12, now + idx * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.09 + 0.32);
      osc.connect(gain).connect(this.getOutputNode(ctx));
      osc.start(now + idx * 0.09);
      osc.stop(now + idx * 0.09 + 0.34);
    });
  }

  private playVictoryFanfare(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + idx * 0.11);
      gain.gain.setValueAtTime(0.12, now + idx * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.11 + 0.45);
      osc.connect(gain).connect(this.getOutputNode(ctx));
      osc.start(now + idx * 0.11);
      osc.stop(now + idx * 0.11 + 0.48);
    });
  }

  private playMedkitSound(isHeal: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = isHeal ? [523.25, 659.25, 783.99, 1046.5] : [440, 587.33];
    notes.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = isHeal ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(f, now + idx * 0.065);
      gain.gain.setValueAtTime(isHeal ? 0.11 : 0.08, now + idx * 0.065);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.065 + (isHeal ? 0.28 : 0.16));
      osc.connect(gain).connect(this.getOutputNode(ctx));
      osc.start(now + idx * 0.065);
      osc.stop(now + idx * 0.065 + 0.3);
    });
  }
}
