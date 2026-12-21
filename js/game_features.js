// Shared combat mechanics, team battles, arena interactions and match highlights.
Game.install(class GameFeatures {
    initFeatures(options, layout) {
        this.combatFeatures = options.combatFeatures === true;
        this.timeLimit = this.trainingMode ? 0 : Math.max(0, Number(options.timeLimit) || 0);
        this.overtime = false;
        this.controls = { p1: {}, p2: {} };
        this.combo = { p1: { count: 0, last: -10 }, p2: { count: 0, last: -10 } };
        this.arena = layout.interaction || null;
        this.arenaPlatforms = this.platforms.slice();
        this.phaseEnabled = this.storyBoss || !!options.bossPhase;
        this.bossPhase = 1;
        this.relics = new Set(options.relics || []);
        this.relicTimers = {};
        this.cosmeticFor = options.cosmeticFor || (() => null);
        [this.player1, this.player2].forEach(player => { player.cosmeticTint = this.cosmeticFor(player.getClassKey()); });
        this.replayFrames = [];
        this.replayClock = 0;
        this.captureHighlights = !!options.captureHighlights && typeof document !== 'undefined';
        this.events.on('hit', ({ source, target, damage, type }) => {
            if (type === 'relic_storm' || type === 'relic_thorns') return;
            if (!source || !target || source.tag === target.tag || !(damage > 0)) return;
            const attacker = this.getPlayer(source.tag);
            if (!attacker) return;
            const stats = this.getStatsFor(attacker);
            const combo = this.combo[attacker.tag];
            combo.count = this.roundTimer - combo.last <= 1 ? combo.count + 1 : 1;
            combo.last = this.roundTimer;
            const interrupted = this.combo[target.tag];
            if (interrupted) { interrupted.count = 0; interrupted.last = -10; }
            if (this.fx) {
                this.fx.comboHit(attacker.tag, combo.count, damage);
                if (interrupted) this.fx.endCombo(target.tag);
            }
            stats.hits = (stats.hits || 0) + 1;
            stats.bestCombo = Math.max(stats.bestCombo || 0, combo.count);
            if (this.combatFeatures) {
                attacker.gainUltimateCharge(damage * 0.55);
                target.gainUltimateCharge(damage * 0.35);
                if (attacker.mana < attacker.maxMana * 0.25) attacker.gainMana(Math.min(5, damage * 0.12));
            }
            if (attacker.tag === 'p1' && this.relics.has('vampire')) attacker.heal(damage * 0.12);
        });
        this.events.on('dodgeAction', ({ player }) => {
            const stats = this.getStatsFor(player);
            if (stats) stats.dodges = (stats.dodges || 0) + 1;
            if (player.tag === 'p1' && this.relics.has('flow')) player.gainMana(12);
        });
        this.events.on('ultimate', ({ player, spent }) => {
            if (!spent || player.tag !== 'p1') return;
            if (this.relics.has('aegis')) player.ultimateImmunityTimer = Math.max(player.ultimateImmunityTimer || 0, 1.5);
            if (this.relics.has('nova')) player.fireRadialUltimate(this, 8, 9, 9, '#fde68a', 'relic_nova');
        });
        this.events.on('projectile', ({ projectile }) => {
            if (!this.relics.has('echo') || projectile.owner !== 'p1' || projectile.type === 'relic_echo' ||
                !(projectile.damage > 0) || Math.abs(projectile.vx) < 2 || this.roundTimer < (this.relicTimers.echo || 0)) return;
            this.relicTimers.echo = this.roundTimer + 4;
            const echo = new Projectile(projectile.x, projectile.y, projectile.vx, projectile.vy - 1.5, 'p1', '#c084fc', projectile.damage * 0.5, 'relic_echo');
            echo.width = projectile.width;
            echo.height = projectile.height;
            echo.duration = 45;
            this.addProjectile(echo);
        });
        if (options.teams) {
            this.teams = {};
            for (const tag of ['p1', 'p2']) {
                const keys = options.teams[tag];
                this.teams[tag] = { active: 0, readyAt: 0, members: keys.map(key => ({ key, out: false, snapshot: null })) };
                this.stockCounts[tag] = keys.length;
            }
        }
        if (options.enemyStocks) this.stockCounts.p2 = options.enemyStocks;
        this.initModeRules(options);
    }

    prepareCombatInput(tag, raw, dt) {
        const player = this.getPlayer(tag);
        const state = this.controls[tag];
        const input = { ...raw };
        player.evadeTimer = Math.max(0, (player.evadeTimer || 0) - dt);
        player.evadeCooldown = Math.max(0, (player.evadeCooldown || 0) - dt);
        if (this.teams) {
            const chord = raw.down && raw.attack1 && raw.attack2;
            let switched = false;
            if (tag === 'p2' && this.p2IsNPC && player.health < player.maxHealth * 0.3) switched = this.switchTeamMember(tag, false);
            if (chord) {
                if (!state.tagChord) switched = this.switchTeamMember(tag, false) || switched;
                input.attack1 = input.attack2 = false;
            }
            state.tagChord = chord;
            if (chord || switched) {
                state.attack1Buffer = state.attack2Buffer = 0;
                state.attack1 = !!raw.attack1;
                state.attack2 = !!raw.attack2;
                return { ...input, attack1: false, attack2: false, ultimate: false };
            }
        }
        if (!this.combatFeatures) return input;
        for (const direction of ['left', 'right']) {
            if (raw[direction] && !state[direction]) {
                if (this.roundTimer - (state[direction + 'At'] ?? -10) <= 0.28) {
                    this.performDodge(this.getPlayer(tag), direction === 'left' ? -1 : 1);
                    state[direction + 'At'] = -10;
                } else {
                    state[direction + 'At'] = this.roundTimer;
                }
            }
            state[direction] = !!raw[direction];
        }
        if (raw.dodge && !state.dodge) this.performDodge(this.getPlayer(tag), raw.left ? -1 : raw.right ? 1 : player.facingDirection);
        state.dodge = !!raw.dodge;
        const body = this.getPlayer(tag).jackpotForm || this.getPlayer(tag);
        // Buffer presses made just before the common ability lockout expires.
        for (const [action, ability] of [['attack1', 'ability1'], ['attack2', 'ability2']]) {
            const remaining = this.getAbilityCooldown(body, ability).remaining;
            const bufferKey = action + 'Buffer';
            if (input[action] && !state[action] && remaining > 0 && remaining <= 0.15) state[bufferKey] = this.roundTimer + 0.18;
            if (state[bufferKey] > this.roundTimer) {
                input[action] = remaining <= dt;
                if (input[action]) state[bufferKey] = 0;
            }
            state[action] = !!raw[action];
        }
        return input;
    }

    performDodge(player, direction) {
        if (!player || player.health <= 0 || player.evadeCooldown > 0) return false;
        player.evadeTimer = 0.12;
        player.evadeCooldown = 1.6;
        player.hitstunTimer = 0;
        player.applyKnockback(direction * 80, { stun: 0, lift: false });
        if (player.mana < player.maxMana * 0.2) player.gainMana(3);
        if (this.fx) {
            const body = player.jackpotForm || player;
            const anim = body.ensureAnim();
            anim.roll = 1;
            anim.rollDir = direction;
            this.fx.afterimage(body, '#a5f3fc', 0.25, 0.5);
            this.fx.dust(body.x + body.width / 2, body.y + body.height, 7, { dir: -direction, speedMin: 60, speedMax: 240 });
        }
        this.events.emit('dodgeAction', { player });
        return true;
    }

    switchTeamMember(tag, defeated) {
        const team = this.teams?.[tag];
        if (!team || (!defeated && this.roundTimer < team.readyAt)) return false;
        const old = this.getPlayer(tag);
        const previous = team.members[team.active];
        let next = -1;
        for (let offset = 1; offset < team.members.length; offset++) {
            const index = (team.active + offset) % team.members.length;
            if (!team.members[index].out) { next = index; break; }
        }
        if (defeated) previous.out = true;
        if (next === -1) return false;
        if (!defeated) {
            const cooldowns = Object.fromEntries(Object.entries(old).filter(([key, value]) =>
                key !== 'minimumAbilityCooldown' && key.endsWith('Cooldown') && typeof value === 'number'));
            previous.snapshot = {
                health: old.health, maxHealth: old.maxHealth, mana: old.mana, charge: old.ultimateCharge,
                at: this.roundTimer, cooldowns, lockouts: { ...old.minimumAbilityCooldowns }
            };
        }
        team.active = next;
        const member = team.members[next];
        const FighterClass = Roster.classFor(member.key);
        const fighter = new FighterClass(old.x, old.y, old.color);
        fighter.cosmeticTint = this.cosmeticFor(member.key);
        fighter.tag = tag;
        fighter.game = this;
        fighter.events = this.events;
        fighter.manaGainMultiplier = this.manaGainMultiplier;
        fighter.facingDirection = old.facingDirection;
        this.applyUpgrades(fighter, {});
        this.applyTalents(fighter, []);
        if (tag === 'p2' && this.p2IsNPC && this.npcStatBonuses) this.applyNPCBoost(fighter);
        this.applyModifierStats(fighter);
        this.applyGameSpeedStats(fighter);
        if (member.snapshot) {
            const snapshot = member.snapshot;
            const timeOnBench = Math.max(0, this.roundTimer - snapshot.at);
            fighter.health = Math.min(fighter.maxHealth, snapshot.health);
            fighter.mana = Math.min(fighter.maxMana, snapshot.mana);
            fighter.ultimateCharge = Math.min(fighter.ultimateRequirement || 100, snapshot.charge);
            fighter.ultimateReady = fighter.ultimateCharge >= (fighter.ultimateRequirement || 100);
            for (const [key, value] of Object.entries(snapshot.cooldowns)) fighter[key] = Math.max(0, value - timeOnBench);
            for (const [key, value] of Object.entries(snapshot.lockouts)) fighter.minimumAbilityCooldowns[key] = Math.max(0, value - timeOnBench);
        }
        if (defeated) {
            fighter.x = this.spawnPoints[tag].x;
            fighter.y = this.floorY - fighter.height;
            fighter.ultimateImmunityTimer = 1.5;
        } else {
            fighter.x = Math.max(0, Math.min(this.width - fighter.width, old.x + (old.width - fighter.width) / 2));
            fighter.y = Math.max(0, Math.min(this.floorY - fighter.height, old.y + old.height - fighter.height));
            fighter.vy = old.vy;
        }
        fighter._fxTeleported = true;
        this.projectiles = this.projectiles.filter(projectile => projectile.owner !== tag);
        this.minions = this.minions.filter(minion => minion.owner !== tag && minion.tag !== tag);
        this.timers = this.timers.filter(timer => timer.owner !== old && timer.owner !== old.jackpotForm);
        if (tag === 'p1') this.player1 = fighter;
        else this.player2 = fighter;
        for (const combo of Object.values(this.combo)) { combo.count = 0; combo.last = -10; }
        team.readyAt = this.roundTimer + 5;
        // Arriving partners land with a shockwave that shoves a nearby enemy back.
        const enemy = this.getPlayer(tag === 'p1' ? 'p2' : 'p1');
        const gap = (enemy.x + enemy.width / 2) - (fighter.x + fighter.width / 2);
        if (!defeated && enemy.health > 0 && Math.abs(gap) < 190 && Math.abs(enemy.y - fighter.y) < 160) enemy.applyKnockback((Math.sign(gap) || 1) * 75);
        if (this.fx) this.tagInFx(fighter, old, defeated);
        else this.showAnnouncement(
Roster.displayName(member.key) + ' tags in!', '#a5f3fc');
        this.events.emit('tag', { tag, player: fighter });
        return true;
    }

    updateMatchFeatures(dt) {
        if (this.timeLimit && !this.overtime && this.roundTimer >= this.timeLimit - 15) {
            this.overtime = true;
            this.hazardTimer = Math.min(this.hazardTimer, 2);
            if (this.fx) this.fx.banner('OVERTIME', { size: 100, duration: 1.3, color: '#fef08a', color2: '#f97316', sub: 'Hazards speed up' });
            else this.showAnnouncement('OVERTIME!', '#facc15');
        }
        if (this.phaseEnabled && this.bossPhase === 1 && this.player2.health <= this.player2.maxHealth * 0.5 && this.player2.health > 0) {
            this.bossPhase = 2;
            if (this.fx) this.bossTransformFx();
            else this.showAnnouncement(Roster.displayName(this.player2.getClassKey()) + ' — Phase II', '#fb7185');
            this.player2.gainUltimateCharge(35);
            this.hazardTimer = Math.min(this.hazardTimer, 2);
            const key = this.player2.getClassKey();
            const role = Roster.meta(key)?.role || '';
            if (/defend|tank|support/i.test(role)) {
                this.bossMechanic = 'ward';
                this.player2.ultimateImmunityTimer = Math.max(this.player2.ultimateImmunityTimer || 0, 1.2);
            } else if (/ranged|mage|control|marksman/i.test(role)) {
                this.bossMechanic = 'storm';
            } else this.bossMechanic = 'pursuit';
            this.bossPulseAt = this.roundTimer + 4;
        }
        if (this.bossPhase === 2 && this.roundTimer >= this.bossPulseAt) {
            this.bossPulseAt = this.roundTimer + 8;
            if (this.bossMechanic === 'ward') {
                this.ultimateOrbs.push(new UltimateOrb(this.width / 2 - 20, 0));
            } else if (this.bossMechanic === 'storm') {
                const x = Math.max(0, Math.min(this.width - 100, this.player1.x));
                this.queueHazardColumn(x, 100, 100, this.floorY - 100, 1, '#c084fc', 10, 1.2);
            } else {
                this.player2.gainUltimateCharge(15);
            }
        }
        this.updateInteractiveArena(dt);
        this.updateModeRules(dt);
        if (this.fx) this.updateAmbience(dt);
    }

    checkTimeLimit() {
        if (!this.running || this.koSequence || !this.timeLimit || this.roundTimer < this.timeLimit) return;
        let winner = 'draw';
        if (this.stockCounts.p1 !== this.stockCounts.p2) winner = this.stockCounts.p1 > this.stockCounts.p2 ? 'p1' : 'p2';
        else {
            const health1 = this.remainingHealthFraction('p1');
            const health2 = this.remainingHealthFraction('p2');
            if (Math.abs(health1 - health2) > 0.001) winner = health1 > health2 ? 'p1' : 'p2';
        }
        this.roundOver(winner, 'time');
    }

    remainingHealthFraction(tag) {
        const player = this.getPlayer(tag);
        const team = this.teams?.[tag];
        const activeHealth = Math.max(0, player.health) / player.maxHealth;
        if (!team) return activeHealth;
        return team.members.reduce((total, member, index) => {
            if (member.out) return total;
            if (index === team.active) return total + activeHealth;
            return total + (member.snapshot ? Math.max(0, member.snapshot.health) / member.snapshot.maxHealth : 1);
        }, 0);
    }

    updateInteractiveArena(dt) {
        if (!this.arena) return;
        const players = [this.player1, this.player2];
        for (const platform of this.arenaPlatforms) {
            const standing = players.filter(player => player.grounded && Math.abs(player.y + player.height - platform.y) < 5 &&
                player.x + player.width > platform.x && player.x < platform.x + platform.w);
            if (platform.moving) {
                const previous = platform.x;
                platform.x = platform.originX + Math.sin(this.roundTimer * 0.75) * platform.moving;
                standing.forEach(player => { player.x += platform.x - previous; });
            }
            if (platform.breakable) {
                if (platform.brokenUntil > this.roundTimer) continue;
                if (platform.brokenUntil) { platform.brokenUntil = 0; platform.wear = 0; }
                platform.wear = Math.max(0, (platform.wear || 0) + (standing.length ? dt : -dt * 0.4));
                if (platform.wear >= 1.4) {
                    platform.brokenUntil = this.roundTimer + 5;
                    for (let i = 0; this.fx && i < 6; i++) {
                        const x = platform.x + platform.w * (i + 0.5) / 6;
                        this.fx.debris(x, platform.y, 'rgb(120, 72, 48)', 4, { floorY: this.floorY, sizeMax: 13 });
                        this.fx.smoke(x, platform.y + 8, 1, { color: 'rgb(120, 100, 90)' });
                    }
                    if (this.fx) this.fx.addShake(6);
                }
            }
        }
        this.platforms = this.arenaPlatforms.filter(platform => !(platform.brokenUntil > this.roundTimer));
        for (const player of players) {
            const px = player.x + player.width / 2;
            const py = player.y + player.height / 2;
            if (this.arena.portals && this.roundTimer >= (player.portalReadyAt || 0)) {
                const index = this.arena.portals.findIndex(portal => Math.hypot(px - portal.x, py - portal.y) < 45);
                if (index !== -1) {
                    const exit = this.arena.portals[1 - index];
                    if (this.fx) {
                        for (const portal of this.arena.portals) {
                            this.fx.ring(portal.x, portal.y, 20, 150, '#c084fc', 0.45, { width: 7, squashX: 0.6 });
                            this.fx.star(portal.x, portal.y, 110, '#e9d5ff', 0.3, 12);
                        }
                    }
                    player.x = exit.x - player.width / 2;
                    player.y = exit.y - player.height / 2;
                    player.portalReadyAt = this.roundTimer + 2;
                    player._fxTeleported = true;
                }
            }
        }
        if (this.arena.shrine) {
            const shrine = this.arena.shrine;
            const nearby = players.filter(player => Math.hypot(player.x + player.width / 2 - shrine.x, player.y + player.height / 2 - shrine.y) < 95);
            this.shrineStatus = nearby.length === 1 ? nearby[0].tag : nearby.length === 2 ? 'contested' : 'free';
            if (nearby.length === 1) nearby[0].gainMana(10 * dt);
        }
    }

    drawInteractiveArena(ctx) {
        if (!this.arena) return;
        if (this.fx) { this.drawArenaFx(ctx); return; }
        ctx.save();
        for (const portal of this.arena.portals || []) {
            ctx.strokeStyle = '#c084fc';
            ctx.lineWidth = 5;
            ctx.beginPath();
            ctx.ellipse(portal.x, portal.y, 35, 72, 0, 0, Math.PI * 2);
            ctx.stroke();
        }
        if (this.arena.shrine) {
            const shrine = this.arena.shrine;
            const status = this.shrineStatus;
            const color = status === 'contested' ? '#facc15' : status === 'p1' ? '#38bdf8' : status === 'p2' ? '#fb7185' : '#94a3b8';
            ctx.fillStyle = color + '22';
            ctx.strokeStyle = color;
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(shrine.x, shrine.y, 95, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.font = 'bold 16px sans-serif';
            ctx.fillStyle = '#bae6fd';
            ctx.textAlign = 'center';
            ctx.fillText('MANA SHRINE', shrine.x, shrine.y - 4);
            ctx.font = '14px sans-serif';
            ctx.fillText(status === 'contested' ? 'Contested' : status === 'p1' || status === 'p2' ? 'Restoring mana' : 'Stand inside to recharge', shrine.x, shrine.y + 18);
        }
        for (const platform of this.arenaPlatforms) {
            if (!platform.breakable) continue;
            if (platform.brokenUntil > this.roundTimer) {
                const progress = Math.max(0, Math.min(1, 1 - (platform.brokenUntil - this.roundTimer) / 5));
                ctx.fillStyle = '#fb718533';
                ctx.fillRect(platform.x, platform.y, platform.w, platform.h);
                ctx.fillStyle = '#fbbf24';
                ctx.fillRect(platform.x, platform.y + platform.h, platform.w * progress, 3);
                continue;
            }
            ctx.strokeStyle = platform.wear > 0.7 ? '#fb7185' : '#fbbf24';
            ctx.lineWidth = 3;
            ctx.strokeRect(platform.x, platform.y, platform.w, platform.h);
            if (platform.wear > 0) {
                ctx.fillStyle = '#fb7185';
                ctx.fillRect(platform.x, platform.y - 5, platform.w * Math.min(1, platform.wear / 1.4), 3);
            }
        }
        ctx.restore();
    }

    captureReplayFrame() {
        if (!this.captureHighlights || this.countdown) return;
        this.replayClock += this.frameDt || 0;
        if (this.replayClock < 0.12) return;
        this.replayClock = 0;
        const frame = this.replayFrames.length >= 32 ? this.replayFrames.shift() : document.createElement('canvas');
        frame.width = 640;
        frame.height = 400;
        frame.getContext('2d').drawImage(this.ctx.canvas, 0, 0, 640, 400);
        this.replayFrames.push(frame);
    }
});
