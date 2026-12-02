const RADIO_LINES = {
  level1: [
    'Hola... [PAUSA] hace mucho que no veía un humano por aquí. [PAUSA] Los últimos murieron hace bastante tiempo, [PAUSA] la mayoría por subestimar la gravedad... [RISA] aunque admito que algunos fueron bastante creativos al caer. [PAUSA] En fin, bienvenida a los acueductos del trigal. [PAUSA] Veamos cuánto tardas en unirte a las estadísticas. [RISA]'
  ],
  level2: [
    'Bienvenida a La Granja del Observatorio. [PAUSA] He calibrado los propulsores y los puentes de luz con un margen de error mínimo. [PAUSA] Para tus reflejos, eso equivale prácticamente a imposible. [RISA] Un dato curioso: el noventa por ciento de los sujetos de prueba confunden volar con caer con estilo. [PAUSA] Demuéstrame en qué grupo estás.'
  ],
  level3: [
    'Has llegado al Cañón de las Espigas. [PAUSA] Impresionante... teniendo en cuenta tus estadísticas anteriores. [RISA] Aquí las rampas son inclinadas y los péndulos no tienen botón de pausa. [PAUSA] Recuerda: la física no tiene sentido del humor, pero yo sí, y pienso grabar cada segundo.'
  ],

  hardIntro: [
    'Modo difícil activado. [PAUSA] Los puentes no se regeneran, el viento te empujará al vacío y el portal exige todas las reliquias. [RISA] Admiro tu exceso de confianza.'
  ],

  hardFall: [
    'En modo difícil no hay segundas oportunidades para los puentes, [PAUSA] y tampoco para tu dignidad. [RISA]',
    'El viento cruzado ni siquiera tuvo que esforzarse. [PAUSA] Caíste tú sola. [RISA]',
    'Quizá el modo normal era más adecuado para tus reflejos actuales. [PAUSA] Solo es una sugerencia.'
  ],

  hardPortalOpen: [
    'Todas las reliquias recolectadas. [PAUSA] El sello del portal se ha abierto. [PAUSA] Intenta no caerte justo antes de cruzarlo. [RISA]'
  ],

  relicsAll: [
    'Vaya, recogiste todos los pedazos. [PAUSA] Al menos eres buena recolectando chatarra brillante. [RISA]'
  ],

  fall: [
    'Fascinante. [PAUSA] Otro intento exitoso de comprobar que la gravedad sigue funcionando. [RISA]',
    '¿Sabes qué tienen en común un ladrillo y tu trayectoria ahora mismo? [PAUSA] Exacto: ninguno sabe planear. [RISA]',
    'Nota mental: [PAUSA] el suelo sigue siendo duro, aunque insistas en comprobarlo con la cara.',
    'Si esto fuera una prueba de caída libre, [PAUSA] ya tendrías medalla de oro y patrocinadores. [RISA]',
    'Tranquila, nadie estaba mirando. [PAUSA] Excepto yo. [RISA] Y acabo de guardarlo en la carpeta de mejores momentos.',
    'Te recuerdo que el objetivo es llegar al portal, [PAUSA] no hacer arqueología en el fondo del barranco.',
    'Dicen que de los errores se aprende. [PAUSA] A este ritmo vas a salir de aquí con un doctorado. [RISA]'
  ],

  hit: [
    'Ese péndulo llevaba moviéndose al mismo ritmo desde hace siglos. [PAUSA] No debería haber sido una sorpresa. [RISA]',
    'Excelente técnica de bloqueo facial contra acero oxidado. [PAUSA] Muy vanguardista.',
    'Un paso a la izquierda habría bastado. [PAUSA] Pero supongo que así es más dramático. [RISA]'
  ],

  overtime: [
    'Has cruzado la meta. [PAUSA] Técnicamente cuenta como victoria, aunque un caracol con mochila habría hecho mejor marca. [RISA]',
    'Prueba completada. [PAUSA] El cronómetro casi se queda dormido esperándote, pero lo lograste.'
  ],

  fast: [
    'Vaya... [PAUSA] eso fue aceptable. Casi pareció que sabías lo que hacías.',
    'Interesante. [PAUSA] Has superado mis expectativas, que tampoco eran muy altas. [RISA]'
  ],

  valve: [
    'Esa válvula lleva oxidada desde la vieja era. [PAUSA] Girarla no te dará mejor tiempo, pero admiro tu curiosidad. [RISA]'
  ]
};

