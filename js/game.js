// Core match: construction, the fixed-step loop, game-time timers, damage, collisions
// and round flow. The other js/game_*.js files add methods with Game.install(class { ... }).
class Game {
    constructor(ctx, p1Class, p2Class, chosenMapName = 'Random', p2IsNPC = false, options = {}) {
        this.ctx = ctx;
        this.viewWidth = ctx.canvas.width;
        this.viewHeight = ctx.canvas.height;
        this.width = this.viewWidth;
        this.height = this.viewHeight;
        // One shared InputManager for the whole page (js/input.js); rounds never add key listeners.
        this.input = options.input || (typeof Input !== 'undefined' ? Input : null);
        this.events = new EventBus();
        this.timers = [];
        this.lastTime = 0;
        this.accumulator = 0;
        this.renderAlpha = 1;
        this.frameDt = 0;
        this.rafId = 0;
        this.paused = false;
        this.countdown = null;
        this.p2IsNPC = p2IsNPC;
        this.onRoundEnd = options.onRoundEnd || null;
        this.matchState = options.matchState || null;
        this.modifier = options.modifier || 'None';
        this.roundNumber = options.roundNumber || 1;
        this.npcLevel = options.npcLevel || 'Adept';
        this.npcStatBonuses = options.npcStatBonuses !== false;
        this.npcProfile = this.getNPCProfile(this.npcLevel);
        this.gameSpeed = options.gameSpeed || 'Normal';
        this.gameSpeedProfile = this.getGameSpeedProfile(this.gameSpeed);
        this.stocksPerRound = Math.max(1, Number(options.stocksPerRound) || 1);
        this.stockCounts = { p1: this.stocksPerRound, p2: this.stocksPerRound };
        this.storyMode = !!options.storyMode;
        this.storyBoss = !!options.storyBoss;
        this.trainingMode = !!options.trainingMode;
        this.includeCrossover = options.includeCrossover !== false;

        let layout;
        if (chosenMapName === 'Random') {
            layout = MapLayouts[Math.floor(Math.random() * MapLayouts.length)];
        } else {
            layout = MapLayouts.find(m => m.name === chosenMapName) || MapLayouts[0];
        }

        this.width = layout.width || this.viewWidth;
        this.height = layout.height || this.viewHeight;
        this.fitToView = !!layout.fitToView;
        this.renderScale = this.fitToView ? Math.min(this.viewWidth / this.width, this.viewHeight / this.height) : 1;
        this.renderOffsetX = this.fitToView ? (this.viewWidth - this.width * this.renderScale) / 2 : 0;
        this.renderOffsetY = this.fitToView ? (this.viewHeight - this.height * this.renderScale) / 2 : 0;
        this.floorY = this.height - 100;
        this.platforms = layout.platforms.map(platform => ({ ...platform, originX: platform.x }));
        this.dynamicPlatforms = !!layout.interaction;
        this.mapArtName = layout.theme || layout.name;
        this.mapName = layout.name;
        this.mapTheme = this.getMapTheme(layout.theme || this.mapName);
        this.cameraX = 0;
        this.cameraY = 0;
        this.gravityMultiplier = this.getGravityMultiplier();
        this.manaGainMultiplier = this.getManaGainMultiplier();
        this.roundTimer = 0;
        this.suddenDeathActive = false;
        this.suddenDeathTick = 0;
        this.messageClearTimer = null;

        this.prevUltimate1 = false;
        this.prevUltimate2 = false;

        const p1SpawnX = layout.spawns?.p1 ?? 100;
        const p2SpawnX = layout.spawns?.p2 ?? this.width - 200;
        this.spawnPoints = {
            p1: { x: p1SpawnX, y: this.floorY - 100 },
            p2: { x: p2SpawnX, y: this.floorY - 100 }
        };
        this.player1 = new p1Class(p1SpawnX, this.floorY - 100, 'blue');
        this.player2 = new p2Class(p2SpawnX, this.floorY - 100, 'red');
        this.player1.tag = 'p1';
        this.player2.tag = 'p2';
        this.player2.facingDirection = -1;
        [this.player1, this.player2].forEach(player => {
            // Start standing on the floor instead of dropping in from inside it.
            player.y = this.floorY - player.height;
            player.game = this;
            player.events = this.events;
            player.manaGainMultiplier = this.manaGainMultiplier;
            player.recentDamageEvents = [];
        });
        const initialFocusX = ((this.player1.x + this.player1.width / 2) + (this.player2.x + this.player2.width / 2)) / 2;
        const initialFocusY = ((this.player1.y + this.player1.height / 2) + (this.player2.y + this.player2.height / 2)) / 2;
        this.cameraX = this.fitToView ? 0 : Math.max(0, Math.min(Math.max(0, this.width - this.viewWidth), initialFocusX - this.viewWidth / 2));
        this.cameraY = this.fitToView ? 0 : Math.max(0, Math.min(Math.max(0, this.height - this.viewHeight), initialFocusY - this.viewHeight / 2));

        this.minions = [];
        this.projectiles = [];
        this.potions = [];
        this.ultimateOrbs = [];
        this.hazardWarnings = [];
        this.visualEffects = [];
        this.screenShake = 0;
        this.mapIdentityTimer = 0;
        this.mapPulse = 0;
        this.roundStats = this.createRoundStats();
        this.bindEvents();

        this.applyUpgrades(this.player1, options.upgrades?.p1 || {});
        this.applyUpgrades(this.player2, options.upgrades?.p2 || {});
        this.applyTalents(this.player1, options.talents?.p1 || []);
        this.applyTalents(this.player2, options.talents?.p2 || []);
        if (this.p2IsNPC && !this.trainingMode && this.npcStatBonuses) this.applyNPCBoost(this.player2);
        if (this.storyBoss) this.applyStoryBossBoost(this.player2);
        this.applyModifierStats(this.player1);
        this.applyModifierStats(this.player2);
        this.applyGameSpeedStats(this.player1);
        this.applyGameSpeedStats(this.player2);

        this.hazardTimer = this.getHazardDelay(true);
        this.potionSpawnTimer = this.getPotionSpawnDelay(true);
        this.ultimateOrbTimer = this.getUltimateOrbDelay(true);
        this.running = true;

        // Cosmetic effects state (fx.js / map_fx.js). Gameplay never reads any of this.
        this.fx = typeof FX !== 'undefined' ? new FX.EffectSystem(this) : null;
        this.mapRenderer = this.fx && typeof MapRenderer !== 'undefined' ? new MapRenderer(this) : null;
        if (this.mapRenderer && !this.mapRenderer.ready) this.mapRenderer = null;
        if (this.fx && this.mapRenderer) this.fx.dustColor = this.mapRenderer.dustColor;
        this.hitStop = 0;
        this.hitStopCooldown = 0;
        this.koSequence = null;
        this.koZoom = 1;
        this.pendingImpact = null;
        this.healFxBuffer = { p1: 0, p2: 0 };
        this.blockFxTime = { p1: -1, p2: -1 };
        this.hudState = null;
        this.announcementCapture = null;
        this.training = this.trainingMode ? this.createTrainingState(options.training || {}) : null;
        this.initFeatures(options, layout);
        this.beginCountdown(options.countdown);
    }

