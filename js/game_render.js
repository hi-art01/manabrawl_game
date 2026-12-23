// Drawing: camera, background, floor, platforms, hazards, entities and the DOM HUD.
Game.install(class GameRender {
    drawBackground() {
        if (this.mapRenderer) {
            this.mapRenderer.drawBackground(this.ctx);
            return;
        }
        const theme = this.mapTheme;
        const bg = this.ctx.createLinearGradient(0, 0, 0, this.height);
        bg.addColorStop(0, theme.skyTop);
        bg.addColorStop(1, theme.skyBottom);
        this.ctx.fillStyle = bg;
        this.ctx.fillRect(0, 0, this.width, this.height);

        this.ctx.fillStyle = theme.accent;
        this.ctx.beginPath();
        this.ctx.arc(170, 130, 100, 0, Math.PI * 2);
        this.ctx.fill();
        this.ctx.beginPath();
        this.ctx.arc(this.width - 180, 170, 140, 0, Math.PI * 2);
        this.ctx.fill();

        this.ctx.fillStyle = theme.haze;
        const hazeCount = Math.ceil(this.width / 260) + 1;
        for (let i = 0; i < hazeCount; i++) {
            const x = (i * 260) - 40;
            const y = 80 + (i % 2) * 90;
            this.ctx.fillRect(x, y, 220, 24);
        }

        this.drawMapIdentityBackground();
    }

    drawMapIdentityBackground() {
        const pulse = 0.5 + Math.sin(this.mapPulse * 2.4) * 0.5;
        this.ctx.save();
        if (this.mapName === 'Sky Pillars') {
            this.ctx.strokeStyle = `rgba(14, 165, 233, ${0.14 + pulse * 0.12})`;
            this.ctx.lineWidth = 3;
            for (let y = 150; y < this.floorY; y += 95) {
                this.ctx.beginPath();
                this.ctx.moveTo(0, y);
                for (let x = 0; x <= this.width; x += 80) {
                    this.ctx.lineTo(x, y + Math.sin(this.mapPulse * 3 + x * 0.02) * 18);
                }
                this.ctx.stroke();
            }
        } else if (this.mapName === 'Lava Caverns') {
            this.ctx.fillStyle = `rgba(251, 146, 60, ${0.18 + pulse * 0.12})`;
            for (let x = 0; x < this.width; x += 80) {
                const h = 20 + Math.sin(this.mapPulse * 4 + x * 0.03) * 10;
                this.ctx.fillRect(x, this.floorY + 18 - h, 42, h);
            }
        } else if (this.mapName === 'Floating Isles') {
            this.ctx.fillStyle = `rgba(190, 242, 100, ${0.16 + pulse * 0.08})`;
            for (let i = 0; i < 18; i++) {
                const x = (i * 173 + this.mapPulse * 18) % this.width;
                const y = 110 + (i % 5) * 92;
                this.ctx.beginPath();
                this.ctx.arc(x, y, 8 + (i % 3) * 4, 0, Math.PI * 2);
                this.ctx.fill();
            }
        } else if (this.mapName === 'Celestial Tower') {
            this.ctx.fillStyle = `rgba(219, 234, 254, ${0.12 + pulse * 0.12})`;
            for (let x = 170; x < this.width; x += 260) {
                this.ctx.fillRect(x, 0, 34, this.floorY);
            }
        } else if (this.mapName === 'Chaos Bridges') {
            this.ctx.strokeStyle = `rgba(244, 114, 182, ${0.18 + pulse * 0.15})`;
            this.ctx.lineWidth = 2;
            for (let i = 0; i < 8; i++) {
                this.ctx.beginPath();
                const y = 130 + i * 72;
                this.ctx.moveTo(0, y);
                this.ctx.lineTo(this.width, y + Math.sin(this.mapPulse * 5 + i) * 45);
                this.ctx.stroke();
            }
        } else if (this.mapName === 'Titan Expanse') {
            this.ctx.strokeStyle = `rgba(250, 204, 21, ${0.12 + pulse * 0.08})`;
            this.ctx.lineWidth = 6;
            for (let x = 220; x < this.width; x += 360) {
                this.ctx.strokeRect(x, 180, 150, this.floorY - 260);
            }
        }
        this.ctx.restore();
    }

    drawFloor() {
        if (this.mapRenderer) {
            this.mapRenderer.drawFloor(this.ctx);
            return;
        }
        const theme = this.mapTheme;
        const floorGradient = this.ctx.createLinearGradient(0, this.floorY, 0, this.height);
        floorGradient.addColorStop(0, theme.floorTop);
        floorGradient.addColorStop(1, theme.floorBottom);
        this.ctx.fillStyle = floorGradient;
        this.ctx.fillRect(0, this.floorY, this.width, 100);
        this.ctx.fillStyle = 'rgba(255,255,255,0.12)';
        this.ctx.fillRect(0, this.floorY, this.width, 6);
    }

    drawPlatforms() {
        if (this.mapRenderer) {
            this.mapRenderer.drawPlatforms(this.ctx);
            return;
        }
        const theme = this.mapTheme;
        this.platforms.forEach(p => {
            this.ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
            this.ctx.fillRect(p.x + 6, p.y + 8, p.w, p.h);
            this.ctx.fillStyle = theme.platformFace;
            this.ctx.fillRect(p.x, p.y, p.w, p.h);
            this.ctx.fillStyle = theme.platformTop;
            this.ctx.fillRect(p.x, p.y, p.w, Math.max(6, Math.floor(p.h / 3)));
            this.ctx.strokeStyle = theme.platformEdge;
            this.ctx.lineWidth = 2;
            this.ctx.strokeRect(p.x, p.y, p.w, p.h);
        });
    }

    drawHazards() {
        if (this.fx) {
            this.hazardWarnings.forEach(w => this.drawHazardWarning(this.ctx, w));
            return;
        }
        this.hazardWarnings.forEach(w => {
            this.ctx.save();
            this.ctx.fillStyle = w.type === 'wind' ? 'rgba(125, 211, 252, 0.22)' : 'rgba(248, 113, 113, 0.25)';
            this.ctx.fillRect(w.x, w.y, w.w, w.h);
            this.ctx.strokeStyle = 'rgba(255,255,255,0.5)';
            this.ctx.lineWidth = 2;
            this.ctx.strokeRect(w.x, w.y, w.w, w.h);
            this.ctx.restore();
        });
    }

    drawHazardWarning(ctx, w) {
        if (w._fxTimer0 === undefined) w._fxTimer0 = Math.max(0.01, w.timer);
        const progress = Math.max(0, Math.min(1, 1 - w.timer / w._fxTimer0));
        const t = this.fx.time;
        const urgency = 0.5 + 0.5 * Math.sin(t * (9 + progress * 24));
        ctx.save();

        if (w.type === 'wind') {
            const push = w.x > this.width / 2 ? -1 : 1;
            const grad = ctx.createLinearGradient(w.x, 0, w.x + w.w, 0);
            grad.addColorStop(push === -1 ? 1 : 0, `rgba(186, 230, 253, ${0.16 + progress * 0.22})`);
            grad.addColorStop(push === -1 ? 0 : 1, 'rgba(186, 230, 253, 0)');
            ctx.fillStyle = grad;
            ctx.fillRect(w.x, w.y, w.w, w.h);
            ctx.strokeStyle = `rgba(240, 249, 255, ${0.3 + progress * 0.5})`;
            ctx.lineWidth = 4;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            const spacing = 64;
            const offset = ((t * (140 + progress * 220)) % spacing) * push;
            for (let row = 0; row < 5; row++) {
                const cy = w.y + w.h * (0.12 + row * 0.19);
                for (let x = w.x - spacing; x < w.x + w.w + spacing; x += spacing) {
                    const px = x + offset;
                    if (px < w.x + 10 || px > w.x + w.w - 10) continue;
                    ctx.beginPath();
                    ctx.moveTo(px - push * 12, cy - 13);
                    ctx.lineTo(px + push * 5, cy);
                    ctx.lineTo(px - push * 12, cy + 13);
                    ctx.stroke();
                }
            }
        } else if (w.type === 'bolt') {
            const color = '#f472b6';
            const cy = w.y + w.h / 2;
            ctx.globalCompositeOperation = 'lighter';
            ctx.fillStyle = FX.rgba(color, 0.06 + progress * 0.16);
            ctx.fillRect(w.x, w.y, w.w, w.h);
            ctx.strokeStyle = FX.rgba(color, 0.35 + urgency * 0.45);
            ctx.lineWidth = 2;
            ctx.setLineDash([20, 14]);
            ctx.lineDashOffset = -t * 160;
            ctx.beginPath();
            ctx.moveTo(w.x, cy);
            ctx.lineTo(w.x + w.w, cy);
            ctx.stroke();
            ctx.setLineDash([]);
            const node = 26 + progress * 44;
            FX.drawGlow(ctx, w.x + 18, cy, node, color, 0.55 + urgency * 0.45, true);
            FX.drawGlow(ctx, w.x + w.w - 18, cy, node, color, 0.55 + urgency * 0.45, true);
            if (Math.random() < 0.25 + progress * 0.6) {
                const sx = w.x + Math.random() * w.w;
                FX.drawBolt(ctx, sx, cy, sx + (Math.random() - 0.5) * 140, cy + (Math.random() - 0.5) * 20, color, 1.5, 7, 0);
            }
        } else {
            const color = w.color || '#f87171';
            const fromTop = (w.dir || 1) === 1;
            ctx.save();
            ctx.beginPath();
            ctx.rect(w.x, w.y, w.w, w.h);
            ctx.clip();
            ctx.fillStyle = FX.rgba(color, 0.08 + progress * 0.12);
            ctx.fillRect(w.x, w.y, w.w, w.h);
            ctx.strokeStyle = FX.rgba(color, 0.12 + progress * 0.16);
            ctx.lineWidth = 9;
            const stripe = 34;
            const shift = (t * 80) % stripe;
            for (let s = -w.w - stripe; s < w.h + w.w; s += stripe) {
                ctx.beginPath();
                ctx.moveTo(w.x, w.y + s + shift);
                ctx.lineTo(w.x + w.w, w.y + s + shift - w.w * 0.8);
                ctx.stroke();
            }
            const fillH = w.h * FX.math.easeInCubic(progress);
            const fill = fromTop
                ? ctx.createLinearGradient(0, w.y, 0, w.y + Math.max(1, fillH))
                : ctx.createLinearGradient(0, w.y + w.h, 0, w.y + w.h - Math.max(1, fillH));
            fill.addColorStop(0, FX.rgba(color, 0.05));
            fill.addColorStop(1, FX.rgba(color, 0.42));
            ctx.fillStyle = fill;
            if (fromTop) ctx.fillRect(w.x, w.y, w.w, fillH);
            else ctx.fillRect(w.x, w.y + w.h - fillH, w.w, fillH);
            ctx.restore();

            ctx.globalCompositeOperation = 'lighter';
            ctx.strokeStyle = FX.rgba(color, 0.4 + urgency * 0.5);
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(w.x, w.y);
            ctx.lineTo(w.x, w.y + w.h);
            ctx.moveTo(w.x + w.w, w.y);
            ctx.lineTo(w.x + w.w, w.y + w.h);
            ctx.stroke();

            const groundY = Math.min(this.floorY, w.y + w.h);
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.ellipse(w.x + w.w / 2, groundY, w.w * (0.6 + 0.4 * progress), 9, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.globalCompositeOperation = 'source-over';
            const iconY = fromTop ? w.y + Math.min(76, w.h * 0.3) : groundY - 44;
            this.drawWarningIcon(ctx, w.x + w.w / 2, iconY, color, urgency);
        }
        ctx.restore();
    }

    drawWarningIcon(ctx, x, y, color, urgency) {
        const size = 17 + urgency * 4;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        FX.drawGlow(ctx, x, y, size * 2.6, color, 0.45 + urgency * 0.45, true);
        ctx.globalCompositeOperation = 'source-over';
        ctx.translate(x, y);
        ctx.beginPath();
        ctx.moveTo(0, -size);
        ctx.lineTo(size * 0.98, size * 0.72);
        ctx.lineTo(-size * 0.98, size * 0.72);
        ctx.closePath();
        ctx.fillStyle = 'rgba(17, 10, 10, 0.88)';
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.lineJoin = 'round';
        ctx.strokeStyle = color;
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = `900 ${Math.round(size * 1.05)}px "Segoe UI", Arial, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('!', 0, size * 0.16);
        ctx.restore();
    }

    getGroundBelow(cx, footY) {
        let ground = this.floorY;
        for (let i = 0; i < this.platforms.length; i++) {
            const p = this.platforms[i];
            if (cx >= p.x && cx <= p.x + p.w && p.y >= footY - 6 && p.y < ground) ground = p.y;
        }
        return ground;
    }

    drawEntityShadow(ctx, x, y, w, h, strength = 0.42) {
        const footY = y + h;
        const cx = x + w / 2;
        const ground = this.getGroundBelow(cx, footY);
        const lift = Math.max(0, ground - footY);
        const fade = Math.max(0, 1 - lift / 460);
        if (fade <= 0.03) return;
        const rx = w * (0.48 + 0.3 * fade);
        const ry = Math.max(4, rx * 0.2);
        const previous = ctx.globalAlpha;
        ctx.globalAlpha = previous * strength * fade;
        ctx.drawImage(FX.glowSprite('#000000'), cx - rx, ground - ry + 2, rx * 2, ry * 2);
        ctx.globalAlpha = previous;
    }

    worldToScreen(x, y) {
        if (this.fitToView) {
            return { x: this.renderOffsetX + x * this.renderScale, y: this.renderOffsetY + y * this.renderScale };
        }
        return { x: x - this.cameraX, y: y - this.cameraY };
    }

    drawVisualEffects() {
        this.visualEffects.forEach(effect => {
            const alpha = Math.max(0, Math.min(1, effect.life / effect.maxLife));
            this.ctx.save();
            this.ctx.globalAlpha = alpha;
            if (effect.kind === 'text') {
                this.ctx.fillStyle = effect.color;
                this.ctx.font = 'bold 18px Arial';
                this.ctx.textAlign = 'center';
                this.ctx.textBaseline = 'middle';
                this.ctx.strokeStyle = 'rgba(0,0,0,0.7)';
                this.ctx.lineWidth = 4;
                this.ctx.strokeText(effect.label, effect.x, effect.y);
                this.ctx.fillText(effect.label, effect.x, effect.y);
            } else if (effect.kind === 'ring') {
                this.ctx.strokeStyle = effect.color;
                this.ctx.lineWidth = 4;
                this.ctx.beginPath();
                this.ctx.arc(effect.x, effect.y, effect.radius * (1.4 - alpha * 0.4), 0, Math.PI * 2);
                this.ctx.stroke();
            } else {
                this.ctx.fillStyle = effect.color;
                this.ctx.beginPath();
                this.ctx.arc(effect.x, effect.y, effect.radius, 0, Math.PI * 2);
                this.ctx.fill();
            }
            this.ctx.restore();
        });
    }

    // Gameplay moves in fixed 1/60 s steps; drawing blends each entity between its
    // previous and current step position so motion stays smooth on any monitor.
    lerpOffset(entity) {
        const alpha = this.renderAlpha;
        if (!(alpha < 1) || entity._px === undefined || this.koSequence) return null;
        const stepX = entity.x - entity._px;
        const stepY = entity.y - entity._py;
        if (stepX === 0 && stepY === 0) return null;
        // Teleports and respawns snap instead of smearing across the screen.
        if (Math.abs(stepX) > 160 || Math.abs(stepY) > 160) return null;
        const back = 1 - alpha;
        return { x: -stepX * back, y: -stepY * back };
    }

    renderPosition(entity) {
        const offset = this.lerpOffset(entity);
        return offset ? { x: entity.x + offset.x, y: entity.y + offset.y } : { x: entity.x, y: entity.y };
    }

    drawLerped(ctx, entity, drawFn) {
        const offset = this.lerpOffset(entity);
        if (!offset) {
            drawFn();
            return;
        }
        ctx.save();
        ctx.translate(offset.x, offset.y);
        drawFn();
        ctx.restore();
    }

    updateCamera() {
        if (this.fitToView) {
            this.cameraX = 0;
            this.cameraY = 0;
            return;
        }

        const a = this.renderPosition(this.player1);
        const b = this.renderPosition(this.player2);
        // 12% of the way per 60 Hz frame, expressed so the easing is identical at any refresh rate.
        const ease = 1 - Math.pow(0.88, Math.min(6, (this.frameDt || 0) * 60));

        const focusX = ((a.x + this.player1.width / 2) + (b.x + this.player2.width / 2)) / 2;
        const targetX = focusX - this.viewWidth / 2;
        const maxX = Math.max(0, this.width - this.viewWidth);
        this.cameraX += (Math.max(0, Math.min(maxX, targetX)) - this.cameraX) * ease;

        const focusY = ((a.y + this.player1.height / 2) + (b.y + this.player2.height / 2)) / 2;
        const targetY = focusY - this.viewHeight / 2;
        const maxY = Math.max(0, this.height - this.viewHeight);
        this.cameraY += (Math.max(0, Math.min(maxY, targetY)) - this.cameraY) * ease;
    }

    draw() {
        this.updateCamera();
        const ctx = this.ctx;
        ctx.clearRect(0, 0, this.viewWidth, this.viewHeight);

        ctx.save();
        if (this.fx) {
            const shake = this.fx.getShake();
            ctx.translate(shake.x, shake.y);
        } else if (this.screenShake > 0) {
            ctx.translate((Math.random() - 0.5) * this.screenShake, (Math.random() - 0.5) * this.screenShake);
        }
        const punch = this.fx?.punchState;
        const zoom = this.koSequence ? this.koZoom : 1 + (punch?.amount || 0);
        if (zoom > 1.001) {
            const focus = this.koSequence
                ? this.worldToScreen(this.koSequence.focusX, this.koSequence.focusY)
                : this.worldToScreen(punch.x, punch.y);
            const zx = focus.x * 0.7 + this.viewWidth * 0.15;
            const zy = focus.y * 0.7 + this.viewHeight * 0.15;
            ctx.translate(zx, zy);
            ctx.scale(zoom, zoom);
            ctx.translate(-zx, -zy);
        }
        if (this.fitToView) {
            ctx.translate(this.renderOffsetX, this.renderOffsetY);
            ctx.scale(this.renderScale, this.renderScale);
        } else {
            ctx.translate(-this.cameraX, -this.cameraY);
        }
        this.drawBackground();

        this.drawFloor();
        this.drawPlatforms();
        this.drawInteractiveArena(ctx);
        if (this.fx) this.fx.drawDecals(ctx);
        this.drawHazards();

        if (this.fx) {
            const shadow = (entity, w, h, strength) => {
                const pos = this.renderPosition(entity);
                this.drawEntityShadow(ctx, pos.x, pos.y, w, h, strength);
            };
            [this.player1, this.player2].forEach(player => shadow(player, player.width, player.height));
            if (this.minions) this.minions.forEach(m => shadow(m, m.width || 40, m.height || 40, 0.3));
            this.potions.forEach(p => shadow(p, p.width, p.height, 0.25));
            this.ultimateOrbs.forEach(o => shadow(o, o.width, o.height, 0.25));
            this.drawAuras(ctx);
        }

        this.drawLerped(ctx, this.player1, () => this.player1.draw(ctx));
        this.drawLerped(ctx, this.player2, () => this.player2.draw(ctx));
        if (this.fx) this.drawRelicOrbs(ctx);
        this.projectiles.forEach(p => this.drawLerped(ctx, p, () => p.draw(ctx)));
        if (this.minions) this.minions.forEach(m => this.drawLerped(ctx, m, () => m.draw(ctx)));
        this.potions.forEach(p => this.drawLerped(ctx, p, () => p.draw(ctx)));
        this.ultimateOrbs.forEach(o => this.drawLerped(ctx, o, () => o.draw(ctx)));
        this.drawVisualEffects();
        if (this.trainingMode && Game.trainingOptions.hitboxes) {
            ctx.save();
            ctx.lineWidth = 2;
            [this.player1, this.player2, ...this.projectiles, ...this.minions].forEach(entity => {
                ctx.strokeStyle = entity === this.player1 || entity === this.player2 ? '#38bdf8' : '#fb7185';
                ctx.strokeRect(entity.x, entity.y, entity.width, entity.height);
            });
            ctx.restore();
        }
        if (this.fx) this.fx.drawWorld(ctx);
        if (this.mapRenderer) this.mapRenderer.drawForeground(ctx);
        ctx.restore();

        if (this.mapRenderer) this.mapRenderer.drawScreen(ctx);
        if (this.fx) {
            this.drawStageScreen(ctx);
            this.fx.drawScreen(ctx, this.viewWidth, this.viewHeight);
        }

        if (this.mapName) {
            // Bottom-centre so it never sits under the round info overlay at the top.
            ctx.save();
            ctx.font = '800 14px "Segoe UI", Arial, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'alphabetic';
            ctx.letterSpacing = '3px';
            ctx.lineJoin = 'round';
            ctx.lineWidth = 4;
            ctx.strokeStyle = 'rgba(2, 6, 23, 0.5)';
            ctx.strokeText(this.mapName.toUpperCase(), this.viewWidth / 2, this.viewHeight - 14);
            ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
            ctx.fillText(this.mapName.toUpperCase(), this.viewWidth / 2, this.viewHeight - 14);
            ctx.restore();
        }

        this.updateUI();
        this.captureReplayFrame();
    }

    getHudElements(tag) {
        const health = document.getElementById(`${tag}-health`);
        const hud = document.getElementById(`${tag}-hud`);
        return {
            hud,
            health,
            chip: document.getElementById(`${tag}-health-chip`),
            mana: document.getElementById(`${tag}-mana`),
            ultimate: document.getElementById(`${tag}-ultimate`),
            healthBox: health ? health.parentElement : null,
            abilities: this.createAbilityChips(hud),
            last: {}
        };
    }

    // ------------------------------------------------------------------
    // Cooldown chips under each health/mana/ultimate stack: key, mana cost,
    // a draining sweep while on cooldown, dimmed when mana is short.
    // ------------------------------------------------------------------
    createAbilityChips(hud) {
        if (!hud) return null;
        let row = hud.querySelector('.hud-abilities');
        if (!row) {
            row = document.createElement('div');
            row.className = 'hud-abilities';
            hud.appendChild(row);
        }
        row.innerHTML = '';
        const chips = {};
        [['ability1', 'A1'], ['ability2', 'A2'], ['ultimate', 'ULT']].forEach(([slot, label]) => {
            const el = document.createElement('div');
            el.className = `hud-ability hud-ability-${slot}`;
            el.innerHTML = '<div class="hud-ability-sweep"></div><span class="hud-ability-key"></span><span class="hud-ability-label"></span>';
            row.appendChild(el);
            chips[slot] = { el, sweep: el.children[0], key: el.children[1], label: el.children[2], fallback: label, last: {} };
        });
        return chips;
    }

    getAbilityCooldown(body, ability) {
        if (!this.cooldownPeaks) this.cooldownPeaks = new WeakMap();
        let peaks = this.cooldownPeaks.get(body);
        if (!peaks) {
            peaks = {};
            this.cooldownPeaks.set(body, peaks);
        }
        let remaining = 0;
        let total = 0;
        const lockout = body.minimumAbilityCooldowns ? body.minimumAbilityCooldowns[ability] || 0 : 0;
        if (lockout > 0) {
            remaining = lockout;
            total = Math.max(body.minimumAbilityCooldown || 0.5, lockout);
        }
        const key = body.getClassKey ? body.getClassKey() : body.constructor.name;
        const table = Game.ABILITY_COOLDOWN_FIELDS[key] || Game.ABILITY_COOLDOWN_FIELDS.default;
        table[ability].forEach(field => {
            const value = body[field];
            if (!(value > 0)) {
                peaks[field] = 0;
                return;
            }
            // A cooldown is "full" the moment it is set; remember that as its length.
            if (!(value <= peaks[field])) peaks[field] = value;
            if (value > remaining) {
                remaining = value;
                total = peaks[field];
            }
        });
        return { remaining, total };
    }

    getAbilityCost(body, ability) {
        const config = body.getCurrentKit?.()[ability] || body.config?.[ability];
        if (config && typeof config.cost === 'number') return config.cost;
        const key = body.getClassKey();
        if (key === 'Duelist' && ability === 'ability2') return (body.currentCard || body.hand[0])?.mana ?? null;
        if (key === 'Broker' && ability === 'ability2' && this.currentInputs?.[body.tag]?.down) return 0;
        const costs = Roster.get(key)?.costs;
        if (costs) return costs[ability === 'ability1' ? 0 : 1];
        if (!Game.abilityCostCache) Game.abilityCostCache = new Map();
        const cacheKey = `${key}:${ability}`;
        if (Game.abilityCostCache.has(cacheKey)) return Game.abilityCostCache.get(cacheKey);
        const info = typeof Roster !== 'undefined' ? Roster.info(key) : null;
        const text = info ? String(info[ability === 'ability1' ? 'a1' : 'a2'] || '') : '';
        const match = /Cost:\s*(\d+)/i.exec(text) || /\((\d+)\)/.exec(text);
        const cost = match ? Number(match[1]) : null;
        Game.abilityCostCache.set(cacheKey, cost);
        return cost;
    }

    setChipText(chip, part, text) {
        if (chip.last[part] === text) return;
        chip.last[part] = text;
        chip[part].textContent = text;
    }

    setChipState(chip, fraction, ready, short) {
        const height = `${(Math.max(0, Math.min(1, fraction)) * 100).toFixed(1)}%`;
        if (chip.last.height !== height) {
            chip.last.height = height;
            chip.sweep.style.height = height;
        }
        if (chip.last.ready !== ready) {
            chip.last.ready = ready;
            chip.el.classList.toggle('ready', ready);
        }
        if (chip.last.short !== short) {
            chip.last.short = short;
            chip.el.classList.toggle('no-mana', short);
        }
    }

    updateAbilityChips(state, tag, player) {
        const chips = state.abilities;
        if (!chips) return;
        const body = player.jackpotForm || player;
        const npc = tag === 'p2' && this.p2IsNPC;
        const input = this.input;
        const actions = { ability1: 'attack1', ability2: 'attack2', ultimate: 'ultimate' };
        ['ability1', 'ability2'].forEach(ability => {
            const chip = chips[ability];
            const cooldown = this.getAbilityCooldown(body, ability);
            const cost = this.getAbilityCost(body, ability);
            const fraction = cooldown.total > 0 ? cooldown.remaining / cooldown.total : 0;
            const short = cost !== null && cost > 0 && (body.mana || 0) < cost - 0.01;
            this.setChipText(chip, 'key', npc ? 'AI' : (input && input.keyLabel ? input.keyLabel(tag, actions[ability]) : ''));
            this.setChipText(chip, 'label', cost !== null && cost > 0 ? `${Math.round(cost)}` : chip.fallback);
            this.setChipState(chip, fraction, fraction <= 0 && !short, short);
        });
        const ult = chips.ultimate;
        const requirement = player.ultimateRequirement || 100;
        const missing = player.ultimateReady ? 0 : 1 - Math.min(1, (player.ultimateCharge || 0) / requirement);
        this.setChipText(ult, 'key', npc ? 'AI' : (input && input.keyLabel ? input.keyLabel(tag, 'ultimate') : ''));
        this.setChipText(ult, 'label', player.ultimateReady ? 'READY' : `${Math.floor((1 - missing) * 100)}%`);
        this.setChipState(ult, missing, !!player.ultimateReady, false);
    }

    setHudWidth(state, key, element, percent) {
        if (!element) return;
        const value = `${Math.max(0, Math.min(100, percent || 0)).toFixed(2)}%`;
        if (state.last[key] === value) return;
        state.last[key] = value;
        element.style.width = value;
    }

    setHudClass(state, element, className, on) {
        if (!element) return;
        const key = `class:${className}`;
        if (state.last[key] === on) return;
        state.last[key] = on;
        element.classList.toggle(className, on);
    }

    updateUI() {
        if (!this.hudState) this.hudState = { p1: this.getHudElements('p1'), p2: this.getHudElements('p2') };
        [['p1', this.player1], ['p2', this.player2]].forEach(([tag, player]) => {
            const state = this.hudState[tag];
            const healthPct = player.health / player.maxHealth * 100;
            const previous = state.healthPct;
            state.healthPct = healthPct;
            this.setHudWidth(state, 'health', state.health, healthPct);
            this.setHudWidth(state, 'mana', state.mana, player.mana / player.maxMana * 100);
            this.setHudWidth(state, 'ultimate', state.ultimate, player.ultimateCharge / (player.ultimateRequirement || 100) * 100);
            if (state.chip) {
                // The pale "chip" segment lingers after damage, then drains; heals snap it up instantly.
                const healed = previous !== undefined && healthPct > previous + 0.01;
                if (healed || previous === undefined) state.chip.classList.add('instant');
                else if (healthPct < previous - 0.01) state.chip.classList.remove('instant');
                this.setHudWidth(state, 'chip', state.chip, healthPct);
            }
            this.setHudClass(state, state.healthBox, 'low-hp', healthPct > 0 && healthPct <= 25);
            this.setHudClass(state, state.hud, 'ult-ready', !!player.ultimateReady);
            this.setHudClass(state, state.hud, 'mana-full', player.mana >= player.maxMana - 0.01);
            const showChips = typeof Settings === 'undefined' || Settings.get('showCooldowns') !== false;
            this.setHudClass(state, state.hud, 'hide-abilities', !showChips);
            if (showChips) this.updateAbilityChips(state, tag, player);
        });
        if (this.trainingMode && this.updateTrainingHud) this.updateTrainingHud();

        const roundDisplay = document.getElementById('round-display');
        const modifierDisplay = document.getElementById('modifier-display');
        const modifierDetail = document.getElementById('modifier-detail');
        const gameSpeedDisplay = document.getElementById('game-speed-display');
        const scoreDisplay = document.getElementById('score-display');
        const stockDisplay = document.getElementById('stock-display');
        const modifierInfo = window.ModifierDescriptions?.[this.modifier];
        const meta = this.hudState.meta || (this.hudState.meta = {});
        const setText = (element, key, text) => {
            if (!element || meta[key] === text) return;
            meta[key] = text;
            element.textContent = text;
        };
        setText(roundDisplay, 'round', this.trainingMode ? 'Training' : this.introInfo?.round || `Round ${this.roundNumber}`);
        setText(gameSpeedDisplay, 'speed', `Speed: ${this.gameSpeedProfile.name || this.gameSpeed}`);
        setText(modifierDisplay, 'modifier', this.trainingMode ? 'No hazards or pickups' : `Modifier: ${this.modifier}${this.suddenDeathActive ? ' | Sudden Death!' : ''}`);
        setText(modifierDetail, 'detail', this.trainingMode ? 'Press Esc for the move list and options.' : this.objectiveText() || (modifierInfo ? modifierInfo.description : ''));
        if (this.matchState && !this.trainingMode) {
            const target = this.matchState.targetWins ? ` (first to ${this.matchState.targetWins})` : '';
            setText(scoreDisplay, 'score', `${this.matchState.score.p1} - ${this.matchState.score.p2}${target}`);
        } else {
            setText(scoreDisplay, 'score', '');
        }
        setText(stockDisplay, 'stocks', this.trainingMode ? '' : `Stocks: ${this.stockCounts.p1} - ${this.stockCounts.p2}`);
        const remaining = this.timeLimit ? Math.max(0, Math.ceil(this.timeLimit - this.roundTimer)) : null;
        setText(document.getElementById('timer-display'), 'timer', remaining === null ? '' : `${this.overtime ? 'OVERTIME · ' : ''}${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, '0')}`);
        const run = this.matchState?.run;
        let modeLabel = this.matchState?.modeLabel || '';
        if (run?.stage) modeLabel += ` · ${this.matchState.mode === 'survival' ? 'Wave' : 'Stage'} ${run.stage}`;
        if (this.matchState?.mode === 'roguelike') modeLabel += ` · ${run.lives} lives`;
        if (this.phaseEnabled) modeLabel += ` · Phase ${this.bossPhase}`;
        setText(document.getElementById('mode-display'), 'mode', modeLabel);
        for (const tag of ['p1', 'p2']) {
            const player = this.getPlayer(tag);
            const hud = this.hudState[tag].hud;
            if (!hud) continue;
            let detail = hud.querySelector('.combat-detail');
            if (!detail) {
                detail = document.createElement('div');
                detail.className = 'combat-detail';
                hud.appendChild(detail);
            }
            const combo = this.combo[tag];
            const parts = [];
            if (this.combatFeatures) parts.push(player.evadeCooldown > 0 ? `Dodge ${player.evadeCooldown.toFixed(1)}s` : 'Dodge ready');
            if (!this.fx && combo.count > 1 && this.roundTimer - combo.last <= 1.2) parts.push(`${combo.count} HIT COMBO`);
            if (this.teams) {
                const team = this.teams[tag];
                if (team.members.filter(member => !member.out).length > 1) {
                    const cooldown = Math.max(0, team.readyAt - this.roundTimer);
                    parts.push(cooldown > 0 ? `Tag ${cooldown.toFixed(1)}s` : 'Tag ready');
                }
            }
            const detailText = parts.join(' · ');
            if (detail.textContent !== detailText) detail.textContent = detailText;
            let roster = hud.querySelector('.team-hud');
            if (!roster) {
                roster = document.createElement('div');
                roster.className = 'team-hud';
                hud.appendChild(roster);
            }
            roster.hidden = !this.teams;
            if (this.teams) {
                const team = this.teams[tag];
                const activeName = Roster.displayName(team.members[team.active].key);
                const label = `Player ${tag === 'p1' ? 1 : 2} · ${activeName}`;
                if (hud.querySelector('.name').textContent !== label) hud.querySelector('.name').textContent = label;
                const signature = team.members.map(member => member.key).join(',');
                if (roster.children.length !== team.members.length || roster.dataset.members !== signature) {
                    roster.replaceChildren();
                    roster.dataset.members = signature;
                    team.members.forEach(member => {
                        const slot = document.createElement('div');
                        slot.className = 'team-slot';
                        const image = document.createElement('img');
                        image.alt = Roster.displayName(member.key);
                        image.dataset.sprite = Roster.spritePath(member.key);
                        const meter = document.createElement('progress');
                        meter.max = 100;
                        slot.append(image, meter);
                        roster.append(slot);
                    });
                }
                team.members.forEach((member, index) => {
                    const slot = roster.children[index];
                    const active = index === team.active;
                    const health = member.out ? 0 : active ? player.health / player.maxHealth :
                        member.snapshot ? member.snapshot.health / member.snapshot.maxHealth : 1;
                    const pct = Math.round(Math.max(0, Math.min(1, health)) * 100);
                    slot.classList.toggle('active', active);
                    slot.classList.toggle('eliminated', member.out);
                    slot.querySelector('progress').value = pct;
                    slot.title = `${Roster.displayName(member.key)} · ${member.out ? 'K.O.' : pct + '% HP'}`;
                });
            }
        }
    }
});

// Which per-class cooldown fields belong to which ability (for the HUD chips).
Game.ABILITY_COOLDOWN_FIELDS = {
    default: {
        ability1: ['ability1Cooldown', 'attackCooldown', 'thrustCooldown', 'cleaveCooldown', 'strikeCooldown', 'drawCooldown'],
        ability2: ['ability2Cooldown', 'vanishCooldown', 'pactCooldown', 'novaCooldown', 'dashCooldown']
    },
    Mahoraga: { ability1: ['adaptCooldown'], ability2: ['strikeCooldown'] }
};