const CATEGORY_CHANCE = {
  fall: 0.20,
  hardFall: 0.25,
  hit: 0.25,
  overtime: 0.85,
  fast: 0.90,
  valve: 1.0,
  relicsAll: 1.0,
  hardPortalOpen: 1.0
};

export class SarcasticRadio {
  constructor(soundEngine) {
    this.sound = soundEngine;
    this.selectedVoice = null;
    this.voiceLabel = 'Voz por defecto';
    this.hideTimer = null;
    this.stepTimer = null;
    this.startGuardTimer = null;
    this.lastSpokenTimestamp = -Infinity;
    this.speechSessionId = 0;
    this._activeUtterance = null;
    this._unlocked = false;
    this._pendingRawText = null;

    this.currentLevelId = 1;
    this.currentDifficulty = 'normal';
    this.inMatch = false;
    this.playedLevelIntros = new Set();
    this.playedLines = new Set();
    this.availableLinesByCategory = {};
    this.lastLineByCategory = {};

    this._ensureSubtitleHud();
    this._initVoiceSelection();
    this._bindAutoUnlock();

    window.testRadio = () => {
      const synth = window.speechSynthesis;
      const voices = synth ? synth.getVoices() : [];
      console.info('[RADIO DIAG]', {
        supported: Boolean(synth),
        unlocked: this._unlocked,
        voicesCount: voices.length,
        selectedVoice: this.voiceLabel,
        speaking: synth?.speaking,
        pending: synth?.pending,
        paused: synth?.paused
      });
      this.unlock();
      this.say('Prueba de radio. [PAUSA] Si escuchas esto, [PAUSA] el sistema funciona. [RISA]');
    };
  }

  startMatch(levelId = 1, difficulty = 'normal') {
    this.currentLevelId = levelId;
    this.currentDifficulty = difficulty;
    this.inMatch = true;

    if (difficulty === 'hard' && !this.playedLevelIntros.has('hardIntro')) {
      this.playedLevelIntros.add('hardIntro');
      this.speakCategory('hardIntro', true);
      return;
    }

    const introKey = `level${levelId}`;
    if (RADIO_LINES[introKey]) {
      this.speakCategory(introKey);
    }
  }

  onLevelRestart(levelId = this.currentLevelId, difficulty = this.currentDifficulty) {
    this.currentLevelId = levelId;
    this.currentDifficulty = difficulty;
    this.inMatch = true;
    this.stop();
  }

  setInMenu() {
    this.inMatch = false;
    this.stop();
  }

  _bindAutoUnlock() {
    const onFirstGesture = () => {
      this.unlock();
      window.removeEventListener('pointerdown', onFirstGesture, true);
      window.removeEventListener('keydown', onFirstGesture, true);
      window.removeEventListener('touchstart', onFirstGesture, true);
    };

    window.addEventListener('pointerdown', onFirstGesture, true);
    window.addEventListener('keydown', onFirstGesture, true);
    window.addEventListener('touchstart', onFirstGesture, true);
  }

