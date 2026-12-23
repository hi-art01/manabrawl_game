// Sound effects and music, synthesized with the Web Audio API (nothing to download).
// Gameplay never waits on audio: every call is a no-op until the browser allows sound
// (first click or key press) and whenever Web Audio isn't available.
(function (root) {
    const AudioCtor = root.AudioContext || root.webkitAudioContext || null;

    // ------------------------------------------------------------------
    // Music themes: chord progression (scale degrees), tempo, scale and groove.
    // ------------------------------------------------------------------
    const MODES = {
        major: [0, 2, 4, 5, 7, 9, 11],
        minor: [0, 2, 3, 5, 7, 8, 10],
        dorian: [0, 2, 3, 5, 7, 9, 10],
        phrygian: [0, 1, 3, 5, 7, 8, 10],
        lydian: [0, 2, 4, 6, 7, 9, 11],
        mixolydian: [0, 2, 4, 5, 7, 9, 10]
    };

    const THEMES = {
        menu: { bpm: 92, root: 110, mode: 'dorian', chords: [0, 5, 3, 4], kick: 'x.......x.......', snare: '........', hat: '..x...x...x...x.', arp: [0, 2, 4, 7, 4, 2], lead: 0.25, wave: 'triangle', bright: 0.6 },
        training: { bpm: 100, root: 98, mode: 'mixolydian', chords: [0, 3, 6, 4], kick: 'x.......x.......', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', arp: [0, 4, 2, 4], lead: 0.2, wave: 'triangle', bright: 0.55 },
        'Central Arena': { bpm: 132, root: 110, mode: 'minor', chords: [0, 5, 2, 6], kick: 'x...x...x...x...', snare: '....x.......x...', hat: '..x...x...x...x.', arp: [0, 2, 4, 2], lead: 0.5, wave: 'square', bright: 0.8 },
        'Sky Pillars': { bpm: 120, root: 130.81, mode: 'major', chords: [0, 4, 5, 3], kick: 'x.......x..x....', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', arp: [0, 4, 7, 4, 2, 4], lead: 0.45, wave: 'triangle', bright: 0.9 },
        'Floating Isles': { bpm: 112, root: 116.54, mode: 'lydian', chords: [0, 1, 0, 4], kick: 'x.......x.......', snare: '....x.......x...', hat: '..x.x...x.x...x.', arp: [0, 2, 4, 6], lead: 0.4, wave: 'triangle', bright: 0.85 },
        'Lava Caverns': { bpm: 140, root: 82.41, mode: 'phrygian', chords: [0, 1, 0, 6], kick: 'x..x..x.x..x..x.', snare: '....x.......x...', hat: 'x.xxx.xxx.xxx.xx', arp: [0, 1, 4, 1], lead: 0.35, wave: 'sawtooth', bright: 0.6 },
        'Celestial Tower': { bpm: 104, root: 123.47, mode: 'major', chords: [0, 3, 5, 4], kick: 'x.......x.......', snare: '....x.......x...', hat: '..x...x...x...x.', arp: [0, 4, 7, 9, 7, 4], lead: 0.5, wave: 'triangle', bright: 1 },
        'Chaos Bridges': { bpm: 150, root: 103.83, mode: 'phrygian', chords: [0, 6, 1, 5], kick: 'x.x...x.x.x...x.', snare: '....x..x....x...', hat: 'xxxxxxxxxxxxxxxx', arp: [0, 3, 1, 4], lead: 0.55, wave: 'square', bright: 0.7 },
        'Titan Expanse': { bpm: 116, root: 87.31, mode: 'dorian', chords: [0, 6, 5, 4], kick: 'x.......x.x.....', snare: '....x.......x...', hat: '..x...x...x...xx', arp: [0, 4, 2, 4, 7, 4], lead: 0.45, wave: 'sawtooth', bright: 0.75 }
    };

    function noteFreq(rootFreq, modeName, degree, octave = 0) {
        const mode = MODES[modeName] || MODES.minor;
        const index = ((degree % 7) + 7) % 7;
        const octaves = Math.floor(degree / 7) + octave;
        return rootFreq * Math.pow(2, (mode[index] + 12 * octaves) / 12);
    }

    // Small deterministic random so a theme's melody repeats instead of wandering forever.
    function seeded(seed) {
        let s = seed >>> 0;
        return () => {
            s = (s + 0x6D2B79F5) >>> 0;
            let t = s;
            t = Math.imul(t ^ (t >>> 15), t | 1);
            t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    const MELEE_WORDS = /slash|swing|stab|punch|claw|thrust|cut|smash|swipe|blade|sword|counter|knuckle|axe|cleave/;
    const BOOM_WORDS = /explo|blast|mine|nova|burst|shockwave|slam|meteor|bomb|breaker|crash|fist|ground|inferno|sun|purple/;
    const ZAP_WORDS = /beam|ray|lightning|thunder|bolt|laser|bararaq|zap|spark/;
    const MAGIC_WORDS = /ice|fire|flame|orb|magic|arcane|holy|light|acid|curse|void|gravity|rune|spell|star|blue|red|wind|tornado|frost|note|siphon|ritual|heal|divine/;

    const Sound = {
        ctx: null,
        master: null,
        sfxBus: null,
        musicBus: null,
        noiseBuffer: null,
        voices: 0,
        maxVoices: 28,
        lastPlayed: new Map(),
        boundGame: null,
        unbind: [],
        music: { name: null, theme: null, step: 0, nextTime: 0, timer: null, melody: null, ducked: false },
        wantedTheme: null,

        // ---------------------------------------------------------- setup
        available() {
            return !!AudioCtor;
        },

        ensureContext() {
            if (this.ctx || !AudioCtor) return this.ctx;
            try {
                this.ctx = new AudioCtor();
            } catch (error) {
                this.ctx = null;
                return null;
            }
            const ctx = this.ctx;
            this.master = ctx.createGain();
            this.sfxBus = ctx.createGain();
            this.musicBus = ctx.createGain();
            const compressor = ctx.createDynamicsCompressor();
            compressor.threshold.value = -14;
            compressor.ratio.value = 4;
            this.sfxBus.connect(this.master);
            this.musicBus.connect(this.master);
            this.master.connect(compressor);
            compressor.connect(ctx.destination);
            const length = Math.floor(ctx.sampleRate * 1);
            this.noiseBuffer = ctx.createBuffer(1, length, ctx.sampleRate);
            const data = this.noiseBuffer.getChannelData(0);
            for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
            this.applyVolumes();
            return ctx;
        },

        // Browsers only allow audio after a user gesture; the first click or key unlocks it.
        unlock() {
            const ctx = this.ensureContext();
            if (!ctx) return;
            const startMusic = () => {
                if (this.wantedTheme && this.music.name !== this.wantedTheme) this.playMusic(this.wantedTheme);
            };
            if (ctx.state === 'suspended') ctx.resume().then(startMusic).catch(() => {});
            else startMusic();
        },

        ready() {
            return !!(this.ctx && this.ctx.state === 'running');
        },

        applyVolumes() {
            if (!this.ctx) return;
            const settings = root.Settings;
            const get = (key, fallback) => (settings ? settings.get(key) : fallback);
            const muted = !!get('muted', false);
            const now = this.ctx.currentTime;
            this.master.gain.setTargetAtTime(muted ? 0 : Math.max(0, get('masterVolume', 0.8)), now, 0.03);
            this.sfxBus.gain.setTargetAtTime(Math.max(0, get('sfxVolume', 0.8)), now, 0.03);
            const music = Math.max(0, get('musicVolume', 0.45)) * (this.music.ducked ? 0.35 : 1);
            this.musicBus.gain.setTargetAtTime(music * 0.55, now, 0.05);
        },

        // ---------------------------------------------------------- voices
        tone({ type = 'sine', freq = 440, freqEnd = null, dur = 0.12, gain = 0.2, attack = 0.005, delay = 0, bus = null, filter = null }) {
            const ctx = this.ctx;
            if (!ctx || this.voices >= this.maxVoices) return;
            const start = ctx.currentTime + delay;
            const osc = ctx.createOscillator();
            const amp = ctx.createGain();
            osc.type = type;
            osc.frequency.setValueAtTime(Math.max(20, freq), start);
            if (freqEnd) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), start + dur);
            amp.gain.setValueAtTime(0.0001, start);
            amp.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), start + attack);
            amp.gain.exponentialRampToValueAtTime(0.0001, start + dur);
            let node = osc;
            if (filter) {
                const biquad = ctx.createBiquadFilter();
                biquad.type = filter.type || 'lowpass';
                biquad.frequency.setValueAtTime(filter.freq || 1200, start);
                if (filter.freqEnd) biquad.frequency.exponentialRampToValueAtTime(filter.freqEnd, start + dur);
                biquad.Q.value = filter.q || 0.8;
                node.connect(biquad);
                node = biquad;
            }
            node.connect(amp);
            amp.connect(bus || this.sfxBus);
            this.voices += 1;
            osc.onended = () => { this.voices = Math.max(0, this.voices - 1); };
            osc.start(start);
            osc.stop(start + dur + 0.05);
        },

        noise({ dur = 0.15, gain = 0.2, attack = 0.004, delay = 0, type = 'bandpass', freq = 1200, freqEnd = null, q = 0.9, bus = null }) {
            const ctx = this.ctx;
            if (!ctx || !this.noiseBuffer || this.voices >= this.maxVoices) return;
            const start = ctx.currentTime + delay;
            const src = ctx.createBufferSource();
            src.buffer = this.noiseBuffer;
            src.loop = true;
            const filter = ctx.createBiquadFilter();
            filter.type = type;
            filter.frequency.setValueAtTime(freq, start);
            if (freqEnd) filter.frequency.exponentialRampToValueAtTime(freqEnd, start + dur);
            filter.Q.value = q;
            const amp = ctx.createGain();
            amp.gain.setValueAtTime(0.0001, start);
            amp.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), start + attack);
            amp.gain.exponentialRampToValueAtTime(0.0001, start + dur);
            src.connect(filter);
            filter.connect(amp);
            amp.connect(bus || this.sfxBus);
            this.voices += 1;
            src.onended = () => { this.voices = Math.max(0, this.voices - 1); };
            src.start(start, Math.random() * 0.5);
            src.stop(start + dur + 0.05);
        },

        // ---------------------------------------------------------- effects
        SFX: {
            hit: s => {
                s.noise({ dur: 0.09, gain: 0.32, type: 'bandpass', freq: 1900, freqEnd: 700, q: 1.2 });
                s.tone({ type: 'square', freq: 240, freqEnd: 110, dur: 0.07, gain: 0.09 });
            },
            heavy: s => {
                s.noise({ dur: 0.22, gain: 0.42, type: 'lowpass', freq: 1600, freqEnd: 180, q: 0.7 });
                s.tone({ type: 'sine', freq: 150, freqEnd: 42, dur: 0.28, gain: 0.5 });
                s.tone({ type: 'sawtooth', freq: 95, freqEnd: 55, dur: 0.16, gain: 0.08 });
            },
            sizzle: s => s.noise({ dur: 0.12, gain: 0.12, type: 'highpass', freq: 2600, q: 0.6 }),
            tick: s => s.tone({ type: 'square', freq: 180, freqEnd: 150, dur: 0.06, gain: 0.06 }),
            block: s => {
                s.tone({ type: 'triangle', freq: 1250, freqEnd: 900, dur: 0.09, gain: 0.16 });
                s.noise({ dur: 0.05, gain: 0.14, type: 'highpass', freq: 3500 });
            },
            adapt: s => {
                s.tone({ type: 'sine', freq: 520, freqEnd: 780, dur: 0.22, gain: 0.12 });
                s.tone({ type: 'sine', freq: 780, freqEnd: 1040, dur: 0.22, gain: 0.08, delay: 0.06 });
            },
            dodge: s => s.noise({ dur: 0.2, gain: 0.16, type: 'bandpass', freq: 500, freqEnd: 2600, q: 1.6 }),
            heal: s => {
                [523.25, 659.25, 783.99].forEach((f, i) => s.tone({ type: 'sine', freq: f, dur: 0.16, gain: 0.07, delay: i * 0.055 }));
            },
            jump: s => s.tone({ type: 'square', freq: 260, freqEnd: 540, dur: 0.09, gain: 0.05, filter: { type: 'lowpass', freq: 1800 } }),
            land: s => {
                s.noise({ dur: 0.09, gain: 0.1, type: 'lowpass', freq: 500 });
                s.tone({ type: 'sine', freq: 95, freqEnd: 50, dur: 0.09, gain: 0.12 });
            },
            shoot: s => s.tone({ type: 'square', freq: 900, freqEnd: 380, dur: 0.08, gain: 0.07, filter: { type: 'lowpass', freq: 2400 } }),
            swing: s => s.noise({ dur: 0.12, gain: 0.16, type: 'bandpass', freq: 1100, freqEnd: 320, q: 1.4 }),
            magic: s => {
                s.tone({ type: 'sine', freq: 640, freqEnd: 1300, dur: 0.14, gain: 0.08 });
                s.tone({ type: 'triangle', freq: 960, freqEnd: 1900, dur: 0.12, gain: 0.04, delay: 0.02 });
            },
            zap: s => {
                s.tone({ type: 'sawtooth', freq: 1400, freqEnd: 180, dur: 0.18, gain: 0.07, filter: { type: 'bandpass', freq: 1600, q: 2 } });
                s.noise({ dur: 0.14, gain: 0.1, type: 'highpass', freq: 3000 });
            },
            boom: s => {
                s.noise({ dur: 0.5, gain: 0.38, type: 'lowpass', freq: 1100, freqEnd: 90, q: 0.6 });
                s.tone({ type: 'sine', freq: 90, freqEnd: 30, dur: 0.45, gain: 0.45 });
            },
            wind: s => s.noise({ dur: 0.9, gain: 0.16, attack: 0.25, type: 'bandpass', freq: 300, freqEnd: 1200, q: 0.7 }),
            rumble: s => s.noise({ dur: 0.5, gain: 0.14, attack: 0.08, type: 'lowpass', freq: 260, freqEnd: 120, q: 0.5 }),
            pickup: s => {
                s.tone({ type: 'sine', freq: 784, freqEnd: 1175, dur: 0.12, gain: 0.1 });
                s.tone({ type: 'triangle', freq: 1568, dur: 0.18, gain: 0.05, delay: 0.07 });
            },
            ultimate: s => {
                s.tone({ type: 'sawtooth', freq: 110, freqEnd: 880, dur: 0.55, gain: 0.12, filter: { type: 'lowpass', freq: 600, freqEnd: 5000 } });
                s.noise({ dur: 0.6, gain: 0.2, attack: 0.3, type: 'bandpass', freq: 400, freqEnd: 3200, q: 0.8 });
                [220, 277.18, 329.63].forEach(f => s.tone({ type: 'square', freq: f, dur: 0.35, gain: 0.05, delay: 0.5, filter: { type: 'lowpass', freq: 2200 } }));
            },
            command: s => s.tone({ type: 'triangle', freq: 660, freqEnd: 990, dur: 0.15, gain: 0.08 }),
            stock: s => {
                s.noise({ dur: 0.45, gain: 0.32, type: 'lowpass', freq: 1400, freqEnd: 120 });
                s.tone({ type: 'sine', freq: 330, freqEnd: 110, dur: 0.4, gain: 0.16 });
            },
            ko: s => {
                s.noise({ dur: 1.1, gain: 0.45, type: 'lowpass', freq: 1800, freqEnd: 60, q: 0.5 });
                s.tone({ type: 'sine', freq: 120, freqEnd: 28, dur: 1, gain: 0.55 });
                s.tone({ type: 'sawtooth', freq: 440, freqEnd: 110, dur: 0.8, gain: 0.08, filter: { type: 'lowpass', freq: 1600 } });
            },
            round: s => [261.63, 329.63, 392].forEach((f, i) => s.tone({ type: 'triangle', freq: f, dur: 0.4, gain: 0.07, delay: i * 0.04 })),
            count: s => s.tone({ type: 'square', freq: 440, dur: 0.16, gain: 0.08, filter: { type: 'lowpass', freq: 2000 } }),
            fight: s => {
                s.tone({ type: 'square', freq: 880, dur: 0.38, gain: 0.08, filter: { type: 'lowpass', freq: 3000 } });
                s.tone({ type: 'square', freq: 1318.5, dur: 0.38, gain: 0.05, filter: { type: 'lowpass', freq: 3000 } });
                s.noise({ dur: 0.3, gain: 0.12, type: 'highpass', freq: 2000 });
            },
            victory: s => [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => s.tone({ type: 'triangle', freq: f, dur: 0.3, gain: 0.08, delay: i * 0.12 })),
            defeat: s => [392, 349.23, 293.66, 220].forEach((f, i) => s.tone({ type: 'triangle', freq: f, dur: 0.36, gain: 0.08, delay: i * 0.17 })),
            stamp: s => {
                s.tone({ type: 'sine', freq: 170, freqEnd: 50, dur: 0.17, gain: 0.42 });
                s.noise({ dur: 0.08, gain: 0.26, type: 'lowpass', freq: 2400, freqEnd: 500 });
            },
            star: s => {
                s.tone({ type: 'sine', freq: 1046.5, freqEnd: 1568, dur: 0.16, gain: 0.08 });
                s.tone({ type: 'triangle', freq: 2093, dur: 0.24, gain: 0.03, delay: 0.05 });
            },
            ui: s => s.tone({ type: 'triangle', freq: 700, freqEnd: 820, dur: 0.05, gain: 0.05 }),
            back: s => s.tone({ type: 'triangle', freq: 520, freqEnd: 420, dur: 0.06, gain: 0.05 })
        },

        // Minimum gap between two plays of the same sound, so a flurry of hits doesn't turn into noise.
        THROTTLE: { hit: 0.05, heavy: 0.08, shoot: 0.045, swing: 0.05, magic: 0.05, zap: 0.06, boom: 0.09, heal: 0.4, land: 0.12, jump: 0.08, block: 0.09, sizzle: 0.25, tick: 0.25, pickup: 0.06, ui: 0.03 },

        play(name) {
            if (!this.ready()) return;
            const sfx = this.SFX[name];
            if (!sfx) return;
            const now = this.ctx.currentTime;
            const gap = this.THROTTLE[name] || 0.03;
            const last = this.lastPlayed.get(name);
            if (last !== undefined && now - last < gap) return;
            this.lastPlayed.set(name, now);
            try {
                sfx(this);
            } catch (error) {
                // A failed sound must never break the game.
            }
        },

        projectileSound(proj) {
            if (!proj || proj.owner === 'effect') return null;
            const type = String(proj.type || '');
            if (proj.owner === 'hazard') return null;
            if (typeof Game !== 'undefined' && Game.MELEE_TYPES && Game.MELEE_TYPES.has(type)) return 'swing';
            if (BOOM_WORDS.test(type)) return 'boom';
            if (ZAP_WORDS.test(type)) return 'zap';
            if (MELEE_WORDS.test(type) && !(Math.abs(proj.vx || 0) > 6)) return 'swing';
            if (MAGIC_WORDS.test(type)) return 'magic';
            return 'shoot';
        },

        // ---------------------------------------------------------- game binding
        bindGame(game) {
            this.unbindGame();
            if (!game || !game.events) return;
            this.boundGame = game;
            const on = (name, handler) => this.unbind.push(game.events.on(name, handler));
            on('damaged', ({ amount, type }) => {
                if (type === 'sudden_death') this.play('tick');
                else if ((type === 'map_hazard' || type === 'hazard_line') && amount <= 4) this.play('sizzle');
                else this.play(amount >= 18 ? 'heavy' : 'hit');
            });
            on('blocked', ({ adapted, type }) => {
                if (type !== 'sudden_death') this.play(adapted ? 'adapt' : 'block');
            });
            on('dodged', () => this.play('dodge'));
            on('healed', ({ amount }) => { if (amount >= 3) this.play('heal'); });
            on('jump', () => this.play('jump'));
            on('land', () => this.play('land'));
            on('projectile', ({ projectile }) => {
                const name = this.projectileSound(projectile);
                if (name) this.play(name);
            });
            on('ultimate', ({ spent }) => this.play(spent ? 'ultimate' : 'command'));
            on('pickup', () => this.play('pickup'));
            on('hazard', ({ kind }) => this.play(kind === 'wind' ? 'wind' : (kind === 'bolt' ? 'zap' : 'rumble')));
            on('tag', () => this.play('command'));
            on('stockLost', () => this.play('stock'));
            on('trainingKO', () => this.play('stock'));
            on('ko', () => this.play('ko'));
            on('countdown', ({ stage }) => this.play(stage === 'round' ? 'round' : 'count'));
            on('fight', () => this.play('fight'));
            on('paused', () => this.setDucked(true));
            on('resumed', () => this.setDucked(false));
            on('roundOver', ({ winnerTag }) => {
                this.setDucked(false);
                this.play(winnerTag === 'p2' && game.p2IsNPC ? 'defeat' : 'victory');
                this.playMusic('menu');
            });
            on('destroyed', () => {
                this.setDucked(false);
                this.unbindGame();
            });
            this.playMusic(game.trainingMode ? 'training' : game.mapName);
        },

        unbindGame() {
            this.unbind.forEach(off => off());
            this.unbind = [];
            this.boundGame = null;
        },

        setDucked(ducked) {
            this.music.ducked = !!ducked;
            this.applyVolumes();
        },

        // ---------------------------------------------------------- music
        playMusic(name) {
            const themeName = THEMES[name] ? name : 'Central Arena';
            this.wantedTheme = themeName;
            if (!this.ready()) return;
            if (this.music.name === themeName && this.music.timer) return;
            this.stopMusic(true);
            const theme = THEMES[themeName];
            const random = seeded(themeName.length * 977 + Math.round(theme.bpm * 13));
            // A two-bar melody per theme, generated once and repeated (with rests).
            const melody = Array.from({ length: 32 }, (_, i) => (i % 2 === 0 && random() < theme.lead ? Math.floor(random() * 8) : null));
            this.music = Object.assign(this.music, {
                name: themeName,
                theme,
                step: 0,
                nextTime: this.ctx.currentTime + 0.08,
                melody
            });
            this.music.timer = root.setInterval(() => this.scheduleMusic(), 25);
            this.scheduleMusic();
        },

        stopMusic(keepWanted = false) {
            if (this.music.timer) root.clearInterval(this.music.timer);
            this.music.timer = null;
            this.music.name = null;
            if (!keepWanted) this.wantedTheme = null;
        },

        scheduleMusic() {
            const ctx = this.ctx;
            const music = this.music;
            if (!ctx || !music.theme) return;
            if (ctx.state !== 'running') return;
            const theme = music.theme;
            const sixteenth = 60 / theme.bpm / 4;
            // Fell far behind (tab was hidden): restart the clock instead of bursting notes.
            if (music.nextTime < ctx.currentTime - 0.25) music.nextTime = ctx.currentTime + 0.05;
            while (music.nextTime < ctx.currentTime + 0.14) {
                this.playMusicStep(theme, music.step, music.nextTime - ctx.currentTime, sixteenth);
                music.step = (music.step + 1) % 64;
                music.nextTime += sixteenth;
            }
        },

        playMusicStep(theme, step, delay, sixteenth) {
            const bus = this.musicBus;
            const inBar = step % 16;
            const bar = Math.floor(step / 16) % theme.chords.length;
            const chordRoot = theme.chords[bar];
            const at = Math.max(0, delay);

            if (theme.kick[inBar] === 'x') this.tone({ type: 'sine', freq: 150, freqEnd: 45, dur: 0.14, gain: 0.5, delay: at, bus });
            if (theme.snare[inBar % theme.snare.length] === 'x' && theme.snare.length === 16) {
                this.noise({ dur: 0.12, gain: 0.16, type: 'highpass', freq: 1500, delay: at, bus });
                this.tone({ type: 'triangle', freq: 200, freqEnd: 150, dur: 0.08, gain: 0.08, delay: at, bus });
            }
            if (theme.hat[inBar] === 'x') this.noise({ dur: 0.035, gain: 0.05, type: 'highpass', freq: 7000, delay: at, bus });

            // Bass on the chord root: downbeats plus a pickup into the next beat.
            if (inBar % 4 === 0 || inBar === 14) {
                this.tone({ type: 'sawtooth', freq: noteFreq(theme.root, theme.mode, chordRoot, -1), dur: sixteenth * 1.8, gain: 0.16, delay: at, bus, filter: { type: 'lowpass', freq: 420 + theme.bright * 300 } });
            }
            // Arpeggio through the chord.
            if (inBar % 2 === 0) {
                const arpDegree = chordRoot + theme.arp[(inBar / 2) % theme.arp.length];
                this.tone({ type: theme.wave, freq: noteFreq(theme.root, theme.mode, arpDegree, 1), dur: sixteenth * 1.4, gain: 0.035, delay: at, bus, filter: { type: 'lowpass', freq: 1400 + theme.bright * 1800 } });
            }
            // Pad: the chord's third and fifth held for the bar.
            if (inBar === 0) {
                [2, 4].forEach(offset => this.tone({ type: 'triangle', freq: noteFreq(theme.root, theme.mode, chordRoot + offset, 1), dur: sixteenth * 15, gain: 0.025, attack: 0.2, delay: at, bus }));
            }
            const melodyNote = this.music.melody ? this.music.melody[step % 32] : null;
            if (melodyNote !== null && melodyNote !== undefined && step >= 32) {
                this.tone({ type: 'triangle', freq: noteFreq(theme.root, theme.mode, chordRoot + melodyNote, 2), dur: sixteenth * 2.4, gain: 0.03, delay: at, bus });
            }
        }
    };

    if (typeof root.addEventListener === 'function') {
        const unlock = () => Sound.unlock();
        root.addEventListener('pointerdown', unlock, { passive: true });
        root.addEventListener('keydown', unlock);
    }
    if (root.Settings && root.Settings.onChange) {
        root.Settings.onChange(key => {
            if (['masterVolume', 'musicVolume', 'sfxVolume', 'muted'].includes(key)) Sound.applyVolumes();
        });
    }

    Sound.THEMES = THEMES;
    root.Sound = Sound;
})(typeof window !== 'undefined' ? window : globalThis);