    // Stats, AI memory, hit feedback and audio all listen to the fighters' events
    // instead of wrapping their takeDamage / heal / gainMana methods.
    bindEvents() {
        const isFighter = player => player === this.player1 || player === this.player2;
        this.events.on('damaged', ({ player, amount, type }) => {
            if (!isFighter(player)) return;
            const stats = this.getStatsFor(player);
            if (stats) {
                stats.damageTaken += amount;
                if (type === 'map_hazard' || type === 'hazard_line' || type === 'sudden_death') stats.hazardsTaken += amount;
            }
            this.recordDamageTaken(player, amount, type);
            this.onPlayerDamaged(player, amount, type);
        });
        this.events.on('dodged', ({ player }) => {
            if (isFighter(player)) this.onPlayerDodged(player);
        });
        this.events.on('blocked', ({ player, type, adapted }) => {
            if (isFighter(player)) this.onPlayerBlocked(player, type, adapted);
        });
        this.events.on('healed', ({ player, amount }) => {
            if (!isFighter(player)) return;
            const stats = this.getStatsFor(player);
            if (stats) stats.healing += amount;
            this.onPlayerHealed(player, amount);
        });
        this.events.on('manaGained', ({ player, amount }) => {
            const stats = isFighter(player) ? this.getStatsFor(player) : null;
            if (stats) stats.manaGained += amount;
        });
        if (typeof Sound !== 'undefined' && Sound.bindGame) Sound.bindGame(this);
    }

    // ROUND N -> 3 -> 2 -> 1 -> FIGHT! Fighters are frozen until FIGHT (effects keep running).
    beginCountdown(option) {
        const players = [this.player1, this.player2];
        if (this.fx) players.forEach(player => this.fx.summon(player.x + player.width / 2, this.floorY, 130, FX.teamColor(player.tag)));
        const enabled = option !== false && !this.trainingMode
            && (typeof Settings === 'undefined' || Settings.get('countdown') !== false);
        if (!enabled) {
            this.countdown = null;
            if (this.fx) {
                const label = this.trainingMode ? 'TRAINING' : 'FIGHT!';
                this.fx.banner(label, { size: this.trainingMode ? 96 : 124, duration: 0.95, color: '#fef08a', color2: '#f97316', sub: this.trainingMode ? this.mapName : '' });
            }
            if (option !== false) this.events.emit('fight', { game: this });
            return;
        }
        const introTime = this.beginVersusIntro();
        this.countdown = { t: -introTime, next: 0, introVisible: introTime > 0 };
    }

    updateCountdown(rawDt) {
        const cd = this.countdown;
        cd.t += rawDt;
        this.updateVersusIntro(cd);
        const stages = Game.COUNTDOWN_STAGES;
        while (cd.next < stages.length && cd.t >= stages[cd.next].at) {
            const stage = stages[cd.next];
            cd.next += 1;
            this.showCountdownStage(stage);
        }
        if (cd.next >= stages.length && cd.t >= Game.COUNTDOWN_END) this.countdown = null;
    }

    showCountdownStage(stage) {
        const fx = this.fx;
        if (stage.label === 'round') {
            const title = this.introInfo?.round?.toUpperCase() || this.introInfo?.title || `ROUND ${this.roundNumber}`;
            const sub = this.modifier === 'None' ? this.mapName : `${this.mapName}  ·  ${this.modifier}`;
            if (fx) fx.banner(title, { size: 84, duration: 0.9, color: '#e0f2fe', color2: '#38bdf8', sub });
            else this.showAnnouncement(`Round ${this.roundNumber}`, '#e0f2fe');
            this.events.emit('countdown', { stage: 'round', game: this });
            return;
        }
        if (stage.label === 'fight') {
            if (fx) fx.banner('FIGHT!', { size: 124, duration: 0.95, color: '#fef08a', color2: '#f97316' });
            else this.showAnnouncement('FIGHT!', '#fef08a');
            this.events.emit('fight', { game: this });
            return;
        }
        if (fx) fx.banner(stage.label, { size: 140, duration: 0.85, color: '#ffffff', color2: '#fbbf24' });
        else this.showAnnouncement(stage.label, '#ffffff');
        this.events.emit('countdown', { stage: stage.label, game: this });
    }

