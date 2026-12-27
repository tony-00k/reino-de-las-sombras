// Música tenebrosa y efectos, generados con WebAudio: acordes graves en
// la menor, una campana lejana, viento y una melodía de caja de música.
// La música se puede quitar sin apagar los efectos.

export type SfxName =
  | "select"
  | "play"
  | "attack"
  | "hit"
  | "death"
  | "heal"
  | "draw"
  | "freeze"
  | "shield"
  | "turn"
  | "error"
  | "victory"
  | "defeat";

const NOTE = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

// Am – F – Dm – E, en MIDI.
const CHORDS: number[][] = [
  [45, 52, 57, 60],
  [41, 48, 53, 57],
  [38, 45, 50, 53],
  [40, 47, 52, 56],
];
// Escala de la menor armónica para la caja de música.
const MELODY_SCALE = [69, 71, 72, 74, 76, 77, 80, 81, 84];

class GameAudio {
  private ctx: AudioContext | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicOn = true;
  private sfxOn = true;
  private scheduler: number | null = null;
  private chordIdx = 0;
  private nextChordAt = 0;
  private nextMelodyAt = 0;
  private nextBellAt = 0;
  private melodyPos = 4;
  private windStarted = false;
  // Verdadero cuando el jugador sale del juego dejando la aplicación
  // abierta (botón de inicio, otra app, pantalla bloqueada…): la música
  // se calla y no vuelve hasta que regresa al juego.
  private backgroundPaused = false;
  private pauseTimer: number | null = null;

