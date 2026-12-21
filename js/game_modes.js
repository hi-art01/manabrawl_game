// Mode-only match rules: extra relic powers, Party Draft twists and live daily objectives.
// Fighter kits and stats are never changed here.
Game.install(class GameModes {
    initModeRules(options) {
        this.introInfo = options.intro || null;
        this.objective = options.objective || null;
        this.partyEvents = !!options.partyEvents;
        this.partyTimer = 14;
        this.lastPartyEvent = null;
        if (!this.relics.size) return;
        this.events.on('hit', ({ source, target, damage, type }) => {
            // Relic damage never triggers another relic.
            if (!(damage > 0) || !source || !target || String(type).startsWith('relic_')) return;
            if (source.tag === 'p1' && target.tag === 'p2' && this.relics.has('storm') &&
                this.combo.p1.count % 3 === 0 && this.roundTimer >= (this.relicTimers.storm || 0)) {
                this.relicTimers.storm = this.roundTimer + 1;
                this.dealDamage(this.player1, this.player2, 14, { type: 'relic_storm' });
                if (this.fx) {
                    const x = target.x + target.width / 2;
                    this.fx.lightning(x + 40, -20, x, target.y + target.height * 0.6, '#fde047', { width: 6, life: 0.3, priority: true });
                    this.fx.ring(x, target.y + target.height / 2, 10, 110, '#fde047', 0.35);
                }
            }
            if (source.tag === 'p2' && target.tag === 'p1' && this.relics.has('thorns')) {
                this.dealDamage(this.player1, this.player2, damage * 0.25, { type: 'relic_thorns' });
                if (this.fx) {
                    this.fx.streak(target.x + target.width / 2, target.y + target.height / 2,
                        this.player2.x + this.player2.width / 2, this.player2.y + this.player2.height / 2, '#4ade80', 6, 0.25);
                }
            }
        });
        this.events.on('dodgeAction', ({ player }) => {
            if (player.tag !== 'p1' || !this.relics.has('frost')) return;
            const x = player.x + player.width / 2;
            const y = player.y + player.height / 2;
            const enemy = this.player2;
            if (Math.hypot(enemy.x + enemy.width / 2 - x, enemy.y + enemy.height / 2 - y) < 230) enemy.addSlow('relic_frost', 0.5, 2);
            if (this.fx) {
                this.fx.ring(x, y, 20, 230, '#67e8f9', 0.45, { width: 7 });
                this.fx.debris(x, y, '#cffafe', 14, { speedMax: 520, additive: true, floorY: this.floorY });
            }
        });
    }

    // Phoenix Feather: survive one defeat per fight.
    tryRelicRevive(player) {
        if (player.tag !== 'p1' || !this.relics.has('phoenix') || this.relicTimers.phoenixUsed) return false;
        this.relicTimers.phoenixUsed = true;
        player.health = player.maxHealth * 0.35;
        player.ultimateImmunityTimer = Math.max(player.ultimateImmunityTimer || 0, 1.5);
        if (this.fx) {
            const x = player.x + player.width / 2;
            const y = player.y + player.height / 2;
            this.fx.explosion(x, y, 110, '#fb923c', { floorY: this.floorY });
            this.fx.embers(x, y, '#fde047', 34, { spreadX: 60, spreadY: 60, vy: -160, sizeMax: 11 });
            this.fx.banner('REBORN', { size: 84, duration: 1, color: '#fde68a', color2: '#f97316' });
            this.requestHitStop(0.16, true);
        } else this.showAnnouncement('Reborn!', '#fb923c');
        return true;
    }

    updateModeRules(dt) {
        if (this.relics.has('overflow') && this.player1.mana >= this.player1.maxMana - 0.01 && this.player1.health > 0) {
            this.player1.heal(3 * dt);
        }
        if (!this.partyEvents) return;
        this.partyTimer -= dt;
        if (this.partyTimer > 0) return;
        this.partyTimer = 18;
        const choices = Game.PARTY_EVENTS.filter(event => event !== this.lastPartyEvent);
        this.triggerPartyEvent(choices[Math.floor(Math.random() * choices.length)]);
    }

    triggerPartyEvent(event) {
        this.lastPartyEvent = event;
        event.run(this);
        if (this.fx) {
            this.fx.banner(event.name, { size: 62, duration: 1.5, y: 0.3, color: '#ffffff', color2: event.color, sub: event.description });
            this.fx.screenFlash(event.color, 0.22, 2);
        } else this.showAnnouncement(event.name, event.color);
    }

    objectiveText() {
        if (!this.objective) return '';
        return `Goal: ${this.objective.text} · ${this.objective.live(this)}`;
    }
});

Game.PARTY_EVENTS = [
    {
        name: 'POTION SHOWER', color: '#38bdf8', description: 'Mana rains from the sky',
        run(game) {
            for (let i = 0; i < 6; i++) game.potions.push(new Potion(60 + Math.random() * (game.width - 120), -50 - i * 70));
        }
    },
    {
        name: 'SUPER RAIN', color: '#facc15', description: 'Grab the ultimate orbs',
        run(game) {
            for (let i = 0; i < 3; i++) game.ultimateOrbs.push(new UltimateOrb(60 + Math.random() * (game.width - 120), -60 - i * 120));
        }
    },
    {
        name: 'MOON JUMP', color: '#a5b4fc', description: 'Low gravity for 8 seconds',
        run(game) {
            game.gravityMultiplier = game.getGravityMultiplier() * 0.5;
            game.schedule(8, () => { game.gravityMultiplier = game.getGravityMultiplier(); });
        }
    },
    {
        name: 'HAZARD FRENZY', color: '#fb923c', description: 'The arena fights back',
        run(game) {
            for (let i = 0; i < 4; i++) game.schedule(0.3 + i * 1.1, () => game.spawnMapHazard());
        }
    },
    {
        name: 'POWER SURGE', color: '#e879f9', description: 'Both fighters gain ultimate charge',
        run(game) { [game.player1, game.player2].forEach(player => player.gainUltimateCharge(50)); }
    },
    {
        name: 'COMEBACK!', color: '#4ade80', description: 'The weaker fighter recovers 25% health',
        run(game) {
            const weaker = game.player1.health / game.player1.maxHealth <= game.player2.health / game.player2.maxHealth ? game.player1 : game.player2;
            weaker.heal(weaker.maxHealth * 0.25);
        }
    }
];
