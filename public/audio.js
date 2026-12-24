(() => {
  'use strict';

  // Pentatonic + Lydian scale across 2.5 octaves for ascending chain-reaction chimes
  const COMBO_SCALE = [
    523.25,  // C5
    587.33,  // D5
    659.25,  // E5
    739.99,  // F#5
    783.99,  // G5
    880.00,  // A5
    987.77,  // B5
    1046.50, // C6
    1174.66, // D6
    1318.51, // E6
    1567.98  // G6
  ];

  // Sound modes: 'full' (1.0), 'soft' (0.45), 'off' (0)
  const VOLUME_MAP = { full: 1.0, soft: 0.45, off: 0 };

  class GizmosAudioEngine {
    constructor() {
      const saved = localStorage.getItem('gizmos_sound_mode');
      const legacy = localStorage.getItem('gizmos_sound');
      if (saved && VOLUME_MAP[saved] !== undefined) {
        this.mode = saved;
      } else if (legacy === 'off') {
        this.mode = 'off';
      } else {
        this.mode = 'full';
      }
      this.ctx = null;
      this.master = null;
      this.compressor = null;
      this.reverbNode = null;
      this.reverbGain = null;
      this.noiseBuffer = null;
      this.lastHoverAt = 0;
    }

    getMode() {
      return this.mode;
    }

    cycleMode() {
      const order = ['full', 'soft', 'off'];
      const next = order[(order.indexOf(this.mode) + 1) % order.length];
      this.mode = next;
      localStorage.setItem('gizmos_sound_mode', next);
      localStorage.setItem('gizmos_sound', next === 'off' ? 'off' : 'on');
      if (this.master && this.ctx) {
        this.master.gain.setTargetAtTime(VOLUME_MAP[next], this.ctx.currentTime, 0.02);
      }
      if (next !== 'off') this.uiClick();
      return next;
    }

    _ensureCtx() {
      if (this.mode === 'off') return null;
      try {
        if (!this.ctx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return null;
          this.ctx = new AC();

          // Master DynamicsCompressor prevents clipping during huge chain reactions
          this.compressor = this.ctx.createDynamicsCompressor();
          this.compressor.threshold.value = -15;
          this.compressor.knee.value = 18;
          this.compressor.ratio.value = 6;
          this.compressor.attack.value = 0.004;
          this.compressor.release.value = 0.14;

          this.master = this.ctx.createGain();
          this.master.gain.value = VOLUME_MAP[this.mode];

          // Subtle glass-workshop room ambience reverb
          this.reverbNode = this.ctx.createConvolver();
          this.reverbNode.buffer = this._createReverbIR(0.62, 3.0);
          this.reverbGain = this.ctx.createGain();
          this.reverbGain.gain.value = 0.2;

          this.compressor.connect(this.master);
          this.compressor.connect(this.reverbNode);
          this.reverbNode.connect(this.reverbGain);
          this.reverbGain.connect(this.master);
          this.master.connect(this.ctx.destination);

          this.noiseBuffer = this._createNoiseBuffer(0.65);
        }
        if (this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
        return this.ctx;
      } catch {
        return null;
      }
    }

    _createReverbIR(seconds, decay) {
      const rate = this.ctx.sampleRate;
      const len = Math.floor(rate * seconds);
      const buf = this.ctx.createBuffer(2, len, rate);
      for (let ch = 0; ch < 2; ch++) {
        const data = buf.getChannelData(ch);
        for (let i = 0; i < len; i++) {
          data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
        }
      }
      return buf;
    }

    _createNoiseBuffer(seconds) {
      const rate = this.ctx.sampleRate;
      const len = Math.floor(rate * seconds);
      const buf = this.ctx.createBuffer(1, len, rate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      return buf;
    }

    _jitter(base, pct = 0.022) {
      return base * (1 + (Math.random() * 2 - 1) * pct);
    }

    _tone({
      freq = 440,
      freqEnd = null,
      dur = 0.14,
      type = 'sine',
      vol = 0.14,
      delay = 0,
      attack = 0.007,
      detune = 0,
      filterFreq = null,
      filterEnd = null
    }) {
      const ctx = this._ensureCtx();
      if (!ctx) return;
      const t = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      if (freqEnd !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t + dur);
      }
      if (detune) osc.detune.setValueAtTime(detune, t);

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(vol, t + attack);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      if (filterFreq) {
        const filt = ctx.createBiquadFilter();
        filt.type = 'lowpass';
        filt.frequency.setValueAtTime(filterFreq, t);
        if (filterEnd !== null) {
          filt.frequency.exponentialRampToValueAtTime(Math.max(80, filterEnd), t + dur);
        }
        osc.connect(filt);
        filt.connect(gain);
      } else {
        osc.connect(gain);
      }
      gain.connect(this.compressor);
      osc.start(t);
      osc.stop(t + dur + 0.03);
    }

    _noise({
      dur = 0.08,
      vol = 0.1,
      delay = 0,
      filterType = 'bandpass',
      freq = 1800,
      freqEnd = null,
      q = 2.0
    }) {
      const ctx = this._ensureCtx();
      if (!ctx || !this.noiseBuffer) return;
      const t = ctx.currentTime + delay;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const filt = ctx.createBiquadFilter();
      filt.type = filterType;
      filt.frequency.setValueAtTime(freq, t);
      if (freqEnd !== null) {
        filt.frequency.exponentialRampToValueAtTime(Math.max(80, freqEnd), t + dur);
      }
      filt.Q.setValueAtTime(q, t);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(vol, t + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      src.connect(filt);
      filt.connect(gain);
      gain.connect(this.compressor);
      src.start(t);
      src.stop(t + dur + 0.03);
    }

    // Dual-resonant glass marble clack transient (authentic glass-on-glass ping)
    _glassClack(pitchScale = 1.0, delay = 0, vol = 0.11) {
      this._noise({
        dur: 0.022,
        vol: vol * 0.95,
        delay,
        filterType: 'bandpass',
        freq: this._jitter(4400 * pitchScale, 0.05),
        q: 7.5
      });
      this._tone({
        freq: this._jitter(2680 * pitchScale, 0.03),
        dur: 0.048,
        type: 'sine',
        vol: vol * 0.85,
        delay,
        attack: 0.0015
      });
      this._tone({
        freq: this._jitter(3720 * pitchScale, 0.03),
        dur: 0.036,
        type: 'sine',
        vol: vol * 0.52,
        delay: delay + 0.003,
        attack: 0.0015
      });
    }

    // 1. Tactile glass marble pick — distinct timbre per color + ascending pitch on combo chains!
    pick(color = 'blue', comboStep = 0) {
      const pitchMul = Math.pow(1.06, Math.min(Math.max(comboStep, 0), 8));
      this._glassClack(pitchMul, 0, 0.12);
      // Secondary settling micro-clack in the Energy Ring
      this._glassClack(pitchMul * 1.12, 0.052, 0.055);

      if (color === 'red') {
        // Thermal red: warm ruby fifth
        this._tone({ freq: this._jitter(587.33 * pitchMul), dur: 0.13, type: 'triangle', vol: 0.135, delay: 0.012 });
        this._tone({ freq: this._jitter(880.0 * pitchMul), dur: 0.15, type: 'sine', vol: 0.1, delay: 0.045 });
      } else if (color === 'yellow') {
        // Electric yellow: crisp high-voltage spark chime
        this._tone({ freq: this._jitter(659.25 * pitchMul), freqEnd: 740 * pitchMul, dur: 0.09, type: 'sawtooth', vol: 0.055, delay: 0.01, filterFreq: 2500 });
        this._tone({ freq: this._jitter(987.77 * pitchMul), dur: 0.13, type: 'triangle', vol: 0.115, delay: 0.038 });
        this._tone({ freq: this._jitter(1318.5 * pitchMul), dur: 0.12, type: 'sine', vol: 0.08, delay: 0.072 });
      } else if (color === 'black') {
        // Battery black: deep obsidian magnetic chime
        this._tone({ freq: this._jitter(220 * pitchMul), freqEnd: 155 * pitchMul, dur: 0.14, type: 'triangle', vol: 0.17, delay: 0.008 });
        this._tone({ freq: this._jitter(440 * pitchMul), dur: 0.13, type: 'sine', vol: 0.11, delay: 0.035 });
        this._tone({ freq: this._jitter(659.25 * pitchMul), dur: 0.11, type: 'sine', vol: 0.075, delay: 0.065 });
      } else {
        // Atomic blue (or default): crystalline harmonic bell
        this._tone({ freq: this._jitter(783.99 * pitchMul), dur: 0.15, type: 'sine', vol: 0.135, delay: 0.012 });
        this._tone({ freq: this._jitter(1174.66 * pitchMul), dur: 0.18, type: 'sine', vol: 0.09, delay: 0.045 });
      }
    }

    // 2. Dispenser chute glass refill clatter (cascading marbles clicking down the tube)
    marbleDrop() {
      const taps = [0, 0.052, 0.108];
      taps.forEach((d, idx) => {
        this._glassClack(0.82 + idx * 0.12, d, 0.055 - idx * 0.008);
      });
    }

    // 3. Blind draw from mystery dispenser top
    drawBlind(count = 1) {
      const n = Math.min(Math.max(count, 1), 3);
      for (let i = 0; i < n; i++) {
        const d = i * 0.088;
        const base = 523.25 * Math.pow(1.18, i);
        this._noise({ dur: 0.045, vol: 0.058, delay: d, filterType: 'bandpass', freq: 1150, freqEnd: 2600, q: 2.6 });
        this._glassClack(0.95 + i * 0.1, d + 0.015, 0.065);
        this._tone({ freq: this._jitter(base), dur: 0.14, type: 'sine', vol: 0.105, delay: d + 0.02 });
        this._tone({ freq: this._jitter(base * 1.5), dur: 0.16, type: 'triangle', vol: 0.07, delay: d + 0.055 });
      }
    }

    // 4. Build Gizmo — brass gear ratchet (3 mechanical teeth) + tier-scaled synthesis chord!
    build(level = 1, color = 'blue') {
      // Brass gear ratchet: three crisp ascending mechanical clicks
      const teeth = [0, 0.032, 0.066];
      teeth.forEach((d, i) => {
        const f = 1150 + i * 420;
        this._noise({ dur: 0.018, vol: 0.095, delay: d, filterType: 'bandpass', freq: this._jitter(f, 0.05), q: 5.5 });
        this._tone({ freq: 240 + i * 70, freqEnd: 150 + i * 40, dur: 0.032, type: 'triangle', vol: 0.1, delay: d, attack: 0.002 });
      });
      // Solid brass bolt lock thud
      this._tone({ freq: 165, freqEnd: 92, dur: 0.12, type: 'triangle', vol: 0.17, delay: 0.085, attack: 0.004 });

      if (color === 'any') {
        // Prismatic Level III rainbow glissando
        const notes = [523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98];
        notes.forEach((f, i) => {
          this._tone({ freq: f, dur: 0.3, type: i % 2 === 0 ? 'triangle' : 'sine', vol: 0.095, delay: 0.09 + i * 0.042 });
        });
        return;
      }

      if (level >= 3) {
        // Grand Tier-3 workshop invention chord
        this._tone({ freq: 130.81, dur: 0.44, type: 'sawtooth', vol: 0.085, delay: 0.085, filterFreq: 760, filterEnd: 420 });
        const chord = [261.63, 392.0, 523.25, 659.25, 783.99, 1046.5];
        chord.forEach((f, i) => {
          this._tone({
            freq: this._jitter(f, 0.008),
            dur: 0.38,
            type: i < 2 ? 'triangle' : 'sine',
            vol: 0.105,
            delay: 0.09 + i * 0.045
          });
        });
      } else if (level === 2) {
        // Rich Tier-2 brass triad
        const chord = [329.63, 440.0, 554.37, 659.25];
        chord.forEach((f, i) => {
          this._tone({ freq: this._jitter(f, 0.01), dur: 0.25, type: 'triangle', vol: 0.11, delay: 0.085 + i * 0.046 });
        });
      } else {
        // Crisp Tier-1 brass latch triad
        this._tone({ freq: this._jitter(392.0), dur: 0.15, type: 'triangle', vol: 0.125, delay: 0.085 });
        this._tone({ freq: this._jitter(523.25), dur: 0.17, type: 'triangle', vol: 0.115, delay: 0.135 });
        this._tone({ freq: this._jitter(659.25), dur: 0.19, type: 'sine', vol: 0.09, delay: 0.185 });
      }
    }

    // 5. Glowing electric arc hum (Converter activation)
    converter() {
      // Dual-detuned electromagnetic transformer hum rising in harmonics
      this._tone({ freq: 240, freqEnd: 720, dur: 0.24, type: 'sawtooth', vol: 0.068, filterFreq: 1100, filterEnd: 2400 });
      this._tone({ freq: 243, freqEnd: 726, dur: 0.24, type: 'sawtooth', vol: 0.055, detune: 8, filterFreq: 1300, filterEnd: 2600 });
      this._tone({ freq: 480, freqEnd: 1440, dur: 0.22, type: 'sine', vol: 0.075, delay: 0.035 });
      // Electric arc plasma crackle
      this._noise({ dur: 0.14, vol: 0.065, delay: 0.02, filterType: 'bandpass', freq: 1600, freqEnd: 4600, q: 5.5 });
      this._noise({ dur: 0.05, vol: 0.055, delay: 0.11, filterType: 'bandpass', freq: 3800, q: 8 });
    }

    // 6. Pneumatic filing click (Archive tube whoosh + solenoid latch)
    file() {
      // Pneumatic tube air burst
      this._noise({ dur: 0.14, vol: 0.105, filterType: 'bandpass', freq: 580, freqEnd: 2700, q: 2.4 });
      this._tone({ freq: 560, freqEnd: 310, dur: 0.085, type: 'triangle', vol: 0.09, delay: 0.035 });
      // Crisp mechanical solenoid latch click
      this._noise({ dur: 0.02, vol: 0.11, delay: 0.105, filterType: 'highpass', freq: 2400, q: 1.8 });
      this._tone({ freq: 780, dur: 0.075, type: 'sine', vol: 0.095, delay: 0.105, attack: 0.002 });
    }

    // 7. Research card shuffle (multi-card riffle flicks + curious discovery chime)
    research() {
      for (let i = 0; i < 4; i++) {
        this._noise({
          dur: 0.032,
          vol: 0.078,
          delay: i * 0.044,
          filterType: 'bandpass',
          freq: 1700 + i * 320,
          q: 2.0
        });
      }
      this._tone({ freq: 440, dur: 0.12, type: 'sine', vol: 0.08, delay: 0.07 });
      this._tone({ freq: 587.33, dur: 0.14, type: 'sine', vol: 0.09, delay: 0.13 });
      this._tone({ freq: 880, dur: 0.2, type: 'triangle', vol: 0.085, delay: 0.19 });
    }

    // 8. Escalating musical Combo chain + electric cyan/gold spark!
    combo(n = 1) {
      const idx = Math.min(Math.max(n - 1, 0), COMBO_SCALE.length - 1);
      const root = COMBO_SCALE[idx];

      // Crisp glass-spark ignition
      this._glassClack(0.92 + idx * 0.07, 0, 0.085);
      this._noise({ dur: 0.065, vol: 0.075, filterType: 'bandpass', freq: 3100 + idx * 240, q: 5.5 });

      // Main ascending melodic chime
      this._tone({ freq: root, dur: 0.19, type: 'triangle', vol: 0.14 });
      this._tone({ freq: root * 1.25, dur: 0.23, type: 'sine', vol: 0.11, delay: 0.048 });

      if (n >= 3) {
        this._tone({ freq: root * 1.5, dur: 0.26, type: 'sine', vol: 0.1, delay: 0.09 });
      }
      if (n >= 5) {
        // Super-combo harmonic cascade
        this._tone({ freq: root * 2.0, dur: 0.32, type: 'triangle', vol: 0.095, delay: 0.13 });
        this._tone({ freq: root * 0.5, dur: 0.3, type: 'triangle', vol: 0.1, delay: 0.02 });
      }
    }

    // 9. Victory Point token ping
    vpGain(amount = 1) {
      const pings = Math.min(Math.max(amount, 1), 4);
      for (let i = 0; i < pings; i++) {
        const d = i * 0.065;
        const f = 1046.5 * Math.pow(1.122, i);
        this._tone({ freq: f, dur: 0.16, type: 'sine', vol: 0.1, delay: d });
        this._tone({ freq: f * 2, dur: 0.1, type: 'sine', vol: 0.045, delay: d + 0.01 });
      }
    }

    // 10. Your Turn inviting observatory chime
    yourTurn() {
      this._tone({ freq: 523.25, dur: 0.16, type: 'sine', vol: 0.095 });
      this._tone({ freq: 659.25, dur: 0.18, type: 'sine', vol: 0.105, delay: 0.085 });
      this._tone({ freq: 783.99, dur: 0.28, type: 'triangle', vol: 0.095, delay: 0.175 });
    }

    // 11. Subtle opponent action tick
    opponentAction() {
      this._tone({ freq: this._jitter(420, 0.08), dur: 0.052, type: 'sine', vol: 0.036 });
    }

    // 12. Endgame final-round alert horn
    endgameAlert() {
      this._tone({ freq: 293.66, dur: 0.28, type: 'sawtooth', vol: 0.075, filterFreq: 1100 });
      this._tone({ freq: 440.0, dur: 0.44, type: 'sawtooth', vol: 0.09, delay: 0.18, filterFreq: 1450 });
      this._tone({ freq: 587.33, dur: 0.52, type: 'triangle', vol: 0.1, delay: 0.22 });
    }

    // 13. Triumphant Inventor's Fanfare (brass lead + shimmering glockenspiel)
    victory(isWinner = true) {
      const melody = isWinner
        ? [523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5, 1318.51]
        : [392.0, 493.88, 587.33, 783.99];
      const times = isWinner
        ? [0, 0.11, 0.22, 0.34, 0.48, 0.58, 0.72]
        : [0, 0.13, 0.26, 0.4];

      melody.forEach((f, i) => {
        const last = i === melody.length - 1;
        this._tone({
          freq: f,
          dur: last ? 0.78 : 0.24,
          type: last ? 'triangle' : 'sawtooth',
          vol: last ? 0.135 : 0.075,
          delay: times[i],
          filterFreq: last ? null : 1850
        });
        // Glockenspiel bell overtone shimmer
        this._tone({
          freq: f * 2,
          dur: last ? 0.55 : 0.16,
          type: 'sine',
          vol: last ? 0.065 : 0.04,
          delay: times[i] + 0.012
        });
        if (isWinner && (i === 3 || last)) {
          this._tone({ freq: f * 0.5, dur: 0.62, type: 'triangle', vol: 0.105, delay: times[i] });
        }
      });
    }

    // 14. Soft UI interaction click
    uiClick() {
      this._tone({ freq: this._jitter(760, 0.05), freqEnd: 520, dur: 0.036, type: 'sine', vol: 0.045, attack: 0.002 });
    }

    // 15. Subtle hover tick (throttled)
    uiHover() {
      const now = performance.now();
      if (now - this.lastHoverAt < 90) return;
      this.lastHoverAt = now;
      this._tone({ freq: this._jitter(1200, 0.06), dur: 0.02, type: 'sine', vol: 0.018, attack: 0.002 });
    }

    // 16. Soft error feedback
    error() {
      this._tone({ freq: 210, freqEnd: 165, dur: 0.11, type: 'triangle', vol: 0.11 });
      this._tone({ freq: 165, freqEnd: 130, dur: 0.14, type: 'triangle', vol: 0.1, delay: 0.095 });
    }

    // 17. Incoming chat notification pop
    chatPop() {
      this._tone({ freq: 620, freqEnd: 940, dur: 0.075, type: 'sine', vol: 0.065 });
    }
  }

  window.GizmosAudio = new GizmosAudioEngine();
})();
