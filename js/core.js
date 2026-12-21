// Shared infrastructure used by every other script: a tiny event bus, the image
// registry (one cached Image per file, with preloading) and persisted settings.
(function (root) {
    class EventBus {
        constructor() {
            this.handlers = new Map();
        }

        on(name, handler) {
            if (!this.handlers.has(name)) this.handlers.set(name, new Set());
            this.handlers.get(name).add(handler);
            return () => this.off(name, handler);
        }

        off(name, handler) {
            const set = this.handlers.get(name);
            if (set) set.delete(handler);
        }

        emit(name, data) {
            const set = this.handlers.get(name);
            if (!set || set.size === 0) return;
            [...set].forEach(handler => {
                try {
                    handler(data);
                } catch (error) {
                    // A broken listener (audio, effects) must never stop the game loop.
                    console.error(`[events] "${name}" listener failed`, error);
                }
            });
        }

        clear() {
            this.handlers.clear();
        }
    }

    const Assets = {
        cache: new Map(),

        image(src) {
            if (!src) return null;
            let img = this.cache.get(src);
            if (!img) {
                if (typeof root.Image === 'function') {
                    img = new root.Image();
                    img.decoding = 'async';
                    img.src = src;
                } else {
                    img = { src, complete: false, naturalWidth: 0 };
                }
                this.cache.set(src, img);
            }
            return img;
        },

        isReady(img) {
            return !!(img && img.complete && img.naturalWidth > 0);
        },

        preload(sources, onProgress) {
            const unique = [...new Set((sources || []).filter(Boolean))];
            let done = 0;
            const finishOne = () => {
                done += 1;
                if (onProgress) onProgress(done, unique.length);
            };
            return Promise.all(unique.map(src => new Promise(resolve => {
                const img = this.image(src);
                if (!img.addEventListener || img.complete) {
                    finishOne();
                    resolve(img);
                    return;
                }
                const settle = () => {
                    finishOne();
                    resolve(img);
                };
                img.addEventListener('load', settle, { once: true });
                img.addEventListener('error', settle, { once: true });
            })));
        }
    };

    const SETTINGS_KEY = 'manaBrawlSettings';
    const DEFAULT_SETTINGS = {
        screenShake: 1,
        damageNumbers: true,
        effectsQuality: 'high',
        masterVolume: 0.8,
        musicVolume: 0.45,
        sfxVolume: 0.8,
        muted: false,
        showCooldowns: true,
        countdown: true
    };

    const Settings = {
        defaults: DEFAULT_SETTINGS,
        values: { ...DEFAULT_SETTINGS },
        listeners: new Set(),

        load() {
            try {
                const saved = JSON.parse(root.localStorage.getItem(SETTINGS_KEY) || '{}');
                Object.keys(DEFAULT_SETTINGS).forEach(key => {
                    if (typeof saved[key] === typeof DEFAULT_SETTINGS[key]) this.values[key] = saved[key];
                });
            } catch (error) {
                // No storage (private mode, file://): keep defaults for this session.
            }
            return this.values;
        },

        save() {
            try {
                root.localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.values));
            } catch (error) {
                // Settings still apply for the current session.
            }
        },

        get(key) {
            return this.values[key];
        },

        set(key, value) {
            if (!(key in DEFAULT_SETTINGS)) return;
            if (typeof value !== typeof DEFAULT_SETTINGS[key]) return;
            if (this.values[key] === value) return;
            this.values[key] = value;
            this.save();
            this.listeners.forEach(listener => listener(key, value));
        },

        reset() {
            Object.keys(DEFAULT_SETTINGS).forEach(key => this.set(key, DEFAULT_SETTINGS[key]));
        },

        onChange(listener) {
            this.listeners.add(listener);
            return () => this.listeners.delete(listener);
        }
    };

    Settings.load();

    root.EventBus = EventBus;
    root.Assets = Assets;
    root.Settings = Settings;
})(typeof window !== 'undefined' ? window : globalThis);
