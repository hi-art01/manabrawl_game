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
        queue: [],
        loading: 0,

        image(src) {
            if (!src) return null;
            let img = this.cache.get(src);
            if (!img) {
                if (typeof root.Image === 'function') {
                    img = new root.Image();
                    img.decoding = 'async';
                    img.assetReady = new Promise(resolve => {
                        this.queue.push({ src, img, resolve });
                    });
                } else {
                    img = { src, complete: false, naturalWidth: 0 };
                }
                this.cache.set(src, img);
                this.loadQueued();
            }
            return img;
        },

        loadQueued() {
            while (this.loading < 6 && this.queue.length) {
                const { src, img, resolve } = this.queue.shift();
                this.loading++;
                this.loadImage(src, img).finally(() => {
                    this.loading--;
                    resolve(img);
                    this.loadQueued();
                });
            }
        },

        async loadImage(src, img) {
            for (let attempt = 0; attempt < 7; attempt++) {
                let objectUrl;
                try {
                    const url = new URL(src, root.location.href);
                    if (attempt) url.searchParams.set('retry', Date.now() + '-' + attempt);
                    if (['http:', 'https:'].includes(url.protocol)) {
                        const response = await root.fetch(url, { signal: AbortSignal.timeout(15000) });
                        if (!response.ok) throw new Error('Image request failed');
                        objectUrl = URL.createObjectURL(await response.blob());
                        img.src = objectUrl;
                    } else {
                        img.src = url.href;
                    }
                    await img.decode();
                    return;
                } catch (error) {
                    if (objectUrl) URL.revokeObjectURL(objectUrl);
                    if (attempt < 6) await new Promise(resolve => root.setTimeout(resolve, 150 * (attempt + 1)));
                }
            }
            img.removeAttribute('src');
        },

        bindPortrait(element) {
            const src = element.dataset.sprite;
            if (!src) return;
            element.removeAttribute('src');
            const image = this.image(src);
            image.assetReady.then(() => {
                if (element.dataset.sprite === src && this.isReady(image)) element.src = image.src;
            });
        },

        observePortraits(document) {
            const selector = 'img[data-sprite]';
            const bind = element => {
                if (element.matches?.(selector)) this.bindPortrait(element);
                element.querySelectorAll?.(selector).forEach(img => this.bindPortrait(img));
            };
            new root.MutationObserver(records => {
                for (const record of records) {
                    if (record.type === 'attributes') bind(record.target);
                    else record.addedNodes.forEach(bind);
                }
            }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-sprite'] });
            bind(document.documentElement);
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
            return Promise.all(unique.map(async src => {
                const img = this.image(src);
                await img.assetReady;
                finishOne();
                return img;
            }));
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
    if (root.document && root.MutationObserver) Assets.observePortraits(root.document);
})(typeof window !== 'undefined' ? window : globalThis);
