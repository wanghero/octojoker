import type { Screen } from '../types';
import { getSpriteCanvas } from './pixelSprites';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  gravity: number;
  shape: 'square' | 'ring' | 'spark' | 'coin';
}

interface LightningBolt {
  points: { x: number; y: number }[];
  color: string;
  life: number;
  maxLife: number;
  width: number;
}

interface PillarFx {
  x: number;
  bottomY: number;
  height: number;
  width: number;
  life: number;
  maxLife: number;
  colorCore: string;
  colorOuter: string;
}

interface Bubble {
  x: number;
  y: number;
  r: number;
  speed: number;
  phase: number;
}

interface Fish {
  x: number;
  y: number;
  speed: number;
  dir: 1 | -1;
  color: string;
}

interface IrisTransition {
  active: boolean;
  phase: 'closing' | 'opening';
  progress: number; // 0..1
  onMidpoint?: () => void;
  midpointFired: boolean;
}

export class AbyssBackdrop {
  private bgCanvas: HTMLCanvasElement;
  private fxCanvas: HTMLCanvasElement;
  private irisCanvas: HTMLCanvasElement;
  private bgCtx: CanvasRenderingContext2D;
  private fxCtx: CanvasRenderingContext2D;
  private irisCtx: CanvasRenderingContext2D;
  private screen: Screen = 'menu';
  private rafId = 0;
  private lastTime = 0;
  private time = 0;
  private width = 1280;
  private height = 720;

  private particles: Particle[] = [];
  private bolts: LightningBolt[] = [];
  private pillars: PillarFx[] = [];
  private bubbles: Bubble[] = [];
  private fishes: Fish[] = [];
  private flashAlpha = 0;
  private flashColor = '#ffffff';
  private shakeIntensity = 0;
  private shakeContainer: HTMLElement | null = null;
  private iris: IrisTransition = {
    active: false,
    phase: 'closing',
    progress: 0,
    midpointFired: false,
  };

  // Precomputed skyline towers
  private towers = [
    { rx: 0.06, rw: 0.045, rh: 0.34, win: [{ ry: 0.14, rx: 0.55 }] },
    { rx: 0.115, rw: 0.055, rh: 0.44, win: [{ ry: 0.12, rx: 0.35 }, { ry: 0.3, rx: 0.6 }] },
    { rx: 0.18, rw: 0.04, rh: 0.28, win: [] },
    { rx: 0.255, rw: 0.05, rh: 0.54, win: [{ ry: 0.16, rx: 0.5 }] },
    { rx: 0.315, rw: 0.06, rh: 0.38, win: [{ ry: 0.25, rx: 0.4 }] },
    { rx: 0.39, rw: 0.045, rh: 0.26, win: [] },
    { rx: 0.62, rw: 0.055, rh: 0.36, win: [] },
    { rx: 0.685, rw: 0.055, rh: 0.5, win: [{ ry: 0.18, rx: 0.45 }] },
    { rx: 0.75, rw: 0.05, rh: 0.32, win: [] },
    { rx: 0.81, rw: 0.055, rh: 0.45, win: [{ ry: 0.14, rx: 0.5 }] },
    { rx: 0.88, rw: 0.06, rh: 0.39, win: [{ ry: 0.24, rx: 0.3 }] },
  ];

