// Map identity effects, map themes and timed map hazards.
Game.install(class GameMap {
    updateMapIdentity(dt) {
        this.mapPulse += dt;
        this.mapIdentityTimer += dt;

        if (this.mapName === 'Sky Pillars') {
            const gust = Math.sin(this.roundTimer * 1.8) * 0.42;
            [this.player1, this.player2].forEach(player => {
                if (!player.grounded) player.x = Math.max(0, Math.min(this.width - player.width, player.x + gust));
            });
            return;
        }

        if (this.mapName === 'Lava Caverns') {
            if (this.mapIdentityTimer >= 1) {
                [this.player1, this.player2].forEach(player => {
                    if (player.grounded && player.y + player.height >= this.floorY - 2) {
                        player.incomingDamageType = 'map_hazard';
                        player.takeDamage(2);
                        player.incomingDamageType = null;
                        if (!this.fx) this.addBurst(player.x + player.width / 2, player.y + player.height, '#fb923c', 4);
                    }
                });
                this.mapIdentityTimer = 0;
            }
            return;
        }

        if (this.mapName === 'Floating Isles') {
            if (this.mapIdentityTimer >= 7) {
                const rx = 80 + Math.random() * (this.width - 160);
                this.potions.push(new Potion(rx, -40));
                this.showAnnouncement('Island bloom!', '#bef264');
                this.mapIdentityTimer = 0;
            }
            return;
        }

        if (this.mapName === 'Celestial Tower') {
            [this.player1, this.player2].forEach(player => {
                if (player.y < this.height * 0.42) player.gainUltimateCharge(4 * dt);
            });
            return;
        }

        if (this.mapName === 'Chaos Bridges') {
            if (this.mapIdentityTimer >= 5.5) {
                const target = Math.random() > 0.5 ? this.player1 : this.player2;
                this.queueHazardColumn(target.x + target.width / 2 - 32, Math.max(80, target.y - 120), 64, 220, 1, '#f472b6', 12, 0.75);
                this.mapIdentityTimer = 0;
            }
            return;
        }

        if (this.mapName === 'Titan Expanse') {
            const distance = Math.abs((this.player1.x + this.player1.width / 2) - (this.player2.x + this.player2.width / 2));
            if (distance > 720) {
                this.player1.gainUltimateCharge(2 * dt);
                this.player2.gainUltimateCharge(2 * dt);
            }
        }
    }

    getMapTheme(name) {
        const themes = {
            'Central Arena': {
                skyTop: '#2f3640',
                skyBottom: '#0f1720',
                accent: 'rgba(255, 210, 120, 0.14)',
                floorTop: '#7f5539',
                floorBottom: '#3d2b1f',
                platformTop: '#d9c7a2',
                platformFace: '#6f4e37',
                platformEdge: '#f7e7c6',
                haze: 'rgba(255,255,255,0.05)'
            },
            'Sky Pillars': {
                skyTop: '#7dd3fc',
                skyBottom: '#e0f2fe',
                accent: 'rgba(255,255,255,0.35)',
                floorTop: '#94a3b8',
                floorBottom: '#475569',
                platformTop: '#f8fafc',
                platformFace: '#cbd5e1',
                platformEdge: '#ffffff',
                haze: 'rgba(255,255,255,0.18)'
            },
            'Floating Isles': {
                skyTop: '#22c55e',
                skyBottom: '#0f766e',
                accent: 'rgba(255,255,200,0.18)',
                floorTop: '#4d7c0f',
                floorBottom: '#365314',
                platformTop: '#bef264',
                platformFace: '#4d7c0f',
                platformEdge: '#ecfccb',
                haze: 'rgba(255,255,255,0.08)'
            },
            'Lava Caverns': {
                skyTop: '#2b0b0b',
                skyBottom: '#5b1a10',
                accent: 'rgba(255,120,60,0.18)',
                floorTop: '#ff7a18',
                floorBottom: '#7c2d12',
                platformTop: '#f59e0b',
                platformFace: '#7c2d12',
                platformEdge: '#fde68a',
                haze: 'rgba(255,180,120,0.07)'
            },
            'Celestial Tower': {
                skyTop: '#1d4ed8',
                skyBottom: '#312e81',
                accent: 'rgba(250,245,255,0.22)',
                floorTop: '#cbd5e1',
                floorBottom: '#64748b',
                platformTop: '#f8fafc',
                platformFace: '#94a3b8',
                platformEdge: '#ffffff',
                haze: 'rgba(255,255,255,0.14)'
            },
            'Chaos Bridges': {
                skyTop: '#111827',
                skyBottom: '#1f2937',
                accent: 'rgba(244,114,182,0.12)',
                floorTop: '#f97316',
                floorBottom: '#7c2d12',
                platformTop: '#fdba74',
                platformFace: '#9a3412',
                platformEdge: '#ffedd5',
                haze: 'rgba(255,255,255,0.05)'
            },
            'Titan Expanse': {
                skyTop: '#172554',
                skyBottom: '#14532d',
                accent: 'rgba(250,204,21,0.13)',
                floorTop: '#4ade80',
                floorBottom: '#166534',
                platformTop: '#bbf7d0',
                platformFace: '#15803d',
                platformEdge: '#fef3c7',
                haze: 'rgba(255,255,255,0.08)'
            }
        };

        return themes[name] || themes['Central Arena'];
    }

    updateHazards(dt) {
        this.hazardTimer -= dt;
        if (this.hazardTimer <= 0) {
            this.spawnMapHazard();
            this.hazardTimer = this.overtime || this.bossPhase === 2 ? Math.min(4, this.getHazardDelay()) : this.getHazardDelay();
        }

        this.hazardWarnings.forEach(w => {
            w.timer -= dt;
            if (w.timer <= 0 && !w.triggered) {
                w.triggered = true;
                w.trigger(this);
            }
        });
        this.hazardWarnings = this.hazardWarnings.filter(w => !w.triggered);
    }

    spawnMapHazard() {
        if (this.mapName === 'Sky Pillars') {
            const side = Math.random() > 0.5 ? 1 : -1;
            this.hazardWarnings.push({
                type: 'wind',
                x: side === 1 ? this.width - 220 : 0,
                y: 120,
                w: 220,
                h: this.floorY - 120,
                timer: 1.2,
                triggered: false,
                trigger: (game) => {
                    [game.player1, game.player2].forEach(player => {
                        if ((side === 1 && player.x > game.width / 2) || (side === -1 && player.x < game.width / 2)) {
                            // A strong shove toward the middle (over a few frames, not a teleport).
                            player.applyKnockback(side === 1 ? -120 : 120, { stun: 0.1, lift: false });
                            if (game.fx) game.fx.afterimage(player.jackpotForm || player, '#e0f2fe', 0.3, 0.4);
                        }
                    });
                    game.events.emit('hazard', { kind: 'wind', side });
                    if (game.fx) game.spawnWindGust(side);
                }
            });
            return;
        }

        if (this.mapName === 'Floating Isles') {
            const x = 200 + Math.random() * (this.width - 400);
            this.queueHazardColumn(x, 0, 40, this.floorY, 1, '#fde68a', 18, 1.1);
            return;
        }

        if (this.mapName === 'Lava Caverns') {
            const x = 150 + Math.random() * (this.width - 300);
            this.queueHazardColumn(x, this.floorY - 180, 60, 180, -1, '#fb923c', 22, 0.9);
            return;
        }

        if (this.mapName === 'Celestial Tower') {
            const x = 560 + Math.random() * 160;
            this.queueHazardColumn(x, 0, 70, this.floorY, 1, '#dbeafe', 20, 1.0);
            return;
        }

        if (this.mapName === 'Chaos Bridges') {
            const y = 180 + Math.random() * 340;
            this.hazardWarnings.push({
                type: 'bolt',
                x: 0,
                y,
                w: this.width,
                h: 24,
                timer: 0.9,
                triggered: false,
                trigger: (game) => {
                    const bolt = new Projectile(0, y, 0, 0, 'hazard', 'rgba(244, 114, 182, 0.7)', 18, 'hazard_line');
                    bolt.width = game.width;
                    bolt.height = 24;
                    bolt.duration = 14;
                    game.addProjectile(bolt);
                    game.events.emit('hazard', { kind: 'bolt' });
                }
            });
            return;
        }

        const x = this.width / 2 - 60;
        this.queueHazardColumn(x, 120, 120, this.floorY - 120, 1, '#fcd34d', 16, 1.0);
    }

    spawnWindGust(side) {
        const fromX = side === 1 ? this.width + 40 : -40;
        for (let i = 0; i < 16; i++) {
            const y = 130 + Math.random() * (this.floorY - 150);
            const length = 140 + Math.random() * 220;
            const x2 = fromX - side * (260 + Math.random() * 520);
            this.fx.streak(x2 + side * length, y, x2, y + (Math.random() - 0.5) * 10, i % 3 === 0 ? '#ffffff' : '#bae6fd', 2 + Math.random() * 3, 0.3 + Math.random() * 0.25);
        }
        this.fx.addShake(3);
    }

    queueHazardColumn(x, y, w, h, dir, color, damage, warningTime) {
        this.hazardWarnings.push({
            type: 'column',
            x,
            y,
            w,
            h,
            dir,
            color,
            timer: warningTime,
            triggered: false,
            trigger: (game) => {
                // Hits each fighter once; the push goes away from the column's centre.
                const hazard = new Projectile(x, y, 0, 0, 'hazard', color, damage, 'map_hazard');
                hazard.width = w;
                hazard.height = h;
                hazard.duration = 18;
                hazard.knockback = dir * 20;
                game.addProjectile(hazard);
                game.events.emit('hazard', { kind: 'column' });
            }
        });
    }
});
