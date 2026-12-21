// Training mode: a dummy that stands, walks, jumps or fights back, automatic refills
// and a combo readout. None of this runs in normal matches.
Game.install(class GameTraining {
    createTrainingState() {
        const state = {
            combo: 0,
            comboDamage: 0,
            bestCombo: 0,
            bestDamage: 0,
            lastHit: 0,
            lastHitTime: -10,
            lastDamageTime: { p1: -10, p2: -10 },
            ultTimer: 0,
            walkDir: -1,
            walkTimer: 0,
            jumpTimer: 0.6
        };
        this.events.on('damaged', ({ player, amount }) => {
            if (player !== this.player1 && player !== this.player2) return;
            const now = this.roundTimer;
            state.lastDamageTime[player.tag] = now;
            if (player !== this.player2) return;
            const chained = state.combo > 0 && (now - state.lastHitTime <= Game.TRAINING_COMBO_WINDOW || (player.hitstunTimer || 0) > 0);
            state.combo = chained ? state.combo + 1 : 1;
            state.comboDamage = chained ? state.comboDamage + amount : amount;
            state.lastHit = amount;
            state.lastHitTime = now;
            state.bestCombo = Math.max(state.bestCombo, state.combo);
            state.bestDamage = Math.max(state.bestDamage, state.comboDamage);
        });
        this.events.on('destroyed', () => {
            if (Game.activeTraining === this) Game.activeTraining = null;
            Game.setTrainingPanelVisible(false);
        });
        Game.activeTraining = this;
        Game.setTrainingPanelVisible(true);
        return state;
    }

    getTrainingDummyInput(dummy, player) {
        const keys = { left: false, right: false, jump: false, down: false, attack1: false, attack2: false, ultimate: false };
        const mode = Game.trainingOptions.dummy;
        if (mode === 'cpu') return this.getAIInput(dummy, player);

        const state = this.training;
        const faceTarget = () => {
            dummy.facingDirection = (player.x + player.width / 2) < (dummy.x + dummy.width / 2) ? -1 : 1;
        };
        if (mode === 'walk') {
            state.walkTimer -= Game.STEP;
            if (state.walkTimer <= 0) {
                state.walkTimer = 1 + Math.random() * 1.4;
                state.walkDir = Math.random() < 0.5 ? -1 : 1;
            }
            if (dummy.x <= 8) state.walkDir = 1;
            else if (dummy.x + dummy.width >= this.width - 8) state.walkDir = -1;
            keys.left = state.walkDir < 0;
            keys.right = state.walkDir > 0;
        } else if (mode === 'jump') {
            faceTarget();
            state.jumpTimer -= Game.STEP;
            if (state.jumpTimer <= 0 && dummy.grounded) {
                keys.jump = true;
                state.jumpTimer = 1.1;
            }
        } else {
            faceTarget();
        }
        return keys;
    }

    updateTraining(dt) {
        const options = Game.trainingOptions;
        const state = this.training;
        const now = this.roundTimer;
        [this.player1, this.player2].forEach(player => {
            // Health comes back after a short breather, like a fighting-game training room.
            if (player.health < player.maxHealth && now - state.lastDamageTime[player.tag] >= Game.TRAINING_REFILL_DELAY) {
                player.health = player.maxHealth;
                if (player.jackpotForm) player.jackpotForm.health = player.jackpotForm.maxHealth;
                if (this.fx) this.fx.heal(player, 18);
            }
        });

        const p1 = this.player1;
        if (options.infiniteMana) {
            p1.mana = p1.maxMana;
            if (p1.jackpotForm) p1.jackpotForm.mana = p1.jackpotForm.maxMana;
        }
        if (options.freeUltimates) {
            if (p1.ultimateReady) {
                state.ultTimer = 0;
            } else {
                state.ultTimer += dt;
                if (state.ultTimer >= Game.TRAINING_ULT_REFILL) {
                    p1.gainUltimateCharge(p1.ultimateRequirement || 100);
                    state.ultTimer = 0;
                }
            }
        }
    }

    processTrainingDefeats() {
        [this.player1, this.player2].forEach(player => {
            if (player.health > 0) return;
            player.health = player.maxHealth;
            if (player.jackpotForm) player.jackpotForm.health = player.jackpotForm.maxHealth;
            if (this.fx) {
                this.fx.text(player.x + player.width / 2, player.y - 20, 'K.O.', '#fde68a', { size: 34, life: 1.1, vy: -80 });
                this.fx.screenFlash('#ffffff', 0.25, 4);
            }
            this.events.emit('trainingKO', { player });
        });
    }

    resetTrainingPositions() {
        this.projectiles = [];
        this.minions = [];
        this.hazardWarnings = [];
        [['p1', this.player1, 1], ['p2', this.player2, -1]].forEach(([tag, player, facing]) => {
            player.x = this.spawnPoints[tag].x;
            player.y = this.floorY - player.height;
            player._px = player.x;
            player._py = player.y;
            player.vx = 0;
            player.vy = 0;
            player.facingDirection = facing;
            player.health = player.maxHealth;
            player.invertedControlsTimer = 0;
            player.manaLockTimer = 0;
            if (player.clearStatusEffects) player.clearStatusEffects();
            player._fxTeleported = true;
        });
        Object.assign(this.training, { combo: 0, comboDamage: 0, lastHit: 0, lastHitTime: -10 });
        if (this.fx) {
            [this.player1, this.player2].forEach(player => this.fx.respawn(player.x + player.width / 2, this.floorY, player.height, FX.teamColor(player.tag)));
        }
    }

    updateTrainingHud() {
        const panel = Game.getTrainingPanel();
        if (!panel) return;
        const state = this.training;
        const live = this.roundTimer - state.lastHitTime <= Game.TRAINING_COMBO_WINDOW;
        const combo = `${state.combo} hit${state.combo === 1 ? '' : 's'} / ${Math.round(state.comboDamage)} dmg`;
        const text = `Combo ${combo}  |  Best ${state.bestCombo} hits / ${Math.round(state.bestDamage)} dmg  |  Last hit ${Math.round(state.lastHit)}`;
        const readout = panel.querySelector('.training-readout');
        if (readout && readout.textContent !== text) readout.textContent = text;
        if (readout) readout.classList.toggle('live', live && state.combo > 1);
        const stats = this.roundStats.p1;
        const trials = [
            [stats.hits > 0, 'Land a hit'],
            [stats.dodges > 0, 'Double-tap to dodge'],
            [state.bestCombo >= 3, 'Land a 3-hit combo'],
            [stats.ultimates > 0, 'Use an ultimate']
        ];
        const trial = panel.querySelector('.training-trials');
        if (trial) trial.textContent = trials.map(([done, label]) => (done ? '✓ ' : '○ ') + label).join('  ·  ');
    }
});