  constructor(
    bgCanvas: HTMLCanvasElement,
    fxCanvas: HTMLCanvasElement,
    shakeContainer: HTMLElement,
    irisCanvas?: HTMLCanvasElement,
  ) {
    this.bgCanvas = bgCanvas;
    this.fxCanvas = fxCanvas;
    this.irisCanvas = irisCanvas ?? fxCanvas;
    this.bgCtx = bgCanvas.getContext('2d')!;
    this.fxCtx = fxCanvas.getContext('2d')!;
    this.irisCtx = this.irisCanvas.getContext('2d')!;
    this.shakeContainer = shakeContainer;

    for (let i = 0; i < 28; i++) {
      this.bubbles.push({
        x: Math.random(),
        y: Math.random(),
        r: Math.random() > 0.6 ? 3 : 2,
        speed: 0.02 + Math.random() * 0.04,
        phase: Math.random() * Math.PI * 2,
      });
    }

    for (let i = 0; i < 5; i++) {
      this.fishes.push({
        x: 0.04 + Math.random() * 0.2,
        y: 0.62 + i * 0.032,
        speed: 0.015 + Math.random() * 0.018,
        dir: 1,
        color: i % 2 === 0 ? '#74b9ff' : '#9ad5ff',
      });
    }

    this.resize();
    window.addEventListener('resize', this.resize);
    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  setScreen(screen: Screen) {
    this.screen = screen;
  }

  private resize = () => {
    const parent = this.bgCanvas.parentElement;
    const rect = parent ? parent.getBoundingClientRect() : { width: window.innerWidth, height: window.innerHeight };
    this.width = Math.max(320, Math.floor(rect.width));
    this.height = Math.max(320, Math.floor(rect.height));

    // Pixelated internal resolution (~1/2 scale for crisp retro aesthetic without blur)
    const pixelScale = this.width >= 900 ? 2 : 1.5;
    const bw = Math.floor(this.width / pixelScale);
    const bh = Math.floor(this.height / pixelScale);

    this.bgCanvas.width = bw;
    this.bgCanvas.height = bh;
    this.fxCanvas.width = bw;
    this.fxCanvas.height = bh;
    if (this.irisCanvas !== this.fxCanvas) {
      this.irisCanvas.width = bw;
      this.irisCanvas.height = bh;
    }
    this.bgCtx.imageSmoothingEnabled = false;
    this.fxCtx.imageSmoothingEnabled = false;
    this.irisCtx.imageSmoothingEnabled = false;
  };

  private toPx(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.fxCanvas.getBoundingClientRect();
    const rx = (clientX - rect.left) / Math.max(1, rect.width);
    const ry = (clientY - rect.top) / Math.max(1, rect.height);
    return {
      x: rx * this.fxCanvas.width,
      y: ry * this.fxCanvas.height,
    };
  }

  triggerCardPop(clientX: number, clientY: number, color = '#60a5fa') {
    const { x, y } = this.toPx(clientX, clientY);
    for (let i = 0; i < 10; i++) {
      const a = (Math.PI * 2 * i) / 10 + Math.random() * 0.3;
      const spd = 28 + Math.random() * 55;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 15,
        size: Math.random() > 0.5 ? 3 : 2,
        color,
        life: 0,
        maxLife: 0.35 + Math.random() * 0.2,
        gravity: 90,
        shape: 'square',
      });
    }
  }

  triggerTreasureBurst(clientX?: number, clientY?: number) {
    const w = this.fxCanvas.width;
    const h = this.fxCanvas.height;
    const x = clientX !== undefined ? this.toPx(clientX, clientY ?? h / 2).x : w * 0.42;
    const y = clientY !== undefined ? this.toPx(clientX ?? w / 2, clientY).y : h * 0.36;
    const palette = ['#f5c351', '#fef08a', '#fb923c', '#ffffff'];
    for (let i = 0; i < 28; i++) {
      const a = -Math.PI * 0.9 + Math.random() * Math.PI * 0.8;
      const spd = 45 + Math.random() * 110;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 30,
        size: i % 3 === 0 ? 4 : 3,
        color: palette[i % palette.length],
        life: 0,
        maxLife: 0.65 + Math.random() * 0.35,
        gravity: 210,
        shape: i % 4 === 0 ? 'coin' : 'square',
      });
    }
  }

  /**
   * Tiered explosion visual scaling with Multiplier:
   * <4: gentle splash
   * 4-9: Surge (emerald wave + sparkles)
   * 10-19: Riptide (cyan bolts + shockwave)
   * 20-39: Tempest (violet lightning from sky + strong shake)
   * 40-79: Tsunami (fiery rocket pillar + star burst + flash)
   * >=80: Abyssal Nova (multi lightning + giant plasma pillar + rainbow pixel storm)
   */
  triggerExplosion(mult: number, normX = 0.5, normY = 0.46) {
    const w = this.fxCanvas.width;
    const h = this.fxCanvas.height;
    const cx = w * normX;
    const cy = h * normY;

    const addBurst = (count: number, colors: string[], speedMax: number, lifeMax = 0.75) => {
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 25 + Math.random() * speedMax;
        this.particles.push({
          x: cx + (Math.random() - 0.5) * 18,
          y: cy + (Math.random() - 0.5) * 14,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 20,
          size: Math.random() > 0.6 ? 4 : 2.5,
          color: colors[Math.floor(Math.random() * colors.length)],
          life: 0,
          maxLife: 0.4 + Math.random() * lifeMax,
          gravity: 120,
          shape: 'square',
        });
      }
    };

    const addRing = (color: string, maxLife = 0.5) => {
      this.particles.push({
        x: cx,
        y: cy,
        vx: 0,
        vy: 0,
        size: 10,
        color,
        life: 0,
        maxLife,
        gravity: 0,
        shape: 'ring',
      });
    };

    const addLightning = (targetX: number, targetY: number, color: string, width = 3) => {
      const pts: { x: number; y: number }[] = [{ x: targetX + (Math.random() - 0.5) * 35, y: 0 }];
      const steps = 9;
      for (let i = 1; i < steps; i++) {
        const t = i / steps;
        pts.push({
          x: pts[0].x + (targetX - pts[0].x) * t + (Math.random() - 0.5) * 26,
          y: targetY * t,
        });
      }
      pts.push({ x: targetX, y: targetY });
      this.bolts.push({ points: pts, color, life: 0, maxLife: 0.42, width });
    };

    if (mult >= 80) {
      // Abyssal Nova
      this.shakeIntensity = 14;
      this.flashAlpha = 0.52;
      this.flashColor = '#fef08a';
      addLightning(cx, cy, '#93c5fd', 4);
      addLightning(cx - 38, cy + 8, '#e879f9', 3);
      addLightning(cx + 38, cy + 8, '#fde047', 3);
      this.pillars.push({
        x: cx,
        bottomY: cy + 30,
        height: h * 0.72,
        width: 34,
        life: 0,
        maxLife: 0.85,
        colorCore: '#fff7d6',
        colorOuter: '#f97316',
      });
      addRing('#fde047', 0.65);
      addRing('#c084fc', 0.85);
      addBurst(110, ['#fde047', '#f97316', '#ef4444', '#c084fc', '#38bdf8', '#ffffff'], 195, 1.0);
    } else if (mult >= 40) {
      // Tsunami / Rocket Pillar
      this.shakeIntensity = 10;
      this.flashAlpha = 0.38;
      this.flashColor = '#fed7aa';
      addLightning(cx, cy, '#7dd3fc', 3);
      this.pillars.push({
        x: cx,
        bottomY: cy + 25,
        height: h * 0.62,
        width: 24,
        life: 0,
        maxLife: 0.7,
        colorCore: '#fef9c3',
        colorOuter: '#fb923c',
      });
      addRing('#fb923c', 0.55);
      addBurst(80, ['#fb923c', '#facc15', '#f43f5e', '#38bdf8', '#ffffff'], 165, 0.85);
    } else if (mult >= 20) {
      // Tempest
      this.shakeIntensity = 7;
      this.flashAlpha = 0.25;
      this.flashColor = '#e9d5ff';
      addLightning(cx, cy, '#c084fc', 3);
      addLightning(cx + 22, cy, '#7dd3fc', 2);
      addRing('#a855f7', 0.5);
      addBurst(58, ['#c084fc', '#60a5fa', '#fde047', '#ffffff'], 135, 0.75);
    } else if (mult >= 10) {
      // Riptide
      this.shakeIntensity = 4.5;
      this.flashAlpha = 0.16;
      this.flashColor = '#bae6fd';
      addLightning(cx, cy, '#38bdf8', 2);
      addRing('#38bdf8', 0.45);
      addBurst(40, ['#38bdf8', '#60a5fa', '#4ade80', '#ffffff'], 110, 0.65);
    } else if (mult >= 4) {
      // Surge
      this.shakeIntensity = 2.5;
      addRing('#4ade80', 0.42);
      addBurst(26, ['#4ade80', '#38bdf8', '#fef08a'], 82, 0.55);
    } else {
      addBurst(14, ['#60a5fa', '#f5c351', '#ffffff'], 58, 0.4);
    }
  }

  triggerWinFireworks() {
    const w = this.fxCanvas.width;
    const h = this.fxCanvas.height;
    this.pillars.push({
      x: w * 0.5,
      bottomY: h * 0.65,
      height: h * 0.6,
      width: 22,
      life: 0,
      maxLife: 0.75,
      colorCore: '#fffbeb',
      colorOuter: '#f97316',
    });
    const pts = [
      { x: w * 0.48, y: 0 },
      { x: w * 0.51, y: h * 0.15 },
      { x: w * 0.49, y: h * 0.3 },
      { x: w * 0.52, y: h * 0.44 },
      { x: w * 0.5, y: h * 0.55 },
    ];
    this.bolts.push({ points: pts, color: '#93c5fd', life: 0, maxLife: 0.55, width: 3 });
    this.triggerExplosion(45, 0.5, 0.36);
  }

  triggerIrisTransition(onMidpoint: () => void) {
    if (this.iris.active) {
      onMidpoint();
      return;
    }
    this.iris = {
      active: true,
      phase: 'closing',
      progress: 0,
      onMidpoint,
      midpointFired: false,
    };
  }

  private loop = (now: number) => {
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;
    this.time += dt;

    this.update(dt);
    this.renderBackground();
    this.renderEffects();

    this.rafId = requestAnimationFrame(this.loop);
  };

  private update(dt: number) {
    // Bubbles
    for (const b of this.bubbles) {
      b.y -= b.speed * dt;
      if (b.y < -0.05) {
        b.y = 1.05;
        b.x = Math.random();
      }
    }

    // Menu fishes
    for (const f of this.fishes) {
      f.x += f.speed * f.dir * dt;
      if (f.x > 0.28) f.dir = -1;
      if (f.x < 0.02) f.dir = 1;
    }

    // Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      if (p.shape === 'ring') {
        p.size += 220 * dt;
      } else {
        p.vy += p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
    }

    // Bolts
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      this.bolts[i].life += dt;
      if (this.bolts[i].life >= this.bolts[i].maxLife) {
        this.bolts.splice(i, 1);
      }
    }

    // Pillars
    for (let i = this.pillars.length - 1; i >= 0; i--) {
      this.pillars[i].life += dt;
      if (this.pillars[i].life >= this.pillars[i].maxLife) {
        this.pillars.splice(i, 1);
      }
    }

    // Flash & screen shake
    if (this.flashAlpha > 0) {
      this.flashAlpha = Math.max(0, this.flashAlpha - dt * 1.4);
    }

    if (this.shakeIntensity > 0.1 && this.shakeContainer) {
      const sx = (Math.random() - 0.5) * this.shakeIntensity * 2;
      const sy = (Math.random() - 0.5) * this.shakeIntensity * 2;
      this.shakeContainer.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0)`;
      this.shakeIntensity *= Math.pow(0.04, dt);
    } else if (this.shakeContainer && this.shakeIntensity > 0) {
      this.shakeIntensity = 0;
      this.shakeContainer.style.transform = '';
    }

    // Iris transition
    if (this.iris.active) {
      const speed = 3.2;
      this.iris.progress += dt * speed;
      if (this.iris.phase === 'closing' && this.iris.progress >= 1) {
        if (!this.iris.midpointFired) {
          this.iris.midpointFired = true;
          this.iris.onMidpoint?.();
        }
        this.iris.phase = 'opening';
        this.iris.progress = 0;
      } else if (this.iris.phase === 'opening' && this.iris.progress >= 1) {
        this.iris.active = false;
      }
    }
  }

  private renderBackground() {
    const ctx = this.bgCtx;
    const w = this.bgCanvas.width;
    const h = this.bgCanvas.height;

    // 1. Deep ocean gradient sky
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#0d1b3e');
    grad.addColorStop(0.55, '#0a1430');
    grad.addColorStop(1, '#060c1f');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // 2. Diagonal pixel god rays (iconic striped underwater shafts)
    ctx.save();
    const rayXPositions = [0.16, 0.34, 0.52, 0.78];
    const rayWidths = [0.075, 0.055, 0.085, 0.045];
    for (let i = 0; i < rayXPositions.length; i++) {
      const sway = Math.sin(this.time * 0.35 + i * 1.4) * 8;
      const xTop = w * rayXPositions[i] + sway;
      const rw = w * rayWidths[i];
      ctx.fillStyle = 'rgba(72, 118, 196, 0.13)';
      ctx.beginPath();
      ctx.moveTo(xTop, 0);
      ctx.lineTo(xTop + rw, 0);
      ctx.lineTo(xTop + rw - w * 0.16, h * 0.85);
      ctx.lineTo(xTop - w * 0.16, h * 0.85);
      ctx.closePath();
      ctx.fill();
    }
    // Subtle scanline hatching across rays
    ctx.fillStyle = 'rgba(8, 16, 38, 0.25)';
    for (let y = 0; y < h * 0.85; y += 3) {
      ctx.fillRect(0, y, w, 1);
    }
    ctx.restore();

    // 3. Large pixelated moon (top right)
    const moonX = Math.floor(w * 0.71);
    const moonY = Math.floor(h * 0.21);
    const moonR = Math.floor(Math.min(w, h) * 0.115);

    // Outer pixel glow rings
    ctx.fillStyle = 'rgba(130, 175, 235, 0.12)';
    ctx.beginPath();
    ctx.arc(moonX, moonY, moonR + 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(160, 200, 245, 0.18)';
    ctx.beginPath();
    ctx.arc(moonX, moonY, moonR + 6, 0, Math.PI * 2);
    ctx.fill();

    // Moon disk
    ctx.fillStyle = '#c5dcf5';
    ctx.beginPath();
    ctx.arc(moonX, moonY, moonR, 0, Math.PI * 2);
    ctx.fill();

    // Moon craters (separate paths so craters remain crisp circles)
    ctx.fillStyle = '#a3c1e3';
    const craters = [
      { dx: -0.28, dy: -0.22, r: 0.18 },
      { dx: 0.24, dy: 0.28, r: 0.24 },
      { dx: 0.34, dy: -0.15, r: 0.11 },
    ];
    for (const c of craters) {
      ctx.beginPath();
      ctx.arc(moonX + moonR * c.dx, moonY + moonR * c.dy, moonR * c.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. Sunken Atlantis skyline towers
    const baseLine = Math.floor(h * 0.82);
    for (const tw of this.towers) {
      const tx = Math.floor(tw.rx * w);
      const twW = Math.floor(tw.rw * w);
      const twH = Math.floor(tw.rh * h);
      const ty = baseLine - twH;

      ctx.fillStyle = '#111e3f';
      ctx.fillRect(tx, ty, twW, twH + 30);
      // Spire cap
      ctx.fillRect(tx + Math.floor(twW * 0.35), ty - 8, Math.max(3, Math.floor(twW * 0.3)), 8);

      // Faint left highlight rim
      ctx.fillStyle = '#192a54';
      ctx.fillRect(tx, ty, 2, twH);

      // Glowing mint windows
      for (const win of tw.win) {
        const pulse = 0.65 + 0.35 * Math.sin(this.time * 1.8 + tx);
        ctx.fillStyle = `rgba(110, 245, 190, ${pulse.toFixed(2)})`;
        ctx.fillRect(
          tx + Math.floor(twW * win.rx),
          ty + Math.floor(twH * win.ry),
          3,
          5,
        );
      }
    }

    // 5. Menu-exclusive mystical elements (magic circle, torches, eyeball, purple jellyfish, fishes)
    if (this.screen === 'menu') {
      this.drawMagicCircle(ctx, w * 0.5, h * 0.39, Math.min(w, h) * 0.22);
      this.drawTorch(ctx, Math.floor(w * 0.08), Math.floor(h * 0.44));
      this.drawTorch(ctx, Math.floor(w * 0.91), Math.floor(h * 0.44));
      this.drawFloatingJelly(ctx, w * 0.87, h * 0.56 + Math.sin(this.time * 1.7) * 6);

      // Floating eyeball on left
      const eyeSprite = getSpriteCanvas('eyeball', 2);
      const eyeY = h * 0.2 + Math.sin(this.time * 2.1) * 6;
      ctx.drawImage(eyeSprite, Math.floor(w * 0.045), Math.floor(eyeY));

      // Small pixel fish school
      for (const f of this.fishes) {
        const fx = Math.floor(f.x * w);
        const fy = Math.floor(f.y * h + Math.sin(this.time * 3 + f.y * 20) * 2);
        ctx.fillStyle = f.color;
        ctx.fillRect(fx, fy, 7, 3);
        ctx.fillRect(fx + (f.dir > 0 ? -3 : 7), fy - 1, 2, 5);
        ctx.fillStyle = '#fb923c';
        ctx.fillRect(fx + 2, fy + 1, 3, 1);
      }
    }

    // Shop-exclusive ambient sprites (spinning gold coin top-left + floating mini ghost right)
    if (this.screen === 'shop') {
      const coinCanvas = getSpriteCanvas('coin', 2);
      const coinStretch = Math.max(0.25, Math.abs(Math.cos(this.time * 2.4)));
      const cw = coinCanvas.width * coinStretch;
      ctx.drawImage(
        coinCanvas,
        Math.floor(w * 0.045 - cw / 2),
        Math.floor(h * 0.045 + Math.sin(this.time * 3) * 3),
        Math.floor(cw),
        coinCanvas.height,
      );

      const ghostCanvas = getSpriteCanvas('mini_ghost', 2);
      ctx.drawImage(
        ghostCanvas,
        Math.floor(w * 0.89),
        Math.floor(h * 0.48 + Math.sin(this.time * 2.1) * 7),
      );
    }

    // 6. Seafloor waves, swaying kelp & coral
    this.drawSeafloor(ctx, w, h);

    // 7. Rising tiny pixel bubbles
    ctx.fillStyle = 'rgba(170, 220, 255, 0.35)';
    for (const b of this.bubbles) {
      const bx = Math.floor(b.x * w + Math.sin(this.time * 2 + b.phase) * 4);
      const by = Math.floor(b.y * h);
      ctx.fillRect(bx, by, b.r, b.r);
    }
  }

  private drawMagicCircle(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number) {
    const ry = rx * 0.33;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = 'rgba(124, 134, 240, 0.45)';
    ctx.lineWidth = 2;

    // Outer dashed rune ellipse
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(147, 197, 253, 0.32)';
    ctx.beginPath();
    ctx.ellipse(0, 0, rx * 0.65, ry * 0.65, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Rotating rune nodes
    for (let i = 0; i < 12; i++) {
      const a = (Math.PI * 2 * i) / 12 + this.time * 0.45;
      const px = Math.floor(Math.cos(a) * rx);
      const py = Math.floor(Math.sin(a) * ry);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(165, 180, 252, 0.7)' : 'rgba(125, 211, 252, 0.6)';
      ctx.fillRect(px - 2, py - 2, 4, 4);
    }
    ctx.restore();
  }

  private drawTorch(ctx: CanvasRenderingContext2D, x: number, y: number) {
    // Wooden bracket
    ctx.fillStyle = '#4a2e1d';
    ctx.fillRect(x - 4, y + 6, 8, 22);
    ctx.fillStyle = '#7c4d32';
    ctx.fillRect(x - 2, y + 8, 4, 18);

    // Flickering pixel flame
    const f = Math.sin(this.time * 14 + x) * 2;
    ctx.fillStyle = 'rgba(251, 146, 60, 0.16)';
    ctx.beginPath();
    ctx.arc(x, y - 4, 22 + f, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ea580c';
    ctx.fillRect(x - 5, y - 8, 10, 14);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(x - 3, y - 12 - Math.floor(f * 0.5), 6, 14);
    ctx.fillStyle = '#fef9c3';
    ctx.fillRect(x - 2, y - 5, 4, 8);
  }

  private drawFloatingJelly(ctx: CanvasRenderingContext2D, cx: number, cy: number) {
    // Purple translucent glowing dome
    ctx.fillStyle = 'rgba(168, 85, 247, 0.22)';
    ctx.beginPath();
    ctx.arc(cx, cy, 24, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#a855f7';
    ctx.fillRect(cx - 12, cy - 10, 24, 12);
    ctx.fillRect(cx - 9, cy - 14, 18, 4);
    ctx.fillStyle = '#f0abfc';
    ctx.fillRect(cx - 6, cy - 11, 10, 5);

    // Tentacles swaying
    ctx.fillStyle = '#c084fc';
    for (let t = -2; t <= 2; t++) {
      for (let seg = 0; seg < 6; seg++) {
        const sx = cx + t * 4 + Math.sin(this.time * 3 + seg * 0.7 + t) * 2.5;
        ctx.fillRect(Math.floor(sx), Math.floor(cy + 3 + seg * 5), 2, 4);
      }
    }
  }

  private drawSeafloor(ctx: CanvasRenderingContext2D, w: number, h: number) {
    // Undulating dark seabed
    ctx.fillStyle = '#081129';
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += 12) {
      const y = h * 0.85 + Math.sin(x * 0.025 + this.time * 0.6) * 5;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();

    // Subtle crest wave line
    ctx.strokeStyle = 'rgba(72, 106, 175, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= w; x += 8) {
      const y = h * 0.84 + Math.sin(x * 0.03 + this.time * 0.9) * 5;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Coral clusters (magenta pixel reeds)
    const coralPositions = [0.2, 0.47, 0.79];
    ctx.fillStyle = '#6c3461';
    for (const rx of coralPositions) {
      const cx = Math.floor(rx * w);
      const cy = Math.floor(h * 0.87);
      const heights = [10, 16, 12, 18, 9];
      heights.forEach((ch, idx) => {
        ctx.fillRect(cx + idx * 4, cy - ch, 2, ch);
      });
    }

    // Swaying green kelp on left & right
    const kelpAnchors = [0.035, 0.052, 0.07, 0.92, 0.945, 0.965];
    for (let k = 0; k < kelpAnchors.length; k++) {
      const baseX = Math.floor(kelpAnchors[k] * w);
      const baseY = Math.floor(h * 0.94);
      const tall = 28 + (k % 3) * 14;
      ctx.fillStyle = k % 2 === 0 ? '#2b6b4c' : '#3d8763';
      for (let s = 0; s < tall; s += 3) {
        const sway = Math.sin(this.time * 1.8 + s * 0.12 + k) * (s * 0.14);
        ctx.fillRect(Math.floor(baseX + sway), baseY - s, 2, 3);
      }
    }
  }

  private renderEffects() {
    const ctx = this.fxCtx;
    const w = this.fxCanvas.width;
    const h = this.fxCanvas.height;
    ctx.clearRect(0, 0, w, h);

    // 1. Fire/plasma pillars (Tsunami / Nova / Win fireworks)
    for (const pil of this.pillars) {
      const ratio = 1 - pil.life / pil.maxLife;
      const curW = Math.max(2, pil.width * ratio);
      const curH = pil.height * Math.min(1, pil.life * 4.5);
      ctx.save();
      ctx.globalAlpha = Math.min(1, ratio * 1.4);
      ctx.fillStyle = pil.colorOuter;
      ctx.fillRect(Math.floor(pil.x - curW / 2), Math.floor(pil.bottomY - curH), Math.floor(curW), Math.floor(curH));
      ctx.fillStyle = pil.colorCore;
      const coreW = Math.max(2, curW * 0.45);
      ctx.fillRect(Math.floor(pil.x - coreW / 2), Math.floor(pil.bottomY - curH), Math.floor(coreW), Math.floor(curH));
      ctx.restore();
    }

    // 2. Pixel lightning bolts
    for (const b of this.bolts) {
      const alpha = Math.max(0, 1 - b.life / b.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = b.color;
      ctx.lineWidth = b.width;
      ctx.beginPath();
      b.points.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1, b.width - 2);
      ctx.stroke();
      ctx.restore();
    }

    // 3. Particles & shockwave rings
    for (const p of this.particles) {
      const alpha = Math.max(0, 1 - p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      if (p.shape === 'ring') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.shape === 'coin') {
        ctx.fillStyle = '#f5c351';
        ctx.fillRect(Math.floor(p.x), Math.floor(p.y), Math.ceil(p.size + 1), Math.ceil(p.size + 1));
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(Math.floor(p.x + 1), Math.floor(p.y + 1), 1, 1);
      } else {
        ctx.fillStyle = p.color;
        ctx.fillRect(Math.floor(p.x), Math.floor(p.y), Math.ceil(p.size), Math.ceil(p.size));
      }
      ctx.restore();
    }

    // 4. Screen flash
    if (this.flashAlpha > 0) {
      ctx.save();
      ctx.globalAlpha = this.flashAlpha;
      ctx.fillStyle = this.flashColor;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    // 5. Pixel Iris Wipe Transition on dedicated topmost layer
    const ictx = this.irisCtx;
    if (this.irisCanvas !== this.fxCanvas) {
      ictx.clearRect(0, 0, this.irisCanvas.width, this.irisCanvas.height);
    }
    if (this.iris.active) {
      const iw = this.irisCanvas.width;
      const ih = this.irisCanvas.height;
      const maxR = Math.hypot(iw, ih) * 0.62;
      const ease = (t: number) => t * t * (3 - 2 * t);
      const k = ease(Math.min(1, this.iris.progress));
      const radius = this.iris.phase === 'closing' ? maxR * (1 - k) : maxR * k;

      ictx.save();
      ictx.fillStyle = '#070b17';
      ictx.beginPath();
      ictx.rect(0, 0, iw, ih);
      if (radius > 2) {
        ictx.arc(iw / 2, ih / 2, radius, 0, Math.PI * 2, true);
      }
      ictx.fill('evenodd');

      if (radius > 2) {
        ictx.strokeStyle = '#f5d487';
        ictx.lineWidth = 6;
        ictx.beginPath();
        ictx.arc(iw / 2, ih / 2, radius, 0, Math.PI * 2);
        ictx.stroke();

        ictx.strokeStyle = '#a87d32';
        ictx.lineWidth = 2;
        ictx.beginPath();
        ictx.arc(iw / 2, ih / 2, radius + 3, 0, Math.PI * 2);
        ictx.stroke();

        // Sparkle star on the gold rim
        const sx = iw / 2 + Math.cos(this.time * 4) * radius;
        const sy = ih / 2 + Math.sin(this.time * 4) * radius;
        ictx.fillStyle = '#ffffff';
        ictx.fillRect(Math.floor(sx - 5), Math.floor(sy - 1), 10, 2);
        ictx.fillRect(Math.floor(sx - 1), Math.floor(sy - 5), 2, 10);
      }
      ictx.restore();
    }
  }

  destroy() {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.resize);
  }
}