  /**
   * Arranca el audio en cuanto se puede: se llama al entrar en el juego
   * (sin esperar a que el jugador toque nada) y también con el primer
   * toque, por si el navegador o el móvil bloquean el sonido hasta que
   * hay un gesto. Si el contexto nace suspendido, la música queda
   * programada y empieza a sonar en cuanto se reanuda.
   */
  unlock() {
    // Con el juego en segundo plano no se arranca ni se reanuda nada:
    // al volver a primer plano, el evento de visibilidad/foco llama
    // otra vez a unlock() y la música sigue donde estaba.
    if (document.visibilityState === "hidden") {
      this.backgroundPaused = true;
      return;
    }
    const wasPaused = this.backgroundPaused;
    this.backgroundPaused = false;
    if (this.pauseTimer !== null) {
      window.clearTimeout(this.pauseTimer);
      this.pauseTimer = null;
    }
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      const comp = this.ctx.createDynamicsCompressor();
      comp.connect(this.ctx.destination);
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.musicOn ? 0.9 : 0;
      this.musicGain.connect(comp);
      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.sfxOn ? 0.9 : 0;
      this.sfxGain.connect(comp);
      this.startWind();
      if (this.musicOn) this.startScheduler();
      // Si el sistema suspende el audio (una llamada, por ejemplo), se
      // intenta reanudar solo en cuanto el contexto avisa, salvo que la
      // pausa sea porque el jugador salió del juego.
      this.ctx.onstatechange = () => {
        if (
          this.ctx &&
          this.ctx.state !== "running" &&
          !this.backgroundPaused &&
          document.visibilityState === "visible"
        ) {
          void this.ctx.resume().catch(() => undefined);
        }
      };
    }
    if (wasPaused && this.musicGain && this.sfxGain) {
      // Vuelve el volumen que había antes de salir (si la música estaba
      // quitada, sigue quitada).
      const t = this.ctx.currentTime;
      this.musicGain.gain.cancelScheduledValues(t);
      this.musicGain.gain.setTargetAtTime(this.musicOn ? 0.9 : 0, t, 0.15);
      this.sfxGain.gain.cancelScheduledValues(t);
      this.sfxGain.gain.setTargetAtTime(this.sfxOn ? 0.9 : 0, t, 0.05);
    }
    if (this.ctx.state !== "running") {
      void this.ctx
        .resume()
        .then(() => {
          if (this.musicOn && !this.backgroundPaused) this.startScheduler();
        })
        .catch(() => undefined);
    } else if (this.musicOn) {
      this.startScheduler();
    }
  }

  /**
   * El jugador sale del juego dejando la aplicación abierta: la música
   * deja de sonar. Se baja el volumen enseguida y se suspende el
   * contexto de audio, para que tampoco suenen efectos en segundo
   * plano. Al volver, unlock() lo reanuda si la música estaba puesta.
   */
  pauseForBackground() {
    if (this.backgroundPaused) return;
    this.backgroundPaused = true;
    if (!this.ctx || !this.musicGain || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    this.musicGain.gain.cancelScheduledValues(t);
    this.musicGain.gain.setTargetAtTime(0, t, 0.03);
    this.sfxGain.gain.cancelScheduledValues(t);
    this.sfxGain.gain.setTargetAtTime(0, t, 0.03);
    this.stopScheduler();
    if (this.pauseTimer !== null) window.clearTimeout(this.pauseTimer);
    this.pauseTimer = window.setTimeout(() => {
      this.pauseTimer = null;
      if (this.backgroundPaused && this.ctx && this.ctx.state === "running") {
        void this.ctx.suspend().catch(() => undefined);
      }
    }, 150);
  }

  setMusic(on: boolean) {
    this.musicOn = on;
    if (!this.ctx || !this.musicGain) return;
    const t = this.ctx.currentTime;
    this.musicGain.gain.cancelScheduledValues(t);
    // En segundo plano el volumen se queda a cero aunque la música
    // esté puesta; al volver, unlock() lo restaura.
    this.musicGain.gain.setTargetAtTime(on && !this.backgroundPaused ? 0.9 : 0, t, 0.4);
    if (on && !this.backgroundPaused) this.startScheduler();
  }

  setSfx(on: boolean) {
    this.sfxOn = on;
    if (!this.ctx || !this.sfxGain) return;
    this.sfxGain.gain.setTargetAtTime(
      on && !this.backgroundPaused ? 0.9 : 0,
      this.ctx.currentTime,
      0.05,
    );
  }

  // ── Música ───────────────────────────────────────────────────────────────

  private startScheduler() {
    if (!this.ctx || this.scheduler !== null) return;
    const now = this.ctx.currentTime;
    this.nextChordAt = now + 0.05;
    this.nextMelodyAt = now + 0.35;
    this.nextBellAt = now + 6;
    this.scheduler = window.setInterval(() => this.schedule(), 400);
    this.schedule();
  }

  private stopScheduler() {
    if (this.scheduler !== null) {
      window.clearInterval(this.scheduler);
      this.scheduler = null;
    }
  }

  private schedule() {
    if (!this.ctx || this.backgroundPaused) return;
    const horizon = this.ctx.currentTime + 1.2;
    while (this.nextChordAt < horizon) {
      this.playChord(this.nextChordAt);
      this.nextChordAt += 8;
    }
    while (this.nextMelodyAt < horizon) {
      if (Math.random() < 0.82) this.playMusicBox(this.nextMelodyAt);
      this.nextMelodyAt += 0.85 + Math.random() * 1.1;
    }
    while (this.nextBellAt < horizon) {
      this.playBell(this.nextBellAt);
      this.nextBellAt += 16 + Math.random() * 14;
    }
  }

  private playChord(at: number) {
    if (!this.ctx || !this.musicGain) return;
    const chord = CHORDS[this.chordIdx % CHORDS.length] as number[];
    this.chordIdx += 1;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 620;
    filter.connect(this.musicGain);
    chord.forEach((midi, i) => {
      if (!this.ctx) return;
      const gain = this.ctx.createGain();
      const peak = i === 0 ? 0.16 : 0.055;
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(peak, at + 2.6);
      gain.gain.setValueAtTime(peak, at + 5.4);
      gain.gain.linearRampToValueAtTime(0, at + 8.6);
      gain.connect(filter);
      for (const detune of [-4, 4]) {
        const osc = this.ctx.createOscillator();
        osc.type = i === 0 ? "sine" : "triangle";
        osc.frequency.value = NOTE(midi);
        osc.detune.value = detune;
        osc.connect(gain);
        osc.start(at);
        osc.stop(at + 8.8);
      }
    });
  }

  private playMusicBox(at: number) {
    if (!this.ctx || !this.musicGain) return;
    const step = [0, 0, 1, -1, 2, -2, 1, -1][Math.floor(Math.random() * 8)] as number;
    this.melodyPos = Math.max(0, Math.min(MELODY_SCALE.length - 1, this.melodyPos + step));
    const midi = MELODY_SCALE[this.melodyPos] as number;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.14, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 2.8);
    gain.connect(this.musicGain);
    const osc = this.ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.value = NOTE(midi);
    osc.connect(gain);
    osc.start(at);
    osc.stop(at + 3);
    const harmGain = this.ctx.createGain();
    harmGain.gain.setValueAtTime(0.035, at);
    harmGain.gain.exponentialRampToValueAtTime(0.0001, at + 1.1);
    harmGain.connect(this.musicGain);
    const harm = this.ctx.createOscillator();
    harm.type = "sine";
    harm.frequency.value = NOTE(midi) * 3;
    harm.connect(harmGain);
    harm.start(at);
    harm.stop(at + 1.2);
  }

  private playBell(at: number) {
    if (!this.ctx || !this.musicGain) return;
    const base = NOTE(Math.random() < 0.5 ? 45 : 40);
    for (const [mult, peak, decay] of [
      [1, 0.09, 7],
      [2.76, 0.04, 4],
      [5.4, 0.015, 2],
    ] as const) {
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(peak, at);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + decay);
      gain.connect(this.musicGain);
      const osc = this.ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = base * mult;
      osc.connect(gain);
      osc.start(at);
      osc.stop(at + decay + 0.1);
    }
  }

  private startWind() {
    if (!this.ctx || !this.musicGain || this.windStarted) return;
    this.windStarted = true;
    const len = this.ctx.sampleRate * 4;
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.2;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 480;
    filter.Q.value = 0.6;
    const gain = this.ctx.createGain();
    gain.gain.value = 0.05;
    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 260;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    const lfo2 = this.ctx.createOscillator();
    lfo2.frequency.value = 0.045;
    const lfo2Gain = this.ctx.createGain();
    lfo2Gain.gain.value = 0.028;
    lfo2.connect(lfo2Gain);
    lfo2Gain.connect(gain.gain);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);
    src.start();
    lfo.start();
    lfo2.start();
  }

  // ── Efectos ──────────────────────────────────────────────────────────────

  sfx(name: SfxName) {
    if (!this.ctx || !this.sfxGain || !this.sfxOn) return;
    // Fuera del juego no suena nada, y así ningún efecto queda
    // programado para sonar de golpe al volver.
    if (this.backgroundPaused || document.visibilityState === "hidden") return;
    const t = this.ctx.currentTime;
    switch (name) {
      case "select":
        this.tone(660, t, 0.07, 0.05, "sine");
        break;
      case "play":
        this.noise(t, 0.22, 0.12, 900);
        this.tone(98, t + 0.05, 0.28, 0.22, "sine", 55);
        break;
      case "attack":
        this.noise(t, 0.16, 0.16, 1400);
        this.tone(160, t, 0.18, 0.18, "triangle", 70);
        break;
      case "hit":
        this.noise(t, 0.12, 0.14, 700);
        this.tone(110, t, 0.16, 0.16, "sine", 60);
        break;
      case "death":
        this.tone(320, t, 0.5, 0.12, "sawtooth", 60);
        this.noise(t, 0.35, 0.06, 500);
        break;
      case "heal":
        [72, 76, 79].forEach((m, i) => this.tone(NOTE(m), t + i * 0.09, 0.5, 0.06, "sine"));
        break;
      case "draw":
        this.noise(t, 0.09, 0.05, 2400);
        break;
      case "freeze":
        this.tone(1560, t, 0.4, 0.05, "sine", 1180);
        this.noise(t, 0.25, 0.04, 4200);
        break;
      case "shield":
        this.tone(880, t, 0.3, 0.08, "triangle", 1320);
        break;
      case "turn":
        this.tone(NOTE(57), t, 0.6, 0.07, "sine");
        this.tone(NOTE(57) * 2.76, t, 0.3, 0.02, "sine");
        break;
      case "error":
        this.tone(140, t, 0.18, 0.1, "square", 110);
        break;
      case "victory":
        [57, 60, 64, 69, 76].forEach((m, i) =>
          this.tone(NOTE(m), t + i * 0.16, 1.1, 0.1, "triangle"),
        );
        break;
      case "defeat":
        [57, 56, 53, 45].forEach((m, i) =>
          this.tone(NOTE(m), t + i * 0.28, 1.2, 0.1, "triangle"),
        );
        break;
    }
  }

  private tone(
    freq: number,
    at: number,
    dur: number,
    peak: number,
    type: OscillatorType,
    slideTo?: number,
  ) {
    if (!this.ctx || !this.sfxGain) return;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(peak, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    gain.connect(this.sfxGain);
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, at);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), at + dur);
    osc.connect(gain);
    osc.start(at);
    osc.stop(at + dur + 0.05);
  }

  private noise(at: number, dur: number, peak: number, filterFreq: number) {
    if (!this.ctx || !this.sfxGain) return;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = filterFreq;
    filter.Q.value = 0.8;
    const gain = this.ctx.createGain();
    gain.gain.value = peak;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(at);
  }
}

export const audio = new GameAudio();
