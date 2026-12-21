class Turret {
    constructor(x, y, owner, target) {
        this.x = x;
        this.y = y;
        this.width = 40;
        this.height = 40;
        this.owner = owner;
        this.target = target;
        this.facingDirection = target && target.x < x ? -1 : 1;
        this.active = true;
        this.health = 50;
        this.fireTimer = 0;
        this.fireRate = 1.0; // Seconds between shots
        this.color = '#7f8c8d'; // Gray metallic
        this.duration = 600; // 10 seconds at 60fps? No, dt-based. Let's use 10 seconds.
        this.lifeTimer = 10.0;
    }

    update(dt, game) {
        this.lifeTimer -= dt;
        if (this.lifeTimer <= 0) this.active = false;

        this.fireTimer += dt;
        if (this.fireTimer >= this.fireRate) {
            this.fire(game);
            this.fireTimer = 0;
        }

        // Turret takes damage if hit? For now, let's just make it timed.
    }

    fire(game) {
        const speed = 8;
        const sourceX = this.x + this.width / 2;
        const sourceY = this.y + this.height / 2;
        const targetX = this.target ? this.target.x + this.target.width / 2 : sourceX + this.facingDirection * 200;
        const targetY = this.target ? this.target.y + this.target.height / 2 : sourceY;
        const dx = targetX - sourceX;
        const dy = targetY - sourceY;
        const dist = Math.max(1, Math.hypot(dx, dy));
        const vx = (dx / dist) * speed;
        const vy = (dy / dist) * speed;
        if (dx !== 0) this.facingDirection = dx < 0 ? -1 : 1;

        const p = new Projectile(
            sourceX - 5,
            sourceY - 5,
            vx,
            vy,
            this.owner,
            '#f1c40f', // yellow
            10,
            'bullet'
        );
        p.width = 10;
        p.height = 10;
        game.addProjectile(p);
    }

    draw(ctx) {
        if (typeof FX !== 'undefined' && FX.active) {
            this.drawStyled(ctx);
            return;
        }
        ctx.fillStyle = this.color;
        // Base
        ctx.fillRect(this.x, this.y + 20, this.width, 20);
        // Head
        ctx.fillRect(this.x + 10, this.y, 20, 25);

        // Cannon (fixed when placed)
        let angle = this.facingDirection === 1 ? 0 : Math.PI;
        if (this.target) {
            const sourceX = this.x + this.width / 2;
            const sourceY = this.y + 12;
            const targetX = this.target.x + this.target.width / 2;
            const targetY = this.target.y + this.target.height / 2;
            angle = Math.atan2(targetY - sourceY, targetX - sourceX);
        }

        ctx.save();
        ctx.translate(this.x + 20, this.y + 12);
        ctx.rotate(angle);
        ctx.fillStyle = '#2c3e50';
        ctx.fillRect(0, -5, 25, 10);
        ctx.restore();

        // Timer bar
        ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
        ctx.fillRect(this.x, this.y - 10, this.width, 4);
        ctx.fillStyle = '#f1c40f';
        ctx.fillRect(this.x, this.y - 10, this.width * (this.lifeTimer / 10.0), 4);
    }

    // Cosmetic redraw: riveted metal body, aiming barrel and a muzzle flash right after each shot.
    drawStyled(ctx) {
        const cx = this.x + this.width / 2;
        const t = FX.now;
        ctx.save();
        const metal = ctx.createLinearGradient(0, this.y + 20, 0, this.y + 40);
        metal.addColorStop(0, '#cbd5e1');
        metal.addColorStop(0.5, '#64748b');
        metal.addColorStop(1, '#334155');
        ctx.fillStyle = metal;
        ctx.beginPath();
        ctx.moveTo(this.x + 5, this.y + 22);
        ctx.lineTo(this.x + this.width - 5, this.y + 22);
        ctx.lineTo(this.x + this.width, this.y + 40);
        ctx.lineTo(this.x, this.y + 40);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.6)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = '#e2e8f0';
        [8, 19, 30].forEach(dx => ctx.fillRect(this.x + dx, this.y + 33, 2, 2));

        const head = ctx.createRadialGradient(cx - 4, this.y + 9, 2, cx, this.y + 15, 14);
        head.addColorStop(0, '#f8fafc');
        head.addColorStop(1, '#475569');
        ctx.fillStyle = head;
        ctx.beginPath();
        ctx.arc(cx, this.y + 15, 11, Math.PI, 0);
        ctx.lineTo(cx + 11, this.y + 24);
        ctx.lineTo(cx - 11, this.y + 24);
        ctx.closePath();
        ctx.fill();

        let angle = this.facingDirection === 1 ? 0 : Math.PI;
        if (this.target) {
            angle = Math.atan2(
                this.target.y + this.target.height / 2 - (this.y + 12),
                this.target.x + this.target.width / 2 - (this.x + this.width / 2)
            );
        }
        ctx.save();
        ctx.translate(this.x + 20, this.y + 12);
        ctx.rotate(angle);
        const recoil = this.fireTimer < 0.1 ? (1 - this.fireTimer / 0.1) * 4 : 0;
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(-recoil, -4, 24, 8);
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(20 - recoil, -5, 6, 10);
        if (this.fireTimer < 0.08) {
            ctx.globalCompositeOperation = 'lighter';
            FX.drawGlow(ctx, 30, 0, 20, '#fde047', 1 - this.fireTimer / 0.08, true);
        }
        ctx.restore();

        ctx.fillStyle = Math.sin(t * 8) > 0 ? '#4ade80' : '#166534';
        ctx.beginPath();
        ctx.arc(cx, this.y + 28, 2.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = 'rgba(15, 23, 42, 0.7)';
        ctx.fillRect(this.x, this.y - 11, this.width, 6);
        ctx.fillStyle = '#facc15';
        ctx.fillRect(this.x + 1, this.y - 10, Math.max(0, (this.width - 2) * (this.lifeTimer / 10.0)), 4);
        ctx.restore();
    }
}

class Alchemist extends Character {
    constructor(x, y, color) {
        super(x, y, color);
        this.maxMana = 100;
        this.mana = 40;
        this.prevAttack1 = false;
        this.prevAttack2 = false;
        this.spriteFlipped = true;
    }

    update(keys, game, dt, platforms) {
        super.update(keys, game, dt, platforms);

        // Passive Mana Regen (5 per second)
        this.gainMana(5 * dt);

        if (keys.attack1 && !this.prevAttack1) this.ability1(game);
        if (keys.attack2 && !this.prevAttack2) this.ability2(game);

        this.prevAttack1 = keys.attack1;
        this.prevAttack2 = keys.attack2;
    }

    ability1(game) {
        // Deploy Turret
        if (this.spendMana(50)) {
            const target = (this.tag === 'p1') ? game.player2 : game.player1;
            const turret = new Turret(this.x, this.y + this.height - 40, this.tag, target);
            game.minions.push(turret);
        }
    }

    ability2(game) {
        // Acid Blast
        if (this.spendMana(20)) {
            const dir = this.facingDirection;
            const p = new Projectile(
                this.x + (dir === 1 ? this.width : -30),
                this.y + 30,
                dir * 10,
                0,
                this.tag,
                '#2ecc71', // Emerald green
                15,
                'acid'
            );
            p.width = 30;
            p.height = 15;
            game.addProjectile(p);
        }
    }
}