    createRoundStats() {
        return {
            p1: { damageDealt: 0, damageTaken: 0, healing: 0, manaGained: 0, pickups: 0, ultimates: 0, hazardsTaken: 0 },
            p2: { damageDealt: 0, damageTaken: 0, healing: 0, manaGained: 0, pickups: 0, ultimates: 0, hazardsTaken: 0 }
        };
    }

    getStatsFor(playerOrTag) {
        const tag = typeof playerOrTag === 'string' ? playerOrTag : playerOrTag?.tag;
        return tag && this.roundStats ? this.roundStats[tag] : null;
    }

    getPlayer(tag) {
        if (tag === 'p1') return this.player1;
        if (tag === 'p2') return this.player2;
        return null;
    }

    showAnnouncement(text, color = '#facc15') {
        // While an ultimate is firing, its announcement becomes the on-canvas cut-in instead.
        if (this.announcementCapture) {
            this.announcementCapture.push({ text, color });
            return;
        }
        if (typeof document === 'undefined') return;

        const messageArea = document.getElementById('message-area');
        if (!messageArea) return;

        messageArea.textContent = text;
        messageArea.style.color = color;
        messageArea.style.setProperty('--message-glow', color);
        messageArea.classList.remove('pop');
        void messageArea.offsetWidth;
        messageArea.classList.add('pop');
        if (this.messageClearTimer) window.clearTimeout(this.messageClearTimer);
        this.messageClearTimer = window.setTimeout(() => {
            messageArea.textContent = '';
        }, 1200);
    }

    // ------------------------------------------------------------------
    // Game-time timers: they pause with the game, freeze during hit-stop, follow
    // the game speed and are dropped when the round ends.
    // ------------------------------------------------------------------
    schedule(seconds, fn, owner = null) {
        const timer = { remaining: Math.max(0, Number(seconds) || 0), fn, owner, cancelled: false };
        this.timers.push(timer);
        return timer;
    }

    cancelTimer(timer) {
        if (timer) timer.cancelled = true;
    }

    updateTimers(dt) {
        if (!this.timers.length) return;
        const due = [];
        this.timers = this.timers.filter(timer => {
            if (timer.cancelled) return false;
            timer.remaining -= dt;
            if (timer.remaining > 0) return true;
            due.push(timer);
            return false;
        });
        due.forEach(timer => {
            try {
                timer.fn();
            } catch (error) {
                console.error('[game] scheduled effect failed', error);
            }
        });
    }

    // Damage that isn't a projectile (dashes, slams, curses). Credits the attacker's stats
    // and on-hit talents exactly like a projectile hit would.
    dealDamage(source, target, amount, options = {}) {
        if (!target || typeof target.takeDamage !== 'function' || !(amount > 0)) return 0;
        const type = options.type || 'direct';
        const sourceTag = source && (source.tag === 'p1' || source.tag === 'p2') ? source.tag : (options.owner || null);
        const scaled = options.scale === false ? amount : this.scaleDamageForSpeed(amount, sourceTag);
        const healthBefore = target.health;
        target.incomingDamageType = type;
        target.takeDamage(scaled);
        const adapted = target.ignoredIncomingDamageType === type;
        if (adapted) target.ignoredIncomingDamageType = null;
        target.incomingDamageType = null;
        const dealt = Math.max(0, healthBefore - target.health);
        const attacker = this.getPlayer(sourceTag);
        if (dealt > 0 && attacker) {
            const stats = this.getStatsFor(sourceTag);
            if (stats) stats.damageDealt += dealt;
            this.applyTalentOnHit(attacker, target, dealt);
        }
        if (!adapted && !(target.evadeTimer > 0) && options.knockback && target.applyKnockback) target.applyKnockback(options.knockback, options.knockbackOptions || {});
        this.events.emit('hit', { source, target, damage: dealt, type, direct: true });
        return dealt;
    }

    addProjectile(proj) {
        if (!proj) return proj;
        // Melee hitboxes ride along with whoever swung them instead of hanging in the air.
        if (proj.followOwner === undefined && Game.MELEE_TYPES.has(proj.type) && (proj.owner === 'p1' || proj.owner === 'p2')) {
            proj.followOwner = true;
        }
        const owner = proj.followOwner && (proj.followEntity || this.getPlayer(proj.owner));
        if (owner) {
            proj._followX = owner.x;
            proj._followY = owner.y;
        }
        this.projectiles.push(proj);
        if (this.combatFeatures && this.fx && proj.damage >= 35 && proj.owner !== 'hazard' && proj.owner !== 'effect') {
            this.fx.ring(proj.x + proj.width / 2, proj.y + proj.height / 2, 12, Math.max(45, Math.min(145, proj.width)), '#fbbf24', 0.25, { width: 3 });
        }
        if (typeof ProjectileFX !== 'undefined') ProjectileFX.onSpawn(proj, this);
        this.events.emit('projectile', { projectile: proj });
        return proj;
    }

    followOwner(proj) {
        const owner = proj.followEntity || this.getPlayer(proj.owner);
        if (!owner) return;
        if (proj._followX === undefined) {
            proj._followX = owner.x;
            proj._followY = owner.y;
            return;
        }
        proj.x += owner.x - proj._followX;
        proj.y += owner.y - proj._followY;
        proj._followX = owner.x;
        proj._followY = owner.y;
    }

    // ------------------------------------------------------------------
    // Loop: real time drives effects and menus; gameplay advances in fixed 1/60 s
    // steps so speed no longer depends on the monitor's refresh rate.
    // ------------------------------------------------------------------
    start() {
        if (!this.running) return;
        if (this.input) this.input.preventGameKeys = true;
        this.lastTime = 0;
        if (typeof requestAnimationFrame === 'function') this.rafId = requestAnimationFrame(time => this.loop(time));
    }

