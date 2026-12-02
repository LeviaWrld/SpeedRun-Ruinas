import { LEVELS_META } from './levels.js';

const STORAGE_SETTINGS_KEY = 'speedrun_ruinas_settings_v1';
const STORAGE_RECORDS_KEY = 'speedrun_ruinas_records_v1';

const DEFAULT_SETTINGS = {
  sensitivity: 2.0,
  fov: 90,
  cameraRoll: true,
  volMaster: 85,
  volSfx: 90,
  volAmb: 80,
  quality: 'high',
  showFps: true
};

export function formatSpeedrunTime(seconds) {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 0) {
    return '--:--.--';
  }
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  const centis = Math.floor((seconds - Math.floor(seconds)) * 100);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(centis).padStart(2, '0')}`;
}

export class UIManager {
  constructor(callbacks) {
    this.callbacks = callbacks;
    this.settings = this._loadSettings();
    this.records = this._loadRecords();
    this.previousScreenBeforeSettings = 'main-menu';

    this._cacheElements();
    this._bindEvents();
    this._syncSettingsInputs();
    this.refreshCampaignCards();
  }

  _cacheElements() {
    this.screens = {
      loading: document.getElementById('loading-screen'),
      main: document.getElementById('main-menu'),
      difficulty: document.getElementById('difficulty-screen'),
      pause: document.getElementById('pause-menu'),
      settings: document.getElementById('settings-modal'),
      results: document.getElementById('results-screen')
    };

    this.hud = document.getElementById('hud');
    this.flashEl = document.getElementById('screen-flash');
    this.loadingBar = document.getElementById('loading-bar');
    this.loadingText = document.getElementById('loading-text');

    this.hudLevelTitle = document.getElementById('hud-level-title');
    this.hudRelics = document.getElementById('hud-relics');
    this.hudTimer = document.getElementById('hud-timer');
    this.hudTarget = document.getElementById('hud-target');
    this.hudScore = document.getElementById('hud-score');
    this.hudDevBadge = document.getElementById('hud-dev-badge');
    this.hudFps = document.getElementById('hud-fps');
    this.hudShowpos = document.getElementById('hud-showpos');
    this.showposPos = document.getElementById('showpos-pos');
    this.showposAng = document.getElementById('showpos-ang');
    this.showposVel = document.getElementById('showpos-vel');
    this.bhopRing = document.getElementById('bhop-ring');
    this.interactPrompt = document.getElementById('interact-prompt');
    this.speedBar = document.getElementById('speedometer-bar');
    this.speedVal = document.getElementById('speedometer-value');

    this.optSensSlider = document.getElementById('opt-sens-slider');
    this.optSensNum = document.getElementById('opt-sens-num');
    this.optFovSlider = document.getElementById('opt-fov-slider');
    this.optFovVal = document.getElementById('opt-fov-val');
    this.optRoll = document.getElementById('opt-roll');
    this.optVolMaster = document.getElementById('opt-vol-master');
    this.valVolMaster = document.getElementById('val-vol-master');
    this.optVolSfx = document.getElementById('opt-vol-sfx');
    this.valVolSfx = document.getElementById('val-vol-sfx');
    this.optVolAmb = document.getElementById('opt-vol-amb');
    this.valVolAmb = document.getElementById('val-vol-amb');
    this.optQuality = document.getElementById('opt-quality');
    this.optFps = document.getElementById('opt-fps');
  }

  _bindEvents() {
    document.getElementById('btn-play')?.addEventListener('click', () => {
      this.callbacks.onUiClick?.();
      this.refreshCampaignCards();
      this.showScreen('difficulty');
    });

    document.getElementById('btn-settings')?.addEventListener('click', () => {
      this.callbacks.onUiClick?.();
      this.openSettings('main');
    });

    document.getElementById('btn-exit')?.addEventListener('click', () => {
      this.callbacks.onUiClick?.();
      document.getElementById('exit-notice')?.classList.remove('hidden');
      try {
        window.close();
      } catch {}
    });

    document.getElementById('btn-back-main')?.addEventListener('click', () => {
      this.callbacks.onUiClick?.();
      this.showScreen('main');
    });

    document.querySelectorAll('.level-card').forEach((card) => {
      card.addEventListener('click', () => {
        this.callbacks.onUiClick?.();
        const lvl = parseInt(card.dataset.level, 10) || 1;
        const diff = card.dataset.difficulty === 'hard' ? 'hard' : 'normal';
        this.callbacks.onStartLevel?.(lvl, diff);
      });
    });

    document.getElementById('btn-resume')?.addEventListener('click', () => {
      this.callbacks.onUiClick?.();
      this.callbacks.onResume?.();
    });

    document.getElementById('btn-pause-restart')?.addEventListener('click', () => {
      this.callbacks.onUiClick?.();
      this.callbacks.onRestartLevel?.();
    });

    document.getElementById('btn-pause-settings')?.addEventListener('click', () => {
      this.callbacks.onUiClick?.();
      this.openSettings('pause');
    });

    document.getElementById('btn-pause-menu')?.addEventListener('click', () => {
      this.callbacks.onUiClick?.();
      this.callbacks.onReturnMenu?.();
    });

    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.callbacks.onUiClick?.();
        document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
        document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
        btn.classList.add('active');
        document.getElementById(`panel-${btn.dataset.tab}`)?.classList.add('active');
      });
    });

    this.optSensSlider?.addEventListener('input', () => {
      if (this.optSensNum) this.optSensNum.value = Number(this.optSensSlider.value).toFixed(2);
    });
    this.optSensNum?.addEventListener('input', () => {
      const val = Math.min(10, Math.max(0.1, parseFloat(this.optSensNum.value) || 2.0));
      if (this.optSensSlider) this.optSensSlider.value = String(val);
    });

    this.optFovSlider?.addEventListener('input', () => {
      if (this.optFovVal) this.optFovVal.textContent = `${this.optFovSlider.value}°`;
    });
    this.optVolMaster?.addEventListener('input', () => {
      if (this.valVolMaster) this.valVolMaster.textContent = `${this.optVolMaster.value}%`;
    });
    this.optVolSfx?.addEventListener('input', () => {
      if (this.valVolSfx) this.valVolSfx.textContent = `${this.optVolSfx.value}%`;
    });
    this.optVolAmb?.addEventListener('input', () => {
      if (this.valVolAmb) this.valVolAmb.textContent = `${this.optVolAmb.value}%`;
    });

    document.getElementById('btn-settings-reset')?.addEventListener('click', () => {
      this.callbacks.onUiClick?.();
      this.settings = { ...DEFAULT_SETTINGS };
      this._syncSettingsInputs();
      this._saveAndApplySettings();
    });

    document.getElementById('btn-settings-apply')?.addEventListener('click', () => {
      this.callbacks.onUiClick?.();
      this._readSettingsFromInputs();
      this._saveAndApplySettings();
      this.closeSettings();
    });

    document.getElementById('btn-settings-close')?.addEventListener('click', () => {
      this.callbacks.onUiClick?.();
      this.closeSettings();
    });

    document.getElementById('btn-next-level')?.addEventListener('click', () => {
      this.callbacks.onUiClick?.();
      this.callbacks.onNextLevel?.();
    });

    document.getElementById('btn-retry-level')?.addEventListener('click', () => {
      this.callbacks.onUiClick?.();
      this.callbacks.onRestartLevel?.();
    });

    document.getElementById('btn-results-menu')?.addEventListener('click', () => {
      this.callbacks.onUiClick?.();
      this.callbacks.onReturnMenu?.();
    });
  }

  _loadSettings() {
    try {
      const raw = localStorage.getItem(STORAGE_SETTINGS_KEY);
      return raw ? { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } : { ...DEFAULT_SETTINGS };
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }

  _saveAndApplySettings() {
    try {
      localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(this.settings));
    } catch {}
    if (this.hudFps) {
      this.hudFps.classList.toggle('hidden', !this.settings.showFps);
    }
    this.callbacks.onApplySettings?.(this.settings);
  }

  _syncSettingsInputs() {
    if (this.optSensSlider) this.optSensSlider.value = String(this.settings.sensitivity);
    if (this.optSensNum) this.optSensNum.value = this.settings.sensitivity.toFixed(2);
    if (this.optFovSlider) this.optFovSlider.value = String(this.settings.fov);
    if (this.optFovVal) this.optFovVal.textContent = `${this.settings.fov}°`;
    if (this.optRoll) this.optRoll.checked = this.settings.cameraRoll;
    if (this.optVolMaster) this.optVolMaster.value = String(this.settings.volMaster);
    if (this.valVolMaster) this.valVolMaster.textContent = `${this.settings.volMaster}%`;
    if (this.optVolSfx) this.optVolSfx.value = String(this.settings.volSfx);
    if (this.valVolSfx) this.valVolSfx.textContent = `${this.settings.volSfx}%`;
    if (this.optVolAmb) this.optVolAmb.value = String(this.settings.volAmb);
    if (this.valVolAmb) this.valVolAmb.textContent = `${this.settings.volAmb}%`;
    if (this.optQuality) this.optQuality.value = this.settings.quality;
    if (this.optFps) this.optFps.checked = this.settings.showFps;
    if (this.hudFps) this.hudFps.classList.toggle('hidden', !this.settings.showFps);
  }

  _readSettingsFromInputs() {
    this.settings.sensitivity = Math.min(10, Math.max(0.1, parseFloat(this.optSensNum?.value) || 2.0));
    this.settings.fov = parseInt(this.optFovSlider?.value, 10) || 90;
    this.settings.cameraRoll = Boolean(this.optRoll?.checked);
    this.settings.volMaster = parseInt(this.optVolMaster?.value, 10) ?? 85;
    this.settings.volSfx = parseInt(this.optVolSfx?.value, 10) ?? 90;
    this.settings.volAmb = parseInt(this.optVolAmb?.value, 10) ?? 80;
    this.settings.quality = this.optQuality?.value || 'high';
    this.settings.showFps = Boolean(this.optFps?.checked);
  }

  _loadRecords() {
    try {
      const raw = localStorage.getItem(STORAGE_RECORDS_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  _saveRecords() {
    try {
      localStorage.setItem(STORAGE_RECORDS_KEY, JSON.stringify(this.records));
    } catch {}
  }

  _getRecordKey(levelId, difficulty = 'normal') {
    return difficulty === 'hard' ? `hard_${levelId}` : String(levelId);
  }

  setLoadingProgress(percent, text) {
    if (this.loadingBar) this.loadingBar.style.width = `${percent}%`;
    if (this.loadingText) this.loadingText.textContent = text;
  }

  showScreen(name) {
    Object.values(this.screens).forEach((el) => el?.classList.add('hidden'));
    if (name && this.screens[name]) {
      this.screens[name].classList.remove('hidden');
    }
  }

  setHudVisible(visible) {
    this.hud?.classList.toggle('hidden', !visible);
  }

  openSettings(fromScreen) {
    this.previousScreenBeforeSettings = fromScreen;
    this._syncSettingsInputs();
    this.showScreen('settings');
  }

  closeSettings() {
    this.showScreen(this.previousScreenBeforeSettings);
  }

  triggerScreenFlash(type = 'amber') {
    if (!this.flashEl) return;
    this.flashEl.classList.remove('amber', 'reset');
    void this.flashEl.offsetWidth;
    this.flashEl.classList.add(type);
    setTimeout(() => {
      this.flashEl?.classList.remove('amber', 'reset');
    }, 220);
  }

  triggerBhopRingPulse() {
    if (!this.bhopRing) return;
    this.bhopRing.classList.remove('pulse');
    void this.bhopRing.offsetWidth;
    this.bhopRing.classList.add('pulse');
    setTimeout(() => this.bhopRing?.classList.remove('pulse'), 160);
  }

  setDevBadge(active) {
    this.hudDevBadge?.classList.toggle('hidden', !active);
  }

  setShowPos(active) {
    this.hudShowpos?.classList.toggle('hidden', !active);
  }

  setInteractPrompt(visible, text = 'Pulsa [F] para girar la válvula') {
    if (!this.interactPrompt) return;
    if (visible) {
      this.interactPrompt.textContent = text;
      this.interactPrompt.classList.remove('hidden');
    } else {
      this.interactPrompt.classList.add('hidden');
    }
  }

  setupLevelHud(levelMeta) {
    if (this.hudLevelTitle) {
      this.hudLevelTitle.textContent = `${levelMeta.code} // ${levelMeta.name}`;
    }
    if (this.hudTarget) {
      this.hudTarget.textContent = formatSpeedrunTime(levelMeta.targetTime);
    }
    this.updateRelicsHud(0, levelMeta.totalRelics);
    this.updateRunHud(0, levelMeta.targetTime, 0, 250, false);
  }

  updateRelicsHud(collected, total) {
    if (!this.hudRelics) return;
    const symbols = [];
    for (let i = 0; i < total; i++) {
      symbols.push(i < collected ? '◆' : '◇');
    }
    this.hudRelics.textContent = symbols.join(' ');
  }

  computeLiveScore(elapsed, targetTime, relicsCollected, totalRelics, fallsCount) {
    const base = 1000;
    const diff = targetTime - elapsed;
    const timeBonus = diff >= 0 ? Math.round(diff * 50) : -Math.round(Math.abs(diff) * 25);
    const relicBonus = relicsCollected * 300 + (relicsCollected === totalRelics ? 500 : 0);
    const flawlessBonus = fallsCount === 0 ? 250 : 0;
    const total = Math.max(100, base + timeBonus + relicBonus + flawlessBonus);
    return { base, timeBonus, relicBonus, flawlessBonus, total };
  }

  updateRunHud(elapsed, targetTime, speedUnits, baseUnits, isSurfing, liveScore = 1000) {
    if (this.hudTimer) {
      this.hudTimer.textContent = formatSpeedrunTime(elapsed);
      this.hudTimer.classList.toggle('overtime', elapsed > targetTime);
    }
    if (this.hudScore) {
      this.hudScore.textContent = liveScore.toLocaleString('es-ES');
    }
    if (this.speedVal) {
      this.speedVal.textContent = `${Math.round(speedUnits)} u/s`;
    }
    if (this.speedBar) {
      const pct = Math.min(100, (speedUnits / 550) * 100);
      this.speedBar.style.width = `${pct}%`;
      this.speedBar.classList.toggle('bhop-cap', speedUnits > baseUnits * 1.15 && speedUnits <= baseUnits * 1.45);
      this.speedBar.classList.toggle('surf-overdrive', isSurfing || speedUnits > baseUnits * 1.45);
    }
  }

  updateTelemetry(fps, physics) {
    if (this.settings.showFps && this.hudFps) {
      this.hudFps.textContent = `${Math.round(fps)} FPS`;
    }
    if (this.hudShowpos && !this.hudShowpos.classList.contains('hidden') && physics) {
      const p = physics.position;
      const yawDeg = ((physics.yaw * 180) / Math.PI) % 360;
      const pitchDeg = (physics.pitch * 180) / Math.PI;
      this.showposPos.textContent = `pos: ${p.x.toFixed(2)} ${p.y.toFixed(2)} ${p.z.toFixed(2)}`;
      this.showposAng.textContent = `ang: ${pitchDeg.toFixed(2)} ${yawDeg.toFixed(2)} 0.00`;
      this.showposVel.textContent = `vel: ${physics.getSpeedUnits().toFixed(2)} u/s`;
    }
  }

  evaluateMedal(elapsed, targetTime) {
    if (elapsed <= targetTime * 0.80) {
      return { rank: 'S', label: 'RANGO S', name: 'SOL RADIANTE', icon: '☀', css: 'rank-s' };
    }
    if (elapsed <= targetTime) {
      return { rank: 'A', label: 'RANGO A', name: 'ORO DEL OCASO', icon: '★', css: 'rank-a' };
    }
    if (elapsed <= targetTime * 1.25) {
      return { rank: 'B', label: 'RANGO B', name: 'ÁMBAR ANTIGUO', icon: '◈', css: 'rank-b' };
    }
    return { rank: 'C', label: 'RANGO C', name: 'PIEDRA SEPIA', icon: '■', css: 'rank-c' };
  }

  showLevelResults({ levelMeta, elapsed, relicsCollected, fallsCount, devModeUsed }) {
    const medal = this.evaluateMedal(elapsed, levelMeta.targetTime);
    const score = this.computeLiveScore(
      elapsed,
      levelMeta.targetTime,
      relicsCollected,
      levelMeta.totalRelics,
      fallsCount
    );

    const recKey = this._getRecordKey(levelMeta.id, levelMeta.difficulty);
    const prevRec = this.records[recKey] || {};
    let isNewRecord = false;
    let bestTime = prevRec.bestTime ?? null;

    if (!devModeUsed && (bestTime === null || elapsed < bestTime)) {
      isNewRecord = true;
      bestTime = elapsed;
    }

    if (!devModeUsed) {
      const rankOrder = { S: 4, A: 3, B: 2, C: 1 };
      const bestMedal =
        !prevRec.medal || rankOrder[medal.rank] > rankOrder[prevRec.medal.rank]
          ? { rank: medal.rank, icon: medal.icon }
          : prevRec.medal;

      this.records[recKey] = {
        bestTime,
        bestRelics: Math.max(prevRec.bestRelics || 0, relicsCollected),
        medal: bestMedal
      };
      this._saveRecords();
    }

    document.getElementById('res-level-name').textContent = `${levelMeta.code} // ${levelMeta.name}`;
    const iconEl = document.getElementById('res-medal-icon');
    iconEl.textContent = medal.icon;
    iconEl.className = `medal-emblem ${medal.css}`;

    document.getElementById('res-medal-rank').textContent = medal.label;
    document.getElementById('res-medal-name').textContent = medal.name;
    document.getElementById('res-time').textContent = formatSpeedrunTime(elapsed);
    document.getElementById('res-pb').textContent = formatSpeedrunTime(bestTime);

    const newRecEl = document.getElementById('res-new-record');
    if (isNewRecord) {
      const diffTxt = prevRec.bestTime ? ` (-${formatSpeedrunTime(prevRec.bestTime - elapsed)})` : '';
      newRecEl.textContent = `★ ¡NUEVO RÉCORD PERSONAL!${diffTxt} ★`;
      newRecEl.classList.remove('hidden');
    } else {
      newRecEl.classList.add('hidden');
    }

    document.getElementById('res-pts-base').textContent = `+${score.base.toLocaleString('es-ES')} pts`;
    const signTime = score.timeBonus >= 0 ? '+' : '';
    document.getElementById('res-pts-time').textContent = `${signTime}${score.timeBonus.toLocaleString('es-ES')} pts`;
    document.getElementById('res-pts-relics').textContent = `+${score.relicBonus.toLocaleString('es-ES')} pts`;
    document.getElementById('res-pts-flawless').textContent = `+${score.flawlessBonus.toLocaleString('es-ES')} pts`;
    document.getElementById('res-pts-total').textContent = `${score.total.toLocaleString('es-ES')} pts`;

    const nextBtn = document.getElementById('btn-next-level');
    if (nextBtn) {
      nextBtn.textContent = levelMeta.id < 3 ? 'Siguiente Nivel (Enter)' : 'Volver al Inicio (Enter)';
    }

    this.setHudVisible(false);
    this.showScreen('results');
    this.refreshCampaignCards();
    return medal;
  }

  refreshCampaignCards() {
    LEVELS_META.forEach((lvl) => {
      const normRec = this.records[this._getRecordKey(lvl.id, 'normal')];
      const pbEl = document.getElementById(`pb-${lvl.id}`);
      const relEl = document.getElementById(`rel-${lvl.id}`);
      const medEl = document.getElementById(`med-${lvl.id}`);

      if (pbEl) pbEl.textContent = normRec?.bestTime ? formatSpeedrunTime(normRec.bestTime) : '--:--.--';
      if (relEl) relEl.textContent = `${normRec?.bestRelics ?? 0}/${lvl.totalRelics}`;
      if (medEl) medEl.textContent = normRec?.medal?.icon || '—';

      const hardRec = this.records[this._getRecordKey(lvl.id, 'hard')];
      const hPbEl = document.getElementById(`hard-pb-${lvl.id}`);
      const hRelEl = document.getElementById(`hard-rel-${lvl.id}`);
      const hMedEl = document.getElementById(`hard-med-${lvl.id}`);

      if (hPbEl) hPbEl.textContent = hardRec?.bestTime ? formatSpeedrunTime(hardRec.bestTime) : '--:--.--';
      if (hRelEl) hRelEl.textContent = `${hardRec?.bestRelics ?? 0}/${lvl.totalRelics}`;
      if (hMedEl) hMedEl.textContent = hardRec?.medal?.icon || '—';
    });
  }
}