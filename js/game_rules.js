// Match rules: modifiers, game speed, upgrades, talents, NPC/story boosts and pickups.
Game.install(class GameRules {
    getGravityMultiplier() {
        if (this.modifier === 'Low Gravity') return 0.55;
        if (this.modifier === 'Heavy Gravity') return 1.35;
        return 1;
    }

    getManaGainMultiplier() {
        if (this.modifier === 'Arcane Surge') return 2;
        if (this.modifier === 'Mana Drought') return 0.6;
        return 1;
    }

    getGameSpeedProfile(speed) {
        const definitions = window.GameSpeedDefinitions || {};
        return definitions[speed] || definitions.Normal || {
            name: speed || 'Normal',
            healthMultiplier: 1,
            damageMultiplier: 1,
            timeScale: 1,
            description: 'Standard health and damage.'
        };
    }

    applyGameSpeedStats(player) {
        const healthMultiplier = this.gameSpeedProfile.healthMultiplier || 1;
        const previousMaxHealth = player.maxHealth || 1;
        const healthRatio = previousMaxHealth > 0 ? player.health / previousMaxHealth : 1;

        player.maxHealth = Math.max(25, Math.round(player.maxHealth * healthMultiplier));
        player.health = Math.max(1, Math.min(player.maxHealth, Math.round(player.maxHealth * healthRatio)));

        if (player.baseStats) {
            player.baseStats.maxHealth = player.maxHealth;
        }
    }

    scaleDamageForSpeed(amount, ownerTag) {
        const baseAmount = amount || 0;
        if (ownerTag !== 'p1' && ownerTag !== 'p2') return baseAmount;
        return baseAmount * (this.gameSpeedProfile.damageMultiplier || 1);
    }

    getPotionSpawnDelay(initial = false) {
        const dropLevel = Math.max(this.player1?.potionDropLevel || 0, this.player2?.potionDropLevel || 0);
        const multiplier = Math.max(0.45, 1 - dropLevel * 0.12);
        if (this.modifier === 'Orb Storm') return initial ? Math.max(3, 8 * multiplier) : (7 + Math.random() * 4) * multiplier;
        return initial ? Math.max(5, 15 * multiplier) : (15 + Math.random() * 10) * multiplier;
    }

    getUltimateOrbDelay(initial = false) {
        if (this.modifier === 'Ultimate Fever') return initial ? 7 : 7 + Math.random() * 4;
        if (this.modifier === 'Orb Storm') return initial ? 10 : 9 + Math.random() * 4;
        return initial ? 18 : 18 + Math.random() * 8;
    }

    getHazardDelay(initial = false) {
        if (this.modifier === 'Hazard Rush') return initial ? 3 : 4 + Math.random() * 2;
        return initial ? 6 : 8 + Math.random() * 4;
    }

    applyModifierStats(player) {
        if (this.modifier === 'Haste') {
            player.speed += 1.5;
            player.minimumAbilityCooldown = Math.max(0.3, player.minimumAbilityCooldown - 0.15);
        }

        if (this.modifier === 'Glass Cannon') {
            player.damageMultiplier += 0.35;
            player.maxHealth = Math.max(45, player.maxHealth - 25);
        }

        if (this.modifier === 'Ultimate Fever') {
            player.gainUltimateCharge(40);
        }

        player.health = Math.min(player.health, player.maxHealth);
        if (this.modifier === 'Glass Cannon') player.health = player.maxHealth;

        if (player.baseStats) {
            player.baseStats.maxHealth = player.maxHealth;
            player.baseStats.maxMana = player.maxMana;
            player.baseStats.speed = player.speed;
            player.baseStats.damageMultiplier = player.damageMultiplier;
            player.baseStats.jumpForce = player.jumpForce;
        }
    }

    applyUpgrades(player, upgrades) {
        const healthLevels = upgrades.health || 0;
        const manaLevels = upgrades.mana || 0;
        const speedLevels = upgrades.speed || 0;
        const damageLevels = upgrades.damage || 0;
        const potionPowerLevels = upgrades.potionPower || 0;
        const potionDropLevels = upgrades.potionDrops || 0;
        const ultimateFocusLevels = upgrades.ultimateFocus || 0;

        player.maxHealth += healthLevels * 20;
        player.health = player.maxHealth;
        player.maxMana += manaLevels * 20;
        player.mana = player.maxMana;
        player.speed += speedLevels;
        player.damageMultiplier += damageLevels * 0.15;
        player.potionPowerLevel = potionPowerLevels;
        player.potionDropLevel = potionDropLevels;
        player.ultimateRequirement = Math.max(60, 100 - ultimateFocusLevels * 8);
        player.ultimateCharge = Math.min(player.ultimateCharge, player.ultimateRequirement);
        player.ultimateReady = player.ultimateCharge >= player.ultimateRequirement;
    }

    applyTalents(player, talentIds) {
        const talents = window.TalentDefinitions || [];
        player.talentIds = talentIds;
        player.talentNames = [];
        player.talentEffects = {
            maxHealth: 0,
            maxMana: 0,
            speed: 0,
            jumpForce: 0,
            damageMultiplier: 0,
            dodgeChance: 0,
            damageReduction: 0,
            manaRegen: 0,
            lifeSteal: 0,
            ultimateStart: 0,
            potionManaBonus: 0,
            potionHeal: 0,
            potionUltimateBonus: 0,
            orbUltimateBonus: 0,
            orbManaBonus: 0,
            orbHeal: 0,
            onHitManaFlat: 0,
            onHitUltimateFlat: 0,
            manaBurnOnHit: 0,
            manaGainOnBurn: 0,
            manaOnDamageTaken: 0,
            ultimateOnDamageTaken: 0,
            healOnDodge: 0,
            manaOnDodge: 0,
            manaOnJump: 0,
            ultimateOnJump: 0,
            airborneManaRegen: 0,
            fullManaUltimateRegen: 0,
            cooldownReduction: 0,
            pickupSpeed: 0,
            pickupBoostDuration: 0,
            lowHealthThreshold: 0,
            lowHealthManaRegen: 0,
            lowHealthDamageMultiplier: 0,
            lowHealthDamageReduction: 0,
            secondWindThreshold: 0,
            secondWindHeal: 0,
            secondWindMana: 0,
            secondWindUltimate: 0,
            ultimateRefund: 0,
            hazardDamageReduction: 0
        };

        const numericEffectKeys = Object.keys(player.talentEffects);

        talentIds.forEach(id => {
            const talent = talents.find(item => item.id === id);
            if (!talent) return;

            const effects = talent.effects || {};
            player.talentNames.push(talent.name);

            numericEffectKeys.forEach(key => {
                const value = effects[key] || 0;
                if (key === 'lowHealthThreshold' || key === 'secondWindThreshold' || key === 'pickupBoostDuration') {
                    player.talentEffects[key] = Math.max(player.talentEffects[key], value);
                } else {
                    player.talentEffects[key] += value;
                }
            });

            player.maxHealth += effects.maxHealth || 0;
            player.maxMana += effects.maxMana || 0;
            player.speed += effects.speed || 0;
            player.jumpForce += effects.jumpForce || 0;
            player.damageMultiplier += effects.damageMultiplier || 0;
            player.dodgeChance += effects.dodgeChance || 0;
            player.talentDamageReduction += effects.damageReduction || 0;
            player.talentManaRegen += effects.manaRegen || 0;
            player.talentLifeSteal += effects.lifeSteal || 0;

            if (effects.ultimateStart) {
                player.gainUltimateCharge(effects.ultimateStart);
            }
        });

        if (player.talentEffects.cooldownReduction > 0) {
            player.minimumAbilityCooldown = Math.max(0.25, player.minimumAbilityCooldown - player.talentEffects.cooldownReduction);
        }

        player.health = player.maxHealth;
        player.mana = player.maxMana;
        player.dodgeChance = Math.min(player.dodgeChance, 0.35);
        player.talentDamageReduction = Math.min(player.talentDamageReduction, 0.45);
        player.talentLifeSteal = Math.min(player.talentLifeSteal, 0.35);

        if (player.baseStats) {
            player.baseStats.maxHealth = player.maxHealth;
            player.baseStats.maxMana = player.maxMana;
            player.baseStats.speed = player.speed;
            player.baseStats.damageMultiplier = player.damageMultiplier;
            player.baseStats.jumpForce = player.jumpForce;
            player.baseStats.minimumAbilityCooldown = player.minimumAbilityCooldown;
        }
    }

    applyNPCBoost(player) {
        const stats = this.npcProfile?.stats || {};
        const healthBoost = stats.maxHealth || 0;
        const manaBoost = stats.maxMana || 0;
        const speedBoost = stats.speed || 0;
        const damageBoost = stats.damageMultiplier || 0;
        const manaRegenBoost = stats.manaRegen || 0;
        const cooldownReduction = stats.cooldownReduction || 0;

        if (player.talentEffects) {
            player.talentEffects.maxHealth += healthBoost;
            player.talentEffects.maxMana += manaBoost;
            player.talentEffects.speed += speedBoost;
            player.talentEffects.damageMultiplier += damageBoost;
            player.talentEffects.manaRegen += manaRegenBoost;
            player.talentEffects.cooldownReduction += cooldownReduction;
        }

        player.maxHealth += healthBoost;
        player.health = player.maxHealth;
        player.maxMana += manaBoost;
        player.mana = player.maxMana;
        player.speed += speedBoost;
        player.damageMultiplier += damageBoost;
        player.talentManaRegen += manaRegenBoost;
        if (cooldownReduction > 0) {
            player.minimumAbilityCooldown = Math.max(0.25, player.minimumAbilityCooldown - cooldownReduction);
        }
        player.gainUltimateCharge(stats.ultimateStart || 0);

        if (player.baseStats) {
            player.baseStats.maxHealth = player.maxHealth;
            player.baseStats.maxMana = player.maxMana;
            player.baseStats.speed = player.speed;
            player.baseStats.damageMultiplier = player.damageMultiplier;
            player.baseStats.minimumAbilityCooldown = player.minimumAbilityCooldown;
        }
    }

    applyStoryBossBoost(player) {
        player.maxHealth += 60;
        const bossClassName = player.className || player.constructor.name;
        // Mahoraga already regenerates and adapts, so its boss health bonus is smaller than it was (x4).
        if (bossClassName === 'Mahoraga') player.maxHealth *= 2;
        player.health = player.maxHealth;
        player.maxMana += 35;
        player.mana = player.maxMana;
        player.speed += 0.45;
        player.damageMultiplier += 0.28;
        player.minimumAbilityCooldown = Math.max(0.2, (player.minimumAbilityCooldown || 0.5) - 0.08);
        player.gainUltimateCharge(100);

        if (player.baseStats) {
            player.baseStats.maxHealth = player.maxHealth;
            player.baseStats.maxMana = player.maxMana;
            player.baseStats.speed = player.speed;
            player.baseStats.damageMultiplier = player.damageMultiplier;
            player.baseStats.minimumAbilityCooldown = player.minimumAbilityCooldown;
        }
    }

    updateTalentEffects(dt) {
        [this.player1, this.player2].forEach(player => {
            if (player.talentManaRegen > 0) {
                player.gainMana(player.talentManaRegen * dt);
            }

            const effects = player.talentEffects || {};
            const lowHealthThreshold = effects.lowHealthThreshold || effects.secondWindThreshold || 0.4;
            const isLowHealth = player.health <= player.maxHealth * lowHealthThreshold;

            this.syncConditionalTalentStat(player, 'lowHealthDamageMultiplier', 'damageMultiplier', effects.lowHealthDamageMultiplier || 0, isLowHealth);
            this.syncConditionalTalentStat(player, 'pickupSpeed', 'speed', effects.pickupSpeed || 0, (player.talentPickupBoostTimer || 0) > 0);

            if (player.talentPickupBoostTimer > 0) {
                player.talentPickupBoostTimer = Math.max(0, player.talentPickupBoostTimer - dt);
            }

            if (isLowHealth && effects.lowHealthManaRegen > 0) {
                player.gainMana(effects.lowHealthManaRegen * dt);
            }

            if (!player.grounded && effects.airborneManaRegen > 0) {
                player.gainMana(effects.airborneManaRegen * dt);
            }

            if (player.mana >= player.maxMana && effects.fullManaUltimateRegen > 0) {
                player.gainUltimateCharge(effects.fullManaUltimateRegen * dt);
            }

            this.tryTriggerSecondWind(player);
        });
    }

    syncConditionalTalentStat(player, key, stat, amount, active) {
        if (!amount) return;
        if (!player.talentConditionalStats) player.talentConditionalStats = {};
        const alreadyApplied = player.talentConditionalStats[key] || 0;

        if (active && !alreadyApplied) {
            player[stat] += amount;
            player.talentConditionalStats[key] = amount;
        } else if (!active && alreadyApplied) {
            player[stat] -= alreadyApplied;
            player.talentConditionalStats[key] = 0;
        }
    }

    tryTriggerSecondWind(player) {
        const effects = player.talentEffects || {};
        if (!effects.secondWindHeal || player.talentSecondWindUsed) return;

        const threshold = effects.secondWindThreshold || 0.35;
        if (player.health > player.maxHealth * threshold) return;

        player.talentSecondWindUsed = true;
        player.heal(effects.secondWindHeal);
        if (effects.secondWindMana) player.gainMana(effects.secondWindMana);
        if (effects.secondWindUltimate) player.gainUltimateCharge(effects.secondWindUltimate);
        if (this.showAnnouncement) {
            const label = player.tag === 'p1' ? 'Player 1' : (this.p2IsNPC ? 'NPC' : 'Player 2');
            this.showAnnouncement(`${label} Second Wind!`, '#34d399');
        }
    }

    applyTalentOnHit(owner, target, damageDealt) {
        if (damageDealt <= 0) return;

        const effects = owner.talentEffects || {};
        if (owner.talentLifeSteal > 0) owner.heal(damageDealt * owner.talentLifeSteal);
        if (effects.onHitManaFlat) owner.gainMana(effects.onHitManaFlat);
        if (effects.onHitUltimateFlat) owner.gainUltimateCharge(effects.onHitUltimateFlat);

        if (effects.manaBurnOnHit && target.spendMana) {
            const manaBefore = target.mana || 0;
            target.mana = Math.max(0, manaBefore - effects.manaBurnOnHit);
            const burnedMana = Math.max(0, manaBefore - (target.mana || 0));
            if (burnedMana > 0 && effects.manaGainOnBurn) {
                owner.gainMana(effects.manaGainOnBurn);
            }
        }
    }

    applyTalentPickupEffects(player) {
        const effects = player.talentEffects || {};
        if (effects.pickupSpeed && effects.pickupBoostDuration) {
            player.talentPickupBoostTimer = Math.max(player.talentPickupBoostTimer || 0, effects.pickupBoostDuration);
        }
    }

    collectPotion(player) {
        const effects = player.talentEffects || {};
        const potionLevel = player.potionPowerLevel || 0;
        player.gainMana(50 + potionLevel * 14 + (effects.potionManaBonus || 0));
        const potionHeal = (effects.potionHeal || 0) + potionLevel * 5;
        if (potionHeal) player.heal(potionHeal);
        if (effects.potionUltimateBonus) player.gainUltimateCharge(effects.potionUltimateBonus);
        this.applyTalentPickupEffects(player);
        const stats = this.getStatsFor(player);
        if (stats) stats.pickups += 1;
        this.events.emit('pickup', { player, kind: 'mana' });
        if (this.fx) this.fx.pickup(player, '#38bdf8', 'MANA');
        else this.addBurst(player.x + player.width / 2, player.y + player.height / 2, '#38bdf8', 16, 'Mana');
    }

    collectUltimateOrb(player) {
        const effects = player.talentEffects || {};
        player.gainUltimateCharge(50 + (effects.orbUltimateBonus || 0));
        if (effects.orbManaBonus) player.gainMana(effects.orbManaBonus);
        if (effects.orbHeal) player.heal(effects.orbHeal);
        this.applyTalentPickupEffects(player);
        const stats = this.getStatsFor(player);
        if (stats) stats.pickups += 1;
        this.events.emit('pickup', { player, kind: 'super' });
        if (this.fx) {
            this.fx.pickup(player, '#facc15', 'SUPER');
            this.fx.star(player.x + player.width / 2, player.y + player.height / 2, 90, '#fde047', 0.3, 8);
        } else {
            this.addBurst(player.x + player.width / 2, player.y + player.height / 2, '#facc15', 18, 'Super');
        }
    }
});