    loop(timestamp) {
        this.rafId = 0;
        if (!this.running) return;
        this.frame(timestamp);
        if (this.running) this.rafId = requestAnimationFrame(time => this.loop(time));
    }

    frame(timestamp) {
        if (!this.lastTime) this.lastTime = timestamp;
        const rawDt = Math.min(Math.max(0, (timestamp - this.lastTime) / 1000), 0.1);
        this.lastTime = timestamp;
        this.frameDt = rawDt;
        const input = this.input;
        if (input && input.poll) input.poll();
        if (input && input.pausePressed && input.pausePressed()) this.handlePauseInput();
        if (!this.paused) {
            this.advance(rawDt);
            this.draw();
        }
        if (input && input.endFrame) input.endFrame();
    }

    advance(rawDt) {
        if (this.koSequence) {
            this.renderAlpha = 1;
            this.updateKOSequence(rawDt);
            return;
        }
        if (this.countdown) {
            this.updateCountdown(rawDt);
            // Idle breathing/auras keep playing while the fighters wait for FIGHT.
            [this.player1, this.player2].forEach(player => {
                if (typeof player.updateAnimation === 'function') player.updateAnimation(rawDt, this);
            });
            if (this.fx) this.fx.update(rawDt);
            return;
        }
        if (this.hitStop > 0) {
            // Heavy hits freeze the action for a few frames; effects keep drifting so it reads as impact, not lag.
            this.hitStop -= rawDt;
            if (this.fx) this.fx.update(rawDt * 0.2, rawDt);
            return;
        }

        this.hitStopCooldown = Math.max(0, this.hitStopCooldown - rawDt);
        const step = Game.STEP;
        this.accumulator += rawDt * (this.gameSpeedProfile.timeScale || 1);
        let steps = 0;
        while (this.accumulator + 1e-9 >= step && steps < Game.MAX_STEPS) {
            this.step(step);
            this.accumulator = Math.max(0, this.accumulator - step);
            steps += 1;
            if (!this.running || this.koSequence || this.hitStop > 0) break;
        }
        // A long stall (tab switch, breakpoint) drops the backlog instead of fast-forwarding.
        if (steps >= Game.MAX_STEPS) this.accumulator = Math.min(this.accumulator, step * 0.999);
        this.renderAlpha = this.koSequence ? 1 : Math.max(0, Math.min(1, this.accumulator / step));
        if (this.fx) this.fx.update(rawDt);
    }

    step(dt) {
        this.capturePrevious();
        this.update(dt);
        if (!this.running || this.koSequence) return;
        this.checkCollisions();
        // Lethal projectile hits still get the same Second Wind check as direct hits.
        this.tryTriggerSecondWind(this.player1);
        this.tryTriggerSecondWind(this.player2);
        this.processDefeats();
        this.checkTimeLimit();
    }

    // Positions at the start of a step, so drawing can blend between steps.
    capturePrevious() {
        const keep = entity => {
            entity._px = entity.x;
            entity._py = entity.y;
        };
        keep(this.player1);
        keep(this.player2);
        this.projectiles.forEach(keep);
        this.minions.forEach(keep);
        this.potions.forEach(keep);
        this.ultimateOrbs.forEach(keep);
    }

    handlePauseInput() {
        if (!this.running || this.koSequence) return;
        if (!this.paused) {
            this.setPaused(true);
            return;
        }
        const menus = typeof Menus !== 'undefined' ? Menus : null;
        if (menus && menus.handleBack && menus.handleBack()) return;
        this.setPaused(false);
    }

    setPaused(paused) {
        const next = !!paused;
        if (next === this.paused) return;
        if (next && (!this.running || this.koSequence)) return;
        this.paused = next;
        this.lastTime = 0;
        if (this.input) {
            this.input.preventGameKeys = !next;
            this.input.releaseAll();
        }
        this.events.emit(next ? 'paused' : 'resumed', { game: this });
        const menus = typeof Menus !== 'undefined' ? Menus : null;
        if (menus) {
            if (next && menus.openPause) menus.openPause(this);
            else if (!next && menus.closePause) menus.closePause(this);
        }
    }

    togglePause() {
        this.setPaused(!this.paused);
    }

