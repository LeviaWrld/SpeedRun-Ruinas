export class DevConsole {
  constructor(hooks) {
    this.hooks = hooks; // { physics, irene, pipeline, ui, radio, loadLevel, setTimeScale, onToggle }
    this.panel = document.getElementById('dev-console');
    this.output = document.getElementById('console-output');
    this.input = document.getElementById('console-input');
    this.btnSend = document.getElementById('btn-console-send');
    this.btnClose = document.getElementById('btn-close-console');

    this.isOpen = false;
    this.devModeActive = false;
    this.history = [];
    this.historyIndex = -1;

    this._bindEvents();
    this.print('Source-Web Engine v1.0 inicializado. Escribe "help" para ver los comandos.', 'ok');
  }

  _bindEvents() {
    this.btnSend?.addEventListener('click', () => this._submitInput());
    this.btnClose?.addEventListener('click', () => this.close());

    this.input?.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') {
        e.preventDefault();
        this._submitInput();
      } else if (e.key === 'Escape' || e.key === 'F1' || e.key === '`' || e.key === '~' || e.key === '°') {
        e.preventDefault();
        this.close();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (this.history.length > 0) {
          this.historyIndex = Math.max(0, this.historyIndex - 1);
          this.input.value = this.history[this.historyIndex] || '';
        }
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (this.history.length > 0) {
          this.historyIndex = Math.min(this.history.length, this.historyIndex + 1);
          this.input.value = this.history[this.historyIndex] || '';
        }
      }
    });
  }

  toggle() {
    if (this.isOpen) this.close();
    else this.open();
  }

  open() {
    if (this.isOpen) return;
    this.isOpen = true;
    this.panel?.classList.remove('hidden');
    this.hooks.physics?.clearInputs();
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }
    setTimeout(() => this.input?.focus(), 10);
    this.hooks.onToggle?.(true);
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.panel?.classList.add('hidden');
    this.input?.blur();
    this.hooks.onToggle?.(false);
  }

  print(text, type = 'normal') {
    if (!this.output) return;
    const line = document.createElement('div');
    line.className = `console-line ${type}`;
    line.textContent = text;
    this.output.appendChild(line);
    this.output.scrollTop = this.output.scrollHeight;
  }

  resetDevFlag() {
    this.devModeActive = false;
    if (this.hooks.physics) {
      this.hooks.physics.godMode = false;
      this.hooks.physics.noclip = false;
      this.hooks.physics.gravityUnits = 800;
    }
    this.hooks.setTimeScale?.(1.0);
    this.hooks.ui?.setDevBadge(false);
  }

  _activateDevFlag() {
    if (!this.devModeActive) {
      this.devModeActive = true;
      this.hooks.ui?.setDevBadge(true);
      this.print('[SV] MODO DEV activado: los récords personales quedan pausados hasta reiniciar con [R].', 'warn');
    }
  }

  _submitInput() {
    const raw = (this.input?.value || '').trim();
    if (!raw) return;

    this.history.push(raw);
    this.historyIndex = this.history.length;
    this.input.value = '';
    this.print(`] ${raw}`, 'cmd');
    this.execute(raw);
  }

  execute(rawCmd) {
    const clean = rawCmd.trim().toLowerCase();
    const parts = clean.split(/\s+/);
    const cmd = parts[0];
    const arg = parts[1];

    const { physics, irene, pipeline, ui, radio } = this.hooks;

    if (clean === 'impulse 101') {
      irene?.triggerImpulseFlourish();
      this.print('[SV] Equipamiento táctico clásico verificado: Cuchillo Mariposa y botas de impulso listos.', 'ok');
      radio?.say('¿Impulse 101? Qué nostalgia... lástima que aquí solo tengas un cuchillo y tus propias piernas.');
      return;
    }

    switch (cmd) {
      case 'help':
        this.print('--- COMANDOS DISPONIBLES ---', 'ok');
        this.print('  thirdperson / firstperson  : Alterna vista en 3.ª persona (Irene) o 1.ª persona');
        this.print('  map <1|2|3>                : Carga cualquiera de los 3 templos al instante');
        this.print('  cl_showpos <1|0>           : Muestra u oculta posición XYZ, ángulos y velocidad u/s');
        this.print('  sv_golden_hour             : Activa el ocaso cinematográfico intenso');
        this.print('  impulse 101                : Homenaje clásico con floreo de cuchillo');
        this.print('  god / noclip               : Invulnerabilidad o vuelo libre [Activa MODO DEV]');
        this.print('  savepos / loadpos          : Guarda o carga punto de práctica [Activa MODO DEV]');
        this.print('  sv_gravity <valor>         : Gravedad del mundo (defecto: 800) [Activa MODO DEV]');
        this.print('  host_timescale <valor>     : Escala de tiempo (ej. 0.5) [Activa MODO DEV]');
        this.print('  clear                      : Limpia la terminal');
        break;

      case 'clear':
        if (this.output) this.output.innerHTML = '';
        break;

      case 'thirdperson':
        irene?.setThirdPerson(true);
        this.print('[CAM] Cámara orbital en tercera persona activada.');
        break;

      case 'firstperson':
        irene?.setThirdPerson(false);
        this.print('[CAM] Vista en primera persona activada.');
        break;

      case 'cl_showpos': {
        const enable = arg === '1' || arg === 'true';
        ui?.setShowPos(enable);
        this.print(`cl_showpos = ${enable ? 1 : 0}`);
        break;
      }

      case 'map': {
        const lvl = parseInt(arg, 10);
        if (lvl >= 1 && lvl <= 3) {
          this.close();
          this.hooks.loadLevel?.(lvl);
          this.print(`[MAP] Cargando nivel 0${lvl}...`, 'ok');
        } else {
          this.print('Uso: map 1 | map 2 | map 3', 'warn');
        }
        break;
      }

      case 'sv_golden_hour':
        pipeline?.triggerGoldenHourEasterEgg();
        this.print('[FX] Ocaso dorado cinematográfico intensificado.', 'ok');
        break;

      case 'god':
        if (physics) {
          physics.godMode = !physics.godMode;
          if (physics.godMode) this._activateDevFlag();
          this.print(`god = ${physics.godMode ? 'ON' : 'OFF'}`, physics.godMode ? 'warn' : 'normal');
        }
        break;

      case 'noclip':
        if (physics) {
          physics.noclip = !physics.noclip;
          if (physics.noclip) this._activateDevFlag();
          this.print(`noclip = ${physics.noclip ? 'ON' : 'OFF'}`, physics.noclip ? 'warn' : 'normal');
        }
        break;

      case 'savepos':
        if (physics) {
          const st = physics.savePosition();
          this._activateDevFlag();
          this.print(
            `[POS] Guardada: (${st.pos.x.toFixed(2)}, ${st.pos.y.toFixed(2)}, ${st.pos.z.toFixed(2)})`,
            'ok'
          );
        }
        break;

      case 'loadpos':
        if (physics) {
          if (physics.loadPosition()) {
            this._activateDevFlag();
            this.print('[POS] Posición y velocidad restauradas.', 'ok');
          } else {
            this.print('[POS] No hay ninguna posición guardada todavía (usa savepos primero).', 'warn');
          }
        }
        break;

      case 'sv_gravity': {
        const val = parseFloat(arg);
        if (!Number.isNaN(val) && physics) {
          physics.gravityUnits = val;
          if (val !== 800) this._activateDevFlag();
          this.print(`sv_gravity = ${val}`);
        } else {
          this.print(`sv_gravity actual: ${physics?.gravityUnits ?? 800}`);
        }
        break;
      }

      case 'host_timescale': {
        const ts = parseFloat(arg);
        if (!Number.isNaN(ts) && ts >= 0.1 && ts <= 3.0) {
          this.hooks.setTimeScale?.(ts);
          if (ts !== 1.0) this._activateDevFlag();
          this.print(`host_timescale = ${ts}`);
        } else {
          this.print('Uso: host_timescale <0.1 - 3.0> (defecto: 1.0)', 'warn');
        }
        break;
      }

      default:
        this.print(`Comando desconocido: "${cmd}". Escribe "help" para ver la lista.`, 'warn');
        break;
    }
  }
}