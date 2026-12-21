// Hit feedback: damage numbers, impact bursts, hit-stop and HUD flashes (cosmetic only).
Game.install(class GameFeedback {
    // ------------------------------------------------------------------
    // Hit feedback (cosmetic)
    // ------------------------------------------------------------------
    onPlayerDamaged(player, amount, damageType) {
        const fx = this.fx;
        if (!fx) return;
        const impact = this.pendingImpact && this.pendingImpact.target === player ? this.pendingImpact : null;
        const cx = player.x + player.width / 2;
        const hazard = damageType === 'map_hazard' || damageType === 'hazard_line';
        const color = impact ? impact.color : (damageType === 'sudden_death' ? '#c084fc' : (hazard ? '#fb923c' : '#f8fafc'));

        fx.damageNumber(`dmg-${player.tag}`, cx, player.y + 4, amount);
        if (impact) {
            fx.impact(impact.x, impact.y, { damage: amount, color, dirX: impact.dirX, dirY: impact.dirY });
        } else if (damageType === 'sudden_death') {
            fx.sparks(cx, player.y + player.height * 0.5, '#c084fc', 6, { speedMin: 60, speedMax: 160, gravity: -220 });
        } else if (hazard && amount <= 4) {
            fx.embers(cx, player.y + player.height, '#fb923c', 6, { spreadX: player.width * 0.4, spreadY: 4, vy: -120 });
        } else {
            fx.impact(cx, player.y + player.height * 0.45, { damage: amount, color });
        }

        if (player.isBlocking) {
            const shieldX = player.x + (player.facingDirection === 1 ? player.width : 0);
            const shieldY = player.y + player.height * 0.4;
            fx.sparks(shieldX, shieldY, '#fde047', 8, { angle: player.facingDirection === 1 ? 0 : Math.PI, spread: 1.6, speedMin: 200, speedMax: 500 });
            fx.ring(shieldX, shieldY, 6, 52, '#fde047', 0.25, { squashX: 0.5, width: 4 });
        }

        this.heavyHitFx(player, amount, impact, color);
        if (amount >= 18) this.requestHitStop(Math.min(0.08, 0.035 + amount * 0.0007));
        if (amount >= 4) this.flashHud(player.tag);
    }

    describeImpact(proj, target) {
        const left = Math.max(proj.x, target.x);
        const right = Math.min(proj.x + proj.width, target.x + target.width);
        const top = Math.max(proj.y, target.y);
        const bottom = Math.min(proj.y + proj.height, target.y + target.height);
        let x = (left + right) / 2;
        let y = (top + bottom) / 2;
        // Big areas cover the whole body; aim the burst at the chest instead of the overlap centre.
        if (proj.width * proj.height > target.width * target.height * 2) {
            x = target.x + target.width / 2;
            y = target.y + target.height * 0.42;
        }

        let dirX = 0;
        let dirY = 0;
        const speed = Math.hypot(proj.vx || 0, proj.vy || 0);
        if (speed > 0.5) {
            dirX = proj.vx / speed;
            dirY = proj.vy / speed;
        } else if (proj.knockback) {
            dirX = Math.sign(proj.knockback);
        } else {
            dirX = (target.x + target.width / 2) >= (proj.x + proj.width / 2) ? 1 : -1;
        }

        const color = proj.owner === 'hazard' ? (proj.color || '#fb7185') : (proj.color || '#f8fafc');
        return { target, x, y, dirX, dirY, color };
    }

    onPlayerDodged(player) {
        if (!this.fx) return;
        const body = player.jackpotForm || player;
        this.fx.afterimage(body, '#7dd3fc', 0.35, 0.6, body.x - body.facingDirection * 18, body.y);
        this.fx.text(player.x + player.width / 2, player.y - 14, 'DODGE', '#7dd3fc', { size: 22, vy: -110, life: 0.7 });
    }

    onPlayerBlocked(player, damageType, adapted) {
        if (!this.fx || damageType === 'sudden_death') return;
        const now = this.fx.time;
        if (now - this.blockFxTime[player.tag] < 0.4) return;
        this.blockFxTime[player.tag] = now;
        const cx = player.x + player.width / 2;
        const cy = player.y + player.height * 0.45;
        this.fx.ring(cx, cy, player.width * 0.4, player.width * 0.95, '#e0f2fe', 0.3, { width: 3 });
        this.fx.text(cx, player.y - 14, adapted ? 'ADAPTED' : 'BLOCKED', '#e0f2fe', { size: 18, vy: -90, life: 0.6 });
    }

    onPlayerHealed(player, amount) {
        if (!this.fx || !player.tag) return;
        this.healFxBuffer[player.tag] = (this.healFxBuffer[player.tag] || 0) + amount;
        if (this.healFxBuffer[player.tag] >= 4) {
            this.fx.heal(player, this.healFxBuffer[player.tag]);
            this.healFxBuffer[player.tag] = 0;
        }
    }

    requestHitStop(duration, force = false) {
        if (!force && this.hitStopCooldown > 0) return;
        this.hitStop = Math.max(this.hitStop, duration);
        this.hitStopCooldown = 0.3;
    }

    flashHud(tag) {
        const hud = document.getElementById(`${tag}-hud`);
        if (!hud) return;
        if (!this.hudHitTimers) this.hudHitTimers = {};
        if (this.hudHitTimers[tag]) window.clearTimeout(this.hudHitTimers[tag]);
        hud.classList.remove('hud-hit');
        void hud.offsetWidth;
        hud.classList.add('hud-hit');
        this.hudHitTimers[tag] = window.setTimeout(() => hud.classList.remove('hud-hit'), 320);
    }

    addBurst(x, y, color = '#facc15', count = 10, label = null) {
        if (this.fx) {
            this.fx.glow(x, y, 26 + count * 2.5, color, 0.24, { hot: true, size2: 8 });
            this.fx.sparks(x, y, color, count, { speedMin: 90, speedMax: 340, gravity: 420 });
            if (label) this.fx.text(x, y - 12, label, color, { size: 20 });
            return;
        }
        for (let i = 0; i < count; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = 80 + Math.random() * 210;
            this.visualEffects.push({
                x,
                y,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                radius: 3 + Math.random() * 5,
                color,
                life: 0.38 + Math.random() * 0.28,
                maxLife: 0.66,
                kind: 'particle'
            });
        }

        if (label) {
            this.visualEffects.push({
                x,
                y: y - 12,
                vx: 0,
                vy: -38,
                color,
                life: 0.72,
                maxLife: 0.72,
                label,
                kind: 'text'
            });
        }
    }

    addHitEffect(x, y, damage, color = '#f8fafc') {
        if (this.fx) {
            this.fx.impact(x, y, { damage, color });
            this.fx.damageNumber(null, x, y - 8, damage);
            return;
        }
        const size = Math.min(36, 10 + damage * 0.35);
        this.screenShake = Math.min(14, this.screenShake + Math.max(3, damage * 0.08));
        this.visualEffects.push({
            x,
            y,
            radius: size,
            color,
            life: 0.22,
            maxLife: 0.22,
            kind: 'ring'
        });
        this.visualEffects.push({
            x,
            y: y - 8,
            vx: 0,
            vy: -44,
            color: '#ffffff',
            life: 0.52,
            maxLife: 0.52,
            label: Math.round(damage).toString(),
            kind: 'text'
        });
        this.addBurst(x, y, color, Math.min(18, 5 + Math.round(damage / 8)));
    }

    updateVisualEffects(dt) {
        this.screenShake = Math.max(0, this.screenShake - dt * 24);
        this.visualEffects.forEach(effect => {
            effect.life -= dt;
            effect.x += (effect.vx || 0) * dt;
            effect.y += (effect.vy || 0) * dt;
            if (effect.kind === 'particle') effect.vy += 420 * dt;
        });
        this.visualEffects = this.visualEffects.filter(effect => effect.life > 0);
    }
});
