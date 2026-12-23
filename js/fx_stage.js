// Showpiece effects layered on js/fx.js: camera punches, focus lines, ground cracks, combo
// counter, versus intro, boss bar, warning vignettes and confetti. Cosmetic only.
(function (global) {
    'use strict';
    if (!global.FX) return;
    const FX = global.FX;
    const { clamp, lerp, rand, easeOutCubic, easeInCubic, easeOutBack } = FX.math;
    const TAU = Math.PI * 2;
    const FONT = '"Segoe UI", Impact, Arial, sans-serif';

    const COMBO_RANKS = [
        [2, 'NICE', '#e0f2fe'],
        [4, 'GREAT', '#38bdf8'],
        [6, 'AWESOME', '#a3e635'],
        [9, 'BRUTAL', '#fb923c'],
        [13, 'SAVAGE', '#fb7185'],
        [18, 'GODLIKE', '#e879f9']
    ];

    const outlined = (ctx, text, x, y, fill, width = 6) => {
        ctx.lineJoin = 'round';
        ctx.lineWidth = width;
        ctx.strokeStyle = 'rgba(4, 6, 16, 0.9)';
        ctx.strokeText(text, x, y);
        ctx.fillStyle = fill;
        ctx.fillText(text, x, y);
    };

    // Shrinks a heading until it fits, and leaves ctx.font set to the size that did.
    const fitFont = (ctx, text, size, maxWidth, style = 'italic 900') => {
        ctx.font = `${style} ${size}px ${FONT}`;
        const measured = ctx.measureText(text).width;
        if (measured > maxWidth) ctx.font = `${style} ${Math.max(14, Math.floor(size * maxWidth / measured))}px ${FONT}`;
    };

    const stage = {
        initStage() {
            this.decals = [];
            this.focus = null;
            this.confettiPieces = [];
            this.punchState = { amount: 0, x: 0, y: 0 };
            this.combos = {};
            this.versus = null;
            this.bossHealth = null;
        },

        updateStage(dt, uiDt) {
            this.punchState.amount *= Math.max(0, 1 - uiDt * 7);
            if (this.punchState.amount < 0.001) this.punchState.amount = 0;
            this.decals.forEach(decal => { decal.life -= dt; });
            this.decals = this.decals.filter(decal => decal.life > 0);
            if (this.focus && (this.focus.life -= uiDt) <= 0) this.focus = null;
            for (const combo of Object.values(this.combos)) {
                combo.life -= dt;
                combo.pop = Math.max(0, combo.pop - uiDt * 6);
                combo.rankPop = Math.max(0, combo.rankPop - uiDt * 3);
            }
            for (const piece of this.confettiPieces) {
                piece.life -= uiDt;
                piece.vy = Math.min(300, piece.vy + 420 * uiDt);
                piece.vx *= Math.max(0, 1 - 0.9 * uiDt);
                piece.x += (piece.vx + Math.sin(piece.life * 5 + piece.seed) * 45) * uiDt;
                piece.y += piece.vy * uiDt;
                piece.rot += piece.spin * uiDt;
            }
            this.confettiPieces = this.confettiPieces.filter(piece => piece.life > 0 && piece.y < 860);
            if (this.versus && (this.versus.t += uiDt) >= this.versus.duration) this.versus = null;
        },

        // ------------------------------ triggers ------------------------------
        // A quick zoom toward a point. Follows the screen-shake setting.
        punch(x, y, amount) {
            const scaled = FX.reducedMotion ? 0 : amount * Math.min(1, this.shakeScale ?? 1);
            if (scaled <= this.punchState.amount) return;
            this.punchState = { amount: Math.min(0.16, scaled), x, y };
        },

        focusLines(x, y, color = '#ffffff', life = 0.32, strength = 1) {
            if (FX.reducedMotion) return;
            this.focus = { x, y, color: FX.vivid(color), life, maxLife: life, strength, seed: Math.random() * TAU };
        },

        crack(x, y, size, color, depth) {
            const branches = [];
            const count = 6 + Math.round(size / 28);
            for (let i = 0; i < count; i++) {
                const angle = (i + rand(0.15, 0.85)) / count * Math.PI;
                const length = size * rand(0.55, 1);
                const points = [];
                for (let k = 1; k <= 4; k++) {
                    points.push(Math.cos(angle) * length * k / 4 + rand(-6, 6),
                        Math.min(depth, Math.sin(angle) * depth * k / 4 + rand(0, 3)));
                }
                branches.push(points);
            }
            if (this.decals.length >= 14) this.decals.shift();
            this.decals.push({ x, y, size, depth, color: FX.vivid(color), branches, life: 4.5, maxLife: 4.5 });
        },

        confetti(count, colors) {
            const total = Math.round((FX.reducedMotion ? count * 0.3 : count) * this.keepRatio);
            for (let i = 0; i < total; i++) {
                const left = i % 2 === 0;
                this.confettiPieces.push({
                    x: left ? -10 : 1290, y: rand(420, 620),
                    vx: (left ? 1 : -1) * rand(180, 860), vy: rand(-760, -320),
                    rot: rand(0, TAU), spin: rand(-9, 9), seed: rand(0, TAU),
                    size: rand(6, 13), color: colors[i % colors.length], life: rand(1.6, 3)
                });
            }
        },

        comboHit(tag, count, damage) {
            const combo = this.combos[tag] || (this.combos[tag] = { total: 0, rank: -1, rankPop: 0 });
            if (count <= 1) { combo.total = 0; combo.rank = -1; }
            combo.count = count;
            combo.total += damage;
            combo.life = combo.maxLife = 1.25;
            combo.pop = 1;
            const rank = COMBO_RANKS.findLastIndex(([needed]) => count >= needed);
            if (rank > combo.rank) {
                combo.rank = rank;
                combo.rankPop = 1;
            }
        },

        endCombo(tag) {
            const combo = this.combos[tag];
            if (combo) combo.life = Math.min(combo.life, 0.2);
        },

        // ------------------------------ world ------------------------------
        drawDecals(ctx) {
            if (!this.decals.length) return;
            ctx.save();
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            for (const decal of this.decals) {
                const age = 1 - decal.life / decal.maxLife;
                const alpha = Math.min(1, decal.life / 1.5);
                const heat = Math.max(0, 1 - age * 2.6);
                const grow = easeOutCubic(Math.min(1, age * 18));
                const trace = () => {
                    ctx.beginPath();
                    for (const points of decal.branches) {
                        ctx.moveTo(decal.x, decal.y + 1);
                        for (let i = 0; i < points.length; i += 2) ctx.lineTo(decal.x + points[i] * grow, decal.y + 2 + points[i + 1] * grow);
                    }
                    ctx.stroke();
                };
                ctx.globalCompositeOperation = 'source-over';
                ctx.globalAlpha = alpha * 0.75;
                ctx.strokeStyle = '#0b0a12';
                ctx.lineWidth = 4.5;
                trace();
                if (heat > 0) {
                    ctx.globalCompositeOperation = 'lighter';
                    ctx.globalAlpha = heat;
                    ctx.strokeStyle = decal.color;
                    ctx.lineWidth = 2.2;
                    trace();
                    ctx.globalAlpha = heat * 0.5;
                    ctx.drawImage(FX.glowSprite(decal.color), decal.x - decal.size, decal.y - decal.depth * 0.8, decal.size * 2, decal.depth * 2.2);
                }
            }
            ctx.restore();
        },

        // ------------------------------ screen ------------------------------
        drawFocusLines(ctx, width, height) {
            const focus = this.focus;
            if (!focus) return;
            const k = focus.life / focus.maxLife;
            const reach = Math.hypot(width, height);
            const jitter = Math.floor(focus.life * 30);
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            ctx.fillStyle = focus.color;
            for (let i = 0; i < 44; i++) {
                const noise = Math.abs(Math.sin(i * 12.9898 + jitter * 78.233 + focus.seed));
                const angle = focus.seed + (i + noise * 0.8) / 44 * TAU;
                const inner = 230 + noise * 190 + (1 - k) * 160;
                const spread = 0.006 + noise * 0.014;
                ctx.globalAlpha = k * focus.strength * (0.12 + noise * 0.3);
                ctx.beginPath();
                ctx.moveTo(focus.x + Math.cos(angle) * inner, focus.y + Math.sin(angle) * inner);
                ctx.lineTo(focus.x + Math.cos(angle - spread) * reach, focus.y + Math.sin(angle - spread) * reach);
                ctx.lineTo(focus.x + Math.cos(angle + spread) * reach, focus.y + Math.sin(angle + spread) * reach);
                ctx.closePath();
                ctx.fill();
            }
            ctx.restore();
        },

        drawEdgeGlow(ctx, width, height, color, alpha, sides) {
            if (!(alpha > 0.005)) return;
            const depth = 170;
            const edges = {
                left: [0, 0, depth, 0, 0, 0, depth, height],
                right: [width, 0, width - depth, 0, width - depth, 0, depth, height],
                top: [0, 0, 0, depth, 0, 0, width, depth],
                bottom: [0, height, 0, height - depth, 0, height - depth, width, depth]
            };
            for (const side of sides) {
                const [x1, y1, x2, y2, x, y, w, h] = edges[side];
                const gradient = ctx.createLinearGradient(x1, y1, x2, y2);
                gradient.addColorStop(0, FX.rgba(color, alpha));
                gradient.addColorStop(1, FX.rgba(color, 0));
                ctx.fillStyle = gradient;
                ctx.fillRect(x, y, w, h);
            }
        },

        drawCombos(ctx, width) {
            for (const [tag, combo] of Object.entries(this.combos)) {
                if (combo.count < 2 || combo.life <= 0) continue;
                const right = tag === 'p2';
                const [, label, color] = COMBO_RANKS[Math.max(0, combo.rank)];
                const fade = Math.min(1, combo.life / 0.22);
                ctx.save();
                ctx.globalAlpha = fade;
                ctx.translate(right ? width - 44 + (1 - fade) * 60 : 44 - (1 - fade) * 60, this.game?.teams ? 420 : 330);
                ctx.rotate(right ? 0.05 : -0.05);
                ctx.textAlign = right ? 'right' : 'left';
                ctx.textBaseline = 'alphabetic';
                ctx.save();
                const scale = 1 + combo.pop * 0.35;
                ctx.scale(scale, scale);
                ctx.font = `italic 900 76px ${FONT}`;
                const number = String(combo.count);
                const numberWidth = ctx.measureText(number).width;
                outlined(ctx, number, 0, 0, combo.pop > 0.7 ? '#ffffff' : color, 10);
                ctx.font = `italic 900 28px ${FONT}`;
                outlined(ctx, 'HITS', right ? -numberWidth - 12 : numberWidth + 12, -4, '#ffffff', 6);
                ctx.restore();
                ctx.save();
                ctx.translate(0, 34);
                const rankScale = 1 + easeInCubic(combo.rankPop) * 0.9;
                ctx.scale(rankScale, rankScale);
                ctx.font = `italic 900 30px ${FONT}`;
                outlined(ctx, label, 0, 0, color, 7);
                ctx.restore();
                ctx.font = `800 16px ${FONT}`;
                outlined(ctx, `${Math.round(combo.total)} damage`, 0, 58, '#e2e8f0', 4);
                const remaining = clamp(combo.life / combo.maxLife, 0, 1) * 150;
                ctx.fillStyle = 'rgba(4, 6, 16, 0.6)';
                ctx.fillRect(right ? -150 : 0, 68, 150, 5);
                ctx.fillStyle = color;
                ctx.fillRect(right ? -remaining : 0, 68, remaining, 5);
                ctx.restore();
            }
        },

        drawBossBar(ctx, width, height, boss) {
            const barWidth = 660;
            const x = (width - barWidth) / 2;
            const y = height - 48;
            const enraged = boss.phase === 2;
            const color = enraged ? '#c026d3' : '#dc2626';
            if (this.bossHealth === null) this.bossHealth = boss.health;
            this.bossHealth = Math.max(boss.health, lerp(this.bossHealth, boss.health, 0.035));
            ctx.save();
            ctx.fillStyle = 'rgba(4, 6, 16, 0.78)';
            ctx.fillRect(x - 4, y - 4, barWidth + 8, 20);
            ctx.fillStyle = '#fde68a';
            ctx.fillRect(x, y, barWidth * this.bossHealth, 12);
            const fill = ctx.createLinearGradient(0, y, 0, y + 12);
            fill.addColorStop(0, FX.lighten(color, 0.45));
            fill.addColorStop(1, color);
            ctx.fillStyle = fill;
            ctx.fillRect(x, y, barWidth * boss.health, 12);
            ctx.strokeStyle = enraged ? '#f0abfc' : '#fca5a5';
            ctx.lineWidth = 2;
            ctx.strokeRect(x - 4, y - 4, barWidth + 8, 20);
            // The notch marks where Phase II begins.
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(x + barWidth / 2 - 1, y - 7, 2, 26);
            ctx.textBaseline = 'alphabetic';
            ctx.textAlign = 'left';
            ctx.font = `italic 900 20px ${FONT}`;
            outlined(ctx, boss.name.toUpperCase(), x, y - 11, '#ffffff', 5);
            ctx.textAlign = 'right';
            ctx.font = `800 14px ${FONT}`;
            outlined(ctx, enraged ? 'PHASE II' : 'PHASE I', x + barWidth, y - 11, enraged ? '#f0abfc' : '#fca5a5', 4);
            ctx.restore();
        },

        drawFinalSeconds(ctx, width, remaining) {
            const beat = remaining - Math.floor(remaining);
            ctx.save();
            ctx.translate(width / 2, 225);
            const scale = 1 + easeInCubic(beat) * 0.6;
            ctx.scale(scale, scale);
            ctx.globalAlpha = 0.45 + beat * 0.4;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.font = `italic 900 84px ${FONT}`;
            outlined(ctx, String(Math.ceil(remaining)), 0, 0, '#fde047', 10);
            ctx.restore();
        },

        drawConfetti(ctx) {
            if (!this.confettiPieces.length) return;
            ctx.save();
            const base = ctx.getTransform();
            for (const piece of this.confettiPieces) {
                ctx.globalAlpha = Math.min(1, piece.life * 2);
                ctx.fillStyle = piece.color;
                ctx.translate(piece.x, piece.y);
                ctx.rotate(piece.rot);
                ctx.fillRect(-piece.size / 2, -piece.size * 0.3 * Math.cos(piece.rot * 2), piece.size, piece.size * 0.6 * Math.cos(piece.rot * 2));
                ctx.setTransform(base);
            }
            ctx.restore();
        },

        // Two slanted panels slam together with both line-ups, then part for the fight.
        drawVersus(ctx, width, height) {
            const intro = this.versus;
            if (!intro) return;
            const enter = FX.reducedMotion ? 1 : easeOutCubic(clamp(intro.t / 0.32, 0, 1));
            const leave = easeInCubic(clamp((intro.t - (intro.duration - 0.35)) / 0.35, 0, 1));
            const offset = (1 - enter) + (FX.reducedMotion ? 0 : leave);
            ctx.save();
            if (FX.reducedMotion) ctx.globalAlpha = 1 - leave;
            intro.sides.forEach((side, index) => {
                const right = index === 1;
                const direction = right ? 1 : -1;
                ctx.save();
                ctx.translate(direction * offset * width * 0.75, 0);
                ctx.beginPath();
                const top = width / 2 + 70;
                const bottom = width / 2 - 70;
                ctx.moveTo(right ? width + 5 : -5, 0);
                ctx.lineTo(top, 0);
                ctx.lineTo(bottom, height);
                ctx.lineTo(right ? width + 5 : -5, height);
                ctx.closePath();
                const panel = ctx.createLinearGradient(right ? width : 0, 0, width / 2, height);
                panel.addColorStop(0, FX.darken(side.color, 0.35));
                panel.addColorStop(1, '#070a16');
                ctx.fillStyle = panel;
                ctx.fill();
                ctx.save();
                ctx.clip();
                ctx.globalCompositeOperation = 'lighter';
                for (let i = 0; i < 16; i++) {
                    const lineX = ((intro.t * (900 + (i % 5) * 230) + i * 191) % (width + 400)) - 200;
                    ctx.fillStyle = `rgba(255, 255, 255, ${0.03 + (i % 4) * 0.02})`;
                    ctx.fillRect(right ? width - lineX : lineX, (i * 53) % height, 180 + (i % 3) * 90, 2 + (i % 3));
                }
                ctx.globalCompositeOperation = 'source-over';
                // Reserves stand behind the lead fighter.
                [...side.fighters].map((fighter, order) => ({ fighter, order })).reverse().forEach(({ fighter, order }) => {
                    const image = fighter.image;
                    if (!image || !image.complete || !image.naturalWidth) return;
                    const portraitHeight = order === 0 ? 470 : 290;
                    const portraitWidth = portraitHeight * image.naturalWidth / image.naturalHeight;
                    const spread = order === 0 ? 0 : (order === 1 ? -165 : 165);
                    const cx = width / 2 + direction * (330 + intro.t * 14) + spread;
                    const y = order === 0 ? 135 : 215;
                    ctx.save();
                    FX.drawGlow(ctx, cx, y + portraitHeight / 2, portraitHeight * 0.6, side.color, order === 0 ? 0.5 : 0.2);
                    if (order > 0) ctx.globalAlpha *= 0.6;
                    ctx.translate(cx, y);
                    if (FX.spriteNeedsFlip(fighter, right ? -1 : 1)) ctx.scale(-1, 1);
                    ctx.drawImage(image, -portraitWidth / 2, 0, portraitWidth, portraitHeight);
                    ctx.restore();
                });
                ctx.restore();
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                const nameX = width / 2 + direction * 335;
                ctx.font = `800 17px ${FONT}`;
                outlined(ctx, side.label, nameX, 632, side.color, 5);
                fitFont(ctx, side.name.toUpperCase(), 54, width * 0.4);
                outlined(ctx, side.name.toUpperCase(), nameX, 676, '#ffffff', 9);
                ctx.restore();
            });

            if (offset < 0.98) {
                const pop = easeOutBack(clamp((intro.t - 0.22) / 0.26, 0, 1));
                ctx.globalAlpha *= 1 - leave;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillStyle = 'rgba(4, 6, 16, 0.72)';
                ctx.fillRect(0, 34, width, 74);
                fitFont(ctx, intro.title, 44, width * 0.8);
                outlined(ctx, intro.title, width / 2, 63, '#fde047', 8);
                ctx.font = `800 16px ${FONT}`;
                outlined(ctx, intro.sub, width / 2, 94, '#e2e8f0', 4);
                if (intro.line) this.drawBossLine(ctx, width, intro);
                ctx.save();
                ctx.translate(width / 2, height / 2);
                ctx.scale(Math.max(0.01, pop), Math.max(0.01, pop));
                ctx.rotate(-0.08);
                ctx.save();
                ctx.globalCompositeOperation = 'lighter';
                FX.drawGlow(ctx, 0, 0, 190, '#fbbf24', 0.8, true);
                ctx.restore();
                ctx.font = `italic 900 138px ${FONT}`;
                outlined(ctx, 'VS', -6, 4, '#fff7d6', 18);
                ctx.restore();
            }
            ctx.restore();
        },

        // The boss's opening line, typed out in a strip that points up at whoever is talking.
        drawBossLine(ctx, width, intro) {
            const open = FX.reducedMotion ? 1 : easeOutCubic(clamp((intro.t - 0.4) / 0.25, 0, 1));
            if (open <= 0) return;
            const color = intro.sides[1].color;
            const y = 740;
            const half = 30 * open;
            ctx.save();
            const strip = ctx.createLinearGradient(0, 0, width, 0);
            strip.addColorStop(0, 'rgba(4, 6, 16, 0.6)');
            strip.addColorStop(0.6, 'rgba(4, 6, 16, 0.92)');
            strip.addColorStop(1, FX.darken(color, 0.4));
            ctx.fillStyle = strip;
            ctx.fillRect(0, y - half, width, half * 2);
            ctx.fillStyle = color;
            ctx.fillRect(0, y - half, width, 2);
            ctx.beginPath();
            ctx.moveTo(width / 2 + 319, y - half);
            ctx.lineTo(width / 2 + 335, y - half - 13);
            ctx.lineTo(width / 2 + 351, y - half);
            ctx.fill();
            ctx.textBaseline = 'middle';
            ctx.textAlign = 'right';
            ctx.font = `700 13px ${FONT}`;
            outlined(ctx, intro.skip, width - 16, 94, '#cbd5e1', 3);
            ctx.textAlign = 'left';
            fitFont(ctx, intro.line, 28, width * 0.92, 'italic 700');
            const left = (width - ctx.measureText(intro.line).width) / 2;
            const letters = FX.reducedMotion ? intro.line.length : Math.max(0, Math.floor((intro.t - 0.55) * 60));
            outlined(ctx, intro.line.slice(0, letters), left, y, '#ffffff', 5);
            ctx.restore();
        }
    };

    Object.assign(FX.EffectSystem.prototype, stage);
})(typeof window !== 'undefined' ? window : globalThis);
