/*
 * Mana Brawl - visual effects toolkit.
 *
 * Particles, glows, impacts, damage numbers, banners and ultimate cut-ins.
 * Everything in this file is cosmetic: gameplay code never reads state back
 * from it, so effects can be tuned freely without changing how fights play.
 */
(function (global) {
    'use strict';

    const TAU = Math.PI * 2;
    const reducedMotion = !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
    // Effects quality presets: particle cap and the share of optional particles that spawn.
    const QUALITY = {
        high: { maxParticles: 900, keep: 1 },
        medium: { maxParticles: 520, keep: 0.65 },
        low: { maxParticles: 220, keep: 0.35 }
    };

    const math = {
        clamp(v, min, max) { return v < min ? min : (v > max ? max : v); },
        lerp(a, b, t) { return a + (b - a) * t; },
        rand(min, max) { return min + Math.random() * (max - min); },
        easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); },
        easeInCubic(t) { return t * t * t; },
        easeOutQuad(t) { return 1 - (1 - t) * (1 - t); },
        easeOutBack(t) {
            const c1 = 1.70158;
            const c3 = c1 + 1;
            return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
        },
        easeInOutSine(t) { return -(Math.cos(Math.PI * t) - 1) / 2; }
    };
    const { clamp, lerp, rand } = math;

    // ------------------------------------------------------------------
    // Colour helpers
    // ------------------------------------------------------------------
    const colorCache = new Map();
    let colorCtx = null;

    function parseColor(input) {
        const key = String(input || '#ffffff');
        const cached = colorCache.get(key);
        if (cached) return cached;
        if (!colorCtx) {
            const canvas = document.createElement('canvas');
            canvas.width = canvas.height = 1;
            colorCtx = canvas.getContext('2d');
        }
        colorCtx.fillStyle = '#000000';
        colorCtx.fillStyle = key;
        const normalized = colorCtx.fillStyle;
        let rgba;
        if (normalized[0] === '#') {
            const n = parseInt(normalized.slice(1), 16);
            rgba = { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255, a: 1 };
        } else {
            const parts = normalized.match(/[\d.]+/g) || [255, 255, 255, 1];
            rgba = { r: +parts[0], g: +parts[1], b: +parts[2], a: parts[3] !== undefined ? +parts[3] : 1 };
        }
        if (colorCache.size > 1024) colorCache.clear();
        colorCache.set(key, rgba);
        return rgba;
    }

    function rgba(color, alpha = 1) {
        const c = parseColor(color);
        return `rgba(${c.r}, ${c.g}, ${c.b}, ${alpha})`;
    }

    function lighten(color, amount, alpha = 1) {
        const c = parseColor(color);
        const r = Math.round(c.r + (255 - c.r) * amount);
        const g = Math.round(c.g + (255 - c.g) * amount);
        const b = Math.round(c.b + (255 - c.b) * amount);
        return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }

    function darken(color, amount, alpha = 1) {
        const c = parseColor(color);
        const k = 1 - amount;
        return `rgba(${Math.round(c.r * k)}, ${Math.round(c.g * k)}, ${Math.round(c.b * k)}, ${alpha})`;
    }

    // Additive blending makes dark colours invisible, so glows use a brightened copy.
    function vivid(color) {
        const c = parseColor(color);
        const peak = Math.max(c.r, c.g, c.b);
        if (peak >= 150) return `rgb(${c.r}, ${c.g}, ${c.b})`;
        if (peak < 8) return 'rgb(203, 213, 225)';
        const boost = 170 / peak;
        return `rgb(${Math.min(255, Math.round(c.r * boost))}, ${Math.min(255, Math.round(c.g * boost))}, ${Math.min(255, Math.round(c.b * boost))})`;
    }

    // ------------------------------------------------------------------
    // Cached sprites
    // ------------------------------------------------------------------
    const glowCache = new Map();

    function glowSprite(color, hot = false) {
        const c = parseColor(color);
        const key = `${c.r},${c.g},${c.b}${hot ? '|hot' : ''}`;
        let sprite = glowCache.get(key);
        if (sprite) return sprite;
        const size = 64;
        sprite = document.createElement('canvas');
        sprite.width = sprite.height = size;
        const g = sprite.getContext('2d');
        const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
        if (hot) {
            grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
            grad.addColorStop(0.2, `rgba(${c.r}, ${c.g}, ${c.b}, 0.95)`);
        } else {
            grad.addColorStop(0, `rgba(${c.r}, ${c.g}, ${c.b}, 0.9)`);
        }
        grad.addColorStop(0.45, `rgba(${c.r}, ${c.g}, ${c.b}, 0.3)`);
        grad.addColorStop(1, `rgba(${c.r}, ${c.g}, ${c.b}, 0)`);
        g.fillStyle = grad;
        g.fillRect(0, 0, size, size);
        if (glowCache.size > 256) glowCache.clear();
        glowCache.set(key, sprite);
        return sprite;
    }

    function drawGlow(ctx, x, y, radius, color, alpha = 1, hot = false) {
        if (!(radius > 0) || !(alpha > 0)) return;
        const previous = ctx.globalAlpha;
        ctx.globalAlpha = previous * Math.min(1, alpha);
        ctx.drawImage(glowSprite(color, hot), x - radius, y - radius, radius * 2, radius * 2);
        ctx.globalAlpha = previous;
    }

    const silhouetteCache = new Map();

    // A solid-colour cut-out of a sprite, used for hit flashes and afterimages.
    function silhouette(image, width, height, color) {
        if (!image || !image.complete || !image.naturalWidth) return null;
        const w = Math.max(1, Math.round(width));
        const h = Math.max(1, Math.round(height));
        const key = `${image.src}|${w}|${h}|${color}`;
        let canvas = silhouetteCache.get(key);
        if (canvas) return canvas;
        if (silhouetteCache.size > 160) silhouetteCache.clear();
        canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const g = canvas.getContext('2d');
        g.drawImage(image, 0, 0, w, h);
        g.globalCompositeOperation = 'source-in';
        g.fillStyle = color;
        g.fillRect(0, 0, w, h);
        silhouetteCache.set(key, canvas);
        return canvas;
    }

    // Jagged lightning between two points. Re-randomised every call, so it flickers.
    function drawBolt(ctx, x1, y1, x2, y2, color, width = 3, jitter = 18, branches = 2) {
        const dx = x2 - x1;
        const dy = y2 - y1;
        const dist = Math.hypot(dx, dy);
        if (dist < 2) return;
        const segments = Math.max(4, Math.min(22, Math.round(dist / 26)));
        const nx = -dy / dist;
        const ny = dx / dist;
        const points = [x1, y1];
        for (let i = 1; i < segments; i++) {
            const k = i / segments;
            const off = (Math.random() - 0.5) * 2 * jitter * Math.sin(k * Math.PI);
            points.push(x1 + dx * k + nx * off, y1 + dy * k + ny * off);
        }
        points.push(x2, y2);
        const trace = () => {
            ctx.beginPath();
            ctx.moveTo(points[0], points[1]);
            for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
            ctx.stroke();
        };
        const previous = ctx.globalAlpha;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = color;
        ctx.lineWidth = width * 3.2;
        ctx.globalAlpha = previous * 0.35;
        trace();
        ctx.globalAlpha = previous;
        ctx.lineWidth = width;
        trace();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(1, width * 0.4);
        trace();
        for (let b = 0; b < branches; b++) {
            const idx = 2 * (1 + Math.floor(Math.random() * (segments - 2)));
            const bx = points[idx];
            const by = points[idx + 1];
            const angle = Math.atan2(dy, dx) + (Math.random() - 0.5) * 1.8;
            const len = dist * rand(0.12, 0.25);
            ctx.strokeStyle = color;
            ctx.lineWidth = Math.max(1, width * 0.6);
            ctx.beginPath();
            ctx.moveTo(bx, by);
            ctx.lineTo(bx + Math.cos(angle) * len * 0.5 + (Math.random() - 0.5) * jitter, by + Math.sin(angle) * len * 0.5 + (Math.random() - 0.5) * jitter);
            ctx.lineTo(bx + Math.cos(angle) * len, by + Math.sin(angle) * len);
            ctx.stroke();
        }
    }

    function spriteNeedsFlip(entity, facing = entity.facingDirection) {
        return entity.spriteFlipped ? facing === 1 : facing === -1;
    }

    function teamColor(tag) {
        if (tag === 'p1') return '#38bdf8';
        if (tag === 'p2') return '#f87171';
        return '#e2e8f0';
    }

    function damageColor(amount) {
        if (amount >= 45) return '#fb7185';
        if (amount >= 25) return '#fb923c';
        if (amount >= 10) return '#fde047';
        return '#f8fafc';
    }

    // Whole numbers read better mid-fight. Chip damage under 0.5 stays hidden until
    // stacked hits add up to something worth showing.
    function numberLabel(value, prefix) {
        if (!(value >= 0.5)) return '';
        return (prefix || '') + Math.round(value).toString();
    }

    // ------------------------------------------------------------------
    // Effect system
    // ------------------------------------------------------------------
    class EffectSystem {
        constructor(game) {
            this.game = game;
            this.time = 0;
            this.uiTime = 0;
            this.particles = [];
            this.texts = [];
            this.cutIns = [];
            this.banners = [];
            this.flash = { alpha: 0, color: '#ffffff', decay: 4 };
            this.shakeAmount = 0;
            this.shakeSeed = Math.random() * 100;
            this.maxParticles = 900;
            this.keepRatio = 1;
            this.dustColor = 'rgb(214, 205, 186)';
            this.initStage?.();
            this.applySettings();
            FX.active = this;
            FX.now = 0;
        }

        // Player settings (js/core.js): effects quality thins out particles, shake can be
        // turned down or off, damage numbers can be hidden.
        applySettings() {
            const settings = global.Settings;
            const quality = settings ? settings.get('effectsQuality') : 'high';
            const profile = QUALITY[quality] || QUALITY.high;
            this.maxParticles = profile.maxParticles;
            this.keepRatio = profile.keep;
            this.shakeScale = settings ? Math.max(0, Number(settings.get('screenShake')) || 0) : 1;
            this.showDamageNumbers = settings ? settings.get('damageNumbers') !== false : true;
        }

        // -------------------------------- core --------------------------------
        spawn(p) {
            if (p.priority !== true && this.keepRatio < 1 && Math.random() > this.keepRatio) return null;
            if (this.particles.length >= this.maxParticles) {
                if (p.priority !== true) return null;
                this.particles.shift();
            }
            p.maxLife = p.maxLife || p.life || 0.4;
            p.life = p.life || p.maxLife;
            p.vx = p.vx || 0;
            p.vy = p.vy || 0;
            p.rot = p.rot || 0;
            this.particles.push(p);
            return p;
        }

        // dt drives the world (particles, damage numbers) and slows with hit-stop or K.O. slow-mo.
        // uiDt drives screen-level effects (flash, shake, banners, cut-ins), which stay in real time.
        update(dt, uiDt = dt) {
            this.time += dt;
            this.uiTime += uiDt;
            FX.now = this.time;

            const list = this.particles;
            let write = 0;
            for (let i = 0; i < list.length; i++) {
                const p = list[i];
                p.life -= dt;
                if (p.life <= 0) continue;
                if (p.drag) {
                    const f = Math.max(0, 1 - p.drag * dt);
                    p.vx *= f;
                    p.vy *= f;
                }
                if (p.gravity) p.vy += p.gravity * dt;
                if (p.target) {
                    const tx = p.target.x + p.target.width / 2;
                    const ty = p.target.y + p.target.height / 2;
                    const pull = Math.min(1, dt * (p.pull || 9));
                    p.vx += (tx - p.x) * pull * 3;
                    p.vy += (ty - p.y) * pull * 3;
                    if (Math.abs(tx - p.x) + Math.abs(ty - p.y) < 18) p.life = Math.min(p.life, 0.05);
                }
                p.x += p.vx * dt;
                p.y += p.vy * dt;
                if (p.vrot) p.rot += p.vrot * dt;
                if (p.floorY !== undefined && p.y > p.floorY) {
                    p.y = p.floorY;
                    p.vy *= -0.35;
                    p.vx *= 0.65;
                    if (p.vrot) p.vrot *= 0.6;
                }
                list[write++] = p;
            }
            list.length = write;

            for (let i = this.texts.length - 1; i >= 0; i--) {
                const t = this.texts[i];
                t.life -= dt;
                t.popAge += dt;
                if (t.life <= 0) {
                    this.texts.splice(i, 1);
                    continue;
                }
                t.vy += 160 * dt;
                t.vx *= Math.max(0, 1 - dt * 3);
                if (t.vy > 25) t.vy = 25;
                t.x += t.vx * dt;
                t.y += t.vy * dt;
            }

            this.cutIns.forEach(cut => { cut.t += uiDt; });
            this.cutIns = this.cutIns.filter(cut => cut.t < cut.duration);
            this.banners.forEach(banner => { banner.t += uiDt; });
            this.banners = this.banners.filter(banner => banner.t < banner.delay + banner.duration);

            this.updateStage?.(dt, uiDt);
            this.flash.alpha = Math.max(0, this.flash.alpha - uiDt * this.flash.decay);
            this.shakeAmount = Math.max(0, this.shakeAmount - uiDt * (9 + this.shakeAmount * 5));
        }

        addShake(amount) {
            const scaled = (reducedMotion ? amount * 0.3 : amount) * (this.shakeScale ?? 1);
            if (!(scaled > 0)) return;
            this.shakeAmount = Math.min(20, Math.max(this.shakeAmount, scaled) + scaled * 0.15);
        }

        getShake() {
            const a = this.shakeAmount;
            if (a < 0.15) return { x: 0, y: 0 };
            const t = this.uiTime * 38 + this.shakeSeed;
            return {
                x: (Math.sin(t * 1.13) * 0.6 + Math.sin(t * 2.71) * 0.4) * a,
                y: (Math.sin(t * 1.57 + 2.1) * 0.6 + Math.sin(t * 3.33 + 0.7) * 0.4) * a
            };
        }

        screenFlash(color = '#ffffff', alpha = 0.6, decay = 4) {
            const scaled = reducedMotion ? alpha * 0.4 : alpha;
            if (scaled >= this.flash.alpha) {
                this.flash.color = color;
                this.flash.decay = decay;
            }
            this.flash.alpha = Math.min(0.95, Math.max(this.flash.alpha, scaled));
        }

        // ------------------------------ emitters ------------------------------
        glow(x, y, size, color, life = 0.25, opts = {}) {
            return this.spawn(Object.assign({ kind: 'glow', x, y, size, size2: opts.size2 !== undefined ? opts.size2 : size * 0.4, color: vivid(color), life, additive: true }, opts));
        }

        ring(x, y, from, to, color, life = 0.35, opts = {}) {
            return this.spawn(Object.assign({ kind: 'ring', x, y, size: from, size2: to, width: 4, color: vivid(color), life, additive: true }, opts));
        }

        sparks(x, y, color, count, opts = {}) {
            const c = vivid(color);
            const base = opts.angle;
            const spread = opts.spread !== undefined ? opts.spread : TAU;
            const speedMin = opts.speedMin || 180;
            const speedMax = opts.speedMax || 520;
            for (let i = 0; i < count; i++) {
                const angle = base === undefined ? Math.random() * TAU : base + (Math.random() - 0.5) * spread;
                const speed = rand(speedMin, speedMax);
                this.spawn({
                    kind: 'spark',
                    x, y,
                    vx: Math.cos(angle) * speed,
                    vy: Math.sin(angle) * speed,
                    drag: opts.drag !== undefined ? opts.drag : 3.5,
                    gravity: opts.gravity !== undefined ? opts.gravity : 650,
                    life: rand(opts.lifeMin || 0.14, opts.lifeMax || 0.38),
                    size: rand(1.4, opts.width || 3.2),
                    color: opts.white !== false && i % 4 === 0 ? '#ffffff' : c,
                    stretch: opts.stretch || 0.035,
                    additive: true
                });
            }
        }

        embers(x, y, color, count, opts = {}) {
            const c = vivid(color);
            for (let i = 0; i < count; i++) {
                const spreadX = opts.spreadX || 20;
                const spreadY = opts.spreadY || 20;
                this.spawn({
                    kind: 'glow',
                    x: x + rand(-spreadX, spreadX),
                    y: y + rand(-spreadY, spreadY),
                    vx: rand(-40, 40) + (opts.vx || 0),
                    vy: rand(-110, -30) + (opts.vy || 0),
                    drag: 1.5,
                    gravity: opts.gravity || 0,
                    size: rand(opts.sizeMin || 3, opts.sizeMax || 7),
                    size2: 0.5,
                    life: rand(opts.lifeMin || 0.4, opts.lifeMax || 0.9),
                    color: c,
                    hot: opts.hot !== false,
                    flicker: opts.flicker !== false,
                    additive: true
                });
            }
        }

        smoke(x, y, count, opts = {}) {
            const color = opts.color || 'rgb(70, 72, 82)';
            for (let i = 0; i < count; i++) {
                const size = rand(opts.sizeMin || 10, opts.sizeMax || 20);
                this.spawn({
                    kind: 'smoke',
                    x: x + rand(-(opts.spreadX || 14), opts.spreadX || 14),
                    y: y + rand(-(opts.spreadY || 10), opts.spreadY || 10),
                    vx: rand(-60, 60) + (opts.vx || 0),
                    vy: rand(-70, -15) + (opts.vy || 0),
                    drag: 2.2,
                    size,
                    size2: size * (opts.grow || 2.4),
                    life: rand(opts.lifeMin || 0.5, opts.lifeMax || 1.0),
                    color,
                    alpha: opts.alpha || 0.5,
                    additive: false
                });
            }
        }

        dust(x, y, count, opts = {}) {
            const color = opts.color || this.dustColor;
            const dir = opts.dir || 0;
            for (let i = 0; i < count; i++) {
                const side = dir || (Math.random() < 0.5 ? -1 : 1);
                const size = rand(opts.sizeMin || 4, opts.sizeMax || 9);
                this.spawn({
                    kind: 'smoke',
                    x: x + rand(-6, 6),
                    y: y - rand(0, 6),
                    vx: side * rand(opts.speedMin || 40, opts.speedMax || 160),
                    vy: rand(-55, -10),
                    drag: 4,
                    size,
                    size2: size * 2.6,
                    life: rand(0.3, 0.55),
                    color,
                    alpha: opts.alpha || 0.55,
                    additive: false
                });
            }
        }

        debris(x, y, color, count, opts = {}) {
            for (let i = 0; i < count; i++) {
                const angle = opts.angle !== undefined ? opts.angle + (Math.random() - 0.5) * (opts.spread || 1.6) : -Math.PI / 2 + (Math.random() - 0.5) * 2.4;
                const speed = rand(opts.speedMin || 160, opts.speedMax || 420);
                this.spawn({
                    kind: 'shard',
                    x, y,
                    vx: Math.cos(angle) * speed,
                    vy: Math.sin(angle) * speed,
                    gravity: 1300,
                    drag: 0.6,
                    vrot: rand(-14, 14),
                    rot: Math.random() * TAU,
                    size: rand(opts.sizeMin || 3, opts.sizeMax || 7),
                    life: rand(0.5, 0.95),
                    color,
                    floorY: opts.floorY,
                    additive: !!opts.additive
                });
            }
        }

        star(x, y, size, color, life = 0.2, spikes = 10) {
            const lengths = [];
            for (let i = 0; i < spikes; i++) lengths.push(rand(0.55, 1));
            return this.spawn({ kind: 'star', x, y, size, color: vivid(color), life, spikes, lengths, rot: Math.random() * TAU, additive: true });
        }

        lightning(x1, y1, x2, y2, color = '#bae6fd', opts = {}) {
            return this.spawn({
                kind: 'bolt',
                x: x1, y: y1, x2, y2,
                color: vivid(color),
                width: opts.width || 3,
                life: opts.life || 0.18,
                jitter: opts.jitter || 18,
                branches: opts.branches !== undefined ? opts.branches : 2,
                additive: true,
                priority: opts.priority
            });
        }

        streak(x1, y1, x2, y2, color, width = 10, life = 0.25) {
            return this.spawn({ kind: 'streak', x: x2, y: y2, x1, y1, color: vivid(color), width, life, additive: true });
        }

        afterimage(entity, color, life = 0.3, alpha = 0.55, x = entity.x, y = entity.y) {
            const image = entity.image;
            if (!image || !image.complete || !image.naturalWidth) return null;
            const canvas = silhouette(image, entity.width, entity.height, vivid(color));
            if (!canvas) return null;
            return this.spawn({
                kind: 'ghost',
                x, y,
                w: entity.width,
                h: entity.height,
                canvas,
                flip: spriteNeedsFlip(entity),
                alpha,
                life,
                additive: true
            });
        }

        arc(x, y, opts) {
            return this.spawn(Object.assign({ kind: 'arc', x, y, life: 0.22, additive: true }, opts, { color: vivid(opts.color || '#ffffff') }));
        }

        // ------------------------------ composites ------------------------------
        impact(x, y, opts = {}) {
            const damage = opts.damage || 10;
            const power = clamp(damage / 40, 0.15, 1.6);
            const color = vivid(opts.color || '#ffffff');
            const dirX = opts.dirX || 0;
            const dirY = opts.dirY || 0;
            const angle = dirX || dirY ? Math.atan2(dirY, dirX) : undefined;

            this.glow(x, y, 22 + 46 * power, color, 0.16, { hot: true, size2: 8, priority: true });
            this.ring(x, y, 6, 28 + 64 * power, '#ffffff', 0.26 + power * 0.08, { width: 2.5 + 3.5 * power, priority: true });
            this.sparks(x, y, color, Math.round(6 + 14 * power), {
                angle,
                spread: angle === undefined ? TAU : 1.9,
                speedMin: 220,
                speedMax: 520 + 380 * power
            });
            if (power >= 0.55) this.star(x, y, 46 + 46 * power, color, 0.2 + power * 0.05, 9 + Math.round(power * 4));
            if (power >= 0.9) {
                this.ring(x, y, 12, 90 + 60 * power, color, 0.45, { width: 6 });
                this.embers(x, y, color, 6, { spreadX: 12, spreadY: 12 });
            }
            this.addShake(1.5 + power * 6.5);
        }

        damageNumber(key, x, y, amount, opts = {}) {
            if (!(amount > 0) || this.showDamageNumbers === false) return null;
            const existing = key ? this.texts.find(t => t.key === key && this.time - t.lastHit < 0.33 && t.life > 0.2) : null;
            if (existing) {
                existing.value += amount;
                existing.label = numberLabel(existing.value, opts.prefix);
                existing.lastHit = this.time;
                existing.life = existing.maxLife;
                existing.popAge = 0.04;
                existing.color = opts.color || damageColor(existing.value);
                existing.size = Math.min(44, 19 + existing.value * 0.3);
                return existing;
            }
            const text = {
                key,
                value: amount,
                label: numberLabel(amount, opts.prefix),
                x: x + rand(-16, 16),
                y,
                vx: rand(-35, 35),
                vy: -150,
                life: 0.95,
                maxLife: 0.95,
                popAge: 0,
                lastHit: this.time,
                color: opts.color || damageColor(amount),
                size: Math.min(44, 19 + amount * 0.3)
            };
            this.texts.push(text);
            if (this.texts.length > 40) this.texts.shift();
            return text;
        }

        text(x, y, label, color = '#ffffff', opts = {}) {
            const text = {
                key: null,
                value: 0,
                label,
                x,
                y,
                vx: opts.vx || 0,
                vy: opts.vy !== undefined ? opts.vy : -120,
                life: opts.life || 0.9,
                maxLife: opts.life || 0.9,
                popAge: 0,
                lastHit: this.time,
                color,
                size: opts.size || 20
            };
            this.texts.push(text);
            return text;
        }

        explosion(x, y, radius = 60, color = '#fb923c', opts = {}) {
            const c = vivid(color);
            this.game?.scarGround?.(x, y + radius * 0.5, radius * 1.1, c);
            this.glow(x, y, radius * 2.2, c, 0.22, { hot: true, size2: radius * 0.6, priority: true });
            this.ring(x, y, radius * 0.25, radius * 1.7, '#fff7ed', 0.38, { width: 5, priority: true });
            for (let i = 0; i < 10; i++) {
                const angle = Math.random() * TAU;
                const speed = rand(40, 160) * (radius / 60);
                this.spawn({
                    kind: 'glow',
                    x: x + Math.cos(angle) * radius * 0.2,
                    y: y + Math.sin(angle) * radius * 0.2,
                    vx: Math.cos(angle) * speed,
                    vy: Math.sin(angle) * speed - 30,
                    drag: 3,
                    size: radius * rand(0.45, 0.75),
                    size2: radius * 0.15,
                    life: rand(0.3, 0.55),
                    color: i % 2 ? c : '#fde047',
                    hot: true,
                    additive: true
                });
            }
            this.smoke(x, y, opts.smoke !== undefined ? opts.smoke : 7, {
                sizeMin: radius * 0.25,
                sizeMax: radius * 0.45,
                spreadX: radius * 0.4,
                spreadY: radius * 0.3,
                color: opts.smokeColor || 'rgb(58, 52, 56)',
                lifeMin: 0.7,
                lifeMax: 1.3,
                alpha: 0.55
            });
            this.sparks(x, y, c, 18, { speedMin: 260, speedMax: 820, lifeMax: 0.5 });
            this.debris(x, y, opts.debrisColor || 'rgb(68, 52, 44)', opts.debris !== undefined ? opts.debris : 8, { floorY: opts.floorY });
            this.addShake(Math.min(14, radius / 7));
        }

        landing(x, y, width, impact) {
            const count = Math.round(3 + impact * 9);
            for (let side = -1; side <= 1; side += 2) {
                this.dust(x + side * width * 0.25, y, Math.ceil(count / 2), { dir: side, speedMin: 60, speedMax: 120 + impact * 220, sizeMin: 4 + impact * 3, sizeMax: 8 + impact * 6 });
            }
            if (impact > 0.45) {
                this.ring(x, y, width * 0.3, width * (0.9 + impact), this.dustColor, 0.32, { squash: 0.22, width: 3, additive: false, alpha: 0.6 });
            }
            if (impact > 0.8) this.addShake(impact * 3);
        }

        jumpPuff(x, y, width) {
            this.dust(x, y, 5, { speedMin: 30, speedMax: 110, sizeMin: 3, sizeMax: 7, alpha: 0.45 });
            this.ring(x, y, width * 0.2, width * 0.75, this.dustColor, 0.22, { squash: 0.25, width: 2, additive: false, alpha: 0.5 });
        }

        footstep(x, y, dir) {
            this.dust(x, y, 1 + (Math.random() < 0.4 ? 1 : 0), { dir, speedMin: 20, speedMax: 70, sizeMin: 3, sizeMax: 6, alpha: 0.35 });
        }

        dashStreak(entity, fromX, fromY, color, opts = {}) {
            const c = color || teamColor(entity.tag);
            const w = entity.width;
            const h = entity.height;
            const x2 = entity.x + w / 2;
            const y2 = entity.y + h / 2;
            const x1 = fromX + w / 2;
            const y1 = fromY + h / 2;
            if (opts.ghost !== false) this.afterimage(entity, c, 0.32, 0.55, fromX, fromY);
            for (let i = 0; i < 5; i++) {
                const off = (i - 2) * h * 0.18;
                this.streak(x1, y1 + off, x2, y2 + off, i === 2 ? '#ffffff' : c, i === 2 ? 7 : 4, 0.18 + Math.random() * 0.1);
            }
            this.dust(fromX + w / 2, fromY + h, 4, { speedMin: 40, speedMax: 140 });
        }

        heal(entity, amount) {
            const cx = entity.x + entity.width / 2;
            const count = Math.min(14, 3 + Math.round(amount / 4));
            for (let i = 0; i < count; i++) {
                this.spawn({
                    kind: 'plus',
                    x: cx + rand(-entity.width * 0.55, entity.width * 0.55),
                    y: entity.y + rand(entity.height * 0.25, entity.height),
                    vx: rand(-10, 10),
                    vy: rand(-110, -55),
                    drag: 0.8,
                    size: rand(4, 8),
                    life: rand(0.6, 1.0),
                    color: i % 3 === 0 ? '#bbf7d0' : '#4ade80',
                    additive: true
                });
            }
            this.glow(cx, entity.y + entity.height * 0.55, entity.height * 0.7, '#22c55e', 0.4, { size2: entity.height * 0.5, alpha: 0.55 });
            this.damageNumber(`heal-${entity.tag}`, cx, entity.y + 4, amount, { color: '#4ade80', prefix: '+' });
        }

        pickup(entity, color, label) {
            const cx = entity.x + entity.width / 2;
            const cy = entity.y + entity.height / 2;
            this.ring(cx, cy, 10, 90, color, 0.4, { width: 5 });
            this.glow(cx, cy, 80, color, 0.3, { hot: true, size2: 30 });
            for (let i = 0; i < 16; i++) {
                const angle = (i / 16) * TAU;
                const dist = rand(70, 120);
                this.spawn({
                    kind: 'glow',
                    x: cx + Math.cos(angle) * dist,
                    y: cy + Math.sin(angle) * dist,
                    vx: -Math.sin(angle) * 220,
                    vy: Math.cos(angle) * 220,
                    target: entity,
                    pull: 7,
                    size: rand(4, 7),
                    size2: 2,
                    life: 0.7,
                    color: vivid(color),
                    hot: true,
                    additive: true
                });
            }
            if (label) this.text(cx, entity.y - 6, label, color, { size: 22, vy: -110, life: 0.95 });
        }

        summon(x, y, width, color = '#a78bfa') {
            this.ring(x, y, width * 0.2, width * 1.1, color, 0.55, { squash: 0.3, width: 4 });
            this.ring(x, y, width * 0.1, width * 0.7, '#ffffff', 0.45, { squash: 0.3, width: 2 });
            this.glow(x, y - 20, width * 1.2, color, 0.4, { size2: width * 0.4 });
            this.embers(x, y - 10, color, 10, { spreadX: width * 0.45, spreadY: 6, vy: -60 });
        }

        poof(x, y, color = 'rgb(148, 163, 184)', size = 30) {
            this.smoke(x, y, 6, { color, sizeMin: size * 0.35, sizeMax: size * 0.6, spreadX: size * 0.4, spreadY: size * 0.4, lifeMin: 0.4, lifeMax: 0.7, alpha: 0.6 });
            this.sparks(x, y, color, 6, { speedMin: 80, speedMax: 220, gravity: 0 });
        }

        respawn(x, y, height, color) {
            const c = color || '#e0f2fe';
            this.spawn({ kind: 'beam', x, y: 0, width: 70, height: y, color: vivid(c), life: 0.55, additive: true, priority: true });
            this.ring(x, y, 10, 110, c, 0.5, { squash: 0.28, width: 5, priority: true });
            this.embers(x, y - height * 0.5, c, 14, { spreadX: 30, spreadY: height * 0.5, vy: -40 });
        }

        ultimate(player, name, color) {
            const c = vivid(color || '#facc15');
            const cx = player.x + player.width / 2;
            const cy = player.y + player.height / 2;
            this.glow(cx, cy, 190, c, 0.4, { hot: true, size2: 60, priority: true });
            this.ring(cx, cy, 20, 260, c, 0.6, { width: 8, priority: true });
            this.ring(cx, cy, 10, 170, '#ffffff', 0.42, { width: 4, priority: true });
            for (let i = 0; i < 22; i++) {
                const angle = (i / 22) * TAU + Math.random() * 0.2;
                const dist = rand(150, 240);
                this.streak(cx + Math.cos(angle) * dist, cy + Math.sin(angle) * dist, cx + Math.cos(angle) * 40, cy + Math.sin(angle) * 40, i % 3 === 0 ? '#ffffff' : c, rand(2, 5), rand(0.2, 0.35));
            }
            this.embers(cx, cy, c, 18, { spreadX: player.width * 0.6, spreadY: player.height * 0.5, vy: -80, sizeMax: 9 });
            this.screenFlash(c, 0.22, 3.2);
            this.addShake(8);

            if (player.tag) {
                this.cutIns = this.cutIns.filter(cut => cut.tag !== player.tag);
                this.cutIns.push({
                    tag: player.tag,
                    player,
                    image: player.image,
                    flipNative: !!player.spriteFlipped,
                    name: name || 'Ultimate',
                    color: c,
                    t: 0,
                    duration: 1.2,
                    side: player.tag === 'p2' ? -1 : 1
                });
            }
        }

        banner(text, opts = {}) {
            this.banners.push({
                text,
                sub: opts.sub || '',
                color: opts.color || '#facc15',
                color2: opts.color2 || '#fb923c',
                size: opts.size || 96,
                t: 0,
                delay: opts.delay || 0,
                duration: opts.duration || 1.2,
                y: opts.y !== undefined ? opts.y : 0.42
            });
        }

        ko(x, y, color, label = 'K.O.!') {
            this.explosion(x, y, 95, color || '#fb7185', { debris: 14, smoke: 10 });
            this.star(x, y, 220, '#ffffff', 0.45, 16);
            this.ring(x, y, 30, 520, '#ffffff', 0.9, { width: 10, priority: true });
            this.screenFlash('#ffffff', 0.85, 2.2);
            this.addShake(16);
            this.banner(label, { size: 150, duration: 1.9, color: '#fef08a', color2: '#f97316', y: 0.44 });
        }

        // ------------------------------ drawing ------------------------------
        drawWorld(ctx) {
            if (!this.particles.length && !this.texts.length) return;
            const base = ctx.getTransform();
            ctx.save();
            for (let i = 0; i < this.particles.length; i++) {
                const p = this.particles[i];
                if (!p.additive) this.drawParticle(ctx, p, base);
            }
            ctx.globalCompositeOperation = 'lighter';
            for (let i = 0; i < this.particles.length; i++) {
                const p = this.particles[i];
                if (p.additive) this.drawParticle(ctx, p, base);
            }
            ctx.restore();
            this.drawTexts(ctx);
        }

        drawParticle(ctx, p, base) {
            const t = 1 - p.life / p.maxLife;
            const alpha = (p.alpha !== undefined ? p.alpha : 1) * (1 - t);
            if (alpha <= 0.002) return;

            switch (p.kind) {
                case 'glow': {
                    const radius = lerp(p.size, p.size2 !== undefined ? p.size2 : p.size, math.easeOutQuad(t));
                    drawGlow(ctx, p.x, p.y, radius, p.color, p.flicker ? alpha * (0.55 + Math.random() * 0.45) : alpha, p.hot);
                    break;
                }
                case 'smoke': {
                    const radius = lerp(p.size, p.size2, math.easeOutQuad(t));
                    drawGlow(ctx, p.x, p.y, radius, p.color, alpha, false);
                    break;
                }
                case 'spark': {
                    const speed = Math.hypot(p.vx, p.vy);
                    const len = clamp(speed * (p.stretch || 0.035), 3, 70);
                    const nx = speed > 0 ? p.vx / speed : 0;
                    const ny = speed > 0 ? p.vy / speed : 0;
                    ctx.globalAlpha = alpha;
                    ctx.strokeStyle = p.color;
                    ctx.lineWidth = p.size * (1 - t * 0.5);
                    ctx.lineCap = 'round';
                    ctx.beginPath();
                    ctx.moveTo(p.x - nx * len, p.y - ny * len);
                    ctx.lineTo(p.x, p.y);
                    ctx.stroke();
                    break;
                }
                case 'ring': {
                    const radius = lerp(p.size, p.size2, math.easeOutCubic(t));
                    ctx.globalAlpha = alpha;
                    ctx.strokeStyle = p.color;
                    ctx.lineWidth = Math.max(0.5, (p.width || 4) * (1 - t));
                    ctx.beginPath();
                    ctx.ellipse(p.x, p.y, Math.max(0.1, radius * (p.squashX || 1)), Math.max(0.1, radius * (p.squash || 1)), 0, 0, TAU);
                    ctx.stroke();
                    break;
                }
                case 'shard': {
                    ctx.globalAlpha = Math.min(1, alpha * 1.6);
                    ctx.fillStyle = p.color;
                    ctx.translate(p.x, p.y);
                    ctx.rotate(p.rot);
                    ctx.beginPath();
                    ctx.moveTo(p.size, 0);
                    ctx.lineTo(-p.size * 0.6, p.size * 0.7);
                    ctx.lineTo(-p.size * 0.4, -p.size * 0.8);
                    ctx.closePath();
                    ctx.fill();
                    ctx.setTransform(base);
                    break;
                }
                case 'star': {
                    const radius = lerp(p.size * 0.35, p.size, math.easeOutCubic(t));
                    ctx.globalAlpha = alpha;
                    ctx.strokeStyle = p.color;
                    ctx.lineCap = 'round';
                    for (let i = 0; i < p.spikes; i++) {
                        const angle = p.rot + (i / p.spikes) * TAU;
                        const len = radius * p.lengths[i];
                        ctx.lineWidth = (i % 2 ? 2 : 4) * (1 - t * 0.6);
                        ctx.beginPath();
                        ctx.moveTo(p.x + Math.cos(angle) * radius * 0.22, p.y + Math.sin(angle) * radius * 0.22);
                        ctx.lineTo(p.x + Math.cos(angle) * len, p.y + Math.sin(angle) * len);
                        ctx.stroke();
                    }
                    break;
                }
                case 'ghost': {
                    ctx.globalAlpha = alpha;
                    if (p.flip) {
                        ctx.translate(p.x + p.w, p.y);
                        ctx.scale(-1, 1);
                        ctx.drawImage(p.canvas, 0, 0, p.w, p.h);
                        ctx.setTransform(base);
                    } else {
                        ctx.drawImage(p.canvas, p.x, p.y, p.w, p.h);
                    }
                    break;
                }
                case 'bolt': {
                    ctx.globalAlpha = alpha;
                    this.drawBolt(ctx, p.x, p.y, p.x2, p.y2, p.color, p.width, p.jitter, p.branches);
                    break;
                }
                case 'streak': {
                    ctx.globalAlpha = alpha;
                    ctx.strokeStyle = p.color;
                    ctx.lineCap = 'round';
                    ctx.lineWidth = Math.max(0.5, p.width * (1 - t));
                    const k = math.easeOutCubic(Math.min(1, t * 1.8));
                    ctx.beginPath();
                    ctx.moveTo(lerp(p.x1, p.x, k), lerp(p.y1, p.y, k));
                    ctx.lineTo(p.x, p.y);
                    ctx.stroke();
                    break;
                }
                case 'plus': {
                    const s = p.size;
                    ctx.globalAlpha = alpha;
                    ctx.fillStyle = p.color;
                    ctx.fillRect(p.x - s, p.y - s * 0.3, s * 2, s * 0.6);
                    ctx.fillRect(p.x - s * 0.3, p.y - s, s * 0.6, s * 2);
                    break;
                }
                case 'arc': {
                    this.drawArcParticle(ctx, p, t, base);
                    break;
                }
                case 'beam': {
                    const w = p.width * (1 - t * 0.7);
                    ctx.globalAlpha = alpha;
                    const grad = ctx.createLinearGradient(p.x - w / 2, 0, p.x + w / 2, 0);
                    grad.addColorStop(0, rgba(p.color, 0));
                    grad.addColorStop(0.5, rgba(p.color, 0.85));
                    grad.addColorStop(1, rgba(p.color, 0));
                    ctx.fillStyle = grad;
                    ctx.fillRect(p.x - w / 2, p.y, w, p.height);
                    ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
                    ctx.fillRect(p.x - w * 0.08, p.y, w * 0.16, p.height);
                    break;
                }
                default: {
                    ctx.globalAlpha = alpha;
                    ctx.fillStyle = p.color;
                    ctx.beginPath();
                    ctx.arc(p.x, p.y, p.size || 3, 0, TAU);
                    ctx.fill();
                }
            }
        }

        // Crescent "swoosh" used by melee swings. Sweeps in, then fades.
        drawArcParticle(ctx, p, t, base) {
            const sweep = math.easeOutCubic(Math.min(1, t * 2.6));
            const fade = 1 - math.easeInCubic(Math.max(0, (t - 0.35) / 0.65));
            if (fade <= 0) return;
            const rx = p.rx || 50;
            const ry = p.ry || 50;
            const start = p.start !== undefined ? p.start : -1.9;
            const end = p.end !== undefined ? p.end : 1.5;
            const a1 = lerp(start, end, sweep);
            const a0 = lerp(start, end, Math.max(0, sweep - (p.tail || 0.85)));
            ctx.translate(p.x, p.y);
            ctx.scale(p.dir || 1, 1);
            if (p.rot) ctx.rotate(p.rot);
            ctx.globalAlpha = fade * 0.4;
            ctx.strokeStyle = p.color;
            ctx.lineCap = 'round';
            ctx.lineWidth = (p.thickness || 14) * 1.8;
            ctx.beginPath();
            ctx.ellipse(0, 0, rx, ry, 0, a0, a1);
            ctx.stroke();
            ctx.globalAlpha = fade * 0.95;
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.ellipse(0, 0, rx, ry, 0, a0, a1);
            ctx.ellipse(-rx * 0.16, 0, rx * 0.84, ry * 0.86, 0, a1, a0, true);
            ctx.closePath();
            ctx.fill();
            ctx.globalAlpha = fade;
            ctx.strokeStyle = '#ffffff';
            if (p.core) {
                // Energy blade: a white-hot core running through the middle of the swoosh.
                ctx.lineWidth = Math.max(2, (p.thickness || 14) * 0.45);
                ctx.beginPath();
                ctx.ellipse(-rx * 0.08, 0, rx * 0.92, ry * 0.93, 0, a0 + (a1 - a0) * 0.25, a1);
                ctx.stroke();
            } else {
                ctx.lineWidth = Math.max(1.5, (p.thickness || 14) * 0.18);
                ctx.beginPath();
                ctx.ellipse(0, 0, rx, ry, 0, Math.max(a0, a1 - 1.2), a1);
                ctx.stroke();
            }
            ctx.setTransform(base);
        }

        drawBolt(ctx, x1, y1, x2, y2, color, width, jitter, branches) {
            drawBolt(ctx, x1, y1, x2, y2, color, width, jitter, branches);
        }

        drawTexts(ctx) {
            if (!this.texts.length) return;
            ctx.save();
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.lineJoin = 'round';
            for (const t of this.texts) {
                if (!t.label) continue;
                const pop = Math.min(1, t.popAge / 0.16);
                const scale = pop < 1 ? lerp(1.9, 1, math.easeOutBack(pop)) : 1;
                const alpha = Math.min(1, t.life / (t.maxLife * 0.35));
                ctx.globalAlpha = alpha;
                ctx.save();
                ctx.translate(t.x, t.y);
                ctx.scale(scale, scale);
                ctx.font = `900 ${Math.round(t.size)}px "Segoe UI", Arial, sans-serif`;
                ctx.lineWidth = Math.max(3, t.size * 0.24);
                ctx.strokeStyle = 'rgba(8, 10, 20, 0.88)';
                ctx.strokeText(t.label, 0, 0);
                ctx.fillStyle = t.color;
                ctx.fillText(t.label, 0, 0);
                ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
                ctx.fillText(t.label, 0, -t.size * 0.06);
                ctx.restore();
            }
            ctx.restore();
        }

        drawScreen(ctx, width, height) {
            // Banners step aside while an ultimate cut-in owns the screen.
            const cutInVisibility = this.cutIns.length ? this.drawCutIns(ctx, width, height) : 0;
            if (this.banners.length) this.drawBanners(ctx, width, height, 1 - cutInVisibility);
            if (this.flash.alpha > 0.005) {
                ctx.save();
                ctx.globalAlpha = this.flash.alpha;
                ctx.fillStyle = this.flash.color;
                ctx.fillRect(0, 0, width, height);
                ctx.restore();
            }
        }

        drawCutIns(ctx, width, height) {
            let visibility = 0;
            this.cutIns.forEach(cut => {
                const inT = clamp(cut.t / 0.18, 0, 1);
                const outT = clamp((cut.t - (cut.duration - 0.25)) / 0.25, 0, 1);
                visibility = Math.max(visibility, math.easeOutCubic(inT) * (1 - outT));
            });
            if (visibility > 0) {
                ctx.save();
                ctx.fillStyle = `rgba(4, 6, 14, ${0.32 * visibility})`;
                ctx.fillRect(0, 0, width, height);
                ctx.restore();
            }
            const count = this.cutIns.length;
            this.cutIns.forEach((cut, index) => {
                const slot = count === 1 ? 0.5 : (index === 0 ? 0.34 : 0.66);
                this.drawCutIn(ctx, cut, width, height, height * slot);
            });
            return visibility;
        }

        drawCutIn(ctx, cut, width, height, cy) {
            const inT = clamp(cut.t / 0.2, 0, 1);
            const outT = clamp((cut.t - (cut.duration - 0.24)) / 0.24, 0, 1);
            const enter = math.easeOutCubic(inT);
            const exit = math.easeInCubic(outT);
            const side = cut.side;
            const slide = (1 - enter) * -side * width * 1.1 + exit * side * width * 1.1;
            const bandH = 150;
            const bw = width * 1.4;
            const hold = cut.t;

            ctx.save();
            ctx.translate(width / 2 + slide, cy);
            ctx.rotate(-0.05 * side);

            // Band body.
            const grad = ctx.createLinearGradient(-bw / 2, 0, bw / 2, 0);
            const deep = 'rgba(6, 8, 18, 0.94)';
            if (side === 1) {
                grad.addColorStop(0, rgba(cut.color, 0.95));
                grad.addColorStop(0.38, rgba(cut.color, 0.55));
                grad.addColorStop(0.7, deep);
                grad.addColorStop(1, deep);
            } else {
                grad.addColorStop(0, deep);
                grad.addColorStop(0.3, deep);
                grad.addColorStop(0.62, rgba(cut.color, 0.55));
                grad.addColorStop(1, rgba(cut.color, 0.95));
            }
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.rect(-bw / 2, -bandH / 2, bw, bandH);
            ctx.fill();

            ctx.save();
            ctx.clip();
            // Speed lines racing across the band.
            ctx.globalCompositeOperation = 'lighter';
            for (let i = 0; i < 14; i++) {
                const seed = (i * 97.13) % 1;
                const ly = -bandH / 2 + ((i * 37) % bandH);
                const speed = 1400 + (i % 5) * 260;
                const lx = ((hold * speed * side + i * 211) % (bw + 400)) - bw / 2 - 200;
                ctx.fillStyle = `rgba(255, 255, 255, ${0.08 + seed * 0.14})`;
                ctx.fillRect(side === 1 ? lx : -lx, ly, 140 + (i % 4) * 70, 2 + (i % 3));
            }
            ctx.globalCompositeOperation = 'source-over';

            // Portrait.
            const image = cut.image;
            if (image && image.complete && image.naturalWidth) {
                const ph = bandH * 1.9;
                const pw = ph * (image.naturalWidth / image.naturalHeight);
                const px = side === 1 ? -width * 0.3 - pw / 2 + hold * 30 : width * 0.3 - pw / 2 - hold * 30;
                const py = -ph * 0.42;
                drawGlow(ctx, px + pw / 2, 0, ph * 0.55, cut.color, 0.6);
                const faceRight = side === 1;
                const flip = cut.flipNative ? faceRight : !faceRight;
                ctx.save();
                if (flip) {
                    ctx.translate(px + pw, py);
                    ctx.scale(-1, 1);
                    ctx.drawImage(image, 0, 0, pw, ph);
                } else {
                    ctx.drawImage(image, px, py, pw, ph);
                }
                ctx.restore();
            }
            ctx.restore();

            // Edge lines.
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(-bw / 2, -bandH / 2 - 4, bw, 4);
            ctx.fillRect(-bw / 2, bandH / 2, bw, 4);
            ctx.fillStyle = cut.color;
            ctx.fillRect(-bw / 2, -bandH / 2 - 10, bw, 4);
            ctx.fillRect(-bw / 2, bandH / 2 + 6, bw, 4);

            // Text slides the opposite way to the band for parallax.
            const textX = side === 1 ? width * 0.08 - hold * 22 : -width * 0.08 + hold * 22;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.font = '800 15px "Segoe UI", Arial, sans-serif';
            ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
            const label = cut.tag === 'p1' ? 'PLAYER 1  ULTIMATE' : 'PLAYER 2  ULTIMATE';
            ctx.fillText(label, textX, -bandH * 0.27);

            let fontSize = 58;
            ctx.font = `italic 900 ${fontSize}px "Segoe UI", Impact, Arial, sans-serif`;
            const maxWidth = width * 0.5;
            const measured = ctx.measureText(cut.name.toUpperCase()).width;
            if (measured > maxWidth) {
                fontSize = Math.max(28, Math.floor(fontSize * maxWidth / measured));
                ctx.font = `italic 900 ${fontSize}px "Segoe UI", Impact, Arial, sans-serif`;
            }
            const title = cut.name.toUpperCase();
            ctx.lineJoin = 'round';
            ctx.lineWidth = 8;
            ctx.strokeStyle = 'rgba(0, 0, 0, 0.85)';
            ctx.strokeText(title, textX, 12);
            ctx.save();
            ctx.shadowColor = cut.color;
            ctx.shadowBlur = 24;
            const textGrad = ctx.createLinearGradient(0, -fontSize / 2 + 12, 0, fontSize / 2 + 12);
            textGrad.addColorStop(0, '#ffffff');
            textGrad.addColorStop(0.55, lighten(cut.color, 0.55));
            textGrad.addColorStop(1, cut.color);
            ctx.fillStyle = textGrad;
            ctx.fillText(title, textX, 12);
            ctx.restore();
            ctx.restore();
        }

        drawBanners(ctx, width, height, fade = 1) {
            this.banners.forEach(banner => {
                const t = banner.t - banner.delay;
                if (t < 0) return;
                const inT = clamp(t / 0.28, 0, 1);
                const outT = clamp((t - (banner.duration - 0.3)) / 0.3, 0, 1);
                const scale = lerp(2.6, 1, math.easeOutBack(inT)) * (1 + outT * 0.25);
                const alpha = Math.min(1, inT * 1.6) * (1 - outT) * fade;
                if (alpha <= 0) return;
                const cx = width / 2;
                const cy = height * banner.y;

                ctx.save();
                ctx.globalAlpha = alpha;
                // Backing streak.
                const streakW = width * math.easeOutCubic(inT);
                const g = ctx.createLinearGradient(cx - streakW / 2, 0, cx + streakW / 2, 0);
                g.addColorStop(0, 'rgba(0, 0, 0, 0)');
                g.addColorStop(0.5, 'rgba(0, 0, 0, 0.55)');
                g.addColorStop(1, 'rgba(0, 0, 0, 0)');
                ctx.fillStyle = g;
                ctx.fillRect(cx - streakW / 2, cy - banner.size * 0.55, streakW, banner.size * 1.1);

                ctx.translate(cx, cy);
                ctx.scale(scale, scale);
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.font = `italic 900 ${banner.size}px "Segoe UI", Impact, Arial, sans-serif`;
                ctx.lineJoin = 'round';
                ctx.lineWidth = Math.max(6, banner.size * 0.11);
                ctx.strokeStyle = 'rgba(10, 6, 2, 0.92)';
                ctx.strokeText(banner.text, 0, 0);
                ctx.shadowColor = banner.color2;
                ctx.shadowBlur = 30;
                const fill = ctx.createLinearGradient(0, -banner.size * 0.5, 0, banner.size * 0.5);
                fill.addColorStop(0, '#ffffff');
                fill.addColorStop(0.45, banner.color);
                fill.addColorStop(1, banner.color2);
                ctx.fillStyle = fill;
                ctx.fillText(banner.text, 0, 0);
                ctx.shadowBlur = 0;
                if (banner.sub) {
                    ctx.font = `800 ${Math.round(banner.size * 0.24)}px "Segoe UI", Arial, sans-serif`;
                    ctx.lineWidth = 5;
                    ctx.strokeStyle = 'rgba(0, 0, 0, 0.8)';
                    ctx.strokeText(banner.sub, 0, banner.size * 0.62);
                    ctx.fillStyle = '#e2e8f0';
                    ctx.fillText(banner.sub, 0, banner.size * 0.62);
                }
                ctx.restore();
            });
        }
    }

    const FX = {
        now: 0,
        active: null,
        reducedMotion,
        math,
        parseColor,
        rgba,
        lighten,
        darken,
        vivid,
        glowSprite,
        drawGlow,
        drawBolt,
        silhouette,
        spriteNeedsFlip,
        teamColor,
        EffectSystem
    };

    global.FX = FX;
})(window);
