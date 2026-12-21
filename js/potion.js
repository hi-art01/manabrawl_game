class Potion {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.width = 30;
        this.height = 30;
        this.vy = 0;
        this.active = true;
        this.color = '#38bdf8';
        // Cosmetic only: animation clock and per-pickup phase.
        this.age = 0;
        this.phase = Math.random() * Math.PI * 2;
        this.sparkleTimer = Math.random();
    }

    update(dt, game) {
        this.age += dt || 0;
        // Gravity
        this.vy += (game && game.gravityMultiplier ? game.gravityMultiplier : 1) * 0.5;
        const prevY = this.y;
        const wasFalling = this.vy > 2;
        this.y += this.vy;

        // Collision with floor
        const floorY = game.floorY || 700;
        if (this.y + this.height >= floorY) {
            this.y = floorY - this.height;
            this.vy = 0;
        }

        // Collision with platforms
        if (game.platforms) {
            game.platforms.forEach(p => {
                if (this.x + this.width > p.x && this.x < p.x + p.w) {
                    const prevFeet = prevY + this.height;
                    if (this.vy >= 0 && prevFeet <= p.y && this.y + this.height >= p.y) {
                        this.y = p.y - this.height;
                        this.vy = 0;
                    }
                }
            });
        }

        this.updateEffects(dt, game, wasFalling && this.vy === 0);
    }

    updateEffects(dt, game, landed) {
        const fx = game && game.fx;
        if (!fx) return;
        const cx = this.x + this.width / 2;
        if (landed) {
            fx.dust(cx, this.y + this.height, 4, { speedMin: 30, speedMax: 110, sizeMin: 3, sizeMax: 6, alpha: 0.45 });
            fx.ring(cx, this.y + this.height, 4, 30, this.color, 0.3, { squash: 0.3, width: 2 });
        }
        this.sparkleTimer -= dt;
        if (this.sparkleTimer <= 0) {
            this.sparkleTimer = 0.35 + Math.random() * 0.4;
            fx.sparks(cx + (Math.random() - 0.5) * this.width, this.y + Math.random() * this.height, this.color, 1, {
                speedMin: 20, speedMax: 60, gravity: -80, lifeMin: 0.3, lifeMax: 0.6
            });
        }
    }

    getBob() {
        return this.vy === 0 ? Math.sin(this.age * 3 + this.phase) * 3 : 0;
    }

    draw(ctx) {
        if (typeof FX === 'undefined') {
            this.drawPlain(ctx);
            return;
        }
        const t = this.age;
        const cx = this.x + this.width / 2;
        const cy = this.y + this.height / 2 + this.getBob();
        const pulse = 0.5 + 0.5 * Math.sin(t * 4 + this.phase);

        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        FX.drawGlow(ctx, cx, cy + 2, 30 + pulse * 7, this.color, 0.5);
        ctx.restore();

        ctx.save();
        ctx.translate(cx, cy);
        if (this.vy !== 0) ctx.rotate(Math.sin(t * 9 + this.phase) * 0.18);

        // Liquid inside the round flask body.
        ctx.save();
        ctx.beginPath();
        ctx.arc(0, 4, 11, 0, Math.PI * 2);
        ctx.clip();
        ctx.fillStyle = 'rgba(224, 242, 254, 0.18)';
        ctx.fillRect(-12, -8, 24, 24);
        const surface = -1 + Math.sin(t * 5 + this.phase) * 1.2;
        const liquid = ctx.createLinearGradient(0, surface, 0, 15);
        liquid.addColorStop(0, '#7dd3fc');
        liquid.addColorStop(1, '#0369a1');
        ctx.fillStyle = liquid;
        ctx.beginPath();
        ctx.moveTo(-12, surface);
        for (let x = -12; x <= 12; x += 3) ctx.lineTo(x, surface + Math.sin(x * 0.5 + t * 6) * 1.1);
        ctx.lineTo(12, 16);
        ctx.lineTo(-12, 16);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(240, 249, 255, 0.75)';
        for (let i = 0; i < 3; i++) {
            const k = (t * 0.7 + i * 0.33 + this.phase) % 1;
            ctx.beginPath();
            ctx.arc(-5 + i * 5, 13 - k * 13, 1.2 + (i % 2) * 0.6, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.restore();

        // Glass, neck and cork.
        ctx.strokeStyle = 'rgba(240, 249, 255, 0.9)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 4, 11, -Math.PI * 0.36, Math.PI * 1.36);
        ctx.lineTo(-4, -12);
        ctx.lineTo(4, -12);
        ctx.closePath();
        ctx.stroke();
        ctx.fillStyle = 'rgba(224, 242, 254, 0.35)';
        ctx.fillRect(-4, -12, 8, 6);
        ctx.fillStyle = '#a16207';
        ctx.fillRect(-5, -16, 10, 5);
        ctx.fillStyle = '#ca8a04';
        ctx.fillRect(-5, -16, 10, 2);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
        ctx.beginPath();
        ctx.ellipse(-5, 1, 2, 4.5, 0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }

    drawPlain(ctx) {
        ctx.save();
        ctx.shadowBlur = 14;
        ctx.shadowColor = this.color;

        ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
        ctx.fillRect(this.x + 6, this.y + 2, this.width - 12, this.height - 4);

        ctx.fillStyle = '#dbeafe';
        ctx.fillRect(this.x + 9, this.y, this.width - 18, 8);

        ctx.fillStyle = this.color;
        ctx.fillRect(this.x + 4, this.y + 9, this.width - 8, this.height - 11);

        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.fillRect(this.x + 8, this.y + 13, 5, this.height - 18);

        ctx.strokeStyle = '#e0f2fe';
        ctx.lineWidth = 2;
        ctx.strokeRect(this.x + 4, this.y + 9, this.width - 8, this.height - 11);
        ctx.strokeRect(this.x + 9, this.y, this.width - 18, 8);

        ctx.restore();
        ctx.shadowBlur = 0;
    }
}

class UltimateOrb extends Potion {
    constructor(x, y) {
        super(x, y);
        this.width = 34;
        this.height = 34;
        this.color = '#facc15';
    }

    draw(ctx) {
        if (typeof FX === 'undefined') {
            this.drawPlain(ctx);
            return;
        }
        const t = this.age;
        const cx = this.x + this.width / 2;
        const cy = this.y + this.height / 2 + this.getBob();
        const pulse = 0.5 + 0.5 * Math.sin(t * 5 + this.phase);

        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        FX.drawGlow(ctx, cx, cy, 46 + pulse * 10, '#facc15', 0.55);
        FX.drawGlow(ctx, cx, cy, 20, '#fff7ae', 0.8, true);

        // Two tilted orbit rings.
        ctx.lineWidth = 2;
        for (let i = 0; i < 2; i++) {
            ctx.save();
            ctx.translate(cx, cy);
            ctx.rotate(t * (i ? -1.3 : 1.7) + i * 1.1);
            ctx.strokeStyle = i ? 'rgba(251, 146, 60, 0.8)' : 'rgba(254, 240, 138, 0.9)';
            ctx.beginPath();
            ctx.ellipse(0, 0, 19, 6.5, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
        }

        // Rotating four-point star.
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(t * 1.2);
        const outer = 17 + pulse * 3;
        ctx.fillStyle = 'rgba(255, 250, 220, 0.85)';
        ctx.beginPath();
        for (let k = 0; k < 8; k++) {
            const r = k % 2 === 0 ? outer : 4.5;
            const angle = (Math.PI / 4) * k;
            if (k === 0) ctx.moveTo(Math.cos(angle) * r, Math.sin(angle) * r);
            else ctx.lineTo(Math.cos(angle) * r, Math.sin(angle) * r);
        }
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        for (let i = 0; i < 3; i++) {
            const angle = t * 3 + i * 2.094 + this.phase;
            FX.drawGlow(ctx, cx + Math.cos(angle) * 20, cy + Math.sin(angle) * 7, 5, '#fde047', 0.9, true);
        }
        ctx.restore();

        // Solid core on top so it reads clearly against bright maps.
        const core = ctx.createRadialGradient(cx - 3, cy - 3, 1, cx, cy, 11);
        core.addColorStop(0, '#fffbe6');
        core.addColorStop(0.5, '#facc15');
        core.addColorStop(1, '#ea580c');
        ctx.fillStyle = core;
        ctx.beginPath();
        ctx.arc(cx, cy, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 247, 174, 0.9)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
    }

    drawPlain(ctx) {
        ctx.save();
        ctx.shadowBlur = 18;
        ctx.shadowColor = this.color;

        ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
        ctx.beginPath();
        ctx.arc(this.x + this.width / 2, this.y + this.height / 2, 16, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.arc(this.x + this.width / 2, this.y + this.height / 2, 12, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#fff7ae';
        ctx.lineWidth = 3;
        for (let i = 0; i < 4; i++) {
            const angle = (Math.PI / 2) * i + Math.PI / 4;
            const inner = 8;
            const outer = 16;
            ctx.beginPath();
            ctx.moveTo(this.x + this.width / 2 + Math.cos(angle) * inner, this.y + this.height / 2 + Math.sin(angle) * inner);
            ctx.lineTo(this.x + this.width / 2 + Math.cos(angle) * outer, this.y + this.height / 2 + Math.sin(angle) * outer);
            ctx.stroke();
        }

        ctx.restore();
    }
}
