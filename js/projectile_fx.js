/*
 * Mana Brawl - projectile visuals.
 *
 * Gives each attack type its own look (glowing missiles with trails, melee
 * swooshes, beams, magic circles) plus spawn bursts and ambient particles.
 * Types this file does not know about fall back to the original drawing code
 * in projectile.js. Purely cosmetic: nothing here changes hitboxes or damage.
 */
(function (global) {
    'use strict';

    const FX = global.FX;
    if (!FX) return;

    const TAU = Math.PI * 2;
    const { clamp, lerp, rand, easeOutCubic, easeInCubic } = FX.math;
    const { rgba, lighten, vivid, drawGlow, drawBolt } = FX;

    // ------------------------------------------------------------------
    // Helpers
    // ------------------------------------------------------------------
    function hash(seed, n) {
        const v = Math.sin(seed * 12.9898 + n * 78.233) * 43758.5453;
        return v - Math.floor(v);
    }

    function gcd(a, b) { return b ? gcd(b, a % b) : a; }
    function lighter(ctx) { ctx.globalCompositeOperation = 'lighter'; }
    function normal(ctx) { ctx.globalCompositeOperation = 'source-over'; }

    function growIn(s, frac) {
        const k = s.k >= 0 ? s.k / frac : s.t / frac;
        return easeOutCubic(clamp(k, 0, 1));
    }

    function circle(ctx, x, y, r) {
        ctx.beginPath();
        ctx.arc(x, y, Math.max(0.1, r), 0, TAU);
    }

    function pill(ctx, x, y, w, h) {
        const r = Math.max(0.5, Math.min(h / 2, w / 2));
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.lineTo(x + w - r, y);
        ctx.arc(x + w - r, y + r, r, -Math.PI / 2, Math.PI / 2);
        ctx.lineTo(x + r, y + h);
        ctx.arc(x + r, y + r, r, Math.PI / 2, Math.PI * 1.5);
        ctx.closePath();
        ctx.fill();
    }

    function roundRect(ctx, x, y, w, h, r) {
        const rr = Math.min(r, w / 2, h / 2);
        ctx.beginPath();
        ctx.moveTo(x + rr, y);
        ctx.arcTo(x + w, y, x + w, y + h, rr);
        ctx.arcTo(x + w, y + h, x, y + h, rr);
        ctx.arcTo(x, y + h, x, y, rr);
        ctx.arcTo(x, y, x + w, y, rr);
        ctx.closePath();
    }

    function hexPath(ctx, x, y, r, rot = 0) {
        for (let i = 0; i <= 6; i++) {
            const a = rot + (i / 6) * TAU;
            const px = x + Math.cos(a) * r;
            const py = y + Math.sin(a) * r;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
        }
        ctx.closePath();
    }

    function sigil(ctx, r, color, t, alpha, opts = {}) {
        if (r <= 2 || alpha <= 0) return;
        const points = opts.points || 6;
        const step = opts.step || 2;
        ctx.save();
        if (opts.sx || opts.sy) ctx.scale(opts.sx || 1, opts.sy || 1);
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = color;
        ctx.fillStyle = color;
        ctx.lineWidth = Math.max(1.5, r * 0.025);
        circle(ctx, 0, 0, r);
        ctx.stroke();
        ctx.lineWidth = Math.max(1, r * 0.012);
        circle(ctx, 0, 0, r * 0.86);
        ctx.stroke();

        ctx.save();
        ctx.rotate(t * 0.9);
        for (let i = 0; i < 24; i++) {
            ctx.rotate(TAU / 24);
            ctx.fillRect(r * 0.885, -r * 0.012, r * (i % 3 === 0 ? 0.09 : 0.05), r * 0.024);
        }
        ctx.restore();

        ctx.save();
        ctx.rotate(-t * 0.55);
        const reps = gcd(points, step);
        ctx.lineWidth = Math.max(1, r * 0.018);
        ctx.beginPath();
        for (let rep = 0; rep < reps; rep++) {
            const offset = (rep * TAU) / points;
            const verts = points / reps;
            for (let i = 0; i <= verts; i++) {
                const a = offset + (i * step * TAU) / points - Math.PI / 2;
                const x = Math.cos(a) * r * 0.82;
                const y = Math.sin(a) * r * 0.82;
                if (i === 0) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
            }
        }
        ctx.stroke();
        circle(ctx, 0, 0, r * 0.36);
        ctx.stroke();
        ctx.restore();
        ctx.restore();
    }

    function tentacle(ctx, len, thick, t, seed, color, alpha) {
        const segs = 16;
        const top = [];
        const bottom = [];
        for (let i = 0; i <= segs; i++) {
            const q = i / segs;
            const x = q * len;
            const wave = Math.sin(q * 6 - t * 9 + seed) * thick * 0.6 * (0.2 + q);
            const half = thick * 0.5 * (1 - q * 0.88);
            top.push(x, wave - half);
            bottom.push(x, wave + half);
        }
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.moveTo(top[0], top[1]);
        for (let i = 2; i < top.length; i += 2) ctx.lineTo(top[i], top[i + 1]);
        for (let i = bottom.length - 2; i >= 0; i -= 2) ctx.lineTo(bottom[i], bottom[i + 1]);
        ctx.closePath();
        ctx.fillStyle = color;
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = 'rgba(236, 252, 203, 0.55)';
        for (let i = 2; i < segs - 2; i += 3) {
            ctx.beginPath();
            ctx.arc(top[i * 2], (top[i * 2 + 1] + bottom[i * 2 + 1]) / 2 + thick * 0.12, Math.max(1, thick * 0.12 * (1 - i / segs)), 0, TAU);
            ctx.fill();
        }
    }

    function sunBody(ctx, R, t, env, pal) {
        lighter(ctx);
        drawGlow(ctx, 0, 0, R * 2.3, pal.outer, 0.55 * env);
        ctx.save();
        ctx.rotate(t * 0.8);
        ctx.fillStyle = pal.mid;
        for (let i = 0; i < 12; i++) {
            ctx.rotate(TAU / 12);
            const len = R * (1.3 + 0.28 * Math.sin(t * 7 + i * 1.7));
            ctx.globalAlpha = 0.5 * env;
            ctx.beginPath();
            ctx.moveTo(R * 0.78, -R * 0.15);
            ctx.quadraticCurveTo(len, 0, R * 0.78, R * 0.15);
            ctx.closePath();
            ctx.fill();
        }
        ctx.restore();
        ctx.globalAlpha = 1;
        drawGlow(ctx, 0, 0, R * 1.2, pal.mid, 0.95 * env);
        drawGlow(ctx, 0, 0, R * 0.8, pal.core, env, true);
    }

    const FIRE = { outer: '#ea580c', mid: '#fb923c', core: '#fde047' };
    const BLUE_FIRE = { outer: '#1d4ed8', mid: '#38bdf8', core: '#e0f2fe' };
    const HELL_FIRE = { outer: '#991b1b', mid: '#dc2626', core: '#fdba74' };
    const SUN = { outer: '#f97316', mid: '#fbbf24', core: '#fffbeb' };

    // ------------------------------------------------------------------
    // Missiles
    // ------------------------------------------------------------------
    function drawBullet(ctx, p, s) {
        const long = Math.max(s.w, s.h);
        const short = Math.min(s.w, s.h);
        const square = long / Math.max(1, short) < 1.6;
        const len = square ? long * 1.5 : long * 1.2;
        const thick = square ? Math.max(4, short * 0.42) : Math.max(3, short * 0.9);
        ctx.rotate(s.ang);
        lighter(ctx);
        drawGlow(ctx, 0, 0, len * 1.1, s.color, 0.55 * s.env);
        ctx.globalAlpha = s.env;
        ctx.fillStyle = s.color;
        pill(ctx, -len * 0.55, -thick / 2, len, thick);
        ctx.fillStyle = '#ffffff';
        pill(ctx, -len * 0.18, -thick * 0.22, len * 0.66, thick * 0.44);
        return len;
    }

    function drawTracer(ctx, p, s) {
        const len = drawBullet(ctx, p, s);
        ctx.globalAlpha = 0.85 * s.env;
        drawBolt(ctx, -len * 0.9, 0, len * 0.55, 0, s.color, 1.6, 8, 1);
        drawGlow(ctx, len * 0.4, 0, len * 0.6, '#ffffff', 0.8 * s.env, true);
    }

    function drawSnipe(ctx, p, s) {
        const len = Math.max(40, s.w);
        const th = Math.max(3, s.h);
        ctx.rotate(s.ang);
        lighter(ctx);
        const grad = ctx.createLinearGradient(-len / 2, 0, len / 2, 0);
        grad.addColorStop(0, rgba(s.color, 0));
        grad.addColorStop(1, rgba(s.color, 0.9 * s.env));
        ctx.fillStyle = grad;
        ctx.fillRect(-len / 2, -th * 1.6, len, th * 3.2);
        ctx.fillStyle = rgba('#ffffff', 0.95 * s.env);
        ctx.fillRect(-len * 0.1, -th * 0.35, len * 0.6, th * 0.7);
        drawGlow(ctx, len / 2, 0, th * 7, s.color, s.env, true);
    }

    function drawOrbBase(ctx, s, scale = 1) {
        const r = Math.max(5, Math.min(s.w, s.h) * 0.5) * scale;
        const pulse = 1 + Math.sin(s.t * 14 + s.seed) * 0.08;
        lighter(ctx);
        drawGlow(ctx, 0, 0, r * 3.1 * pulse, s.color, 0.55 * s.env);
        drawGlow(ctx, 0, 0, r * 1.5 * pulse, s.color, 0.95 * s.env, true);
        return r;
    }

    function drawOrb(ctx, p, s) {
        drawOrbBase(ctx, s);
    }

    function drawHolyOrb(ctx, p, s) {
        const r = drawOrbBase(ctx, s);
        ctx.rotate(s.t * 2.2);
        ctx.fillStyle = '#fffbe6';
        for (let ring = 0; ring < 2; ring++) {
            ctx.globalAlpha = (ring ? 0.45 : 0.9) * s.env;
            const len = ring ? r * 1.6 : r * 2.7;
            for (let i = 0; i < 4; i++) {
                ctx.rotate(Math.PI / 2);
                ctx.beginPath();
                ctx.moveTo(0, -r * 0.24);
                ctx.lineTo(len, 0);
                ctx.lineTo(0, r * 0.24);
                ctx.closePath();
                ctx.fill();
            }
            ctx.rotate(Math.PI / 4);
        }
    }

    function drawHolyCross(ctx, p, s) {
        const r = drawOrbBase(ctx, s, 0.9);
        ctx.rotate(s.t * 3);
        ctx.globalAlpha = s.env;
        ctx.fillStyle = '#fffbeb';
        const a = r * 1.5;
        const b = r * 0.32;
        ctx.fillRect(-a, -b, a * 2, b * 2);
        ctx.fillRect(-b, -a, b * 2, a * 2);
    }

    function drawCrystal(ctx, p, s) {
        const long = Math.max(s.w, s.h);
        const short = Math.min(s.w, s.h);
        const len = long * 1.5;
        const wid = Math.max(8, short * 0.8);
        ctx.rotate(s.moving ? s.ang : s.t * 2);
        lighter(ctx);
        drawGlow(ctx, 0, 0, len * 1.1, s.color, 0.55 * s.env);
        normal(ctx);
        ctx.globalAlpha = 0.95 * s.env;
        const grad = ctx.createLinearGradient(len * 0.6, 0, -len * 0.5, 0);
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.35, lighten(s.color, 0.45));
        grad.addColorStop(1, rgba(s.color, 0.55));
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(len * 0.6, 0);
        ctx.lineTo(len * 0.05, -wid / 2);
        ctx.lineTo(-len * 0.5, 0);
        ctx.lineTo(len * 0.05, wid / 2);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.globalAlpha = 0.5 * s.env;
        ctx.beginPath();
        ctx.moveTo(len * 0.6, 0);
        ctx.lineTo(-len * 0.5, 0);
        ctx.moveTo(len * 0.05, -wid / 2);
        ctx.lineTo(len * 0.05, wid / 2);
        ctx.stroke();
    }

    function fireball(ctx, s, pal, scale = 1) {
        const r = Math.max(6, Math.min(s.w, s.h) * 0.55) * scale;
        ctx.rotate(s.ang);
        lighter(ctx);
        drawGlow(ctx, 0, 0, r * 3.4, pal.outer, 0.5 * s.env);
        for (let i = 5; i >= 1; i--) {
            const back = r * (0.35 + i * 0.42);
            const wob = Math.sin(s.t * 24 + i * 1.9 + s.seed) * r * 0.28;
            drawGlow(ctx, -back, wob, r * (1.25 - i * 0.14), i > 2 ? pal.outer : pal.mid, 0.75 * s.env);
        }
        drawGlow(ctx, 0, 0, r * 1.6, pal.mid, 0.95 * s.env);
        drawGlow(ctx, r * 0.15, 0, r * 0.95, pal.core, s.env, true);
        return r;
    }

    function drawFireball(ctx, p, s) { fireball(ctx, s, FIRE); }
    function drawBlueFire(ctx, p, s) { fireball(ctx, s, BLUE_FIRE); }
    function drawHellfire(ctx, p, s) { fireball(ctx, s, HELL_FIRE); }

    function drawFlameArrow(ctx, p, s) {
        if (!s.moving && Math.min(s.w, s.h) > 90) {
            sunBody(ctx, Math.min(s.w, s.h) * 0.42, s.t, s.env, SUN);
            return;
        }
        const r = fireball(ctx, s, FIRE, 0.7);
        ctx.globalAlpha = s.env;
        ctx.fillStyle = '#fff7ed';
        ctx.beginPath();
        ctx.moveTo(r * 2.2, 0);
        ctx.lineTo(r * 0.6, -r * 0.7);
        ctx.lineTo(r * 0.9, 0);
        ctx.lineTo(r * 0.6, r * 0.7);
        ctx.closePath();
        ctx.fill();
    }

    function drawSunOrb(ctx, p, s) {
        const R = Math.min(s.w, s.h) * 0.45;
        if (s.moving && R < 40) {
            fireball(ctx, s, SUN, 1.1);
            return;
        }
        sunBody(ctx, R, s.t, s.env, SUN);
    }

    function drawDarkOrb(ctx, p, s) {
        const r = drawOrbBase(ctx, s, 0.85);
        ctx.strokeStyle = lighten(s.color, 0.35);
        ctx.lineWidth = 2;
        for (let i = 0; i < 3; i++) {
            const a = s.t * 7 + (i * TAU) / 3;
            ctx.globalAlpha = 0.9 * s.env;
            ctx.beginPath();
            ctx.arc(0, 0, r * 1.3, a, a + 1.1);
            ctx.stroke();
            ctx.globalAlpha = 1;
            drawGlow(ctx, Math.cos(a + 1.1) * r * 1.3, Math.sin(a + 1.1) * r * 1.3, r * 0.5, '#ffffff', 0.8 * s.env, true);
        }
        normal(ctx);
        ctx.globalAlpha = 0.75 * s.env;
        ctx.fillStyle = 'rgba(30, 6, 48, 0.9)';
        circle(ctx, 0, 0, r * 0.45);
        ctx.fill();
    }

    function vortex(ctx, s, R, spin, core) {
        lighter(ctx);
        drawGlow(ctx, 0, 0, R * 2.6, s.color, 0.5 * s.env);
        ctx.save();
        ctx.rotate(s.t * spin);
        ctx.lineCap = 'round';
        ctx.strokeStyle = lighten(s.color, 0.35, 0.85 * s.env);
        ctx.lineWidth = Math.max(2, R * 0.16);
        for (let arm = 0; arm < 3; arm++) {
            ctx.beginPath();
            for (let i = 0; i <= 16; i++) {
                const q = i / 16;
                const ang = (arm * TAU) / 3 + q * 3.2;
                const rad = R * (1.25 - q);
                const x = Math.cos(ang) * rad;
                const y = Math.sin(ang) * rad;
                if (i === 0) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
            }
            ctx.stroke();
        }
        ctx.restore();
        normal(ctx);
        ctx.globalAlpha = s.env;
        ctx.fillStyle = core || '#05010d';
        circle(ctx, 0, 0, R * 0.38);
        ctx.fill();
        ctx.strokeStyle = lighten(s.color, 0.6);
        ctx.lineWidth = 1.5;
        ctx.stroke();
    }

    function drawVortex(ctx, p, s) {
        vortex(ctx, s, Math.max(8, Math.min(s.w, s.h) * 0.5), -6);
    }

    function drawGojoBlue(ctx, p, s) {
        const R = Math.max(10, Math.min(s.w, s.h) * 0.5);
        vortex(ctx, s, R, -8, '#0b1b4d');
        lighter(ctx);
        ctx.strokeStyle = rgba('#bfdbfe', 0.7 * s.env);
        ctx.lineWidth = 2;
        for (let i = 0; i < 10; i++) {
            const a = hash(s.seed, i) * TAU + s.t * 0.5;
            const q = (s.t * 2.5 + hash(s.seed, i + 7)) % 1;
            const r1 = R * (2.4 - q * 1.6);
            const r2 = r1 - R * 0.5;
            ctx.beginPath();
            ctx.moveTo(Math.cos(a) * r1, Math.sin(a) * r1);
            ctx.lineTo(Math.cos(a) * r2, Math.sin(a) * r2);
            ctx.stroke();
        }
    }

    function drawGojoRed(ctx, p, s) {
        const r = Math.max(10, Math.min(s.w, s.h) * 0.42);
        lighter(ctx);
        drawGlow(ctx, 0, 0, r * 3, '#ef4444', 0.6 * s.env);
        ctx.strokeStyle = '#fca5a5';
        for (let i = 0; i < 3; i++) {
            const q = (s.t * 2.2 + i / 3) % 1;
            ctx.globalAlpha = (1 - q) * 0.8 * s.env;
            ctx.lineWidth = 3 * (1 - q) + 1;
            circle(ctx, 0, 0, r * (1 + q * 1.6));
            ctx.stroke();
        }
        ctx.globalAlpha = 1;
        drawGlow(ctx, 0, 0, r * 1.3, '#fecaca', s.env, true);
    }

    function drawHollowPurple(ctx, p, s) {
        const r = Math.max(s.w, s.h) * 0.5;
        const swirl = s.t * 3;
        lighter(ctx);
        drawGlow(ctx, 0, 0, r * 1.8, '#a855f7', 0.6 * s.env);
        drawGlow(ctx, -Math.cos(swirl) * r * 0.25, -Math.sin(swirl) * r * 0.2, r * 0.9, '#3b82f6', 0.55 * s.env);
        drawGlow(ctx, Math.cos(swirl) * r * 0.25, Math.sin(swirl) * r * 0.2, r * 0.9, '#ef4444', 0.55 * s.env);
        drawGlow(ctx, 0, 0, r * 0.8, '#f5d0fe', 0.9 * s.env, true);
        ctx.globalAlpha = 0.8 * s.env;
        const frame = Math.floor(s.t * 16);
        for (let i = 0; i < 4; i++) {
            const a = hash(s.seed + frame, i) * TAU;
            drawBolt(ctx, 0, 0, Math.cos(a) * r * 1.1, Math.sin(a) * r * 1.1, '#e9d5ff', 2, r * 0.15, 1);
        }
        ctx.strokeStyle = '#f0abfc';
        ctx.lineWidth = 3;
        ctx.globalAlpha = 0.7 * s.env;
        circle(ctx, 0, 0, r * 0.95);
        ctx.stroke();
    }

    function drawBlob(ctx, p, s) {
        const rx = Math.max(8, s.w * 0.5);
        const ry = Math.max(6, s.h * 0.55);
        ctx.rotate(s.ang);
        lighter(ctx);
        drawGlow(ctx, 0, 0, rx * 2.2, s.color, 0.45 * s.env);
        normal(ctx);
        ctx.globalAlpha = 0.92 * s.env;
        ctx.fillStyle = s.color;
        ctx.beginPath();
        for (let i = 0; i <= 20; i++) {
            const a = (i / 20) * TAU;
            const wob = 1 + Math.sin(a * 3 + s.t * 18 + s.seed) * 0.12 + Math.sin(a * 5 - s.t * 11) * 0.06;
            const stretch = Math.cos(a) < 0 ? 1.35 : 1;
            const x = Math.cos(a) * rx * wob * stretch;
            const y = Math.sin(a) * ry * wob;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(20, 83, 45, 0.45)';
        circle(ctx, -rx * 0.3, ry * 0.15, ry * 0.22);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
        ctx.beginPath();
        ctx.ellipse(rx * 0.25, -ry * 0.32, rx * 0.25, ry * 0.18, -0.4, 0, TAU);
        ctx.fill();
    }

    function drawCoin(ctx, p, s) {
        const r = Math.max(8, Math.min(s.w, s.h) * 0.55);
        lighter(ctx);
        drawGlow(ctx, 0, 0, r * 2.6, s.color, 0.55 * s.env);
        normal(ctx);
        const spin = Math.cos(s.t * 12 + s.seed);
        const face = Math.abs(spin);
        ctx.globalAlpha = s.env;
        ctx.fillStyle = '#a16207';
        ctx.beginPath();
        ctx.ellipse(0, 0, Math.max(1.5, r * face), r, 0, 0, TAU);
        ctx.fill();
        ctx.fillStyle = spin > 0 ? '#facc15' : '#eab308';
        ctx.beginPath();
        ctx.ellipse(0, 0, Math.max(1, r * face * 0.82), r * 0.82, 0, 0, TAU);
        ctx.fill();
        if (face > 0.55) {
            ctx.save();
            ctx.scale(face, 1);
            ctx.fillStyle = '#713f12';
            ctx.font = `900 ${Math.round(r * 1.25)}px Arial`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('$', 0, 1);
            ctx.restore();
        }
        lighter(ctx);
        drawGlow(ctx, -r * 0.3 * face, -r * 0.35, r * 0.45, '#ffffff', 0.7 * s.env * face, true);
    }

    function drawCrashArrow(ctx, p, s) {
        const r = Math.max(s.w, s.h) * 0.6;
        lighter(ctx);
        drawGlow(ctx, 0, 0, r * 2.3, '#ef4444', 0.6 * s.env);
        normal(ctx);
        ctx.globalAlpha = s.env;
        ctx.fillStyle = '#ef4444';
        ctx.strokeStyle = '#fecaca';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-r * 0.32, -r);
        ctx.lineTo(r * 0.32, -r);
        ctx.lineTo(r * 0.32, 0);
        ctx.lineTo(r * 0.75, 0);
        ctx.lineTo(0, r);
        ctx.lineTo(-r * 0.75, 0);
        ctx.lineTo(-r * 0.32, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
    }

    function drawStar(ctx, p, s) {
        const r = Math.max(8, Math.min(s.w, s.h) * 0.62);
        lighter(ctx);
        drawGlow(ctx, 0, 0, r * 2.6, s.color, 0.55 * s.env);
        ctx.rotate(s.t * 6 + s.seed);
        normal(ctx);
        ctx.globalAlpha = s.env;
        ctx.fillStyle = lighten(s.color, 0.35);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
            const a = (i / 10) * TAU - Math.PI / 2;
            const rr = i % 2 ? r * 0.45 : r;
            if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
            else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        lighter(ctx);
        drawGlow(ctx, 0, 0, r * 0.7, '#ffffff', 0.9 * s.env, true);
    }

    function drawDart(ctx, p, s) {
        const len = Math.max(s.w, s.h) * 1.3;
        const wid = Math.max(5, Math.min(s.w, s.h) * 0.7);
        ctx.rotate(s.ang);
        lighter(ctx);
        drawGlow(ctx, 0, 0, len * 0.9, s.color, 0.6 * s.env);
        ctx.globalAlpha = s.env;
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.moveTo(len * 0.55, 0);
        ctx.quadraticCurveTo(0, -wid * 0.6, -len * 0.55, 0);
        ctx.quadraticCurveTo(0, wid * 0.6, len * 0.55, 0);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(len * 0.5, 0);
        ctx.quadraticCurveTo(len * 0.1, -wid * 0.22, -len * 0.2, 0);
        ctx.quadraticCurveTo(len * 0.1, wid * 0.22, len * 0.5, 0);
        ctx.fill();
        ctx.globalAlpha = 1;
        drawGlow(ctx, len * 0.35, 0, wid * 1.2, '#ffffff', 0.9 * s.env, true);
        return len;
    }

    function drawSparkDart(ctx, p, s) {
        const len = drawDart(ctx, p, s);
        ctx.globalAlpha = 0.8 * s.env;
        drawBolt(ctx, -len * 0.7, 0, len * 0.5, 0, s.color, 1.5, 9, 1);
    }

    function drawRuneOrb(ctx, p, s) {
        const r = drawOrbBase(ctx, s, 0.8);
        ctx.rotate(s.t * 5);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.lineWidth = 1.5;
        ctx.globalAlpha = s.env;
        ctx.strokeRect(-r * 0.95, -r * 0.95, r * 1.9, r * 1.9);
        ctx.rotate(Math.PI / 4);
        ctx.strokeRect(-r * 0.95, -r * 0.95, r * 1.9, r * 1.9);
    }

    function drawSiphon(ctx, p, s) {
        const R = Math.max(10, Math.min(s.w, s.h) * 0.55);
        vortex(ctx, s, R, 7, 'rgba(46, 16, 101, 0.95)');
    }

    function drawEye(ctx, p, s) {
        const r = Math.min(s.w, s.h) * 0.5;
        lighter(ctx);
        drawGlow(ctx, 0, 0, r * 2.3, s.color, 0.55 * s.env);
        ctx.save();
        ctx.rotate(s.t * 2);
        ctx.strokeStyle = rgba(s.color, 0.7 * s.env);
        ctx.lineWidth = 2;
        ctx.setLineDash([r * 0.4, r * 0.25]);
        circle(ctx, 0, 0, r * 1.2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
        normal(ctx);
        ctx.globalAlpha = s.env;
        ctx.fillStyle = 'rgba(20, 8, 40, 0.88)';
        ctx.beginPath();
        ctx.moveTo(-r, 0);
        ctx.quadraticCurveTo(0, -r * 0.95, r, 0);
        ctx.quadraticCurveTo(0, r * 0.95, -r, 0);
        ctx.fill();
        ctx.strokeStyle = lighten(s.color, 0.5);
        ctx.lineWidth = 2;
        ctx.stroke();
        lighter(ctx);
        drawGlow(ctx, 0, 0, r * 0.6, s.color, s.env, true);
        normal(ctx);
        ctx.fillStyle = '#0b0016';
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 0.1, r * 0.36, 0, 0, TAU);
        ctx.fill();
    }

    function drawNote(ctx, p, s) {
        const r = Math.max(10, Math.min(s.w, s.h) * 0.55);
        lighter(ctx);
        drawGlow(ctx, 0, 0, r * 2.2, s.color, 0.55 * s.env);
        normal(ctx);
        ctx.globalAlpha = s.env;
        ctx.translate(0, Math.sin(s.t * 10 + s.seed) * 3);
        ctx.fillStyle = '#faf5ff';
        ctx.beginPath();
        ctx.ellipse(-r * 0.25, r * 0.45, r * 0.36, r * 0.26, -0.4, 0, TAU);
        ctx.fill();
        ctx.fillRect(r * 0.05, -r * 0.75, r * 0.14, r * 1.2);
        ctx.beginPath();
        ctx.moveTo(r * 0.19, -r * 0.75);
        ctx.quadraticCurveTo(r * 0.75, -r * 0.5, r * 0.5, -r * 0.05);
        ctx.quadraticCurveTo(r * 0.55, -r * 0.42, r * 0.19, -r * 0.45);
        ctx.fill();
    }

    function drawHellClaw(ctx, p, s) {
        const len = s.w;
        const th = s.h;
        ctx.rotate(s.ang);
        lighter(ctx);
        drawGlow(ctx, 0, 0, len * 0.75, '#ef4444', 0.5 * s.env);
        ctx.globalAlpha = s.env;
        for (let i = 0; i < 3; i++) {
            const y = (i - 1) * th * 0.42;
            ctx.beginPath();
            ctx.moveTo(-len * 0.5, y + th * 0.25);
            ctx.quadraticCurveTo(0, y - th * 0.35, len * 0.5, y - th * 0.05);
            ctx.quadraticCurveTo(0, y - th * 0.1, -len * 0.5, y + th * 0.25);
            ctx.fillStyle = '#f87171';
            ctx.fill();
            ctx.strokeStyle = '#fff1f2';
            ctx.lineWidth = 1;
            ctx.stroke();
        }
    }

    function spearBody(ctx, len, shaft, opts, env) {
        normal(ctx);
        ctx.globalAlpha = env;
        ctx.fillStyle = opts.shaft;
        ctx.fillRect(-len * 0.5, -shaft / 2, len * 0.78, shaft);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
        ctx.fillRect(-len * 0.5, -shaft / 2, len * 0.78, shaft * 0.3);
        ctx.fillStyle = opts.band;
        ctx.fillRect(len * 0.2, -shaft * 0.8, len * 0.05, shaft * 1.6);
        const headW = Math.max(8, shaft * 2.6);
        const tip = len * 0.5 + len * 0.08;
        const grad = ctx.createLinearGradient(len * 0.25, 0, tip, 0);
        grad.addColorStop(0, opts.headDark);
        grad.addColorStop(1, opts.head);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(tip, 0);
        ctx.lineTo(len * 0.26, -headW / 2);
        ctx.lineTo(len * 0.31, 0);
        ctx.lineTo(len * 0.26, headW / 2);
        ctx.closePath();
        ctx.fill();
        if (opts.barbs) {
            ctx.beginPath();
            ctx.moveTo(len * 0.2, -shaft / 2);
            ctx.lineTo(len * 0.12, -headW * 0.55);
            ctx.lineTo(len * 0.16, -shaft / 2);
            ctx.moveTo(len * 0.2, shaft / 2);
            ctx.lineTo(len * 0.12, headW * 0.55);
            ctx.lineTo(len * 0.16, shaft / 2);
            ctx.fill();
        }
        return tip;
    }

    const GOLD_SPEAR = { shaft: '#7c4a1e', band: '#facc15', head: '#ffffff', headDark: '#cbd5e1', glow: '#fde047' };
    const RED_SPEAR = { shaft: '#7f1d1d', band: '#fca5a5', head: '#fecaca', headDark: '#dc2626', glow: '#ef4444', barbs: true };

    function stuckSpear(ctx, p, s, opts) {
        const onFloor = p._fxFloorY ? p.y + p.height >= p._fxFloorY - 3 : true;
        const len = 92;
        const shaft = 6;
        const bob = Math.sin(s.t * 4) * 4;
        ctx.save();
        if (onFloor) {
            ctx.translate(0, s.h / 2 + 6);
            ctx.rotate(-Math.PI / 2 + 0.4 * (p.fxDir || 1));
            ctx.translate(-len * 0.4, 0);
        } else {
            ctx.rotate((p.fxDir || 1) === 1 ? 0 : Math.PI);
            ctx.translate(-len * 0.3, 0);
        }
        lighter(ctx);
        drawGlow(ctx, len * 0.2, 0, len * 0.55, opts.glow, 0.3 + 0.15 * Math.sin(s.t * 5));
        spearBody(ctx, len, shaft, opts, 1);
        const glint = ((s.t * 0.7) % 1) * len - len * 0.5;
        lighter(ctx);
        drawGlow(ctx, glint, 0, 10, '#ffffff', 0.8, true);
        ctx.restore();

        normal(ctx);
        ctx.globalAlpha = 0.85;
        ctx.fillStyle = opts.glow;
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.6)';
        ctx.lineWidth = 2;
        const ay = -s.h / 2 - 56 + bob;
        ctx.beginPath();
        ctx.moveTo(-9, ay - 10);
        ctx.lineTo(9, ay - 10);
        ctx.lineTo(0, ay + 2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
    }

    function drawSpear(ctx, p, s, opts = GOLD_SPEAR) {
        if (p.isPickup || p.stopped) {
            stuckSpear(ctx, p, s, opts);
            return;
        }
        const len = Math.max(s.w, 40);
        const shaft = Math.max(3, Math.min(s.h, 14) * 0.45);
        ctx.rotate(s.ang);
        lighter(ctx);
        drawGlow(ctx, len * 0.35, 0, len * 0.5, opts.glow, 0.5 * s.env);
        const tip = spearBody(ctx, len, shaft, opts, s.env);
        lighter(ctx);
        drawGlow(ctx, tip - 6, 0, shaft * 3, '#ffffff', 0.7 * s.env, true);
    }

    function drawGoldSpear(ctx, p, s) { drawSpear(ctx, p, s, GOLD_SPEAR); }
    function drawRedSpear(ctx, p, s) { drawSpear(ctx, p, s, RED_SPEAR); }
    function drawRedSpearPickup(ctx, p, s) { stuckSpear(ctx, p, s, RED_SPEAR); }

    function drawBlade(ctx, p, s, opts = {}) {
        const len = Math.max(s.w, s.h, 20) * 1.05;
        const wid = Math.max(5, Math.min(s.w, s.h) * 0.75);
        ctx.rotate(s.moving ? s.ang : s.t * 10);
        lighter(ctx);
        drawGlow(ctx, 0, 0, len * 0.8, s.color, 0.45 * s.env);
        normal(ctx);
        ctx.globalAlpha = s.env;
        const bladeStart = -len * 0.16;
        const grad = ctx.createLinearGradient(0, -wid / 2, 0, wid / 2);
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.5, opts.metal || lighten(s.color, 0.55));
        grad.addColorStop(1, opts.dark || '#64748b');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(len * 0.55, 0);
        ctx.lineTo(len * 0.36, -wid * 0.42);
        ctx.lineTo(bladeStart, -wid * 0.34);
        ctx.lineTo(bladeStart, wid * 0.34);
        ctx.lineTo(len * 0.36, wid * 0.42);
        ctx.closePath();
        ctx.fill();
        if (opts.guard !== false) {
            ctx.fillStyle = opts.guard || '#facc15';
            ctx.fillRect(bladeStart - wid * 0.24, -wid * 0.85, wid * 0.32, wid * 1.7);
        }
        ctx.fillStyle = opts.hilt || '#3f2a1d';
        ctx.fillRect(-len * 0.45, -wid * 0.18, len * 0.29 - wid * 0.24, wid * 0.36);
        ctx.fillStyle = opts.guard || '#facc15';
        circle(ctx, -len * 0.45, 0, wid * 0.26);
        ctx.fill();
    }

    function drawGateSword(ctx, p, s) { drawBlade(ctx, p, s, { guard: '#facc15', hilt: '#78350f', metal: '#fef3c7', dark: '#d97706' }); }
    function drawSword(ctx, p, s) { drawBlade(ctx, p, s, { guard: '#94a3b8', hilt: '#1f2937' }); }
    function drawKnife(ctx, p, s) { drawBlade(ctx, p, s, { guard: false, hilt: '#111827', metal: '#cbd5e1', dark: '#334155' }); }

    function drawChain(ctx, p, s) {
        const len = s.w;
        const th = Math.max(8, s.h);
        ctx.rotate(s.moving ? s.ang : 0);
        lighter(ctx);
        for (let x = -len / 2; x <= len / 2; x += len / 4) drawGlow(ctx, x, 0, th * 1.6, '#f59e0b', 0.35 * s.env);
        normal(ctx);
        ctx.globalAlpha = s.env;
        const linkW = th * 1.1;
        const linkH = th * 0.62;
        ctx.lineWidth = Math.max(2, th * 0.18);
        let i = 0;
        for (let x = -len / 2 + linkW / 2; x < len / 2 - linkW * 0.6; x += linkW * 0.78, i++) {
            ctx.strokeStyle = i % 2 ? '#fde68a' : '#f59e0b';
            ctx.beginPath();
            ctx.ellipse(x, 0, linkW / 2, i % 2 ? linkH * 0.2 : linkH / 2, 0, 0, TAU);
            ctx.stroke();
        }
        ctx.fillStyle = '#fef3c7';
        ctx.beginPath();
        ctx.moveTo(len / 2 + th * 0.6, 0);
        ctx.lineTo(len / 2 - th * 0.6, -th * 0.6);
        ctx.lineTo(len / 2 - th * 0.35, 0);
        ctx.lineTo(len / 2 - th * 0.6, th * 0.6);
        ctx.closePath();
        ctx.fill();
    }

    function drawTentacleShot(ctx, p, s) {
        const len = Math.max(30, s.w);
        const th = Math.max(8, s.h);
        ctx.rotate(s.ang + Math.PI);
        lighter(ctx);
        drawGlow(ctx, -len * 0.5, 0, len * 0.7, s.color, 0.4 * s.env);
        normal(ctx);
        ctx.translate(-len * 0.5, 0);
        ctx.scale(-1, 1);
        ctx.translate(-len, 0);
        tentacle(ctx, len, th * 1.3, s.t * 1.8, s.seed, '#166534', s.env);
    }

    function drawLightningBox(ctx, p, s) {
        const len = Math.max(s.w, s.h);
        const th = Math.min(s.w, s.h);
        ctx.rotate(s.moving ? s.ang : (s.w >= s.h ? 0 : Math.PI / 2));
        lighter(ctx);
        drawGlow(ctx, 0, 0, len * 0.6, '#38bdf8', 0.45 * s.env);
        ctx.globalAlpha = s.env;
        drawBolt(ctx, -len / 2, 0, len / 2, 0, '#7dd3fc', Math.max(2, th * 0.18), Math.max(6, th * 0.6), 2);
    }

    function drawYoyo(ctx, p, s) {
        const r = Math.max(8, Math.min(s.w, s.h) * 0.5);
        lighter(ctx);
        drawGlow(ctx, 0, 0, r * 2.4, '#7dd3fc', 0.5 * s.env);
        normal(ctx);
        ctx.globalAlpha = s.env;
        ctx.fillStyle = '#e5e7eb';
        circle(ctx, 0, 0, r);
        ctx.fill();
        ctx.fillStyle = '#0ea5e9';
        circle(ctx, 0, 0, r * 0.62);
        ctx.fill();
        ctx.rotate(s.t * 30);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
        ctx.lineWidth = 2;
        for (let i = 0; i < 3; i++) {
            ctx.rotate(TAU / 3);
            ctx.beginPath();
            ctx.arc(0, 0, r * 0.82, 0, 0.9);
            ctx.stroke();
        }
    }

    function drawWheel(ctx, p, s) {
        const R = Math.max(10, Math.min(s.w, s.h) * 0.5);
        lighter(ctx);
        drawGlow(ctx, 0, 0, R * 1.8, '#fde68a', 0.5 * s.env);
        normal(ctx);
        ctx.globalAlpha = s.env;
        ctx.rotate(s.t * 5);
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = Math.max(3, R * 0.12);
        circle(ctx, 0, 0, R * 0.82);
        ctx.stroke();
        ctx.lineWidth = Math.max(2, R * 0.07);
        for (let i = 0; i < 8; i++) {
            const a = (i / 8) * TAU;
            ctx.beginPath();
            ctx.moveTo(Math.cos(a) * R * 0.2, Math.sin(a) * R * 0.2);
            ctx.lineTo(Math.cos(a) * R * 1.05, Math.sin(a) * R * 1.05);
            ctx.stroke();
            ctx.fillStyle = '#fef3c7';
            circle(ctx, Math.cos(a) * R * 1.05, Math.sin(a) * R * 1.05, R * 0.08);
            ctx.fill();
        }
        ctx.fillStyle = '#eab308';
        circle(ctx, 0, 0, R * 0.22);
        ctx.fill();
    }

    function drawSyringeUnderlay(ctx, p, s) {
        ctx.rotate(s.ang);
        lighter(ctx);
        drawGlow(ctx, 0, 0, Math.max(s.w, s.h) * 0.9, '#22c55e', 0.55 * s.env);
        return false;
    }

    function drawSpriteUnderlay(ctx, p, s) {
        lighter(ctx);
        drawGlow(ctx, 0, 0, Math.max(s.w, s.h) * 1.1, '#facc15', 0.5 + 0.15 * Math.sin(s.t * 6));
        return false;
    }

    function drawGodUnderlay(ctx, p, s) {
        lighter(ctx);
        drawGlow(ctx, 0, 0, Math.max(s.w, s.h) * 1.1, s.color, 0.55 * s.env);
        drawGlow(ctx, 0, 0, Math.max(s.w, s.h) * 0.45, '#ffffff', 0.5 * s.env, true);
        return false;
    }

    // ------------------------------------------------------------------
    // Beams
    // ------------------------------------------------------------------
    function beam(ctx, p, s, opts = {}) {
        const w = s.w;
        const h = s.h;
        const env = s.env;
        const color = opts.color || s.color;
        const th = h * (0.55 + 0.45 * env) * (1 + Math.sin(s.t * 45) * 0.05);
        ctx.scale(s.dir, 1);
        lighter(ctx);

        const outer = ctx.createLinearGradient(0, -th * 1.3, 0, th * 1.3);
        outer.addColorStop(0, rgba(color, 0));
        outer.addColorStop(0.5, rgba(color, (opts.outerAlpha || 0.55) * env));
        outer.addColorStop(1, rgba(color, 0));
        ctx.fillStyle = outer;
        ctx.fillRect(-w / 2, -th * 1.3, w, th * 2.6);

        if (opts.core !== false) {
            const core = ctx.createLinearGradient(0, -th / 2, 0, th / 2);
            core.addColorStop(0, rgba(color, 0.2 * env));
            core.addColorStop(0.5, rgba(lighten(color, 0.6), (opts.coreAlpha || 0.95) * env));
            core.addColorStop(1, rgba(color, 0.2 * env));
            ctx.fillStyle = core;
            ctx.fillRect(-w / 2, -th / 2, w, th);
            ctx.fillStyle = rgba('#ffffff', (opts.coreAlpha || 0.95) * env);
            ctx.fillRect(-w / 2, -th * 0.12, w, th * 0.24);
        }

        if (opts.waves !== false) {
            ctx.strokeStyle = rgba('#ffffff', 0.35 * env);
            ctx.lineWidth = 2;
            for (let i = 0; i < 3; i++) {
                ctx.beginPath();
                for (let x = -w / 2; x <= w / 2; x += 24) {
                    const y = Math.sin(x * 0.03 - s.t * 30 + i * 2.1) * th * 0.32;
                    if (x === -w / 2) ctx.moveTo(x, y);
                    else ctx.lineTo(x, y);
                }
                ctx.stroke();
            }
        }

        if (opts.helix) {
            ctx.lineWidth = Math.max(3, th * 0.12);
            for (let strand = 0; strand < 2; strand++) {
                ctx.strokeStyle = strand ? rgba('#7f1d1d', 0.9 * env) : rgba('#fca5a5', 0.9 * env);
                ctx.beginPath();
                for (let x = -w / 2; x <= w / 2; x += 16) {
                    const y = Math.sin(x * 0.022 - s.t * 26 + strand * Math.PI) * th * 0.55;
                    if (x === -w / 2) ctx.moveTo(x, y);
                    else ctx.lineTo(x, y);
                }
                ctx.stroke();
            }
        }

        if (opts.streaks) {
            ctx.fillStyle = rgba('#ffffff', 0.5 * env);
            for (let i = 0; i < 14; i++) {
                const y = (hash(s.seed, i) - 0.5) * th * 1.6;
                const x = ((hash(s.seed, i + 20) + s.t * (2 + hash(s.seed, i + 40) * 2)) % 1) * w - w / 2;
                ctx.fillRect(x, y, 60 + hash(s.seed, i + 60) * 80, 2);
            }
        }

        if (opts.bolts) {
            ctx.globalAlpha = env;
            for (let i = 0; i < opts.bolts; i++) {
                drawBolt(ctx, -w / 2, (i - (opts.bolts - 1) / 2) * th * 0.3, w / 2, 0, opts.boltColor || color, Math.max(2, th * 0.08), th * 0.7, 3);
            }
            ctx.globalAlpha = 1;
        }

        const originX = p._fxOriginX !== undefined ? p._fxOriginX * s.dir : -w / 2;
        drawGlow(ctx, originX, 0, th * 2, color, 0.9 * env, true);
        drawGlow(ctx, w / 2, 0, th * 1.1, color, 0.5 * env);
    }

    function drawBeam(ctx, p, s) { beam(ctx, p, s); }
    function drawExcalibur(ctx, p, s) { beam(ctx, p, s, { color: '#fde047', outerAlpha: 0.65 }); }
    function drawEaBeam(ctx, p, s) { beam(ctx, p, s, { color: '#f87171', helix: true, outerAlpha: 0.6 }); }
    function drawInvisibleAir(ctx, p, s) { beam(ctx, p, s, { color: '#e0f2fe', coreAlpha: 0.35, outerAlpha: 0.3, streaks: true, waves: false }); }
    function drawFlameBeam(ctx, p, s) { beam(ctx, p, s, { color: '#fb923c', outerAlpha: 0.7, streaks: true }); }
    function drawLightningBeam(ctx, p, s) { beam(ctx, p, s, { color: '#7dd3fc', bolts: 3, boltColor: '#bae6fd', coreAlpha: 0.6 }); }
    function drawLaser(ctx, p, s) { beam(ctx, p, s, { color: '#fb7185', waves: false, outerAlpha: 0.8 }); }

    function drawHazardLine(ctx, p, s) {
        beam(ctx, p, s, { color: '#f472b6', bolts: 2, boltColor: '#fbcfe8', coreAlpha: 0.5, waves: false });
    }

    function drawLightningColumn(ctx, p, s) {
        const w = s.w;
        const h = s.h;
        lighter(ctx);
        const band = ctx.createLinearGradient(-w, 0, w, 0);
        band.addColorStop(0, 'rgba(239, 68, 68, 0)');
        band.addColorStop(0.5, rgba('#ef4444', 0.55 * s.env));
        band.addColorStop(1, 'rgba(239, 68, 68, 0)');
        ctx.fillStyle = band;
        ctx.fillRect(-w, -h / 2, w * 2, h);
        ctx.globalAlpha = s.env;
        drawBolt(ctx, 0, -h / 2, 0, h / 2, '#f87171', 5, w * 0.9, 3);
        drawBolt(ctx, 0, -h / 2, 0, h / 2, '#fecaca', 2, w * 0.6, 1);
        ctx.globalAlpha = 1;
        drawGlow(ctx, 0, h / 2, w * 3, '#ef4444', 0.9 * s.env, true);
    }

    function drawMapHazard(ctx, p, s) {
        const w = s.w;
        const h = s.h;
        const fromTop = (p.knockback || 0) >= 0;
        const color = s.color;
        lighter(ctx);
        if (fromTop) {
            const th = w * (0.75 + 0.25 * Math.sin(s.t * 40));
            const band = ctx.createLinearGradient(-th, 0, th, 0);
            band.addColorStop(0, rgba(color, 0));
            band.addColorStop(0.5, rgba(color, 0.75 * s.env));
            band.addColorStop(1, rgba(color, 0));
            ctx.fillStyle = band;
            ctx.fillRect(-th, -h / 2, th * 2, h);
            ctx.fillStyle = rgba('#ffffff', 0.85 * s.env);
            ctx.fillRect(-th * 0.14, -h / 2, th * 0.28, h);
            drawGlow(ctx, 0, h / 2, w * 2.2, color, 0.9 * s.env, true);
            drawGlow(ctx, 0, -h / 2, w * 1.2, color, 0.5 * s.env);
        } else {
            for (let i = 0; i < 10; i++) {
                const q = i / 9;
                const y = h / 2 - q * h;
                const wob = Math.sin(s.t * 18 + i * 1.3) * w * 0.15;
                const size = w * (1.1 - q * 0.5) * (0.85 + 0.15 * Math.sin(s.t * 30 + i));
                drawGlow(ctx, wob, y, size, i < 3 ? '#fde047' : color, 0.75 * s.env, i < 4);
            }
        }
    }

    // ------------------------------------------------------------------
    // Areas and fields
    // ------------------------------------------------------------------
    function drawNova(ctx, p, s) {
        const R = Math.min(s.w, s.h) * 0.5;
        const r = R * (0.35 + 0.65 * growIn(s, 0.3));
        lighter(ctx);
        drawGlow(ctx, 0, 0, r * 1.3, s.color, 0.6 * s.env);
        drawGlow(ctx, 0, 0, r * 0.5, '#ffffff', 0.5 * s.env, true);
        ctx.strokeStyle = lighten(s.color, 0.5);
        ctx.globalAlpha = 0.9 * s.env;
        ctx.lineWidth = 4;
        circle(ctx, 0, 0, r);
        ctx.stroke();
        ctx.globalAlpha = 0.5 * s.env;
        ctx.lineWidth = 2;
        circle(ctx, 0, 0, r * 0.8);
        ctx.stroke();
        ctx.globalAlpha = s.env;
        const frame = Math.floor(s.t * 20);
        for (let i = 0; i < 6; i++) {
            const a = hash(s.seed + frame, i) * TAU;
            drawBolt(ctx, 0, 0, Math.cos(a) * r, Math.sin(a) * r, lighten(s.color, 0.4), 2.2, r * 0.12, 1);
        }
    }

    function drawExplosion(ctx, p, s) {
        const r = Math.min(s.w, s.h) * 0.5;
        lighter(ctx);
        drawGlow(ctx, 0, 0, r * 2, '#f97316', 0.8 * s.env);
        drawGlow(ctx, 0, 0, r, '#fde047', s.env, true);
    }

    function drawSanctuary(ctx, p, s) {
        const R = Math.min(s.w, s.h) * 0.5;
        const g = growIn(s, 0.25);
        lighter(ctx);
        drawGlow(ctx, 0, 0, R * 1.25, '#fde68a', 0.55 * s.env);
        for (let i = 0; i < 7; i++) {
            const x = (hash(s.seed, i) - 0.5) * R * 1.6;
            const w = R * (0.06 + hash(s.seed, i + 9) * 0.08);
            const band = ctx.createLinearGradient(0, -R * 1.2, 0, R * 1.2);
            const a = (0.3 + 0.25 * Math.sin(s.t * 6 + i)) * s.env;
            band.addColorStop(0, 'rgba(254, 243, 199, 0)');
            band.addColorStop(0.5, rgba('#fef3c7', a));
            band.addColorStop(1, 'rgba(254, 243, 199, 0)');
            ctx.fillStyle = band;
            ctx.fillRect(x - w / 2, -R * 1.2, w, R * 2.4);
        }
        sigil(ctx, R * 0.92 * g, '#fde68a', s.t, 0.85 * s.env, { points: 8, step: 3 });
        ctx.globalAlpha = 0.85 * s.env;
        ctx.fillStyle = '#fffbeb';
        ctx.fillRect(-R * 0.36, -R * 0.07, R * 0.72, R * 0.14);
        ctx.fillRect(-R * 0.07, -R * 0.36, R * 0.14, R * 0.72);
    }

    function drawCataclysm(ctx, p, s) {
        const R = Math.min(s.w, s.h) * 0.5;
        const g = growIn(s, 0.25);
        lighter(ctx);
        drawGlow(ctx, 0, 0, R * 1.2, s.color, 0.5 * s.env);
        sigil(ctx, R * 0.86 * g, lighten(s.color, 0.4), s.t * 1.5, 0.8 * s.env, { points: 7, step: 3 });
        const elements = ['#fb923c', '#38bdf8', '#facc15', '#a3e635'];
        const pts = [];
        for (let i = 0; i < 4; i++) {
            const a = s.t * 3 + (i * TAU) / 4;
            const x = Math.cos(a) * R * 0.6 * g;
            const y = Math.sin(a) * R * 0.6 * g;
            pts.push([x, y]);
            ctx.globalAlpha = 1;
            drawGlow(ctx, x, y, R * 0.24, elements[i], 0.95 * s.env, true);
        }
        ctx.globalAlpha = 0.7 * s.env;
        drawBolt(ctx, pts[0][0], pts[0][1], pts[2][0], pts[2][1], '#e0f2fe', 2, 14, 1);
        drawBolt(ctx, pts[1][0], pts[1][1], pts[3][0], pts[3][1], '#fef9c3', 2, 14, 1);
    }

    function drawShockwave(ctx, p, s) {
        const R = Math.min(s.w, s.h) * 0.5;
        const k = s.k < 0 ? clamp(s.t / 0.25, 0, 1) : s.k;
        const r = R * (0.3 + 0.7 * easeOutCubic(k));
        lighter(ctx);
        drawGlow(ctx, 0, 0, r * 1.15, s.color, 0.45 * (1 - k));
        ctx.globalAlpha = 1 - k;
        ctx.strokeStyle = s.color;
        ctx.lineWidth = 12 * (1 - k) + 1;
        circle(ctx, 0, 0, r * 0.92);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 5 * (1 - k) + 1;
        circle(ctx, 0, 0, r);
        ctx.stroke();
    }

    function drawEarthbreaker(ctx, p, s) {
        const w = s.w;
        const h = s.h;
        ctx.scale(s.dir, 1);
        lighter(ctx);
        drawGlow(ctx, 0, h * 0.45, w * 0.6, '#fb923c', 0.45 * s.env);
        normal(ctx);
        ctx.globalAlpha = s.env;
        const count = 9;
        const base = h / 2;
        const bw = (w / count) * 1.25;
        for (let i = 0; i < count; i++) {
            const q = i / (count - 1);
            const x = -w / 2 + q * w;
            const height = h * (0.35 + 0.65 * q) * (0.78 + 0.22 * Math.sin(s.t * 20 + i * 1.7));
            ctx.fillStyle = i % 2 ? '#78350f' : '#92400e';
            ctx.beginPath();
            ctx.moveTo(x - bw / 2, base);
            ctx.lineTo(x - bw * 0.15, base - height);
            ctx.lineTo(x + bw * 0.1, base - height * 0.82);
            ctx.lineTo(x + bw / 2, base);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = 'rgba(253, 186, 116, 0.5)';
            ctx.beginPath();
            ctx.moveTo(x - bw * 0.15, base - height);
            ctx.lineTo(x + bw * 0.1, base - height * 0.82);
            ctx.lineTo(x + bw * 0.5, base);
            ctx.lineTo(x + bw * 0.05, base);
            ctx.closePath();
            ctx.fill();
        }
        lighter(ctx);
        ctx.strokeStyle = rgba('#fb923c', 0.9 * s.env);
        ctx.lineWidth = 3;
        ctx.beginPath();
        for (let i = 0; i <= 12; i++) {
            const x = -w / 2 + (i / 12) * w;
            const y = base - 2 - (i % 2) * 5;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        }
        ctx.stroke();
    }

    function skull(ctx, x, y, r, a) {
        if (a <= 0.01) return;
        lighter(ctx);
        ctx.globalAlpha = 1;
        drawGlow(ctx, x, y, r * 2.4, '#a3e635', a * 0.6);
        normal(ctx);
        ctx.globalAlpha = a;
        ctx.fillStyle = '#ecfccb';
        circle(ctx, x, y, r);
        ctx.fill();
        ctx.fillRect(x - r * 0.55, y + r * 0.6, r * 1.1, r * 0.55);
        ctx.fillStyle = '#1a2e05';
        ctx.beginPath();
        ctx.arc(x - r * 0.38, y + r * 0.05, r * 0.26, 0, TAU);
        ctx.arc(x + r * 0.38, y + r * 0.05, r * 0.26, 0, TAU);
        ctx.fill();
    }

    function drawGraveLegion(ctx, p, s) {
        const R = Math.min(s.w, s.h) * 0.5;
        lighter(ctx);
        drawGlow(ctx, 0, 0, R * 1.2, '#84cc16', 0.45 * s.env);
        sigil(ctx, R * 0.9 * growIn(s, 0.25), '#bef264', s.t, 0.8 * s.env, { points: 5, step: 2 });
        for (let i = 0; i < 6; i++) {
            const phase = (s.t * 0.9 + hash(s.seed, i)) % 1;
            const x = (hash(s.seed, i + 20) - 0.5) * R * 1.4;
            const y = R * 0.6 - phase * R * 1.5;
            skull(ctx, x, y, R * 0.13, Math.sin(phase * Math.PI) * 0.85 * s.env);
        }
    }

    function slashLine(ctx, x1, y1, x2, y2, prog, glow, width, alpha) {
        if (prog <= 0) return;
        const x = lerp(x1, x2, prog);
        const y = lerp(y1, y2, prog);
        ctx.lineCap = 'round';
        ctx.globalAlpha = 0.55 * alpha;
        ctx.strokeStyle = glow;
        ctx.lineWidth = width * 2.6;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x, y);
        ctx.stroke();
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = width;
        ctx.stroke();
    }

    function drawDeathMark(ctx, p, s) {
        const w = s.w;
        const h = s.h;
        const k = s.k < 0 ? 1 : s.k;
        normal(ctx);
        drawGlow(ctx, 0, 0, Math.max(w, h) * 0.75, 'rgb(15, 10, 25)', 0.7 * s.env);
        lighter(ctx);
        slashLine(ctx, -w * 0.45, -h * 0.45, w * 0.45, h * 0.45, clamp(k / 0.3, 0, 1), '#b91c1c', 4, s.env);
        slashLine(ctx, w * 0.45, -h * 0.45, -w * 0.45, h * 0.45, clamp((k - 0.15) / 0.3, 0, 1), '#b91c1c', 4, s.env);
        ctx.globalAlpha = 1;
        drawGlow(ctx, 0, 0, 26, '#ef4444', s.env * (0.5 + 0.5 * Math.sin(s.t * 30)), true);
    }

    function cloud(ctx, s, tint, count, alpha) {
        const R = Math.max(s.w, s.h) * 0.5;
        const g = 0.6 + 0.4 * clamp(s.t / 0.4, 0, 1);
        for (let i = 0; i < count; i++) {
            const a = hash(s.seed, i) * TAU;
            const d = hash(s.seed, i + 5) * R * 0.55;
            const x = Math.cos(a) * d * g * (s.w / Math.max(s.w, s.h)) + Math.sin(s.t * 1.3 + i) * 6;
            const y = Math.sin(a) * d * 0.7 * g * (s.h / Math.max(s.w, s.h)) - s.t * 8;
            drawGlow(ctx, x, y, R * (0.42 + hash(s.seed, i + 11) * 0.3) * g, tint, alpha * s.env);
        }
    }

    function drawSmoke(ctx, p, s) {
        normal(ctx);
        cloud(ctx, s, 'rgb(100, 116, 139)', 9, 0.6);
    }

    function drawToxicCloud(ctx, p, s) {
        const w = s.w;
        const h = s.h;
        normal(ctx);
        cloud(ctx, s, 'rgb(22, 101, 52)', 10, 0.55);
        lighter(ctx);
        drawGlow(ctx, 0, 0, Math.max(w, h) * 0.55, '#4ade80', 0.25 * s.env);
        ctx.strokeStyle = '#bbf7d0';
        ctx.lineWidth = 1.2;
        for (let i = 0; i < 14; i++) {
            const phase = (s.t * (0.6 + hash(s.seed, i + 30) * 0.6) + hash(s.seed, i + 40)) % 1;
            const x = (hash(s.seed, i + 50) - 0.5) * w * 0.85 + Math.sin(phase * 8 + i) * 5;
            const y = h * 0.35 - phase * h * 0.8;
            ctx.globalAlpha = Math.sin(phase * Math.PI) * 0.9 * s.env;
            circle(ctx, x, y, 2 + hash(s.seed, i + 60) * 5);
            ctx.stroke();
        }
    }

    function drawMine(ctx, p, s) {
        const r = Math.min(s.w, s.h) * 0.42;
        const blink = Math.sin(s.t * 10) > 0.2;
        lighter(ctx);
        ctx.globalAlpha = 0.35 + 0.3 * Math.sin(s.t * 6);
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 2;
        circle(ctx, 0, 0, r * 1.7);
        ctx.stroke();
        ctx.globalAlpha = 1;
        normal(ctx);
        ctx.fillStyle = '#334155';
        for (let i = 0; i < 8; i++) {
            ctx.save();
            ctx.rotate((i / 8) * TAU + s.t * 0.5);
            ctx.fillRect(r * 0.8, -r * 0.12, r * 0.42, r * 0.24);
            ctx.restore();
        }
        ctx.fillStyle = '#1f2937';
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 2;
        circle(ctx, 0, 0, r);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
        circle(ctx, -r * 0.3, -r * 0.3, r * 0.35);
        ctx.fill();
        lighter(ctx);
        drawGlow(ctx, 0, -r * 0.1, blink ? r * 1.3 : r * 0.55, '#ef4444', 1, true);
    }

    function drawRoulette(ctx, p, s) {
        const R = Math.min(s.w, s.h) * 0.5;
        const t = s.t;
        const spin = t < 1.5 ? 18 * t - 6 * t * t : 13.5;
        lighter(ctx);
        drawGlow(ctx, 0, 0, R * 1.55, '#fbbf24', 0.45 * s.env);
        normal(ctx);
        ctx.globalAlpha = s.env;
        ctx.fillStyle = '#78350f';
        circle(ctx, 0, 0, R);
        ctx.fill();
        ctx.fillStyle = '#facc15';
        circle(ctx, 0, 0, R * 0.95);
        ctx.fill();
        ctx.fillStyle = '#422006';
        circle(ctx, 0, 0, R * 0.9);
        ctx.fill();
        ctx.save();
        ctx.rotate(spin);
        const n = 16;
        for (let i = 0; i < n; i++) {
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.arc(0, 0, R * 0.86, (i * TAU) / n, ((i + 1) * TAU) / n);
            ctx.closePath();
            ctx.fillStyle = i === 0 ? '#16a34a' : (i % 2 ? '#dc2626' : '#111827');
            ctx.fill();
        }
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (let i = 0; i < n; i++) {
            const a = (i * TAU) / n;
            ctx.moveTo(0, 0);
            ctx.lineTo(Math.cos(a) * R * 0.86, Math.sin(a) * R * 0.86);
        }
        ctx.stroke();
        const hub = ctx.createRadialGradient(-R * 0.08, -R * 0.08, 0, 0, 0, R * 0.32);
        hub.addColorStop(0, '#fef9c3');
        hub.addColorStop(1, '#a16207');
        ctx.fillStyle = hub;
        circle(ctx, 0, 0, R * 0.32);
        ctx.fill();
        ctx.strokeStyle = '#fde68a';
        ctx.lineWidth = 3;
        for (let i = 0; i < 4; i++) {
            const a = (i * TAU) / 4;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(Math.cos(a) * R * 0.42, Math.sin(a) * R * 0.42);
            ctx.stroke();
        }
        ctx.restore();
        lighter(ctx);
        for (let i = 0; i < 20; i++) {
            const a = (i * TAU) / 20;
            const on = (i + Math.floor(t * 12)) % 2 === 0;
            drawGlow(ctx, Math.cos(a) * R * 0.925, Math.sin(a) * R * 0.925, on ? R * 0.075 : R * 0.035, '#fde68a', on ? 1 : 0.5, on);
        }
        const ballA = -spin * 1.35 + 1.2;
        const ballR = R * (0.78 - Math.min(0.12, t * 0.08));
        drawGlow(ctx, Math.cos(ballA) * ballR, Math.sin(ballA) * ballR, R * 0.07, '#ffffff', s.env, true);
        normal(ctx);
        ctx.fillStyle = '#f8fafc';
        ctx.strokeStyle = '#1f2937';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-R * 0.09, -R * 1.08);
        ctx.lineTo(R * 0.09, -R * 1.08);
        ctx.lineTo(0, -R * 0.86);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
    }

    function drawJackpotBurst(ctx, p, s) {
        const R = Math.max(s.w, s.h) * 0.5;
        lighter(ctx);
        drawGlow(ctx, 0, 0, R * 1.2, '#ef4444', 0.5 * s.env);
        ctx.rotate(s.t * 1.2);
        for (let i = 0; i < 12; i++) {
            ctx.rotate(TAU / 12);
            ctx.globalAlpha = (0.35 + 0.25 * Math.sin(s.t * 10 + i)) * s.env;
            ctx.fillStyle = i % 2 ? '#fde047' : '#f87171';
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(R * 1.1, -R * 0.09);
            ctx.lineTo(R * 1.1, R * 0.09);
            ctx.closePath();
            ctx.fill();
        }
        ctx.globalAlpha = 1;
        drawGlow(ctx, 0, 0, R * 0.45, '#fff7ed', s.env, true);
    }

    function drawAegis(ctx, p, s) {
        const R = Math.min(s.w, s.h) * 0.5;
        const r = R * (0.4 + 0.6 * growIn(s, 0.3));
        lighter(ctx);
        drawGlow(ctx, 0, 0, r * 1.25, s.color, 0.45 * s.env);
        ctx.save();
        circle(ctx, 0, 0, r);
        ctx.clip();
        const hexR = R * 0.14;
        const sq3 = Math.sqrt(3);
        const span = Math.ceil(r / (hexR * 1.5)) + 1;
        ctx.strokeStyle = lighten(s.color, 0.5, 0.4 * s.env);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (let gx = -span; gx <= span; gx++) {
            for (let gy = -span; gy <= span; gy++) {
                const x = gx * hexR * 1.5;
                const y = gy * hexR * sq3 + (Math.abs(gx) % 2 ? (hexR * sq3) / 2 : 0);
                if (x * x + y * y > (r + hexR) * (r + hexR)) continue;
                hexPath(ctx, x, y, hexR * 0.92);
            }
        }
        ctx.stroke();
        const sweep = ((s.t * 1.5) % 1) * r * 2.4 - r * 1.2;
        const shine = ctx.createLinearGradient(sweep - 30, 0, sweep + 30, 0);
        shine.addColorStop(0, 'rgba(255, 255, 255, 0)');
        shine.addColorStop(0.5, rgba('#ffffff', 0.35 * s.env));
        shine.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = shine;
        ctx.fillRect(-r, -r, r * 2, r * 2);
        ctx.restore();
        ctx.globalAlpha = 0.9 * s.env;
        ctx.strokeStyle = '#e0f2fe';
        ctx.lineWidth = 4;
        ctx.beginPath();
        hexPath(ctx, 0, 0, r, s.t * 0.5);
        ctx.stroke();
    }

    function drawSingularity(ctx, p, s) {
        const R = Math.min(s.w, s.h) * 0.5;
        const g = growIn(s, 0.25);
        lighter(ctx);
        drawGlow(ctx, 0, 0, R * 1.3, s.color, 0.5 * s.env);
        ctx.save();
        ctx.rotate(-0.35);
        ctx.lineWidth = R * 0.05;
        for (let i = 0; i < 5; i++) {
            const rr = R * (0.45 + i * 0.1) * g;
            ctx.globalAlpha = (0.55 - i * 0.08) * s.env;
            ctx.strokeStyle = i % 2 ? lighten(s.color, 0.4) : '#f0abfc';
            ctx.setLineDash([R * 0.3, R * 0.12]);
            ctx.lineDashOffset = -s.t * R * (2 - i * 0.2);
            ctx.beginPath();
            ctx.ellipse(0, 0, Math.max(1, rr), Math.max(1, rr * 0.32), 0, 0, TAU);
            ctx.stroke();
        }
        ctx.setLineDash([]);
        ctx.restore();
        ctx.globalAlpha = s.env;
        ctx.strokeStyle = '#fdf4ff';
        ctx.lineWidth = 3;
        circle(ctx, 0, 0, R * 0.27 * g);
        ctx.stroke();
        normal(ctx);
        ctx.fillStyle = '#000000';
        circle(ctx, 0, 0, R * 0.24 * g);
        ctx.fill();
        lighter(ctx);
        ctx.save();
        ctx.rotate(-0.35);
        ctx.strokeStyle = lighten(s.color, 0.5, 0.85 * s.env);
        ctx.lineWidth = R * 0.05;
        ctx.beginPath();
        ctx.ellipse(0, 0, Math.max(1, R * 0.5 * g), Math.max(1, R * 0.16 * g), 0, 0, Math.PI);
        ctx.stroke();
        ctx.restore();
    }

    function drawMirrorForce(ctx, p, s) {
        const w = s.w;
        const h = s.h;
        const hh = (h / 2) * growIn(s, 0.2);
        lighter(ctx);
        drawGlow(ctx, 0, 0, h * 0.6, '#facc15', 0.4 * s.env);
        const panel = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
        panel.addColorStop(0, 'rgba(250, 204, 21, 0)');
        panel.addColorStop(0.5, rgba('#fde68a', 0.45 * s.env));
        panel.addColorStop(1, 'rgba(250, 204, 21, 0)');
        ctx.fillStyle = panel;
        ctx.fillRect(-w / 2, -hh, w, hh * 2);
        ctx.save();
        ctx.beginPath();
        ctx.rect(-w / 2, -hh, w, hh * 2);
        ctx.clip();
        ctx.strokeStyle = rgba('#fef3c7', 0.5 * s.env);
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        for (let y = -hh - w; y < hh + w; y += 16) {
            ctx.moveTo(-w / 2, y);
            ctx.lineTo(w / 2, y + w);
            ctx.moveTo(w / 2, y);
            ctx.lineTo(-w / 2, y + w);
        }
        ctx.stroke();
        const sy = -hh + ((s.t * 1.8) % 1) * hh * 2;
        ctx.fillStyle = rgba('#ffffff', 0.5 * s.env);
        ctx.fillRect(-w / 2, sy - 6, w, 12);
        ctx.restore();
        ctx.strokeStyle = rgba('#fde047', 0.95 * s.env);
        ctx.lineWidth = 3;
        ctx.strokeRect(-w / 2, -hh, w, hh * 2);
    }

    function drawExodia(ctx, p, s) {
        const R = Math.max(s.w, s.h) * 0.6;
        lighter(ctx);
        drawGlow(ctx, 0, 0, R, '#facc15', 0.6 * s.env);
        ctx.rotate(s.t * 0.4);
        ctx.fillStyle = '#fef08a';
        for (let i = 0; i < 16; i++) {
            ctx.rotate(TAU / 16);
            ctx.globalAlpha = (0.15 + 0.1 * Math.sin(s.t * 6 + i * 2)) * s.env;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(R, -R * 0.06);
            ctx.lineTo(R, R * 0.06);
            ctx.closePath();
            ctx.fill();
        }
        ctx.globalAlpha = 1;
        drawGlow(ctx, 0, 0, R * 0.25, '#ffffff', s.env, true);
    }

    function drawFlash(ctx, p, s) {
        const W = p._fxWorldW || s.w;
        const H = p._fxWorldH || s.h;
        ctx.translate(-s.cx, -s.cy);
        const fade = 1 - Math.max(0, s.k);
        const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.2, W / 2, H / 2, Math.max(W, H) * 0.7);
        g.addColorStop(0, 'rgba(220, 38, 38, 0)');
        g.addColorStop(1, rgba('#dc2626', 0.6 * fade));
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
    }

    function drawDashTrail(ctx, p, s) {
        const img = p._fxImage;
        const a = (1 - Math.max(0, s.k)) * 0.8;
        lighter(ctx);
        const canvas = img ? FX.silhouette(img, s.w, s.h, s.color) : null;
        if (canvas) {
            ctx.globalAlpha = a;
            if (p._fxFlip) ctx.scale(-1, 1);
            ctx.drawImage(canvas, -s.w / 2, -s.h / 2, s.w, s.h);
        } else {
            ctx.globalAlpha = a * 0.5;
            ctx.fillStyle = s.color;
            pill(ctx, -s.w / 2, -s.h / 2, s.w, s.h);
        }
    }

    function drawLevelUp(ctx, p, s) {
        const w = s.w;
        const h = s.h;
        const k = Math.max(0, s.k);
        lighter(ctx);
        const g = ctx.createLinearGradient(0, h / 2, 0, -h / 2 - 50);
        g.addColorStop(0, rgba('#a3e635', 0.5 * (1 - k)));
        g.addColorStop(1, 'rgba(163, 230, 53, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(-w * 0.6, -h / 2 - 50, w * 1.2, h + 50);
        ctx.strokeStyle = '#ecfccb';
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (let i = 0; i < 3; i++) {
            const y = h * 0.3 - ((k + i * 0.33) % 1) * h * 0.9;
            ctx.globalAlpha = (1 - k) * 0.9;
            ctx.beginPath();
            ctx.moveTo(-14, y + 9);
            ctx.lineTo(0, y - 3);
            ctx.lineTo(14, y + 9);
            ctx.stroke();
        }
    }

    function drawGroundShatter(ctx, p, s) {
        const w = s.w;
        const h = s.h;
        const k = Math.max(0, s.k);
        lighter(ctx);
        const g = ctx.createLinearGradient(0, h / 2, 0, -h / 2);
        g.addColorStop(0, rgba('#3b82f6', 0.55 * s.env));
        g.addColorStop(1, 'rgba(59, 130, 246, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(-w / 2, -h / 2, w, h);
        ctx.strokeStyle = rgba('#bfdbfe', 0.95 * s.env);
        ctx.lineWidth = 3;
        ctx.beginPath();
        let x = -w / 2;
        let i = 0;
        ctx.moveTo(x, h / 2 - 4);
        while (x < w / 2 && i < 200) {
            x += 18 + hash(s.seed, i) * 26;
            ctx.lineTo(Math.min(x, w / 2), h / 2 - 4 - hash(s.seed, i + 7) * 14);
            i++;
        }
        ctx.stroke();
        normal(ctx);
        const shards = Math.max(2, Math.min(18, Math.floor(w / 50)));
        for (let j = 0; j < shards; j++) {
            const sx = -w / 2 + (j + 0.5) * (w / shards);
            const rise = Math.sin(clamp(k * 1.6 - hash(s.seed, j) * 0.4, 0, 1) * Math.PI) * h * 0.9;
            if (rise < 2) continue;
            ctx.globalAlpha = s.env;
            ctx.fillStyle = j % 2 ? '#1e3a8a' : '#2563eb';
            ctx.beginPath();
            ctx.moveTo(sx - 9, h / 2);
            ctx.lineTo(sx, h / 2 - rise);
            ctx.lineTo(sx + 9, h / 2);
            ctx.closePath();
            ctx.fill();
        }
    }

    function drawForcePush(ctx, p, s) {
        const w = s.w;
        const h = s.h;
        const k = Math.max(0, s.k);
        ctx.scale(s.dir, 1);
        lighter(ctx);
        drawGlow(ctx, 0, 0, w * 0.45, '#cbd5e1', 0.25 * s.env);
        for (let i = 0; i < 4; i++) {
            const q = (k * 1.4 + i * 0.22) % 1;
            const x = -w / 2 + q * w;
            const rr = h * (0.3 + q * 0.4);
            ctx.globalAlpha = (1 - q) * 0.75 * s.env;
            ctx.strokeStyle = i % 2 ? '#e2e8f0' : '#94a3b8';
            ctx.lineWidth = 6 * (1 - q) + 1;
            ctx.beginPath();
            ctx.ellipse(x - rr * 0.5, 0, rr * 0.45, rr, 0, -1.1, 1.1);
            ctx.stroke();
        }
    }

    function drawWarning(ctx, p, s) {
        const rx = s.w / 2;
        const ry = s.h / 2;
        const k = Math.max(0, s.k);
        const pulse = 0.5 + 0.5 * Math.sin(s.t * (8 + k * 16));
        normal(ctx);
        ctx.globalAlpha = 0.14 + 0.12 * pulse;
        ctx.fillStyle = '#fb7185';
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, TAU);
        ctx.fill();
        ctx.globalAlpha = 0.28;
        ctx.beginPath();
        ctx.ellipse(0, 0, Math.max(1, rx * k), Math.max(1, ry * k), 0, 0, TAU);
        ctx.fill();
        ctx.globalAlpha = 0.9;
        ctx.strokeStyle = '#fecdd3';
        ctx.lineWidth = 3;
        ctx.setLineDash([14, 10]);
        ctx.lineDashOffset = -s.t * 60;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, TAU);
        ctx.stroke();
        ctx.setLineDash([]);
        const m = Math.min(rx, ry);
        ctx.beginPath();
        ctx.moveTo(-m * 0.3, 0);
        ctx.lineTo(-m * 0.1, 0);
        ctx.moveTo(m * 0.1, 0);
        ctx.lineTo(m * 0.3, 0);
        ctx.moveTo(0, -m * 0.3);
        ctx.lineTo(0, -m * 0.1);
        ctx.moveTo(0, m * 0.1);
        ctx.lineTo(0, m * 0.3);
        ctx.stroke();
        ctx.globalAlpha = 0.55 + 0.45 * pulse;
        ctx.fillStyle = '#fff1f2';
        ctx.font = `900 ${Math.round(Math.max(18, m * 0.45))}px Arial`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('!', 0, -m * 0.55);
    }

    // Generic magic field with a per-type motif drawn over a rotating sigil.
    function field(motif, opts = {}) {
        return function (ctx, p, s) {
            const rx = s.w / 2;
            const ry = s.h / 2;
            const R = Math.max(4, Math.min(rx, ry));
            const g = growIn(s, 0.2);
            const color = opts.color || s.color;
            lighter(ctx);
            ctx.save();
            ctx.scale(rx / R, ry / R);
            drawGlow(ctx, 0, 0, R * 1.15, color, (opts.glow || 0.5) * s.env);
            ctx.restore();
            if (opts.sigil !== false) {
                sigil(ctx, R * 0.95 * g, lighten(color, 0.45), s.t * 1.2, 0.8 * s.env, { points: opts.points || 6, step: opts.step || 2, sx: rx / R, sy: ry / R });
            }
            MOTIFS[motif](ctx, s, rx, ry, R, color);
        };
    }

    const MOTIFS = {
        motes(ctx, s, rx, ry, R, color) {
            lighter(ctx);
            ctx.globalAlpha = 1;
            for (let i = 0; i < 12; i++) {
                const phase = (s.t * 0.8 + hash(s.seed, i)) % 1;
                const x = (hash(s.seed, i + 10) - 0.5) * rx * 1.5;
                const y = ry * 0.7 - phase * ry * 1.6;
                drawGlow(ctx, x, y, Math.max(3, R * 0.05), color, Math.sin(phase * Math.PI) * s.env, true);
            }
        },
        fist(ctx, s, rx, ry, R, color) {
            const k = Math.max(0, s.k);
            const drop = easeInCubic(clamp(k / 0.35, 0, 1));
            const y = lerp(-ry * 1.7, 0, drop);
            const size = R * 0.7;
            normal(ctx);
            ctx.globalAlpha = 0.88 * s.env;
            ctx.fillStyle = lighten(color, 0.25, 0.92);
            ctx.fillRect(-size * 0.4, y - size * 2.3, size * 0.8, size * 1.7);
            roundRect(ctx, -size * 0.62, y - size * 0.8, size * 1.24, size, size * 0.22);
            ctx.fill();
            ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
            ctx.lineWidth = 3;
            ctx.beginPath();
            for (let i = 1; i <= 3; i++) {
                const x = -size * 0.62 + i * size * 0.31;
                ctx.moveTo(x, y - size * 0.8);
                ctx.lineTo(x, y - size * 0.38);
            }
            ctx.stroke();
            lighter(ctx);
            ctx.globalAlpha = 1;
            drawGlow(ctx, 0, y - size * 0.3, size * 1.4, color, 0.6 * s.env);
            if (drop >= 1) {
                const q = clamp((k - 0.35) / 0.4, 0, 1);
                ctx.globalAlpha = (1 - q) * s.env;
                ctx.strokeStyle = '#ffffff';
                ctx.lineWidth = 6 * (1 - q) + 1;
                ctx.beginPath();
                ctx.ellipse(0, ry * 0.5, Math.max(1, rx * (0.3 + q)), Math.max(1, ry * (0.1 + q * 0.25)), 0, 0, TAU);
                ctx.stroke();
            }
        },
        slashes(ctx, s, rx, ry, R, color) {
            lighter(ctx);
            const frame = Math.floor(s.t * 18);
            ctx.lineCap = 'round';
            for (let i = 0; i < 9; i++) {
                const a = hash(s.seed + frame, i) * Math.PI;
                const len = (0.5 + hash(s.seed + frame, i + 50) * 0.6) * Math.max(rx, ry);
                const cx = (hash(s.seed + frame, i + 80) - 0.5) * rx * 1.2;
                const cy = (hash(s.seed + frame, i + 90) - 0.5) * ry * 1.2;
                const dx = (Math.cos(a) * len) / 2;
                const dy = (Math.sin(a) * len) / 2;
                ctx.globalAlpha = 0.8 * s.env;
                ctx.strokeStyle = color;
                ctx.lineWidth = 5;
                ctx.beginPath();
                ctx.moveTo(cx - dx, cy - dy);
                ctx.lineTo(cx + dx, cy + dy);
                ctx.stroke();
                ctx.strokeStyle = '#ffffff';
                ctx.lineWidth = 1.5;
                ctx.stroke();
            }
        },
        swallow(ctx, s, rx, ry, R, color) {
            lighter(ctx);
            const k = s.k < 0 ? 1 : s.k;
            const angles = [-0.55, 0.05, 0.62];
            angles.forEach((a, i) => {
                const prog = clamp((k - i * 0.1) / 0.25, 0, 1);
                const len = Math.max(rx, ry) * 0.95;
                const dx = Math.cos(a) * len;
                const dy = Math.sin(a) * len;
                slashLine(ctx, -dx, -dy, dx, dy, prog, color, 4, s.env);
            });
        },
        tentacles(ctx, s, rx, ry, R, color) {
            normal(ctx);
            const k = Math.max(0, s.k);
            const count = 7;
            for (let i = 0; i < count; i++) {
                const bx = -rx * 0.85 + (i / (count - 1)) * rx * 1.7;
                const rise = clamp(k * 3 - hash(s.seed, i) * 0.6, 0, 1) * (k > 0.75 ? (1 - k) / 0.25 : 1);
                const len = ry * 1.7 * rise * (0.6 + hash(s.seed, i + 3) * 0.4);
                if (len < 6) continue;
                ctx.save();
                ctx.translate(bx, ry);
                ctx.rotate(-Math.PI / 2 + (hash(s.seed, i + 9) - 0.5) * 0.6);
                tentacle(ctx, len, R * 0.16, s.t, s.seed + i, i % 2 ? '#14532d' : '#166534', 0.92 * s.env);
                ctx.restore();
            }
        },
        thorns(ctx, s, rx, ry, R, color) {
            const k = Math.max(0, s.k);
            const g = easeOutCubic(clamp(k / 0.3, 0, 1));
            normal(ctx);
            ctx.globalAlpha = s.env;
            for (let i = 0; i < 14; i++) {
                const a = hash(s.seed, i) * TAU;
                const len = R * (0.55 + hash(s.seed, i + 20) * 0.6) * g;
                ctx.save();
                ctx.rotate(a);
                ctx.fillStyle = i % 2 ? '#7f1d1d' : '#dc2626';
                ctx.beginPath();
                ctx.moveTo(0, -R * 0.05);
                ctx.lineTo(len, 0);
                ctx.lineTo(0, R * 0.05);
                ctx.closePath();
                ctx.fill();
                ctx.restore();
            }
            lighter(ctx);
            ctx.globalAlpha = 1;
            drawGlow(ctx, 0, 0, R * 0.5, '#ef4444', s.env, true);
        },
        tornado(ctx, s, rx, ry, R, color) {
            lighter(ctx);
            ctx.strokeStyle = lighten(color, 0.5);
            ctx.lineWidth = 3;
            for (let i = 0; i < 9; i++) {
                const q = i / 8;
                const y = ry - q * ry * 2;
                const w = rx * (0.25 + q * 0.75);
                const off = Math.sin(s.t * 5 + q * 4) * rx * 0.1;
                ctx.globalAlpha = 0.55 * s.env;
                ctx.setLineDash([w * 0.6, w * 0.25]);
                ctx.lineDashOffset = -s.t * 400 * (i % 2 ? 1 : -1);
                ctx.beginPath();
                ctx.ellipse(off, y, Math.max(1, w), Math.max(1, w * 0.22), 0, 0, TAU);
                ctx.stroke();
            }
            ctx.setLineDash([]);
        },
        ice(ctx, s, rx, ry, R, color) {
            normal(ctx);
            const g = clamp(Math.max(0, s.k) / 0.3, 0, 1);
            for (let i = 0; i < 9; i++) {
                const x = -rx * 0.85 + (i / 8) * rx * 1.7;
                const hgt = ry * (0.5 + hash(s.seed, i) * 0.9) * g;
                if (hgt < 3) continue;
                const wdt = rx * 0.12;
                const grad = ctx.createLinearGradient(0, ry - hgt, 0, ry);
                grad.addColorStop(0, '#ffffff');
                grad.addColorStop(0.4, 'rgba(165, 243, 252, 0.9)');
                grad.addColorStop(1, 'rgba(14, 116, 144, 0.6)');
                ctx.globalAlpha = 0.9 * s.env;
                ctx.fillStyle = grad;
                ctx.beginPath();
                ctx.moveTo(x - wdt, ry);
                ctx.lineTo(x, ry - hgt);
                ctx.lineTo(x + wdt, ry);
                ctx.closePath();
                ctx.fill();
                ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
                ctx.lineWidth = 1;
                ctx.stroke();
            }
        },
        void(ctx, s, rx, ry, R, color) {
            normal(ctx);
            ctx.globalAlpha = 0.6 * s.env;
            ctx.fillStyle = '#020617';
            ctx.beginPath();
            ctx.ellipse(0, 0, rx, ry, 0, 0, TAU);
            ctx.fill();
            lighter(ctx);
            ctx.globalAlpha = 1;
            for (let i = 0; i < 40; i++) {
                const a = hash(s.seed, i) * TAU + s.t * 0.15;
                const d = Math.sqrt(hash(s.seed, i + 100));
                const tw = 0.5 + 0.5 * Math.sin(s.t * 5 + i);
                drawGlow(ctx, Math.cos(a) * d * rx, Math.sin(a) * d * ry, 2 + tw * 3, i % 5 ? '#e0f2fe' : '#93c5fd', 0.9 * s.env, true);
            }
            ctx.globalAlpha = 0.6 * s.env;
            ctx.strokeStyle = '#93c5fd';
            ctx.lineWidth = 2;
            for (let i = 0; i < 3; i++) {
                ctx.beginPath();
                ctx.ellipse(0, 0, rx * (0.4 + i * 0.2), Math.max(1, ry * (0.1 + i * 0.07)), s.t * (0.6 + i * 0.3), 0, TAU);
                ctx.stroke();
            }
        },
        shrine(ctx, s, rx, ry, R, color) {
            normal(ctx);
            ctx.globalAlpha = 0.45 * s.env;
            ctx.fillStyle = '#450a0a';
            ctx.beginPath();
            ctx.ellipse(0, 0, rx, ry, 0, 0, TAU);
            ctx.fill();
            MOTIFS.slashes(ctx, s, rx, ry, R, '#f87171');
        },
        sun(ctx, s, rx, ry, R, color) {
            sunBody(ctx, R * 0.55, s.t, s.env, SUN);
            MOTIFS.motes(ctx, s, rx, ry, R, '#fde047');
        },
        notes(ctx, s, rx, ry, R, color) {
            normal(ctx);
            ctx.fillStyle = '#faf5ff';
            for (let i = 0; i < 6; i++) {
                const a = s.t * 1.6 + (i * TAU) / 6;
                const x = Math.cos(a) * rx * 0.6;
                const y = Math.sin(a) * ry * 0.6;
                ctx.globalAlpha = 0.85 * s.env;
                ctx.beginPath();
                ctx.ellipse(x, y + 6, 7, 5, -0.4, 0, TAU);
                ctx.fill();
                ctx.fillRect(x + 4, y - 14, 3, 20);
            }
        },
        aura(ctx, s, rx, ry, R, color) {
            lighter(ctx);
            ctx.globalAlpha = 1;
            for (let i = 0; i < 16; i++) {
                const phase = (s.t * 1.6 + hash(s.seed, i)) % 1;
                const x = (hash(s.seed, i + 10) - 0.5) * rx * 1.6;
                const y = ry * 0.8 - phase * ry * 1.8;
                drawGlow(ctx, x, y, rx * 0.18 * (1 - phase * 0.6), color, Math.sin(phase * Math.PI) * 0.8 * s.env, true);
            }
        },
        none() {}
    };

    // ------------------------------------------------------------------
    // Style registry
    // ------------------------------------------------------------------
    const STYLES = {};
    function def(types, style) {
        types.forEach(type => { STYLES[type] = style; });
    }

    const trailOf = (points, width, color) => ({ points, width, color });
    const thinTrail = trailOf(6, (p, s) => Math.max(2, Math.min(s.w, s.h) * 0.55));
    const orbTrail = trailOf(9, (p, s) => Math.max(4, Math.min(s.w, s.h) * 0.8));
    const fireTrail = trailOf(9, (p, s) => Math.max(5, Math.min(s.w, s.h) * 0.9), () => '#fb923c');

    def(['normal', 'bullet', 'full_auto'], { draw: drawBullet, trail: thinTrail });
    def(['steal'], { draw: drawTracer, trail: trailOf(8, () => 7) });
    def(['snipe'], { draw: drawSnipe, trail: trailOf(5, (p, s) => Math.max(3, s.h)) });
    def(['light'], { draw: drawHolyOrb, trail: orbTrail });
    def(['holy_beam'], { draw: drawHolyCross, trail: orbTrail });
    def(['ice', 'elemental_shard', 'valefor_ice_mirror'], { draw: drawCrystal, trail: orbTrail });
    def(['fireball'], { draw: drawFireball, trail: fireTrail });
    def(['blue_fire'], { draw: drawBlueFire, trail: trailOf(9, (p, s) => Math.max(5, Math.min(s.w, s.h) * 0.9), () => '#38bdf8') });
    def(['hellfire'], { draw: drawHellfire, trail: trailOf(8, (p, s) => Math.max(5, Math.min(s.w, s.h) * 0.9), () => '#dc2626') });
    def(['fuga_arrow', 'cruel_sun'], { draw: drawFlameArrow, trail: fireTrail });
    def(['ra_solar_sphere'], { draw: drawSunOrb, trail: trailOf(7, (p, s) => Math.min(s.w, s.h) * 0.7, () => '#fbbf24') });
    def(['dark_magic'], { draw: drawDarkOrb, trail: orbTrail });
    def(['gravity_surge', 'gravity_orbit'], { draw: drawVortex, trail: orbTrail });
    def(['gojo_blue'], { draw: drawGojoBlue, trail: orbTrail });
    def(['gojo_red'], { draw: drawGojoRed, trail: orbTrail });
    def(['gojo_purple'], { draw: drawHollowPurple, trail: trailOf(8, (p, s) => Math.min(s.w, s.h) * 0.6) });
    def(['acid'], { draw: drawBlob, trail: orbTrail });
    def(['product'], { draw: drawCoin, trail: orbTrail });
    def(['market_crash'], { draw: drawCrashArrow, trail: trailOf(7, (p, s) => Math.min(s.w, s.h) * 0.6, () => '#ef4444') });
    def(['jackpot_star'], { draw: drawStar, trail: orbTrail });
    def(['ultimate_burst', 'arcane_orb', 'djinn_equip_spark'], { draw: drawOrb, trail: orbTrail });
    def(['anime_bolt', 'anime_storm'], { draw: drawDart, trail: thinTrail });
    def(['sinbad_djinn_storm'], { draw: drawSparkDart, trail: thinTrail });
    def(['rune_bolt'], { draw: drawRuneOrb, trail: orbTrail });
    def(['mana_siphon'], { draw: drawSiphon, trail: orbTrail });
    def(['mystic_eyes'], { draw: drawEye, trail: orbTrail });
    def(['zepar_command_note'], { draw: drawNote, trail: orbTrail });
    def(['hell_claw'], { draw: drawHellClaw, trail: trailOf(6, (p, s) => s.h * 0.8, () => '#ef4444') });
    def(['spear_throw', 'phalanx_spear'], { draw: drawGoldSpear, trail: thinTrail });
    def(['gae_bolg_throw'], { draw: drawRedSpear, trail: trailOf(7, () => 6, () => '#ef4444') });
    def(['gae_bolg_pickup'], { draw: drawRedSpearPickup });
    def(['blade_volley', 'weapon_storm'], { draw: drawSword, trail: thinTrail });
    def(['gate_sword'], { draw: drawGateSword, trail: trailOf(6, () => 5, () => '#facc15') });
    def(['shadow_knife'], { draw: drawKnife, trail: thinTrail });
    def(['enkidu_chain'], { draw: drawChain });
    def(['tentacle_lash'], { draw: drawTentacleShot });
    def(['killua_lightning'], { draw: drawLightningBox });
    def(['killua_yoyo'], { draw: drawYoyo, trail: orbTrail });
    def(['adaptation_wheel'], { draw: drawWheel });
    def(['broker_syringe'], { draw: drawSyringeUnderlay, trail: trailOf(6, () => 6, () => '#22c55e') });
    def(['hakoware_marker', 'hakoware_bankruptcy'], { draw: drawSpriteUnderlay });
    def(['obelisk_fist_of_fate', 'obelisk_stone_burst', 'ra_phoenix_mode'], { draw: drawGodUnderlay });

    def(['excalibur_beam'], { draw: drawExcalibur, fade: [0.12, 0.35] });
    def(['ea_beam'], { draw: drawEaBeam, fade: [0.12, 0.35] });
    def(['invisible_air'], { draw: drawInvisibleAir, fade: [0.1, 0.4] });
    def(['amon_flame'], { draw: drawFlameBeam, fade: [0.1, 0.35] });
    def(['baal_bararaq'], { draw: drawLightningBeam, fade: [0.1, 0.35] });
    def(['anime_beam'], { draw: drawBeam, fade: [0.1, 0.35] });
    def(['deadeye_beam'], { draw: drawLaser, fade: [0.05, 0.5] });
    def(['hazard_line'], { draw: drawHazardLine, fade: [0.05, 0.4] });
    def(['slifer_lightning_column', 'slifer_thunder_force'], { draw: drawLightningColumn, fade: [0.05, 0.4] });
    def(['map_hazard'], { draw: drawMapHazard, fade: [0.08, 0.4] });

    def(['nova'], { draw: drawNova, fade: [0.05, 0.4] });
    def(['explosion'], { draw: drawExplosion });
    def(['divine_sanctuary'], { draw: drawSanctuary });
    def(['elemental_cataclysm'], { draw: drawCataclysm });
    def(['ultimate_shockwave'], { draw: drawShockwave, fade: [0, 0] });
    def(['earthbreaker'], { draw: drawEarthbreaker, fade: [0.08, 0.25] });
    def(['grave_legion'], { draw: drawGraveLegion });
    def(['death_mark'], { draw: drawDeathMark, fade: [0, 0.35] });
    def(['smoke_bomb'], { draw: drawSmoke, fade: [0.1, 0.45] });
    def(['chemical_flood'], { draw: drawToxicCloud, fade: [0.1, 0.3] });
    def(['minefield_blast'], { draw: drawMine, fade: [0, 0.05] });
    def(['roulette_wheel'], { draw: drawRoulette, fade: [0.08, 0.1] });
    def(['gambler_true_jackpot'], { draw: drawJackpotBurst });
    def(['aegis_nova'], { draw: drawAegis });
    def(['singularity'], { draw: drawSingularity });
    def(['mirror_force'], { draw: drawMirrorForce, fade: [0.1, 0.25] });
    def(['exodia'], { draw: drawExodia, fade: [0.1, 0.4] });
    def(['flash'], { draw: drawFlash, fade: [0, 0] });
    def(['dash_trail'], { draw: drawDashTrail, fade: [0, 0] });
    def(['level_up'], { draw: drawLevelUp, fade: [0, 0] });
    def(['obelisk_ground_shatter'], { draw: drawGroundShatter });
    def(['force_push'], { draw: drawForcePush, fade: [0.05, 0.3] });
    def(['delayed_strike_warning'], { draw: drawWarning, fade: [0, 0] });
    def(['army_rally', 'trap_hidden_placeholder'], { draw: () => true });

    def(['anime_field', 'grand_magecraft', 'army_standard', 'twelve_labors'], { draw: field('motes') });
    def(['anime_giant_fist'], { draw: field('fist', { sigil: false }) });
    def(['dark_ritual'], { draw: field('tentacles', { points: 5, step: 2 }) });
    def(['sea_monster'], { draw: field('tentacles', { points: 7, step: 3 }) });
    def(['gae_bolg_curse'], { draw: field('thorns', { color: '#ef4444' }) });
    def(['tsubame_gaeshi'], { draw: field('swallow', { sigil: false, color: '#bfdbfe' }) });
    def(['malevolent_shrine'], { draw: field('shrine', { sigil: false, color: '#ef4444' }) });
    def(['unlimited_void'], { draw: field('void', { sigil: false, color: '#60a5fa' }) });
    def(['valefor_frost_prison'], { draw: field('ice', { color: '#67e8f9' }) });
    def(['focalor_tornado'], { draw: field('tornado', { sigil: false, color: '#86efac' }) });
    def(['zepar_domination'], { draw: field('notes', { color: '#c084fc' }) });
    def(['god_hand'], { draw: field('aura', { color: '#ef4444', sigil: false }) });
    def(['amon_inferno', 'the_one_sun'], { draw: field('sun', { sigil: false, color: '#fb923c' }) });

    // Melee swings are drawn as lingering particles at spawn time (see MELEE below),
    // so the hitbox itself draws nothing.
    const MELEE = {
        claw: { kind: 'claw' },
        heavy_swing: { kind: 'arc', thickness: 22, color: '#f59e0b', dust: true, shake: 2 },
        stab: { kind: 'thrust', color: '#e2e8f0' },
        swipe: { kind: 'arc', thickness: 12, color: '#c084fc' },
        punch: { kind: 'punch', color: '#e2e8f0' },
        spear_thrust: { kind: 'thrust', color: '#fde047' },
        lancer_thrust: { kind: 'thrust', color: '#f87171' },
        knuckle_punch: { kind: 'punch' },
        anime_slash: { kind: 'arc' },
        sukuna_slash: { kind: 'multi', count: 3, color: '#fca5a5' },
        shrine_cut: { kind: 'multi', count: 4, color: '#fca5a5' },
        flame_sword: { kind: 'arc', embers: '#fb923c' },
        sun_slash: { kind: 'arc', embers: '#fde047', thickness: 24 },
        rider_dagger: { kind: 'thrust' },
        rule_breaker: { kind: 'thrust', color: '#f472b6' },
        shadow_clone: { kind: 'arc' },
        katana_slash: { kind: 'arc', thickness: 9, tail: 1.0 },
        counter_cut: { kind: 'multi', count: 2 },
        cursed_blade: { kind: 'arc', thickness: 20, color: '#94a3b8' },
        axe_smash: { kind: 'arc', thickness: 26, dust: true, shake: 3, start: -2.2, end: 1.2 },
        leap_slam: { kind: 'slam' },
        chariot_charge: { kind: 'charge' },
        bellerophon_charge: { kind: 'charge' },
        sinbad_sword: { kind: 'arc' },
        baal_lightning_sword: { kind: 'arc', bolts: true },
        focalor_wind_blade: { kind: 'arc', wind: true },
        sword_of_extermination: { kind: 'arc', thickness: 26, color: '#f8fafc' },
        lightsaber_swing: { kind: 'arc', thickness: 10, core: true, color: '#ef4444' }
    };

    const flyingSlash = (ctx, p, s) => {
        if (!s.moving) return true;
        const len = Math.max(s.w, s.h);
        ctx.rotate(s.ang);
        lighter(ctx);
        drawGlow(ctx, 0, 0, len * 0.8, s.color, 0.5 * s.env);
        ctx.globalAlpha = s.env;
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, len * 0.35, s.h * 0.55, 0, -Math.PI / 2, Math.PI / 2);
        ctx.ellipse(-len * 0.12, 0, len * 0.25, s.h * 0.45, 0, Math.PI / 2, -Math.PI / 2, true);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(0, 0, len * 0.35, s.h * 0.55, 0, -Math.PI / 2, Math.PI / 2);
        ctx.stroke();
        return true;
    };
    Object.keys(MELEE).forEach(type => {
        if (!STYLES[type]) STYLES[type] = { draw: flyingSlash, trail: thinTrail };
    });

    // ------------------------------------------------------------------
    // Spawn effects
    // ------------------------------------------------------------------
    function spawnMelee(p, cfg, fx, game, dir) {
        const w = p.width;
        const h = p.height;
        const color = cfg.color || p.color || '#ffffff';
        const backX = dir === 1 ? p.x : p.x + w;
        const frontX = dir === 1 ? p.x + w : p.x;
        const cy = p.y + h / 2;
        const thickness = cfg.thickness || clamp(h * 0.16, 8, 26);

        const arc = () => fx.arc(backX, cy, {
            rx: w * 0.95,
            ry: h * 0.62,
            start: cfg.start !== undefined ? cfg.start : -1.9,
            end: cfg.end !== undefined ? cfg.end : 1.45,
            dir,
            thickness,
            color,
            life: cfg.life || 0.24,
            tail: cfg.tail || 0.85,
            core: cfg.core
        });

        switch (cfg.kind) {
            case 'arc':
                arc();
                break;
            case 'thrust': {
                fx.streak(backX, cy, frontX + dir * 12, cy, color, Math.max(6, h * 0.55), 0.2);
                fx.streak(backX, cy, frontX + dir * 16, cy, '#ffffff', Math.max(2, h * 0.18), 0.16);
                for (let i = 0; i < 3; i++) {
                    const oy = cy + (i - 1) * Math.max(14, h * 1.1);
                    fx.streak(backX + dir * w * 0.2, oy, frontX - dir * w * 0.1, oy, color, 2, 0.18);
                }
                fx.glow(frontX, cy, Math.max(16, h * 1.6), color, 0.14, { hot: true });
                fx.sparks(frontX, cy, color, 4, { angle: dir === 1 ? 0 : Math.PI, spread: 0.8, speedMin: 200, speedMax: 420, gravity: 0 });
                break;
            }
            case 'punch': {
                fx.ring(frontX, cy, 4, Math.max(26, h * 0.8), '#ffffff', 0.2, { width: 3 });
                fx.star(frontX, cy, Math.max(28, h), color, 0.14, 8);
                for (let i = 0; i < 4; i++) {
                    const oy = cy + (i - 1.5) * 10;
                    fx.streak(frontX - dir * (w + 24), oy, frontX - dir * 6, oy, color, 2, 0.15);
                }
                break;
            }
            case 'claw': {
                for (let i = 0; i < 3; i++) {
                    const off = (i - 1) * w * 0.3;
                    const x1 = p.x + w / 2 + off - dir * w * 0.35;
                    const x2 = p.x + w / 2 + off + dir * w * 0.35;
                    fx.streak(x1, p.y + h * 0.08, x2, p.y + h * 0.92, '#ef4444', 7, 0.24);
                    fx.streak(x1, p.y + h * 0.08, x2, p.y + h * 0.92, '#fee2e2', 2.5, 0.2);
                }
                break;
            }
            case 'multi': {
                const count = cfg.count || 3;
                const cx = p.x + w / 2;
                const len = Math.max(w, h) * 0.62;
                for (let i = 0; i < count; i++) {
                    const a = (i / count) * Math.PI + (Math.random() - 0.5) * 0.5 + dir * 0.3;
                    const dx = Math.cos(a) * len;
                    const dy = Math.sin(a) * len;
                    fx.streak(cx - dx, cy - dy, cx + dx, cy + dy, color, 6, 0.2 + i * 0.03);
                    fx.streak(cx - dx, cy - dy, cx + dx, cy + dy, '#ffffff', 2, 0.16 + i * 0.03);
                }
                break;
            }
            case 'slam': {
                arc();
                const floorY = game ? game.floorY : p.y + h;
                const groundY = Math.min(floorY, p.y + h);
                fx.landing(p.x + w / 2, groundY, w, 1.2);
                fx.debris(p.x + w / 2, groundY, '#57534e', 8, { floorY });
                fx.addShake(5);
                break;
            }
            case 'charge': {
                arc();
                fx.ring(frontX, cy, 10, Math.max(w, h) * 0.9, color, 0.35, { width: 6 });
                for (let i = 0; i < 6; i++) {
                    const oy = p.y + (i / 5) * h;
                    fx.streak(backX - dir * w * 0.8, oy, frontX, oy, i % 2 ? '#ffffff' : color, 3, 0.22);
                }
                fx.addShake(4);
                break;
            }
            default:
                break;
        }

        if (cfg.dust && game && p.y + h >= game.floorY - 30) {
            fx.dust(frontX, Math.min(game.floorY, p.y + h), 4, { dir, speedMin: 60, speedMax: 180 });
        }
        if (cfg.embers) fx.embers(p.x + w / 2, cy, cfg.embers, 8, { spreadX: w * 0.4, spreadY: h * 0.3 });
        if (cfg.bolts) {
            for (let i = 0; i < 2; i++) {
                fx.lightning(backX, cy, frontX, p.y + Math.random() * h, '#bae6fd', { life: 0.12, width: 2, jitter: 14, branches: 1 });
            }
        }
        if (cfg.wind) {
            for (let i = 0; i < 4; i++) {
                const oy = p.y + Math.random() * h;
                fx.streak(backX, oy, frontX + dir * 40, oy, '#bbf7d0', 2, 0.28);
            }
        }
        if (cfg.shake) fx.addShake(cfg.shake);
    }

    const SPAWN = {
        explosion(p, fx, game) {
            fx.explosion(p.x + p.width / 2, p.y + p.height / 2, 55, '#fb923c', { floorY: game.floorY });
        },
        level_up(p, fx) {
            const cx = p.x + p.width / 2;
            fx.ring(cx, p.y + p.height, 10, 70, '#a3e635', 0.45, { squash: 0.3, width: 4 });
            fx.embers(cx, p.y + p.height * 0.6, '#bef264', 12, { spreadX: p.width * 0.5, spreadY: p.height * 0.4, vy: -120 });
            fx.text(cx, p.y - 30, 'LEVEL UP!', '#bef264', { size: 22, vy: -70, life: 1 });
        },
        nova(p, fx) {
            const cx = p.x + p.width / 2;
            const cy = p.y + p.height / 2;
            fx.ring(cx, cy, 20, p.width * 0.55, '#e9d5ff', 0.35, { width: 6 });
            fx.screenFlash('#c084fc', 0.12, 5);
            fx.addShake(4);
        },
        exodia(p, fx) {
            fx.screenFlash('#fde047', 0.75, 1.4);
            fx.addShake(18);
            fx.banner('OBLITERATE!', { size: 120, duration: 1.8, color: '#fef08a', color2: '#f59e0b' });
        },
        flash(p, fx) {
            fx.screenFlash('#ef4444', 0.3, 4);
        },
        snipe(p, fx) {
            fx.addShake(p.critical || p.instantKill ? 7 : 3);
        },
        deadeye_beam(p, fx) {
            fx.screenFlash('#fb7185', 0.25, 4);
            fx.addShake(9);
        },
        excalibur_beam(p, fx) {
            fx.screenFlash('#fde047', 0.35, 2.5);
            fx.addShake(12);
        },
        ea_beam(p, fx) {
            fx.screenFlash('#f87171', 0.35, 2.5);
            fx.addShake(13);
        },
        amon_flame(p, fx) { fx.addShake(5); },
        invisible_air(p, fx) { fx.addShake(3); },
        baal_bararaq(p, fx) {
            fx.screenFlash('#bae6fd', 0.25, 4);
            fx.addShake(8);
        },
        gate_sword(p, fx) {
            const cx = p.x + p.width / 2;
            const cy = p.y + p.height / 2;
            fx.ring(cx, cy, 4, 26, '#facc15', 0.35, { squashX: 0.35, width: 3 });
            fx.glow(cx, cy, 30, '#facc15', 0.3, { size2: 6 });
        },
        mirror_force(p, fx) {
            const cx = p.x + p.width / 2;
            const cy = p.y + p.height / 2;
            fx.ring(cx, cy, 10, 90, '#fde047', 0.4, { squashX: 0.5, width: 4 });
            fx.embers(cx, cy, '#fde68a', 8, { spreadX: p.width * 0.4, spreadY: p.height * 0.4 });
        },
        divine_sanctuary(p, fx) {
            const cx = p.x + p.width / 2;
            const cy = p.y + p.height / 2;
            fx.ring(cx, cy, 20, p.width * 0.6, '#fef3c7', 0.5, { width: 6 });
            fx.screenFlash('#fef3c7', 0.2, 3);
        },
        singularity(p, fx) {
            const cx = p.x + p.width / 2;
            const cy = p.y + p.height / 2;
            fx.ring(cx, cy, p.width * 0.75, 10, '#e9d5ff', 0.45, { width: 5 });
            fx.addShake(6);
        },
        earthbreaker(p, fx, game) {
            const cx = p.x + p.width / 2;
            fx.debris(cx, game.floorY, '#78350f', 12, { floorY: game.floorY });
            fx.dust(cx, game.floorY, 8, { speedMin: 80, speedMax: 260 });
            fx.addShake(8);
        },
        obelisk_fist_of_fate(p, fx) {
            fx.ring(p.x + p.width / 2, p.y + p.height / 2, 30, 260, '#93c5fd', 0.5, { width: 8 });
            fx.screenFlash('#3b82f6', 0.25, 3);
            fx.addShake(14);
        },
        obelisk_stone_burst(p, fx) { fx.addShake(5); },
        slifer_lightning_column(p, fx, game) {
            const cx = p.x + p.width / 2;
            const bottom = p.y + p.height;
            fx.sparks(cx, bottom, '#fca5a5', 10, { angle: -Math.PI / 2, spread: 2.6, speedMin: 200, speedMax: 520 });
            fx.ring(cx, bottom, 6, 60, '#fecaca', 0.3, { squash: 0.3, width: 3 });
            fx.addShake(3);
        },
        map_hazard(p, fx, game) {
            const cx = p.x + p.width / 2;
            const fromTop = (p.knockback || 0) >= 0;
            const y = fromTop ? p.y + p.height : game.floorY;
            fx.ring(cx, y, 8, p.width * 1.8, p.color || '#ffffff', 0.4, { squash: 0.3, width: 5 });
            fx.sparks(cx, y, p.color || '#ffffff', 14, { angle: -Math.PI / 2, spread: 2.6, speedMin: 200, speedMax: 600 });
            if (!fromTop) fx.debris(cx, game.floorY, '#7c2d12', 8, { floorY: game.floorY });
            fx.addShake(6);
        },
        hazard_line(p, fx) {
            fx.screenFlash('#f472b6', 0.15, 4);
            fx.addShake(5);
        },
        smoke_bomb(p, fx) {
            fx.smoke(p.x + p.width / 2, p.y + p.height / 2, 12, { color: 'rgb(100, 116, 139)', sizeMin: 20, sizeMax: 40, spreadX: p.width * 0.4, spreadY: p.height * 0.35, alpha: 0.6 });
        },
        death_mark(p, fx) {
            const cx = p.x + p.width / 2;
            const cy = p.y + p.height / 2;
            fx.glow(cx, cy, 90, '#b91c1c', 0.25, { size2: 20 });
            fx.addShake(6);
        },
        chemical_flood(p, fx) {
            fx.smoke(p.x + p.width / 2, p.y + p.height / 2, 8, { color: 'rgb(22, 101, 52)', sizeMin: 22, sizeMax: 40, spreadX: p.width * 0.35, spreadY: p.height * 0.3, alpha: 0.5 });
        },
        roulette_wheel(p, fx) {
            fx.embers(p.x + p.width / 2, p.y + p.height / 2, '#fde68a', 14, { spreadX: p.width * 0.45, spreadY: p.height * 0.45 });
        },
        gambler_true_jackpot(p, fx) {
            fx.screenFlash('#fde047', 0.3, 2.5);
            fx.ring(p.x + p.width / 2, p.y + p.height / 2, 20, 260, '#fde047', 0.6, { width: 8 });
            fx.addShake(10);
        },
        aegis_nova(p, fx) {
            fx.ring(p.x + p.width / 2, p.y + p.height / 2, 30, p.width * 0.7, '#e0f2fe', 0.45, { width: 6 });
            fx.addShake(6);
        },
        elemental_cataclysm(p, fx) {
            fx.screenFlash('#c4b5fd', 0.18, 3);
            fx.addShake(8);
        },
        grave_legion(p, fx) {
            fx.summon(p.x + p.width / 2, p.y + p.height * 0.8, p.width * 0.6, '#a3e635');
        },
        army_rally(p, fx, game, owner) {
            if (owner) fx.summon(owner.x + owner.width / 2, owner.y + owner.height, 220, '#f59e0b');
            fx.addShake(5);
        },
        anime_giant_fist(p, fx) { fx.addShake(4); },
        trap(p, fx) {
            fx.dust(p.x + p.width / 2, p.y + p.height, 3, { speedMin: 20, speedMax: 60, alpha: 0.35 });
        },
        minefield_blast(p, fx) {
            fx.glow(p.x + p.width / 2, p.y + p.height / 2, 30, '#ef4444', 0.25, { size2: 6 });
        }
    };

    // Ambient particle emitters: [kind, particles per second, colour override].
    const EMIT = {
        fireball: ['embers', 26, '#fb923c'],
        blue_fire: ['embers', 22, '#38bdf8'],
        hellfire: ['embers', 22, '#ef4444'],
        fuga_arrow: ['embers', 34, '#fb923c'],
        cruel_sun: ['embers', 24, '#fde047'],
        ra_solar_sphere: ['embers', 24, '#fde047'],
        the_one_sun: ['embersArea', 26, '#fde047'],
        amon_inferno: ['embersArea', 30, '#fb923c'],
        amon_flame: ['beamSparks', 40, '#fb923c'],
        excalibur_beam: ['beamSparks', 60, '#fde047'],
        ea_beam: ['beamSparks', 60, '#f87171'],
        invisible_air: ['beamSparks', 30, '#e0f2fe'],
        baal_bararaq: ['beamSparks', 40, '#bae6fd'],
        anime_beam: ['beamSparks', 30, null],
        deadeye_beam: ['beamSparks', 50, '#fb7185'],
        ice: ['frost', 20, '#a5f3fc'],
        elemental_shard: ['frost', 10, '#a5f3fc'],
        valefor_ice_mirror: ['frost', 14, '#a5f3fc'],
        acid: ['drip', 14, '#4ade80'],
        chemical_flood: ['motes', 14, '#86efac'],
        smoke_bomb: ['smokeArea', 10, 'rgb(100, 116, 139)'],
        singularity: ['inward', 50, '#e9d5ff'],
        gravity_surge: ['inward', 16, '#d8b4fe'],
        gojo_blue: ['inward', 30, '#93c5fd'],
        earthbreaker: ['debris', 22, '#92400e'],
        obelisk_ground_shatter: ['debrisArea', 20, '#60a5fa'],
        slifer_lightning_column: ['floorSparks', 40, '#fca5a5'],
        map_hazard: ['hazard', 30, null],
        nova: ['innerBolt', 14, '#e9d5ff'],
        divine_sanctuary: ['motes', 24, '#fde68a'],
        grave_legion: ['motes', 18, '#bef264'],
        elemental_cataclysm: ['motes', 26, '#c4b5fd'],
        god_hand: ['motes', 24, '#f87171'],
        roulette_wheel: ['rim', 10, '#fde68a'],
        light: ['sparkle', 14, '#fef9c3'],
        holy_beam: ['sparkle', 8, '#fef3c7'],
        jackpot_star: ['sparkle', 6, null],
        steal: ['sparkle', 18, '#93c5fd'],
        killua_lightning: ['sparkle', 20, '#bae6fd'],
        dark_magic: ['sparkle', 16, '#d8b4fe'],
        product: ['sparkle', 8, '#fde68a'],
        mirror_force: ['sparkle', 10, '#fde68a'],
        aegis_nova: ['motes', 16, '#bae6fd'],
        force_choke: ['choke', 18, '#f87171'],
        spear_throw: ['glint', 3, '#fef9c3'],
        gae_bolg_pickup: ['glint', 3, '#fecaca'],
        sea_monster: ['motes', 16, '#86efac'],
        dark_ritual: ['motes', 12, '#86efac'],
        malevolent_shrine: ['sparkle', 20, '#fca5a5'],
        unlimited_void: ['sparkle', 14, '#bfdbfe'],
        focalor_tornado: ['inward', 20, '#bbf7d0'],
        valefor_frost_prison: ['frost', 20, '#a5f3fc'],
        gojo_purple: ['sparkle', 26, '#f0abfc']
    };

    function emitOne(kind, p, fx, color, game) {
        const w = p.width;
        const h = p.height;
        const cx = p.x + w / 2;
        const cy = p.y + h / 2;
        const c = vivid(color || p.color || '#ffffff');
        switch (kind) {
            case 'embers':
                fx.embers(cx, cy, c, 1, { spreadX: w * 0.25, spreadY: h * 0.25, vx: -p.vx * 12, vy: -p.vy * 12 - 20, sizeMin: 2, sizeMax: 5, lifeMin: 0.2, lifeMax: 0.5 });
                break;
            case 'embersArea':
                fx.embers(cx, cy, c, 1, { spreadX: w * 0.45, spreadY: h * 0.4, vy: -60, sizeMin: 3, sizeMax: 7 });
                break;
            case 'beamSparks': {
                const dir = p.drawDirection || p.fxDir || 1;
                fx.spawn({
                    kind: 'spark',
                    x: p.x + Math.random() * w,
                    y: p.y + h * (0.2 + Math.random() * 0.6),
                    vx: dir * rand(400, 900),
                    vy: rand(-120, 120),
                    drag: 2,
                    gravity: 0,
                    life: rand(0.15, 0.35),
                    size: rand(1.5, 3),
                    color: c,
                    stretch: 0.04,
                    additive: true
                });
                break;
            }
            case 'frost':
                fx.spawn({ kind: 'glow', x: cx + rand(-6, 6), y: cy + rand(-6, 6), vx: -p.vx * 6 + rand(-30, 30), vy: rand(-30, 30), drag: 3, size: rand(2, 4), size2: 0.5, life: rand(0.3, 0.6), color: c, hot: true, additive: true });
                break;
            case 'drip':
                fx.spawn({ kind: 'glow', x: cx + rand(-w * 0.3, w * 0.3), y: cy + h * 0.3, vx: p.vx * 4, vy: 30, gravity: 900, size: rand(2.5, 4.5), size2: 2, life: 0.5, color: c, additive: true, floorY: game.floorY });
                break;
            case 'smokeArea':
                fx.smoke(cx, cy, 1, { spreadX: w * 0.4, spreadY: h * 0.35, color: color || 'rgb(100, 116, 139)', sizeMin: 18, sizeMax: 34, alpha: 0.35 });
                break;
            case 'inward': {
                const R = Math.max(w, h) * 0.75;
                const a = Math.random() * TAU;
                fx.spawn({ kind: 'spark', x: cx + Math.cos(a) * R, y: cy + Math.sin(a) * R, vx: -Math.cos(a) * R * 2.5, vy: -Math.sin(a) * R * 2.5, drag: 0, gravity: 0, life: 0.36, size: rand(1.5, 3), color: c, stretch: 0.05, additive: true });
                break;
            }
            case 'debris':
                fx.debris(cx + rand(-w * 0.4, w * 0.4), p.y + h, color || '#92400e', 1, { floorY: game.floorY, speedMin: 120, speedMax: 320 });
                if (Math.random() < 0.4) fx.dust(cx + rand(-w * 0.4, w * 0.4), Math.min(game.floorY, p.y + h), 1, { speedMin: 30, speedMax: 90 });
                break;
            case 'debrisArea':
                fx.debris(p.x + Math.random() * w, p.y + h, c, 1, { floorY: game.floorY, additive: true, speedMin: 120, speedMax: 340 });
                break;
            case 'floorSparks':
                fx.sparks(cx, p.y + h, c, 1, { angle: -Math.PI / 2, spread: 2.4, speedMin: 150, speedMax: 450 });
                break;
            case 'hazard': {
                const fromTop = (p.knockback || 0) >= 0;
                if (fromTop) fx.sparks(cx, p.y + h, c, 1, { angle: -Math.PI / 2, spread: 2.4, speedMin: 150, speedMax: 450 });
                else fx.embers(cx, p.y + h * 0.6, c, 1, { spreadX: w * 0.4, spreadY: h * 0.4, vy: -160, sizeMin: 3, sizeMax: 7 });
                break;
            }
            case 'innerBolt': {
                const R = Math.min(w, h) * 0.45;
                const a = Math.random() * TAU;
                fx.lightning(cx, cy, cx + Math.cos(a) * R, cy + Math.sin(a) * R, c, { life: 0.08, width: 2, jitter: 10, branches: 1 });
                break;
            }
            case 'motes':
                fx.spawn({ kind: 'glow', x: cx + rand(-w * 0.4, w * 0.4), y: cy + rand(-h * 0.1, h * 0.4), vx: rand(-15, 15), vy: rand(-140, -60), drag: 0.5, size: rand(2.5, 5), size2: 1, life: rand(0.5, 0.9), color: c, hot: true, additive: true });
                break;
            case 'rim': {
                const R = Math.min(w, h) * 0.5;
                const a = Math.random() * TAU;
                fx.spawn({ kind: 'glow', x: cx + Math.cos(a) * R, y: cy + Math.sin(a) * R, vx: Math.cos(a) * 60, vy: Math.sin(a) * 60, drag: 2, size: rand(2, 4), size2: 0.5, life: 0.4, color: c, hot: true, additive: true });
                break;
            }
            case 'sparkle':
                fx.spawn({ kind: 'glow', x: cx + rand(-w * 0.5, w * 0.5), y: cy + rand(-h * 0.5, h * 0.5), vx: -p.vx * 4, vy: -p.vy * 4 + rand(-20, 20), drag: 2, size: rand(2, 4), size2: 0.5, life: rand(0.25, 0.5), color: c, hot: true, flicker: true, additive: true });
                break;
            case 'choke': {
                const a = Math.random() * TAU;
                const R = Math.max(w, h) * 0.35;
                fx.spawn({ kind: 'spark', x: cx + Math.cos(a) * R, y: cy + Math.sin(a) * R * 0.8, vx: -Math.sin(a) * 160, vy: Math.cos(a) * 160, drag: 3, gravity: 0, life: 0.3, size: 2, color: c, stretch: 0.05, additive: true });
                break;
            }
            case 'glint':
                if (p.isPickup || p.stopped) fx.star(cx + rand(-12, 12), cy + rand(-20, 6), 16, c, 0.25, 4);
                break;
            default:
                break;
        }
    }

    // ------------------------------------------------------------------
    // Trails
    // ------------------------------------------------------------------
    function recordTrail(p, cx, cy, maxPoints) {
        let tr = p._fxTrail;
        if (!tr) tr = p._fxTrail = [];
        const n = tr.length;
        if (n >= 2) {
            const lx = tr[n - 2];
            const ly = tr[n - 1];
            if (Math.abs(lx - cx) > 400 || Math.abs(ly - cy) > 400) tr.length = 0;
            else if (lx === cx && ly === cy) return tr;
        }
        tr.push(cx, cy);
        while (tr.length > maxPoints * 2) tr.splice(0, 2);
        return tr;
    }

    function drawTrail(ctx, tr, color, width, alpha) {
        const n = tr.length / 2;
        if (n < 2 || alpha <= 0) return;
        ctx.save();
        lighter(ctx);
        ctx.lineCap = 'round';
        ctx.strokeStyle = color;
        for (let i = 1; i < n; i++) {
            const k = i / (n - 1);
            ctx.globalAlpha = alpha * k * 0.65;
            ctx.lineWidth = Math.max(1, width * k);
            ctx.beginPath();
            ctx.moveTo(tr[(i - 1) * 2], tr[(i - 1) * 2 + 1]);
            ctx.lineTo(tr[i * 2], tr[i * 2 + 1]);
            ctx.stroke();
        }
        ctx.globalAlpha = alpha * 0.7;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(1, width * 0.3);
        const start = Math.max(0, n - 4);
        ctx.beginPath();
        ctx.moveTo(tr[start * 2], tr[start * 2 + 1]);
        for (let i = start + 1; i < n; i++) ctx.lineTo(tr[i * 2], tr[i * 2 + 1]);
        ctx.stroke();
        ctx.restore();
    }

    // ------------------------------------------------------------------
    // Public API
    // ------------------------------------------------------------------
    function ownerOf(p, game) {
        if (!game) return null;
        const tag = p.owner === 'p1' || p.owner === 'p2' ? p.owner : p.ownerTag;
        if (tag === 'p1') return game.player1;
        if (tag === 'p2') return game.player2;
        return null;
    }

    function wrapMonsterDraw(p) {
        if (!Object.prototype.hasOwnProperty.call(p, 'draw') || p._fxWrapped) return;
        const original = p.draw;
        p._fxWrapped = true;
        p.draw = function (ctx) {
            const w = this.width;
            const h = this.height;
            const cx = this.x + w / 2;
            const t = FX.now - (this._fxBorn || 0);
            const color = vivid(this.color || '#a78bfa');
            ctx.save();
            lighter(ctx);
            drawGlow(ctx, cx, this.y + h * 0.5, Math.max(w, h) * 0.75, color, 0.35 + 0.1 * Math.sin(t * 4));
            if (this.type !== 'egyptian_god_summon') {
                ctx.globalAlpha = 0.55;
                ctx.strokeStyle = color;
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.ellipse(cx, this.y + h + 4, w * 0.7, w * 0.16, 0, 0, TAU);
                ctx.stroke();
            }
            ctx.restore();
            original.call(this, ctx);
        };
    }

    function onSpawn(p, game) {
        if (!p || p._fxInit) return;
        p._fxInit = true;
        p._fxBorn = FX.now;
        p._fxSeed = Math.random() * 1000;
        p._fxDuration0 = typeof p.duration === 'number' ? p.duration : 0;
        p._fxWorldW = game ? game.width : 0;
        p._fxWorldH = game ? game.height : 0;
        p._fxFloorY = game ? game.floorY : 0;

        const owner = ownerOf(p, game);
        const moving = Math.abs(p.vx || 0) + Math.abs(p.vy || 0) > 0.5;
        p.fxDir = p.drawDirection || (p.vx ? Math.sign(p.vx) : (owner ? owner.facingDirection || 1 : 1));

        if (owner && (p.type === 'deadeye_beam' || STYLES[p.type] && STYLES[p.type].draw === drawBeam)) {
            p._fxOriginX = owner.x + owner.width / 2 - (p.x + p.width / 2);
        }
        if (p.type === 'dash_trail' && owner) {
            p._fxImage = owner.image;
            p._fxFlip = FX.spriteNeedsFlip(owner);
            // The trail already shows a silhouette; the character's own dash detection skips its ghost.
            owner._fxDashTrailAt = FX.now;
        }
        if (p.isMonster) wrapMonsterDraw(p);

        const fx = game && game.fx;
        if (!fx) return;

        if (p.isMonster) {
            const color = p.color || '#a78bfa';
            fx.summon(p.x + p.width / 2, p.y + p.height, Math.max(80, p.width), color);
            if (p.type === 'egyptian_god_summon') {
                fx.screenFlash(color, 0.35, 2);
                fx.addShake(12);
            }
        }

        const cx = p.x + p.width / 2;
        const cy = p.y + p.height / 2;
        const nearOwner = owner
            && Math.abs(cx - (owner.x + owner.width / 2)) < owner.width + 240
            && Math.abs(cy - (owner.y + owner.height / 2)) < owner.height;
        const isAttack = p.owner === 'p1' || p.owner === 'p2';

        if (nearOwner && isAttack && owner.fxCast && p.type !== 'dash_trail') {
            owner.fxCast(p.fxDir, p.damage >= 25 ? 1 : 0.6);
        }

        const melee = MELEE[p.type];
        if (melee && !moving) {
            spawnMelee(p, melee, fx, game, p.fxDir);
        } else if (moving && nearOwner && isAttack && Math.max(p.width, p.height) < 140) {
            const color = p.color || '#ffffff';
            const angle = Math.atan2(p.vy || 0, p.vx || 0);
            fx.glow(cx, cy, Math.max(14, Math.min(p.width, p.height) * 1.5), color, 0.12, { hot: true, size2: 4 });
            fx.sparks(cx, cy, color, 3, { angle, spread: 0.9, speedMin: 120, speedMax: 320, gravity: 0, lifeMax: 0.22 });
        }

        const spawn = SPAWN[p.type];
        if (spawn) spawn(p, fx, game, owner);
    }

    function draw(p, ctx) {
        const style = STYLES[p.type];
        if (!style) return false;

        const w = p.width || 20;
        const h = p.height || 20;
        const cx = p.x + w / 2;
        const cy = p.y + h / 2;
        const t = p._fxBorn !== undefined ? Math.max(0, FX.now - p._fxBorn) : (p.timer || 0);
        const k = p._fxDuration0 > 0 && typeof p.duration === 'number' ? clamp(1 - p.duration / p._fxDuration0, 0, 1) : -1;
        const moving = Math.abs(p.vx || 0) + Math.abs(p.vy || 0) > 0.5;

        let env = clamp(t / 0.06, 0, 1);
        if (k >= 0 && p._fxDuration0 < 2000) {
            const fade = style.fade || (moving ? [0, 0.2] : [0.12, 0.35]);
            if (fade[0] > 0 && k < fade[0]) env = Math.min(env, k / fade[0]);
            if (fade[1] > 0 && k > 1 - fade[1]) env = Math.min(env, (1 - k) / fade[1]);
            if (fade[0] > 0) env = Math.max(env, k < fade[0] ? 0.25 : env);
        }

        const dir = p.drawDirection || (p.vx ? (p.vx < 0 ? -1 : 1) : (p.fxDir || 1));
        const s = {
            w,
            h,
            t,
            k,
            env: clamp(env, 0, 1),
            moving,
            cx,
            cy,
            dir,
            ang: moving ? Math.atan2(p.vy || 0, p.vx || 0) : (dir === -1 ? Math.PI : 0),
            color: vivid(style.color || p.color || '#ffffff'),
            seed: p._fxSeed || 1
        };

        ctx.save();
        if (style.trail && moving) {
            const tr = recordTrail(p, cx, cy, style.trail.points || 8);
            const trailColor = style.trail.color ? vivid(style.trail.color(p, s)) : s.color;
            const trailWidth = style.trail.width ? style.trail.width(p, s) : Math.min(w, h) * 0.8;
            drawTrail(ctx, tr, trailColor, trailWidth, s.env);
        }
        ctx.translate(cx, cy);
        let handled = true;
        try {
            handled = style.draw(ctx, p, s) !== false;
        } catch (error) {
            handled = false;
            if (!draw.warned) {
                draw.warned = true;
                console.warn('Projectile FX failed for', p.type, error);
            }
        }
        ctx.restore();
        return handled;
    }

    function tick(p, dt, game) {
        if (!p.active || !game || !game.fx) return;
        if (!p._fxInit) onSpawn(p, game);
        const e = EMIT[p.type];
        if (!e) return;
        const crowded = game.fx.particles.length > 650 ? 0.35 : 1;
        p._fxEmit = (p._fxEmit || 0) + dt * e[1] * crowded;
        let guard = 0;
        while (p._fxEmit >= 1 && guard++ < 6) {
            p._fxEmit -= 1;
            emitOne(e[0], p, game.fx, e[2], game);
        }
    }

    global.ProjectileFX = { onSpawn, draw, tick, styles: STYLES };
})(window);
