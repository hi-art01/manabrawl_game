/*
 * Mana Brawl - map backdrops.
 *
 * Static scenery (sky, silhouettes, floor, platforms) is painted once into
 * offscreen canvases; only the moving parts (clouds, torches, lava, stars,
 * lightning, ambient motes) are drawn every frame. Purely cosmetic:
 * collisions still use the platform rectangles from maps.js.
 */
(function (global) {
    'use strict';

    const TAU = Math.PI * 2;

    function mulberry32(seed) {
        let a = seed >>> 0;
        return function () {
            a = (a + 0x6D2B79F5) >>> 0;
            let t = a;
            t = Math.imul(t ^ (t >>> 15), t | 1);
            t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    function hashString(text) {
        let h = 2166136261;
        const value = String(text || '');
        for (let i = 0; i < value.length; i++) {
            h ^= value.charCodeAt(i);
            h = Math.imul(h, 16777619);
        }
        return h >>> 0;
    }

    function makeLayer(width, height, scale) {
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.ceil(width * scale));
        canvas.height = Math.max(1, Math.ceil(height * scale));
        const ctx = canvas.getContext('2d');
        ctx.scale(scale, scale);
        return { canvas, ctx };
    }

    function rgba(color, alpha) {
        return global.FX ? global.FX.rgba(color, alpha) : color;
    }

    function vgrad(ctx, y0, y1, stops) {
        const g = ctx.createLinearGradient(0, y0, 0, y1);
        stops.forEach(stop => g.addColorStop(stop[0], stop[1]));
        return g;
    }

    function softCircle(ctx, x, y, r, color, alpha = 1) {
        if (!(r > 0)) return;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, rgba(color, alpha));
        g.addColorStop(0.5, rgba(color, alpha * 0.35));
        g.addColorStop(1, rgba(color, 0));
        ctx.fillStyle = g;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }

    function roundRectPath(ctx, x, y, w, h, r) {
        const rr = Math.max(0, Math.min(r, w / 2, h / 2));
        ctx.beginPath();
        ctx.moveTo(x + rr, y);
        ctx.arcTo(x + w, y, x + w, y + h, rr);
        ctx.arcTo(x + w, y + h, x, y + h, rr);
        ctx.arcTo(x, y + h, x, y, rr);
        ctx.arcTo(x, y, x + w, y, rr);
        ctx.closePath();
    }

    function ridge(ctx, rand, width, baseY, amp, step, color, bottom) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(0, bottom);
        ctx.lineTo(0, baseY - rand() * amp);
        for (let x = step; x <= width + step; x += step) {
            ctx.lineTo(x, baseY - rand() * amp);
        }
        ctx.lineTo(width + step, bottom);
        ctx.closePath();
        ctx.fill();
    }

    function hills(ctx, rand, width, baseY, amp, count, color, bottom) {
        const step = width / count;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(0, bottom);
        let prevY = baseY - rand() * amp;
        ctx.lineTo(0, prevY);
        for (let i = 1; i <= count; i++) {
            const x = i * step;
            const y = baseY - rand() * amp;
            ctx.quadraticCurveTo(x - step / 2, Math.min(prevY, y) - amp * (0.2 + rand() * 0.4), x, y);
            prevY = y;
        }
        ctx.lineTo(width, bottom);
        ctx.closePath();
        ctx.fill();
    }

    function makeCloudSprite(rand, w, h, top, bottom) {
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(w);
        canvas.height = Math.ceil(h);
        const g = canvas.getContext('2d');
        const grad = g.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, top);
        grad.addColorStop(1, bottom);
        g.fillStyle = grad;
        g.beginPath();
        const puffs = 6;
        for (let i = 0; i < puffs; i++) {
            const k = i / (puffs - 1);
            const px = w * (0.16 + 0.68 * k);
            const r = h * (0.2 + rand() * 0.16) * (1.25 - Math.abs(k - 0.5));
            const py = h * 0.66 - r * 0.55;
            g.moveTo(px + r, py);
            g.arc(px, py, r, 0, TAU);
        }
        g.moveTo(w * 0.14, h * 0.56);
        g.rect(w * 0.14, h * 0.5, w * 0.72, h * 0.2);
        g.fill();
        return canvas;
    }

    function makeClouds(rand, count, opts) {
        const sprites = [];
        for (let i = 0; i < 3; i++) sprites.push(makeCloudSprite(rand, 320, 150, opts.top, opts.bottom));
        const clouds = [];
        for (let i = 0; i < count; i++) {
            const scale = opts.scaleMin + rand() * (opts.scaleMax - opts.scaleMin);
            clouds.push({
                sprite: sprites[i % sprites.length],
                x: rand() * opts.width,
                y: opts.yMin + rand() * (opts.yMax - opts.yMin),
                w: 320 * scale,
                h: 150 * scale,
                speed: (opts.speedMin + rand() * (opts.speedMax - opts.speedMin)) * (opts.dir || 1),
                alpha: opts.alphaMin + rand() * (opts.alphaMax - opts.alphaMin)
            });
        }
        return clouds;
    }

    function drawClouds(ctx, clouds, width, t) {
        const previous = ctx.globalAlpha;
        clouds.forEach(c => {
            const span = width + c.w * 2;
            const x = ((c.x + t * c.speed) % span + span) % span - c.w;
            ctx.globalAlpha = previous * c.alpha;
            ctx.drawImage(c.sprite, x, c.y, c.w, c.h);
        });
        ctx.globalAlpha = previous;
    }

    function stars(ctx, rand, count, width, maxY) {
        for (let i = 0; i < count; i++) {
            const size = rand() < 0.15 ? 2 : 1;
            ctx.fillStyle = `rgba(255, 255, 255, ${0.25 + rand() * 0.6})`;
            ctx.fillRect(rand() * width, rand() * maxY, size, size);
        }
    }

    function flame(ctx, x, y, w, h, t) {
        const sway = Math.sin(t * 9) * 2.5;
        const g = ctx.createLinearGradient(0, y - h, 0, y + 4);
        g.addColorStop(0, 'rgba(254, 240, 138, 0)');
        g.addColorStop(0.35, '#fde047');
        g.addColorStop(1, '#f97316');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(x - w / 2, y);
        ctx.quadraticCurveTo(x - w / 2, y - h * 0.5, x + sway, y - h);
        ctx.quadraticCurveTo(x + w / 2, y - h * 0.5, x + w / 2, y);
        ctx.quadraticCurveTo(x, y + 5, x - w / 2, y);
        ctx.fill();
    }

    function slabShadow(ctx, p, alpha = 0.28) {
        ctx.fillStyle = `rgba(0, 0, 0, ${alpha})`;
        roundRectPath(ctx, p.x + 6, p.y + 9, p.w, p.h, 4);
        ctx.fill();
    }

    function stoneSlab(ctx, p, rand, pal) {
        slabShadow(ctx, p);
        ctx.fillStyle = vgrad(ctx, p.y, p.y + p.h, [[0, pal.top], [0.35, pal.face], [1, pal.dark]]);
        roundRectPath(ctx, p.x, p.y, p.w, p.h, 4);
        ctx.fill();
        ctx.fillStyle = pal.edge;
        ctx.fillRect(p.x + 3, p.y, p.w - 6, 3);
        ctx.strokeStyle = pal.seam;
        ctx.lineWidth = 2;
        for (let x = p.x + 24 + rand() * 20; x < p.x + p.w - 12; x += 34 + rand() * 30) {
            ctx.beginPath();
            ctx.moveTo(x, p.y + 5);
            ctx.lineTo(x + (rand() - 0.5) * 4, p.y + p.h - 2);
            ctx.stroke();
        }
        ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
        ctx.fillRect(p.x + 3, p.y + p.h - 3, p.w - 6, 3);
    }

    // ------------------------------------------------------------------
    // Per-map painters. sky/ground/platform paint into cached layers;
    // back/front animate every frame (back: behind fighters, front: over floor).
    // ------------------------------------------------------------------
    const PAINTERS = {
        'Central Arena': {
            sky(r, ctx, rand) {
                const { width: W, floorY: F } = r;
                ctx.fillStyle = vgrad(ctx, 0, F, [[0, '#111726'], [0.45, '#2b2a3e'], [0.78, '#7a4b3a'], [1, '#c27a45']]);
                ctx.fillRect(0, 0, W, r.height);
                stars(ctx, rand, 70, W, F * 0.35);
                softCircle(ctx, W / 2, F - 220, 340, '#ffb070', 0.32);
                ridge(ctx, rand, W, F - 250, 60, 40, '#2a2235', F);

                const wallTop = F - 292;
                ctx.fillStyle = vgrad(ctx, wallTop, F, [[0, '#4a3628'], [1, '#22170f']]);
                ctx.fillRect(0, wallTop, W, F - wallTop);
                ctx.fillStyle = '#38281e';
                for (let x = 0; x < W; x += 36) ctx.fillRect(x, wallTop - 14, 22, 14);
                ctx.fillStyle = '#6b4f3a';
                ctx.fillRect(0, wallTop, W, 6);
                ctx.fillRect(0, wallTop + 120, W, 6);

                const arch = (x, y, w, h, lit) => {
                    ctx.fillStyle = '#130c09';
                    ctx.beginPath();
                    ctx.moveTo(x, y + h);
                    ctx.lineTo(x, y + w / 2);
                    ctx.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0);
                    ctx.lineTo(x + w, y + h);
                    ctx.closePath();
                    ctx.fill();
                    ctx.strokeStyle = 'rgba(255, 220, 170, 0.12)';
                    ctx.lineWidth = 3;
                    ctx.stroke();
                    if (lit) {
                        ctx.fillStyle = vgrad(ctx, y + h * 0.4, y + h, [[0, 'rgba(255, 140, 60, 0)'], [1, 'rgba(255, 140, 60, 0.22)']]);
                        ctx.fillRect(x + 2, y + h * 0.4, w - 4, h * 0.6);
                    }
                };
                for (let x = 20; x < W; x += 92) arch(x, wallTop + 24, 52, 84, false);

                r.decor.torches = [];
                const lowerY = wallTop + 142;
                let col = 0;
                for (let x = 28; x < W; x += 128, col++) {
                    arch(x, lowerY, 74, 130, true);
                    const px = x + 74 + 27;
                    if (px > W - 20) continue;
                    if (col % 2 === 0) {
                        r.decor.torches.push({ x: px, y: lowerY + 30 });
                        ctx.fillStyle = '#1c130e';
                        ctx.fillRect(px - 3, lowerY + 34, 6, 18);
                        ctx.fillRect(px - 8, lowerY + 30, 16, 5);
                    } else {
                        const blue = col % 4 === 1;
                        const color = blue ? '#1d4ed8' : '#b91c1c';
                        const trim = blue ? '#93c5fd' : '#fca5a5';
                        const by = wallTop + 128;
                        ctx.fillStyle = color;
                        ctx.beginPath();
                        ctx.moveTo(px - 13, by);
                        ctx.lineTo(px + 13, by);
                        ctx.lineTo(px + 13, by + 74);
                        ctx.lineTo(px, by + 62);
                        ctx.lineTo(px - 13, by + 74);
                        ctx.closePath();
                        ctx.fill();
                        ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
                        ctx.fillRect(px + 7, by, 6, 68);
                        ctx.fillStyle = trim;
                        ctx.fillRect(px - 13, by, 26, 4);
                        ctx.beginPath();
                        ctx.arc(px, by + 28, 6, 0, TAU);
                        ctx.fill();
                    }
                }
                ctx.fillStyle = vgrad(ctx, F - 44, F, [[0, 'rgba(0, 0, 0, 0)'], [1, 'rgba(0, 0, 0, 0.45)']]);
                ctx.fillRect(0, F - 44, W, 44);
            },
            ground(r, ctx, rand) {
                const { width: W, height: H, floorY: F } = r;
                ctx.fillStyle = vgrad(ctx, F, H, [[0, '#9a7650'], [0.12, '#7f5d3f'], [1, '#30231a']]);
                ctx.fillRect(0, F, W, H - F);
                ctx.fillStyle = 'rgba(255, 236, 200, 0.3)';
                ctx.fillRect(0, F, W, 3);
                ctx.strokeStyle = 'rgba(40, 26, 16, 0.45)';
                ctx.lineWidth = 2;
                for (let row = 0; row < 3; row++) {
                    const y = F + 6 + row * 32;
                    ctx.beginPath();
                    ctx.moveTo(0, y + 32);
                    ctx.lineTo(W, y + 32);
                    ctx.stroke();
                    for (let x = (row % 2) * 45; x < W; x += 90) {
                        ctx.beginPath();
                        ctx.moveTo(x, y);
                        ctx.lineTo(x, y + 32);
                        ctx.stroke();
                    }
                }
                for (let i = 0; i < 200; i++) {
                    ctx.fillStyle = rand() < 0.5 ? 'rgba(255, 230, 190, 0.12)' : 'rgba(0, 0, 0, 0.12)';
                    ctx.fillRect(rand() * W, F + 6 + rand() * (H - F - 6), 2, 2);
                }
            },
            platform(r, ctx, p, rand) {
                stoneSlab(ctx, p, rand, { top: '#e2d1ad', face: '#8a6a4d', dark: '#4a3526', edge: '#fbefd5', seam: 'rgba(60, 40, 25, 0.5)' });
            },
            back(r, ctx, t) {
                (r.decor.torches || []).forEach((torch, i) => {
                    const flicker = 0.78 + 0.22 * Math.sin(t * 13 + i * 2.1) * Math.sin(t * 7.3 + i);
                    ctx.save();
                    ctx.globalCompositeOperation = 'lighter';
                    FX.drawGlow(ctx, torch.x, torch.y - 6, 80 * flicker, '#fb923c', 0.5);
                    FX.drawGlow(ctx, torch.x, torch.y - 8, 20 * flicker, '#fde68a', 0.9, true);
                    ctx.restore();
                    flame(ctx, torch.x, torch.y, 10, 24 * flicker, t + i);
                });
            }
        },

        'Sky Pillars': {
            sky(r, ctx, rand) {
                const { width: W, height: H, floorY: F } = r;
                ctx.fillStyle = vgrad(ctx, 0, F, [[0, '#3f9de0'], [0.55, '#8fd0f7'], [1, '#eaf7ff']]);
                ctx.fillRect(0, 0, W, H);
                softCircle(ctx, W * 0.82, H * 0.15, 240, '#fff7d6', 0.8);
                softCircle(ctx, W * 0.82, H * 0.15, 54, '#ffffff', 1);
                for (let i = 0; i < 7; i++) {
                    const x = rand() * W;
                    const w = 36 + rand() * 46;
                    const top = F * (0.22 + rand() * 0.38);
                    ctx.fillStyle = 'rgba(150, 182, 214, 0.38)';
                    ctx.fillRect(x, top, w, F - top);
                    ctx.fillStyle = 'rgba(205, 222, 240, 0.5)';
                    ctx.fillRect(x - 7, top - 12, w + 14, 12);
                    ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
                    ctx.fillRect(x + 6, top, 6, F - top);
                }
                for (let i = 0; i < 28; i++) {
                    softCircle(ctx, (i / 27) * W + (rand() - 0.5) * 60, F - 6 + rand() * 18, 80 + rand() * 80, '#ffffff', 0.6);
                }
                r.decor.clouds = makeClouds(rand, 7, {
                    width: W, yMin: 30, yMax: F * 0.55, scaleMin: 0.6, scaleMax: 1.3,
                    speedMin: 6, speedMax: 18, alphaMin: 0.55, alphaMax: 0.9,
                    top: '#ffffff', bottom: '#d6e8f7'
                });
            },
            ground(r, ctx, rand) {
                const { width: W, height: H, floorY: F } = r;
                ctx.fillStyle = vgrad(ctx, F, H, [[0, '#e8eef5'], [0.22, '#b8c4d4'], [1, '#5b6b80']]);
                ctx.fillRect(0, F, W, H - F);
                ctx.fillStyle = '#facc15';
                ctx.fillRect(0, F + 20, W, 3);
                ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
                for (let x = -20; x < W + 40; x += 30) {
                    ctx.beginPath();
                    ctx.arc(x + rand() * 10, F + 8, 12 + rand() * 9, Math.PI, 0);
                    ctx.fill();
                }
                ctx.strokeStyle = 'rgba(100, 116, 139, 0.25)';
                ctx.lineWidth = 1.5;
                for (let i = 0; i < 14; i++) {
                    const x = rand() * W;
                    ctx.beginPath();
                    ctx.moveTo(x, F + 28);
                    ctx.bezierCurveTo(x + 30, F + 40, x - 20, F + 60, x + 40, H);
                    ctx.stroke();
                }
            },
            platform(r, ctx, p) {
                slabShadow(ctx, p, 0.16);
                ctx.fillStyle = vgrad(ctx, p.y, p.y + p.h, [[0, '#ffffff'], [0.5, '#e2e8f0'], [1, '#a8b5c6']]);
                roundRectPath(ctx, p.x, p.y, p.w, p.h, 5);
                ctx.fill();
                ctx.fillStyle = '#facc15';
                ctx.fillRect(p.x + 4, p.y + p.h - 5, p.w - 8, 2);
                ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
                ctx.fillRect(p.x + 4, p.y + 1, p.w - 8, 2);
                ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
                [p.x + 8, p.x + p.w - 8].forEach(x => {
                    ctx.beginPath();
                    ctx.arc(x - 8, p.y + p.h + 2, 9, 0, TAU);
                    ctx.arc(x + 4, p.y + p.h + 4, 11, 0, TAU);
                    ctx.fill();
                });
            },
            back(r, ctx, t) {
                drawClouds(ctx, r.decor.clouds || [], r.width, t);
                ctx.save();
                ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
                ctx.lineWidth = 2;
                for (let i = 0; i < 4; i++) {
                    const y = r.floorY * (0.22 + i * 0.17);
                    const span = r.width + 500;
                    const off = ((t * (90 + i * 30) + i * 300) % span) - 250;
                    ctx.beginPath();
                    for (let x = 0; x <= 260; x += 20) {
                        const px = off + x;
                        const py = y + Math.sin((px + t * 60) * 0.02 + i) * 10;
                        if (x === 0) ctx.moveTo(px, py);
                        else ctx.lineTo(px, py);
                    }
                    ctx.stroke();
                }
                ctx.restore();
            }
        },

        'Floating Isles': {
            sky(r, ctx, rand) {
                const { width: W, height: H, floorY: F } = r;
                ctx.fillStyle = vgrad(ctx, 0, F, [[0, '#0b3a52'], [0.5, '#1d7a78'], [0.82, '#7fd1a0'], [1, '#2a6f55']]);
                ctx.fillRect(0, 0, W, H);
                stars(ctx, rand, 40, W, F * 0.3);
                softCircle(ctx, W * 0.2, H * 0.17, 170, '#e0fff4', 0.4);
                ctx.fillStyle = 'rgba(240, 255, 248, 0.92)';
                ctx.beginPath();
                ctx.arc(W * 0.2, H * 0.17, 36, 0, TAU);
                ctx.fill();
                hills(ctx, rand, W, F - 120, 120, 6, 'rgba(18, 78, 78, 0.65)', F);
                hills(ctx, rand, W, F - 40, 70, 8, 'rgba(24, 96, 80, 0.75)', F);

                r.decor.falls = [];
                for (let i = 0; i < 5; i++) {
                    const w = 90 + rand() * 120;
                    const x = (i + 0.3 + rand() * 0.4) * (W / 5) - w / 2;
                    const y = F * (0.18 + rand() * 0.4);
                    const depth = w * (0.4 + rand() * 0.3);
                    ctx.fillStyle = 'rgba(20, 60, 60, 0.75)';
                    ctx.beginPath();
                    ctx.moveTo(x, y);
                    for (let k = 0; k <= 6; k++) {
                        const px = x + w - (k / 6) * w;
                        const py = y + Math.sin((k / 6) * Math.PI) * depth * (0.7 + rand() * 0.3);
                        ctx.lineTo(px, py);
                    }
                    ctx.closePath();
                    ctx.fill();
                    ctx.fillStyle = 'rgba(80, 150, 90, 0.8)';
                    ctx.beginPath();
                    ctx.ellipse(x + w / 2, y, w / 2, 6, 0, 0, TAU);
                    ctx.fill();
                    ctx.fillStyle = 'rgba(30, 90, 60, 0.85)';
                    for (let k = 0; k < 3; k++) {
                        const tx = x + w * (0.2 + rand() * 0.6);
                        const th = 14 + rand() * 18;
                        ctx.beginPath();
                        ctx.moveTo(tx - th * 0.35, y - 2);
                        ctx.lineTo(tx, y - th);
                        ctx.lineTo(tx + th * 0.35, y - 2);
                        ctx.closePath();
                        ctx.fill();
                    }
                    ctx.strokeStyle = 'rgba(40, 110, 70, 0.55)';
                    ctx.lineWidth = 1.5;
                    for (let k = 0; k < 4; k++) {
                        const vx = x + w * (0.25 + rand() * 0.5);
                        ctx.beginPath();
                        ctx.moveTo(vx, y + 4);
                        ctx.quadraticCurveTo(vx + 4, y + depth * 0.5, vx - 2, y + depth * (0.6 + rand() * 0.5));
                        ctx.stroke();
                    }
                    if (i % 2 === 0) r.decor.falls.push({ x: x + w * 0.5, y: y + depth * 0.55, w: 7 + rand() * 5, h: F - 30 - (y + depth * 0.55) });
                }
            },
            ground(r, ctx, rand) {
                const { width: W, height: H, floorY: F } = r;
                ctx.fillStyle = vgrad(ctx, F, H, [[0, '#5a4329'], [1, '#2a1e13']]);
                ctx.fillRect(0, F, W, H - F);
                ctx.fillStyle = '#4d7c0f';
                ctx.fillRect(0, F, W, 14);
                ctx.fillStyle = '#84cc16';
                ctx.fillRect(0, F, W, 4);
                for (let x = 0; x < W; x += 5) {
                    const h = 4 + rand() * 7;
                    ctx.fillStyle = rand() < 0.5 ? '#65a30d' : '#a3e635';
                    ctx.beginPath();
                    ctx.moveTo(x, F + 2);
                    ctx.lineTo(x + 2 + rand() * 2, F - h);
                    ctx.lineTo(x + 4, F + 2);
                    ctx.closePath();
                    ctx.fill();
                }
                for (let i = 0; i < 40; i++) {
                    ctx.fillStyle = `rgba(${120 + rand() * 40}, ${110 + rand() * 30}, ${90 + rand() * 30}, 0.5)`;
                    ctx.beginPath();
                    ctx.ellipse(rand() * W, F + 24 + rand() * (H - F - 30), 3 + rand() * 6, 2 + rand() * 4, 0, 0, TAU);
                    ctx.fill();
                }
            },
            platform(r, ctx, p, rand) {
                if (p.y < r.floorY - 4) {
                    const depth = Math.min(70, p.w * 0.28);
                    ctx.fillStyle = '#3b2a1a';
                    ctx.beginPath();
                    ctx.moveTo(p.x + 4, p.y + p.h - 2);
                    const steps = 6;
                    for (let k = 1; k < steps; k++) {
                        const px = p.x + 4 + (k / steps) * (p.w - 8);
                        const py = p.y + p.h + Math.sin((k / steps) * Math.PI) * depth * (0.6 + rand() * 0.4);
                        ctx.lineTo(px, py);
                    }
                    ctx.lineTo(p.x + p.w - 4, p.y + p.h - 2);
                    ctx.closePath();
                    ctx.fill();
                    ctx.strokeStyle = 'rgba(120, 90, 50, 0.7)';
                    ctx.lineWidth = 1.5;
                    for (let k = 0; k < Math.max(2, p.w / 60); k++) {
                        const vx = p.x + 10 + rand() * (p.w - 20);
                        ctx.beginPath();
                        ctx.moveTo(vx, p.y + p.h);
                        ctx.quadraticCurveTo(vx + 6, p.y + p.h + 18, vx - 3, p.y + p.h + 22 + rand() * 26);
                        ctx.stroke();
                    }
                }
                ctx.fillStyle = vgrad(ctx, p.y, p.y + p.h, [[0, '#7c5a36'], [1, '#4a3420']]);
                roundRectPath(ctx, p.x, p.y, p.w, p.h, 6);
                ctx.fill();
                ctx.fillStyle = '#4d7c0f';
                roundRectPath(ctx, p.x - 2, p.y - 2, p.w + 4, 9, 5);
                ctx.fill();
                ctx.fillStyle = '#a3e635';
                ctx.fillRect(p.x + 2, p.y - 2, p.w - 4, 2);
                for (let x = p.x; x < p.x + p.w; x += 6) {
                    const h = 3 + rand() * 5;
                    ctx.fillStyle = rand() < 0.5 ? '#65a30d' : '#bef264';
                    ctx.beginPath();
                    ctx.moveTo(x, p.y);
                    ctx.lineTo(x + 2, p.y - h);
                    ctx.lineTo(x + 4, p.y);
                    ctx.closePath();
                    ctx.fill();
                }
            },
            back(r, ctx, t) {
                (r.decor.falls || []).forEach((f, i) => {
                    if (!(f.h > 10)) return;
                    const left = f.x - f.w / 2;
                    // Body: brightest at the lip, thinning into mist at the bottom.
                    const body = ctx.createLinearGradient(0, f.y, 0, f.y + f.h);
                    body.addColorStop(0, 'rgba(225, 255, 250, 0.42)');
                    body.addColorStop(0.7, 'rgba(200, 245, 240, 0.22)');
                    body.addColorStop(1, 'rgba(200, 245, 240, 0.06)');
                    ctx.fillStyle = body;
                    ctx.fillRect(left, f.y, f.w, f.h);
                    // Thin streaks in staggered lanes and speeds so it reads as falling water.
                    ctx.save();
                    ctx.beginPath();
                    ctx.rect(left, f.y, f.w, f.h);
                    ctx.clip();
                    for (let k = 0; k < 9; k++) {
                        const lane = (k * 0.37 + i * 0.13) % 1;
                        const speed = 150 + (k % 4) * 45;
                        const len = 22 + (k % 3) * 18;
                        const yy = f.y - len + ((t * speed + k * 53 + i * 41) % (f.h + len));
                        ctx.fillStyle = `rgba(255, 255, 255, ${0.32 + (k % 3) * 0.12})`;
                        ctx.fillRect(left + 1 + lane * (f.w - 3), yy, 1.6, len);
                    }
                    ctx.restore();
                    softCircle(ctx, f.x, f.y + f.h, 34 + 4 * Math.sin(t * 3 + i), '#ffffff', 0.35);
                });
            }
        },

        'Lava Caverns': {
            sky(r, ctx, rand) {
                const { width: W, height: H, floorY: F } = r;
                ctx.fillStyle = vgrad(ctx, 0, H, [[0, '#120404'], [0.5, '#2e0b07'], [0.85, '#5c180b'], [1, '#8a2a0c']]);
                ctx.fillRect(0, 0, W, H);
                for (let i = 0; i < 70; i++) {
                    ctx.fillStyle = `rgba(0, 0, 0, ${0.08 + rand() * 0.14})`;
                    ctx.beginPath();
                    ctx.ellipse(rand() * W, rand() * F, 20 + rand() * 70, 10 + rand() * 40, rand() * Math.PI, 0, TAU);
                    ctx.fill();
                }
                r.decor.falls = [];
                for (let i = 0; i < 3; i++) {
                    const x = W * (0.15 + i * 0.35) + (rand() - 0.5) * 80;
                    const top = 40 + rand() * 80;
                    const w = 18 + rand() * 14;
                    r.decor.falls.push({ x, top, w });
                    ctx.fillStyle = vgrad(ctx, top, F, [[0, 'rgba(255, 120, 40, 0.15)'], [1, 'rgba(255, 150, 60, 0.45)']]);
                    ctx.fillRect(x - w, top, w * 2, F - top);
                }
                ctx.fillStyle = '#1a0605';
                for (let i = 0; i < 3; i++) {
                    const x = W * (0.08 + i * 0.42) + rand() * 60;
                    const w = 50 + rand() * 40;
                    ctx.beginPath();
                    ctx.moveTo(x, 0);
                    ctx.lineTo(x + w, 0);
                    ctx.lineTo(x + w * 0.8, F * 0.45);
                    ctx.lineTo(x + w * 1.05, F);
                    ctx.lineTo(x - w * 0.05, F);
                    ctx.lineTo(x + w * 0.2, F * 0.5);
                    ctx.closePath();
                    ctx.globalAlpha = 0.55;
                    ctx.fill();
                    ctx.globalAlpha = 1;
                }
                for (let x = -10; x < W; x += 16 + rand() * 34) {
                    const len = 26 + rand() * (rand() < 0.2 ? 150 : 70);
                    const w = 14 + rand() * 26;
                    ctx.fillStyle = '#1b0705';
                    ctx.beginPath();
                    ctx.moveTo(x, 0);
                    ctx.lineTo(x + w, 0);
                    ctx.lineTo(x + w * (0.4 + rand() * 0.2), len);
                    ctx.closePath();
                    ctx.fill();
                    ctx.strokeStyle = 'rgba(255, 120, 60, 0.16)';
                    ctx.lineWidth = 1.5;
                    ctx.stroke();
                }
                ctx.fillStyle = '#140504';
                ctx.fillRect(0, 0, W, 12);
                for (let x = 0; x <= W; x += 150) softCircle(ctx, x, F, 170, '#ff6a1a', 0.28);
            },
            ground(r, ctx, rand) {
                const { width: W, height: H, floorY: F } = r;
                ctx.fillStyle = vgrad(ctx, F, H, [[0, '#ffb02e'], [0.18, '#f97316'], [0.6, '#b4320c'], [1, '#6b1d0b']]);
                ctx.fillRect(0, F, W, H - F);
                for (let x = rand() * 40; x < W;) {
                    const w = 50 + rand() * 90;
                    const y = F + 16 + rand() * 58;
                    ctx.fillStyle = 'rgba(60, 16, 8, 0.72)';
                    roundRectPath(ctx, x, y, w, 9 + rand() * 14, 6);
                    ctx.fill();
                    ctx.fillStyle = 'rgba(255, 200, 120, 0.25)';
                    ctx.fillRect(x + 6, y, w - 12, 2);
                    x += w + 20 + rand() * 60;
                }
            },
            platform(r, ctx, p, rand) {
                slabShadow(ctx, p, 0.35);
                ctx.fillStyle = vgrad(ctx, p.y, p.y + p.h, [[0, '#5b4640'], [0.4, '#3a2a26'], [1, '#1a1110']]);
                ctx.beginPath();
                ctx.moveTo(p.x, p.y + p.h);
                ctx.lineTo(p.x, p.y + 3);
                for (let x = p.x; x <= p.x + p.w; x += 12) ctx.lineTo(Math.min(p.x + p.w, x), p.y + rand() * 3);
                ctx.lineTo(p.x + p.w, p.y + p.h);
                ctx.closePath();
                ctx.fill();
                ctx.fillStyle = '#1a1110';
                for (let x = p.x + 8; x < p.x + p.w - 8; x += 18 + rand() * 26) {
                    const len = 6 + rand() * 16;
                    ctx.beginPath();
                    ctx.moveTo(x - 5, p.y + p.h - 1);
                    ctx.lineTo(x + 5, p.y + p.h - 1);
                    ctx.lineTo(x, p.y + p.h + len);
                    ctx.closePath();
                    ctx.fill();
                }
                ctx.strokeStyle = 'rgba(255, 140, 50, 0.7)';
                ctx.lineWidth = 1.5;
                for (let k = 0; k < Math.max(1, p.w / 70); k++) {
                    let x = p.x + 10 + rand() * (p.w - 20);
                    let y = p.y + p.h - 2;
                    ctx.beginPath();
                    ctx.moveTo(x, y);
                    for (let s = 0; s < 3; s++) {
                        x += (rand() - 0.5) * 14;
                        y -= 3 + rand() * 4;
                        ctx.lineTo(x, y);
                    }
                    ctx.stroke();
                }
                ctx.fillStyle = 'rgba(255, 190, 140, 0.25)';
                ctx.fillRect(p.x + 2, p.y + 1, p.w - 4, 2);
            },
            back(r, ctx, t) {
                const F = r.floorY;
                ctx.save();
                ctx.globalCompositeOperation = 'lighter';
                (r.decor.falls || []).forEach((f, i) => {
                    const g = ctx.createLinearGradient(f.x - f.w / 2, 0, f.x + f.w / 2, 0);
                    g.addColorStop(0, 'rgba(249, 115, 22, 0)');
                    g.addColorStop(0.5, 'rgba(253, 186, 116, 0.55)');
                    g.addColorStop(1, 'rgba(249, 115, 22, 0)');
                    ctx.fillStyle = g;
                    ctx.fillRect(f.x - f.w / 2, f.top, f.w, F - f.top);
                    // Slow, thick streaks in staggered lanes: molten rock rather than dashes.
                    const span = F - f.top;
                    ctx.save();
                    ctx.beginPath();
                    ctx.rect(f.x - f.w / 2, f.top, f.w, span);
                    ctx.clip();
                    for (let k = 0; k < 8; k++) {
                        const lane = ((k * 0.41 + i * 0.17) % 1) - 0.5;
                        const speed = 80 + (k % 4) * 28;
                        const len = 40 + (k % 3) * 30;
                        const yy = f.top - len + ((t * speed + k * 71 + i * 33) % (span + len));
                        const sw = 2 + (k % 2) * 1.5;
                        ctx.fillStyle = `rgba(255, 236, 170, ${0.26 + (k % 3) * 0.1})`;
                        ctx.fillRect(f.x + lane * f.w * 0.5 - sw / 2, yy, sw, len);
                    }
                    ctx.restore();
                    FX.drawGlow(ctx, f.x, F - 12, 90, '#fb923c', 0.45 + 0.1 * Math.sin(t * 3 + i));
                });
                const pulse = 0.5 + 0.5 * Math.sin(t * 1.6);
                for (let x = 80; x < r.width; x += 220) FX.drawGlow(ctx, x, F - 20, 150, '#ea580c', 0.12 + pulse * 0.1);
                ctx.restore();
            },
            front(r, ctx, t) {
                const W = r.width;
                const F = r.floorY;
                ctx.save();
                ctx.globalCompositeOperation = 'lighter';
                ctx.strokeStyle = 'rgba(255, 230, 150, 0.55)';
                ctx.lineWidth = 3;
                ctx.beginPath();
                for (let x = 0; x <= W; x += 16) {
                    const y = F + 3 + Math.sin(x * 0.035 + t * 2.2) * 2.5 + Math.sin(x * 0.011 - t * 1.3) * 2;
                    if (x === 0) ctx.moveTo(x, y);
                    else ctx.lineTo(x, y);
                }
                ctx.stroke();
                for (let x = 60; x < W; x += 130) {
                    FX.drawGlow(ctx, x + Math.sin(t * 0.7 + x) * 24, F + 16, 70, '#fb923c', 0.22 + 0.14 * Math.sin(t * 2 + x * 0.1));
                }
                for (let i = 0; i < 7; i++) {
                    const phase = t * 0.55 + i * 0.37;
                    const cycle = phase % 1;
                    const slot = Math.floor(phase);
                    const bx = (i * 211.7 + slot * 397.3) % W;
                    const by = F + 22 + ((i * 17 + slot * 7) % 52);
                    ctx.globalAlpha = 1 - cycle;
                    ctx.strokeStyle = '#fde68a';
                    ctx.lineWidth = 2;
                    ctx.beginPath();
                    ctx.arc(bx, by, 3 + cycle * 8, 0, TAU);
                    ctx.stroke();
                }
                ctx.globalAlpha = 1;
                r.platforms.forEach((p, i) => {
                    const glow = 0.18 + 0.1 * Math.sin(t * 2.4 + i * 1.7);
                    for (let x = p.x + 30; x < p.x + p.w; x += 70) FX.drawGlow(ctx, x, p.y + p.h + 4, 36, '#f97316', glow);
                });
                ctx.restore();
            }
        },

        'Celestial Tower': {
            sky(r, ctx, rand) {
                const { width: W, height: H, floorY: F } = r;
                ctx.fillStyle = vgrad(ctx, 0, F, [[0, '#070b2e'], [0.45, '#16206a'], [0.8, '#2c2a82'], [1, '#3d2f8f']]);
                ctx.fillRect(0, 0, W, H);
                for (let i = 0; i < 9; i++) {
                    softCircle(ctx, rand() * W, rand() * F * 0.8, 160 + rand() * 180, i % 3 === 0 ? '#22d3ee' : '#a855f7', 0.08 + rand() * 0.06);
                }
                stars(ctx, rand, 240, W, F);
                const mx = W * 0.8;
                const my = H * 0.17;
                softCircle(ctx, mx, my, 150, '#e0e7ff', 0.35);
                ctx.fillStyle = '#f8fafc';
                ctx.beginPath();
                ctx.arc(mx, my, 44, 0, TAU);
                ctx.fill();
                ctx.fillStyle = '#121a5a';
                ctx.beginPath();
                ctx.arc(mx + 18, my - 10, 40, 0, TAU);
                ctx.fill();

                const cx = W / 2;
                ctx.fillStyle = 'rgba(12, 18, 70, 0.85)';
                ctx.beginPath();
                ctx.moveTo(cx - 90, F);
                ctx.lineTo(cx - 60, F * 0.35);
                ctx.lineTo(cx - 24, F * 0.3);
                ctx.lineTo(cx, F * 0.08);
                ctx.lineTo(cx + 24, F * 0.3);
                ctx.lineTo(cx + 60, F * 0.35);
                ctx.lineTo(cx + 90, F);
                ctx.closePath();
                ctx.fill();
                for (let i = 0; i < 16; i++) {
                    ctx.fillStyle = `rgba(253, 230, 138, ${0.25 + rand() * 0.45})`;
                    ctx.fillRect(cx - 40 + rand() * 80, F * 0.36 + rand() * F * 0.55, 4, 7);
                }
                r.decor.twinkles = [];
                for (let i = 0; i < 36; i++) {
                    r.decor.twinkles.push({ x: rand() * W, y: rand() * F * 0.85, phase: rand() * TAU, speed: 1.5 + rand() * 3 });
                }
                r.decor.pillars = [];
                for (let x = 170; x < W; x += 260) r.decor.pillars.push(x + 17);
            },
            ground(r, ctx, rand) {
                const { width: W, height: H, floorY: F } = r;
                ctx.fillStyle = vgrad(ctx, F, H, [[0, '#f1f5f9'], [0.15, '#cbd5e1'], [1, '#3b4658']]);
                ctx.fillRect(0, F, W, H - F);
                ctx.fillStyle = '#bfdbfe';
                ctx.fillRect(0, F, W, 3);
                ctx.fillStyle = '#fcd34d';
                ctx.fillRect(0, F + 14, W, 2);
                ctx.strokeStyle = 'rgba(96, 165, 250, 0.45)';
                ctx.fillStyle = 'rgba(191, 219, 254, 0.8)';
                ctx.lineWidth = 1.2;
                for (let c = 0; c < 6; c++) {
                    let x = rand() * W;
                    let y = F + 30 + rand() * 50;
                    ctx.beginPath();
                    ctx.moveTo(x, y);
                    const pts = [[x, y]];
                    for (let k = 0; k < 4; k++) {
                        x += 20 + rand() * 40;
                        y = F + 26 + rand() * 60;
                        ctx.lineTo(x, y);
                        pts.push([x, y]);
                    }
                    ctx.stroke();
                    pts.forEach(pt => ctx.fillRect(pt[0] - 1.5, pt[1] - 1.5, 3, 3));
                }
            },
            platform(r, ctx, p, rand) {
                slabShadow(ctx, p, 0.22);
                ctx.fillStyle = vgrad(ctx, p.y, p.y + p.h, [[0, '#ffffff'], [0.45, '#dbe3ee'], [1, '#8b9bb4']]);
                roundRectPath(ctx, p.x, p.y, p.w, p.h, 4);
                ctx.fill();
                ctx.fillStyle = '#fcd34d';
                ctx.fillRect(p.x + 3, p.y, p.w - 6, 2);
                ctx.fillStyle = 'rgba(59, 130, 246, 0.45)';
                for (let x = p.x + 12; x < p.x + p.w - 12; x += 22 + rand() * 10) {
                    ctx.fillRect(x, p.y + p.h / 2 - 3, 2, 6);
                    ctx.fillRect(x - 3, p.y + p.h / 2 - 1, 8, 2);
                }
            },
            back(r, ctx, t) {
                const F = r.floorY;
                ctx.save();
                ctx.globalCompositeOperation = 'lighter';
                (r.decor.pillars || []).forEach((x, i) => {
                    const a = 0.07 + 0.05 * Math.sin(t * 1.3 + i);
                    const g = ctx.createLinearGradient(x - 34, 0, x + 34, 0);
                    g.addColorStop(0, 'rgba(219, 234, 254, 0)');
                    g.addColorStop(0.5, `rgba(219, 234, 254, ${a})`);
                    g.addColorStop(1, 'rgba(219, 234, 254, 0)');
                    ctx.fillStyle = g;
                    ctx.fillRect(x - 34, 0, 68, F);
                });
                (r.decor.twinkles || []).forEach(s => {
                    const a = 0.5 + 0.5 * Math.sin(t * s.speed + s.phase);
                    FX.drawGlow(ctx, s.x, s.y, 4 + 7 * a, '#e0f2fe', a * 0.85, true);
                });
                const cycle = t / 4.3;
                const k = cycle % 1;
                if (k < 0.22) {
                    const idx = Math.floor(cycle);
                    const sx = (idx * 397) % r.width;
                    const sy = 40 + (idx * 131) % (F * 0.3);
                    const p = k / 0.22;
                    const hx = sx + p * 320;
                    const hy = sy + p * 120;
                    ctx.globalAlpha = 1 - p;
                    ctx.strokeStyle = '#ffffff';
                    ctx.lineWidth = 2;
                    ctx.beginPath();
                    ctx.moveTo(hx, hy);
                    ctx.lineTo(hx - 110, hy - 41);
                    ctx.stroke();
                    FX.drawGlow(ctx, hx, hy, 12, '#ffffff', 1, true);
                }
                ctx.restore();
            },
            front(r, ctx, t) {
                ctx.save();
                ctx.globalCompositeOperation = 'lighter';
                r.platforms.forEach((p, i) => {
                    const a = 0.22 + 0.18 * Math.sin(t * 2 + i * 0.9);
                    ctx.fillStyle = `rgba(125, 211, 252, ${a})`;
                    ctx.fillRect(p.x + 6, p.y + p.h / 2 - 1, p.w - 12, 2);
                });
                ctx.restore();
            }
        },

        'Chaos Bridges': {
            sky(r, ctx, rand) {
                const { width: W, height: H, floorY: F } = r;
                ctx.fillStyle = vgrad(ctx, 0, F, [[0, '#07080f'], [0.4, '#1a1628'], [0.75, '#3a1a33'], [1, '#6b2a1c']]);
                ctx.fillRect(0, 0, W, H);
                for (let i = 0; i < 24; i++) softCircle(ctx, rand() * W, rand() * F * 0.3, 90 + rand() * 120, '#0e0b16', 0.85);
                ctx.fillStyle = '#120e18';
                for (let i = 0; i < 6; i++) {
                    const x = rand() * W;
                    const w = 40 + rand() * 60;
                    const top = F * (0.45 + rand() * 0.3);
                    ctx.beginPath();
                    ctx.moveTo(x, F);
                    ctx.lineTo(x, top + 10);
                    ctx.lineTo(x + w * 0.3, top);
                    ctx.lineTo(x + w * 0.5, top + 18);
                    ctx.lineTo(x + w * 0.75, top - 6);
                    ctx.lineTo(x + w, top + 14);
                    ctx.lineTo(x + w, F);
                    ctx.closePath();
                    ctx.fill();
                }
                for (let i = 0; i < 10; i++) {
                    const x = rand() * W;
                    const y = F * (0.2 + rand() * 0.5);
                    const s = 10 + rand() * 24;
                    ctx.fillStyle = '#1b1522';
                    ctx.beginPath();
                    ctx.moveTo(x - s, y);
                    ctx.lineTo(x + s, y);
                    ctx.lineTo(x + s * 0.2, y + s * 1.3);
                    ctx.closePath();
                    ctx.fill();
                    ctx.strokeStyle = 'rgba(244, 114, 182, 0.3)';
                    ctx.lineWidth = 1.5;
                    ctx.beginPath();
                    ctx.moveTo(x - s, y);
                    ctx.lineTo(x + s, y);
                    ctx.stroke();
                }
                for (let x = 0; x <= W; x += 160) softCircle(ctx, x, F, 160, '#f97316', 0.22);
                r.decor.storm = makeClouds(rand, 6, {
                    width: W, yMin: -40, yMax: F * 0.22, scaleMin: 0.9, scaleMax: 1.6,
                    speedMin: 10, speedMax: 24, alphaMin: 0.6, alphaMax: 0.9,
                    top: '#2a2338', bottom: '#120f1c', dir: -1
                });
                r.nextBolt = 2;
                r.boltT = -10;
            },
            ground(r, ctx, rand) {
                const { width: W, height: H, floorY: F } = r;
                ctx.fillStyle = vgrad(ctx, F, H, [[0, '#3b1d1a'], [0.3, '#2a1412'], [1, '#120808']]);
                ctx.fillRect(0, F, W, H - F);
                ctx.fillStyle = 'rgba(253, 186, 116, 0.35)';
                ctx.fillRect(0, F, W, 2);
                r.decor.fissures = [];
                for (let i = 0; i < 9; i++) {
                    const pts = [];
                    let x = rand() * W;
                    let y = F + 8 + rand() * 20;
                    pts.push([x, y]);
                    for (let k = 0; k < 6; k++) {
                        x += 14 + rand() * 30;
                        y = Math.min(H - 6, Math.max(F + 6, y + (rand() - 0.4) * 18));
                        pts.push([x, y]);
                    }
                    r.decor.fissures.push(pts);
                    ctx.strokeStyle = 'rgba(249, 115, 22, 0.55)';
                    ctx.lineWidth = 2;
                    ctx.beginPath();
                    pts.forEach((pt, k) => (k ? ctx.lineTo(pt[0], pt[1]) : ctx.moveTo(pt[0], pt[1])));
                    ctx.stroke();
                }
            },
            platform(r, ctx, p, rand) {
                slabShadow(ctx, p, 0.3);
                ctx.fillStyle = '#4a2c14';
                ctx.fillRect(p.x - 4, p.y + p.h - 6, p.w + 8, 5);
                const plank = 16;
                for (let x = p.x; x < p.x + p.w; x += plank) {
                    const w = Math.min(plank - 2, p.x + p.w - x);
                    const shade = rand();
                    ctx.fillStyle = shade < 0.33 ? '#8b5a2b' : (shade < 0.66 ? '#7a4a22' : '#9a6a38');
                    ctx.fillRect(x, p.y + 1, w, p.h - 6);
                    ctx.fillStyle = 'rgba(255, 220, 170, 0.25)';
                    ctx.fillRect(x, p.y + 1, w, 2);
                    ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
                    ctx.fillRect(x, p.y + p.h - 7, w, 2);
                }
                ctx.fillStyle = '#3b2412';
                ctx.fillRect(p.x - 6, p.y - 22, 6, p.h + 22);
                ctx.fillRect(p.x + p.w, p.y - 22, 6, p.h + 22);
                ctx.strokeStyle = '#c8a46a';
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(p.x - 3, p.y - 18);
                ctx.quadraticCurveTo(p.x + p.w / 2, p.y - 4, p.x + p.w + 3, p.y - 18);
                ctx.stroke();
                ctx.lineWidth = 1.2;
                const ties = Math.max(2, Math.round(p.w / 40));
                for (let k = 1; k < ties; k++) {
                    const tx = p.x + (k / ties) * p.w;
                    const u = k / ties;
                    const ropeY = (1 - u) * (1 - u) * (p.y - 18) + 2 * (1 - u) * u * (p.y - 4) + u * u * (p.y - 18);
                    ctx.beginPath();
                    ctx.moveTo(tx, ropeY);
                    ctx.lineTo(tx, p.y + 1);
                    ctx.stroke();
                }
            },
            back(r, ctx, t) {
                drawClouds(ctx, r.decor.storm || [], r.width, t);
                if (t >= r.nextBolt) {
                    r.nextBolt = t + 1.8 + Math.random() * 3.4;
                    r.boltT = t;
                    r.boltX = 80 + Math.random() * (r.width - 160);
                    r.boltEnd = r.floorY * (0.35 + Math.random() * 0.3);
                }
                const age = t - r.boltT;
                if (age >= 0 && age < 0.28) {
                    const k = 1 - age / 0.28;
                    r.flash = Math.max(r.flash, k);
                    ctx.save();
                    ctx.globalCompositeOperation = 'lighter';
                    ctx.globalAlpha = k;
                    FX.drawBolt(ctx, r.boltX, 0, r.boltX + (Math.random() - 0.5) * 120, r.boltEnd, '#f9a8d4', 3, 34, 3);
                    FX.drawGlow(ctx, r.boltX, 40, 220, '#f472b6', 0.35 * k);
                    ctx.restore();
                }
            },
            front(r, ctx, t) {
                ctx.save();
                ctx.globalCompositeOperation = 'lighter';
                ctx.lineWidth = 3;
                (r.decor.fissures || []).forEach((pts, i) => {
                    const a = 0.18 + 0.22 * (0.5 + 0.5 * Math.sin(t * 2.2 + i * 1.3));
                    ctx.strokeStyle = `rgba(244, 114, 182, ${a})`;
                    ctx.beginPath();
                    pts.forEach((pt, k) => (k ? ctx.lineTo(pt[0], pt[1]) : ctx.moveTo(pt[0], pt[1])));
                    ctx.stroke();
                });
                ctx.restore();
            }
        },

        'Titan Expanse': {
            sky(r, ctx, rand) {
                const { width: W, height: H, floorY: F } = r;
                ctx.fillStyle = vgrad(ctx, 0, F, [[0, '#0b1640'], [0.45, '#1e3a6e'], [0.75, '#4a6b6a'], [1, '#2f5a3a']]);
                ctx.fillRect(0, 0, W, H);
                stars(ctx, rand, 160, W, F * 0.4);
                softCircle(ctx, W * 0.5, F * 0.6, W * 0.32, '#fde68a', 0.35);
                ctx.fillStyle = 'rgba(254, 243, 199, 0.85)';
                ctx.beginPath();
                ctx.arc(W * 0.5, F * 0.6, 95, 0, TAU);
                ctx.fill();
                ridge(ctx, rand, W, F * 0.72, 240, 70, '#22345c', F);
                ridge(ctx, rand, W, F * 0.83, 160, 50, '#1d3b3a', F);

                r.decor.runes = [];
                for (let x = 220; x < W; x += 360) {
                    const top = 180 + rand() * 60;
                    const bottom = F - 80;
                    const w = 150;
                    ctx.fillStyle = vgrad(ctx, top, bottom, [[0, '#3b4a48'], [1, '#1f2b2a']]);
                    ctx.beginPath();
                    ctx.moveTo(x + 10, bottom);
                    ctx.lineTo(x + 18, top + 30);
                    ctx.lineTo(x + w * 0.5, top);
                    ctx.lineTo(x + w - 18, top + 30);
                    ctx.lineTo(x + w - 10, bottom);
                    ctx.closePath();
                    ctx.fill();
                    ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
                    ctx.fillRect(x + 22, top + 34, 10, bottom - top - 40);
                    ctx.strokeStyle = 'rgba(15, 23, 22, 0.6)';
                    ctx.lineWidth = 3;
                    for (let y = top + 90; y < bottom - 30; y += 70 + rand() * 40) {
                        ctx.beginPath();
                        ctx.moveTo(x + 20, y);
                        ctx.lineTo(x + w - 20, y + (rand() - 0.5) * 6);
                        ctx.stroke();
                    }
                    for (let k = 0; k < 3; k++) {
                        r.decor.runes.push({ x: x + w / 2, y: top + 70 + k * ((bottom - top - 120) / 3), phase: rand() * TAU });
                    }
                }
                hills(ctx, rand, W, F - 40, 90, 10, '#25502f', F);
                r.decor.clouds = makeClouds(rand, 8, {
                    width: W, yMin: 60, yMax: F * 0.4, scaleMin: 1.2, scaleMax: 2.4,
                    speedMin: 8, speedMax: 20, alphaMin: 0.25, alphaMax: 0.5,
                    top: '#cbd5e1', bottom: '#64748b'
                });
            },
            ground(r, ctx, rand) {
                const { width: W, height: H, floorY: F } = r;
                // Dusk-lit grass to match the twilight sky.
                ctx.fillStyle = vgrad(ctx, F, H, [[0, '#3d8a4c'], [0.2, '#2a6a3a'], [1, '#143820']]);
                ctx.fillRect(0, F, W, H - F);
                ctx.fillStyle = 'rgba(170, 220, 170, 0.7)';
                ctx.fillRect(0, F, W, 3);
                for (let x = 0; x < W; x += 6) {
                    const h = 5 + rand() * 9;
                    ctx.fillStyle = rand() < 0.5 ? '#256b37' : '#4b9a5a';
                    ctx.beginPath();
                    ctx.moveTo(x, F + 2);
                    ctx.lineTo(x + 2 + rand() * 2, F - h);
                    ctx.lineTo(x + 5, F + 2);
                    ctx.closePath();
                    ctx.fill();
                }
                for (let i = 0; i < 60; i++) {
                    ctx.fillStyle = rand() < 0.5 ? 'rgba(254, 249, 195, 0.6)' : 'rgba(255, 255, 255, 0.5)';
                    ctx.beginPath();
                    ctx.arc(rand() * W, F + 10 + rand() * (H - F - 16), 2 + rand() * 2, 0, TAU);
                    ctx.fill();
                }
            },
            platform(r, ctx, p, rand) {
                stoneSlab(ctx, p, rand, { top: '#b6c2b0', face: '#6b7a68', dark: '#36433a', edge: '#e2f0d9', seam: 'rgba(30, 40, 32, 0.45)' });
                ctx.fillStyle = '#4d7c0f';
                roundRectPath(ctx, p.x - 1, p.y - 2, p.w + 2, 6, 3);
                ctx.fill();
                ctx.fillStyle = 'rgba(77, 124, 15, 0.85)';
                for (let x = p.x + 6; x < p.x + p.w - 6; x += 14 + rand() * 20) {
                    const len = 5 + rand() * 12;
                    roundRectPath(ctx, x, p.y + 2, 4, len, 2);
                    ctx.fill();
                }
            },
            back(r, ctx, t) {
                drawClouds(ctx, r.decor.clouds || [], r.width, t);
                ctx.save();
                ctx.globalCompositeOperation = 'lighter';
                (r.decor.runes || []).forEach(rune => {
                    const a = 0.35 + 0.3 * Math.sin(t * 1.6 + rune.phase);
                    FX.drawGlow(ctx, rune.x, rune.y, 40, '#facc15', a * 0.6);
                    ctx.strokeStyle = `rgba(253, 224, 71, ${a})`;
                    ctx.lineWidth = 3;
                    ctx.beginPath();
                    ctx.moveTo(rune.x, rune.y - 16);
                    ctx.lineTo(rune.x + 12, rune.y);
                    ctx.lineTo(rune.x, rune.y + 16);
                    ctx.lineTo(rune.x - 12, rune.y);
                    ctx.closePath();
                    ctx.moveTo(rune.x, rune.y - 6);
                    ctx.lineTo(rune.x, rune.y + 6);
                    ctx.stroke();
                });
                ctx.restore();
            }
        }
    };

    const STYLES = {
        'Central Arena': { dust: 'rgb(196, 170, 130)', debris: 'rgb(120, 96, 70)', ambient: 'dust', vignette: 0.42 },
        'Sky Pillars': { dust: 'rgb(241, 245, 249)', debris: 'rgb(203, 213, 225)', ambient: 'wind', vignette: 0.18 },
        'Floating Isles': { dust: 'rgb(190, 214, 150)', debris: 'rgb(92, 64, 40)', ambient: 'fireflies', vignette: 0.32 },
        'Lava Caverns': { dust: 'rgb(120, 80, 70)', debris: 'rgb(60, 30, 24)', ambient: 'embers', vignette: 0.5, heat: true },
        'Celestial Tower': { dust: 'rgb(226, 232, 240)', debris: 'rgb(148, 163, 184)', ambient: 'sparkles', vignette: 0.32 },
        'Chaos Bridges': { dust: 'rgb(150, 120, 110)', debris: 'rgb(80, 50, 40)', ambient: 'ash', vignette: 0.48 },
        'Titan Expanse': { dust: 'rgb(200, 210, 170)', debris: 'rgb(90, 80, 60)', ambient: 'pollen', vignette: 0.3 }
    };

    const AMBIENT_RATE = { dust: 5, wind: 2.5, fireflies: 4, embers: 14, sparkles: 5, ash: 9, pollen: 5 };

    class MapRenderer {
        constructor(game) {
            this.game = game;
            this.name = game.mapName;
            this.width = game.width;
            this.height = game.height;
            this.floorY = game.floorY;
            this.platforms = game.platforms || [];
            this.viewWidth = game.viewWidth;
            this.viewHeight = game.viewHeight;
            this.cacheScale = Math.min(1, game.renderScale || 1);
            this.painter = PAINTERS[game.mapArtName || this.name] || PAINTERS['Central Arena'];
            this.style = STYLES[game.mapArtName || this.name] || STYLES['Central Arena'];
            this.dustColor = this.style.dust;
            this.debrisColor = this.style.debris;
            this.decor = {};
            this.ambient = [];
            this.ambientAcc = 0;
            this.flash = 0;
            this.lastTime = null;
            this.ready = false;
            if (typeof FX === 'undefined') return;
            try {
                this.build();
                this.ready = true;
            } catch (error) {
                console.warn('Map backdrop failed; falling back to the simple map art.', error);
            }
        }

        build() {
            const seed = hashString(this.name);
            const sky = makeLayer(this.width, this.height, this.cacheScale);
            this.painter.sky(this, sky.ctx, mulberry32(seed));

            const ground = makeLayer(this.width, this.height, this.cacheScale);
            this.painter.ground(this, ground.ctx, mulberry32(seed ^ 0x9e3779b9));
            if (!this.game.dynamicPlatforms) this.platforms.forEach((p, i) => {
                ground.ctx.save();
                this.painter.platform(this, ground.ctx, p, mulberry32(seed + i * 7919));
                ground.ctx.restore();
            });
            this.skyLayer = sky.canvas;
            this.groundLayer = ground.canvas;
            this.vignette = this.buildVignette();
        }

        buildVignette() {
            const canvas = document.createElement('canvas');
            canvas.width = this.viewWidth;
            canvas.height = this.viewHeight;
            const g = canvas.getContext('2d');
            const w = canvas.width;
            const h = canvas.height;
            const grad = g.createRadialGradient(w / 2, h * 0.48, Math.min(w, h) * 0.38, w / 2, h * 0.5, Math.max(w, h) * 0.75);
            grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
            grad.addColorStop(1, `rgba(0, 0, 0, ${this.style.vignette})`);
            g.fillStyle = grad;
            g.fillRect(0, 0, w, h);
            if (this.style.heat) {
                g.fillStyle = vgrad(g, h * 0.7, h, [[0, 'rgba(255, 90, 20, 0)'], [1, 'rgba(255, 90, 20, 0.16)']]);
                g.fillRect(0, h * 0.7, w, h * 0.3);
            }
            return canvas;
        }

        now() {
            return typeof FX !== 'undefined' ? FX.now : performance.now() / 1000;
        }

        drawBackground(ctx) {
            ctx.drawImage(this.skyLayer, 0, 0, this.width, this.height);
            if (this.painter.back) {
                ctx.save();
                this.painter.back(this, ctx, this.now());
                ctx.restore();
            }
        }

        drawFloor(ctx) {
            ctx.drawImage(this.groundLayer, 0, 0, this.width, this.height);
            if (this.painter.front) {
                ctx.save();
                this.painter.front(this, ctx, this.now());
                ctx.restore();
            }
        }

        drawPlatforms(ctx) {
            if (!this.game.dynamicPlatforms) return;
            this.game.platforms.forEach((platform, index) => {
                ctx.save();
                this.painter.platform(this, ctx, platform, mulberry32(hashString(this.name) + index * 7919));
                ctx.restore();
            });
        }

        spawnAmbient(kind) {
            const W = this.width;
            const F = this.floorY;
            const r = Math.random;
            switch (kind) {
                case 'dust':
                    return { kind, x: r() * W, y: F * (0.3 + r() * 0.65), vx: 8 + r() * 14, vy: (r() - 0.5) * 8, size: 1.5 + r() * 1.8, life: 4 + r() * 3, color: '#ffe4c4', glow: true };
                case 'wind': {
                    const length = 80 + r() * 120;
                    return { kind, x: -length, y: F * (0.1 + r() * 0.85), vx: 650 + r() * 350, vy: 0, size: length, life: (W + length * 2) / 650, color: '#ffffff', streak: true };
                }
                case 'fireflies':
                    return { kind, x: r() * W, y: F * (0.35 + r() * 0.6), vx: (r() - 0.5) * 20, vy: (r() - 0.5) * 14, wobble: 1 + r() * 2, phase: r() * TAU, size: 2 + r() * 2, life: 4 + r() * 4, color: '#d9f99d', glow: true, pulse: true };
                case 'embers':
                    return { kind, x: r() * W, y: F + r() * 30, vx: (r() - 0.5) * 30, vy: -(60 + r() * 90), wobble: 2 + r() * 2, phase: r() * TAU, size: 1.5 + r() * 2.2, life: 2 + r() * 2.5, color: r() < 0.6 ? '#fb923c' : '#fde047', glow: true };
                case 'sparkles':
                    return { kind, x: r() * W, y: r() * F, vx: 0, vy: 6, size: 3 + r() * 4, life: 0.8 + r() * 0.8, color: '#e0f2fe', glow: true, twinkle: true };
                case 'ash':
                    if (r() < 0.25) return { kind, x: r() * W, y: F, vx: (r() - 0.5) * 30, vy: -(80 + r() * 80), size: 1.5 + r() * 1.5, life: 1.5 + r(), color: '#f472b6', glow: true };
                    return { kind, x: r() * W, y: -10, vx: (r() - 0.5) * 30, vy: 30 + r() * 40, wobble: 1.5, phase: r() * TAU, size: 2 + r() * 2, life: (F + 10) / 45, color: 'rgba(148, 140, 150, 0.7)', glow: false };
                case 'pollen':
                default:
                    return { kind, x: r() * W, y: F * (0.4 + r() * 0.55), vx: 10 + r() * 16, vy: (r() - 0.5) * 8, wobble: 1 + r(), phase: r() * TAU, size: 1.8 + r() * 1.6, life: 5 + r() * 3, color: '#fde68a', glow: true };
            }
        }

        updateAmbient(dt) {
            // Effects quality (Settings) thins the ambient motes too.
            const quality = global.Settings ? global.Settings.get('effectsQuality') : 'high';
            const density = quality === 'low' ? 0.3 : (quality === 'medium' ? 0.65 : 1);
            const rate = (AMBIENT_RATE[this.style.ambient] || 0) * (this.width / 1280) * density;
            this.ambientAcc = Math.min(4, this.ambientAcc + rate * dt);
            while (this.ambientAcc >= 1) {
                this.ambientAcc -= 1;
                if (this.ambient.length < 90 * density) {
                    const p = this.spawnAmbient(this.style.ambient);
                    p.age = 0;
                    p.maxLife = p.life;
                    this.ambient.push(p);
                }
            }
            const t = this.now();
            for (let i = this.ambient.length - 1; i >= 0; i--) {
                const p = this.ambient[i];
                p.life -= dt;
                p.age += dt;
                if (p.life <= 0) {
                    this.ambient.splice(i, 1);
                    continue;
                }
                p.x += p.vx * dt;
                p.y += p.vy * dt;
                if (p.wobble) p.x += Math.sin(t * p.wobble + p.phase) * 14 * dt;
            }
            this.flash = Math.max(0, this.flash - dt * 3.5);
        }

        drawForeground(ctx) {
            const t = this.now();
            const dt = this.lastTime === null ? 0 : Math.max(0, Math.min(0.05, t - this.lastTime));
            this.lastTime = t;
            if (dt > 0) this.updateAmbient(dt);
            if (!this.ambient.length) return;

            ctx.save();
            this.ambient.forEach(p => {
                // Solid flakes only (ash); glows and wind streaks are drawn in the additive pass below.
                if (p.glow || p.streak) return;
                const fade = Math.min(1, p.age / 0.5, p.life / 0.8);
                ctx.globalAlpha = fade;
                ctx.fillStyle = p.color;
                ctx.fillRect(p.x, p.y, p.size, p.size);
            });
            ctx.globalCompositeOperation = 'lighter';
            this.ambient.forEach(p => {
                if (!p.glow && !p.streak) return;
                let fade = Math.min(1, p.age / 0.5, p.life / 0.8);
                if (p.streak) {
                    ctx.globalAlpha = 0.35;
                    ctx.strokeStyle = p.color;
                    ctx.lineWidth = 1.5;
                    ctx.beginPath();
                    ctx.moveTo(p.x, p.y);
                    ctx.lineTo(p.x + p.size, p.y);
                    ctx.stroke();
                    return;
                }
                let size = p.size;
                if (p.pulse) fade *= 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * 3 + p.phase));
                if (p.twinkle) {
                    const k = p.age / p.maxLife;
                    size = p.size * Math.sin(k * Math.PI);
                    fade = 1;
                }
                ctx.globalAlpha = 1;
                FX.drawGlow(ctx, p.x, p.y, size * 2.6, p.color, fade * 0.9, true);
            });
            ctx.restore();
        }

        drawScreen(ctx) {
            if (this.vignette) ctx.drawImage(this.vignette, 0, 0, this.viewWidth, this.viewHeight);
            if (this.flash > 0.01) {
                ctx.save();
                ctx.fillStyle = `rgba(244, 114, 182, ${this.flash * 0.1})`;
                ctx.fillRect(0, 0, this.viewWidth, this.viewHeight);
                ctx.restore();
            }
        }
    }

    global.MapRenderer = MapRenderer;
})(window);
