(() => {
  'use strict';

  const COLOR_HEX = {
    red: '#ff5252',
    yellow: '#ffd43b',
    blue: '#4dabf7',
    black: '#a5b4fc',
    any: '#d946ef',
    gold: '#fbbf24',
    cyan: '#38bdf8',
    green: '#34d399',
    purple: '#c084fc'
  };

  const COLOR_PALETTE = {
    red: ['#fecaca', '#ff5252', '#f97316', '#fde047'],
    yellow: ['#fef9c3', '#facc15', '#f59e0b', '#ffffff'],
    blue: ['#e0f2fe', '#38bdf8', '#3b82f6', '#818cf8'],
    black: ['#f1f5f9', '#cbd5e1', '#818cf8', '#38bdf8'],
    any: ['#ef4444', '#facc15', '#22c55e', '#38bdf8', '#a855f7', '#f472b6'],
    gold: ['#fef3c7', '#fde047', '#f59e0b', '#38bdf8'],
    purple: ['#f3e8ff', '#d8b4fe', '#c084fc', '#38bdf8']
  };

  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function centerOf(el) {
    if (!el || !el.getBoundingClientRect) {
      return { x: window.innerWidth * 0.5, y: window.innerHeight * 0.5, w: 60, h: 60 };
    }
    const r = el.getBoundingClientRect();
    return {
      x: r.left + r.width / 2,
      y: r.top + r.height / 2,
      w: r.width,
      h: r.height
    };
  }

  class GizmosVFXEngine {
    constructor() {
      this.enabled = localStorage.getItem('gizmos_vfx') !== 'off';
      this._motionQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
      this.reducedMotion = Boolean(this._motionQuery && this._motionQuery.matches);
      this.fxCanvas = null;
      this.fxCtx = null;
      this.bgCanvas = null;
      this.bgCtx = null;

      this.particles = [];
      this.rings = [];
      this.bolts = [];
      this.projectiles = [];
      this.beams = [];
      this.floaters = [];
      this.ambientMotes = [];
      this.workshopSparks = [];

      this.rafId = null;
      this.bgRafId = null;
      this.fireworkTimer = null;
      this.fireworkStopTimer = null;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.w = window.innerWidth;
      this.h = window.innerHeight;
      this.comboHideTimer = null;
    }

    init() {
      this.fxCanvas = document.getElementById('fxCanvas');
      this.bgCanvas = document.getElementById('bgVfxCanvas');
      if (this.fxCanvas) this.fxCtx = this.fxCanvas.getContext('2d');
      if (this.bgCanvas) this.bgCtx = this.bgCanvas.getContext('2d');

      this._resize();
      window.addEventListener('resize', () => this._resize());

      if (this._motionQuery && this._motionQuery.addEventListener) {
        this._motionQuery.addEventListener('change', (ev) => {
          this.reducedMotion = ev.matches;
          if (this.reducedMotion) {
            this._clearAll();
          } else if (this.enabled) {
            this._startBgLoop();
          }
        });
      }

      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          if (this.bgRafId) {
            cancelAnimationFrame(this.bgRafId);
            this.bgRafId = null;
          }
        } else if (this.enabled && !this.reducedMotion) {
          this._startBgLoop();
        }
      });

      this._initAmbient();
      if (this.enabled && !this.reducedMotion) {
        this._startBgLoop();
      }
    }

    isEnabled() {
      return this.enabled;
    }

    _canAnimate() {
      return this.enabled && !this.reducedMotion;
    }

    _clearAll() {
      this.stopFireworks();
      this.particles = [];
      this.rings = [];
      this.bolts = [];
      this.projectiles = [];
      this.beams = [];
      this.floaters = [];
      if (this.bgRafId) {
        cancelAnimationFrame(this.bgRafId);
        this.bgRafId = null;
      }
      if (this.fxCtx) this.fxCtx.clearRect(0, 0, this.w, this.h);
      if (this.bgCtx) this.bgCtx.clearRect(0, 0, this.w, this.h);
    }

    toggle() {
      this.enabled = !this.enabled;
      localStorage.setItem('gizmos_vfx', this.enabled ? 'on' : 'off');
      if (!this.enabled) {
        this._clearAll();
      } else if (!this.reducedMotion) {
        this._startBgLoop();
      }
      return this.enabled;
    }

    _resize() {
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.w = window.innerWidth;
      this.h = window.innerHeight;
      for (const c of [this.fxCanvas, this.bgCanvas]) {
        if (!c) continue;
        c.width = Math.floor(this.w * this.dpr);
        c.height = Math.floor(this.h * this.dpr);
        c.style.width = `${this.w}px`;
        c.style.height = `${this.h}px`;
      }
      if (this.fxCtx) this.fxCtx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      if (this.bgCtx) this.bgCtx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }

    _initAmbient() {
      this.ambientMotes = [];
      const colors = ['#6366f1', '#38bdf8', '#fbbf24', '#f472b6', '#34d399'];
      const count = Math.min(34, Math.max(16, Math.floor(this.w / 44)));
      for (let i = 0; i < count; i++) {
        this.ambientMotes.push({
          x: Math.random() * this.w,
          y: Math.random() * this.h,
          vx: (Math.random() - 0.5) * 0.2,
          vy: -0.12 - Math.random() * 0.24,
          r: 1.0 + Math.random() * 2.0,
          alpha: 0.14 + Math.random() * 0.25,
          phase: Math.random() * Math.PI * 2,
          color: pick(colors)
        });
      }
      this.workshopSparks = [];
    }

    _startBgLoop() {
      if (this.bgRafId || !this.bgCtx || document.hidden || !this._canAnimate()) return;
      const tick = (now) => {
        if (!this._canAnimate() || document.hidden) {
          this.bgRafId = null;
          return;
        }
        const ctx = this.bgCtx;
        ctx.clearRect(0, 0, this.w, this.h);

        // 1. Floating laboratory energy motes
        for (const m of this.ambientMotes) {
          m.x += m.vx;
          m.y += m.vy;
          if (m.y < -10) { m.y = this.h + 10; m.x = Math.random() * this.w; }
          if (m.x < -10) m.x = this.w + 10;
          if (m.x > this.w + 10) m.x = -10;

          const twinkle = 0.62 + 0.38 * Math.sin(now * 0.0018 + m.phase);
          ctx.beginPath();
          ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
          ctx.fillStyle = m.color;
          ctx.globalAlpha = m.alpha * twinkle;
          ctx.shadowColor = m.color;
          ctx.shadowBlur = 9;
          ctx.fill();
        }

        // 2. Subtle ambient workshop spark streaks (rare, gentle brass/cyan embers)
        if (this.workshopSparks.length < 7 && Math.random() < 0.032) {
          this.workshopSparks.push({
            x: Math.random() * this.w,
            y: this.h * (0.58 + Math.random() * 0.42),
            vx: (Math.random() - 0.5) * 0.65,
            vy: -0.8 - Math.random() * 1.15,
            life: 75 + Math.random() * 55,
            age: 0,
            color: Math.random() < 0.62 ? '#fbbf24' : '#38bdf8'
          });
        }
        for (let i = this.workshopSparks.length - 1; i >= 0; i--) {
          const s = this.workshopSparks[i];
          s.age += 1;
          if (s.age >= s.life) {
            this.workshopSparks.splice(i, 1);
            continue;
          }
          s.x += s.vx + Math.sin(s.age * 0.08) * 0.25;
          s.y += s.vy;
          const p = s.age / s.life;
          const alpha = Math.sin(p * Math.PI) * 0.36;
          ctx.beginPath();
          ctx.moveTo(s.x, s.y);
          ctx.lineTo(s.x - s.vx * 5, s.y - s.vy * 5.5);
          ctx.strokeStyle = s.color;
          ctx.lineWidth = 1.4;
          ctx.lineCap = 'round';
          ctx.globalAlpha = alpha;
          ctx.shadowColor = s.color;
          ctx.shadowBlur = 8;
          ctx.stroke();
        }

        ctx.globalAlpha = 1;
        ctx.shadowBlur = 0;
        this.bgRafId = requestAnimationFrame(tick);
      };
      this.bgRafId = requestAnimationFrame(tick);
    }

    _ensureFxLoop() {
      if (this.rafId || !this.fxCtx || !this._canAnimate()) return;
      let last = performance.now();
      const step = (now) => {
        const dt = Math.min((now - last) / 1000, 0.05);
        last = now;
        this._updateAndDraw(dt);
        if (
          this.particles.length ||
          this.rings.length ||
          this.bolts.length ||
          this.projectiles.length ||
          this.beams.length ||
          this.floaters.length
        ) {
          this.rafId = requestAnimationFrame(step);
        } else {
          this.fxCtx.clearRect(0, 0, this.w, this.h);
          this.rafId = null;
        }
      };
      this.rafId = requestAnimationFrame(step);
    }

    _updateAndDraw(dt) {
      const ctx = this.fxCtx;
      ctx.clearRect(0, 0, this.w, this.h);

      // 1. Beams
      for (let i = this.beams.length - 1; i >= 0; i--) {
        const b = this.beams[i];
        b.age += dt;
        const p = b.age / b.life;
        if (p >= 1) { this.beams.splice(i, 1); continue; }
        const alpha = Math.sin(p * Math.PI);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = b.color;
        ctx.lineWidth = b.width * (1 - p * 0.5);
        ctx.globalAlpha = alpha * 0.85;
        ctx.shadowColor = b.color;
        ctx.shadowBlur = 18;
        ctx.beginPath();
        ctx.moveTo(b.x1, b.y1);
        ctx.quadraticCurveTo(b.cx, b.cy, b.x2, b.y2);
        ctx.stroke();
        ctx.restore();
      }

      // 2. Projectiles (flying glowing energy marbles with comet trails)
      for (let i = this.projectiles.length - 1; i >= 0; i--) {
        const pr = this.projectiles[i];
        pr.age += dt;
        const t = Math.min(1, pr.age / pr.dur);
        const ease = 1 - Math.pow(1 - t, 3);
        const inv = 1 - ease;
        const x = inv * inv * pr.x1 + 2 * inv * ease * pr.cx + ease * ease * pr.x2;
        const y = inv * inv * pr.y1 + 2 * inv * ease * pr.cy + ease * ease * pr.y2;

        // Emit color-matched luminous marble trail sparks
        for (let k = 0; k < 2; k++) {
          if (Math.random() < 0.78) {
            this.particles.push({
              x: x + (Math.random() - 0.5) * 7,
              y: y + (Math.random() - 0.5) * 7,
              vx: (Math.random() - 0.5) * 62,
              vy: (Math.random() - 0.5) * 62,
              r: 1.8 + Math.random() * 2.8,
              color: pick(pr.palette),
              life: 0.24 + Math.random() * 0.22,
              age: 0,
              gravity: 38,
              drag: 2.0,
              shape: Math.random() < 0.5 ? 'spark' : 'circle'
            });
          }
        }

        // Draw luminous glass marble orb with specular highlight
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const grad = ctx.createRadialGradient(x - 3, y - 3, 1.5, x, y, pr.radius * 1.65);
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.35, pr.color);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(x, y, pr.radius * 1.65, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        if (t >= 1) {
          this.burst(pr.x2, pr.y2, pr.colorKey, 20, 1.05);
          if (pr.onArrive) pr.onArrive();
          this.projectiles.splice(i, 1);
        }
      }

      // 3. Electric Shockwave Rings
      for (let i = this.rings.length - 1; i >= 0; i--) {
        const rg = this.rings[i];
        rg.age += dt;
        if (rg.age < 0) continue; // delayed staggered ring
        const p = rg.age / rg.life;
        if (p >= 1) { this.rings.splice(i, 1); continue; }
        const ease = 1 - Math.pow(1 - p, 2.5);
        const rad = rg.r0 + (rg.r1 - rg.r0) * ease;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = rg.color;
        ctx.lineWidth = rg.lineWidth * (1 - p);
        ctx.globalAlpha = (1 - p) * 0.88;
        ctx.shadowColor = rg.color;
        ctx.shadowBlur = 16;
        ctx.beginPath();
        ctx.arc(rg.x, rg.y, rad, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // 4. Electric Cyan/Gold Lightning Bolts
      for (let i = this.bolts.length - 1; i >= 0; i--) {
        const b = this.bolts[i];
        b.age += dt;
        const p = b.age / b.life;
        if (p >= 1) { this.bolts.splice(i, 1); continue; }
        const alpha = (1 - p) * (0.72 + 0.28 * Math.sin(p * 38));
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = b.color;
        ctx.lineWidth = b.width * (1 - p * 0.4);
        ctx.globalAlpha = alpha;
        ctx.shadowColor = b.color;
        ctx.shadowBlur = 16;
        ctx.beginPath();
        b.pts.forEach((pt, idx) => {
          if (idx === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        });
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(1, b.width * 0.35);
        ctx.globalAlpha = alpha * 0.92;
        ctx.stroke();
        ctx.restore();
      }

      // 5. Particles (sparks, marble glints, victory confetti)
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const pt = this.particles[i];
        pt.age += dt;
        const p = pt.age / pt.life;
        if (p >= 1) { this.particles.splice(i, 1); continue; }
        pt.vy += (pt.gravity || 0) * dt;
        pt.vx *= 1 - (pt.drag || 1.6) * dt;
        pt.vy *= 1 - (pt.drag || 1.6) * dt;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        if (pt.rot !== undefined) pt.rot += (pt.vrot || 0) * dt;

        const alpha = p < 0.15 ? p / 0.15 : 1 - (p - 0.15) / 0.85;
        ctx.save();
        ctx.globalAlpha = Math.max(0, alpha);
        if (pt.shape === 'confetti') {
          ctx.translate(pt.x, pt.y);
          ctx.rotate(pt.rot);
          ctx.fillStyle = pt.color;
          ctx.fillRect(-pt.r, -pt.r * 0.48, pt.r * 2.1, pt.r * 0.96);
        } else if (pt.shape === 'spark') {
          ctx.globalCompositeOperation = 'lighter';
          ctx.strokeStyle = pt.color;
          ctx.lineWidth = pt.r;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(pt.x, pt.y);
          ctx.lineTo(pt.x - pt.vx * 0.036, pt.y - pt.vy * 0.036);
          ctx.stroke();
        } else {
          ctx.globalCompositeOperation = 'lighter';
          ctx.fillStyle = pt.color;
          ctx.shadowColor = pt.color;
          ctx.shadowBlur = 9;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, Math.max(0.5, pt.r * (1 - p * 0.5)), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 6. Floating Juice Texts
      for (let i = this.floaters.length - 1; i >= 0; i--) {
        const fl = this.floaters[i];
        fl.age += dt;
        const p = fl.age / fl.life;
        if (p >= 1) { this.floaters.splice(i, 1); continue; }
        fl.y += fl.vy * dt;
        fl.vy *= 0.94;
        const alpha = p < 0.18 ? p / 0.18 : (p > 0.72 ? (1 - p) / 0.28 : 1);
        const scale = p < 0.16 ? 0.72 + (p / 0.16) * 0.4 : 1.0 + Math.max(0, 0.12 - (p - 0.16) * 0.3);
        ctx.save();
        ctx.translate(fl.x, fl.y);
        ctx.scale(scale, scale);
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.font = `900 ${fl.size}px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(8, 12, 22, 0.88)';
        ctx.strokeText(fl.text, 0, 0);
        ctx.fillStyle = fl.color;
        ctx.shadowColor = fl.color;
        ctx.shadowBlur = 12;
        ctx.fillText(fl.text, 0, 0);
        ctx.restore();
      }
    }

    burst(x, y, colorKey = 'gold', count = 24, power = 1.0) {
      if (!this._canAnimate()) return;
      const palette = COLOR_PALETTE[colorKey] || COLOR_PALETTE.gold;
      for (let i = 0; i < count; i++) {
        const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
        const spd = (95 + Math.random() * 245) * power;
        this.particles.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          r: 1.8 + Math.random() * 3.0,
          color: pick(palette),
          life: 0.36 + Math.random() * 0.42,
          age: 0,
          gravity: 115,
          drag: 2.2,
          shape: Math.random() < 0.58 ? 'spark' : 'circle'
        });
      }
      this.rings.push({
        x,
        y,
        r0: 8,
        r1: 60 * power,
        color: COLOR_HEX[colorKey] || '#fbbf24',
        lineWidth: 3.5,
        life: 0.42,
        age: 0
      });
      this._ensureFxLoop();
    }

    clickRipple(x, y, colorKey = 'cyan') {
      if (!this._canAnimate()) return;
      this.rings.push({
        x,
        y,
        r0: 4,
        r1: 42,
        color: COLOR_HEX[colorKey] || '#38bdf8',
        lineWidth: 2.5,
        life: 0.32,
        age: 0
      });
      this._ensureFxLoop();
    }

    floatText(x, y, text, color = '#fde047', size = 18) {
      if (!this._canAnimate()) return;
      this.floaters.push({
        x,
        y,
        text,
        color,
        size,
        vy: -78,
        life: 1.05,
        age: 0
      });
      this._ensureFxLoop();
    }

    marbleFly(fromEl, toEl, color = 'blue') {
      if (!this._canAnimate()) return;
      const a = centerOf(fromEl);
      const b = centerOf(toEl);
      const midX = (a.x + b.x) / 2;
      const midY = Math.min(a.y, b.y) - 85;

      this.burst(a.x, a.y, color, 14, 0.7);
      this.projectiles.push({
        x1: a.x,
        y1: a.y,
        cx: midX,
        cy: midY,
        x2: b.x,
        y2: b.y,
        radius: 12,
        color: COLOR_HEX[color] || '#38bdf8',
        colorKey: color,
        palette: COLOR_PALETTE[color] || COLOR_PALETTE.blue,
        dur: 0.4,
        age: 0
      });
      this._ensureFxLoop();
    }

    buildBurst(el, color = 'blue', level = 1, vp = 0) {
      if (!this._canAnimate()) return;
      const c = centerOf(el);
      const power = level >= 3 ? 1.55 : level === 2 ? 1.25 : 1.0;
      const count = level >= 3 ? 48 : level === 2 ? 32 : 24;
      this.burst(c.x, c.y, color, count, power);
      if (level >= 2 || color === 'any') {
        this.rings.push({
          x: c.x,
          y: c.y,
          r0: 14,
          r1: 118 * power,
          color: color === 'any' ? '#f472b6' : '#fde047',
          lineWidth: 4.5,
          life: 0.56,
          age: 0
        });
      }
      if (vp > 0) {
        this.floatText(c.x, c.y - 16, `+${vp} ★`, '#fde047', level >= 3 ? 24 : 19);
      } else {
        this.floatText(c.x, c.y - 16, '✨ 建造成功!', '#6ee7b7', 17);
      }
      if (level >= 3) this.screenShake(5);
      this._ensureFxLoop();
    }

    fileBeam(fromEl, toEl, color = 'gold') {
      if (!this._canAnimate()) return;
      const a = centerOf(fromEl);
      const b = centerOf(toEl);
      this.beams.push({
        x1: a.x,
        y1: a.y,
        cx: (a.x + b.x) / 2,
        cy: Math.min(a.y, b.y) - 60,
        x2: b.x,
        y2: b.y,
        color: '#fbbf24',
        width: 5,
        life: 0.42,
        age: 0
      });
      this.burst(b.x, b.y, color, 16, 0.85);
      this.floatText(a.x, a.y - 10, '📁 已存档', '#fde68a', 16);
      this._ensureFxLoop();
    }

    researchScan(el, level = 1) {
      if (!this._canAnimate()) return;
      const c = centerOf(el);
      const col = level === 3 ? '#c084fc' : level === 2 ? '#38bdf8' : '#94a3b8';
      for (let i = 0; i < 2; i++) {
        this.rings.push({
          x: c.x,
          y: c.y,
          r0: 10 + i * 12,
          r1: 92 + i * 28,
          color: col,
          lineWidth: 3,
          life: 0.45 + i * 0.12,
          age: -i * 0.06
        });
      }
      this.burst(c.x, c.y, level === 3 ? 'any' : 'blue', 16, 0.85);
      this._ensureFxLoop();
    }

    _makeBolt(x1, y1, x2, y2, jitter = 24) {
      const pts = [{ x: x1, y: y1 }];
      const steps = 6;
      for (let i = 1; i < steps; i++) {
        const t = i / steps;
        pts.push({
          x: x1 + (x2 - x1) * t + (Math.random() - 0.5) * jitter,
          y: y1 + (y2 - y1) * t + (Math.random() - 0.5) * jitter
        });
      }
      pts.push({ x: x2, y: y2 });
      return pts;
    }

    triggerLightning(el, combo = 1) {
      if (!this._canAnimate()) return;
      const c = centerOf(el);
      const count = Math.min(2 + combo, 6);
      for (let i = 0; i < count; i++) {
        const ang = (Math.PI * 2 * i) / count + Math.random() * 0.7;
        const len = 72 + Math.random() * 92 + combo * 16;
        this.bolts.push({
          pts: this._makeBolt(c.x, c.y, c.x + Math.cos(ang) * len, c.y + Math.sin(ang) * len, 22),
          color: i % 2 === 0 ? '#fde047' : '#38bdf8',
          width: 3.3,
          life: 0.36,
          age: 0
        });
      }
      // Dual counter-phased electric cyan & gold shockwave rings
      this.rings.push({
        x: c.x,
        y: c.y,
        r0: 10,
        r1: 84 + combo * 12,
        color: '#fbbf24',
        lineWidth: 3.6,
        life: 0.44,
        age: 0
      });
      this.rings.push({
        x: c.x,
        y: c.y,
        r0: 14,
        r1: 112 + combo * 16,
        color: '#38bdf8',
        lineWidth: 2.8,
        life: 0.52,
        age: -0.07
      });
      this.burst(c.x, c.y, combo >= 4 ? 'any' : 'gold', 24 + combo * 4, 1.0 + combo * 0.12);
      this._ensureFxLoop();
    }

    comboBanner(combo) {
      if (!this.enabled || combo < 2) return;
      const overlay = document.getElementById('comboOverlay');
      if (!overlay) return;
      let label = `⚡ 连锁反应 ×${combo}！`;
      let cls = 'combo-tier-1';
      if (combo >= 5) {
        label = `💥 超载核爆 · 连锁反应 ×${combo}！！`;
        cls = 'combo-tier-3';
        this.screenShake(7);
      } else if (combo >= 3) {
        label = `🔥 高能连锁反应 ×${combo}！`;
        cls = 'combo-tier-2';
        this.screenShake(4);
      }
      overlay.className = `combo-overlay show ${cls}`;
      overlay.innerHTML = `<div class="combo-pill">${label}</div>`;
      if (this.comboHideTimer) clearTimeout(this.comboHideTimer);
      this.comboHideTimer = setTimeout(() => {
        overlay.classList.remove('show');
      }, 1450);

      // Electric cyan + gold center shockwaves on chain combos
      if (this._canAnimate() && combo >= 2) {
        this.rings.push({
          x: this.w * 0.5,
          y: this.h * 0.34,
          r0: 24,
          r1: Math.min(this.w, this.h) * (combo >= 3 ? 0.44 : 0.28),
          color: combo >= 5 ? '#f472b6' : '#fbbf24',
          lineWidth: 4.5,
          life: 0.62,
          age: 0
        });
        this.rings.push({
          x: this.w * 0.5,
          y: this.h * 0.34,
          r0: 18,
          r1: Math.min(this.w, this.h) * (combo >= 3 ? 0.36 : 0.22),
          color: '#38bdf8',
          lineWidth: 3.2,
          life: 0.56,
          age: -0.08
        });
        this._ensureFxLoop();
      }
    }

    screenShake(px = 4) {
      if (!this._canAnimate()) return;
      const gv = document.getElementById('gameView');
      if (!gv) return;
      gv.style.setProperty('--shake-px', `${px}px`);
      gv.classList.remove('vfx-shake');
      void gv.offsetWidth;
      gv.classList.add('vfx-shake');
      setTimeout(() => gv.classList.remove('vfx-shake'), 320);
    }

    turnSweep() {
      if (!this._canAnimate()) return;
      const b = document.getElementById('turnBanner');
      if (!b) return;
      b.classList.remove('turn-sweep');
      void b.offsetWidth;
      b.classList.add('turn-sweep');
    }

    endgameShockwave() {
      if (!this._canAnimate()) return;
      this.rings.push({
        x: this.w * 0.5,
        y: this.h * 0.4,
        r0: 20,
        r1: Math.max(this.w, this.h) * 0.65,
        color: '#ef4444',
        lineWidth: 6,
        life: 0.85,
        age: 0
      });
      this.rings.push({
        x: this.w * 0.5,
        y: this.h * 0.4,
        r0: 16,
        r1: Math.max(this.w, this.h) * 0.52,
        color: '#fbbf24',
        lineWidth: 4,
        life: 0.72,
        age: -0.1
      });
      this.screenShake(6);
      this._ensureFxLoop();
    }

    victoryFireworks() {
      if (!this._canAnimate()) return;
      this.stopFireworks();
      let wave = 0;
      const launch = (xRatio = null, yRatio = null) => {
        if (!this._canAnimate()) return;
        const x = this.w * (xRatio !== null ? xRatio : (0.16 + Math.random() * 0.68));
        const y = this.h * (yRatio !== null ? yRatio : (0.14 + Math.random() * 0.42));
        const palette = wave % 2 === 0 ? COLOR_PALETTE.any : COLOR_PALETTE.gold;
        wave += 1;
        for (let i = 0; i < 38; i++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 75 + Math.random() * 255;
          this.particles.push({
            x,
            y,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd - 48,
            r: 3 + Math.random() * 4,
            color: pick(palette),
            life: 0.95 + Math.random() * 0.75,
            age: 0,
            gravity: 205,
            drag: 1.38,
            shape: Math.random() < 0.55 ? 'confetti' : 'spark',
            rot: Math.random() * Math.PI * 2,
            vrot: (Math.random() - 0.5) * 12
          });
        }
        this.rings.push({
          x,
          y,
          r0: 6,
          r1: 96,
          color: pick(palette),
          lineWidth: 3.4,
          life: 0.54,
          age: 0
        });
        this._ensureFxLoop();
      };
      // Multi-wave opening salvo (left, right, center crown)
      launch(0.28, 0.28);
      setTimeout(() => launch(0.72, 0.26), 220);
      setTimeout(() => launch(0.5, 0.2), 460);
      this.fireworkTimer = setInterval(() => launch(), 980);
      this.fireworkStopTimer = setTimeout(() => this.stopFireworks(), 8800);
    }

    stopFireworks() {
      if (this.fireworkTimer) {
        clearInterval(this.fireworkTimer);
        this.fireworkTimer = null;
      }
      if (this.fireworkStopTimer) {
        clearTimeout(this.fireworkStopTimer);
        this.fireworkStopTimer = null;
      }
    }
  }

  window.GizmosVFX = new GizmosVFXEngine();
})();
