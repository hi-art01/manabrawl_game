// Keyboard + gamepad input. One InputManager (window.Input) owns the page's key
// listeners for the whole session, so starting a round never adds new listeners.
const InputActions = ['left', 'right', 'jump', 'down', 'attack1', 'attack2', 'ultimate'];

const InputActionLabels = {
    left: 'Move Left',
    right: 'Move Right',
    jump: 'Jump',
    down: 'Drop / Down',
    attack1: 'Ability 1',
    attack2: 'Ability 2',
    ultimate: 'Ultimate'
};

const DefaultBindings = {
    p1: { left: 'KeyA', right: 'KeyD', jump: 'KeyW', down: 'KeyS', attack1: 'KeyF', attack2: 'KeyG', ultimate: 'KeyR' },
    p2: { left: 'ArrowLeft', right: 'ArrowRight', jump: 'ArrowUp', down: 'ArrowDown', attack1: 'KeyK', attack2: 'KeyL', ultimate: 'KeyO' }
};

// Standard gamepad layout (Xbox naming): A jump, X ability 1, B/Y ability 2, bumpers/triggers ultimate, Start pause.
const GamepadLayout = {
    jump: [0, 12],
    down: [13],
    left: [14],
    right: [15],
    attack1: [2],
    attack2: [1, 3],
    ultimate: [4, 5, 6, 7],
    pause: [9],
    back: [8]
};

const INPUT_STORAGE_KEY = 'manaBrawlControls';

class InputManager {
    constructor() {
        this.keys = Object.create(null);
        this.pressed = new Set();
        this.padState = { p1: null, p2: null };
        this.padPressed = new Set();
        this.captureHandler = null;
        this.preventGameKeys = false;
        this.attached = false;
        this.bindings = this.cloneBindings(DefaultBindings);
        this.gamepadSlots = { p1: 'auto', p2: 'auto' };
        this.load();
    }

    cloneBindings(source) {
        return { p1: { ...source.p1 }, p2: { ...source.p2 } };
    }

    attach(target) {
        if (this.attached || !target || !target.addEventListener) return;
        this.attached = true;
        target.addEventListener('keydown', event => this.handleKey(event, true));
        target.addEventListener('keyup', event => this.handleKey(event, false));
        target.addEventListener('blur', () => this.releaseAll());
    }

    handleKey(event, down) {
        if (down && this.captureHandler) {
            event.preventDefault();
            const handler = this.captureHandler;
            this.captureHandler = null;
            handler(event.code);
            return;
        }
        if (down) {
            if (!this.keys[event.code] && !event.repeat) this.pressed.add(event.code);
            this.keys[event.code] = true;
        } else {
            this.keys[event.code] = false;
        }
        if (this.preventGameKeys && this.isBound(event.code)) event.preventDefault();
    }

    releaseAll() {
        this.keys = Object.create(null);
        this.pressed.clear();
    }

    isDown(code) {
        return !!this.keys[code];
    }

    wasPressed(code) {
        return this.pressed.has(code);
    }

    // Call once per rendered frame, after the frame has read its presses.
    endFrame() {
        this.pressed.clear();
        this.padPressed.clear();
    }

    isBound(code) {
        return ['p1', 'p2'].some(tag => InputActions.some(action => this.bindings[tag][action] === code));
    }

    // ---------------------------------------------------------------- gamepads
    getConnectedPads() {
        if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return [];
        try {
            return Array.from(navigator.getGamepads() || []).filter(pad => pad && pad.connected !== false);
        } catch (error) {
            return [];
        }
    }

    resolvePad(tag, pads = this.getConnectedPads()) {
        const slot = this.gamepadSlots[tag];
        if (slot === 'none') return null;
        if (slot === 'auto') return pads[tag === 'p1' ? 0 : 1] || null;
        return pads.find(pad => pad.index === Number(slot)) || null;
    }

    readPad(pad) {
        const button = index => {
            const b = pad.buttons && pad.buttons[index];
            return !!(b && (b.pressed || b.value > 0.5));
        };
        const any = list => list.some(button);
        const axisX = (pad.axes && pad.axes[0]) || 0;
        const axisY = (pad.axes && pad.axes[1]) || 0;
        return {
            left: any(GamepadLayout.left) || axisX < -0.45,
            right: any(GamepadLayout.right) || axisX > 0.45,
            jump: any(GamepadLayout.jump) || axisY < -0.72,
            down: any(GamepadLayout.down) || axisY > 0.72,
            attack1: any(GamepadLayout.attack1),
            attack2: any(GamepadLayout.attack2),
            ultimate: any(GamepadLayout.ultimate),
            pause: any(GamepadLayout.pause),
            back: any(GamepadLayout.back)
        };
    }