  _ensureSubtitleHud() {
    this.subtitleBox = document.getElementById('radio-subtitle');
    this.subtitleText = document.getElementById('radio-text');

    if (!this.subtitleBox) {
      const box = document.createElement('div');
      box.id = 'radio-subtitle';
      box.className = 'hidden';
      box.style.cssText =
        'position:fixed;bottom:14%;left:50%;transform:translateX(-50%);max-width:680px;width:88%;' +
        'background:rgba(34,40,30,0.92);border:1px solid rgba(164,179,152,0.55);border-left:4px solid #C4B550;' +
        'padding:12px 18px;border-radius:2px;color:#D8DED3;font-family:monospace;font-size:14px;' +
        'line-height:1.45;z-index:9999;pointer-events:none;box-shadow:0 8px 24px rgba(0,0,0,0.6);';
      box.innerHTML =
        '<div style="color:#E4D678;font-size:11px;letter-spacing:1.5px;margin-bottom:4px;">[RADIO // CANAL ENCRIPTADO]</div>' +
        '<div id="radio-text"></div>';
      document.body.appendChild(box);
      this.subtitleBox = box;
      this.subtitleText = box.querySelector('#radio-text');
    }
  }

  _pickVoice() {
    if (!('speechSynthesis' in window)) return;
    const voices = window.speechSynthesis.getVoices();
    if (!voices || voices.length === 0) return;

    const norm = (s) =>
      s
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');

    const spanish = voices.filter((v) => v.lang.toLowerCase().startsWith('es'));
    const localSpanish = spanish.filter((v) => v.localService);
    const pool = localSpanish.length > 0 ? localSpanish : spanish;

    const gladosNames = ['helena', 'sabina', 'paulina', 'monica', 'laura', 'elena', 'google espanol'];

    const match =
      pool.find((v) => gladosNames.some((n) => norm(v.name).includes(n))) ||
      pool[0] ||
      voices.find((v) => v.default) ||
      voices[0] ||
      null;

    if (match) {
      this.selectedVoice = match;
      this.voiceLabel = `${match.name} (${match.lang})`;
    }
  }

  _initVoiceSelection() {
    if (!('speechSynthesis' in window)) return;
    this._pickVoice();
    window.speechSynthesis.addEventListener?.('voiceschanged', () => this._pickVoice());
  }

  unlock() {
    if (!('speechSynthesis' in window)) return;
    const synth = window.speechSynthesis;

    try {
      this._pickVoice();
      synth.resume();

      const queued = this._pendingRawText;
      this._pendingRawText = null;

      if (!this._unlocked) {
        this._unlocked = true;
        if (!queued && !synth.speaking && !synth.pending) {
          const primer = new SpeechSynthesisUtterance('');
          primer.volume = 0;
          synth.speak(primer);
        }
      }

      if (queued && this.inMatch) {
        setTimeout(() => this.say(queued), 60);
      }
    } catch {}
  }

  _pickNextLine(category, pool) {
    const unseen = pool.filter((line) => !this.playedLines.has(line));
    if (unseen.length === 0) return null;

    if (!this.availableLinesByCategory[category] || this.availableLinesByCategory[category].length === 0) {
      const freshBag = [...unseen];
      for (let i = freshBag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [freshBag[i], freshBag[j]] = [freshBag[j], freshBag[i]];
      }
      if (freshBag.length > 1 && freshBag[freshBag.length - 1] === this.lastLineByCategory[category]) {
        const swapIdx = Math.floor(Math.random() * (freshBag.length - 1));
        const lastIdx = freshBag.length - 1;
        [freshBag[lastIdx], freshBag[swapIdx]] = [freshBag[swapIdx], freshBag[lastIdx]];
      }
      this.availableLinesByCategory[category] = freshBag;
    }

    while (this.availableLinesByCategory[category].length > 0) {
      const candidate = this.availableLinesByCategory[category].pop();
      if (!this.playedLines.has(candidate)) {
        this.playedLines.add(candidate);
        this.lastLineByCategory[category] = candidate;
        return candidate;
      }
    }

    return null;
  }

