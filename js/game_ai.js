// NPC opponent: adaptation, hazard/projectile avoidance, spacing and input generation.
Game.install(class GameAI {
    getNPCProfile(level) {
        const definitions = window.NPCLevelDefinitions || {};
        return definitions[level] || definitions.Adept || {
            name: level || 'Adept',
            stats: {},
            ai: {},
            upgradePriority: ['damage', 'health', 'mana', 'speed']
        };
    }

    getAIValue(ai, key, fallback) {
        if (!this.p2IsNPC || !ai || ai.tag !== 'p2') return fallback;
        const value = this.npcProfile?.ai?.[key];
        return value === undefined ? fallback : value;
    }

    recordDamageTaken(player, amount, damageType) {
        if (!this.p2IsNPC || player.tag !== 'p2' || damageType === 'sudden_death') return;

        const aiConfig = this.npcProfile?.ai || {};
        const windowSeconds = aiConfig.adaptWindow || 3;
        const now = this.roundTimer;
        player.recentDamageEvents = (player.recentDamageEvents || [])
            .filter(event => now - event.time <= windowSeconds);
        player.recentDamageEvents.push({ time: now, amount, damageType });

        const recentDamage = player.recentDamageEvents.reduce((total, event) => total + event.amount, 0);
        const recentHits = player.recentDamageEvents.length;
        const hitLimit = aiConfig.adaptAfterHits || 3;
        const damageLimit = aiConfig.adaptDamageTaken || 40;

        if (recentHits >= hitLimit || recentDamage >= damageLimit) {
            this.triggerAIAdaptation(player, damageType);
        }
    }

    triggerAIAdaptation(ai, damageType) {
        if ((ai.aiAdaptCooldown || 0) > 0) return;

        const aiConfig = this.npcProfile?.ai || {};
        const target = ai.tag === 'p1' ? this.player2 : this.player1;
        const combatAbsDist = target ? Math.abs((target.x + target.width / 2) - (ai.x + ai.width / 2)) : 0;
        const desiredRange = this.getAIDesiredRange(ai);
        const pickup = this.getBestAIPickup(ai, 95);

        let mode = 'retreat';
        if (pickup && (ai.health < ai.maxHealth * 0.55 || ai.mana < ai.maxMana * 0.35 || ai.ultimateCharge < (ai.ultimateRequirement || 100) * 0.7)) {
            mode = 'seek_pickup';
        } else if (damageType === 'map_hazard' || damageType === 'hazard_line') {
            mode = 'reposition';
        } else if (combatAbsDist > desiredRange + 150) {
            mode = 'close_gap';
        }

        ai.aiAdaptMode = mode;
        ai.aiAdaptTimer = Math.max(ai.aiAdaptTimer || 0, aiConfig.adaptDuration || 2.2);
        ai.aiAdaptCooldown = aiConfig.adaptCooldown || 3;
        ai.recentDamageEvents = [];

        if ((aiConfig.avoidance || 0) >= 0.8 && this.showAnnouncement) {
            this.showAnnouncement(`${this.npcProfile.name} NPC adapts!`, '#93c5fd');
        }
    }

    updateAIState(dt) {
        if (!this.p2IsNPC) return;

        const ai = this.player2;
        const stats = this.npcProfile?.stats || {};
        const className = this.getAIClassName(ai);
        const regen = className === 'Mahoraga'
            ? (stats.mahoragaHealthRegenBonus || 0)
            : (stats.healthRegen || 0);
        if (this.npcStatBonuses && regen > 0 && ai.health > 0) ai.heal(regen * dt);

        ai.aiAdaptTimer = Math.max(0, (ai.aiAdaptTimer || 0) - dt);
        ai.aiAdaptCooldown = Math.max(0, (ai.aiAdaptCooldown || 0) - dt);
        if (ai.aiAdaptTimer <= 0) ai.aiAdaptMode = null;

        const windowSeconds = this.npcProfile?.ai?.adaptWindow || 3;
        ai.recentDamageEvents = (ai.recentDamageEvents || [])
            .filter(event => this.roundTimer - event.time <= windowSeconds);
    }

    getDangerWarningForAI(ai) {
        return this.hazardWarnings.find(warning => {
            const overlapX = ai.x + ai.width > warning.x - 20 && ai.x < warning.x + warning.w + 20;
            const overlapY = ai.y + ai.height > warning.y - 20 && ai.y < warning.y + warning.h + 20;
            return overlapX && overlapY;
        });
    }

    applyHazardAvoidance(ai, keys, warning) {
        if (!warning) return false;

        const warningCenterX = warning.x + warning.w / 2;
        const aiCenterX = ai.x + ai.width / 2;

        if (warning.type === 'wind') {
            if (warningCenterX < this.width / 2) keys.right = true;
            else keys.left = true;
            if (ai.grounded) keys.jump = true;
            return true;
        }

        if (warning.w >= this.width - 10) {
            if (ai.grounded) keys.jump = true;
            return true;
        }

        if (aiCenterX < warningCenterX) keys.left = true;
        else keys.right = true;

        if (warning.h > 120 && ai.grounded && Math.random() < 0.7) {
            keys.jump = true;
        }
        return true;
    }

    getPriorityTargetX(ai, target) {
        let bestX = target.x;
        let bestScore = 0;

        this.ultimateOrbs.forEach(orb => {
            if (!orb.active) return;
            const dist = Math.abs(orb.x - ai.x);
            let score = 140 - dist * 0.3;
            if (ai.ultimateCharge < (ai.ultimateRequirement || 100)) score += 80;
            if (ai.ultimateReady) score -= 100;
            if (this.suddenDeathActive) score += 20;
            if (score > bestScore) {
                bestScore = score;
                bestX = orb.x;
            }
        });

        this.potions.forEach(potion => {
            if (!potion.active) return;
            const dist = Math.abs(potion.x - ai.x);
            let score = 110 - dist * 0.25;
            if (ai.mana < ai.maxMana * 0.35) score += 70;
            if (ai.health < ai.maxHealth * 0.35) score += 10;
            if (this.modifier === 'Arcane Surge') score += 15;
            if (score > bestScore) {
                bestScore = score;
                bestX = potion.x;
            }
        });

        return bestX;
    }

    getAIClassName(ai) {
        return ai.getClassKey();
    }

    getPriorityTargetForAI(ai, target) {
        const pickupBias = this.getAIValue(ai, 'pickupBias', 1);
        let best = {
            type: 'enemy',
            x: target.x + target.width / 2,
            y: target.y + target.height / 2,
            score: 0
        };

        this.ultimateOrbs.forEach(orb => {
            if (!orb.active) return;
            const dist = Math.abs(orb.x - ai.x);
            let score = 165 - dist * 0.22;
            if (ai.ultimateCharge < (ai.ultimateRequirement || 100)) score += 120;
            if (ai.ultimateReady) score -= 90;
            if (ai.health < ai.maxHealth * 0.45) score += 35;
            if (this.modifier === 'Orb Storm') score += 15;
            score *= pickupBias;
            if (score > best.score) {
                best = { type: 'orb', x: orb.x, y: orb.y, score };
            }
        });

        this.potions.forEach(potion => {
            if (!potion.active) return;
            const dist = Math.abs(potion.x - ai.x);
            let score = 125 - dist * 0.2;
            if (ai.mana < ai.maxMana * 0.45) score += 85;
            if (this.getAIClassName(ai) === 'Mage' && ai.mana < ai.maxMana * 0.8) score += 35;
            if (this.modifier === 'Arcane Surge') score += 20;
            score *= pickupBias;
            if (score > best.score) {
                best = { type: 'potion', x: potion.x, y: potion.y, score };
            }
        });

        return best;
    }

    getBestAIPickup(ai, minScore = 0) {
        const pickupBias = this.getAIValue(ai, 'pickupBias', 1);
        let best = null;

        this.potions.forEach(potion => {
            if (!potion.active) return;
            const dist = Math.abs(potion.x - ai.x);
            let score = 105 - dist * 0.18;
            if (ai.mana < ai.maxMana * 0.45) score += 80;
            if (ai.health < ai.maxHealth * 0.5) score += 20;
            score *= pickupBias;
            if (score >= minScore && (!best || score > best.score)) {
                best = { type: 'potion', x: potion.x, y: potion.y, score };
            }
        });

        this.ultimateOrbs.forEach(orb => {
            if (!orb.active) return;
            const dist = Math.abs(orb.x - ai.x);
            let score = 130 - dist * 0.2;
            if (ai.ultimateCharge < (ai.ultimateRequirement || 100)) score += 105;
            if (ai.ultimateReady) score -= 85;
            if (ai.health < ai.maxHealth * 0.45) score += 20;
            score *= pickupBias;
            if (score >= minScore && (!best || score > best.score)) {
                best = { type: 'orb', x: orb.x, y: orb.y, score };
            }
        });

        return best;
    }

    shouldAIUseDefense(ai) {
        if (!this.p2IsNPC || !ai || ai.tag !== 'p2') return true;
        let chance = this.getAIValue(ai, 'avoidance', 0.7);
        if ((ai.aiAdaptTimer || 0) > 0) chance += 0.18;
        if (ai.health < ai.maxHealth * 0.45) chance += 0.12;
        return Math.random() < Math.min(0.98, chance);
    }

    useAIDefensiveAbility(ai, keys, className, combatAbsDist) {
        if (className === 'Guardian' && ai.mana > 12) keys.attack1 = true;
        if (className === 'Assassin' && ai.mana >= 40) keys.attack2 = true;
        if (className === 'Sniper' && ai.mana >= 15 && combatAbsDist < 260) keys.attack2 = true;
        if (className === 'Barbarian' && ai.mana >= 50 && ai.health < ai.maxHealth * 0.7) keys.attack2 = true;
        if (className === 'Priest' && ai.mana >= 40 && ai.health < ai.maxHealth * 0.7) keys.attack1 = true;
    }

    applyAIAdaptation(ai, target, keys, className, combatDist, combatAbsDist, desiredRange) {
        if ((ai.aiAdaptTimer || 0) <= 0) return false;

        const mode = ai.aiAdaptMode || 'retreat';
        if (mode === 'seek_pickup') {
            const pickup = this.getBestAIPickup(ai, 0);
            if (pickup) {
                const pickupDist = pickup.x - (ai.x + ai.width / 2);
                keys.left = pickupDist < -20;
                keys.right = pickupDist > 20;
                if (pickup.y < ai.y - 80 && ai.grounded) keys.jump = true;
                this.useAIDefensiveAbility(ai, keys, className, combatAbsDist);
                return true;
            }
        }

        if (mode === 'reposition') {
            const centerDist = this.width / 2 - (ai.x + ai.width / 2);
            keys.left = centerDist < -35;
            keys.right = centerDist > 35;
            if (ai.grounded) keys.jump = true;
            return true;
        }

        if (mode === 'close_gap') {
            if (combatDist > 0) keys.right = true;
            else keys.left = true;
            if (ai.grounded && Math.floor(this.roundTimer * 5) % 2 === 0) keys.jump = true;
            return false;
        }

        if (combatDist > 0) keys.left = true;
        else keys.right = true;
        if (ai.x < 70) {
            keys.left = false;
            keys.right = true;
        } else if (ai.x + ai.width > this.width - 70) {
            keys.left = true;
            keys.right = false;
        }
        if (ai.grounded) keys.jump = true;
        if (combatAbsDist < Math.max(120, desiredRange * 0.65)) {
            this.useAIDefensiveAbility(ai, keys, className, combatAbsDist);
            keys.attack1 = false;
            if (className !== 'Guardian' && className !== 'Assassin' && className !== 'Sniper' && className !== 'Priest' && className !== 'Barbarian') {
                keys.attack2 = false;
            }
        }
        return true;
    }

    applyAILevelPressure(ai, target, keys, className, combatAbsDist, desiredRange, isFacingTarget) {
        if (!this.p2IsNPC || ai.tag !== 'p2' || !isFacingTarget) return;

        const chance = this.getAIValue(ai, 'bonusAttackChance', 0);
        if (combatAbsDist < desiredRange + 170 && Math.random() < chance) keys.attack1 = true;
        if (ai.mana > ai.maxMana * 0.45 && combatAbsDist < desiredRange + 220 && Math.random() < chance * 0.75) {
            keys.attack2 = true;
        }
        if ((ai.aiAdaptTimer || 0) > 0 && ai.aiAdaptMode === 'close_gap' && combatAbsDist < desiredRange + 140 && Math.random() < chance * 1.5) {
            keys.attack2 = true;
        }
    }

    applyAILevelActionFilter(ai, keys) {
        if (!this.p2IsNPC || !ai || ai.tag !== 'p2') return keys;

        const followThrough = this.getAIValue(ai, 'followThrough', 1);
        if (keys.attack1 && Math.random() > followThrough) keys.attack1 = false;
        if (keys.attack2 && Math.random() > followThrough) keys.attack2 = false;
        if (keys.ultimate && Math.random() > this.getAIValue(ai, 'ultimateChance', 1)) keys.ultimate = false;
        return keys;
    }

    // These attacks fly straight ahead, so hold them until the target is level. Rookies still waste shots.
    holdUnalignedShots(ai, keys, className, yDist) {
        if (this.p2IsNPC && ai.tag === 'p2' && this.npcLevel === 'Rookie') return;
        if (yDist > -120 && yDist < 60) return;
        const straight = {
            Sniper: [1], Mage: [1], Aladdin: [1], CasterZero: [1], AssassinZero: [1], Killua: [1],
            Priest: [2], Gojo: [2], Spearman: [1, 2], Lancer: [1, 2], Escanor: [1, 2],
            Fighter: [1, 2], Archer: [1, 2], Gilgamesh: [1, 2], CasterStayNight: [1, 2]
        }[className] || [];
        straight.forEach(slot => { keys['attack' + slot] = false; });
    }

    getIncomingProjectileThreat(ai) {
        return this.projectiles.find(projectile => {
            if (!projectile.active) return false;
            if (projectile.owner === ai.tag || projectile.owner === 'effect') return false;
            if (projectile.owner !== 'p1' && projectile.owner !== 'p2' && projectile.owner !== 'hazard') return false;

            const expandedTop = ai.y - 35;
            const expandedBottom = ai.y + ai.height + 35;
            const verticalOverlap = projectile.y + projectile.height > expandedTop && projectile.y < expandedBottom;
            if (!verticalOverlap) return false;

            if (projectile.owner === 'hazard') {
                return projectile.x < ai.x + ai.width + 50 && projectile.x + projectile.width > ai.x - 50;
            }

            const projectileCenter = projectile.x + projectile.width / 2;
            const aiCenter = ai.x + ai.width / 2;
            const approaching = (projectile.vx > 0 && projectileCenter < aiCenter) || (projectile.vx < 0 && projectileCenter > aiCenter);
            return approaching && Math.abs(projectileCenter - aiCenter) < 280;
        });
    }

    applyProjectileAvoidance(ai, keys, threat) {
        if (!threat) return false;

        const threatCenter = threat.x + threat.width / 2;
        const aiCenter = ai.x + ai.width / 2;
        if (threatCenter < aiCenter) keys.right = true;
        else keys.left = true;

        if (ai.x < 60) {
            keys.left = false;
            keys.right = true;
        } else if (ai.x + ai.width > this.width - 60) {
            keys.left = true;
            keys.right = false;
        }

        if (ai.grounded) keys.jump = true;

        const className = this.getAIClassName(ai);
        if (className === 'Guardian' && ai.mana > 12) keys.attack1 = true;
        if (className === 'Assassin' && ai.mana >= 40) keys.attack2 = true;
        // Dashing at every bullet would never leave enough mana for a full-mana snipe.
        if (className === 'Sniper' && ai.mana >= 15 && (ai.mana < 40 || ai.health < ai.maxHealth * 0.4)) keys.attack2 = true;
        if (ai.ultimateReady && ai.health < ai.maxHealth * 0.55) keys.ultimate = true;
        return true;
    }

    getAIDesiredRange(ai) {
        const className = this.getAIClassName(ai);
        const ranges = {
            Assassin: 55,
            Barbarian: 65,
            Devil: 75,
            Guardian: 80,
            Spearman: ai.mana >= 40 && !ai.disarmed ? 280 : 145,
            Lancer: ai.mana >= 34 && !ai.disarmed ? 280 : 145,
            Fighter: 330,
            Trapper: 230,
            GravityMage: ai.grounded ? 250 : 90,
            Broker: ai.dealerLevel && ai.dealerLevel >= 5 ? 280 : 520,
            Priest: 380,
            Mage: 450,
            Necromancer: 440,
            Alchemist: 360,
            Gambler: ai.currentClass ? 260 : 310,
            Sniper: 560,
            Duelist: 360,
            Gojo: 240,
            Sukuna: 115,
            Killua: 250,
            Knuckle: 95,
            Sinbad: 260,
            Vader: 170,
            Mahoraga: 120,
            Aladdin: 430,
            Alibaba: 210,
            Escanor: 150,
            Saber: 145,
            Archer: 520,
            Gilgamesh: 470,
            RiderZero: 170,
            RiderStayNight: 240,
            CasterZero: 430,
            CasterStayNight: 460,
            AssassinZero: 280,
            AssassinStayNight: 120,
            BerserkerZero: 120,
            BerserkerStayNight: 85
        };
        return ranges[className] || 260;
    }

    moveAITowardRange(ai, target, priority, desiredRange, keys) {
        const targetCenter = target.x + target.width / 2;
        const aiCenter = ai.x + ai.width / 2;

        if (priority.type !== 'enemy' && priority.score > 55) {
            const pickupDist = priority.x - aiCenter;
            if (Math.abs(pickupDist) > 24) {
                if (pickupDist > 0) keys.right = true;
                else keys.left = true;
            }
            if (priority.y < ai.y - 80 && ai.grounded) keys.jump = true;
            return;
        }

        const combatDist = targetCenter - aiCenter;
        const absDist = Math.abs(combatDist);
        const tooFar = absDist > desiredRange + 35;
        const tooClose = absDist < Math.max(35, desiredRange - 45);

        if (tooFar) {
            if (combatDist > 0) keys.right = true;
            else keys.left = true;
        } else if (tooClose) {
            if (combatDist > 0) keys.left = true;
            else keys.right = true;
        }

        if (ai.x < 35) {
            keys.left = false;
            keys.right = true;
        } else if (ai.x + ai.width > this.width - 35) {
            keys.left = true;
            keys.right = false;
        }

        if (target.y < ai.y - 105 && ai.grounded) keys.jump = true;
        // Drop off high platforms instead of camping above the fight.
        if (target.y > ai.y + 100) keys.down = true;
        if (target.y < ai.y - 130 && ai.grounded && absDist < 420) {
            const feet = ai.y + ai.height;
            const rise = ai.jumpForce * ai.jumpForce / (2 * this.gravityMultiplier);
            const reachable = this.platforms.filter(platform => platform.y < feet - 45 && platform.y >= feet - rise &&
                Math.abs(platform.x + platform.w / 2 - aiCenter) < 240);
            reachable.sort((a, b) => Math.abs(a.x + a.w / 2 - targetCenter) - Math.abs(b.x + b.w / 2 - targetCenter));
            const platform = reachable[0];
            if (platform) {
                const center = platform.x + platform.w / 2;
                if (aiCenter < platform.x + 12 || aiCenter > platform.x + platform.w - 12) {
                    keys.left = aiCenter > center;
                    keys.right = aiCenter < center;
                }
            }
        }
    }

    shouldAIUltimate(ai, target, className, combatAbsDist) {
        if (!ai.ultimateReady) return false;
        const ultimateChance = this.getAIValue(ai, 'ultimateChance', 1);
        if (this.storyBoss && this.roundTimer > 1.2 && combatAbsDist < 760) return Math.random() < 0.92;
        if (this.npcLevel === 'Nightmare' && this.roundTimer > 1.8 && combatAbsDist < 640) return Math.random() < 0.72;
        if (target.health < target.maxHealth * 0.38) return Math.random() < Math.min(0.98, 0.9 * ultimateChance);
        if (ai.health < ai.maxHealth * 0.42) return Math.random() < Math.min(0.98, 0.85 * ultimateChance);
        if (this.suddenDeathActive && combatAbsDist < 500) return Math.random() < Math.min(0.98, 0.8 * ultimateChance);

        const ranges = {
            Sniper: 900,
            Mage: 560,
            Necromancer: 620,
            Broker: 520,
            Alchemist: 520,
            Priest: 360,
            Trapper: 340,
            Fighter: 500,
            Spearman: 500,
            GravityMage: 460,
            Duelist: 520,
            Gojo: 560,
            Sukuna: 420,
            Killua: 460,
            Knuckle: 320,
            Sinbad: 480,
            Vader: 430,
            Mahoraga: 360,
            Aladdin: 540,
            Alibaba: 460,
            Escanor: 420,
            Saber: 540,
            Archer: 620,
            Lancer: 480,
            Gilgamesh: 680,
            RiderZero: 460,
            RiderStayNight: 440,
            CasterZero: 560,
            CasterStayNight: 560,
            AssassinZero: 430,
            AssassinStayNight: 340,
            BerserkerZero: 360,
            BerserkerStayNight: 300,
            Gambler: 460,
            Assassin: 240,
            Barbarian: 280,
            Devil: 280,
            Guardian: 290
        };
        return combatAbsDist < (ranges[className] || 380) && Math.random() < Math.min(0.95, 0.55 * ultimateChance);
    }

    getAIInput(ai, target) {
        const keys = {
            left: false,
            right: false,
            jump: false,
            down: false,
            attack1: false,
            attack2: false,
            ultimate: false
        };

        const className = this.getAIClassName(ai);
        const meleeClasses = ['Devil', 'Barbarian', 'Spearman', 'Assassin', 'Guardian', 'Sukuna', 'Knuckle', 'Vader', 'Mahoraga', 'Escanor', 'Saber', 'Lancer', 'RiderZero', 'AssassinStayNight', 'BerserkerZero', 'BerserkerStayNight'];
        const isMelee = meleeClasses.includes(className);
        const isRanged = !isMelee;
        const dangerWarning = this.getDangerWarningForAI(ai);

        if (dangerWarning && this.shouldAIUseDefense(ai) && this.applyHazardAvoidance(ai, keys, dangerWarning)) {
            if (ai.ultimateReady && ai.health < ai.maxHealth * 0.45) keys.ultimate = true;
            return this.applyAILevelActionFilter(ai, keys);
        }

        const projectileThreat = this.getIncomingProjectileThreat(ai);
        if (projectileThreat && this.shouldAIUseDefense(ai) && this.applyProjectileAvoidance(ai, keys, projectileThreat)) {
            if (this.combatFeatures && this.npcLevel !== 'Rookie' && !(ai.evadeCooldown > 0)) keys.dodge = true;
            return this.applyAILevelActionFilter(ai, keys);
        }

        const desiredRange = this.getAIDesiredRange(ai);
        const combatDist = (target.x + target.width / 2) - (ai.x + ai.width / 2);
        const combatAbsDist = Math.abs(combatDist);

        if (this.applyAIAdaptation(ai, target, keys, className, combatDist, combatAbsDist, desiredRange)) {
            return this.applyAILevelActionFilter(ai, keys);
        }

        const priority = this.getPriorityTargetForAI(ai, target);
        this.moveAITowardRange(ai, target, priority, desiredRange, keys);

        const yDist = target.y - ai.y;

        if ((className === 'Spearman' || className === 'Lancer') && ai.disarmed) {
            const thrownSpear = this.projectiles.find(p => p.isSpear && p.owner === ai.tag);
            if (thrownSpear) {
                // Overrides the spacing keys above: holding both directions would walk away from the spear.
                const spearDist = thrownSpear.x + thrownSpear.width / 2 - (ai.x + ai.width / 2);
                keys.left = spearDist < -15;
                keys.right = spearDist > 15;
                if (thrownSpear.y < ai.y - 50) keys.jump = true;
                else if (thrownSpear.y > ai.y + ai.height + 20) keys.down = true;
                return this.applyAILevelActionFilter(ai, keys);
            }
        }

        if (this.suddenDeathActive && combatAbsDist > 120) {
            keys.left = false;
            keys.right = false;
            if (combatDist > 0) keys.right = true;
            else keys.left = true;
        }

        if (yDist < -100 && ai.grounded && Math.abs(combatDist) < 520) keys.jump = true;
        if (this.modifier === 'Low Gravity' && target.y < ai.y - 80 && ai.grounded && Math.random() < 0.3) keys.jump = true;

        const isFacingTarget = (combatDist > 0 && ai.facingDirection === 1) || (combatDist < 0 && ai.facingDirection === -1);
        if (!isFacingTarget && !keys.left && !keys.right) {
            if (combatDist > 0) keys.right = true;
            else keys.left = true;
        }
        if (this.shouldAIUltimate(ai, target, className, combatAbsDist)) keys.ultimate = true;

        if (isFacingTarget) {
            const nightmarePressure = this.npcLevel === 'Nightmare' ? 1.35 : 1;
            if (className === 'Mage') {
                if (ai.mana >= 50 && combatAbsDist < 560 && Math.random() < (this.modifier === 'Arcane Surge' ? 0.22 : 0.12) * nightmarePressure) keys.attack2 = true;
                if (ai.mana >= 10 && combatAbsDist < 650 && Math.random() < 0.28 * nightmarePressure) keys.attack1 = true;
                else if (combatAbsDist < 100 && Math.random() < 0.05 * nightmarePressure) keys.attack1 = true;
            } else if (className === 'Broker') {
                if (ai.mana >= 20 && ai.dealerLevel < 8 && Math.random() < 0.28 * nightmarePressure) keys.attack1 = true;
                if (ai.dealerLevel >= 3 && combatAbsDist < 540 && Math.random() < 0.38 * nightmarePressure) keys.attack2 = true;
                if (combatAbsDist < 100 && Math.random() < 0.28) {
                    keys.down = true;
                    keys.attack2 = true;
                }
            } else if (className === 'GravityMage') {
                if (ai.mana >= 40 && combatAbsDist < 460 && Math.random() < 0.18) keys.attack1 = true;
                if (ai.mana >= 30 && !ai.grounded && yDist > 65 && combatAbsDist < 150 && Math.random() < 0.38) keys.attack2 = true;
            } else if (className === 'Guardian') {
                if (combatAbsDist < 110 && Math.random() < 0.48) keys.attack1 = true;
                if (ai.mana >= 30 && combatAbsDist < 260 && Math.random() < 0.32) keys.attack2 = true;
            } else if (className === 'Alchemist') {
                if (ai.mana >= 50 && Math.random() < 0.16) keys.attack1 = true;
                if (ai.mana >= 20 && combatAbsDist < 480 && Math.random() < 0.28) keys.attack2 = true;
            } else if (className === 'Spearman' || className === 'Lancer') {
                if (!ai.disarmed) {
                    if (combatAbsDist < 180 && Math.random() < 0.5) keys.attack1 = true;
                    const throwCost = className === 'Lancer' ? 34 : 40;
                    if (ai.mana >= throwCost && combatAbsDist > 170 && combatAbsDist < 560 && Math.random() < 0.2) keys.attack2 = true;
                }
            } else if (className === 'Priest') {
                if (ai.health < ai.maxHealth * 0.68 && ai.mana >= 40 && Math.random() < 0.28) keys.attack1 = true;
                if (ai.mana >= 20 && combatAbsDist < 560 && Math.random() < 0.32) keys.attack2 = true;
            } else if (className === 'Devil') {
                if (combatAbsDist < 130 && Math.random() < 0.58) keys.attack1 = true;
                if (ai.health > ai.maxHealth * 0.45 && ai.mana >= 50 && Math.random() < 0.18) keys.attack2 = true;
            } else if (className === 'Fighter') {
                if (combatAbsDist < 560 && Math.random() < 0.42) keys.attack1 = true;
                if (ai.mana >= 30 && combatAbsDist > 110 && combatAbsDist < 460 && Math.random() < 0.28) keys.attack2 = true;
            } else if (className === 'Barbarian') {
                if (combatAbsDist < 135 && Math.random() < 0.52) keys.attack1 = true;
                if (ai.health < ai.maxHealth * 0.72 && ai.mana >= 50 && (ai.rageTimer || 0) <= 0 && Math.random() < 0.28) keys.attack2 = true;
            } else if (className === 'Necromancer') {
                const minionCount = this.minions ? this.minions.filter(m => m.owner === ai.tag).length : 0;
                if (minionCount < 3 && ai.mana >= 20 && Math.random() < 0.26) keys.attack1 = true;
                if (minionCount < 2 && ai.mana >= 60 && Math.random() < 0.22) keys.attack2 = true;
            } else if (className === 'Assassin') {
                if (combatAbsDist < 85 && Math.random() < 0.68) keys.attack1 = true;
                if ((ai.health < ai.maxHealth * 0.6 || (combatAbsDist > 180 && combatAbsDist < 430)) && ai.mana >= 40 && Math.random() < 0.24) keys.attack2 = true;
            } else if (className === 'Trapper') {
                if (ai.mana >= 20 && combatAbsDist > 80 && combatAbsDist < 340 && Math.random() < 0.28) keys.attack1 = true;
                if (this.projectiles.some(p => p.active && p.owner === ai.tag && p.type === 'trap' && Math.abs(p.x - target.x) < 90 && Math.abs(p.y - (target.y + target.height)) < 100)) keys.attack2 = true;
            } else if (className === 'Gambler') {
                if (ai.mana >= 30 && !ai.currentClass && Math.random() < 0.3) keys.attack1 = true;
                if (ai.currentClass) {
                    if (combatAbsDist < 440 && Math.random() < 0.34) keys.attack1 = true;
                    if (combatAbsDist < 340 && Math.random() < 0.3) keys.attack2 = true;
                }
                if (!ai.currentClass && ai.mana >= 10 && ai.mana < 30 && Math.random() < 0.16) keys.attack2 = true;
            } else if (className === 'Sniper') {
                if (ai.mana >= 100 && combatAbsDist > 180 && Math.random() < 0.48) keys.attack1 = true;
                if (combatAbsDist < 220 && ai.mana >= 15 && Math.random() < 0.42) keys.attack2 = true;
            } else if (className === 'Duelist') {
                if ((!ai.currentCard || Math.random() < 0.12) && Math.random() < 0.3) keys.attack1 = true;
                if (ai.currentCard && ai.mana >= ai.currentCard.mana) {
                    if (ai.currentCard.type === 'monster' && combatAbsDist > 130 && Math.random() < 0.34) keys.attack2 = true;
                    if (ai.currentCard.type === 'trap' && combatAbsDist < 180 && Math.random() < 0.45) keys.attack2 = true;
                    if (ai.currentCard.type === 'spell' && Math.random() < 0.3) keys.attack2 = true;
                    if (ai.currentCard.type === 'exodia') keys.attack2 = true;
                }
            } else if ((window.AnimeCharacterNames || []).includes(className)) {
                if (combatAbsDist < desiredRange + 180 && Math.random() < 0.38) keys.attack1 = true;
                if (ai.mana >= ai.maxMana * 0.25 && combatAbsDist < desiredRange + 260 && Math.random() < 0.28) keys.attack2 = true;
                if (className === 'Gojo' && ai.blueOrb && ai.blueOrb.active && ai.mana >= 35 && Math.random() < 0.42) keys.attack2 = true;
                if (className === 'Sukuna' && ai.mana >= 45 && combatAbsDist > 130 && Math.random() < 0.32) keys.attack2 = true;
                if (className === 'Knuckle' && !ai.hakowareTarget && ai.mana >= 38 && Math.random() < 0.36) keys.attack2 = true;
                if (className === 'Killua' && combatAbsDist < 260 && ai.mana >= 26 && Math.random() < 0.34) keys.attack2 = true;
                if (className === 'Vader') {
                    if (combatAbsDist < 150 && Math.random() < 0.5) keys.attack1 = true;
                    if (ai.mana >= 28 && combatAbsDist < 360 && Math.random() < 0.36) keys.attack2 = true;
                }
            } else {
                if (isRanged) {
                    if (combatAbsDist < 620 && Math.random() < 0.28) keys.attack1 = true;
                    if (ai.mana >= 30 && combatAbsDist < 520 && Math.random() < 0.2) keys.attack2 = true;
                } else {
                    if (combatAbsDist < 115 && Math.random() < 0.48) keys.attack1 = true;
                    if (ai.mana >= 30 && combatAbsDist < 180 && Math.random() < 0.28) keys.attack2 = true;
                }
            }
        }

        this.applyAILevelPressure(ai, target, keys, className, combatAbsDist, desiredRange, isFacingTarget);
        this.holdUnalignedShots(ai, keys, className, yDist);
        // Stop a retreat for the firing frame so the projectile actually faces the target.
        if (isRanged && (keys.attack1 || keys.attack2) && Math.abs(yDist) < 140 && isFacingTarget) {
            if (combatDist > 0) keys.left = false;
            else keys.right = false;
        }
        const exposed = (target.minimumAbilityCooldowns?.ability1 || 0) > 0.15 || (target.minimumAbilityCooldowns?.ability2 || 0) > 0.15;
        if (this.combatFeatures && ['Veteran', 'Nightmare'].includes(this.npcLevel) && exposed && isFacingTarget &&
            combatAbsDist < desiredRange + 40 && Math.abs(yDist) < 100 && !['Guardian', 'Trapper', 'Duelist'].includes(className) &&
            this.getAbilityCooldown(ai.jackpotForm || ai, 'ability1').remaining <= 0 && Math.random() < 0.15) {
            const cost = this.getAbilityCost(ai.jackpotForm || ai, 'ability1');
            if (cost != null && ai.mana >= cost) keys.attack1 = true;
        }
        return this.applyAILevelActionFilter(ai, keys);
    }
});
