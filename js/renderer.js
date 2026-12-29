(function (global) {
  'use strict';

  const { CONFIG } = global.Fjord;
  const P = CONFIG.PALETTE;
  const VW = CONFIG.VIRTUAL_WIDTH;
  const VH = CONFIG.VIRTUAL_HEIGHT;

  // Deterministic pseudo-random generator for stable procedural scenery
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

      // Deterministic sky, glacier, ice floe, and snowfall scenery
      this.stars = this._createStars(110);
      this.clouds = this._createClouds(7);
      this.glaciers = this._createGlaciers();
      this.farFloes = this._createIceFloes(8, 0.22, 48, 92, 468, 488, 7011);
      this.nearFloes = this._createIceFloes(7, 0.42, 76, 152, 496, 526, 9137);
      this.iceCracks = this._createIceCracks(12);
      this.snowflakes = this._createSnow(135);
      this.resize();
    }

    _createStars(count) {
      const rand = makeRng(1337);
      const tints = ['#ffffff', '#dcf4ff', '#c9fff2', '#e4e8ff'];
      const stars = [];
      for (let i = 0; i < count; i++) {
        const bright = rand() > 0.84;
        stars.push({
          x: rand() * (VW + 240) - 120,
          y: rand() * 320 - 20,
          radius: bright ? 1.5 + rand() * 1.1 : 0.6 + rand() * 1.1,
          phase: rand() * Math.PI * 2,
          speed: 0.7 + rand() * 1.9,
          color: tints[Math.floor(rand() * tints.length)],
          sparkle: bright,
        });
      }
      return stars;
    }

    _createClouds(count) {
      const rand = makeRng(2029);
      const clouds = [];
      for (let i = 0; i < count; i++) {
        clouds.push({
          x: rand() * (VW + 400),
          y: 78 + rand() * 175,
          width: 170 + rand() * 220,
          height: 16 + rand() * 18,
          speed: 4 + rand() * 8,
          alpha: 0.045 + rand() * 0.06,
        });
      }
      return clouds;
    }

    _createGlaciers() {
      // Repeating wide loop of monumental fjord glaciers descending into the water
      return [
        { wx: 180, width: 250, height: 122, peakOffset: -24, ridgeSkew: 0.36 },
        { wx: 720, width: 310, height: 146, peakOffset: 26, ridgeSkew: 0.58 },
        { wx: 1320, width: 230, height: 112, peakOffset: -10, ridgeSkew: 0.44 },
        { wx: 1840, width: 290, height: 136, peakOffset: 18, ridgeSkew: 0.52 },
      ];
    }

    _createIceFloes(count, parallax, minW, maxW, minY, maxY, seed) {
      const rand = makeRng(seed);
      const floes = [];
      const loopSpan = 2200;
      for (let i = 0; i < count; i++) {
        const w = minW + rand() * (maxW - minW);
        const h = 10 + rand() * (maxW > 110 ? 18 : 10);
        floes.push({
          wx: (i / count) * loopSpan + rand() * 130,
          loopSpan,
          parallax,
          y: minY + rand() * (maxY - minY),
          width: w,
          height: h,
          hasBerg: rand() > 0.38,
          bergHeight: 16 + rand() * (maxW > 110 ? 34 : 18),
          bergSkew: -0.22 + rand() * 0.44,
          bobPhase: rand() * Math.PI * 2,
          bobSpeed: 1.1 + rand() * 0.9,
          bobAmp: 1.6 + rand() * 2.2,
          driftSpeed: 4 + rand() * 10,
        });
      }
      return floes;
    }

    _createIceCracks(count) {
      const rand = makeRng(5501);
      const cracks = [];
      const loopSpan = 1900;
      for (let i = 0; i < count; i++) {
        const segs = [];
        let cx = 0;
        let cy = 0;
        const steps = 3 + Math.floor(rand() * 3);
        for (let s = 0; s < steps; s++) {
          cx += 18 + rand() * 36;
          cy += (rand() - 0.5) * 14;
          segs.push({ x: cx, y: cy });
        }
        cracks.push({
          wx: (i / count) * loopSpan + rand() * 90,
          loopSpan,
          y: 476 + rand() * 58,
          segs,
          alpha: 0.14 + rand() * 0.2,
        });
      }
      return cracks;
    }

    _createSnow(count) {
      const rand = makeRng(4242);
      const flakes = [];
      for (let i = 0; i < count; i++) {
        flakes.push({
          x: rand() * (VW + 300) - 150,
          y: rand() * (VH + 200) - 100,
          radius: 0.9 + rand() * 2.8,
          depth: 0.35 + rand() * 0.95,
          swayPhase: rand() * Math.PI * 2,
          swayFreq: 0.7 + rand() * 1.6,
          alpha: 0.32 + rand() * 0.54,
        });
      }
      return flakes;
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

      // Keep the full virtual playfield unclipped and compute bleed edges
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

    render(world) {
      const ctx = this.ctx;
      const pal = world.palette ? { ...P, ...world.palette } : P;
      ctx.save();
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

      // Clear background
      ctx.fillStyle = pal.skyTop;
      ctx.fillRect(0, 0, this.viewWidth, this.viewHeight);

      // Apply virtual coordinate transform + subtle camera shake
      const shakeX = world.shakeX || 0;
      const shakeY = world.shakeY || 0;
      ctx.translate(this.offsetX + shakeX * this.scale, this.offsetY + shakeY * this.scale);
      ctx.scale(this.scale, this.scale);

      // --- Frozen Fjord Layered Rendering Pipeline ---
      // 1. Northern Sky
      this._drawSky(ctx, pal);
      this._drawStars(ctx, world.time);
      this._drawShootingStar(ctx, world.time);
      this._drawAurora(ctx, world.time, pal);
      this._drawMoon(ctx, world.time, pal);
      this._drawPolarClouds(ctx, world.time, world.scroll);

      // 2. Snowy Mountains (3 faceted parallax ranges)
      this._drawMountainRange(ctx, world.scroll * 0.055, 396, 178, 0.0033, 0.4, pal.farMountain, '#1f4a68', pal.farSnow, 0.85);
      this._drawMistBand(ctx, world.time, world.scroll * 0.09, 390, 88, 0.11);
      this._drawMountainRange(ctx, world.scroll * 0.115, 430, 146, 0.0051, 1.9, pal.midMountain, '#1a3f5c', pal.midSnow, 0.96);

      // 3. Monumental Glaciers meeting the fjord shoreline
      this._drawGlaciers(ctx, world.scroll, world.time, pal);
      this._drawMistBand(ctx, world.time + 1.4, world.scroll * 0.18, 456, 56, 0.15);

      // 4. Frozen Water with reflections, cracks, and shoreline ice shelf
      this._drawFrozenWater(ctx, world.time, world.scroll, pal);

      // 5. Floating Icebergs & Drifting Ice Floes (far + near fjord planes)
      this._drawFloatingIce(ctx, this.farFloes, world.scroll, world.time, pal, 0.86);
      this._drawFloatingIce(ctx, this.nearFloes, world.scroll, world.time, pal, 1.0);
      this._drawMistBand(ctx, world.time + 2.8, world.scroll * 0.34, 526, 48, 0.12);

      // 6. Background frosted pines & snowy foreground plains ridge
      this._drawFrostPines(ctx, world);
      this._drawTerrain(ctx, world, pal);
      this._drawStandingStones(ctx, world);

      // 7. Gameplay Entities & Effects
      this._drawHazards(ctx, world.hazards, world.time);
      this._drawRunes(ctx, world.runes, world.time);
      this._drawPlayerTrail(ctx, world.player);
      this._drawPlayer(ctx, world.player, world.time);
      this._drawParticles(ctx, world.particles);
      this._drawFloatingTexts(ctx, world.floatingTexts);

      // 8. Drifting Snowfall & Atmosphere
      this._drawSnow(ctx, world);
      this._drawAtmosphereVignette(ctx);

      if (world.showDebug) {
        this._drawDebugHUD(ctx, world);
      }

      ctx.restore();
    }

    // ==================== NORTHERN SKY ====================

    _drawSky(ctx, pal) {
      const w = this.bleedRight - this.bleedLeft;
      const grad = ctx.createLinearGradient(0, this.bleedTop, 0, 470);
      grad.addColorStop(0, pal.skyTop);
      grad.addColorStop(0.45, pal.skyMid);
      grad.addColorStop(0.84, pal.skyHorizon);
      grad.addColorStop(1, '#5ca1b8');
      ctx.fillStyle = grad;
      ctx.fillRect(this.bleedLeft, this.bleedTop, w, 480 - this.bleedTop);

      // Soft milky polar twilight glow along the horizon
      const horizonGlow = ctx.createRadialGradient(VW * 0.52, 418, 40, VW * 0.52, 418, VW * 0.62);
      horizonGlow.addColorStop(0, 'rgba(182, 238, 250, 0.24)');
      horizonGlow.addColorStop(0.5, 'rgba(104, 190, 224, 0.10)');
      horizonGlow.addColorStop(1, 'rgba(104, 190, 224, 0)');
      ctx.fillStyle = horizonGlow;
      ctx.fillRect(this.bleedLeft, 120, w, 360);
    }

    _drawStars(ctx, time) {
      ctx.save();
      for (const star of this.stars) {
        const twinkle = 0.42 + 0.58 * Math.sin(time * star.speed + star.phase);
        ctx.globalAlpha = twinkle * 0.9;
        ctx.fillStyle = star.color;
        ctx.beginPath();
        ctx.arc(star.x, star.y, star.radius, 0, Math.PI * 2);
        ctx.fill();

        if (star.sparkle && twinkle > 0.72) {
          ctx.globalAlpha = (twinkle - 0.72) * 2.1;
          ctx.strokeStyle = star.color;
          ctx.lineWidth = 1;
          const arm = star.radius * 3.1;
          ctx.beginPath();
          ctx.moveTo(star.x - arm, star.y);
          ctx.lineTo(star.x + arm, star.y);
          ctx.moveTo(star.x, star.y - arm);
          ctx.lineTo(star.x, star.y + arm);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    _drawShootingStar(ctx, time) {
      // Gentle periodic polar meteor every ~9 seconds
      const cycle = time % 9.2;
      if (cycle > 1.05) return;
      const t = cycle / 1.05;
      const startX = 240 + Math.floor(time / 9.2) * 197 % 520;
      const startY = 46;
      const headX = startX + t * 240;
      const headY = startY + t * 72;
      const tailX = headX - 95 * Math.sin(t * Math.PI);
      const tailY = headY - 28 * Math.sin(t * Math.PI);

      ctx.save();
      const grad = ctx.createLinearGradient(tailX, tailY, headX, headY);
      grad.addColorStop(0, 'rgba(210, 248, 255, 0)');
      grad.addColorStop(1, 'rgba(240, 254, 255, 0.85)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tailX, tailY);
      ctx.lineTo(headX, headY);
      ctx.stroke();
      ctx.restore();
    }

    _drawAurora(ctx, time, pal) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';

      const ribbons = [
        { baseY: 130, amp: 32, freq: 0.0042, speed: 0.36, tall: 175, color: pal.auroraPrimary, topTint: 'rgba(130, 175, 255, 0)' },
        { baseY: 182, amp: 26, freq: 0.0056, speed: -0.28, tall: 145, color: pal.auroraSecondary, topTint: 'rgba(162, 130, 255, 0)' },
        { baseY: 222, amp: 20, freq: 0.0072, speed: 0.22, tall: 112, color: 'rgba(116, 252, 224, 0.16)', topTint: 'rgba(116, 252, 224, 0)' },
      ];

      for (let b = 0; b < ribbons.length; b++) {
        const rb = ribbons[b];
        const pts = [];
        for (let x = this.bleedLeft; x <= this.bleedRight; x += 28) {
          const y =
            rb.baseY +
            Math.sin(x * rb.freq + time * rb.speed + b * 1.9) * rb.amp +
            Math.cos(x * rb.freq * 2.1 - time * 0.22 + b) * 14;
          pts.push({ x, y });
        }

        // Soft glowing ribbon sheet
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y + rb.tall);
        for (const p of pts) ctx.lineTo(p.x, p.y);
        ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y + rb.tall);
        ctx.closePath();

        const grad = ctx.createLinearGradient(0, rb.baseY - 40, 0, rb.baseY + rb.tall);
        grad.addColorStop(0, rb.topTint);
        grad.addColorStop(0.28, rb.color);
        grad.addColorStop(0.68, rb.color);
        grad.addColorStop(1, 'rgba(92, 225, 198, 0)');
        ctx.fillStyle = grad;
        ctx.fill();

        // Crisp vertical curtain rays for authentic northern lights shimmer
        if (b < 2) {
          ctx.lineWidth = 2.2;
          for (let i = 0; i < pts.length; i += 2) {
            const p = pts[i];
            const rayPulse = 0.22 + 0.78 * Math.max(0, Math.sin(p.x * 0.015 + time * 1.1 + b));
            const rayH = rb.tall * (0.48 + rayPulse * 0.34);
            const rayGrad = ctx.createLinearGradient(p.x, p.y, p.x, p.y + rayH);
            rayGrad.addColorStop(0, 'rgba(180, 255, 240, 0)');
            rayGrad.addColorStop(0.4, b === 0 ? `rgba(128, 255, 232, ${0.15 * rayPulse})` : `rgba(155, 196, 255, ${0.12 * rayPulse})`);
            rayGrad.addColorStop(1, 'rgba(128, 255, 232, 0)');
            ctx.strokeStyle = rayGrad;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y - 6);
            ctx.lineTo(p.x, p.y + rayH);
            ctx.stroke();
          }
        }
      }

      ctx.restore();
    }

    _drawMoon(ctx, time, pal) {
      const mx = VW * 0.77;
      const my = 142 + Math.sin(time * 0.22) * 3;

      // Wide outer frost halo
      const halo = ctx.createRadialGradient(mx, my, 18, mx, my, 190);
      halo.addColorStop(0, 'rgba(232, 252, 255, 0.38)');
      halo.addColorStop(0.32, pal.moonGlow);
      halo.addColorStop(0.68, 'rgba(148, 224, 248, 0.08)');
      halo.addColorStop(1, 'rgba(148, 224, 248, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(mx, my, 190, 0, Math.PI * 2);
      ctx.fill();

      // Delicate arctic ice-crystal halo ring (moon dog ring)
      ctx.save();
      ctx.strokeStyle = 'rgba(205, 244, 255, 0.14)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(mx, my, 92, 0, Math.PI * 2);
      ctx.stroke();

      // Bright side glints along the halo ring
      const glintAlpha = 0.2 + 0.08 * Math.sin(time * 1.4);
      ctx.fillStyle = `rgba(225, 248, 255, ${glintAlpha})`;
      ctx.beginPath();
      ctx.arc(mx - 92, my, 8, 0, Math.PI * 2);
      ctx.arc(mx + 92, my, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Moon disc with subtle surface craters
      ctx.fillStyle = pal.moonCore;
      ctx.beginPath();
      ctx.arc(mx, my, 36, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.fillStyle = 'rgba(140, 184, 200, 0.16)';
      ctx.beginPath();
      ctx.arc(mx - 11, my - 6, 8, 0, Math.PI * 2);
      ctx.arc(mx + 9, my + 10, 6, 0, Math.PI * 2);
      ctx.arc(mx + 12, my - 12, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    _drawPolarClouds(ctx, time, scroll) {
      ctx.save();
      const span = VW + 480;
      for (const c of this.clouds) {
        const rawX = c.x - scroll * 0.04 - time * c.speed;
        const x = ((rawX % span) + span) % span - 240;
        const grad = ctx.createLinearGradient(x - c.width * 0.5, c.y, x + c.width * 0.5, c.y);
        grad.addColorStop(0, 'rgba(210, 240, 255, 0)');
        grad.addColorStop(0.5, `rgba(210, 240, 255, ${c.alpha})`);
        grad.addColorStop(1, 'rgba(210, 240, 255, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(x, c.y, c.width * 0.5, c.height * 0.5, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // ==================== SNOWY MOUNTAINS ====================

    _drawMountainRange(ctx, scroll, baseY, height, freq, phase, shadowColor, litColor, snowColor, snowStrength) {
      const step = 30;
      const pts = [];
      for (let x = this.bleedLeft; x <= this.bleedRight + step; x += step) {
        const sx = x + scroll;
        const ridge =
          Math.abs(Math.sin(sx * freq + phase)) * 0.62 +
          Math.sin(sx * freq * 2.15 + phase * 1.6) * 0.24 +
          Math.cos(sx * freq * 4.3 + phase * 0.4) * 0.14;
        const y = baseY - Math.max(0.04, ridge) * height;
        pts.push({ x, y });
      }

      // Base shadowed mountain silhouette
      ctx.save();
      const bodyGrad = ctx.createLinearGradient(0, baseY - height, 0, baseY + 45);
      bodyGrad.addColorStop(0, litColor);
      bodyGrad.addColorStop(0.45, shadowColor);
      bodyGrad.addColorStop(1, '#081b2c');
      ctx.fillStyle = bodyGrad;
      ctx.beginPath();
      ctx.moveTo(this.bleedLeft, 500);
      for (const p of pts) ctx.lineTo(p.x, p.y);
      ctx.lineTo(pts[pts.length - 1].x, 500);
      ctx.closePath();
      ctx.fill();

      // Faceted moonlit right-hand slopes (moon is at ~77% right)
      for (let i = 1; i < pts.length - 1; i++) {
        const prev = pts[i - 1];
        const curr = pts[i];
        const next = pts[i + 1];
        const isPeak = curr.y < prev.y && curr.y <= next.y;
        if (!isPeak) continue;

        // Lit face sloping toward the moon (right side)
        const baseDrop = Math.min(485, curr.y + 125);
        ctx.fillStyle = `rgba(196, 234, 255, ${0.14 * snowStrength})`;
        ctx.beginPath();
        ctx.moveTo(curr.x, curr.y);
        ctx.lineTo(next.x + 28, next.y + 38);
        ctx.lineTo(curr.x + 14, baseDrop);
        ctx.closePath();
        ctx.fill();

        // Crisp snowy alpine cap draped over peak crest
        ctx.fillStyle = `rgba(232, 248, 255, ${0.46 * snowStrength})`;
        ctx.beginPath();
        ctx.moveTo(curr.x, curr.y);
        ctx.lineTo(prev.x + (curr.x - prev.x) * 0.25, curr.y + (prev.y - curr.y) * 0.75 + 10);
        ctx.lineTo(curr.x - 8, curr.y + 24);
        ctx.lineTo(curr.x + 6, curr.y + 18);
        ctx.lineTo(curr.x + 16, curr.y + 30);
        ctx.lineTo(next.x - (next.x - curr.x) * 0.18, curr.y + (next.y - curr.y) * 0.82 + 8);
        ctx.closePath();
        ctx.fill();
      }

      // Soft snowy crest highlight line
      ctx.strokeStyle = snowColor;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      for (let i = 0; i < pts.length; i++) {
        if (i === 0) ctx.moveTo(pts[i].x, pts[i].y + 1);
        else ctx.lineTo(pts[i].x, pts[i].y + 1);
      }
      ctx.stroke();
      ctx.restore();
    }

    // ==================== GLACIERS ====================

    _drawGlaciers(ctx, scroll, time, pal) {
      const loopSpan = 2250;
      const waterLine = 468;
      const pScroll = scroll * 0.155;

      ctx.save();
      for (const g of this.glaciers) {
        const rawX = g.wx - pScroll;
        const cx = ((rawX % loopSpan) + loopSpan) % loopSpan - 260;
        if (cx + g.width < this.bleedLeft || cx - g.width > this.bleedRight) continue;

        const halfW = g.width * 0.5;
        const topY = waterLine - g.height;
        const apexX = cx + g.peakOffset;
        const shoulderL = cx - halfW * 0.52;
        const shoulderR = cx + halfW * 0.56;
        const shoulderLY = topY + g.height * 0.28;
        const shoulderRY = topY + g.height * 0.22;

        // Soft ambient glow behind the glacier wall
        const aura = ctx.createRadialGradient(cx, waterLine - g.height * 0.4, 20, cx, waterLine - g.height * 0.4, halfW * 1.15);
        aura.addColorStop(0, 'rgba(130, 232, 255, 0.16)');
        aura.addColorStop(1, 'rgba(130, 232, 255, 0)');
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(cx, waterLine - g.height * 0.4, halfW * 1.15, 0, Math.PI * 2);
        ctx.fill();

        // Main shadowed glacial cliff wall
        const bodyGrad = ctx.createLinearGradient(cx - halfW, topY, cx + halfW, waterLine);
        bodyGrad.addColorStop(0, '#c8f0ff');
        bodyGrad.addColorStop(0.32, '#5cbfe0');
        bodyGrad.addColorStop(0.75, '#1d698c');
        bodyGrad.addColorStop(1, '#103b59');
        ctx.fillStyle = bodyGrad;
        ctx.beginPath();
        ctx.moveTo(cx - halfW, waterLine + 4);
        ctx.lineTo(shoulderL, shoulderLY);
        ctx.lineTo(apexX, topY);
        ctx.lineTo(shoulderR, shoulderRY);
        ctx.lineTo(cx + halfW, waterLine + 4);
        ctx.closePath();
        ctx.fill();

        // Deep glacial blue left facet
        ctx.fillStyle = 'rgba(12, 54, 86, 0.52)';
        ctx.beginPath();
        ctx.moveTo(cx - halfW, waterLine + 4);
        ctx.lineTo(shoulderL, shoulderLY);
        ctx.lineTo(apexX, topY);
        ctx.lineTo(cx - halfW * 0.08, waterLine + 4);
        ctx.closePath();
        ctx.fill();

        // Luminous moonlit cyan-white right crystal facet
        const lightGrad = ctx.createLinearGradient(apexX, topY, cx + halfW * 0.7, waterLine);
        lightGrad.addColorStop(0, 'rgba(242, 254, 255, 0.78)');
        lightGrad.addColorStop(0.45, 'rgba(154, 234, 255, 0.45)');
        lightGrad.addColorStop(1, 'rgba(72, 180, 218, 0.16)');
        ctx.fillStyle = lightGrad;
        ctx.beginPath();
        ctx.moveTo(apexX, topY);
        ctx.lineTo(shoulderR, shoulderRY);
        ctx.lineTo(cx + halfW, waterLine + 4);
        ctx.lineTo(cx + halfW * 0.18, waterLine + 4);
        ctx.closePath();
        ctx.fill();

        // Vertical carved ice crevasses & cliff fissures
        ctx.strokeStyle = 'rgba(10, 46, 76, 0.38)';
        ctx.lineWidth = 2;
        for (let k = -2; k <= 2; k++) {
          const fx = cx + k * (halfW * 0.28);
          const fTop = topY + Math.abs(k) * 20 + 18;
          ctx.beginPath();
          ctx.moveTo(fx, fTop);
          ctx.lineTo(fx - 6 + k * 2, waterLine - 4);
          ctx.stroke();
        }

        // Sparkling snowy glacier crown edge
        ctx.strokeStyle = 'rgba(235, 252, 255, 0.85)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(cx - halfW + 8, waterLine - 18);
        ctx.lineTo(shoulderL, shoulderLY);
        ctx.lineTo(apexX, topY);
        ctx.lineTo(shoulderR, shoulderRY);
        ctx.lineTo(cx + halfW - 10, waterLine - 12);
        ctx.stroke();

        // Soft glacial reflection on the frozen fjord surface below
        const refGrad = ctx.createLinearGradient(cx, waterLine, cx, waterLine + 50);
        refGrad.addColorStop(0, `rgba(148, 228, 250, ${0.22 + 0.04 * Math.sin(time * 1.3 + g.wx)})`);
        refGrad.addColorStop(1, 'rgba(148, 228, 250, 0)');
        ctx.fillStyle = refGrad;
        ctx.beginPath();
        ctx.moveTo(cx - halfW * 0.88, waterLine + 1);
        ctx.lineTo(cx + halfW * 0.88, waterLine + 1);
        ctx.lineTo(cx + halfW * 0.62, waterLine + 52);
        ctx.lineTo(cx - halfW * 0.62, waterLine + 52);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // ==================== FROZEN WATER ====================

    _drawFrozenWater(ctx, time, scroll, pal) {
      const wy = 466;
      const w = this.bleedRight - this.bleedLeft;

      // Deep glassy polar ice-sheet base gradient
      const grad = ctx.createLinearGradient(0, wy, 0, this.bleedBottom);
      grad.addColorStop(0, '#2a6f8c');
      grad.addColorStop(0.18, pal.waterTop);
      grad.addColorStop(0.58, pal.waterBottom);
      grad.addColorStop(1, '#04121f');
      ctx.fillStyle = grad;
      ctx.fillRect(this.bleedLeft, wy, w, this.bleedBottom - wy);

      // Soft reflected aurora shimmer band across the frozen water
      ctx.save();
      const auroraRef = ctx.createLinearGradient(0, wy, 0, wy + 95);
      auroraRef.addColorStop(0, pal.auroraPrimary);
      auroraRef.addColorStop(0.55, pal.auroraSecondary);
      auroraRef.addColorStop(1, 'rgba(92, 225, 198, 0)');
      ctx.globalAlpha = 0.34 + 0.08 * Math.sin(time * 0.7);
      ctx.fillStyle = auroraRef;
      ctx.fillRect(this.bleedLeft, wy, w, 95);
      ctx.restore();

      // Moon shimmer pillar across the glassy ice
      ctx.save();
      ctx.fillStyle = pal.waterHighlight;
      for (let i = 0; i < 14; i++) {
        const ry = wy + 6 + i * 9;
        const streakW = 112 - i * 4.5 + Math.sin(time * 1.5 + i) * 14;
        const rx = VW * 0.77 - streakW * 0.5 + Math.cos(time * 1.0 + i * 0.65) * 10;
        ctx.globalAlpha = Math.max(0.05, 0.38 - i * 0.022);
        ctx.fillRect(rx, ry, streakW, 2.4);
      }

      // Delicate crystalline cracks spreading across the frozen fjord surface
      const crackScroll = scroll * 0.3;
      ctx.strokeStyle = 'rgba(210, 245, 255, 0.75)';
      ctx.lineWidth = 1.25;
      for (const cr of this.iceCracks) {
        const baseX = (((cr.wx - crackScroll) % cr.loopSpan) + cr.loopSpan) % cr.loopSpan - 200;
        ctx.globalAlpha = cr.alpha;
        ctx.beginPath();
        ctx.moveTo(baseX, cr.y);
        for (const seg of cr.segs) {
          ctx.lineTo(baseX + seg.x, cr.y + seg.y);
        }
        ctx.stroke();
      }

      // Frosted snow-bank shoreline rim at the foot of the cliffs & glaciers
      ctx.globalAlpha = 0.72;
      ctx.strokeStyle = '#d4f4ff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(this.bleedLeft, wy + 1);
      ctx.lineTo(this.bleedRight, wy + 1);
      ctx.stroke();
      ctx.restore();
    }

    // ==================== FLOATING ICE ====================

    _drawFloatingIce(ctx, floes, scroll, time, pal, alphaScale) {
      ctx.save();
      for (const f of floes) {
        const rawX = f.wx - scroll * f.parallax - time * f.driftSpeed;
        const cx = ((rawX % f.loopSpan) + f.loopSpan) % f.loopSpan - 240;
        if (cx + f.width < this.bleedLeft || cx - f.width > this.bleedRight) continue;

        const bob = Math.sin(time * f.bobSpeed + f.bobPhase) * f.bobAmp;
        const y = f.y + bob;
        const hw = f.width * 0.5;
        const fh = f.height;

        ctx.globalAlpha = alphaScale;

        // Soft submerged cyan-blue iceberg shadow below the waterline
        ctx.fillStyle = 'rgba(72, 192, 224, 0.22)';
        ctx.beginPath();
        ctx.moveTo(cx - hw * 0.92, y + 3);
        ctx.lineTo(cx + hw * 0.92, y + 3);
        ctx.lineTo(cx + hw * 0.68, y + fh * 1.45);
        ctx.lineTo(cx - hw * 0.68, y + fh * 1.45);
        ctx.closePath();
        ctx.fill();

        // Sculpted floating ice-slab side rim
        const rimGrad = ctx.createLinearGradient(cx, y - fh * 0.5, cx, y + fh * 0.7);
        rimGrad.addColorStop(0, '#9ae6fc');
        rimGrad.addColorStop(1, '#1d6e91');
        ctx.fillStyle = rimGrad;
        ctx.beginPath();
        ctx.moveTo(cx - hw, y);
        ctx.lineTo(cx - hw * 0.88, y + fh * 0.62);
        ctx.lineTo(cx + hw * 0.88, y + fh * 0.62);
        ctx.lineTo(cx + hw, y);
        ctx.closePath();
        ctx.fill();

        // Optional crystalline iceberg sail rising above the floe
        if (f.hasBerg) {
          const peakX = cx + f.width * f.bergSkew;
          const peakY = y - f.bergHeight;

          // Shaded side
          ctx.fillStyle = '#47a6cc';
          ctx.beginPath();
          ctx.moveTo(cx - hw * 0.65, y - fh * 0.22);
          ctx.lineTo(peakX, peakY);
          ctx.lineTo(cx + hw * 0.12, y - fh * 0.22);
          ctx.closePath();
          ctx.fill();

          // Moonlit snowy side
          ctx.fillStyle = '#e8faff';
          ctx.beginPath();
          ctx.moveTo(peakX, peakY);
          ctx.lineTo(cx + hw * 0.62, y - fh * 0.22);
          ctx.lineTo(cx + hw * 0.08, y - fh * 0.22);
          ctx.closePath();
          ctx.fill();
        }

        // Crisp flat snow-covered top deck
        ctx.fillStyle = '#eafaff';
        ctx.beginPath();
        ctx.moveTo(cx - hw, y);
        ctx.lineTo(cx - hw * 0.76, y - fh * 0.42);
        ctx.lineTo(cx + hw * 0.78, y - fh * 0.42);
        ctx.lineTo(cx + hw, y);
        ctx.closePath();
        ctx.fill();

        // Faint waterline ripple hugging the drifting floe
        ctx.strokeStyle = 'rgba(220, 248, 255, 0.55)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(cx - hw - 5, y + fh * 0.62);
        ctx.lineTo(cx + hw + 5, y + fh * 0.62);
        ctx.stroke();
      }
      ctx.restore();
    }

    // ==================== ATMOSPHERIC MIST ====================

    _drawMistBand(ctx, time, scroll, y, height, alpha) {
      const grad = ctx.createLinearGradient(0, y - height * 0.5, 0, y + height * 0.5);
      grad.addColorStop(0, 'rgba(196, 236, 248, 0)');
      grad.addColorStop(0.5, `rgba(196, 236, 248, ${alpha})`);
      grad.addColorStop(1, 'rgba(196, 236, 248, 0)');

      ctx.save();
      ctx.fillStyle = grad;
      const waveOffset = Math.sin(time * 0.45 + scroll * 0.002) * 7;
      ctx.fillRect(
        this.bleedLeft,
        y - height * 0.5 + waveOffset,
        this.bleedRight - this.bleedLeft,
        height
      );
      ctx.restore();
    }

    // ==================== FOREGROUND PINES & SNOWY TERRAIN ====================

    _drawFrostPines(ctx, world) {
      const spacing = 195;
      const pScroll = world.scroll * 0.68;
      const first = Math.floor(pScroll / spacing) * spacing;
      ctx.save();
      for (let wx = first - spacing; wx < pScroll + this.bleedRight + spacing; wx += spacing) {
        const sx = wx - pScroll;
        const hash = Math.abs(Math.sin(wx * 0.017));
        if (hash < 0.28) continue;

        const baseY = world.getTerrainY(sx) + 6;
        const h = 38 + hash * 42;
        const w = 16 + hash * 12;

        // Dark frosted pine silhouette
        ctx.fillStyle = 'rgba(14, 44, 64, 0.72)';
        ctx.beginPath();
        ctx.moveTo(sx, baseY - h);
        ctx.lineTo(sx - w * 0.68, baseY - h * 0.46);
        ctx.lineTo(sx - w * 0.34, baseY - h * 0.46);
        ctx.lineTo(sx - w, baseY);
        ctx.lineTo(sx + w, baseY);
        ctx.lineTo(sx + w * 0.34, baseY - h * 0.46);
        ctx.lineTo(sx + w * 0.68, baseY - h * 0.46);
        ctx.closePath();
        ctx.fill();

        // Snow caps resting on pine boughs
        ctx.fillStyle = 'rgba(220, 246, 255, 0.55)';
        ctx.beginPath();
        ctx.moveTo(sx, baseY - h);
        ctx.lineTo(sx - w * 0.56, baseY - h * 0.52);
        ctx.lineTo(sx + w * 0.56, baseY - h * 0.52);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    _drawTerrain(ctx, world, pal) {
      const step = 18;
      ctx.save();

      ctx.beginPath();
      ctx.moveTo(this.bleedLeft, this.bleedBottom);
      const crest = [];
      for (let x = this.bleedLeft; x <= this.bleedRight; x += step) {
        const y = world.getTerrainY(x);
        crest.push({ x, y });
        ctx.lineTo(x, y);
      }
      ctx.lineTo(this.bleedRight, this.bleedBottom);
      ctx.closePath();

      // Deep frozen tundra & permafrost cliff body
      const grad = ctx.createLinearGradient(0, CONFIG.GROUND_BASE_Y - 50, 0, VH);
      grad.addColorStop(0, pal.plainTop);
      grad.addColorStop(0.45, pal.plainMid);
      grad.addColorStop(1, pal.plainBottom);
      ctx.fillStyle = grad;
      ctx.fill();

      // Thick layered snow blanket draping the foreground ridge
      ctx.beginPath();
      for (let i = 0; i < crest.length; i++) {
        if (i === 0) ctx.moveTo(crest[i].x, crest[i].y);
        else ctx.lineTo(crest[i].x, crest[i].y);
      }
      for (let i = crest.length - 1; i >= 0; i--) {
        const drift = 12 + 4 * Math.sin((crest[i].x + world.scroll) * 0.025);
        ctx.lineTo(crest[i].x, crest[i].y + drift);
      }
      ctx.closePath();
      const snowGrad = ctx.createLinearGradient(0, CONFIG.GROUND_BASE_Y - 40, 0, CONFIG.GROUND_BASE_Y + 60);
      snowGrad.addColorStop(0, 'rgba(235, 252, 255, 0.9)');
      snowGrad.addColorStop(0.65, 'rgba(154, 224, 242, 0.55)');
      snowGrad.addColorStop(1, 'rgba(72, 160, 192, 0.12)');
      ctx.fillStyle = snowGrad;
      ctx.fill();

      // Crisp icy cyan-white rim line along the surface
      ctx.strokeStyle = pal.plainRim;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      for (let i = 0; i < crest.length; i++) {
        if (i === 0) ctx.moveTo(crest[i].x, crest[i].y);
        else ctx.lineTo(crest[i].x, crest[i].y);
      }
      ctx.stroke();

      // Stylized frosted tufts scrolling along the snow crust
      ctx.strokeStyle = pal.grassHighlight;
      ctx.lineWidth = 2;
      const tuftSpacing = 58;
      const firstTuft = Math.floor(world.scroll / tuftSpacing) * tuftSpacing;
      for (let wx = firstTuft - tuftSpacing; wx < world.scroll + VW + tuftSpacing; wx += tuftSpacing) {
        const sx = wx - world.scroll;
        const sy = world.getTerrainY(sx);
        const sway = Math.sin(world.time * 2.4 + wx * 0.03) * 3;
        ctx.globalAlpha = 0.52;
        ctx.beginPath();
        ctx.moveTo(sx, sy + 1);
        ctx.lineTo(sx - 4 + sway, sy - 8);
        ctx.moveTo(sx + 4, sy + 2);
        ctx.lineTo(sx + 7 + sway * 0.8, sy - 10);
        ctx.stroke();
      }

      ctx.restore();
    }

    _drawStandingStones(ctx, world) {
      const spacing = 480;
      const first = Math.floor(world.scroll / spacing) * spacing;
      ctx.save();
      for (let wx = first - spacing; wx < world.scroll + VW + spacing; wx += spacing) {
        const sx = wx - world.scroll;
        const sy = world.getTerrainY(sx);
        const h = 44 + Math.abs(Math.sin(wx * 0.013)) * 28;
        const w = 18;

        ctx.fillStyle = 'rgba(18, 48, 68, 0.78)';
        ctx.beginPath();
        ctx.moveTo(sx - w * 0.55, sy + 4);
        ctx.lineTo(sx - w * 0.35, sy - h * 0.86);
        ctx.lineTo(sx, sy - h);
        ctx.lineTo(sx + w * 0.42, sy - h * 0.78);
        ctx.lineTo(sx + w * 0.52, sy + 4);
        ctx.closePath();
        ctx.fill();

        // Snow cap atop each runestone
        ctx.fillStyle = 'rgba(228, 248, 255, 0.65)';
        ctx.beginPath();
        ctx.moveTo(sx - w * 0.36, sy - h * 0.82);
        ctx.lineTo(sx, sy - h - 1);
        ctx.lineTo(sx + w * 0.42, sy - h * 0.76);
        ctx.closePath();
        ctx.fill();

        // Faint etched rune glow on each standing stone
        ctx.strokeStyle = 'rgba(120, 236, 255, 0.36)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(sx, sy - h * 0.7);
        ctx.lineTo(sx, sy - h * 0.32);
        ctx.moveTo(sx - 4, sy - h * 0.54);
        ctx.lineTo(sx + 4, sy - h * 0.46);
        ctx.stroke();
      }
      ctx.restore();
    }

    // ==================== GAMEPLAY ENTITIES ====================

    _drawHazards(ctx, hazards, time) {
      for (const h of hazards) {
        ctx.save();
        ctx.translate(h.x, h.y);

        // Soft frost base glow
        const glow = ctx.createRadialGradient(0, -h.height * 0.4, 4, 0, -h.height * 0.4, h.height * 0.9);
        glow.addColorStop(0, 'rgba(110, 210, 240, 0.24)');
        glow.addColorStop(1, 'rgba(110, 210, 240, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, -h.height * 0.4, h.height * 0.9, 0, Math.PI * 2);
        ctx.fill();

        // Main jagged frost spire
        const grad = ctx.createLinearGradient(-h.width * 0.5, -h.height, h.width * 0.5, 0);
        grad.addColorStop(0, P.frostLight);
        grad.addColorStop(0.45, P.frostMid);
        grad.addColorStop(1, P.frostDark);
        ctx.fillStyle = grad;

        ctx.beginPath();
        ctx.moveTo(-h.width * 0.52, 6);
        ctx.lineTo(-h.width * 0.26, -h.height * 0.55);
        ctx.lineTo(0, -h.height);
        ctx.lineTo(h.width * 0.28, -h.height * 0.5);
        ctx.lineTo(h.width * 0.52, 6);
        ctx.closePath();
        ctx.fill();

        // Side crystalline facet
        ctx.fillStyle = 'rgba(235, 252, 255, 0.42)';
        ctx.beginPath();
        ctx.moveTo(0, -h.height);
        ctx.lineTo(-h.width * 0.14, -h.height * 0.35);
        ctx.lineTo(-h.width * 0.46, 6);
        ctx.lineTo(-h.width * 0.26, -h.height * 0.55);
        ctx.closePath();
        ctx.fill();

        // Subtle pulse outline
        ctx.strokeStyle = `rgba(218, 248, 255, ${0.46 + 0.18 * Math.sin(time * 4 + h.phase)})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(-h.width * 0.52, 6);
        ctx.lineTo(0, -h.height);
        ctx.lineTo(h.width * 0.52, 6);
        ctx.stroke();

        ctx.restore();
      }
    }

    _drawRunes(ctx, runes, time) {
      for (const r of runes) {
        const bob = Math.sin(time * 3.8 + r.phase) * 7;
        ctx.save();
        ctx.translate(r.x, r.y + bob);

        // Ambient golden aura
        const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, r.radius * 2.2);
        glow.addColorStop(0, P.runeGlow);
        glow.addColorStop(1, 'rgba(247, 190, 109, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, 0, r.radius * 2.2, 0, Math.PI * 2);
        ctx.fill();

        // Rotating diamond crystal
        ctx.rotate(Math.sin(time * 2.5 + r.phase) * 0.18);
        const s = r.radius;
        const grad = ctx.createLinearGradient(-s, -s, s, s);
        grad.addColorStop(0, P.runeCore);
        grad.addColorStop(0.5, P.runeMid);
        grad.addColorStop(1, P.runeDark);
        ctx.fillStyle = grad;

        ctx.beginPath();
        ctx.moveTo(0, -s * 1.25);
        ctx.lineTo(s * 0.85, 0);
        ctx.lineTo(0, s * 1.25);
        ctx.lineTo(-s * 0.85, 0);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = 'rgba(255, 252, 240, 0.72)';
        ctx.beginPath();
        ctx.moveTo(0, -s * 0.65);
        ctx.lineTo(s * 0.35, 0);
        ctx.lineTo(0, s * 0.65);
        ctx.lineTo(-s * 0.35, 0);
        ctx.closePath();
        ctx.fill();

        ctx.restore();
      }
    }

    _drawPlayerTrail(ctx, player) {
      const trail = player.trail;
      if (!trail || trail.length < 2) return;

      ctx.save();
      for (let i = 0; i < trail.length; i++) {
        const pt = trail[i];
        const t = (i + 1) / trail.length;
        ctx.globalAlpha = t * 0.38;
        ctx.fillStyle = P.sphereMid;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, player.radius * (0.28 + t * 0.56), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    _drawPlayer(ctx, player, time) {
      ctx.save();
      if (player.invulnTimer > 0 && Math.floor(time * 16) % 2 === 0) {
        ctx.globalAlpha = 0.45;
      }

      // Ground contact shadow on snow
      const groundDist = Math.max(0, player.groundY - (player.y + player.radius));
      const shadowScale = Math.max(0.32, 1 - groundDist / 260);
      ctx.fillStyle = 'rgba(12, 42, 64, 0.38)';
      ctx.beginPath();
      ctx.ellipse(player.x, player.groundY + 2, player.radius * 1.15 * shadowScale, 6 * shadowScale, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.translate(player.x, player.y);

      // Outer aurora aura
      const aura = ctx.createRadialGradient(0, 0, player.radius * 0.4, 0, 0, player.radius * 2.2);
      aura.addColorStop(0, P.sphereGlow);
      aura.addColorStop(1, 'rgba(92, 225, 198, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, player.radius * 2.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.scale(player.scaleX, player.scaleY);

      const bodyGrad = ctx.createRadialGradient(
        -player.radius * 0.32,
        -player.radius * 0.35,
        player.radius * 0.12,
        0,
        0,
        player.radius
      );
      bodyGrad.addColorStop(0, P.sphereLight);
      bodyGrad.addColorStop(0.55, P.sphereMid);
      bodyGrad.addColorStop(1, P.sphereDark);

      ctx.fillStyle = bodyGrad;
      ctx.beginPath();
      ctx.arc(0, 0, player.radius, 0, Math.PI * 2);
      ctx.fill();

      // Rotating inner meridian lines
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, player.radius - 1, 0, Math.PI * 2);
      ctx.clip();
      ctx.rotate(player.rotation);
      ctx.strokeStyle = 'rgba(234, 255, 250, 0.38)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, player.radius * 0.42, player.radius, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-player.radius, 0);
      ctx.lineTo(player.radius, 0);
      ctx.stroke();
      ctx.restore();

      // Crisp specular highlight
      ctx.fillStyle = 'rgba(255, 255, 255, 0.68)';
      ctx.beginPath();
      ctx.ellipse(-player.radius * 0.34, -player.radius * 0.38, 6.5, 3.8, -0.6, 0, Math.PI * 2);
      ctx.fill();

      // Rim outline
      ctx.strokeStyle = 'rgba(220, 255, 250, 0.78)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, player.radius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.restore();
    }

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
      ctx.font = '700 20px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      for (const item of texts) {
        const alpha = Math.max(0, item.life / item.maxLife);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = item.color;
        ctx.fillText(item.text, item.x, item.y);
      }
      ctx.restore();
    }

    // ==================== SNOWFALL & ATMOSPHERE ====================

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
          Math.sin(world.time * f.swayFreq + f.swayPhase) * 22;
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
      vig.addColorStop(1, 'rgba(3, 10, 20, 0.36)');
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
      const y = VH - 142;
      ctx.save();
      ctx.fillStyle = 'rgba(4, 15, 22, 0.78)';
      ctx.strokeStyle = 'rgba(92, 225, 198, 0.45)';
      ctx.lineWidth = 1;
      ctx.fillRect(x, y, 270, 124);
      ctx.strokeRect(x, y, 270, 124);

      ctx.fillStyle = '#9eeadf';
      ctx.font = '600 12px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      ctx.fillText(`STATE   : ${world.state}`, x + 12, y + 22);
      ctx.fillText(`REALM   : ${world.levelName || 'Frostmere Flats'}`, x + 12, y + 40);
      ctx.fillText(`FPS     : ${world.fps.toFixed(0)}   DT: ${(world.lastDt * 1000).toFixed(1)}ms`, x + 12, y + 58);
      ctx.fillText(`POS     : (${world.player.x.toFixed(0)}, ${world.player.y.toFixed(0)})`, x + 12, y + 76);
      ctx.fillText(`GROUND  : ${world.player.grounded}  SPD: ${world.scrollSpeed.toFixed(0)}`, x + 12, y + 94);
      ctx.fillText(`ENTITIES: ${world.runes.length} runes / ${world.hazards.length} spires`, x + 12, y + 112);
      ctx.restore();
    }
  }

  global.Fjord = global.Fjord || {};
  global.Fjord.Renderer = Renderer;
})(window);
