class Guardian extends Character {
    constructor(x, y, color) {
        super(x, y, color);
        this.maxHealth = 150; // Tankier
        this.health = 150;
        this.maxMana = 80;
        this.mana = 20;

        this.isBlocking = false;
        this.isDashing = false;
        this.dashTimer = 0;

        this.prevAttack1 = false;
        this.prevAttack2 = false;
        this.spriteFlipped = true;
        this.manaRegenTimer = 0; // For passive mana regen
    }

    receiveDamage(amount) {
        if (this.isBlocking) {
            // Half of the blocked portion comes back as mana. The base class applies the
            // 90% block (damageReduction) itself, so the hit is reduced exactly once.
            this.gainMana(amount * this.damageReduction * 0.5);
        }
        super.receiveDamage(amount);
    }

    update(keys, game, dt, platforms) {
        // Passive Mana Regen (very slow - 2 mana per second)
        this.manaRegenTimer += dt;
        if (this.manaRegenTimer >= 1.0) {
            this.gainMana(2);
            this.manaRegenTimer = 0;
        }

        // Reset states
        this.isBlocking = false;
        this.damageReduction = 0;

        // Ability 1: Shield Block (Hold F)
        if (keys.attack1) {
            if (this.mana > 0) {
                this.isBlocking = true;
                this.damageReduction = 0.9; // 90% reduction
                this.mana -= 10 * dt; // Drain mana while blocking
                if (this.mana < 0) this.mana = 0;
            }
        }

        // Ability 2: Shield Dash (Press G)
        if (keys.attack2 && !this.prevAttack2) {
            this.ability2(game);
        }

        // Handle teleport dash visual/damage logic here if needed, 
        // but ability2 will handle the movement.

        // If blocking, reduce movement speed
        const originalSpeed = this.speed;
        if (this.isBlocking) this.speed = 2;

        super.update(keys, game, dt, platforms);

        this.speed = originalSpeed; // Restore

        this.prevAttack1 = keys.attack1;
        this.prevAttack2 = keys.attack2;
    }

    ability2(game) {
        // Dash (Teleport-style like Sniper)
        const dashDistance = 250;
        const dir = this.facingDirection;
        const startX = this.x;
        const worldWidth = game && game.width ? game.width : 1200;
        const endX = Math.max(0, Math.min(worldWidth - this.width, startX + dir * dashDistance));

        if (endX === startX) return;

        if (this.spendMana(30)) {
            // Visual trail at OLD position
            const trail1 = new Projectile(this.x, this.y, 0, 0, this.tag, 'rgba(241, 196, 15, 0.5)', 0, 'dash_trail');
            trail1.width = this.width;
            trail1.height = this.height;
            trail1.duration = 15;
            game.addProjectile(trail1);

            // Damage along the path
            this.checkDashPathHit(game, startX, endX);

            this.x = endX;

            // Visual trail at NEW position
            const trail2 = new Projectile(this.x, this.y, 0, 0, this.tag, '#f1c40f', 0, 'dash_trail');
            trail2.width = this.width;
            trail2.height = this.height;
            trail2.duration = 10;
            game.addProjectile(trail2);
        }
    }

