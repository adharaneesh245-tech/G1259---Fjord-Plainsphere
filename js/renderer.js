(function (global) {
  'use strict';

  const { CONFIG } = global.Fjord;
  const P = CONFIG.PALETTE;
  const VW = CONFIG.VIRTUAL_WIDTH;
  const VH = CONFIG.VIRTUAL_HEIGHT;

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

      // Deterministic starfield & snowfall seeds so visuals don't jump on resize
      this.stars = this._createStars(75);
      this.snowflakes = this._createSnow(130);
      this.resize();
    }

    _createSnow(count) {
      const flakes = [];
      let seed = 4242;
      const rand = () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
      };
      for (let i = 0; i < count; i++) {
        flakes.push({
          x: rand() * (VW + 300) - 150,
          y: rand() * (VH + 200) - 100,
          radius: 1.0 + rand() * 2.7,
          depth: 0.4 + rand() * 0.9,
          swayPhase: rand() * Math.PI * 2,
          swayFreq: 0.7 + rand() * 1.6,
          alpha: 0.35 + rand() * 0.5,
        });
      }
      return flakes;
    }

    _createStars(count) {
      const stars = [];
      let seed = 1337;
      const rand = () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
      };
      for (let i = 0; i < count; i++) {
        stars.push({
          x: rand() * VW,
          y: rand() * 340,
          radius: 0.7 + rand() * 1.6,
          phase: rand() * Math.PI * 2,
          speed: 0.8 + rand() * 1.8,
        });
      }
      return stars;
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

      // Layered rendering pipeline
      this._drawSky(ctx, pal);
      this._drawStars(ctx, world.time);
      this._drawAurora(ctx, world.time, pal);
      this._drawMoon(ctx, world.time, pal);
      this._drawMountainLayer(ctx, world.scroll * 0.08, 390, 145, 0.0042, 0.6, pal.farMountain, pal.farSnow);
      this._drawMountainLayer(ctx, world.scroll * 0.18, 435, 115, 0.0064, 2.1, pal.midMountain, pal.midSnow);
      this._drawMistBand(ctx, world.time, world.scroll * 0.22, 430, 110, 0.14);
      this._drawWater(ctx, world.time, world.scroll, pal);
      this._drawMistBand(ctx, world.time + 2.3, world.scroll * 0.35, 515, 70, 0.1);
      this._drawTerrain(ctx, world, pal);
      this._drawStandingStones(ctx, world);
      this._drawHazards(ctx, world.hazards, world.time);
      this._drawRunes(ctx, world.runes, world.time);
      this._drawPlayerTrail(ctx, world.player);
      this._drawPlayer(ctx, world.player, world.time);
      this._drawParticles(ctx, world.particles);
      this._drawFloatingTexts(ctx, world.floatingTexts);
      this._drawSnow(ctx, world);
      this._drawAtmosphereVignette(ctx);

      if (world.showDebug) {
        this._drawDebugHUD(ctx, world);
      }

      ctx.restore();
    }

    _drawSky(ctx, pal) {
      const grad = ctx.createLinearGradient(0, this.bleedTop, 0, VH * 0.72);
      grad.addColorStop(0, pal.skyTop);
      grad.addColorStop(0.55, pal.skyMid);
      grad.addColorStop(1, pal.skyHorizon);
      ctx.fillStyle = grad;
      ctx.fillRect(
        this.bleedLeft,
        this.bleedTop,
        this.bleedRight - this.bleedLeft,
        this.bleedBottom - this.bleedTop
      );
    }

    _drawStars(ctx, time) {
      ctx.save();
      for (const star of this.stars) {
        const twinkle = 0.45 + 0.55 * Math.sin(time * star.speed + star.phase);
        ctx.globalAlpha = twinkle * 0.85;
        ctx.fillStyle = '#e7fbff';
        ctx.beginPath();
        ctx.arc(star.x, star.y, star.radius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    _drawAurora(ctx, time, pal) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';

      for (let band = 0; band < 2; band++) {
        ctx.beginPath();
        const baseY = band === 0 ? 155 : 210;
        const amp = band === 0 ? 34 : 24;
        const speed = band === 0 ? 0.42 : -0.3;

        ctx.moveTo(this.bleedLeft, baseY + 110);
        for (let x = this.bleedLeft; x <= this.bleedRight; x += 36) {
          const y =
            baseY +
            Math.sin(x * 0.0045 + time * speed + band * 1.8) * amp +
            Math.cos(x * 0.009 - time * 0.25) * 14;
          ctx.lineTo(x, y);
        }
        ctx.lineTo(this.bleedRight, baseY + 150);
        ctx.closePath();

        const grad = ctx.createLinearGradient(0, baseY - 50, 0, baseY + 150);
        grad.addColorStop(0, 'rgba(92, 225, 198, 0)');
        grad.addColorStop(0.45, band === 0 ? pal.auroraPrimary : pal.auroraSecondary);
        grad.addColorStop(1, 'rgba(92, 225, 198, 0)');
        ctx.fillStyle = grad;
        ctx.fill();
      }

      ctx.restore();
    }

    _drawMoon(ctx, time, pal) {
      const mx = VW * 0.77;
      const my = 148 + Math.sin(time * 0.25) * 4;

      const halo = ctx.createRadialGradient(mx, my, 18, mx, my, 155);
      halo.addColorStop(0, 'rgba(220, 250, 248, 0.34)');
      halo.addColorStop(0.45, pal.moonGlow);
      halo.addColorStop(1, 'rgba(182, 238, 235, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(mx, my, 155, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = pal.moonCore;
      ctx.beginPath();
      ctx.arc(mx, my, 34, 0, Math.PI * 2);
      ctx.fill();
    }

    _drawMountainLayer(ctx, scroll, baseY, height, freq, phase, color, snowColor) {
      ctx.save();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(this.bleedLeft, this.bleedBottom);

      const points = [];
      for (let x = this.bleedLeft; x <= this.bleedRight; x += 28) {
        const sx = x + scroll;
        const ridge =
          Math.abs(Math.sin(sx * freq + phase)) * 0.65 +
          Math.sin(sx * freq * 2.3 + phase * 1.7) * 0.22 +
          Math.cos(sx * freq * 4.1) * 0.13;
        const y = baseY - Math.max(0, ridge) * height;
        points.push({ x, y });
        ctx.lineTo(x, y);
      }

      ctx.lineTo(this.bleedRight, this.bleedBottom);
      ctx.closePath();
      ctx.fill();

      // Subtle snow highlight along the crest
      ctx.strokeStyle = snowColor;
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let i = 0; i < points.length; i++) {
        const pt = points[i];
        if (i === 0) ctx.moveTo(pt.x, pt.y + 2);
        else ctx.lineTo(pt.x, pt.y + 2);
      }
      ctx.stroke();
      ctx.restore();
    }

    _drawMistBand(ctx, time, scroll, y, height, alpha) {
      const grad = ctx.createLinearGradient(0, y - height * 0.5, 0, y + height * 0.5);
      grad.addColorStop(0, 'rgba(176, 226, 232, 0)');
      grad.addColorStop(0.5, `rgba(176, 226, 232, ${alpha})`);
      grad.addColorStop(1, 'rgba(176, 226, 232, 0)');

      ctx.save();
      ctx.fillStyle = grad;
      const waveOffset = Math.sin(time * 0.5 + scroll * 0.002) * 8;
      ctx.fillRect(
        this.bleedLeft,
        y - height * 0.5 + waveOffset,
        this.bleedRight - this.bleedLeft,
        height
      );
      ctx.restore();
    }

    _drawWater(ctx, time, scroll, pal) {
      const wy = 465;
      const grad = ctx.createLinearGradient(0, wy, 0, this.bleedBottom);
      grad.addColorStop(0, pal.waterTop);
      grad.addColorStop(1, pal.waterBottom);
      ctx.fillStyle = grad;
      ctx.fillRect(this.bleedLeft, wy, this.bleedRight - this.bleedLeft, this.bleedBottom - wy);

      // Moon shimmer streaks across the fjord water
      ctx.save();
      ctx.fillStyle = pal.waterHighlight;
      for (let i = 0; i < 12; i++) {
        const ry = wy + 10 + i * 10;
        const w = 95 - i * 4 + Math.sin(time * 1.8 + i) * 14;
        const rx = VW * 0.77 - w * 0.5 + Math.cos(time * 1.2 + i * 0.7) * 12;
        ctx.globalAlpha = Math.max(0.06, 0.34 - i * 0.02);
        ctx.fillRect(rx, ry, w, 2.2);
      }

      // Subtle moving horizontal ripples
      ctx.strokeStyle = 'rgba(160, 235, 232, 0.14)';
      ctx.lineWidth = 1.5;
      for (let r = 0; r < 5; r++) {
        const y = wy + 18 + r * 18;
        ctx.beginPath();
        for (let x = this.bleedLeft; x <= this.bleedRight; x += 48) {
          const offset = Math.sin((x + scroll * 0.3) * 0.02 + time * 1.4 + r) * 3;
          if (x === this.bleedLeft) ctx.moveTo(x, y + offset);
          else ctx.lineTo(x, y + offset);
        }
        ctx.stroke();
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

      const grad = ctx.createLinearGradient(0, CONFIG.GROUND_BASE_Y - 50, 0, VH);
      grad.addColorStop(0, pal.plainTop);
      grad.addColorStop(0.45, pal.plainMid);
      grad.addColorStop(1, pal.plainBottom);
      ctx.fillStyle = grad;
      ctx.fill();

      // Glowing frosted Nordic ridge rim line
      ctx.strokeStyle = pal.plainRim;
      ctx.lineWidth = 4;
      ctx.beginPath();
      for (let i = 0; i < crest.length; i++) {
        const pt = crest[i];
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
      ctx.stroke();

      // Stylized frosted grass tufts scrolling with terrain
      ctx.strokeStyle = pal.grassHighlight;
      ctx.lineWidth = 2;
      const tuftSpacing = 54;
      const firstTuft = Math.floor(world.scroll / tuftSpacing) * tuftSpacing;
      for (let wx = firstTuft - tuftSpacing; wx < world.scroll + VW + tuftSpacing; wx += tuftSpacing) {
        const sx = wx - world.scroll;
        const sy = world.getTerrainY(sx);
        const sway = Math.sin(world.time * 2.4 + wx * 0.03) * 3;
        ctx.globalAlpha = 0.48;
        ctx.beginPath();
        ctx.moveTo(sx, sy + 1);
        ctx.lineTo(sx - 4 + sway, sy - 9);
        ctx.moveTo(sx + 4, sy + 2);
        ctx.lineTo(sx + 7 + sway * 0.8, sy - 11);
        ctx.stroke();
      }

      ctx.restore();
    }

    _drawStandingStones(ctx, world) {
      const spacing = 460;
      const first = Math.floor(world.scroll / spacing) * spacing;
      ctx.save();
      for (let wx = first - spacing; wx < world.scroll + VW + spacing; wx += spacing) {
        const sx = wx - world.scroll;
        const sy = world.getTerrainY(sx);
        const h = 44 + (Math.abs(Math.sin(wx * 0.013)) * 28);
        const w = 18;

        ctx.fillStyle = 'rgba(20, 52, 62, 0.72)';
        ctx.beginPath();
        ctx.moveTo(sx - w * 0.55, sy + 4);
        ctx.lineTo(sx - w * 0.35, sy - h * 0.86);
        ctx.lineTo(sx, sy - h);
        ctx.lineTo(sx + w * 0.42, sy - h * 0.78);
        ctx.lineTo(sx + w * 0.52, sy + 4);
        ctx.closePath();
        ctx.fill();

        // Faint etched rune glow on each standing stone
        ctx.strokeStyle = 'rgba(92, 225, 198, 0.28)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(sx, sy - h * 0.72);
        ctx.lineTo(sx, sy - h * 0.34);
        ctx.moveTo(sx - 4, sy - h * 0.56);
        ctx.lineTo(sx + 4, sy - h * 0.48);
        ctx.stroke();
      }
      ctx.restore();
    }

    _drawHazards(ctx, hazards, time) {
      for (const h of hazards) {
        ctx.save();
        ctx.translate(h.x, h.y);

        // Soft frost base glow
        const glow = ctx.createRadialGradient(0, -h.height * 0.4, 4, 0, -h.height * 0.4, h.height * 0.9);
        glow.addColorStop(0, 'rgba(110, 210, 240, 0.22)');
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
        ctx.fillStyle = 'rgba(230, 250, 255, 0.36)';
        ctx.beginPath();
        ctx.moveTo(0, -h.height);
        ctx.lineTo(-h.width * 0.14, -h.height * 0.35);
        ctx.lineTo(-h.width * 0.46, 6);
        ctx.lineTo(-h.width * 0.26, -h.height * 0.55);
        ctx.closePath();
        ctx.fill();

        // Subtle pulse outline
        ctx.strokeStyle = `rgba(210, 246, 255, ${0.42 + 0.18 * Math.sin(time * 4 + h.phase)})`;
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
      // Flicker briefly while invulnerable after taking damage
      if (player.invulnTimer > 0 && Math.floor(time * 16) % 2 === 0) {
        ctx.save();
        ctx.globalAlpha = 0.45;
      } else {
        ctx.save();
      }

      // Ground contact shadow
      const groundDist = Math.max(0, player.groundY - (player.y + player.radius));
      const shadowScale = Math.max(0.32, 1 - groundDist / 260);
      ctx.fillStyle = 'rgba(4, 15, 20, 0.42)';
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

      // Squash and stretch transform based on vertical velocity / landing
      ctx.scale(player.scaleX, player.scaleY);

      // Main sphere body with radial lighting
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

      // Rotating inner meridian lines to convey rolling motion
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
      ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.beginPath();
      ctx.ellipse(-player.radius * 0.34, -player.radius * 0.38, 6.5, 3.8, -0.6, 0, Math.PI * 2);
      ctx.fill();

      // Rim outline
      ctx.strokeStyle = 'rgba(220, 255, 250, 0.72)';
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

    _drawSnow(ctx, world) {
      const count = Math.min(this.snowflakes.length, world.snowCount || 70);
      const wind = world.snowWind != null ? world.snowWind : -48;
      const fallSpeed = world.snowSpeed != null ? world.snowSpeed : 60;
      const spanW = this.bleedRight - this.bleedLeft;
      const spanH = this.bleedBottom - this.bleedTop;

      ctx.save();
      ctx.fillStyle = '#eefaff';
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
      vig.addColorStop(1, 'rgba(3, 10, 16, 0.36)');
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
