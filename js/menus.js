// Settings, keyboard setup and the in-match pause overlay.
const Menus = {
    game: null,
    captureButton: null,

    init() {
        this.dialog = document.getElementById('settings-dialog');
        this.pauseScreen = document.getElementById('pause-screen');
        document.getElementById('settings-btn').addEventListener('click', () => this.openSettings());
        document.getElementById('pause-settings-btn').addEventListener('click', () => this.openSettings());
        document.getElementById('close-settings').addEventListener('click', () => this.closeSettings());
        document.getElementById('pause-btn').addEventListener('click', () => this.game?.togglePause());
        document.getElementById('resume-btn').addEventListener('click', () => this.game?.setPaused(false));
        this.dialog.addEventListener('cancel', event => {
            event.preventDefault();
            this.handleBack();
            Input.releaseAll();
        });
        document.getElementById('reset-settings').addEventListener('click', () => {
            Settings.reset();
            this.renderSettings();
        });
        document.getElementById('reset-bindings').addEventListener('click', () => {
            this.cancelCapture();
            Input.resetBindings();
            this.renderBindings();
        });
        const fullscreen = document.getElementById('fullscreen-btn');
        fullscreen.disabled = !document.fullscreenEnabled;
        fullscreen.addEventListener('click', async () => {
            try {
                if (document.fullscreenElement) await document.exitFullscreen();
                else await document.documentElement.requestFullscreen();
            } catch {
                fullscreen.textContent = 'Fullscreen unavailable';
            }
        });
        document.addEventListener('fullscreenchange', () => {
            fullscreen.textContent = document.fullscreenElement ? 'Exit fullscreen' : 'Fullscreen';
        });
    },

    openSettings() {
        if (this.dialog.open) return;
        this.renderSettings();
        this.renderBindings();
        Input.releaseAll();
        this.dialog.showModal();
    },

    closeSettings() {
        if (!this.dialog.open) return;
        this.cancelCapture();
        this.dialog.close();
        Input.releaseAll();
        if (this.game?.paused) this.renderMoves();
        if (typeof updateControlHints === 'function') updateControlHints();
    },

    handleBack() {
        if (this.captureButton) {
            this.cancelCapture();
            this.renderBindings();
            return true;
        }
        if (this.dialog.open) {
            this.closeSettings();
            return true;
        }
        return false;
    },

    renderSettings() {
        const options = [
            ['masterVolume', 'Master volume', 'range'],
            ['musicVolume', 'Music volume', 'range'],
            ['sfxVolume', 'Sound effects volume', 'range'],
            ['screenShake', 'Screen shake', 'range'],
            ['effectsQuality', 'Effects quality', 'select'],
            ['muted', 'Mute audio', 'checkbox'],
            ['damageNumbers', 'Damage numbers', 'checkbox'],
            ['showCooldowns', 'Cooldown icons', 'checkbox'],
            ['countdown', 'Round countdown', 'checkbox']
        ];
        const container = document.getElementById('settings-options');
        container.replaceChildren();
        options.forEach(([key, label, type]) => {
            const row = document.createElement('label');
            row.className = 'setting-row';
            const title = document.createElement('span');
            title.textContent = label;
            const control = document.createElement(type === 'select' ? 'select' : 'input');
            control.id = `setting-${key}`;
            row.htmlFor = control.id;
            row.append(title, control);
            if (type === 'select') {
                ['low', 'medium', 'high'].forEach(value => {
                    control.add(new Option(value[0].toUpperCase() + value.slice(1), value));
                });
                control.value = Settings.get(key);
            } else {
                control.type = type;
                if (type === 'checkbox') control.checked = Settings.get(key);
                else {
                    control.min = 0;
                    control.max = 1;
                    control.step = 0.05;
                    control.value = Settings.get(key);
                    const output = document.createElement('output');
                    output.textContent = `${Math.round(Number(control.value) * 100)}%`;
                    control.addEventListener('input', () => {
                        output.textContent = `${Math.round(Number(control.value) * 100)}%`;
                    });
                    row.append(output);
                }
            }
            control.addEventListener(type === 'range' ? 'input' : 'change', () => {
                const value = type === 'checkbox' ? control.checked : type === 'range' ? Number(control.value) : control.value;
                Settings.set(key, value);
            });
            container.appendChild(row);
        });
    },

    renderBindings() {
        const container = document.getElementById('key-bindings');
        container.replaceChildren();
        ['p1', 'p2'].forEach((tag, index) => {
            const section = document.createElement('section');
            const heading = document.createElement('h4');
            heading.textContent = `Player ${index + 1}`;
            section.appendChild(heading);
            InputActions.forEach(action => {
                const row = document.createElement('div');
                row.className = 'binding-row';
                const label = document.createElement('span');
                label.textContent = InputActionLabels[action];
                const button = document.createElement('button');
                button.type = 'button';
                button.className = 'binding-button';
                button.textContent = Input.keyLabel(tag, action);
                button.setAttribute('aria-label', `Player ${index + 1} ${label.textContent}: ${button.textContent}`);
                button.addEventListener('click', () => this.captureKey(tag, action, button));
                row.append(label, button);
                section.appendChild(row);
            });
            const padRow = document.createElement('label');
            padRow.className = 'binding-row';
            padRow.textContent = 'Gamepad';
            const select = document.createElement('select');
            [['auto', 'Auto'], ['none', 'Disabled'], ['0', 'Slot 1'], ['1', 'Slot 2'], ['2', 'Slot 3'], ['3', 'Slot 4']].forEach(([value, label]) => {
                select.add(new Option(label, value));
            });
            select.value = Input.gamepadSlots[tag];
            select.addEventListener('change', () => Input.setGamepadSlot(tag, select.value));
            padRow.appendChild(select);
            section.appendChild(padRow);
            container.appendChild(section);
        });
    },

    captureKey(tag, action, button) {
        this.cancelCapture();
        this.captureButton = button;
        button.textContent = 'Press a key…';
        document.getElementById('binding-status').textContent = 'Press a key, or Escape to cancel. Existing bindings are swapped.';
        Input.captureNextKey(code => {
            const cancelled = code === 'Escape' || !code;
            if (!cancelled) Input.setBinding(tag, action, code);
            this.captureButton = null;
            this.renderBindings();
            document.getElementById('binding-status').textContent = cancelled ? 'Binding cancelled.' : `Bound ${InputActionLabels[action]} to ${Input.keyLabel(tag, action)}.`;
        });
    },

    cancelCapture() {
        Input.cancelCapture();
        if (this.captureButton) this.renderBindings();
        this.captureButton = null;
        document.getElementById('binding-status').textContent = 'Choose an action to change its key.';
    },

    setGame(game) {
        this.game = game;
        document.getElementById('pause-btn').hidden = !game;
        if (!game) this.closePause();
    },

    openPause(game) {
        this.setGame(game);
        this.renderMoves();
        this.pauseScreen.hidden = false;
        document.getElementById('resume-btn').focus();
    },

    closePause() {
        if (this.dialog.open) this.closeSettings();
        this.pauseScreen.hidden = true;
        if (this.pauseScreen.contains(document.activeElement)) document.activeElement.blur();
    },

    renderMoves() {
        if (!this.game) return;
        const container = document.getElementById('pause-moves');
        container.replaceChildren();
        const fighters = this.game.trainingMode ? [this.game.player1] : [this.game.player1, this.game.player2];
        fighters.forEach(player => {
            const key = player.getClassKey();
            const info = Roster.info(key);
            const ultimate = Roster.ultimate(key);
            const block = document.createElement('section');
            const heading = document.createElement('h3');
            heading.textContent = Roster.displayName(key) + ' move list';
            block.appendChild(heading);
            const controls = document.createElement('p');
            controls.textContent = `Move ${Input.keyLabel(player.tag, 'left')} / ${Input.keyLabel(player.tag, 'right')} · Jump ${Input.keyLabel(player.tag, 'jump')} · Drop ${Input.keyLabel(player.tag, 'down')} · Double-tap movement to dodge${this.game.teams ? ' · Down + both abilities to tag' : ''}`;
            block.appendChild(controls);
            [
                ['Passive', info?.passive],
                [Input.keyLabel(player.tag, 'attack1'), info?.a1],
                [Input.keyLabel(player.tag, 'attack2'), info?.a2],
                [Input.keyLabel(player.tag, 'ultimate'), ultimate ? `${ultimate.name} – ${ultimate.description}` : 'Arcane Burst']
            ].forEach(([label, text]) => {
                if (!text) return;
                const p = document.createElement('p');
                const strong = document.createElement('strong');
                strong.textContent = label + ' ';
                p.append(strong, text.replace(/^Passive:\s*/i, ''));
                block.appendChild(p);
            });
            container.appendChild(block);
        });
    }
};
