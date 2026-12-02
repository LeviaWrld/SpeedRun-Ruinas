import * as THREE from 'three';
import { TextureBank } from './textures.js';
import { GoldenHourPipeline } from './shaders.js';
import { SoundEngine } from './audio.js';
import { SarcasticRadio } from './radio.js';
import { IreneCharacter } from './irene.js';
import { SourcePhysicsController } from './physics.js';
import { LevelManager, LEVELS_META, getLevelMeta } from './levels.js';
import { DevConsole } from './console.js';
import { UIManager } from './ui.js';

const HARD_STORAGE_KEY = 'speedrun_ruinas_hard_records_v1';

class SpeedrunRuinasGame {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.state = 'loading';
    this.timeScale = 1.0;

    this.currentDifficulty = 'normal';
    this.currentLevelMeta = getLevelMeta(1, 'normal');
    this.runElapsed = 0;
    this.runStarted = false;
    this.relicsCollected = 0;
    this.fallsCount = 0;
    this.nearValve = false;

    this.fpsFrames = 0;
    this.fpsAccum = 0;
    this.currentFps = 60;
    this.lookDelta = { x: 0, y: 0 };

    this._initThree();
  }

  _initThree() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: false,
      powerPreference: 'high-performance'
    });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.autoClear = false;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      75,
      window.innerWidth / window.innerHeight,
      0.1,
      1500
    );
    this.camera.rotation.order = 'YXZ';

    this.raycaster = new THREE.Raycaster();
    this.clock = new THREE.Clock();
  }

  async boot() {
    this.sound = new SoundEngine();
    this.radio = new SarcasticRadio(this.sound);

    this.ui = new UIManager({
      onUiClick: () => {
        this.sound.unlock();
        this.radio.unlock();
        this.sound.playUiClick();
      },
      onStartLevel: (levelId) => this.startLevel(levelId, 'normal'),
      onRestartLevel: () => this.restartCurrentLevel(true),
      onResume: () => this.resumeGame(),
      onReturnMenu: () => this.enterMainMenu(),
      onNextLevel: () => {
        const nextId = this.currentLevelMeta.id < 3 ? this.currentLevelMeta.id + 1 : null;
        if (nextId) this.startLevel(nextId, this.currentDifficulty);
        else this.enterMainMenu();
      },
      onApplySettings: (s) => this._applySettings(s)
    });

    this._bindHardModeUI();

    this.ui.setLoadingProgress(10, 'Cargando paquete de 11 texturas y calculando relieve PBR...');
    this.textureBank = new TextureBank(this.renderer);
    await this.textureBank.loadAll((pct, msg) => {
      this.ui.setLoadingProgress(10 + Math.round(pct * 0.75), msg);
    });

    this.ui.setLoadingProgress(90, 'Compilando shaders de hora dorada, PMREM y rayos crepusculares...');
    this.pipeline = new GoldenHourPipeline(this.renderer, this.scene, this.camera);
    this.pipeline.applySkyEnvironment(this.textureBank.textures.skybox);

    this.irene = new IreneCharacter(
      this.scene,
      this.renderer,
      this.textureBank,
      this.sound,
      (msg, type) => this.devConsole?.print(msg, type)
    );
    this.physics = new SourcePhysicsController(this.sound);
    this.levelManager = new LevelManager(this.scene, this.textureBank, this.pipeline.sunPosition);

    this.devConsole = new DevConsole({
      physics: this.physics,
      irene: this.irene,
      pipeline: this.pipeline,
      ui: this.ui,
      radio: this.radio,
      loadLevel: (lvl) => this.startLevel(lvl, this.currentDifficulty),
      setTimeScale: (ts) => {
        this.timeScale = ts;
      },
      onToggle: (opened) => {
        if (!opened && this.state === 'playing') {
          this._requestPointerLock();
        }
      }
    });

    const { loaded, fallback } = this.textureBank.loadReport;
    this.devConsole.print(`[TEX] ${loaded.length}/11 texturas externas cargadas correctamente.`, 'ok');
    if (fallback.length > 0) {
      this.devConsole.print(`[TEX] No encontradas en assets/textures/: ${fallback.join(', ')}`, 'warn');
    }

    this._bindPhysicsCallbacks();
    this._bindInputListeners();
    this._applySettings(this.ui.settings);

    this.ui.setLoadingProgress(100, 'Listo.');
    setTimeout(() => {
      this.enterMainMenu();
      this._animate();
    }, 220);
  }

  _loadHardRecords() {
    try {
      return JSON.parse(localStorage.getItem(HARD_STORAGE_KEY)) || {};
    } catch {
      return {};
    }
  }

  _saveHardRecords(records) {
    try {
      localStorage.setItem(HARD_STORAGE_KEY, JSON.stringify(records));
    } catch {}
  }

  _formatTime(sec) {
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    const mm = String(mins).padStart(2, '0');
    const ss = rem < 10 ? `0${rem.toFixed(2)}` : rem.toFixed(2);
    return `${mm}:${ss}`;
  }

  _refreshHardCards() {
    const records = this._loadHardRecords();
    for (const base of LEVELS_META) {
      const rec = records[base.id];
      const pbEl = document.getElementById(`hard-pb-${base.id}`);
      const relEl = document.getElementById(`hard-rel-${base.id}`);
      const medEl = document.getElementById(`hard-med-${base.id}`);

      if (pbEl) pbEl.textContent = rec?.bestTime ? this._formatTime(rec.bestTime) : '--:--.--';
      if (relEl) relEl.textContent = `${rec?.bestRelics || 0}/${base.totalRelics}`;
      if (medEl) medEl.textContent = rec?.bestRank || '—';
    }
  }

  _bindHardModeUI() {
    this._refreshHardCards();

    document.querySelectorAll('.hard-level-card').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopImmediatePropagation();
        this.sound.unlock();
        this.radio.unlock();
        this.sound.playUiClick();
        const levelId = Number(btn.dataset.level) || 1;
        this.startLevel(levelId, 'hard');
      }, true);
    });

    const btnPlay = document.getElementById('btn-play');
    if (btnPlay) {
      btnPlay.addEventListener('click', () => this._refreshHardCards());
    }
  }

  _applySettings(s) {
    this.camera.fov = s.fov;
    this.camera.updateProjectionMatrix();
    this.pipeline.setQuality(s.quality, this.textureBank);
    this.sound.setVolumes({
      master: s.volMaster / 100,
      sfx: s.volSfx / 100,
      amb: s.volAmb / 100
    });
  }

  _bindPhysicsCallbacks() {
    this.physics.onBhopPulse = () => {
      this.ui.triggerBhopRingPulse();
    };

    this.physics.onRelicCollected = () => {
      this.relicsCollected++;
      this.sound.playRelicPickup(this.relicsCollected);
      this.ui.updateRelicsHud(this.relicsCollected, this.currentLevelMeta.totalRelics);

      if (this.relicsCollected === this.currentLevelMeta.totalRelics) {
        if (this.currentDifficulty === 'hard') {
          this.levelManager.setPortalLocked(false);
          this.ui.setInteractPrompt(true, 'PORTAL DESBLOQUEADO // CORRE A LA META');
          setTimeout(() => {
            if (!this.nearValve) this.ui.setInteractPrompt(false);
          }, 2600);
          this.radio.speakCategory('hardPortalOpen', true);
        } else if (this.currentLevelMeta.id === 1) {
          this.radio.speakCategory('relicsAll', true);
        }
      }
    };

    this.physics.onPlayerFall = () => {
      this.fallsCount++;
      this.sound.playIreneHurt('fall');
      this.ui.triggerScreenFlash('amber');
      this.radio.speakCategory(this.currentDifficulty === 'hard' ? 'hardFall' : 'fall');
      this._respawnKeepRun();
    };

    this.physics.onPlayerHit = () => {
      this.fallsCount++;
      this.sound.playIreneHurt('hit');
      this.ui.triggerScreenFlash('amber');
      this.radio.speakCategory('hit');
    };

    this.physics.onNearValve = (isNear) => {
      this.nearValve = isNear;
      this.ui.setInteractPrompt(isNear, 'Pulsa [F] para girar la válvula roja');
    };

    this.physics.onLevelComplete = () => {
      if (this.state !== 'playing') return;
      if (this.levelManager.currentData?.portalLocked) return;
      this._completeCurrentLevel();
    };
  }

  _bindInputListeners() {
    window.addEventListener('resize', () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
      this.pipeline.onResize(w, h);
      this.irene.onResize(w, h);
    });

    this.canvas.addEventListener('mousedown', () => {
      this.sound.unlock();
      this.radio.unlock();
      if (this.state === 'playing' && !this.devConsole.isOpen && !document.pointerLockElement) {
        this._requestPointerLock();
      }
    });

    document.addEventListener('mousemove', (e) => {
      if (this.state !== 'playing' || this.devConsole.isOpen) return;
      if (document.pointerLockElement === this.canvas) {
        this.lookDelta.x += e.movementX;
        this.lookDelta.y += e.movementY;
        this.physics.applyMouseLook(e.movementX, e.movementY, this.ui.settings.sensitivity);
      }
    });

    window.addEventListener(
      'wheel',
      (e) => {
        if (this.state === 'playing' && !this.devConsole.isOpen) {
          e.preventDefault();
          if (e.deltaY > 0) {
            this.physics.requestJump();
          }
        }
      },
      { passive: false }
    );

    window.addEventListener('keydown', (e) => {
      if (e.key === 'F1' || e.key === '`' || e.key === '~' || e.key === '°') {
        e.preventDefault();
        this.devConsole.toggle();
        return;
      }

      if (this.devConsole.isOpen) return;

      if (this.state === 'results') {
        if (e.key === 'Enter') {
          e.preventDefault();
          const nextId = this.currentLevelMeta.id < 3 ? this.currentLevelMeta.id + 1 : null;
          if (nextId) this.startLevel(nextId, this.currentDifficulty);
          else this.enterMainMenu();
        } else if (e.code === 'KeyR') {
          e.preventDefault();
          this.restartCurrentLevel(true);
        } else if (e.key === 'Escape') {
          e.preventDefault();
          this.enterMainMenu();
        }
        return;
      }

      if (e.key === 'Escape' || e.code === 'KeyP') {
        if (this.state === 'playing') {
          e.preventDefault();
          this.pauseGame();
          return;
        } else if (this.state === 'paused') {
          e.preventDefault();
          this.resumeGame();
          return;
        }
      }

      if (this.state !== 'playing') return;

      switch (e.code) {
        case 'KeyW':
        case 'ArrowUp':
          this.physics.keys.forward = true;
          break;
        case 'KeyS':
        case 'ArrowDown':
          this.physics.keys.backward = true;
          break;
        case 'KeyA':
        case 'ArrowLeft':
          this.physics.keys.left = true;
          break;
        case 'KeyD':
        case 'ArrowRight':
          this.physics.keys.right = true;
          break;
        case 'Space':
          e.preventDefault();
          this.physics.requestJump();
          break;
        case 'ControlLeft':
        case 'ControlRight':
        case 'KeyC':
          this.physics.keys.crouch = true;
          break;
        case 'KeyR':
          e.preventDefault();
          this.restartCurrentLevel(true);
          break;
        case 'KeyF':
          e.preventDefault();
          if (this.nearValve && this.levelManager.currentData?.valve) {
            const v = this.levelManager.currentData.valve;
            if (!e.repeat && !v.activated) {
              v.activated = true;
              v.spinTimer = 2.4;
              this.ui.setInteractPrompt(false);
              this.sound.playRelicPickup(3);
              this.devConsole.print(
                '[EASTER EGG] Válvula roja antigua activada en La Granja del Observatorio.',
                'ok'
              );
              this.radio.speakCategory('valve', true);
            }
          } else {
            this.irene.triggerKnifeInspect(e.repeat);
          }
          break;
      }
    });

    window.addEventListener('keyup', (e) => {
      switch (e.code) {
        case 'KeyW':
        case 'ArrowUp':
          this.physics.keys.forward = false;
          break;
        case 'KeyS':
        case 'ArrowDown':
          this.physics.keys.backward = false;
          break;
        case 'KeyA':
        case 'ArrowLeft':
          this.physics.keys.left = false;
          break;
        case 'KeyD':
        case 'ArrowRight':
          this.physics.keys.right = false;
          break;
        case 'ControlLeft':
        case 'ControlRight':
        case 'KeyC':
          this.physics.keys.crouch = false;
          break;
        case 'KeyF':
          this.irene.releaseKnifeInspect();
          break;
      }
    });
  }

  _requestPointerLock() {
    if (!this.canvas.requestPointerLock) return;
    try {
      const res = this.canvas.requestPointerLock();
      if (res && typeof res.catch === 'function') {
        res.catch(() => {});
      }
    } catch {}
  }

  enterMainMenu() {
    this.state = 'menu';
    this.radio.setInMenu();
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }
    this.ui.setHudVisible(false);
    this.ui.showScreen('main');
    this._refreshHardCards();

    this.levelManager.loadLevel(1, 'normal');
    this.physics.resetToSpawn(new THREE.Vector3(0, 1.05, -4), 0.35);
    this.irene.setThirdPerson(true);
  }

  startLevel(levelId, difficulty = 'normal') {
    this.sound.unlock();
    this.radio.unlock();
    this.currentDifficulty = difficulty;
    this.currentLevelMeta = getLevelMeta(levelId, difficulty);
    this.levelManager.loadLevel(this.currentLevelMeta.id, difficulty);

    this.devConsole.resetDevFlag();
    this.irene.setThirdPerson(false);
    this.restartCurrentLevel(false);

    this.radio.startMatch(this.currentLevelMeta.id, difficulty);
  }

  restartCurrentLevel(withFlash = true) {
    const data = this.levelManager.currentData;
    if (!data) return;

    this.levelManager.resetDynamicEntities();
    this.physics.resetToSpawn(data.spawnPos, data.spawnYaw);
    this.physics.clearInputs();
    this.radio.onLevelRestart(this.currentLevelMeta.id, this.currentDifficulty);

    if (this.devConsole.devModeActive) {
      this.devConsole.resetDevFlag();
    }

    this.runElapsed = 0;
    this.runStarted = false;
    this.relicsCollected = 0;
    this.fallsCount = 0;
    this.nearValve = false;

    this.state = 'playing';
    this.ui.showScreen(null);
    this.ui.setHudVisible(true);
    this.ui.setInteractPrompt(false);
    this.ui.setupLevelHud(this.currentLevelMeta);

    if (this.currentDifficulty === 'hard') {
      const titleEl = document.getElementById('hud-level-title');
      if (titleEl) {
        titleEl.textContent = `${this.currentLevelMeta.code} [DIFÍCIL] // ${LEVELS_META[this.currentLevelMeta.id - 1].name}`;
      }
      this.ui.setInteractPrompt(true, `PORTAL SELLADO // RECOGE LAS ${this.currentLevelMeta.totalRelics} RELIQUIAS`);
      setTimeout(() => {
        if (!this.nearValve && this.state === 'playing') this.ui.setInteractPrompt(false);
      }, 3200);
    }

    if (withFlash) {
      this.ui.triggerScreenFlash('reset');
    }
    this.irene.triggerQuickDraw();
    this._requestPointerLock();
  }

  _respawnKeepRun() {
    const data = this.levelManager.currentData;
    if (!data) return;
    this.physics.resetToSpawn(data.spawnPos, data.spawnYaw);
  }

  pauseGame() {
    this.state = 'paused';
    this.physics.clearInputs();
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }
    this.ui.showScreen('pause');
  }

  resumeGame() {
    this.state = 'playing';
    this.ui.showScreen(null);
    this._requestPointerLock();
  }

  _completeCurrentLevel() {
    this.state = 'results';
    this.physics.clearInputs();
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }

    this.irene.setThirdPerson(true);

    if (this.currentDifficulty === 'hard') {
      const normalSnapshot = localStorage.getItem('speedrun_ruinas_records_v1');
      const medal = this.ui.showLevelResults({
        levelMeta: this.currentLevelMeta,
        elapsed: this.runElapsed,
        relicsCollected: this.relicsCollected,
        fallsCount: this.fallsCount,
        devModeUsed: this.devConsole.devModeActive
      });

      if (normalSnapshot !== null) {
        localStorage.setItem('speedrun_ruinas_records_v1', normalSnapshot);
      } else {
        localStorage.removeItem('speedrun_ruinas_records_v1');
      }

      const hardRecords = this._loadHardRecords();
      const prev = hardRecords[this.currentLevelMeta.id] || {};
      const isNewPb = !this.devConsole.devModeActive && (!prev.bestTime || this.runElapsed < prev.bestTime);

      if (!this.devConsole.devModeActive) {
        const rankOrder = { S: 4, A: 3, B: 2, C: 1 };
        const bestRank =
          (rankOrder[medal.rank] || 0) >= (rankOrder[prev.bestRank] || 0)
            ? medal.rank
            : prev.bestRank;

        hardRecords[this.currentLevelMeta.id] = {
          bestTime: isNewPb ? this.runElapsed : prev.bestTime,
          bestRelics: Math.max(this.relicsCollected, prev.bestRelics || 0),
          bestRank
        };
        this._saveHardRecords(hardRecords);
      }

      const pbEl = document.getElementById('res-pb');
      const bannerEl = document.getElementById('res-new-record');
      const finalBest = hardRecords[this.currentLevelMeta.id]?.bestTime;
      if (pbEl && finalBest) pbEl.textContent = this._formatTime(finalBest);
      if (bannerEl) bannerEl.classList.toggle('hidden', !isNewPb);

      this._refreshHardCards();

      if (medal.rank === 'S' || medal.rank === 'A') {
        this.radio.speakCategory('fast', true);
      } else {
        this.radio.speakCategory('overtime', true);
      }
      return;
    }

    const medal = this.ui.showLevelResults({
      levelMeta: this.currentLevelMeta,
      elapsed: this.runElapsed,
      relicsCollected: this.relicsCollected,
      fallsCount: this.fallsCount,
      devModeUsed: this.devConsole.devModeActive
    });

    if (medal.rank === 'S' || medal.rank === 'A') {
      this.radio.speakCategory('fast', true);
    } else {
      this.radio.speakCategory('overtime', true);
    }
  }

  _updateCamera(elapsedTime) {
    if (this.state === 'menu') {
      const p = this.physics.position;
      const angle = 0.45 + Math.sin(elapsedTime * 0.22) * 0.35;
      this.camera.position.set(
        p.x + Math.sin(angle) * 3.6,
        p.y + 1.65,
        p.z + Math.cos(angle) * 3.6
      );
      this.camera.lookAt(p.x - 0.6, p.y + 1.25, p.z - 2.0);
      return;
    }

    if (this.state === 'results') {
      const p = this.physics.position;
      const orbit = elapsedTime * 0.65;
      this.camera.position.set(
        p.x + Math.sin(orbit) * 3.4,
        p.y + 1.75,
        p.z + Math.cos(orbit) * 3.4
      );
      this.camera.lookAt(p.x, p.y + 1.2, p.z);
      return;
    }

    if (this.irene.isThirdPerson) {
      const p = this.physics.position;
      const headPivot = new THREE.Vector3(p.x, p.y + 1.48, p.z);

      const forward = new THREE.Vector3(
        -Math.sin(this.physics.yaw) * Math.cos(this.physics.pitch),
        Math.sin(this.physics.pitch),
        -Math.cos(this.physics.yaw) * Math.cos(this.physics.pitch)
      );
      const right = new THREE.Vector3(Math.cos(this.physics.yaw), 0, -Math.sin(this.physics.yaw));

      const desiredOffset = new THREE.Vector3()
        .addScaledVector(forward, -3.1)
        .addScaledVector(right, 0.58)
        .add(new THREE.Vector3(0, 0.25, 0));

      const dist = desiredOffset.length();
      const dir = desiredOffset.clone().normalize();

      this.raycaster.set(headPivot, dir);
      this.raycaster.far = dist;
      const hits = this.raycaster.intersectObjects(this.levelManager.levelRoot.children, true);
      const safeDist = hits.length > 0 ? Math.max(0.65, hits[0].distance - 0.25) : dist;

      this.camera.position.copy(headPivot).addScaledVector(dir, safeDist);
      const lookTarget = headPivot.clone().addScaledVector(forward, 12).addScaledVector(right, 0.35);
      this.camera.lookAt(lookTarget);
      this.camera.rotation.z = this.physics.roll * 0.6;
    } else {
      this.camera.position.set(
        this.physics.position.x,
        this.physics.position.y + this.physics.eyeHeight,
        this.physics.position.z
      );
      this.camera.rotation.y = this.physics.yaw;
      this.camera.rotation.x = this.physics.pitch;
      this.camera.rotation.z = this.physics.roll;
    }
  }

  _animate() {
    requestAnimationFrame(() => this._animate());

    const rawDt = Math.min(this.clock.getDelta(), 0.05);
    const elapsedTime = this.clock.elapsedTime;

    this.fpsFrames++;
    this.fpsAccum += rawDt;
    if (this.fpsAccum >= 0.4) {
      this.currentFps = this.fpsFrames / this.fpsAccum;
      this.fpsFrames = 0;
      this.fpsAccum = 0;
    }

    const subtitleEl = this.radio?.subtitleBox;
    const radioSpeaking =
      ('speechSynthesis' in window && window.speechSynthesis.speaking) ||
      Boolean(subtitleEl && !subtitleEl.classList.contains('hidden'));

    if (this.state === 'playing' && !this.devConsole.isOpen) {
      const scaledDt = rawDt * this.timeScale;

      if (!this.runStarted && this.physics.hasMovementInput()) {
        this.runStarted = true;
      }
      if (this.runStarted) {
        this.runElapsed += scaledDt;
      }

      this.physics.step(scaledDt, this.levelManager.currentData, this.ui.settings.cameraRoll);

      if (this.currentDifficulty === 'hard' && this.runStarted && !this.physics.grounded && !this.physics.isSurfing) {
        const windGust = Math.sin(elapsedTime * 1.45) * 2.15;
        this.physics.velocity.x += windGust * scaledDt;
      }

      this.levelManager.update(scaledDt, elapsedTime, this.physics.position, radioSpeaking);

      const speedUnits = this.physics.getSpeedUnits();
      const baseUnits = this.physics.getBaseSpeedUnits();
      const liveScore = this.ui.computeLiveScore(
        this.runElapsed,
        this.currentLevelMeta.targetTime,
        this.relicsCollected,
        this.currentLevelMeta.totalRelics,
        this.fallsCount
      );

      this.ui.updateRunHud(
        this.runElapsed,
        this.currentLevelMeta.targetTime,
        speedUnits,
        baseUnits,
        this.physics.isSurfing,
        liveScore.total
      );
      this.ui.updateTelemetry(this.currentFps, this.physics);
    } else {
      this.levelManager.update(rawDt, elapsedTime, this.physics.position, radioSpeaking);
    }

    this._updateCamera(elapsedTime);

    this.irene.update(
      rawDt,
      elapsedTime,
      {
        position: this.physics.position,
        yaw: this.physics.yaw,
        pitch: this.physics.pitch,
        roll: this.physics.roll,
        speed: this.physics.getSpeedUnits() / 32,
        grounded: this.physics.grounded,
        isSurfing: this.physics.isSurfing,
        isCrouching: this.physics.isCrouching,
        isMenuShowcase: this.state === 'menu'
      },
      this.lookDelta
    );
    this.lookDelta.x = 0;
    this.lookDelta.y = 0;

    const speedRatio = Math.max(0, (this.physics.getSpeedUnits() - 375) / 175);
    this.pipeline.update(elapsedTime, this.physics.position, this.state === 'playing' ? speedRatio : 0);

    this.renderer.clear();
    this.pipeline.render();
    if (this.state === 'playing' || this.state === 'paused') {
      this.irene.renderViewmodel();
    }
  }
}

window.addEventListener('DOMContentLoaded', () => {
  const game = new SpeedrunRuinasGame();
  game.boot();
});