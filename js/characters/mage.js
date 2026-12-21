class Mage extends Character {
    constructor(x, y, color) {
        super(x, y, color);
        this.maxMana = 300; // High start
        this.mana = 300;    // Starts full
        this.novaCooldown = 0;
        this.prevAttack1 = false;
        this.prevAttack2 = false;
        this.spriteFlipped = true;
    }

    update(keys, game, dt, platforms) {
        super.update(keys, game, dt, platforms);

        if (this.novaCooldown > 0) {
            this.novaCooldown -= dt;
        }

        if (keys.attack1 && !this.prevAttack1) this.ability1(game);
        if (keys.attack2 && !this.prevAttack2) this.ability2(game);

        this.prevAttack1 = keys.attack1;
        this.prevAttack2 = keys.attack2;
    }

    ability1(game) {
        // Ice Shard
        if (this.spendMana(10)) {
            const dir = this.facingDirection;
            game.addProjectile(new Projectile(
                this.x + (dir === 1 ? this.width : 0),
                this.y + 10,
                dir * 12,
                0,
                this.tag,
                'cyan',
                15,
                'ice'
            ));
        }
    }

    ability2(game) {
        // Lightning Nova (Radial Area)
        if (this.novaCooldown <= 0 && this.spendMana(50)) {
            this.novaCooldown = 5.0; // 5 second cooldown
            // Lightning Nova: a static 300px burst centred on the Mage for 20 frames.
            const size = 300;
            const p = new Projectile(
                this.x + this.width / 2 - size / 2,
                this.y + this.height / 2 - size / 2,
                0,
                0,
                this.tag,
                'rgba(150, 50, 255, 0.5)', // Semi-transparent purple
                30,
                'nova'
            );
            p.width = size;
            p.height = size;
            p.duration = 20; // frames
            game.addProjectile(p);
        }
    }
}
