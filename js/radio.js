const RADIO_LINES = {
  level1: [
    'Oh, mira quién sigue de pie. Intenta no tropezar con tus propias botas antes del primer acueducto, Irene.',
    'Qué silencio tan encantador el tuyo. Casi compensa tu terrible sentido del equilibrio. Casi.'
  ],
  level2: [
    'Placas de impulso y puentes de luz ámbar. Las leyes de la física ya te odian, no les des más motivos.',
    'La Granja del Observatorio. Si ves una válvula vieja por ahí, ni se te ocurra tocarla... o hazlo, total ya vas tarde.'
  ],
  level3: [
    'Rampas de concreto sobre un cañón sin fondo y péndulos oxidados. Si te caes, prometo fingir que me importa.',
    'Último tramo, corredora silenciosa. Veamos si sabes deslizar o si solo sabes rodar cuesta abajo.'
  ],
  fall: [
    'Impresionante... si tu objetivo era besar el trigo.',
    'Gravedad: uno. Irene: cero. Como de costumbre.',
    '¿Eso fue un salto o un tropiezo con estilo? Porque pareció lo segundo.',
    'El suelo está arriba, por si se te había olvidado.'
  ],
  hit: [
    'Ese péndulo pesa tres toneladas y aun así tuvo más reflejos que tú.',
    '¡Clang! Qué sonido tan limpio hace tu cabeza contra el acero oxidado.',
    'Esquivar suele funcionar mejor que detener vigas con la cara.'
  ],
  overtime: [
    'El reloj acaba de humillarte. Un caracol con asma habría llegado antes.',
    'Qué paseo más turístico te diste. Lástima que esto sea un speedrun.'
  ],
  fast: [
    'Vaya... no te rompiste nada y hasta fuiste rápida. Debe ser un error en mis sensores.',
    'Aceptable. Supongo que hoy no tendré que mandar a recoger tus piezas.'
  ],
  valve: [
    'Te dije que no la tocaras. Felicidades, acabas de liberar vapor del siglo pasado. ¿Contenta?'
  ]
};

export class SarcasticRadio {
  constructor(soundEngine) {
    this.soundEngine = soundEngine;
    this.subtitleBox = document.getElementById('radio-subtitle');
    this.subtitleText = document.getElementById('radio-text');

    this.femaleSpanishVoice = null;
    this.hideTimeout = null;
    this.lastEventTime = 0;

    if ('speechSynthesis' in window) {
      this._pickVoice();
      window.speechSynthesis.onvoiceschanged = () => this._pickVoice();
    }
  }

  _pickVoice() {
    const voices = window.speechSynthesis.getVoices();
    if (!voices.length) return;

    const esVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('es'));
    const femaleHints = ['monica', 'paulina', 'sabina', 'helena', 'laura', 'lucia', 'female', 'mujer', 'google español'];

    this.femaleSpanishVoice =
      esVoices.find((v) => femaleHints.some((hint) => v.name.toLowerCase().includes(hint))) ||
      esVoices[0] ||
      voices[0];
  }

  _playRadioFx(isEnd = false) {
    const ctx = this.soundEngine?.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;

    // Estática corta de transmisión
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = isEnd ? 'sine' : 'sawtooth';
    osc.frequency.setValueAtTime(isEnd ? 1320 : 190, now);
    if (isEnd) {
      osc.frequency.setValueAtTime(1760, now + 0.045);
    }

    gain.gain.setValueAtTime(0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

    osc.connect(gain);
    gain.connect(this.soundEngine.ambGain);
    osc.start(now);
    osc.stop(now + 0.095);
  }

  speakCategory(category, force = false) {
    const pool = RADIO_LINES[category];
    if (!pool || !pool.length) return;

    const now = performance.now();
    if (!force && now - this.lastEventTime < 3800) return;
    this.lastEventTime = now;

    const line = pool[Math.floor(Math.random() * pool.length)];
    this.say(line);
  }

  say(text) {
    clearTimeout(this.hideTimeout);
    this.soundEngine?.unlock();
    this._playRadioFx(false);

    if (this.subtitleBox && this.subtitleText) {
      this.subtitleText.textContent = `«${text}»`;
      this.subtitleBox.classList.remove('hidden');
    }

    const fallbackDuration = Math.max(3600, text.length * 62);

    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'es-ES';
      if (this.femaleSpanishVoice) utter.voice = this.femaleSpanishVoice;

      // Cadencia robótica femenina fría y sarcástica
      utter.pitch = 1.24;
      utter.rate = 1.06;
      utter.volume = Math.min(1, (this.soundEngine?.volumes.master ?? 0.85) * (this.soundEngine?.volumes.amb ?? 0.8));

      utter.onend = () => {
        this._playRadioFx(true);
        this.hideTimeout = setTimeout(() => this.hide(), 2200);
      };
      utter.onerror = () => {
        this.hideTimeout = setTimeout(() => this.hide(), fallbackDuration);
      };

      window.speechSynthesis.speak(utter);
    } else {
      this.hideTimeout = setTimeout(() => this.hide(), fallbackDuration);
    }
  }

  hide() {
    clearTimeout(this.hideTimeout);
    if (this.subtitleBox) {
      this.subtitleBox.classList.add('hidden');
    }
  }

  stop() {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    this.hide();
  }
}