    // Once per frame: refresh pad state and record newly pressed pad buttons.
    poll() {
        const pads = this.getConnectedPads();
        ['p1', 'p2'].forEach(tag => {
            const pad = this.resolvePad(tag, pads);
            const state = pad ? this.readPad(pad) : null;
            const previous = this.padState[tag] || {};
            if (state) {
                Object.keys(state).forEach(key => {
                    if (state[key] && !previous[key]) this.padPressed.add(`${tag}:${key}`);
                });
            }
            this.padState[tag] = state;
        });
    }

    padWasPressed(key, tag = null) {
        if (tag) return this.padPressed.has(`${tag}:${key}`);
        return this.padPressed.has(`p1:${key}`) || this.padPressed.has(`p2:${key}`);
    }

    // ---------------------------------------------------------------- players
    getPlayerInput(tag) {
        const map = this.bindings[tag] || DefaultBindings[tag];
        const input = {};
        InputActions.forEach(action => {
            input[action] = this.isDown(map[action]);
        });
        const pad = this.padState[tag];
        if (pad) {
            InputActions.forEach(action => {
                if (pad[action]) input[action] = true;
            });
        }
        return input;
    }

    pausePressed() {
        if (this.wasPressed('Escape')) return true;
        if (this.wasPressed('KeyP') && !this.isBound('KeyP')) return true;
        return this.padWasPressed('pause');
    }

    // ---------------------------------------------------------------- rebinding
    setBinding(tag, action, code) {
        if (!this.bindings[tag] || !InputActions.includes(action) || !code) return;
        const previous = this.bindings[tag][action];
        // A key can only do one thing: whoever had it gets this action's old key.
        ['p1', 'p2'].forEach(otherTag => {
            InputActions.forEach(otherAction => {
                if (this.bindings[otherTag][otherAction] === code) this.bindings[otherTag][otherAction] = previous;
            });
        });
        this.bindings[tag][action] = code;
        this.save();
    }

    setGamepadSlot(tag, slot) {
        if (!this.gamepadSlots[tag]) return;
        this.gamepadSlots[tag] = slot;
        this.save();
    }

    resetBindings() {
        this.bindings = this.cloneBindings(DefaultBindings);
        this.gamepadSlots = { p1: 'auto', p2: 'auto' };
        this.save();
    }

    captureNextKey(handler) {
        this.captureHandler = handler;
    }

    cancelCapture() {
        this.captureHandler = null;
    }

    keyLabel(tag, action) {
        return InputManager.describeKey(this.bindings[tag]?.[action]);
    }

    static describeKey(code) {
        if (!code) return '-';
        const named = {
            ArrowLeft: 'Left', ArrowRight: 'Right', ArrowUp: 'Up', ArrowDown: 'Down',
            Space: 'Space', Enter: 'Enter', ShiftLeft: 'L-Shift', ShiftRight: 'R-Shift',
            ControlLeft: 'L-Ctrl', ControlRight: 'R-Ctrl', AltLeft: 'L-Alt', AltRight: 'R-Alt',
            Slash: '/', Period: '.', Comma: ',', Semicolon: ';', Quote: "'", BracketLeft: '[',
            BracketRight: ']', Backslash: '\\', Minus: '-', Equal: '=', Backquote: '`', Tab: 'Tab'
        };
        if (named[code]) return named[code];
        if (code.startsWith('Key')) return code.slice(3);
        if (code.startsWith('Digit')) return code.slice(5);
        if (code.startsWith('Numpad')) return `Num ${code.slice(6)}`;
        return code;
    }

    // ---------------------------------------------------------------- storage
    load() {
        try {
            const saved = JSON.parse(window.localStorage.getItem(INPUT_STORAGE_KEY) || 'null');
            if (!saved) return;
            ['p1', 'p2'].forEach(tag => {
                InputActions.forEach(action => {
                    const code = saved.bindings?.[tag]?.[action];
                    if (typeof code === 'string' && code) this.bindings[tag][action] = code;
                });
                const slot = saved.gamepadSlots?.[tag];
                if (slot === 'auto' || slot === 'none' || /^[0-3]$/.test(String(slot))) this.gamepadSlots[tag] = String(slot);
            });
        } catch (error) {
            // Defaults stay in place.
        }
    }

    save() {
        try {
            window.localStorage.setItem(INPUT_STORAGE_KEY, JSON.stringify({
                bindings: this.bindings,
                gamepadSlots: this.gamepadSlots
            }));
        } catch (error) {
            // Bindings still apply for this session.
        }
    }
}

// Old name kept so any outside script that did `new InputHandler()` reads the shared state.
class InputHandler {
    isDown(code) {
        return window.Input.isDown(code);
    }
}

window.InputActions = InputActions;
window.InputActionLabels = InputActionLabels;
window.DefaultBindings = DefaultBindings;
window.InputManager = InputManager;
window.Input = new InputManager();
if (typeof window.addEventListener === 'function') window.Input.attach(window);
