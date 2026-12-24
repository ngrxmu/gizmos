(() => {
  'use strict';

  // Pentatonic + Lydian frequencies across 2.5 octaves for musical combo scaling
  const COMBO_SCALE = [
    523.25, // C5
    587.33, // D5
    659.25, // E5
    739.99, // F#5
    783.99, // G5
    880.00, // A5
    987.77, // B5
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

          this.compressor = this.ctx.createDynamicsCompressor();
          this.compressor.threshold.value = -14;
          this.compressor.knee.value = 18;
          this.compressor.ratio.value = 5;
          this.compressor.attack.value = 0.005;
          this.compressor.release.value = 0.14;

          this.master = this.ctx.createGain();
          this.master.gain.value = VOLUME_MAP[this.mode];

          // Lightweight impulse response for subtle laboratory glass room reverb
          this.reverbNode = this.ctx.createConvolver();
          this.reverbNode.buffer = this._createReverbIR(0.65, 2.8);
          this.reverbGain = this.ctx.createGain();
          this.reverbGain.gain.value = 0.22;

          this.compressor.connect(this.master);
          this.compressor.connect(this.reverbNode);
          this.reverbNode.connect(this.reverbGain);
          this.reverbGain.connect(this.master);
          this.master.connect(this.ctx.destination);

          this.noiseBuffer = this._createNoiseBuffer(0.6);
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

    _jitter(base, pct = 0.025) {
      return base * (1 + (Math.random() * 2 - 1) * pct);
    }

    _tone({
      freq = 440,
      freqEnd = null,
      dur = 0.14,
      type = 'sine',
      vol = 0.14,
      delay = 0,
      attack = 0.008,
      detune = 0,
      filterFreq = null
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
      gain.gain.linearRampToValueAtTime(vol, t + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      src.connect(filt);
      filt.connect(gain);
      gain.connect(this.compressor);
      src.start(t);
      src.stop(t + dur + 0.03);
    }

    // 1. Glass marble pick — distinct timbre per energy color!
    pick(color = 'blue') {
      // Crisp glass clink transient
      this._noise({ dur: 0.025, vol: 0.12, filterType: 'bandpass', freq: this._jitter(4200, 0.06), q: 6 });
      this._tone({ freq: this._jitter(2650, 0.04), dur: 0.045, type: 'sine', vol: 0.09, attack: 0.002 });

      if (color === 'red') {
        // Thermal red: warm fiery fifth
        this._tone({ freq: this._jitter(587.33), dur: 0.13, type: 'triangle', vol: 0.14, delay: 0.01 });
        this._tone({ freq: this._jitter(880.0), dur: 0.15, type: 'sine', vol: 0.11, delay: 0.045 });
      } else if (color === 'yellow') {
        // Electric yellow: crisp high-voltage spark chime
        this._tone({ freq: this._jitter(659.25), freqEnd: 720, dur: 0.09, type: 'sawtooth', vol: 0.06, delay: 0.01, filterFreq: 2400 });
        this._tone({ freq: this._jitter(987.77), dur: 0.13, type: 'triangle', vol: 0.12, delay: 0.04 });
        this._tone({ freq: this._jitter(1318.5), dur: 0.12, type: 'sine', vol: 0.08, delay: 0.075 });
      } else if (color === 'black') {
        // Battery black: deep mechanical magnetic pulse
        this._tone({ freq: this._jitter(220), freqEnd: 145, dur: 0.14, type: 'triangle', vol: 0.18, delay: 0.008 });
        this._tone({ freq: this._jitter(440), dur: 0.12, type: 'sine', vol: 0.11, delay: 0.035 });
        this._tone({ freq: this._jitter(659.25), dur: 0.11, type: 'sine', vol: 0.07, delay: 0.065 });
      } else {
        // Atomic blue (or default): crystalline harmonic bell
        this._tone({ freq: this._jitter(783.99), dur: 0.15, type: 'sine', vol: 0.14, delay: 0.01 });
        this._tone({ freq: this._jitter(1174.66), dur: 0.18, type: 'sine', vol: 0.09, delay: 0.045 });
      }
    }

    // 2. Dispenser chute glass refill clatter
    marbleDrop() {
      const taps = [0, 0.055, 0.115];
      taps.forEach((d, idx) => {
        const f = 1900 + idx * 340;
        this._noise({ dur: 0.02, vol: 0.055, delay: d, filterType: 'bandpass', freq: this._jitter(f, 0.08), q: 7 });
        this._tone({ freq: this._jitter(1400 + idx * 210, 0.06), dur: 0.035, type: 'sine', vol: 0.04, delay: d, attack: 0.002 });
      });
    }

    // 3. Blind draw from mystery bag
    drawBlind(count = 1) {
      const n = Math.min(Math.max(count, 1), 3);
      for (let i = 0; i < n; i++) {
        const d = i * 0.085;
        const base = 523.25 * Math.pow(1.18, i);
        this._noise({ dur: 0.05, vol: 0.06, delay: d, filterType: 'bandpass', freq: 1100, freqEnd: 2400, q: 2.5 });
        this._tone({ freq: this._jitter(base), dur: 0.14, type: 'sine', vol: 0.11, delay: d + 0.02 });
        this._tone({ freq: this._jitter(base * 1.5), dur: 0.16, type: 'triangle', vol: 0.07, delay: d + 0.055 });
      }
    }

    // 4. Build Gizmo — scales richly by Tier (1 / 2 / 3) & Rainbow!
    build(level = 1, color = 'blue') {
      // Mechanical ratchet lock transient
      this._noise({ dur: 0.04, vol: 0.11, filterType: 'bandpass', freq: 900, freqEnd: 2200, q: 2.2 });
      this._tone({ freq: 150, freqEnd: 95, dur: 0.11, type: 'triangle', vol: 0.18, attack: 0.004 });

      if (color === 'any') {
        // Prismatic rainbow chord glissando!
        const notes = [523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98];
        notes.forEach((f, i) => {
          this._tone({ freq: f, dur: 0.28, type: i % 2 === 0 ? 'triangle' : 'sine', vol: 0.095, delay: 0.03 + i * 0.04 });
        });
        return;
      }

      if (level >= 3) {
        // Epic Tier-3 grand synthesis chord
        this._tone({ freq: 130.81, dur: 0.42, type: 'sawtooth', vol: 0.09, delay: 0.02, filterFreq: 680 });
        const chord = [261.63, 392.0, 523.25, 659.25, 783.99, 1046.5];
        chord.forEach((f, i) => {
          this._tone({
            freq: this._jitter(f, 0.008),
            dur: 0.36,
            type: i < 2 ? 'triangle' : 'sine',
            vol: 0.105,
            delay: 0.03 + i * 0.045
          });
        });
      } else if (level === 2) {
        // Rich Tier-2 harmonic triad
        const chord = [329.63, 440.0, 554.37, 659.25];
        chord.forEach((f, i) => {
          this._tone({ freq: this._jitter(f, 0.01), dur: 0.24, type: 'triangle', vol: 0.11, delay: 0.02 + i * 0.048 });
        });
      } else {
        // Crisp Tier-1 invention latch
        this._tone({ freq: this._jitter(392.0), dur: 0.14, type: 'triangle', vol: 0.13, delay: 0.02 });
        this._tone({ freq: this._jitter(523.25), dur: 0.16, type: 'triangle', vol: 0.12, delay: 0.075 });
        this._tone({ freq: this._jitter(659.25), dur: 0.18, type: 'sine', vol: 0.09, delay: 0.125 });
      }
    }

    // 5. Converter activation hum
    converter() {
      this._tone({ freq: 280, freqEnd: 840, dur: 0.22, type: 'sawtooth', vol: 0.075, filterFreq: 1600 });
      this._tone({ freq: 420, freqEnd: 1260, dur: 0.2, type: 'sine', vol: 0.08, delay: 0.03 });
      this._noise({ dur: 0.12, vol: 0.05, delay: 0.02, filterType: 'bandpass', freq: 1400, freqEnd: 3800, q: 4 });
    }

    // 6. Archive / File blueprint whoosh + magnetic click
    file() {
      this._noise({ dur: 0.14, vol: 0.1, filterType: 'bandpass', freq: 650, freqEnd: 2400, q: 1.8 });
      this._tone({ freq: 520, freqEnd: 340, dur: 0.09, type: 'triangle', vol: 0.1, delay: 0.04 });
      this._tone({ freq: 740, dur: 0.08, type: 'sine', vol: 0.09, delay: 0.105 });
    }

    // 7. Research deck fan-out
    research() {
      for (let i = 0; i < 3; i++) {
        this._noise({ dur: 0.04, vol: 0.085, delay: i * 0.055, filterType: 'highpass', freq: 1600 + i * 350, q: 1.4 });
      }
      this._tone({ freq: 440, dur: 0.12, type: 'sine', vol: 0.085, delay: 0.05 });
      this._tone({ freq: 587.33, dur: 0.14, type: 'sine', vol: 0.09, delay: 0.11 });
      this._tone({ freq: 880, dur: 0.18, type: 'triangle', vol: 0.08, delay: 0.17 });
    }

    // 8. Escalating musical Combo chain + electric spark!
    combo(n = 1) {
      const idx = Math.min(Math.max(n - 1, 0), COMBO_SCALE.length - 1);
      const root = COMBO_SCALE[idx];

      // Subtle electric arc crackle
      this._noise({ dur: 0.06, vol: 0.075, filterType: 'bandpass', freq: 3200 + idx * 240, q: 5 });

      // Main melodic chime
      this._tone({ freq: root, dur: 0.18, type: 'triangle', vol: 0.14 });
      this._tone({ freq: root * 1.25, dur: 0.22, type: 'sine', vol: 0.11, delay: 0.05 });

      if (n >= 3) {
        // Add shimmering harmonic fifth & octave sparkle
        this._tone({ freq: root * 1.5, dur: 0.25, type: 'sine', vol: 0.1, delay: 0.09 });
      }
      if (n >= 5) {
        // Mega-combo overtone cascade!
        this._tone({ freq: root * 2.0, dur: 0.3, type: 'triangle', vol: 0.09, delay: 0.13 });
        this._tone({ freq: root * 0.5, dur: 0.28, type: 'triangle', vol: 0.1, delay: 0.02 });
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
      this._tone({ freq: 523.25, dur: 0.16, type: 'sine', vol: 0.1 });
      this._tone({ freq: 659.25, dur: 0.18, type: 'sine', vol: 0.105, delay: 0.09 });
      this._tone({ freq: 783.99, dur: 0.28, type: 'triangle', vol: 0.095, delay: 0.18 });
    }

    // 11. Subtle opponent action tick
    opponentAction() {
      this._tone({ freq: this._jitter(420, 0.08), dur: 0.055, type: 'sine', vol: 0.038 });
    }

    // 12. Endgame final-round alert horn
    endgameAlert() {
      this._tone({ freq: 293.66, dur: 0.28, type: 'sawtooth', vol: 0.08, filterFreq: 1100 });
      this._tone({ freq: 440.0, dur: 0.42, type: 'sawtooth', vol: 0.095, delay: 0.18, filterFreq: 1450 });
      this._tone({ freq: 587.33, dur: 0.5, type: 'triangle', vol: 0.1, delay: 0.22 });
    }

    // 13. Grand Victory Fanfare!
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
          dur: last ? 0.7 : 0.22,
          type: last ? 'triangle' : 'sine',
          vol: last ? 0.14 : 0.11,
          delay: times[i]
        });
        if (isWinner && (i === 3 || last)) {
          this._tone({ freq: f * 0.5, dur: 0.55, type: 'triangle', vol: 0.1, delay: times[i] });
        }
      });
    }

    // 14. Soft UI interaction click
    uiClick() {
      this._tone({ freq: this._jitter(760, 0.05), freqEnd: 520, dur: 0.038, type: 'sine', vol: 0.045, attack: 0.002 });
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
