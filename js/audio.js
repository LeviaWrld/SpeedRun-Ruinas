export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.sfxGain = null;
    this.ambGain = null;

    this.volumes = {
      master: 0.85,
      sfx: 0.90,
      amb: 0.80
    };

    this.windFilter = null;
    this.windGain = null;
    this.surfFilter = null;
    this.surfGain = null;
    this.musicEl = null;
    this.musicChecked = false;
    this.initialized = false;
  }

  unlock() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
      return;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.sfxGain = this.ctx.createGain();
    this.ambGain = this.ctx.createGain();

    this.sfxGain.connect(this.masterGain);
    this.ambGain.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);

    this.applyVolumes();
    this._setupWindAndSurfLoops();
    this._tryLoadCustomMusic();
    this.initialized = true;
  }

  setVolumes({ master, sfx, amb }) {
    if (typeof master === 'number') this.volumes.master = master;
    if (typeof sfx === 'number') this.volumes.sfx = sfx;
    if (typeof amb === 'number') this.volumes.amb = amb;
    this.applyVolumes();
  }

  applyVolumes() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.volumes.master, now, 0.03);
    this.sfxGain.gain.setTargetAtTime(this.volumes.sfx, now, 0.03);
    this.ambGain.gain.setTargetAtTime(this.volumes.amb, now, 0.03);
    if (this.musicEl) {
      this.musicEl.volume = Math.min(1, this.volumes.master * this.volumes.amb * 0.65);
    }
  }

  _createNoiseBuffer(seconds = 3) {
    const length = this.ctx.sampleRate * seconds;
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.04 * white) / 1.04;
      lastOut = data[i];
      data[i] *= 2.8;
    }
    return buffer;
  }

  _setupWindAndSurfLoops() {
    const noiseBuffer = this._createNoiseBuffer(4);

    // 1. Viento ambiental continuo en los trigales
    const windSrc = this.ctx.createBufferSource();
    windSrc.buffer = noiseBuffer;
    windSrc.loop = true;

    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 320;
    this.windFilter.Q.value = 1.8;

    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0.14;

    windSrc.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.ambGain);
    windSrc.start();

    // 2. Deslizamiento continuo en rampas de Surf
    const surfSrc = this.ctx.createBufferSource();
    surfSrc.buffer = noiseBuffer;
    surfSrc.loop = true;

    this.surfFilter = this.ctx.createBiquadFilter();
    this.surfFilter.type = 'bandpass';
    this.surfFilter.frequency.value = 900;
    this.surfFilter.Q.value = 3.2;

    this.surfGain = this.ctx.createGain();
    this.surfGain.gain.value = 0.0;

    surfSrc.connect(this.surfFilter);
    this.surfFilter.connect(this.surfGain);
    this.surfGain.connect(this.sfxGain);
    surfSrc.start();

    // 3. Ecos metálicos lejanos esporádicos de los silos oxidados
    setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running') return;
      if (Math.random() < 0.45) this._playDistantSiloCreak();
    }, 9500);
  }

  async _tryLoadCustomMusic() {
    if (this.musicChecked) return;
    this.musicChecked = true;
    const path = './assets/audio/music_bgm.mp3';
    try {
      const res = await fetch(path, { method: 'HEAD' });
      if (!res.ok) return;
      this.musicEl = new Audio(path);
      this.musicEl.loop = true;
      this.musicEl.volume = Math.min(1, this.volumes.master * this.volumes.amb * 0.65);
      this.musicEl.play().catch(() => {});
    } catch {
      // Espacio reservado para cuando el usuario agregue music_bgm.mp3
    }
  }

  _playDistantSiloCreak() {
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    const baseFreq = 110 + Math.random() * 65;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.72, now + 1.8);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.025, now + 0.4);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.1);

    osc.connect(gain);
    gain.connect(this.ambGain);
    osc.start(now);
    osc.stop(now + 2.2);
  }

  updateMovementAudio(speed, isSurfing) {
    if (!this.initialized || !this.ctx) return;
    const now = this.ctx.currentTime;
    const speedNorm = Math.min(1, speed / 520);

    // El viento en los oídos sube con la velocidad
    this.windFilter.frequency.setTargetAtTime(280 + speedNorm * 620, now, 0.08);
    this.windGain.gain.setTargetAtTime(0.12 + speedNorm * 0.16, now, 0.08);

    // Roce aerodinámico y de concreto en Surf
    if (isSurfing && speed > 80) {
      this.surfFilter.frequency.setTargetAtTime(750 + speedNorm * 1100, now, 0.05);
      this.surfGain.gain.setTargetAtTime(0.08 + speedNorm * 0.18, now, 0.05);
    } else {
      this.surfGain.gain.setTargetAtTime(0.0, now, 0.06);
    }
  }

  playUiClick() {
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.045);

    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  playFootstep(surface = 'concrete') {
    if (!this.initialized || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    const startFreq = surface === 'grass' ? 115 : 155;
    osc.frequency.setValueAtTime(startFreq + Math.random() * 20, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.075);

    gain.gain.setValueAtTime(surface === 'grass' ? 0.08 : 0.13, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.085);
  }

  playJump(bhopCombo = 0) {
    if (!this.initialized || !this.ctx) return;
    const now = this.ctx.currentTime;

    // Impulso de salto
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.09);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.11);

    // Tono ascendente sutil al encadenar Bunny Hop
    if (bhopCombo > 0) {
      const chime = this.ctx.createOscillator();
      const cGain = this.ctx.createGain();
      chime.type = 'triangle';
      const note = 440 * Math.pow(1.08, Math.min(8, bhopCombo));
      chime.frequency.setValueAtTime(note, now);
      cGain.gain.setValueAtTime(0.07, now);
      cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      chime.connect(cGain);
      cGain.connect(this.sfxGain);
      chime.start(now);
      chime.stop(now + 0.15);
    }
  }

  playKnifeFlip(stage = 'click') {
    if (!this.initialized || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'square';
    const pitch = stage === 'open' ? 2450 : stage === 'close' ? 1950 : 2850;
    osc.frequency.setValueAtTime(pitch + Math.random() * 180, now);
    osc.frequency.exponentialRampToValueAtTime(780, now + 0.032);

    gain.gain.setValueAtTime(0.075, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  playJumpPad() {
    if (!this.initialized || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.24);

    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.27);
  }

  playRelicPickup(index = 1) {
    if (!this.initialized || !this.ctx) return;
    const now = this.ctx.currentTime;
    const base = 523.25 * Math.pow(1.12, index);
    [base, base * 1.5].forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.04);
      gain.gain.setValueAtTime(0.12, now + idx * 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.04 + 0.35);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now + idx * 0.04);
      osc.stop(now + idx * 0.04 + 0.36);
    });
  }

  // Irene es muda: solo emite un ligero sonido físico breve al caer o golpearse
  playIreneHurt(type = 'fall') {
    if (!this.initialized || !this.ctx) return;
    const now = this.ctx.currentTime;

    // 1. Impacto seco
    const impact = this.ctx.createOscillator();
    const impGain = this.ctx.createGain();
    impact.type = 'sine';
    impact.frequency.setValueAtTime(type === 'hit' ? 130 : 95, now);
    impact.frequency.exponentialRampToValueAtTime(34, now + 0.18);
    impGain.gain.setValueAtTime(0.24, now);
    impGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    impact.connect(impGain);
    impGain.connect(this.sfxGain);
    impact.start(now);
    impact.stop(now + 0.21);

    // 2. Exhalación / quejido breve no verbal de Irene
    const breath = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const bGain = this.ctx.createGain();

    breath.type = 'triangle';
    breath.frequency.setValueAtTime(type === 'hit' ? 310 : 275, now + 0.02);
    breath.frequency.exponentialRampToValueAtTime(195, now + 0.22);

    filter.type = 'bandpass';
    filter.frequency.value = 680;
    filter.Q.value = 2.4;

    bGain.gain.setValueAtTime(0.001, now);
    bGain.gain.linearRampToValueAtTime(0.11, now + 0.04);
    bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.23);

    breath.connect(filter);
    filter.connect(bGain);
    bGain.connect(this.sfxGain);
    breath.start(now + 0.01);
    breath.stop(now + 0.24);
  }
}