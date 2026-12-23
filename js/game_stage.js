// Presentation hooks for a match: intros, auras, weather, arena art and mode moments.
// Cosmetic only: everything here is skipped when the effects system isn't running.
Game.install(class GameStage {
    // ------------------------------ round intro ------------------------------
    beginVersusIntro() {
        const intro = this.introInfo;
        if (!intro?.splash || !this.fx) return 0;
        const side = tag => {
            const player = this.getPlayer(tag);
            const reserves = this.teams ? this.teams[tag].members.slice(1).map(member => {
                const FighterClass = Roster.classFor(member.key);
                return new FighterClass(0, 0, 'white');
            }) : [];
            return {
                color: FX.teamColor(tag),
                label: tag === 'p1' ? 'PLAYER 1' : this.p2IsNPC ? (this.phaseEnabled ? 'BOSS' : 'CPU') : 'PLAYER 2',
                name: Roster.displayName(player.getClassKey()),
                fighters: [player, ...reserves]
            };
        };
        // A boss with something to say holds the splash long enough to read it.
        const duration = intro.line ? 3.4 : 1.9;
        this.fx.versus = {
            t: 0, duration, title: intro.title, line: intro.line,
            skip: intro.line ? `${this.input?.keyLabel?.('p1', 'jump') || 'Jump'}: skip` : '',
            sub: [this.mapName, this.modifier !== 'None' ? this.modifier : '', intro.note].filter(Boolean).join('  ·  '),
            sides: [side('p1'), side('p2')]
        };
        this.setIntroVisible(true);
        return duration - 0.4;
    }

    setIntroVisible(visible) {
        if (typeof document === 'undefined') return;
        document.getElementById('game-container')?.classList.toggle('intro-playing', visible);
    }

    // Attack or jump skips straight to the countdown.
    updateVersusIntro(countdown) {
        if (this.fx?.versus) {
            const keys = this.input?.getPlayerInput ? this.input.getPlayerInput('p1') : {};
            const remaining = this.fx.versus.duration - this.fx.versus.t;
            if ((keys.attack1 || keys.jump) && remaining > 0.35) {
                this.fx.versus.t = this.fx.versus.duration - 0.35;
                countdown.t = Math.max(countdown.t, 0);
            }
        } else if (countdown.introVisible) {
            countdown.introVisible = false;
            this.setIntroVisible(false);
        }
        if (!this.fx || FX.reducedMotion) return;
        // Fighters drop in from above and land just before the "3".
        const progress = Math.max(0, Math.min(1, (countdown.t - 0.1) / 0.4));
        for (const player of [this.player1, this.player2]) {
            const anim = player.ensureAnim();
            anim.drop = (1 - progress * progress) * 760;
            if (progress >= 1 && !countdown.landed) {
                const x = player.x + player.width / 2;
                anim.sx = 1.28;
                anim.sy = 0.7;
                this.fx.landing(x, this.floorY, player.width * 1.4, 1.2);
                this.scarGround(x, this.floorY, 70, FX.teamColor(player.tag));
                this.fx.addShake(6);
            }
        }
        if (progress >= 1) countdown.landed = true;
    }

    // ------------------------------ combat ------------------------------
    scarGround(x, footY, size, color = '#fb923c') {
        if (!this.fx) return;
        const ground = this.getGroundBelow(x, footY);
        if (ground - footY > 90) return;
        const onFloor = ground === this.floorY;
        // Platforms that move or crumble would leave their cracks hanging in the air.
        if (!onFloor && this.dynamicPlatforms) return;
        this.fx.crack(x, ground, Math.max(30, Math.min(170, size)), color, onFloor ? 36 : 14);
    }

    heavyHitFx(player, amount, impact, color) {
        const x = impact ? impact.x : player.x + player.width / 2;
        const y = impact ? impact.y : player.y + player.height * 0.45;
        const anim = (player.jackpotForm || player).ensureAnim();
        anim.recoil = Math.min(1, 0.3 + amount / 45);
        anim.recoilDir = Math.sign(impact?.dirX || -player.facingDirection) || 1;
        if (amount < 24) return;
        this.fx.punch(x, y, 0.025 + Math.min(70, amount) * 0.001);
        this.scarGround(x, player.y + player.height, 40 + amount, color);
        if (amount >= 38) {
            const point = this.worldToScreen(x, y);
            this.fx.focusLines(point.x, point.y, color, 0.28, 0.8);
        }
    }

    ultimateStageFx(player, color) {
        const x = player.x + player.width / 2;
        const y = player.y + player.height / 2;
        const point = this.worldToScreen(x, y);
        const anim = (player.jackpotForm || player).ensureAnim();
        anim.surge = 1;
        anim.surgeColor = color;
        this.fx.punch(x, y, 0.13);
        this.fx.focusLines(point.x, point.y, color, 0.55, 1);
        this.scarGround(x, player.y + player.height, 150, color);
        this.fx.spawn({ kind: 'beam', x, y: 0, width: 130, height: player.y + player.height, color: FX.vivid(color), life: 0.6, additive: true, priority: true });
    }

    victoryFx(ko) {
        const winner = this.getPlayer(ko.winnerTag);
        if (!winner) return;
        if (!ko.celebrated && ko.t >= 0.95) {
            ko.celebrated = true;
            // No party when the computer beats you.
            if (ko.winnerTag === 'p2' && this.p2IsNPC) return;
            this.fx.confetti(150, [FX.teamColor(ko.winnerTag), '#fde047', '#ffffff', '#c084fc', '#4ade80']);
        }
        if (ko.t < 0.6 || FX.reducedMotion || !winner.grounded) return;
        const anim = (winner.jackpotForm || winner).ensureAnim();
        const hop = Math.abs(Math.sin((ko.t - 0.6) * 7));
        anim.offsetY = -hop * 34;
        anim.sy = 1 + (hop - 0.4) * 0.12;
        anim.sx = 1 - (hop - 0.4) * 0.08;
    }

    // ------------------------------ mode moments ------------------------------
    tagInFx(fighter, old, defeated) {
        const color = FX.teamColor(fighter.tag);
        const x = fighter.x + fighter.width / 2;
        const feet = fighter.y + fighter.height;
        this.fx.respawn(x, feet, fighter.height, color);
        this.fx.star(x, fighter.y + fighter.height / 2, 130, color, 0.3, 12);
        this.fx.ring(x, feet, 20, 190, '#ffffff', 0.4, { squash: 0.3, width: 6, priority: true });
        this.fx.text(x, fighter.y - 26, `${Roster.displayName(fighter.getClassKey()).toUpperCase()} TAGS IN!`, color, { size: 32, life: 1.1, vy: -80 });

        this.fx.punch(x, feet, 0.05);
        if (!defeated) {
            const away = fighter.tag === 'p1' ? -1 : 1;
            for (let i = 0; i < 4; i++) this.fx.afterimage(old, color, 0.3 + i * 0.07, 0.6 - i * 0.1, old.x + away * i * 46, old.y - i * 30);
        }
    }

    bossTransformFx() {
        const boss = this.player2;
        const x = boss.x + boss.width / 2;
        const y = boss.y + boss.height / 2;
        const point = this.worldToScreen(x, y);
        this.fx.explosion(x, y, 120, '#c026d3', { floorY: this.floorY });
        this.fx.star(x, y, 240, '#f0abfc', 0.5, 16);
        for (let i = 0; i < 6; i++) this.fx.lightning(x + (i - 2.5) * 85, -20, x + (i - 2.5) * 22, boss.y + boss.height, i % 2 ? '#f0abfc' : '#fb7185', { width: 4, life: 0.45, priority: true });
        this.fx.focusLines(point.x, point.y, '#e879f9', 0.7, 1);
        this.fx.screenFlash('#c026d3', 0.4, 2);
        this.fx.punch(x, y, 0.14);
        this.fx.banner('PHASE II', { size: 104, duration: 1.4, color: '#f5d0fe', color2: '#c026d3', sub: Roster.displayName(boss.getClassKey()) });
        this.requestHitStop(0.22, true);
    }

    // Weather for the active modifier, plus the enraged boss's smoulder.
    updateAmbience(dt) {
        this.ambienceClock = (this.ambienceClock || 0) + dt;
        const fx = this.fx;
        if (this.ambienceClock < 0.09 || fx.particles.length > 500) return;
        this.ambienceClock = 0;
        const span = this.fitToView ? this.width : this.viewWidth;
        const x = this.cameraX + Math.random() * span;
        const y = this.cameraY + Math.random() * (this.floorY - this.cameraY);
        const mote = (color, vx, vy, life = 1.6) => fx.spawn({ kind: 'glow', x, y, vx, vy, size: 3 + Math.random() * 4, size2: 1, life, color, hot: true, flicker: true, alpha: 0.7, additive: true });
        switch (this.modifier) {
            case 'Low Gravity': mote('rgb(165, 180, 252)', 0, -70); break;
            case 'Heavy Gravity': fx.streak(x, y - 90, x, y, '#a855f7', 2, 0.35); break;
            case 'Arcane Surge': mote('rgb(56, 189, 248)', Math.sin(y) * 60, -90); break;
            case 'Mana Drought': fx.spawn({ kind: 'smoke', x, y: this.floorY - Math.random() * 160, vx: 140, size: 14, size2: 38, life: 1.1, color: 'rgb(180, 150, 105)', alpha: 0.18 }); break;
            case 'Sudden Death': if (this.suddenDeathActive) mote('rgb(248, 113, 113)', 0, -150, 1); break;
            case 'Orb Storm': mote(Math.random() < 0.5 ? 'rgb(56, 189, 248)' : 'rgb(250, 204, 21)', 30, 130); break;
            case 'Ultimate Fever': mote('rgb(250, 204, 21)', 0, -100); break;
            case 'Haste': fx.streak(x - 170, y, x, y, '#bae6fd', 1.6, 0.25); break;
            case 'Glass Cannon': fx.star(x, y, 14, '#e0f2fe', 0.35, 4); break;
            case 'Hazard Rush': mote('rgb(251, 146, 60)', 40, -120, 1.2); break;
        }
        if (this.bossPhase === 2 && this.player2.health > 0) {
            const boss = this.player2;
            fx.embers(boss.x + boss.width / 2, boss.y + boss.height * 0.8, Math.random() < 0.5 ? '#e879f9' : '#fb7185', 2, { spreadX: boss.width * 0.5, spreadY: boss.height * 0.25, vy: -110, sizeMin: 3, sizeMax: 8 });
        }
    }

    // ------------------------------ drawing ------------------------------
    // Light rays and glow behind a fighter who just used an ultimate, and behind enraged bosses.
    drawAuras(ctx) {
        for (const player of [this.player1, this.player2]) {
            const anim = (player.jackpotForm || player).anim;
            const enraged = this.bossPhase === 2 && player === this.player2 && !player.koPose;
            const strength = Math.max(anim?.surge || 0, enraged ? 0.5 : 0);
            if (!(strength > 0.01)) continue;
            const color = anim?.surge > 0.5 ? anim.surgeColor : enraged ? '#c026d3' : anim.surgeColor;
            const position = this.renderPosition(player);
            const x = position.x + player.width / 2;
            const y = position.y + player.height * 0.5;
            const reach = player.height * (1 + strength * 0.5);
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            FX.drawGlow(ctx, x, y, reach, color, strength * 0.55);
            ctx.fillStyle = FX.rgba(color, strength * 0.16);
            for (let i = 0; i < 9; i++) {
                const angle = this.fx.time * 0.9 + i / 9 * Math.PI * 2;
                const length = reach * (1.05 + 0.25 * Math.sin(this.fx.time * 5 + i * 2));
                ctx.beginPath();
                ctx.moveTo(x, y);
                ctx.lineTo(x + Math.cos(angle - 0.1) * length, y + Math.sin(angle - 0.1) * length);
                ctx.lineTo(x + Math.cos(angle + 0.1) * length, y + Math.sin(angle + 0.1) * length);
                ctx.closePath();
                ctx.fill();
            }
            ctx.restore();
        }
    }

    // Each equipped relic circles player 1 as a small coloured orb.
    drawRelicOrbs(ctx) {
        if (!this.relics.size || this.koSequence || this.player1.health <= 0) return;
        const position = this.renderPosition(this.player1);
        const drop = this.player1.anim?.drop || 0;
        const x = position.x + this.player1.width / 2;
        const y = position.y + this.player1.height * 0.45 - drop;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        [...this.relics].forEach((id, index) => {
            const spent = id === 'phoenix' && this.relicTimers.phoenixUsed;
            const angle = this.fx.time * 1.7 + index / this.relics.size * Math.PI * 2;
            const depth = 0.6 + 0.4 * Math.sin(angle);
            FX.drawGlow(ctx, x + Math.cos(angle) * 62, y + Math.sin(angle) * 20, 9 + depth * 7, Modes.relicColor(id), spent ? 0.15 : 0.45 + depth * 0.5, true);
        });
        ctx.restore();
    }

    drawArenaFx(ctx) {
        const time = this.fx.time;
        ctx.save();
        (this.arena.portals || []).forEach((portal, index) => {
            const color = index ? '#fb923c' : '#a855f7';
            ctx.save();
            ctx.translate(portal.x, portal.y);
            ctx.fillStyle = 'rgba(6, 3, 18, 0.88)';
            ctx.beginPath();
            ctx.ellipse(0, 0, 33, 70, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalCompositeOperation = 'lighter';
            ctx.scale(0.48, 1);
            FX.drawGlow(ctx, 0, 0, 125, color, 0.55 + 0.12 * Math.sin(time * 4));
            ctx.lineCap = 'round';
            for (let arm = 0; arm < 4; arm++) {
                ctx.strokeStyle = arm % 2 ? '#ffffff' : color;
                ctx.globalAlpha = arm % 2 ? 0.45 : 0.9;
                ctx.lineWidth = arm % 2 ? 2 : 5;
                ctx.beginPath();
                for (let k = 0; k <= 22; k++) {
                    const radius = 70 * (1 - k / 24);
                    const angle = arm * Math.PI / 2 + time * 3 + k * 0.2;
                    const px = Math.cos(angle) * radius;
                    const py = Math.sin(angle) * radius;
                    if (k) ctx.lineTo(px, py); else ctx.moveTo(px, py);
                }
                ctx.stroke();
            }
            ctx.restore();
        });

        if (this.arena.shrine) {
            const shrine = this.arena.shrine;
            const status = this.shrineStatus;
            const active = status === 'p1' || status === 'p2';
            const color = status === 'contested' ? '#facc15' : active ? FX.teamColor(status) : '#7dd3fc';
            ctx.save();
            ctx.translate(shrine.x, shrine.y);
            ctx.globalCompositeOperation = 'lighter';
            FX.drawGlow(ctx, 0, 0, 130, color, active ? 0.5 : 0.22);
            ctx.strokeStyle = FX.rgba(color, active ? 0.95 : 0.55);
            for (const [radius, speed, marks] of [[95, 0.35, 12], [72, -0.6, 6]]) {
                ctx.save();
                ctx.rotate(time * speed * (active ? 2.6 : 1));
                ctx.lineWidth = 2.5;
                ctx.beginPath();
                ctx.arc(0, 0, radius, 0, Math.PI * 2);
                for (let i = 0; i < marks; i++) {
                    const angle = i / marks * Math.PI * 2;
                    ctx.moveTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
                    ctx.lineTo(Math.cos(angle + 0.12) * (radius - 14), Math.sin(angle + 0.12) * (radius - 14));
                }
                ctx.stroke();
                ctx.restore();
            }
            ctx.globalCompositeOperation = 'source-over';
            ctx.textAlign = 'center';
            ctx.font = '800 14px "Segoe UI", Arial, sans-serif';
            ctx.lineWidth = 4;
            ctx.strokeStyle = 'rgba(4, 6, 16, 0.8)';
            const label = status === 'contested' ? 'CONTESTED' : active ? 'RESTORING MANA' : 'MANA SHRINE';
            ctx.strokeText(label, 0, 5);
            ctx.fillStyle = color;
            ctx.fillText(label, 0, 5);
            ctx.restore();
            if (active && Math.random() < 0.3) this.fx.embers(shrine.x, shrine.y + 40, color, 1, { spreadX: 80, vy: -70 });
        }

        for (const platform of this.arenaPlatforms) {
            if (!platform.breakable) continue;
            if (platform.brokenUntil > this.roundTimer) {
                const progress = Math.max(0, Math.min(1, 1 - (platform.brokenUntil - this.roundTimer) / 5));
                ctx.setLineDash([10, 8]);
                ctx.strokeStyle = `rgba(251, 191, 36, ${0.25 + progress * 0.5})`;
                ctx.lineWidth = 2;
                ctx.strokeRect(platform.x, platform.y, platform.w, platform.h);
                ctx.setLineDash([]);
                ctx.fillStyle = `rgba(251, 191, 36, ${progress * 0.35})`;
                ctx.fillRect(platform.x, platform.y, platform.w * progress, platform.h);
                continue;
            }
            const wear = Math.min(1, (platform.wear || 0) / 1.4);
            ctx.strokeStyle = wear > 0.5 ? '#fb7185' : 'rgba(251, 191, 36, 0.55)';
            ctx.lineWidth = 2;
            ctx.strokeRect(platform.x, platform.y, platform.w, platform.h);
            // Cracks spread across the slab as it wears out.
            ctx.beginPath();
            const cracks = 1 + Math.floor(wear * 9);
            for (let i = 0; i < cracks; i++) {
                const x = platform.x + platform.w * ((i * 0.618 + 0.27) % 1);
                ctx.moveTo(x, platform.y);
                ctx.lineTo(x + (i % 2 ? 9 : -9), platform.y + platform.h * 0.55);
                ctx.lineTo(x + (i % 2 ? 2 : -3), platform.y + platform.h);
            }
            ctx.strokeStyle = wear > 0 ? '#fde68a' : 'rgba(20, 10, 6, 0.8)';
            ctx.stroke();
            if (wear > 0.25 && Math.random() < wear * 0.4) {
                this.fx.debris(platform.x + Math.random() * platform.w, platform.y + platform.h, 'rgb(120, 72, 48)', 1, { angle: Math.PI / 2, speedMin: 20, speedMax: 80, floorY: this.floorY });
            }
        }
        ctx.restore();
    }

    drawStageScreen(ctx) {
        const fx = this.fx;
        const width = this.viewWidth;
        const height = this.viewHeight;
        const pulse = 0.5 + 0.5 * Math.sin(fx.uiTime * 6);
        if (!this.koSequence && !this.countdown) {
            if (this.bossPhase === 2) fx.drawEdgeGlow(ctx, width, height, '#86198f', 0.2 + pulse * 0.06, ['top', 'bottom']);
            if (this.overtime) fx.drawEdgeGlow(ctx, width, height, '#f59e0b', 0.13 + pulse * 0.13, ['top', 'bottom', 'left', 'right']);
            for (const [player, side] of [[this.player1, 'left'], [this.player2, 'right']]) {
                const health = player.health / player.maxHealth;
                if (health > 0 && health <= 0.25) fx.drawEdgeGlow(ctx, width, height, '#dc2626', 0.24 + pulse * 0.26, [side]);
            }
            const remaining = this.timeLimit - this.roundTimer;
            if (this.timeLimit && remaining > 0 && remaining <= 10) fx.drawFinalSeconds(ctx, width, remaining);
        }
        fx.drawFocusLines(ctx, width, height);
        fx.drawCombos(ctx, width);
        if (this.phaseEnabled && !this.koSequence) {
            fx.drawBossBar(ctx, width, height, {
                name: Roster.displayName(this.player2.getClassKey()),
                health: Math.max(0, Math.min(1, this.player2.health / this.player2.maxHealth)),
                phase: this.bossPhase
            });
        }
        fx.drawConfetti(ctx);
        fx.drawVersus(ctx, width, height);
    }
});