  speakCategory(category, force = false) {
    const isLevelIntro = category === 'level1' || category === 'level2' || category === 'level3';

    if (isLevelIntro) {
      const parsedId = Number(category.replace('level', ''));
      if (!Number.isNaN(parsedId)) {
        this.currentLevelId = parsedId;
        this.inMatch = true;
      }
      if (this.playedLevelIntros.has(category)) return;
      this.playedLevelIntros.add(category);
    } else {
      if (!this.inMatch) return;
      if (category === 'relicsAll' && this.currentLevelId !== 1) return;

      if (!force) {
        const chance = CATEGORY_CHANCE[category] ?? 0.20;
        if (Math.random() > chance) return;

        const now = performance.now();
        if (now - this.lastSpokenTimestamp < 16000) return;
      }
    }

    const pool = RADIO_LINES[category];
    if (!pool || pool.length === 0) return;

    const chosen = this._pickNextLine(category, pool);
    if (!chosen) return;

    this.say(chosen);
  }

  _parseScript(rawText) {
    const cleanSubtitle = rawText
      .replace(/\s*\[PAUSA\]\s*/g, ' ')
      .replace(/\s*\[RISA\]\s*/g, ' *ja, ja* ')
      .replace(/\s{2,}/g, ' ')
      .trim();

    const tokens = rawText.split(/(\[PAUSA\]|\[RISA\])/g);
    const steps = [];

    for (const tok of tokens) {
      const t = tok.trim();
      if (!t) continue;
      if (t === '[PAUSA]') {
        steps.push({ type: 'pause', ms: 400 });
      } else if (t === '[RISA]') {
        steps.push({ type: 'chuckle' });
      } else {
        steps.push({ type: 'speech', text: t });
      }
    }

    return { cleanSubtitle, steps };
  }

  say(rawText) {
    if (!rawText) return;
    if (!this.inMatch && !rawText.startsWith('Prueba de radio.')) return;

    if (rawText.toLowerCase().includes('todos los pedazos') && this.currentLevelId !== 1) {
      return;
    }

    if (!rawText.startsWith('Prueba de radio.')) {
      this.playedLines.add(rawText);
    }

    this._ensureSubtitleHud();
    this.lastSpokenTimestamp = performance.now();
    this.speechSessionId++;
    const sessionId = this.speechSessionId;

    clearTimeout(this.hideTimer);
    clearTimeout(this.stepTimer);
    clearTimeout(this.startGuardTimer);

    const { cleanSubtitle, steps } = this._parseScript(rawText);

    this.sound?.playRadioStatic?.();

    if (this.subtitleBox && this.subtitleText) {
      this.subtitleText.textContent = cleanSubtitle;
      this.subtitleBox.classList.remove('hidden');
      this.subtitleBox.style.display = 'block';
    }

    const fallbackDuration = Math.max(6000, cleanSubtitle.length * 75);
    this.hideTimer = setTimeout(() => this._hideSubtitle(), fallbackDuration + 3000);

    if (!('speechSynthesis' in window)) return;

    if (!this.selectedVoice) {
      this._pickVoice();
    }

    if (!this._unlocked) {
      this._pendingRawText = rawText;
    }

    const synth = window.speechSynthesis;
    const isBusy = synth.speaking || synth.pending || synth.paused;

    if (isBusy) {
      try {
        synth.cancel();
      } catch {}
      this.stepTimer = setTimeout(() => {
        if (sessionId === this.speechSessionId) {
          try { synth.resume(); } catch {}
          this._runSteps(steps, sessionId, false, rawText);
        }
      }, 120);
    } else {
      try {
        synth.resume();
      } catch {}
      this._runSteps(steps, sessionId, false, rawText);
    }
  }