Game.trainingOptions = { dummy: 'stand', infiniteMana: true, freeUltimates: true, hitboxes: false };
Game.TRAINING_COMBO_WINDOW = 1.0;
Game.TRAINING_REFILL_DELAY = 1.6;
Game.TRAINING_ULT_REFILL = 0.8;
Game.activeTraining = null;

// The training panel lives in the game container and is shared by every training session.
Game.getTrainingPanel = function getTrainingPanel() {
    if (typeof document === 'undefined') return null;
    let panel = document.getElementById('training-panel');
    if (panel) return panel;
    const container = document.getElementById('game-container');
    if (!container) return null;
    panel = document.createElement('div');
    panel.id = 'training-panel';
    panel.style.display = 'none';
    const dummyModes = [['stand', 'Stand'], ['walk', 'Walk'], ['jump', 'Jump'], ['cpu', 'Fight back']];
    panel.innerHTML = `
        <div class="training-row">
            <span class="training-label">Dummy</span>
            ${dummyModes.map(([mode, label]) => `<button type="button" class="training-dummy" data-dummy="${mode}">${label}</button>`).join('')}
            <label><input type="checkbox" data-option="infiniteMana"> Infinite mana</label>
            <label><input type="checkbox" data-option="freeUltimates"> Free ultimates</label>
            <label><input type="checkbox" data-option="hitboxes"> Hitboxes</label>
            <button type="button" class="training-reset">Reset positions</button>
        </div>
        <div class="training-readout"></div>
        <div class="training-trials"></div>
    `;
    const sync = () => {
        panel.querySelectorAll('.training-dummy').forEach(btn => btn.classList.toggle('selected', btn.dataset.dummy === Game.trainingOptions.dummy));
        panel.querySelectorAll('input[data-option]').forEach(box => { box.checked = !!Game.trainingOptions[box.dataset.option]; });
    };
    panel.addEventListener('click', event => {
        const dummyBtn = event.target.closest('.training-dummy');
        if (dummyBtn) {
            Game.trainingOptions.dummy = dummyBtn.dataset.dummy;
            sync();
            dummyBtn.blur();
            return;
        }
        if (event.target.closest('.training-reset')) {
            if (Game.activeTraining) Game.activeTraining.resetTrainingPositions();
            event.target.blur();
        }
    });
    panel.addEventListener('change', event => {
        const box = event.target.closest('input[data-option]');
        if (!box) return;
        Game.trainingOptions[box.dataset.option] = box.checked;
        box.blur();
    });
    container.appendChild(panel);
    sync();
    return panel;
};

Game.setTrainingPanelVisible = function setTrainingPanelVisible(visible) {
    const panel = visible ? Game.getTrainingPanel() : (typeof document !== 'undefined' ? document.getElementById('training-panel') : null);
    if (panel) panel.style.display = visible ? 'flex' : 'none';
};