    checkDashPathHit(game, startX, endX) {
        const target = (this.tag === 'p1') ? game.player2 : game.player1;
        const minX = Math.min(startX, endX);
        const maxX = Math.max(startX, endX) + this.width;
        const overlapsVertically = target.y < this.y + this.height && target.y + target.height > this.y;
        const overlapsHorizontally = target.x < maxX && target.x + target.width > minX;

        // Check if target is within the horizontal range of the dash path
        // and vertically aligned with the Guardian
        if (overlapsHorizontally && overlapsVertically) {
            // Strong shove in the dash direction (a push, not a teleport).
            game.dealDamage(this, target, 40, { type: 'shield_dash', knockback: this.facingDirection * 80 });
        }
    }
    draw(ctx) {
        super.draw(ctx);
        if (this.koPose) return;

        if (typeof FX === 'undefined' || !this.anim) {
            // Draw Shield
            ctx.fillStyle = this.isBlocking ? '#f1c40f' : '#95a5a6';
            const shieldX = (this.facingDirection === 1) ? this.x + this.width - 5 : this.x - 5;
            ctx.fillRect(shieldX, this.y + 20, 10, 60);

            if (this.isBlocking) {
                // Visual glow for block
                ctx.strokeStyle = 'rgba(255, 215, 0, 0.5)';
                ctx.lineWidth = 5;
                ctx.strokeRect(this.x - 5, this.y - 5, this.width + 10, this.height + 10);
            }
            return;
        }

        const dir = this.facingDirection === 1 ? 1 : -1;
        const t = this.anim.time;
        const cx = this.x + this.width / 2;
        const cy = this.y + this.height * 0.46;

        // Kite shield on the leading arm.
        ctx.save();
        ctx.translate(dir === 1 ? this.x + this.width - 2 : this.x + 2, this.y + 50);
        ctx.scale(dir, 1);
        const shield = new Path2D();
        shield.moveTo(-4, -32);
        shield.quadraticCurveTo(6, -36, 14, -30);
        shield.lineTo(14, 8);
        shield.quadraticCurveTo(12, 28, 3, 38);
        shield.quadraticCurveTo(-6, 28, -8, 8);
        shield.lineTo(-8, -28);
        shield.closePath();
        const metal = ctx.createLinearGradient(-8, 0, 14, 0);
        metal.addColorStop(0, this.isBlocking ? '#a16207' : '#475569');
        metal.addColorStop(0.45, this.isBlocking ? '#fde047' : '#cbd5e1');
        metal.addColorStop(1, this.isBlocking ? '#ca8a04' : '#64748b');
        ctx.fillStyle = metal;
        ctx.fill(shield);
        ctx.lineWidth = 2;
        ctx.strokeStyle = this.isBlocking ? '#fef9c3' : '#e2e8f0';
        ctx.stroke(shield);
        ctx.fillStyle = this.isBlocking ? '#fff7ed' : '#94a3b8';
        ctx.fillRect(1, -22, 4, 44);
        ctx.fillRect(-5, -4, 16, 4);
        ctx.restore();

        if (!this.isBlocking) return;

        // Energy barrier arc in front while blocking.
        const radiusX = this.width * 0.95;
        const radiusY = this.height * 0.62;
        const pulse = 0.5 + 0.5 * Math.sin(t * 10);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.translate(cx, cy);
        ctx.scale(dir, 1);
        FX.drawGlow(ctx, radiusX * 0.75, 0, radiusY * 0.9, '#fde047', 0.22 + pulse * 0.12);
        ctx.beginPath();
        ctx.ellipse(0, 0, radiusX, radiusY, 0, -1.15, 1.15);
        ctx.strokeStyle = `rgba(254, 240, 138, ${0.55 + pulse * 0.35})`;
        ctx.lineWidth = 5;
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        // Hex lattice inside the arc.
        ctx.beginPath();
        ctx.ellipse(0, 0, radiusX, radiusY, 0, -1.15, 1.15);
        ctx.ellipse(0, 0, radiusX * 0.62, radiusY, 0, 1.15, -1.15, true);
        ctx.closePath();
        ctx.save();
        ctx.clip();
        ctx.strokeStyle = `rgba(253, 224, 71, ${0.16 + pulse * 0.12})`;
        ctx.lineWidth = 1.2;
        const size = 9;
        const rowStep = size * 1.73;
        const scroll = (t * 14) % rowStep;
        ctx.beginPath();
        for (let row = -7; row <= 7; row++) {
            for (let col = 0; col < 6; col++) {
                const hx = radiusX * 0.5 + col * size * 1.5;
                const hy = row * rowStep + (col % 2 ? size * 0.87 : 0) + scroll;
                for (let k = 0; k < 6; k++) {
                    const ang = Math.PI / 3 * k;
                    const px = hx + Math.cos(ang) * size * 0.9;
                    const py = hy + Math.sin(ang) * size * 0.9;
                    if (k === 0) ctx.moveTo(px, py);
                    else ctx.lineTo(px, py);
                }
                ctx.closePath();
            }
        }
        ctx.stroke();
        ctx.restore();
        ctx.restore();
    }
}
