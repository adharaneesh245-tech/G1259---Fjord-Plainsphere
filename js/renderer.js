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

      // 1b. Magical Blue & Purple Sky Portals
      if (world.skyPortals && world.skyPortals.length > 0) {
        this._drawSkyPortals(ctx, world.skyPortals, world.time || 0);
      }

      // 2. Four Narrow Fjord Channels (North, East, South, West)
      this._drawNarrowChannels(ctx, world, pal);

      // 3. Sculpted Glacier & Snowy Cliff Quadrants framing the narrow channels
      this._drawCliffQuadrants(ctx, pal, world.time);
      this._drawCornerPines(ctx);

      // 4. Floating Mini Ice Floes drifting softly inside the narrow waterways
      this._drawBankFloes(ctx, world.time);

      // 5. Central Plainsphere Machine (basin, brass dial, crystal core, rotating gate)
      this._drawPlainsphereMachine(ctx, world, pal);

      // 5a. Second Independent Plainsphere Machine (Level 2+)
      if (world.currentLevel && world.currentLevel.index >= 2) {
        ctx.save();
        ctx.translate(270, 0);
        ctx.scale(0.68, 0.68);
        ctx.translate(-M.CENTER_X * (1 - 1 / 0.68), -M.CENTER_Y * (1 - 1 / 0.68));
        this._drawStarWheelMasks(ctx, M.BASIN_RADIUS, world.time || 0, world.pulseActive, world.starWheelAngle2 || 0);
        if (world.secondaryConstellation) {
          this._drawWheelConstellation(ctx, M.BASIN_RADIUS - 16, world.secondaryConstellation, world.starWheelAngle2 || 0, world.time || 0);
        }
        ctx.restore();
      }

      // 5b. Target Constellation Pattern Preview
      if (world.currentConstellation) {
        const isL2 = world.currentLevel && world.currentLevel.index === 2;
        this._drawTargetConstellationPanel(
          ctx,
          world.currentConstellation,
          world.wheelStep || 0,
          world.time || 0,
          1110,
          185,
          isL2 ? 'TARGET SPHERE I' : 'TARGET PATTERN'
        );
        if (isL2 && world.secondaryConstellation) {
          this._drawTargetConstellationPanel(
            ctx,
            world.secondaryConstellation,
            world.wheelStep || 0,
            world.time || 0,
            170,
            185,
            'TARGET SPHERE II'
          );
        }
      }

      // 5b-2. Level 1 Controlled Tutorial Room Instructions
      if (world.currentLevel && world.currentLevel.index === 1) {
        this._drawTutorialBanner(ctx, world.time || 0);
      }

      // 5c. Glowing Constellation Reveal Animation on alignment
      if (world.constellationReveal) {
        this._drawConstellationReveal(ctx, world.constellationReveal, world.time || 0);
      }

      // 5d. Red Failure Flash on iceberg-to-rig impact
      if (world.impactFlash > 0) {
        ctx.save();
        ctx.fillStyle = `rgba(255, 59, 92, ${world.impactFlash * 0.28})`;
        ctx.fillRect(this.bleedLeft, this.bleedTop, this.bleedRight - this.bleedLeft, this.bleedBottom - this.bleedTop);
        ctx.restore();
      }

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

    // ==================== CENTRAL GLACIER-FLOE PLAINSPHERE MACHINE ====================

    _drawGearWheel(ctx, outerR, innerR, teeth, toothDepth, fillStyle, strokeStyle, holeCount, holeR) {
      ctx.beginPath();
      const step = (Math.PI * 2) / teeth;
      for (let i = 0; i < teeth; i++) {
        const a0 = i * step;
        const a1 = a0 + step * 0.22;
        const a2 = a0 + step * 0.34;
        const a3 = a0 + step * 0.66;
        const a4 = a0 + step * 0.78;
        const rTip = outerR + toothDepth;

        if (i === 0) ctx.moveTo(Math.cos(a0) * outerR, Math.sin(a0) * outerR);
        else ctx.lineTo(Math.cos(a0) * outerR, Math.sin(a0) * outerR);

        ctx.lineTo(Math.cos(a1) * outerR, Math.sin(a1) * outerR);
        ctx.lineTo(Math.cos(a2) * rTip, Math.sin(a2) * rTip);
        ctx.lineTo(Math.cos(a3) * rTip, Math.sin(a3) * rTip);
        ctx.lineTo(Math.cos(a4) * outerR, Math.sin(a4) * outerR);
      }
      ctx.closePath();

      // Carve inner hub cutout so underlying layers show through
      if (innerR > 0) {
        ctx.moveTo(innerR, 0);
        ctx.arc(0, 0, innerR, 0, Math.PI * 2, true);
      }

      // Carve decorative circular mask apertures around the wheel ring
      if (holeCount > 0 && holeR > 0) {
        const midR = (outerR + innerR) * 0.5;
        for (let i = 0; i < holeCount; i++) {
          const ha = (i / holeCount) * Math.PI * 2 + step * 0.5;
          const hx = Math.cos(ha) * midR;
          const hy = Math.sin(ha) * midR;
          ctx.moveTo(hx + holeR, hy);
          ctx.arc(hx, hy, holeR, 0, Math.PI * 2, true);
        }
      }

      ctx.fillStyle = fillStyle;
      ctx.fill('evenodd');
      if (strokeStyle) {
        ctx.strokeStyle = strokeStyle;
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
    }

    _drawStarWheelMask(ctx, outerR, valleyR, innerR, points, fillStyle, strokeStyle, cutDiamond) {
      ctx.beginPath();
      const total = points * 2;
      for (let i = 0; i < total; i++) {
        const a = (i / total) * Math.PI * 2;
        const r = i % 2 === 0 ? outerR : valleyR;
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();

      // Central circular aperture
      if (innerR > 0) {
        ctx.moveTo(innerR, 0);
        ctx.arc(0, 0, innerR, 0, Math.PI * 2, true);
      }

      // Diamond star-mask windows carved into each lobe
      if (cutDiamond) {
        const midR = (outerR + innerR) * 0.52;
        const halfLen = (outerR - innerR) * 0.21;
        const halfWid = Math.max(4, (outerR - innerR) * 0.14);
        for (let i = 0; i < points; i++) {
          const a = (i / points) * Math.PI * 2;
          const cos = Math.cos(a);
          const sin = Math.sin(a);
          const px = -sin;
          const py = cos;
          ctx.moveTo(cos * (midR + halfLen), sin * (midR + halfLen));
          ctx.lineTo(cos * midR - px * halfWid, sin * midR - py * halfWid);
          ctx.lineTo(cos * (midR - halfLen), sin * (midR - halfLen));
          ctx.lineTo(cos * midR + px * halfWid, sin * midR + py * halfWid);
          ctx.closePath();
        }
      }

      ctx.fillStyle = fillStyle;
      ctx.fill('evenodd');
      if (strokeStyle) {
        ctx.strokeStyle = strokeStyle;
        ctx.lineWidth = 1.6;
        ctx.lineJoin = 'round';
        ctx.stroke();
      }
    }

    _drawMachineCircularBase(ctx, rBasin, pulseReady, t) {
      const floeR = rBasin + 18;
      const facets = 16;

      // Ambient glacial aura halo underneath the entire machine
      const aura = ctx.createRadialGradient(0, 0, 32, 0, 0, floeR + 38);
      aura.addColorStop(0, pulseReady ? 'rgba(255, 216, 122, 0.36)' : 'rgba(98, 232, 238, 0.3)');
      aura.addColorStop(0.62, 'rgba(64, 178, 218, 0.14)');
      aura.addColorStop(1, 'rgba(64, 178, 218, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, floeR + 38, 0, Math.PI * 2);
      ctx.fill();

      // Gentle circular waterline ripple around the floating glacier-floe base
      ctx.save();
      const ripR = floeR + 8 + Math.sin(t * 2.1) * 3;
      ctx.strokeStyle = 'rgba(186, 240, 255, 0.28)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, ripR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Submerged beveled glacier-floe ice shelf thickness (offset slightly down)
      ctx.save();
      ctx.beginPath();
      for (let i = 0; i < facets; i++) {
        const a = (i / facets) * Math.PI * 2;
        const jag = (i % 2 === 0 ? 1.0 : 0.93) + Math.sin(i * 2.7) * 0.03;
        const x = Math.cos(a) * floeR * jag;
        const y = Math.sin(a) * floeR * jag + 9;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      const sideGrad = ctx.createLinearGradient(0, -floeR, 0, floeR + 12);
      sideGrad.addColorStop(0, '#55b8d9');
      sideGrad.addColorStop(0.55, '#1d698c');
      sideGrad.addColorStop(1, '#0b2b44');
      ctx.fillStyle = sideGrad;
      ctx.fill();
      ctx.restore();

      // Frosted top glacier-floe circular deck
      ctx.beginPath();
      for (let i = 0; i < facets; i++) {
        const a = (i / facets) * Math.PI * 2;
        const jag = (i % 2 === 0 ? 1.0 : 0.93) + Math.sin(i * 2.7) * 0.03;
        const x = Math.cos(a) * floeR * jag;
        const y = Math.sin(a) * floeR * jag;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      const topGrad = ctx.createRadialGradient(-24, -28, 12, 0, 0, floeR);
      topGrad.addColorStop(0, '#ebfaff');
      topGrad.addColorStop(0.68, '#9cd9ec');
      topGrad.addColorStop(1, '#3b92b5');
      ctx.fillStyle = topGrad;
      ctx.fill();
      ctx.strokeStyle = 'rgba(235, 252, 255, 0.86)';
      ctx.lineWidth = 2.4;
      ctx.stroke();

      // Faint frost cracks radiating across the glacier-floe collar
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.35;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * (rBasin + 2), Math.sin(a) * (rBasin + 2));
        ctx.lineTo(Math.cos(a + 0.06) * (rBasin + 10), Math.sin(a + 0.06) * (rBasin + 10));
        ctx.lineTo(Math.cos(a - 0.02) * (floeR - 3), Math.sin(a - 0.02) * (floeR - 3));
        ctx.stroke();
      }
      ctx.restore();

      // Machined dark stone & frost-steel circular base bezel + 8 anchor bolts
      ctx.beginPath();
      ctx.arc(0, 0, rBasin + 4, 0, Math.PI * 2);
      ctx.fillStyle = '#0c273b';
      ctx.fill();
      ctx.strokeStyle = 'rgba(208, 174, 108, 0.65)';
      ctx.lineWidth = 3;
      ctx.stroke();

      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
        const rx = Math.cos(a) * (rBasin + 9);
        const ry = Math.sin(a) * (rBasin + 9);
        ctx.fillStyle = P.brassMid;
        ctx.beginPath();
        ctx.arc(rx, ry, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = P.brassLight;
        ctx.beginPath();
        ctx.arc(rx - 1, ry - 1, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }

      // Recessed dark arctic dial chamber beneath the star-wheel masks
      const chamberGrad = ctx.createRadialGradient(0, 0, 10, 0, 0, rBasin - 2);
      chamberGrad.addColorStop(0, '#164d6a');
      chamberGrad.addColorStop(0.55, '#092438');
      chamberGrad.addColorStop(1, '#030f1a');
      ctx.fillStyle = chamberGrad;
      ctx.beginPath();
      ctx.arc(0, 0, rBasin - 2, 0, Math.PI * 2);
      ctx.fill();

      // Subtle glowing depth ring inside the chamber floor
      ctx.strokeStyle = 'rgba(104, 224, 240, 0.25)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, rBasin - 22, 0, Math.PI * 2);
      ctx.stroke();
    }

    _drawStarWheelMasks(ctx, rBasin, t, pulseActive, starWheelAngle = 0) {
      const spinBoost = pulseActive ? 2.4 : 1.0;

      // Mask 1 (Outer): 12-point glacial steel & ice star-wheel mask (clockwise)
      ctx.save();
      ctx.rotate(starWheelAngle + t * 0.2 * spinBoost);
      const outerGrad = ctx.createRadialGradient(0, 0, 74, 0, 0, rBasin - 4);
      outerGrad.addColorStop(0, 'rgba(28, 78, 108, 0.85)');
      outerGrad.addColorStop(0.65, 'rgba(108, 186, 214, 0.68)');
      outerGrad.addColorStop(1, 'rgba(218, 246, 255, 0.72)');
      this._drawStarWheelMask(
        ctx,
        rBasin - 5,
        rBasin - 18,
        78,
        12,
        outerGrad,
        'rgba(220, 248, 255, 0.6)',
        true
      );
      // Calibration ticks on outer star-wheel
      ctx.strokeStyle = 'rgba(235, 252, 255, 0.45)';
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 80, Math.sin(a) * 80);
        ctx.lineTo(Math.cos(a) * (i % 2 === 0 ? 89 : 84), Math.sin(a) * (i % 2 === 0 ? 89 : 84));
        ctx.stroke();
      }
      ctx.restore();

      // Mask 2 (Middle): 8-point antique brass star-wheel mask (counter-clockwise)
      ctx.save();
      ctx.rotate(-starWheelAngle * 1.25 - t * 0.36 * spinBoost);
      const brassGrad = ctx.createLinearGradient(-90, -90, 90, 90);
      brassGrad.addColorStop(0, 'rgba(255, 228, 168, 0.86)');
      brassGrad.addColorStop(0.5, 'rgba(186, 138, 66, 0.76)');
      brassGrad.addColorStop(1, 'rgba(112, 78, 30, 0.82)');
      this._drawStarWheelMask(
        ctx,
        90,
        71,
        56,
        8,
        brassGrad,
        'rgba(255, 238, 192, 0.75)',
        true
      );
      // Tiny glowing aqua rune jewels seated at each of the 8 brass star tips
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.fillStyle = '#9cfcff';
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 82, Math.sin(a) * 82, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Mask 3 (Inner): 6-point translucent frost-crystal star-wheel mask (faster clockwise)
      ctx.save();
      ctx.rotate(starWheelAngle * 1.5 + t * 0.62 * spinBoost);
      const crystalGrad = ctx.createRadialGradient(0, 0, 42, 0, 0, 72);
      crystalGrad.addColorStop(0, 'rgba(220, 252, 255, 0.56)');
      crystalGrad.addColorStop(0.6, 'rgba(92, 214, 238, 0.45)');
      crystalGrad.addColorStop(1, 'rgba(32, 118, 158, 0.36)');
      this._drawStarWheelMask(
        ctx,
        71,
        54,
        44,
        6,
        crystalGrad,
        'rgba(232, 252, 255, 0.72)',
        false
      );
      ctx.restore();
    }

    _drawConstellationGlyph(ctx, constellation, radius, t, glowColor = '#9cfcff') {
      const pulse = 0.78 + Math.sin(t * 4.2) * 0.22;

      // Glowing constellation lines
      ctx.save();
      ctx.strokeStyle = `rgba(156, 252, 255, ${0.55 * pulse})`;
      ctx.lineWidth = 1.8;
      ctx.shadowColor = glowColor;
      ctx.shadowBlur = 10;
      ctx.beginPath();
      for (const [aIdx, bIdx] of constellation.edges) {
        const a = constellation.nodes[aIdx];
        const b = constellation.nodes[bIdx];
        if (!a || !b) continue;
        ctx.moveTo(a.x * radius, a.y * radius);
        ctx.lineTo(b.x * radius, b.y * radius);
      }
      ctx.stroke();

      // Glowing stars at each node
      for (let i = 0; i < constellation.nodes.length; i++) {
        const n = constellation.nodes[i];
        const sx = n.x * radius;
        const sy = n.y * radius;
        const starR = 3.2 + Math.sin(t * 5 + i) * 0.7;

        ctx.fillStyle = '#ffffff';
        ctx.shadowColor = glowColor;
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.arc(sx, sy, starR, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    _drawWheelConstellation(ctx, radius, constellation, starWheelAngle, t) {
      ctx.save();
      ctx.rotate(starWheelAngle);
      this._drawConstellationGlyph(ctx, constellation, radius, t, '#9cfcff');
      ctx.restore();
    }

    _drawTargetConstellationPanel(ctx, constellation, wheelStep, t, px = 1110, py = 185, label = 'TARGET PATTERN') {
      const boxR = 54;
      const aligned = wheelStep === constellation.targetStep;

      ctx.save();
      ctx.translate(px, py);

      // Frosted medallion backdrop
      ctx.fillStyle = 'rgba(7, 24, 40, 0.78)';
      ctx.strokeStyle = aligned ? 'rgba(255, 232, 158, 0.9)' : 'rgba(136, 228, 255, 0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, boxR + 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Target orientation
      ctx.save();
      ctx.rotate(constellation.targetStep * (Math.PI / 2));
      this._drawConstellationGlyph(ctx, constellation, boxR * 0.78, t, aligned ? '#ffe89e' : '#9cfcff');
      ctx.restore();

      // Label
      ctx.fillStyle = '#bfefff';
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(label, 0, -boxR - 20);
      ctx.fillStyle = '#ffe89e';
      ctx.font = '600 12px system-ui, sans-serif';
      ctx.fillText(constellation.name.toUpperCase(), 0, boxR + 28);

      ctx.restore();
    }

    _drawTutorialBanner(ctx, t) {
      const x = 34;
      const y = 132;
      const w = 310;
      const h = 114;

      ctx.save();
      ctx.fillStyle = 'rgba(7, 24, 40, 0.8)';
      ctx.strokeStyle = 'rgba(120, 230, 226, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#78e6e2';
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('TUTORIAL • LEVEL 1', x + 14, y + 22);

      ctx.fillStyle = '#e8faff';
      ctx.font = '500 12px system-ui, sans-serif';
      ctx.fillText('1. Rotate Star Wheel: ← / → or Click Wheel', x + 14, y + 46);
      ctx.fillText('2. Match Constellation: Align to Target Pattern', x + 14, y + 68);
      ctx.fillText('3. Activate Portal: Match opens a Sky Portal!', x + 14, y + 90);
      ctx.restore();
    }

    _drawConstellationReveal(ctx, reveal, t) {
      const p = Math.min(1, reveal.timer / reveal.duration);
      const fade = p < 0.2 ? p / 0.2 : Math.max(0, 1 - (p - 0.2) / 0.8);
      const scale = 1 + p * 0.28;
      const radius = (M.BASIN_RADIUS + 18) * scale;

      ctx.save();
      ctx.translate(M.CENTER_X, M.CENTER_Y);
      ctx.globalAlpha = fade;

      // Expanding golden-aqua halo ring
      ctx.strokeStyle = 'rgba(255, 232, 158, 0.85)';
      ctx.lineWidth = 3 * (1 - p * 0.5);
      ctx.shadowColor = '#ffe89e';
      ctx.shadowBlur = 22;
      ctx.beginPath();
      ctx.arc(0, 0, M.BASIN_RADIUS + p * 85, 0, Math.PI * 2);
      ctx.stroke();

      // Revealed constellation with intense glow and star flares
      ctx.save();
      ctx.rotate(reveal.angle);
      this._drawConstellationGlyph(ctx, reveal.constellation, radius, t, '#ffe89e');
      ctx.restore();

      ctx.restore();
    }

    _drawSkyPortals(ctx, portals, t) {
      for (const portal of portals) {
        const p = Math.min(1, portal.timer / portal.duration);
        const openEnv = p < 0.18 ? p / 0.18 : p > 0.78 ? Math.max(0, (1 - p) / 0.22) : 1;
        const r = portal.maxRadius * (0.35 + 0.65 * openEnv);

        ctx.save();
        ctx.translate(portal.x, portal.y);
        ctx.globalAlpha = openEnv;

        // Outer glowing blue & purple vortex aura
        const grad = ctx.createRadialGradient(0, 0, r * 0.1, 0, 0, r * 1.35);
        grad.addColorStop(0, 'rgba(220, 245, 255, 0.95)');
        grad.addColorStop(0.32, 'rgba(56, 214, 255, 0.78)');
        grad.addColorStop(0.68, 'rgba(168, 85, 247, 0.58)');
        grad.addColorStop(1, 'rgba(88, 28, 135, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.35, 0, Math.PI * 2);
        ctx.fill();

        // Swirling blue & purple energy arcs
        for (let i = 0; i < 3; i++) {
          ctx.save();
          ctx.rotate(t * (1.8 + i * 0.7) * (i % 2 === 0 ? 1 : -1) + i * 2.1);
          ctx.strokeStyle = i % 2 === 0 ? 'rgba(92, 225, 255, 0.9)' : 'rgba(192, 132, 252, 0.9)';
          ctx.lineWidth = 2.4 - i * 0.4;
          ctx.shadowColor = i % 2 === 0 ? '#38d6ff' : '#a855f7';
          ctx.shadowBlur = 16;
          ctx.beginPath();
          ctx.arc(0, 0, r * (0.48 + i * 0.22), 0, Math.PI * 1.35);
          ctx.stroke();
          ctx.restore();
        }

        ctx.restore();
      }
    }

    _drawPressureGauge(ctx, radius, pressure, t = 0) {
      const startA = Math.PI * 0.75;
      const totalSpan = Math.PI * 1.5;
      const p = Math.max(0, Math.min(1, pressure / 100));
      const isCritical = p >= 0.75;
      const warnPulse = isCritical ? 0.5 + 0.5 * Math.sin(t * 14) : 0;

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineWidth = 5;

      // Green zone (0% - 50%)
      ctx.strokeStyle = '#34d399';
      ctx.beginPath();
      ctx.arc(0, 0, radius, startA, startA + totalSpan * 0.5);
      ctx.stroke();

      // Yellow zone (50% - 80%)
      ctx.strokeStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(0, 0, radius, startA + totalSpan * 0.5, startA + totalSpan * 0.8);
      ctx.stroke();

      // Red zone (80% - 100%) with pulsing critical glow
      ctx.save();
      ctx.strokeStyle = isCritical ? '#ff4d4d' : '#f87171';
      ctx.lineWidth = isCritical ? 5 + warnPulse * 2.5 : 5;
      if (isCritical) {
        ctx.shadowColor = '#ff3b3b';
        ctx.shadowBlur = 10 + warnPulse * 14;
      }
      ctx.beginPath();
      ctx.arc(0, 0, radius, startA + totalSpan * 0.8, startA + totalSpan);
      ctx.stroke();
      ctx.restore();

      // Pulsing outer warning ring when approaching critical red line
      if (isCritical) {
        ctx.save();
        ctx.strokeStyle = `rgba(255, 77, 77, ${0.35 + warnPulse * 0.5})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, radius + 6 + warnPulse * 5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Needle indicator
      const needleA = startA + totalSpan * p;
      ctx.strokeStyle = p >= 0.8 ? '#fca5a5' : p >= 0.5 ? '#fde68a' : '#ffffff';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(Math.cos(needleA) * (radius - 7), Math.sin(needleA) * (radius - 7));
      ctx.lineTo(Math.cos(needleA) * (radius + 6), Math.sin(needleA) * (radius + 6));
      ctx.stroke();

      ctx.restore();
    }

    _drawCentralMechanism(ctx, rCore, gateAngle, pct, pulseReady, invulnTimer, t, pulseActive) {
      const spinBoost = pulseActive ? 2.6 : 1.0;

      // 3 planetary micro-gears orbiting smoothly around the core collar
      ctx.save();
      const orbitR = rCore + 15;
      for (let i = 0; i < 3; i++) {
        const orbitA = t * 0.42 * spinBoost + (i * Math.PI * 2) / 3;
        ctx.save();
        ctx.translate(Math.cos(orbitA) * orbitR, Math.sin(orbitA) * orbitR);
        ctx.rotate(-t * 1.9 * spinBoost + i);
        this._drawGearWheel(
          ctx,
          9.5,
          3.4,
          8,
          3.2,
          i % 2 === 0 ? 'rgba(240, 200, 124, 0.92)' : 'rgba(146, 224, 246, 0.88)',
          'rgba(18, 42, 62, 0.65)',
          0,
          0
        );
        ctx.restore();
      }
      ctx.restore();

      // Mechanical brass aiming arm linking central axle straight to player's rotating gate arc
      ctx.save();
      ctx.rotate(gateAngle);
      // Translucent cyan energy conduit beam
      const beamGrad = ctx.createLinearGradient(rCore - 4, 0, M.GATE_RADIUS - 2, 0);
      beamGrad.addColorStop(0, pulseReady ? 'rgba(255, 222, 130, 0.62)' : 'rgba(116, 245, 232, 0.56)');
      beamGrad.addColorStop(1, 'rgba(116, 245, 232, 0.16)');
      ctx.fillStyle = beamGrad;
      ctx.beginPath();
      ctx.moveTo(rCore - 2, -6);
      ctx.lineTo(M.GATE_RADIUS - 2, -13);
      ctx.lineTo(M.GATE_RADIUS - 2, 13);
      ctx.lineTo(rCore - 2, 6);
      ctx.closePath();
      ctx.fill();

      // Counterweight needle arm pointing opposite to the gate
      ctx.fillStyle = P.brassMid;
      ctx.strokeStyle = P.brassDark;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-rCore - 16, -2.5);
      ctx.lineTo(-rCore + 2, -5.5);
      ctx.lineTo(-rCore + 2, 5.5);
      ctx.lineTo(-rCore - 16, 2.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = P.brassLight;
      ctx.beginPath();
      ctx.arc(-rCore - 16, 0, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Core orb & Pulse energy gauge collar
      ctx.save();
      if (invulnTimer > 0 && Math.floor(t * 16) % 2 === 0) {
        ctx.globalAlpha = 0.52;
      }

      // Pulse charge collar track
      ctx.strokeStyle = 'rgba(130, 210, 232, 0.24)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 0, rCore + 6, 0, Math.PI * 2);
      ctx.stroke();

      if (pct > 0.01) {
        ctx.strokeStyle = pulseReady ? '#ffd87a' : '#6cead8';
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, rCore + 6, -Math.PI / 2, -Math.PI / 2 + pct * Math.PI * 2);
        ctx.stroke();
      }

      // Subtle breathing scale on the crystal core sphere
      const pulseScale = 1 + 0.042 * Math.sin(t * (pulseReady ? 6.5 : 3.2));
      ctx.scale(pulseScale, pulseScale);

      const coreGrad = ctx.createRadialGradient(-rCore * 0.3, -rCore * 0.32, 4, 0, 0, rCore);
      coreGrad.addColorStop(0, '#ffffff');
      coreGrad.addColorStop(0.5, pulseReady ? '#ffe29c' : P.sphereMid);
      coreGrad.addColorStop(1, pulseReady ? '#b37424' : P.sphereDark);
      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.arc(0, 0, rCore - 2, 0, Math.PI * 2);
      ctx.fill();

      // Rotating meridian wireframes & tiny inner gear star inside the glass core
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, rCore - 3, 0, Math.PI * 2);
      ctx.clip();

      ctx.save();
      ctx.rotate(-t * 1.15 * spinBoost);
      this._drawStarWheelMask(
        ctx,
        rCore * 0.62,
        rCore * 0.28,
        8,
        6,
        'rgba(235, 255, 255, 0.26)',
        'rgba(255, 255, 255, 0.38)',
        false
      );
      ctx.restore();

      ctx.rotate(t * 0.72);
      ctx.strokeStyle = 'rgba(245, 255, 255, 0.5)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(0, 0, rCore * 0.44, rCore, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-rCore, 0);
      ctx.lineTo(rCore, 0);
      ctx.stroke();
      ctx.restore();

      // Crisp glass dome specular glint
      ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.beginPath();
      ctx.ellipse(-rCore * 0.32, -rCore * 0.36, 10, 5.5, -0.58, 0, Math.PI * 2);
      ctx.fill();

      // Central brass axle cap & 4 micro-rivets
      ctx.fillStyle = P.brassMid;
      ctx.strokeStyle = 'rgba(255, 240, 198, 0.85)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#fff5da';
      ctx.beginPath();
      ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
      ctx.fill();

      // Outer core glass bezel ring
      ctx.strokeStyle = 'rgba(226, 252, 255, 0.86)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, rCore - 2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    _drawPlainsphereMachine(ctx, world) {
      const cx = M.CENTER_X;
      const cy = M.CENTER_Y;
      const rBasin = M.BASIN_RADIUS;
      const rCore = M.CORE_RADIUS;
      const rGate = M.GATE_RADIUS;
      const t = world.time;
      const pct = Math.min(1, (world.pulseCharge || 0) / M.PULSE_MAX_CHARGE);
      const pulseReady = pct >= 1;
      const gateAngle = world.gateAngle != null ? world.gateAngle : -Math.PI / 2;

      ctx.save();
      ctx.translate(cx, cy);

      // 1. Glacier-Floe Circular Base + Beveled Rim + Bolted Housing
      this._drawMachineCircularBase(ctx, rBasin, pulseReady, t);

      // 2. Multiple Counter-Rotating Star-Wheel Masks (12-pt ice, 8-pt brass, 6-pt crystal)
      this._drawStarWheelMasks(ctx, rBasin, t, world.pulseActive, world.starWheelAngle || 0);

      // 2b. Glowing Constellation Stars on the rotating wheel + Target Pattern display
      if (world.currentConstellation) {
        this._drawWheelConstellation(ctx, rBasin - 16, world.currentConstellation, world.starWheelAngle || 0, t);
      }

      // 3. Cardinal Channel Beacons (N / E / S / W)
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
        ctx.arc(bx, by, isAligned || alert ? 6.8 : 4.6, 0, Math.PI * 2);
        ctx.fill();

        if (isAligned || alert) {
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
          ctx.lineWidth = 1.6;
          ctx.stroke();
        }
      }

      // 4. Central Rotating Mechanism (planetary gears, aiming gimbal arm, core orb)
      this._drawCentralMechanism(ctx, rCore, gateAngle, pct, pulseReady, world.invulnTimer, t, world.pulseActive);
      this._drawPressureGauge(ctx, rCore + 12, world.pressure || 0, t);

      // 5. Player-Controlled Catcher / Shield Gate Arc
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
        const lat = obj.lateralOffset || 0;
        const x = M.CENTER_X + ch.dx * obj.dist - ch.dy * lat;
        const y = M.CENTER_Y + ch.dy * obj.dist + ch.dx * lat;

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
          if (obj.warning) {
            const wp = 0.5 + 0.5 * Math.sin(time * 16);
            ctx.strokeStyle = `rgba(255, 77, 109, ${0.45 + wp * 0.55})`;
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            ctx.arc(0, 0, s + 7 + wp * 4, 0, Math.PI * 2);
            ctx.stroke();
          }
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
          if (obj.warning) {
            const wp = 0.5 + 0.5 * Math.sin(time * 16);
            ctx.strokeStyle = `rgba(255, 77, 109, ${0.45 + wp * 0.55})`;
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            ctx.arc(0, 0, s + 7 + wp * 4, 0, Math.PI * 2);
            ctx.stroke();
          }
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
