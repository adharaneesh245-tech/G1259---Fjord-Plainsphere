(function (global) {
  'use strict';

  const { CONFIG } = global.Fjord;
  const P = CONFIG.PALETTE;
  const M = CONFIG.MACHINE;
  const VW = CONFIG.VIRTUAL_WIDTH;
  const VH = CONFIG.VIRTUAL_HEIGHT;

  function makeRng(seedStart) {
    let seed = seedStart;
    return () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
  }

  class Renderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: false });
      this.dpr = 1;
      this.viewWidth = VW;
      this.viewHeight = VH;
      this.scale = 1;
      this.offsetX = 0;
      this.offsetY = 0;
      this.bleedLeft = -60;
      this.bleedRight = VW + 60;
      this.bleedTop = -60;
      this.bleedBottom = VH + 60;

      // Stable decorative scenery
      this.stars = this._createStars(95);
      this.snowflakes = this._createSnow(135);
      this.bankFloes = this._createBankFloes();
      this.pines = this._createCornerPines();
      this.resize();
    }

    _createStars(count) {
      const rand = makeRng(1337);
      const tints = ['#ffffff', '#dcf4ff', '#c9fff2', '#e4e8ff'];
      const stars = [];
      for (let i = 0; i < count; i++) {
        const bright = rand() > 0.84;
        stars.push({
          x: rand() * VW,
          y: rand() * 340,
          radius: bright ? 1.5 + rand() * 1.1 : 0.6 + rand() * 1.0,
          phase: rand() * Math.PI * 2,
          speed: 0.7 + rand() * 1.8,
          color: tints[Math.floor(rand() * tints.length)],
          sparkle: bright,
        });
      }
      return stars;
    }

    _createSnow(count) {
      const rand = makeRng(4242);
      const flakes = [];
      for (let i = 0; i < count; i++) {
        flakes.push({
          x: rand() * (VW + 300) - 150,
          y: rand() * (VH + 200) - 100,
          radius: 0.9 + rand() * 2.6,
          depth: 0.35 + rand() * 0.95,
          swayPhase: rand() * Math.PI * 2,
          swayFreq: 0.7 + rand() * 1.5,
          alpha: 0.3 + rand() * 0.52,
        });
      }
      return flakes;
    }

    _createBankFloes() {
      // Small floating ice shelves hugging the edges of the 4 narrow fjord channels
      return [
        { x: 612, y: 120, w: 18, h: 12, phase: 0.2 },
        { x: 668, y: 185, w: 16, h: 10, phase: 1.5 },
        { x: 610, y: 552, w: 20, h: 12, phase: 2.3 },
        { x: 670, y: 618, w: 16, h: 10, phase: 3.1 },
        { x: 245, y: 342, w: 22, h: 11, phase: 0.9 },
        { x: 418, y: 394, w: 19, h: 10, phase: 2.7 },
        { x: 878, y: 340, w: 21, h: 11, phase: 1.1 },
        { x: 1030, y: 396, w: 22, h: 12, phase: 4.0 },
      ];
    }

    _createCornerPines() {
      // Frosted Nordic pines nestled on top of the 4 snowy cliff quadrants
      return [
        { x: 190, y: 242, s: 1.05 }, { x: 242, y: 224, s: 0.88 }, { x: 440, y: 206, s: 0.95 }, { x: 492, y: 236, s: 0.78 },
        { x: 786, y: 232, s: 0.82 }, { x: 842, y: 202, s: 1.02 }, { x: 1046, y: 228, s: 0.9 }, { x: 1104, y: 248, s: 1.08 },
        { x: 205, y: 525, s: 1.02 }, { x: 422, y: 558, s: 0.92 }, { x: 478, y: 505, s: 0.78 },
        { x: 814, y: 512, s: 0.8 }, { x: 868, y: 562, s: 0.96 }, { x: 1082, y: 526, s: 1.04 },
      ];
    }

    resize() {
      const rect = this.canvas.getBoundingClientRect();
      const width = Math.max(1, Math.floor(rect.width || VW));
      const height = Math.max(1, Math.floor(rect.height || VH));
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);

      this.canvas.width = Math.round(width * this.dpr);
      this.canvas.height = Math.round(height * this.dpr);
      this.viewWidth = width;
      this.viewHeight = height;

      const scaleX = width / VW;
      const scaleY = height / VH;
      this.scale = Math.min(scaleX, scaleY);
      this.offsetX = (width - VW * this.scale) * 0.5;
      this.offsetY = (height - VH * this.scale) * 0.5;
      this.bleedLeft = -this.offsetX / this.scale - 60;
      this.bleedRight = (width - this.offsetX) / this.scale + 60;
      this.bleedTop = -this.offsetY / this.scale - 60;
      this.bleedBottom = (height - this.offsetY) / this.scale + 60;
    }

    // Converts a canvas pointer click/tap into the nearest channel direction ('N'|'E'|'S'|'W')
    screenToChannel(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      const vx = (clientX - rect.left - this.offsetX) / this.scale;
      const vy = (clientY - rect.top - this.offsetY) / this.scale;
      const dx = vx - M.CENTER_X;
      const dy = vy - M.CENTER_Y;
      if (Math.hypot(dx, dy) < 28) return null;
      if (Math.abs(dx) >= Math.abs(dy)) {
        return dx >= 0 ? 'E' : 'W';
      }
      return dy >= 0 ? 'S' : 'N';
    }

    render(world) {
      const ctx = this.ctx;
      const pal = world.palette ? { ...P, ...world.palette } : P;
      ctx.save();
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

      // Clear background
      ctx.fillStyle = pal.skyTop;
      ctx.fillRect(0, 0, this.viewWidth, this.viewHeight);

      // Apply single-screen virtual coordinate transform + subtle camera shake
      const shakeX = world.shakeX || 0;
      const shakeY = world.shakeY || 0;
      ctx.translate(this.offsetX + shakeX * this.scale, this.offsetY + shakeY * this.scale);
      ctx.scale(this.scale, this.scale);

      // 1. Frozen Water Base + Northern Sky Vista
      this._drawFrozenBase(ctx, world.time, pal);
      this._drawNorthernSkyHeader(ctx, world.time, pal);

      // 2. Four Narrow Fjord Channels (North, East, South, West)
      this._drawNarrowChannels(ctx, world, pal);

      // 3. Sculpted Glacier & Snowy Cliff Quadrants framing the narrow channels
      this._drawCliffQuadrants(ctx, pal, world.time);
      this._drawCornerPines(ctx);

      // 4. Floating Mini Ice Floes drifting softly inside the narrow waterways
      this._drawBankFloes(ctx, world.time);

      // 5. Central Plainsphere Machine (basin, brass dial, crystal core, rotating gate)
      this._drawPlainsphereMachine(ctx, world, pal);

      // 6. Resonance Pulse Shockwave traveling down all 4 channels
      if (world.pulseActive) {
        this._drawPulseWave(ctx, world.pulseRadius, world.pulseAlpha);
      }

      // 7. Gameplay Objects traveling down the narrow fjord channels
      this._drawChannelObjects(ctx, world.objects, world.time);

      // 8. Particles & Floating Score Popups
      this._drawParticles(ctx, world.particles);
      this._drawFloatingTexts(ctx, world.floatingTexts);

      // 9. Parallax Falling Snow & Atmosphere Vignette
      this._drawSnow(ctx, world);
      this._drawAtmosphereVignette(ctx);

      if (world.showDebug) {
        this._drawDebugHUD(ctx, world);
      }

      ctx.restore();
    }

    // ==================== FROZEN BASE & NORTHERN SKY ====================

    _drawFrozenBase(ctx, time, pal) {
      const w = this.bleedRight - this.bleedLeft;
      const h = this.bleedBottom - this.bleedTop;

      // Deep frozen water across the whole single-screen basin
      const waterGrad = ctx.createRadialGradient(
        M.CENTER_X,
        M.CENTER_Y,
        40,
        M.CENTER_X,
        M.CENTER_Y,
        VW * 0.68
      );
      waterGrad.addColorStop(0, '#2a7996');
      waterGrad.addColorStop(0.32, pal.waterTop);
      waterGrad.addColorStop(0.76, pal.waterBottom);
      waterGrad.addColorStop(1, '#04121f');
      ctx.fillStyle = waterGrad;
      ctx.fillRect(this.bleedLeft, this.bleedTop, w, h);

      // Subtle aurora sheen reflecting across the central fjord water
      ctx.save();
      ctx.globalAlpha = 0.24 + 0.06 * Math.sin(time * 0.9);
      const ref = ctx.createLinearGradient(0, 0, VW, VH);
      ref.addColorStop(0, pal.auroraSecondary);
      ref.addColorStop(0.5, pal.auroraPrimary);
      ref.addColorStop(1, 'rgba(92, 225, 198, 0)');
      ctx.fillStyle = ref;
      ctx.fillRect(this.bleedLeft, this.bleedTop, w, h);
      ctx.restore();
    }

    _drawNorthernSkyHeader(ctx, time, pal) {
      // Atmospheric northern sky band peeking behind the upper snowy fjord rim
      const skyH = 265;
      const w = this.bleedRight - this.bleedLeft;

      ctx.save();
      const grad = ctx.createLinearGradient(0, this.bleedTop, 0, skyH);
      grad.addColorStop(0, pal.skyTop);
      grad.addColorStop(0.55, pal.skyMid);
      grad.addColorStop(1, 'rgba(58, 127, 153, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(this.bleedLeft, this.bleedTop, w, skyH - this.bleedTop);

      // Twinkling stars in upper polar sky
      for (const s of this.stars) {
        if (s.y > 220) continue;
        const twinkle = 0.35 + 0.65 * Math.sin(time * s.speed + s.phase);
        ctx.globalAlpha = twinkle * 0.85 * Math.max(0, 1 - s.y / 230);
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
        ctx.fill();
      }

      // Shimmering aurora ribbons arching over the narrow North fjord channel
      ctx.globalCompositeOperation = 'screen';
      for (let b = 0; b < 2; b++) {
        ctx.beginPath();
        const baseY = b === 0 ? 58 : 96;
        ctx.moveTo(this.bleedLeft, baseY + 72);
        for (let x = this.bleedLeft; x <= this.bleedRight; x += 36) {
          const y = baseY + Math.sin(x * 0.005 + time * (b === 0 ? 0.45 : -0.35) + b * 2) * 18;
          ctx.lineTo(x, y);
        }
        ctx.lineTo(this.bleedRight, baseY + 86);
        ctx.closePath();

        const aGrad = ctx.createLinearGradient(0, baseY - 25, 0, baseY + 85);
        aGrad.addColorStop(0, 'rgba(116, 240, 224, 0)');
        aGrad.addColorStop(0.5, b === 0 ? pal.auroraPrimary : pal.auroraSecondary);
        aGrad.addColorStop(1, 'rgba(116, 240, 224, 0)');
        ctx.fillStyle = aGrad;
        ctx.fill();
      }

      // Subtle moon resting in the upper-right sky
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 0.9;
      const mx = VW * 0.84;
      const my = 76;
      const halo = ctx.createRadialGradient(mx, my, 10, mx, my, 92);
      halo.addColorStop(0, 'rgba(232, 252, 255, 0.34)');
      halo.addColorStop(1, 'rgba(148, 224, 248, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(mx, my, 92, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = P.moonCore;
      ctx.beginPath();
      ctx.arc(mx, my, 22, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    // ==================== NARROW FJORD CHANNELS ====================

    _drawNarrowChannels(ctx, world, pal) {
      const cw = M.CHANNEL_WIDTH;
      const half = cw * 0.5;
      const cx = M.CENTER_X;
      const cy = M.CENTER_Y;
      const activeDir = world.activeChannel;
      const flowShift = (world.time * (world.flowSpeed || 120) * 0.5) % 44;

      ctx.save();

      // Subtle brighter frozen-current corridor along each of the 4 narrow channels
      for (const ch of CONFIG.CHANNELS) {
        const isAligned = ch.id === activeDir;
        const alert = world.channelAlerts ? world.channelAlerts[ch.id] : null;

        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(ch.angle);

        const len = ch.length;
        const innerR = M.BASIN_RADIUS - 4;

        // Channel icy water glow
        const waterGrad = ctx.createLinearGradient(innerR, 0, innerR + len, 0);
        if (alert === 'hazard') {
          waterGrad.addColorStop(0, 'rgba(255, 118, 146, 0.28)');
          waterGrad.addColorStop(0.55, 'rgba(92, 198, 232, 0.18)');
          waterGrad.addColorStop(1, 'rgba(255, 118, 146, 0.08)');
        } else if (isAligned) {
          waterGrad.addColorStop(0, 'rgba(116, 245, 228, 0.30)');
          waterGrad.addColorStop(0.65, 'rgba(120, 224, 248, 0.16)');
          waterGrad.addColorStop(1, 'rgba(120, 224, 248, 0.04)');
        } else {
          waterGrad.addColorStop(0, 'rgba(124, 222, 248, 0.18)');
          waterGrad.addColorStop(1, 'rgba(22, 82, 112, 0.08)');
        }
        ctx.fillStyle = waterGrad;
        ctx.fillRect(innerR, -half, len, cw);

        // Moving icy current chevrons pointing inward toward the central machine
        ctx.strokeStyle = isAligned
          ? 'rgba(182, 255, 246, 0.42)'
          : alert === 'hazard'
          ? 'rgba(255, 158, 178, 0.38)'
          : 'rgba(162, 230, 248, 0.22)';
        ctx.lineWidth = 2;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (let d = innerR + 30 + (44 - flowShift); d < innerR + len - 24; d += 44) {
          ctx.beginPath();
          ctx.moveTo(d + 10, -14);
          ctx.lineTo(d, 0);
          ctx.lineTo(d + 10, 14);
          ctx.stroke();
        }

        // Frosted crystalline ice edge lines framing both sides of the narrow channel
        ctx.strokeStyle = pal.plainRim;
        ctx.globalAlpha = isAligned ? 0.8 : 0.45;
        ctx.lineWidth = isAligned ? 3 : 2;
        ctx.beginPath();
        ctx.moveTo(innerR, -half);
        ctx.lineTo(innerR + len, -half);
        ctx.moveTo(innerR, half);
        ctx.lineTo(innerR + len, half);
        ctx.stroke();

        // Delicate ice crack veins running faintly near the banks
        ctx.strokeStyle = 'rgba(220, 248, 255, 0.28)';
        ctx.globalAlpha = 1;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(innerR + 60, -half + 12);
        ctx.lineTo(innerR + 92, -half + 20);
        ctx.lineTo(innerR + 114, -half + 13);
        ctx.moveTo(innerR + 145, half - 14);
        ctx.lineTo(innerR + 180, half - 22);
        ctx.stroke();

        ctx.restore();
      }

      ctx.restore();
    }

    // ==================== GLACIER & CLIFF QUADRANTS ====================

    _drawCliffQuadrants(ctx, pal, time) {
      const cx = M.CENTER_X;
      const cy = M.CENTER_Y;
      const hw = M.CHANNEL_WIDTH * 0.5;
      const r = M.BASIN_RADIUS;

      // Sculpted rocky-snow cliff massifs surrounding the central basin & 4 narrow fjord channels
      const quadrants = [
        // NW Glacier Massif
        [
          [this.bleedLeft, this.bleedTop + 120],
          [cx - hw - 18, this.bleedTop + 120],
          [cx - hw, cy - r - 24],
          [cx - r * 0.72, cy - r * 0.74],
          [cx - r - 24, cy - hw],
          [this.bleedLeft, cy - hw - 10],
        ],
        // NE Glacier Massif
        [
          [cx + hw + 18, this.bleedTop + 120],
          [this.bleedRight, this.bleedTop + 120],
          [this.bleedRight, cy - hw - 10],
          [cx + r + 24, cy - hw],
          [cx + r * 0.72, cy - r * 0.74],
          [cx + hw, cy - r - 24],
        ],
        // SW Glacier Massif
        [
          [this.bleedLeft, cy + hw + 10],
          [cx - r - 24, cy + hw],
          [cx - r * 0.72, cy + r * 0.74],
          [cx - hw, cy + r + 24],
          [cx - hw - 18, this.bleedBottom],
          [this.bleedLeft, this.bleedBottom],
        ],
        // SE Glacier Massif
        [
          [cx + r + 24, cy + hw],
          [this.bleedRight, cy + hw + 10],
          [this.bleedRight, this.bleedBottom],
          [cx + hw + 18, this.bleedBottom],
          [cx + hw, cy + r + 24],
          [cx + r * 0.72, cy + r * 0.74],
        ],
      ];

      ctx.save();
      for (let i = 0; i < quadrants.length; i++) {
        const pts = quadrants[i];

        // Drop shadow along channel walls for dramatic carved-canyon depth
        ctx.save();
        ctx.beginPath();
        pts.forEach(([x, y], idx) => (idx === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
        ctx.closePath();
        ctx.fillStyle = 'rgba(4, 14, 24, 0.58)';
        ctx.translate(0, 12);
        ctx.fill();
        ctx.restore();

        // Main snowy cliff plateau
        ctx.beginPath();
        pts.forEach(([x, y], idx) => (idx === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
        ctx.closePath();

        const g = ctx.createLinearGradient(0, i < 2 ? 0 : cy, 0, i < 2 ? cy : VH);
        g.addColorStop(0, pal.cliffTop);
        g.addColorStop(0.6, pal.cliffSide);
        g.addColorStop(1, '#091b2a');
        ctx.fillStyle = g;
        ctx.fill();

        // Crisp snowy glacial rim border tracing the canyon lip
        ctx.strokeStyle = pal.cliffSnow;
        ctx.lineWidth = 4;
        ctx.lineJoin = 'round';
        ctx.stroke();

        // Inner icy cyan highlight ridge just inside the cliff lip
        ctx.strokeStyle = pal.plainRim;
        ctx.globalAlpha = 0.36;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      // Sculpted glacial ice crystal peaks perched symmetrically on the 4 corner shelves
      const peaks = [
        { x: 315, y: 175, w: 138, h: 72 },
        { x: 965, y: 175, w: 138, h: 72 },
        { x: 335, y: 585, w: 128, h: 62 },
        { x: 945, y: 585, w: 128, h: 62 },
      ];
      for (const pk of peaks) {
        const shimmer = 0.1 + 0.04 * Math.sin(time * 1.4 + pk.x);
        ctx.fillStyle = 'rgba(28, 92, 126, 0.72)';
        ctx.beginPath();
        ctx.moveTo(pk.x - pk.w * 0.5, pk.y + 18);
        ctx.lineTo(pk.x, pk.y - pk.h * 0.58);
        ctx.lineTo(pk.x + pk.w * 0.5, pk.y + 18);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = `rgba(218, 246, 255, ${0.42 + shimmer})`;
        ctx.beginPath();
        ctx.moveTo(pk.x, pk.y - pk.h * 0.58);
        ctx.lineTo(pk.x + pk.w * 0.44, pk.y + 16);
        ctx.lineTo(pk.x + pk.w * 0.06, pk.y + 16);
        ctx.closePath();
        ctx.fill();
      }

      ctx.restore();
    }

    _drawCornerPines(ctx) {
      ctx.save();
      for (const p of this.pines) {
        const h = 34 * p.s;
        const w = 14 * p.s;
        ctx.fillStyle = 'rgba(11, 38, 56, 0.85)';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - h);
        ctx.lineTo(p.x - w, p.y);
        ctx.lineTo(p.x + w, p.y);
        ctx.closePath();
        ctx.fill();

        // Snow cap
        ctx.fillStyle = 'rgba(226, 248, 255, 0.72)';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - h);
        ctx.lineTo(p.x - w * 0.58, p.y - h * 0.46);
        ctx.lineTo(p.x + w * 0.58, p.y - h * 0.46);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    _drawBankFloes(ctx, time) {
      ctx.save();
      for (const f of this.bankFloes) {
        const bob = Math.sin(time * 1.8 + f.phase) * 2.5;
        const y = f.y + bob;
        ctx.fillStyle = 'rgba(130, 224, 248, 0.45)';
        ctx.beginPath();
        ctx.ellipse(f.x, y + 3, f.w * 0.55, f.h * 0.52, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = 'rgba(232, 250, 255, 0.82)';
        ctx.beginPath();
        ctx.ellipse(f.x, y, f.w * 0.5, f.h * 0.44, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // ==================== CENTRAL PLAINSPHERE MACHINE ====================

    _drawPlainsphereMachine(ctx, world, pal) {
      const cx = M.CENTER_X;
      const cy = M.CENTER_Y;
      const rBasin = M.BASIN_RADIUS;
      const rCore = M.CORE_RADIUS;
      const rGate = M.GATE_RADIUS;
      const t = world.time;
      const pulseReady = (world.pulseCharge || 0) >= M.PULSE_MAX_CHARGE;

      ctx.save();
      ctx.translate(cx, cy);

      // 1. Subtle basin ambient aura
      const aura = ctx.createRadialGradient(0, 0, rCore, 0, 0, rBasin + 46);
      aura.addColorStop(0, pulseReady ? 'rgba(255, 216, 122, 0.34)' : 'rgba(92, 225, 220, 0.28)');
      aura.addColorStop(0.65, 'rgba(72, 180, 220, 0.12)');
      aura.addColorStop(1, 'rgba(72, 180, 220, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, rBasin + 46, 0, Math.PI * 2);
      ctx.fill();

      // 2. Submerged dark glacial machine chamber
      const chamberGrad = ctx.createRadialGradient(0, 0, 12, 0, 0, rBasin);
      chamberGrad.addColorStop(0, '#103b54');
      chamberGrad.addColorStop(0.65, '#092438');
      chamberGrad.addColorStop(1, '#04121f');
      ctx.fillStyle = chamberGrad;
      ctx.beginPath();
      ctx.arc(0, 0, rBasin, 0, Math.PI * 2);
      ctx.fill();

      // 3. Outer brass-and-frost machined gear ring (slow rotation)
      ctx.save();
      ctx.rotate(t * 0.24);
      ctx.strokeStyle = 'rgba(218, 178, 102, 0.56)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, rBasin - 3, 0, Math.PI * 2);
      ctx.stroke();

      // Degree tick marks around outer dial
      ctx.strokeStyle = 'rgba(235, 248, 255, 0.55)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        const inner = i % 3 === 0 ? rBasin - 16 : rBasin - 10;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
        ctx.lineTo(Math.cos(a) * (rBasin - 3), Math.sin(a) * (rBasin - 3));
        ctx.stroke();
      }
      ctx.restore();

      // 4. Counter-rotating inner celestial plainsphere meridian rings
      ctx.save();
      ctx.rotate(-t * 0.36);
      ctx.strokeStyle = 'rgba(130, 228, 248, 0.4)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, 74, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, 0, 74, 30, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, 0, 30, 74, 0, 0, Math.PI * 2);
      ctx.stroke();

      // 4 small brass dial nodes
      ctx.fillStyle = P.brassLight;
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + Math.PI / 4;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 74, Math.sin(a) * 74, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // 5. Cardinal Channel Beacons (N / E / S / W)
      for (const ch of CONFIG.CHANNELS) {
        const isAligned = ch.id === world.activeChannel;
        const alert = world.channelAlerts ? world.channelAlerts[ch.id] : null;
        const bx = Math.cos(ch.angle) * (rBasin + 6);
        const by = Math.sin(ch.angle) * (rBasin + 6);

        ctx.fillStyle = alert === 'hazard'
          ? '#ff7a96'
          : alert === 'rune'
          ? '#ffd17d'
          : isAligned
          ? '#7cf5e4'
          : '#3d728a';
        ctx.beginPath();
        ctx.arc(bx, by, isAligned || alert ? 6.5 : 4.5, 0, Math.PI * 2);
        ctx.fill();

        if (isAligned || alert) {
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      }

      // 6. Central glowing Plainsphere Core Orb (flickers briefly on damage)
      ctx.save();
      if (world.invulnTimer > 0 && Math.floor(t * 16) % 2 === 0) {
        ctx.globalAlpha = 0.52;
      }

      // Inner pulse energy progress ring around core
      const pct = Math.min(1, (world.pulseCharge || 0) / M.PULSE_MAX_CHARGE);
      ctx.strokeStyle = 'rgba(130, 210, 232, 0.2)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 0, rCore + 9, 0, Math.PI * 2);
      ctx.stroke();

      if (pct > 0.01) {
        ctx.strokeStyle = pulseReady ? '#ffd87a' : '#6cead8';
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, rCore + 9, -Math.PI / 2, -Math.PI / 2 + pct * Math.PI * 2);
        ctx.stroke();
      }

      // Core orb radial body
      const pulseScale = 1 + 0.045 * Math.sin(t * (pulseReady ? 6.5 : 3.2));
      ctx.scale(pulseScale, pulseScale);

      const coreGrad = ctx.createRadialGradient(-rCore * 0.3, -rCore * 0.32, 4, 0, 0, rCore);
      coreGrad.addColorStop(0, '#ffffff');
      coreGrad.addColorStop(0.5, pulseReady ? '#ffe29c' : P.sphereMid);
      coreGrad.addColorStop(1, pulseReady ? '#b37424' : P.sphereDark);
      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.arc(0, 0, rCore, 0, Math.PI * 2);
      ctx.fill();

      // Rotating meridian etched inside the glass core
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, rCore - 1, 0, Math.PI * 2);
      ctx.clip();
      ctx.rotate(t * 0.7);
      ctx.strokeStyle = 'rgba(245, 255, 255, 0.45)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(0, 0, rCore * 0.44, rCore, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-rCore, 0);
      ctx.lineTo(rCore, 0);
      ctx.stroke();
      ctx.restore();

      // Crisp glass specular glint
      ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.beginPath();
      ctx.ellipse(-rCore * 0.32, -rCore * 0.36, 10, 5.5, -0.58, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(226, 252, 255, 0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, rCore, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // 7. Player-Controlled Catcher / Shield Gate Arc
      const gateAngle = world.gateAngle != null ? world.gateAngle : -Math.PI / 2;
      const halfSpan = M.GATE_ARC_SPAN * 0.5;
      const aStart = gateAngle - halfSpan;
      const aEnd = gateAngle + halfSpan;

      // Soft deflector energy glow
      ctx.strokeStyle = 'rgba(116, 245, 232, 0.36)';
      ctx.lineWidth = 22;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, rGate, aStart, aEnd);
      ctx.stroke();

      // Bright outer shield rail
      const gateGrad = ctx.createLinearGradient(
        Math.cos(aStart) * rGate,
        Math.sin(aStart) * rGate,
        Math.cos(aEnd) * rGate,
        Math.sin(aEnd) * rGate
      );
      gateGrad.addColorStop(0, '#ffe39e');
      gateGrad.addColorStop(0.5, '#e8ffff');
      gateGrad.addColorStop(1, '#6cead8');
      ctx.strokeStyle = gateGrad;
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, rGate, aStart, aEnd);
      ctx.stroke();

      // Brass emitter fins bracketing the gate arc
      for (const a of [aStart, aEnd]) {
        ctx.save();
        ctx.rotate(a);
        ctx.fillStyle = P.brassLight;
        ctx.strokeStyle = P.brassDark;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(rGate - 11, -5.5, 22, 11, 4);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // Crisp aiming chevron on the center of the gate arc
      ctx.save();
      ctx.rotate(gateAngle);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(rGate + 16, 0);
      ctx.lineTo(rGate + 4, -7);
      ctx.lineTo(rGate + 4, 7);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      ctx.restore();
    }

    _drawPulseWave(ctx, radius, alpha) {
      ctx.save();
      ctx.translate(M.CENTER_X, M.CENTER_Y);
      ctx.globalAlpha = Math.max(0, alpha);

      ctx.strokeStyle = '#9efcff';
      ctx.lineWidth = 10 * alpha + 3;
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#ffe59c';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(0, radius - 14), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // ==================== CHANNEL ENTITIES ====================

    _drawChannelObjects(ctx, objects, time) {
      if (!objects) return;
      for (const obj of objects) {
        const ch = obj.channel;
        const x = M.CENTER_X + ch.dx * obj.dist;
        const y = M.CENTER_Y + ch.dy * obj.dist;

        ctx.save();
        ctx.translate(x, y);

        if (obj.type === 'rune') {
          const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 32);
          glow.addColorStop(0, P.runeGlow);
          glow.addColorStop(1, 'rgba(247, 190, 109, 0)');
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(0, 0, 32, 0, Math.PI * 2);
          ctx.fill();

          ctx.rotate(Math.sin(time * 3.6 + obj.phase) * 0.25);
          const s = obj.radius;
          const grad = ctx.createLinearGradient(-s, -s, s, s);
          grad.addColorStop(0, P.runeCore);
          grad.addColorStop(0.5, P.runeMid);
          grad.addColorStop(1, P.runeDark);
          ctx.fillStyle = grad;

          ctx.beginPath();
          ctx.moveTo(0, -s * 1.25);
          ctx.lineTo(s * 0.88, 0);
          ctx.lineTo(0, s * 1.25);
          ctx.lineTo(-s * 0.88, 0);
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = 'rgba(255, 252, 240, 0.78)';
          ctx.beginPath();
          ctx.moveTo(0, -s * 0.58);
          ctx.lineTo(s * 0.36, 0);
          ctx.lineTo(0, s * 0.58);
          ctx.lineTo(-s * 0.36, 0);
          ctx.closePath();
          ctx.fill();
        } else {
          // Jagged Frost Spire hazard rushing inward along the channel
          ctx.rotate(ch.angle + Math.PI);

          const aura = ctx.createRadialGradient(0, 0, 3, 0, 0, 32);
          aura.addColorStop(0, 'rgba(255, 118, 146, 0.32)');
          aura.addColorStop(1, 'rgba(255, 118, 146, 0)');
          ctx.fillStyle = aura;
          ctx.beginPath();
          ctx.arc(0, 0, 32, 0, Math.PI * 2);
          ctx.fill();

          const s = obj.radius;
          const grad = ctx.createLinearGradient(s, 0, -s, 0);
          grad.addColorStop(0, '#f0fbff');
          grad.addColorStop(0.45, '#76d2f0');
          grad.addColorStop(1, '#1b587a');
          ctx.fillStyle = grad;

          ctx.beginPath();
          ctx.moveTo(s * 1.35, 0);
          ctx.lineTo(-s * 0.3, -s * 0.92);
          ctx.lineTo(-s * 0.95, -s * 0.42);
          ctx.lineTo(-s * 0.72, 0);
          ctx.lineTo(-s * 0.95, s * 0.42);
          ctx.lineTo(-s * 0.3, s * 0.92);
          ctx.closePath();
          ctx.fill();

          ctx.strokeStyle = 'rgba(255, 182, 198, 0.78)';
          ctx.lineWidth = 2;
          ctx.stroke();
        }

        ctx.restore();
      }
    }

    // ==================== FX & ATMOSPHERE ====================

    _drawParticles(ctx, particles) {
      ctx.save();
      for (const p of particles) {
        const lifeRatio = Math.max(0, p.life / p.maxLife);
        ctx.globalAlpha = lifeRatio;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.4 + 0.6 * lifeRatio), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    _drawFloatingTexts(ctx, texts) {
      ctx.save();
      ctx.font = '800 18px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      for (const item of texts) {
        const alpha = Math.max(0, item.life / item.maxLife);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = item.color;
        ctx.fillText(item.text, item.x, item.y);
      }
      ctx.restore();
    }

    _drawSnow(ctx, world) {
      const count = Math.min(this.snowflakes.length, world.snowCount || 75);
      const wind = world.snowWind != null ? world.snowWind : -48;
      const fallSpeed = world.snowSpeed != null ? world.snowSpeed : 60;
      const spanW = this.bleedRight - this.bleedLeft;
      const spanH = this.bleedBottom - this.bleedTop;

      ctx.save();
      ctx.fillStyle = '#f2fbff';
      for (let i = 0; i < count; i++) {
        const f = this.snowflakes[i];
        const rawX =
          f.x +
          world.time * wind * f.depth +
          Math.sin(world.time * f.swayFreq + f.swayPhase) * 20;
        const rawY = f.y + world.time * fallSpeed * f.depth;
        const x = this.bleedLeft + (((rawX - this.bleedLeft) % spanW) + spanW) % spanW;
        const y = this.bleedTop + (((rawY - this.bleedTop) % spanH) + spanH) % spanH;

        ctx.globalAlpha = f.alpha;
        ctx.beginPath();
        ctx.arc(x, y, f.radius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    _drawAtmosphereVignette(ctx) {
      const vig = ctx.createRadialGradient(VW * 0.5, VH * 0.5, VW * 0.28, VW * 0.5, VH * 0.5, VW * 0.72);
      vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
      vig.addColorStop(1, 'rgba(3, 10, 20, 0.4)');
      ctx.fillStyle = vig;
      ctx.fillRect(
        this.bleedLeft,
        this.bleedTop,
        this.bleedRight - this.bleedLeft,
        this.bleedBottom - this.bleedTop
      );
    }

    _drawDebugHUD(ctx, world) {
      const x = 18;
      const y = 112;
      ctx.save();
      ctx.fillStyle = 'rgba(4, 15, 22, 0.8)';
      ctx.strokeStyle = 'rgba(92, 225, 198, 0.48)';
      ctx.lineWidth = 1;
      ctx.fillRect(x, y, 250, 122);
      ctx.strokeRect(x, y, 250, 122);

      ctx.fillStyle = '#9eeadf';
      ctx.font = '600 12px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      ctx.fillText(`STATE   : ${world.state}`, x + 12, y + 22);
      ctx.fillText(`REALM   : ${world.levelName}`, x + 12, y + 40);
      ctx.fillText(`FPS     : ${world.fps.toFixed(0)}   DT: ${(world.lastDt * 1000).toFixed(1)}ms`, x + 12, y + 58);
      ctx.fillText(`GATE    : ${world.activeChannel}  WAVE: ${world.wave}`, x + 12, y + 76);
      ctx.fillText(`FLOW    : ${Math.round(world.flowSpeed)} px/s`, x + 12, y + 94);
      ctx.fillText(`OBJECTS : ${world.objects.length} active`, x + 12, y + 112);
      ctx.restore();
    }
  }

  global.Fjord = global.Fjord || {};
  global.Fjord.Renderer = Renderer;
})(window);