    // Stop this match for good (quit, restart): no more frames, timers or listeners.
    destroy() {
        this.running = false;
        this.paused = false;
        if (this.rafId && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(this.rafId);
        this.rafId = 0;
        this.timers = [];
        if (this.input) this.input.preventGameKeys = false;
        if (this.messageClearTimer && typeof window !== 'undefined') window.clearTimeout(this.messageClearTimer);
        if (this.hudHitTimers && typeof window !== 'undefined') {
            Object.values(this.hudHitTimers).forEach(timer => window.clearTimeout(timer));
        }
        if (typeof document !== 'undefined') {
            document.querySelectorAll('.player-hud.hud-hit').forEach(hud => hud.classList.remove('hud-hit'));
        }
        this.setIntroVisible(false);
        this.events.emit('destroyed', { game: this });
        this.events.clear();
    }

    // ------------------------------------------------------------------
    // Round-end K.O. sequence (cosmetic): freeze play, launch the loser, then hand off.
    // ------------------------------------------------------------------
    startKOSequence(winnerTag, outTags) {
        const losers = [];
        if (outTags.p1) losers.push(this.player1);
        if (outTags.p2) losers.push(this.player2);
        const doubleKO = losers.length > 1;
        const focus = losers.length === 1 ? losers[0] : null;
        const focusX = focus ? focus.x + focus.width / 2 : this.width / 2;
        const focusY = focus ? focus.y + focus.height / 2 : this.floorY - 200;

        this.koSequence = { t: 0, sim: 0, duration: 2.2, winnerTag, losers, focusX, focusY };
        losers.forEach(player => {
            const other = player === this.player1 ? this.player2 : this.player1;
            const away = (player.x + player.width / 2) < (other.x + other.width / 2) ? -1 : 1;
            player.koLaunch = { vx: away * 420, vy: -760, dir: away, landed: false };
            player.koPose = { rot: 0, dir: away };
            player.vx = 0;
            player.vy = 0;
            player.knockbackVx = 0;
        });

        this.hitStop = 0;
        this.fx.ko(focusX, focusY, focus ? FX.teamColor(focus.tag) : '#fb7185', doubleKO ? 'DOUBLE K.O.' : 'K.O.!');
        const draw = winnerTag === 'draw';
        const cpuWins = winnerTag === 'p2' && this.p2IsNPC;
        const winner = cpuWins ? Roster.displayName(this.player2.getClassKey()).toUpperCase() : winnerTag === 'p1' ? 'PLAYER 1' : 'PLAYER 2';
        this.fx.banner(draw ? 'DRAW' : winnerTag === 'p1' && this.introInfo?.victory || `${winner} WINS`, {
            size: 54, delay: 1.0, duration: 1.15, y: 0.62,
            color: draw ? '#e2e8f0' : (winnerTag === 'p1' ? '#bae6fd' : '#fecaca'),
            color2: draw ? '#a78bfa' : FX.teamColor(winnerTag)
        });
    }

    updateKOSequence(rawDt) {
        const ko = this.koSequence;
        ko.t += rawDt;
        // Slow-motion for the first beat, then real time.
        const timeScale = ko.t < 0.55 ? 0.3 : 1;
        const dt = rawDt * timeScale;
        ko.sim += dt;
        if (this.fx) this.fx.update(dt, rawDt);

        ko.losers.forEach(player => {
            const launch = player.koLaunch;
            if (!launch) return;
            launch.vy += 2100 * dt;
            player.x += launch.vx * dt;
            player.y += launch.vy * dt;
            if (player.x < 0 || player.x > this.width - player.width) {
                player.x = Math.max(0, Math.min(this.width - player.width, player.x));
                launch.vx *= -0.4;
            }
            const floor = this.floorY - player.height;
            if (player.y > floor) {
                player.y = floor;
                if (!launch.landed && this.fx) {
                    this.fx.landing(player.x + player.width / 2, this.floorY, player.width * 1.6, 1.2);
                    this.fx.debris(player.x + player.width / 2, this.floorY - 4, this.mapRenderer ? this.mapRenderer.debrisColor : 'rgb(68, 52, 44)', 8, { floorY: this.floorY });
                }
                launch.landed = true;
                launch.vy = launch.vy > 260 ? -launch.vy * 0.28 : 0;
                launch.vx *= 0.55;
            }
            const spin = FX.math.easeOutCubic(Math.min(1, ko.sim / 0.95));
            player.koPose.rot = launch.dir * (Math.PI * 2 * spin + Math.PI / 2 * spin);
            // A transformed Gambler draws its borrowed form, so move that body too.
            if (player.jackpotForm) {
                player.jackpotForm.x = player.x;
                player.jackpotForm.y = player.y + player.height - player.jackpotForm.height;
                player.jackpotForm.koPose = player.koPose;
            }
        });

        this.victoryFx(ko);
        const zoomIn = FX.math.easeOutCubic(Math.min(1, ko.t / 0.45));
        const zoomOut = FX.math.easeInOutSine(Math.max(0, Math.min(1, (ko.t - 1.5) / 0.6)));
        this.koZoom = 1 + 0.16 * zoomIn * (1 - zoomOut * 0.6);

        if (ko.t >= ko.duration) {
            this.roundOver(ko.winnerTag);
        }
    }

    getInputFor(tag) {
        if (tag === 'p2' && this.p2IsNPC) {
            if (this.trainingMode) return this.getTrainingDummyInput(this.player2, this.player1);
            return this.getAIInput(this.player2, this.player1);
        }
        if (this.input && this.input.getPlayerInput) return this.input.getPlayerInput(tag);
        return { left: false, right: false, jump: false, down: false, attack1: false, attack2: false, ultimate: false };
    }

    update(dt) {
        this.roundTimer += dt;
        this.updateTimers(dt);
        this.updateMatchFeatures(dt);
        if (this.trainingMode) {
            // Training is a clean room: no hazards, map effects, pickups or sudden death.
            this.mapPulse += dt;
        } else {
            this.updateMapIdentity(dt);
            this.updateHazards(dt);
            this.updateSuddenDeath(dt);
        }
        this.updateAIState(dt);
        this.updateVisualEffects(dt);
        this.player1.updateStatusEffects(dt);
        this.player2.updateStatusEffects(dt);

        const p1Keys = this.prepareCombatInput('p1', this.getInputFor('p1'), dt);
        const p2Keys = this.prepareCombatInput('p2', this.getInputFor('p2'), dt);
        this.currentInputs = { p1: p1Keys, p2: p2Keys };
        this.player1.update(p1Keys, this, dt, this.platforms);
        this.handleUltimateInput(this.player1, p1Keys.ultimate, 'p1');
        this.player2.update(p2Keys, this, dt, this.platforms);
        this.handleUltimateInput(this.player2, p2Keys.ultimate, 'p2');
        this.updateTalentEffects(dt);

        const projectileFx = this.fx && typeof ProjectileFX !== 'undefined' ? ProjectileFX : null;
        this.projectiles.forEach(p => {
            p.update(dt, this);
            if (p.followOwner) this.followOwner(p);
            if (projectileFx) projectileFx.tick(p, dt, this);
        });
        this.projectiles = this.projectiles.filter(p => p.active);

        if (this.minions) {
            this.minions.forEach(m => m.update(dt, this));
            if (this.fx) this.updateMinionFx();
            this.minions = this.minions.filter(m => m.active);
        }

        if (!this.trainingMode) {
            this.potionSpawnTimer -= dt;
            if (this.potionSpawnTimer <= 0) {
                const dropLevel = Math.max(this.player1?.potionDropLevel || 0, this.player2?.potionDropLevel || 0);
                const dropCount = 1 + Math.floor(dropLevel / 2) + (dropLevel > 0 && Math.random() < dropLevel * 0.18 ? 1 : 0);
                for (let i = 0; i < dropCount; i++) {
                    const rx = Math.random() * (this.width - 50) + 25;
                    this.potions.push(new Potion(rx, -50 - i * 28));
                }
                this.potionSpawnTimer = this.getPotionSpawnDelay();
            }

            this.ultimateOrbTimer -= dt;
            if (this.ultimateOrbTimer <= 0) {
                const rx = Math.random() * (this.width - 80) + 40;
                this.ultimateOrbs.push(new UltimateOrb(rx, -60));
                this.ultimateOrbTimer = this.getUltimateOrbDelay();
            }
        }

        this.potions.forEach(p => p.update(dt, this));
        this.potions = this.potions.filter(p => p.active);
        this.ultimateOrbs.forEach(o => o.update(dt, this));
        this.ultimateOrbs = this.ultimateOrbs.filter(o => o.active);

        if (this.trainingMode) this.updateTraining(dt);
    }

    updateMinionFx() {
        this.minions.forEach(minion => {
            const cx = minion.x + (minion.width || 40) / 2;
            if (!minion._fxSeen) {
                minion._fxSeen = true;
                this.fx.summon(cx, minion.y + (minion.height || 40), Math.max(60, (minion.width || 40) * 1.5), minion.color || '#a3e635');
            }
            if (!minion.active && !minion._fxGone) {
                minion._fxGone = true;
                this.fx.poof(cx, minion.y + (minion.height || 40) / 2, 'rgb(148, 163, 184)', Math.max(30, minion.width || 40));
            }
        });
    }

    processDefeats() {
        if (this.trainingMode) {
            this.processTrainingDefeats();
            return;
        }
        const p1Defeated = this.player1.health <= 0 && !(this.player1.tryAvoidRoundLoss && this.player1.tryAvoidRoundLoss(this))
            && !this.tryRelicRevive(this.player1);
        const p2Defeated = this.player2.health <= 0 && !(this.player2.tryAvoidRoundLoss && this.player2.tryAvoidRoundLoss(this));
        if (!p1Defeated && !p2Defeated) return;

        if (p1Defeated) this.stockCounts.p1 -= 1;
        if (p2Defeated) this.stockCounts.p2 -= 1;

        const p1Out = this.stockCounts.p1 <= 0;
        const p2Out = this.stockCounts.p2 <= 0;

        if (p1Out || p2Out) {
            if (this.teams) {
                for (const [tag, out] of [['p1', p1Out], ['p2', p2Out]]) {
                    if (out) this.teams[tag].members[this.teams[tag].active].out = true;
                }
            }
            const winnerTag = this.resolveWinner(p1Out, p2Out);
            this.events.emit('ko', { winnerTag, out: { p1: p1Out, p2: p2Out } });
            if (this.fx) this.startKOSequence(winnerTag, { p1: p1Out, p2: p2Out });
            else this.roundOver(winnerTag);
            return;
        }

        const message = p1Defeated && p2Defeated
            ? `Double KO! Stocks ${this.stockCounts.p1} - ${this.stockCounts.p2}`
            : `${p1Defeated ? 'Player 1' : 'Player 2'} lost a stock!`;
        this.showAnnouncement(message, '#facc15');
        this.events.emit('stockLost', { p1: p1Defeated, p2: p2Defeated });
        if (this.fx) {
            [[p1Defeated, this.player1], [p2Defeated, this.player2]].forEach(([defeated, player]) => {
                if (!defeated) return;
                const cx = player.x + player.width / 2;
                const cy = player.y + player.height / 2;
                this.fx.explosion(cx, cy, 85, FX.teamColor(player.tag), { floorY: this.floorY, debrisColor: this.mapRenderer ? this.mapRenderer.debrisColor : undefined });
                this.fx.star(cx, cy, 160, '#ffffff', 0.35, 12);
                this.fx.text(cx, player.y - 24, 'STOCK LOST', '#fde68a', { size: 30, life: 1.3, vy: -70 });
            });
            this.fx.screenFlash('#ffffff', 0.4, 3);
            this.requestHitStop(0.14, true);
        }
        this.resetForNextStock({ p1: p1Defeated, p2: p2Defeated });
    }

    // If both fighters run out on the same step, whoever dealt more damage this
    // round takes it. Exactly equal damage is a draw (no point for either side).
    resolveWinner(p1Out, p2Out) {
        if (p1Out && !p2Out) return 'p2';
        if (p2Out && !p1Out) return 'p1';
        const dealt1 = this.roundStats?.p1?.damageDealt || 0;
        const dealt2 = this.roundStats?.p2?.damageDealt || 0;
        if (Math.abs(dealt1 - dealt2) < 0.5) return 'draw';
        return dealt1 > dealt2 ? 'p1' : 'p2';
    }

    resetForNextStock(defeated = {}) {
        if (defeated.p1 && !this.switchTeamMember('p1', true)) this.resetPlayerForStock(this.player1, this.spawnPoints.p1, 1);
        if (defeated.p2 && !this.switchTeamMember('p2', true)) this.resetPlayerForStock(this.player2, this.spawnPoints.p2, -1);
    }

    resetPlayerForStock(player, spawn, facingDirection) {
        player.x = spawn.x;
        player.y = -player.height - 40;
        player._px = player.x;
        player._py = player.y;
        player.vx = 0;
        player.vy = 2;
        player.grounded = false;
        player.health = player.maxHealth;
        player.mana = player.maxMana;
        player.ultimateCharge = 0;
        player.ultimateReady = false;
        player.facingDirection = facingDirection;
        player.immune = false;
        player.incomingDamageType = null;
        player.minimumAbilityCooldowns = { ability1: 0, ability2: 0 };
        player.manaLockTimer = 0;
        player.invertedControlsTimer = 0;
        player.ultimateImmunityTimer = Math.max(player.ultimateImmunityTimer || 0, 1.5);
        player.gamblerJackpotTimer = 0;
        player.infiniteManaTimer = 0;
        player.evadeTimer = 0;
        player.evadeCooldown = 0;
        if (player.clearStatusEffects) player.clearStatusEffects();
        player._fxTeleported = true;
        if (this.fx) {
            this.fx.respawn(spawn.x + player.width / 2, this.floorY, player.height, FX.teamColor(player.tag));
        }
    }

    handleUltimateInput(player, pressed, tag) {
        const prevKey = tag === 'p1' ? 'prevUltimate1' : 'prevUltimate2';
        if (pressed && !this[prevKey]) {
            const wasReady = !!player.ultimateReady;
            const chargeBefore = player.ultimateCharge || 0;
            this.announcementCapture = this.fx ? [] : null;
            let used = false;
            let captured = [];
            try {
                used = player.useUltimate(this);
            } finally {
                captured = this.announcementCapture || [];
                this.announcementCapture = null;
            }

            // Only a real (charge-spending) ultimate gets the cut-in; commands and refusals stay as text.
            const spent = used && wasReady && (!player.ultimateReady || (player.ultimateCharge || 0) < chargeBefore);
            if (used) {
                const stats = this.getStatsFor(player);
                if (stats) stats.ultimates += 1;
                this.events.emit('ultimate', { player, spent });
            }
            if (spent && this.fx) {
                const first = captured.shift();
                const className = player.getUltimateClassName ? player.getUltimateClassName() : '';
                const name = first ? first.text : (player.getUltimateName ? player.getUltimateName(className) : 'Ultimate');
                const color = first ? first.color : (player.getUltimateColor ? player.getUltimateColor(className) : '#facc15');
                this.fx.ultimate(player, name, color);
                this.ultimateStageFx(player, color);
                this.requestHitStop(0.1, true);
            } else if (used && this.fx) {
                const cx = player.x + player.width / 2;
                const cy = player.y + player.height / 2;
                const color = captured[0] ? captured[0].color : '#facc15';
                this.fx.ring(cx, cy, 10, 120, color, 0.4, { width: 5 });
                this.fx.glow(cx, cy, 120, color, 0.3, { hot: true, size2: 30 });
            } else if (used) {
                this.addBurst(player.x + player.width / 2, player.y + player.height / 2, '#facc15', 26, 'Ultimate');
                this.screenShake = Math.max(this.screenShake, 9);
            }
            captured.forEach(entry => this.showAnnouncement(entry.text, entry.color));
        }
        this[prevKey] = pressed;
    }

    updateSuddenDeath(dt) {
        if (this.modifier !== 'Sudden Death') return;
        if (this.roundTimer < 30) return;

        this.suddenDeathActive = true;
        this.suddenDeathTick += dt;
        if (this.suddenDeathTick >= 1) {
            [this.player1, this.player2].forEach(player => {
                player.incomingDamageType = 'sudden_death';
                player.takeDamage(4);
                player.incomingDamageType = null;
            });
            this.suddenDeathTick = 0;
        }
    }

    roundOver(winnerTag, reason = 'ko') {
        if (!this.running) return;
        this.running = false;
        this.timers = [];
        if (this.input) this.input.preventGameKeys = false;
        if (this.messageClearTimer) window.clearTimeout(this.messageClearTimer);
        if (typeof document !== 'undefined') {
            const message = document.getElementById('message-area');
            if (message) message.textContent = '';
        }
        this.events.emit('roundOver', { winnerTag, game: this });
        if (this.onRoundEnd) {
            this.onRoundEnd(winnerTag, {
                mapName: this.mapName,
                modifier: this.modifier,
                stats: JSON.parse(JSON.stringify(this.roundStats || {})),
                duration: this.roundTimer,
                reason,
                stocksPerRound: this.stocksPerRound,
                stocksRemaining: { ...this.stockCounts }
            });
        }
    }

    checkCollisions() {
        const p1 = this.player1;
        const p2 = this.player2;
        // Hits can spawn more projectiles; those are checked from the next step on.
        const count = this.projectiles.length;
        for (let i = 0; i < count; i++) {
            const proj = this.projectiles[i];
            if (!proj || !proj.active) continue;
            let targets = null;
            if (proj.owner === 'p1') targets = [p2];
            else if (proj.owner === 'p2') targets = [p1];
            else if (proj.owner === 'hazard') targets = [p1, p2];

            // Grounded spears are pickups, and ranged summons have no contact attack.
            const harmless = (proj.isPickup || proj.isMonster) && !(proj.damage > 0);
            if (targets && !harmless) {
                for (let t = 0; t < targets.length; t++) {
                    const target = targets[t];
                    if (!proj.active) break;
                    if (!Game.overlaps(proj, target)) continue;
                    // Things that survive a hit (hazards, spears) damage each fighter once, not every frame.
                    if (Game.hitsOncePerTarget(proj)) {
                        if (!proj.hitTargets) proj.hitTargets = new Set();
                        if (proj.hitTargets.has(target)) continue;
                        proj.hitTargets.add(target);
                    }
                    this.resolveProjectileHit(proj, target);
                }
            }

            if (proj.isPickup && proj.active) {
                const ownerObj = proj.owner === 'p1' ? p1 : p2;
                if (Game.overlaps(proj, ownerObj) && ownerObj.retrieveSpear) {
                    ownerObj.retrieveSpear();
                    proj.active = false;
                    this.events.emit('pickup', { player: ownerObj, kind: 'spear' });
                }
            }
        }

        [p1, p2].forEach(player => {
            this.potions.forEach(pot => {
                if (pot.active && Game.overlaps(pot, player)) {
                    this.collectPotion(player);
                    pot.active = false;
                }
            });

            this.ultimateOrbs.forEach(orb => {
                if (orb.active && Game.overlaps(orb, player)) {
                    this.collectUltimateOrb(player);
                    orb.active = false;
                }
            });
        });
    }

    resolveProjectileHit(proj, target) {
        const impactType = proj.type || 'unknown_attack';
        const owner = this.getPlayer(proj.owner);
        const hazard = proj.owner === 'hazard';
        const persistent = Game.hitsOncePerTarget(proj);
        // Executes and percentage hits still go through takeDamage, so blocks, dodges,
        // immunity and adaptation apply to them like any other hit.
        const execute = !!proj.instantKill
            || (proj.executeBelow > 0 && target.health > 0 && target.health <= target.maxHealth * proj.executeBelow);
        let amount;
        if (execute) amount = target.health + target.maxHealth;
        else if (proj.maxHealthDamage > 0) amount = Math.max(proj.damage || 0, target.maxHealth * proj.maxHealthDamage);
        else amount = this.scaleDamageForSpeed(proj.damage, proj.owner);

        const healthBefore = target.health;
        const evading = target.evadeTimer > 0;
        target.incomingDamageType = impactType;
        // Where/what the hit looked like, consumed by onPlayerDamaged for the impact burst.
        this.pendingImpact = this.fx ? this.describeImpact(proj, target) : null;
        target.takeDamage(amount);
        const wasAdapted = target.ignoredIncomingDamageType === impactType;
        if (wasAdapted) target.ignoredIncomingDamageType = null;
        target.incomingDamageType = null;
        const impact = this.pendingImpact;
        this.pendingImpact = null;
        const damageDealt = Math.max(0, healthBefore - target.health);

        if (damageDealt > 0) {
            const ownerStats = this.getStatsFor(proj.owner);
            if (ownerStats) ownerStats.damageDealt += damageDealt;
            if (this.fx && (execute || proj.critical) && target.health <= 0 && impact) {
                this.fx.impact(impact.x, impact.y, { damage: 90, color: '#ef4444', dirX: impact.dirX, dirY: impact.dirY });
                this.fx.text(target.x + target.width / 2, target.y - 30, 'EXECUTED', '#fca5a5', { size: 32, life: 1.2, vy: -80 });
                this.fx.screenFlash('#ef4444', 0.45, 2.6);
                this.requestHitStop(0.12, true);
            } else if (!this.fx) {
                this.addHitEffect(
                    target.x + target.width / 2,
                    target.y + target.height / 2,
                    damageDealt,
                    hazard ? '#fb7185' : (proj.color || '#f8fafc')
                );
            }
        }

        this.events.emit('hit', { projectile: proj, source: owner, target, damage: damageDealt, type: impactType, adapted: wasAdapted, execute });

        if (evading) {
            if (!persistent) proj.active = false;
            return;
        }
        if (wasAdapted) {
            if (!persistent) proj.active = false;
            return;
        }
        if (proj.onHit) proj.onHit(target);

        if (owner) {
            if (owner.onHit) owner.onHit(target, amount);
            this.applyTalentOnHit(owner, target, damageDealt);
        }

        if (proj.knockback && target.applyKnockback) {
            let dx = proj.knockback;
            if (hazard) {
                // Hazards shove fighters out of their area, whichever side they stand on.
                const away = Math.sign((target.x + target.width / 2) - (proj.x + proj.width / 2)) || Math.sign(dx) || 1;
                dx = away * Math.abs(dx);
            }
            target.applyKnockback(dx);
            if (this.fx && Math.abs(dx) >= 40) {
                const body = target.jackpotForm || target;
                this.fx.afterimage(body, impact ? impact.color : '#ffffff', 0.28, 0.45);
                this.fx.dust(target.x + target.width / 2, target.y + target.height, 5, { dir: Math.sign(dx), speedMin: 60, speedMax: 220 });
            }
        }

        if (proj.isSpear) {
            proj.vx = 0;
            proj.vy = 0;
        } else if (!persistent) {
            proj.active = false;
        }

        if (proj.type === 'steal' && owner) {
            if (owner.gainMana) owner.gainMana(20);
            if (target.spendMana) target.spendMana(20);
        }
    }

    static overlaps(a, b) {
        return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
    }

    static hitsOncePerTarget(proj) {
        return proj.type === 'map_hazard' || proj.type === 'hazard_line' || !!proj.isSpear || !!proj.pierce;
    }

    // Game is split across js/game*.js; each extra file adds its methods with Game.install(class { ... }).
    static install(source) {
        Object.getOwnPropertyNames(source.prototype).forEach(name => {
            if (name === 'constructor') return;
            if (Object.prototype.hasOwnProperty.call(Game.prototype, name)) {
                throw new Error(`Game.${name} is defined in more than one file`);
            }
            Object.defineProperty(Game.prototype, name, Object.getOwnPropertyDescriptor(source.prototype, name));
        });
    }
}

Game.STEP = 1 / 60;
Game.MAX_STEPS = 5;
Game.MELEE_TYPES = new Set(['stab', 'heavy_swing', 'swipe', 'claw', 'punch', 'spear_thrust', 'knuckle_punch']);
Game.COUNTDOWN_STAGES = [
    { at: 0, label: 'round' },
    { at: 0.8, label: '3' },
    { at: 1.8, label: '2' },
    { at: 2.8, label: '1' },
    { at: 3.8, label: 'fight' }
];
Game.COUNTDOWN_END = 3.8;