  _runSteps(steps, sessionId, useDefaultVoice, rawText) {
    let idx = 0;
    let startedAny = false;
    let fallbackTriggered = false;

    const triggerDefaultFallback = () => {
      if (fallbackTriggered || sessionId !== this.speechSessionId) return;
      fallbackTriggered = true;
      clearTimeout(this.startGuardTimer);
      clearTimeout(this.stepTimer);
      try {
        window.speechSynthesis.cancel();
      } catch {}
      this.stepTimer = setTimeout(() => {
        if (sessionId === this.speechSessionId) {
          try { window.speechSynthesis.resume(); } catch {}
          this._runSteps(steps, sessionId, true, rawText);
        }
      }, 120);
    };

    const next = () => {
      if (sessionId !== this.speechSessionId || fallbackTriggered) return;

      if (idx >= steps.length) {
        this._activeUtterance = null;
        window.__activeRadioUtterance = null;
        clearTimeout(this.hideTimer);
        this.hideTimer = setTimeout(() => this._hideSubtitle(), 1100);
        return;
      }

      const step = steps[idx++];

      if (step.type === 'pause') {
        this.stepTimer = setTimeout(next, step.ms);
        return;
      }

      const isChuckle = step.type === 'chuckle';
      const laughs = ['ja... ja.', 'ja, ja... ja.', 'mh... ja, ja.'];
      const textToSpeak = isChuckle
        ? laughs[Math.floor(Math.random() * laughs.length)]
        : step.text;

      const utter = new SpeechSynthesisUtterance(textToSpeak);
      this._activeUtterance = utter;
      window.__activeRadioUtterance = utter;

      if (!useDefaultVoice) {
        if (this.selectedVoice) {
          utter.voice = this.selectedVoice;
          utter.lang = this.selectedVoice.lang || 'es-ES';
        } else {
          utter.lang = 'es-ES';
        }
      }

      utter.rate = isChuckle ? 0.88 : 0.95;
      utter.pitch = isChuckle ? 1.08 : 0.88;
      utter.volume = isChuckle ? 0.85 : 1.0;

      if (!startedAny && !useDefaultVoice) {
        clearTimeout(this.startGuardTimer);
        this.startGuardTimer = setTimeout(() => {
          if (sessionId !== this.speechSessionId || startedAny || fallbackTriggered) return;
          if (window.speechSynthesis.speaking) {
            startedAny = true;
            this._pendingRawText = null;
            return;
          }
          if (!this._unlocked) {
            this._pendingRawText = rawText;
            return;
          }
          console.warn('[RADIO] Voz seleccionada no respondió, cambiando a voz por defecto del sistema...');
          triggerDefaultFallback();
        }, 1500);
      }

      utter.onstart = () => {
        if (sessionId !== this.speechSessionId) return;
        startedAny = true;
        this._unlocked = true;
        this._pendingRawText = null;
        clearTimeout(this.startGuardTimer);
      };

      utter.onend = () => {
        if (sessionId !== this.speechSessionId || fallbackTriggered) return;
        this.stepTimer = setTimeout(next, isChuckle ? 200 : 40);
      };

      utter.onerror = (e) => {
        if (sessionId !== this.speechSessionId || fallbackTriggered) return;
        if (e?.error === 'canceled' || e?.error === 'interrupted') return;

        console.warn('[RADIO] Error de síntesis:', e?.error);

        if (e?.error === 'not-allowed') {
          this._pendingRawText = rawText;
          return;
        }

        if (!startedAny && !useDefaultVoice) {
          triggerDefaultFallback();
        } else {
          this.stepTimer = setTimeout(next, 40);
        }
      };

      try {
        window.speechSynthesis.resume();
        window.speechSynthesis.speak(utter);
      } catch (err) {
        console.warn('[RADIO] Excepción al hablar:', err);
      }
    };

    next();
  }

  _hideSubtitle() {
    if (this.subtitleBox) {
      this.subtitleBox.classList.add('hidden');
      this.subtitleBox.style.display = '';
    }
  }

  stop() {
    this.speechSessionId++;
    this._pendingRawText = null;
    clearTimeout(this.hideTimer);
    clearTimeout(this.stepTimer);
    clearTimeout(this.startGuardTimer);

    if ('speechSynthesis' in window) {
      try {
        if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
          window.speechSynthesis.cancel();
        }
      } catch {}
    }
    this._hideSubtitle();
  }
}