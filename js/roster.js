// The fighter roster as data: one entry per character with its display name, sprite,
// select-screen role/stats and ability text. The menus, the character grid, sprite
// loading and preloading all read from here. Loads before the character scripts, so
// classes are looked up lazily with resolve().
(function (root) {
    const entries = [];
    const byKey = new Map();
    const extraSprites = new Set();

    const DEFAULT_META = {
        role: 'Specialist',
        difficulty: 'Medium',
        stats: { hp: 3, mana: 3, speed: 3, range: 3, damage: 4, scaling: 4 }
    };

    function register(entry) {
        if (!entry || !entry.key) throw new Error('Roster entries need a key');
        const normalized = {
            key: entry.key,
            name: entry.name || entry.key,
            sprite: entry.sprite || `imges/${entry.key.toLowerCase()}.png`,
            resolve: entry.resolve || null,
            crossover: !!entry.crossover,
            role: entry.role || null,
            difficulty: entry.difficulty || null,
            stats: entry.stats || null,
            costs: entry.costs || null,
            info: entry.info || null
        };
        const index = entries.findIndex(existing => existing.key === entry.key);
        if (index >= 0) entries[index] = normalized;
        else entries.push(normalized);
        byKey.set(entry.key, normalized);
        return normalized;
    }

    const Roster = {
        register,

        // Images that aren't a fighter's main sprite (summons, djinn forms, cards) but should preload too.
        addSprites(paths) {
            (paths || []).forEach(path => { if (path) extraSprites.add(path); });
        },

        get(key) {
            return byKey.get(key) || null;
        },

        has(key) {
            return byKey.has(key);
        },

        keys(options = {}) {
            return entries
                .filter(entry => options.includeCrossover !== false || !entry.crossover)
                .map(entry => entry.key);
        },

        displayName(key) {
            const entry = byKey.get(key);
            return entry ? entry.name : String(key || '');
        },

        spritePath(key) {
            const entry = byKey.get(key);
            return entry ? entry.sprite : `imges/${String(key || '').toLowerCase()}.png`;
        },

        classFor(key) {
            const entry = byKey.get(key);
            if (!entry || !entry.resolve) return null;
            try {
                const fighter = entry.resolve();
                if (fighter) fighter.spriteKey = entry.key;
                return fighter || null;
            } catch (error) {
                return null;
            }
        },

        info(key) {
            const entry = byKey.get(key);
            return entry ? entry.info : null;
        },

        meta(key) {
            const entry = byKey.get(key);
            return {
                role: (entry && entry.role) || DEFAULT_META.role,
                difficulty: (entry && entry.difficulty) || DEFAULT_META.difficulty,
                stats: { ...DEFAULT_META.stats, ...((entry && entry.stats) || {}) }
            };
        },

        ultimate(key) {
            return (root.UltimateDescriptions && root.UltimateDescriptions[key]) || null;
        },

        isCrossover(key) {
            const entry = byKey.get(key);
            return !!(entry && entry.crossover);
        },

        allSpritePaths() {
            return [...new Set([...entries.map(entry => entry.sprite), ...extraSprites])];
        }
    };

    root.Roster = Roster;

    // ------------------------------------------------------------------
    // Base roster (the crossover pack in js/characters/anime_roster.js registers its own).
    // ------------------------------------------------------------------
    [
        {
            key: 'Priest', resolve: () => Priest, sprite: 'imges/priest.png', costs: [40, 20],
            role: 'Support', difficulty: 'Max', stats: { hp: 3, mana: 4, speed: 2, range: 4, damage: 2, scaling: 3 },
            info: { passive: 'Passive: Regenerate Mana over time.', a1: 'Heal (Cost: 40)', a2: 'Light Beam (Cost: 20)' }
        },
        {
            key: 'Devil', resolve: () => Devil, sprite: 'imges/devil.png', costs: [0, 50],
            role: 'Brawler', difficulty: 'Medium', stats: { hp: 3, mana: 2, speed: 3, range: 2, damage: 4, scaling: 3 },
            info: { passive: 'Passive: Gain Mana by dealing damage.', a1: 'Shadow Claw (Cost: 0, Low Dmg)', a2: 'Dark Pact (Cost: 50, +Dmg, -HP)' }
        },
        {
            key: 'Fighter', resolve: () => Fighter, sprite: 'imges/fighter.png', costs: [0, 30],
            role: 'Shooter', difficulty: 'Easy', stats: { hp: 3, mana: 3, speed: 3, range: 4, damage: 3, scaling: 3 },
            info: { passive: 'Passive: 3 hits load Special Ammo (Mana Steal).', a1: 'Shoot (Fast Bullet)', a2: 'Rapid Fire (Cost: 30, 3-shot burst)' }
        },
        {
            key: 'Mage', resolve: () => Mage, sprite: 'imges/mage.png', costs: [10, 50],
            role: 'Burst Mage', difficulty: 'Hard', stats: { hp: 2, mana: 5, speed: 2, range: 5, damage: 5, scaling: 4 },
            info: { passive: 'Passive: High Max Mana, No Regen.', a1: 'Ice Shard (Cost: 10)', a2: 'Thunder (Cost: 50, Large AoE)' }
        },
        {
            key: 'Barbarian', resolve: () => Barbarian, sprite: 'imges/barbarian.png', costs: [0, 50],
            role: 'Tank', difficulty: 'Easy', stats: { hp: 5, mana: 2, speed: 1, range: 2, damage: 4, scaling: 2 },
            info: { passive: 'Passive: Huge HP, Slow Speed.', a1: 'Heavy Swing (Builder)', a2: 'Rage (Cost: 50, 70% Dmg Reduc)' }
        },
        {
            key: 'Spearman', resolve: () => Spearman, sprite: 'imges/Spearman.png', costs: [0, 40],
            role: 'Poke', difficulty: 'Medium', stats: { hp: 3, mana: 3, speed: 3, range: 4, damage: 5, scaling: 2 },
            info: { passive: 'Passive: Long Range.', a1: 'Thrust / Retrieve (Cost: 0)', a2: 'Throw Spear (Cost: 40, MASSIVE DMG)' }
        },
        {
            key: 'Necromancer', resolve: () => Necromancer, sprite: 'imges/necromancer.png', costs: [20, 60],
            role: 'Summoner', difficulty: 'Medium', stats: { hp: 3, mana: 4, speed: 2, range: 4, damage: 3, scaling: 5 },
            info: { passive: 'Passive: Refund Mana on minion death.', a1: 'Summon Skeleton (Melee)', a2: 'Summon Dragon (Ranged)' }
        },
        {
            key: 'Assassin', resolve: () => Assassin, sprite: 'imges/assassin.png', costs: [0, 40],
            role: 'Assassin', difficulty: 'Hard', stats: { hp: 2, mana: 3, speed: 5, range: 1, damage: 5, scaling: 2 },
            info: { passive: 'Passive: Super Fast Speed.', a1: 'Stab (High Dmg, Short Range)', a2: 'Vanish (Brief Immunity + Stealth, Cooldown)' }
        },
        {
            key: 'Trapper', resolve: () => Trapper, sprite: 'imges/traper.png', costs: [20, 0],
            role: 'Setup', difficulty: 'Hard', stats: { hp: 3, mana: 4, speed: 3, range: 3, damage: 3, scaling: 4 },
            info: { passive: 'Passive: Regenerate Mana slowly.', a1: 'Place Trap (Cost: 20)', a2: 'Detonate All (Cost: 0, blasts every trap)' }
        },
        {
            key: 'Broker', resolve: () => Broker, sprite: 'imges/broker.png', costs: [20, 10],
            role: 'Scaler', difficulty: 'Hard', stats: { hp: 3, mana: 4, speed: 3, range: 3, damage: 3, scaling: 5 },
            info: { passive: 'Passive: Gain mana over time. Refine levels are permanent.', a1: 'Refine (Permanent Level Up, costs all Mana, min 20)', a2: 'Transaction (Shoot/Swipe, damage scales hard with Level)' }
        },
        {
            key: 'Gambler', resolve: () => Gambler, sprite: 'imges/gambler.png', costs: [30, 10],
            role: 'Chaos', difficulty: 'Hard', stats: { hp: 3, mana: 3, speed: 3, range: 3, damage: 4, scaling: 5 },
            info: { passive: 'Jackpot moves shown above head.', a1: 'Jackpot (Rand Class 10s / Uses moves if active)', a2: 'Gamble (Heal roll or Rand Mana)' }
        },
        {
            key: 'Sniper', resolve: () => Sniper, sprite: 'imges/sniper.png', costs: [100, 15],
            role: 'Marksman', difficulty: 'Hard', stats: { hp: 1, mana: 5, speed: 4, range: 5, damage: 5, scaling: 2 },
            info: { passive: 'Passive: Rapid Mana Regen. Low HP.', a1: 'Snipe (Full Mana only; 1/3 crit: executes below 35% HP, otherwise 40% of max HP)', a2: 'Dash (Cost: 15, Quick burst)' }
        },
        {
            key: 'Alchemist', resolve: () => Alchemist, sprite: 'imges/alchemist.png', costs: [50, 20],
            role: 'Engineer', difficulty: 'Medium', stats: { hp: 3, mana: 4, speed: 2, range: 4, damage: 3, scaling: 4 },
            info: { passive: 'Passive: Regenerate Mana over time.', a1: 'Summon Turret (Cost: 50, Auto-Aims)', a2: 'Acid Blast (Cost: 20)' }
        },
        {
            key: 'Guardian', resolve: () => Guardian, sprite: 'imges/guardian.png', costs: [0, 30],
            role: 'Defender', difficulty: 'Medium', stats: { hp: 5, mana: 3, speed: 2, range: 2, damage: 3, scaling: 3 },
            info: { passive: 'Passive: High HP, Block reduces damage by 90% and grants mana.', a1: 'Shield Block (Hold to block and gain mana)', a2: 'Ghost Dash (Cost: 30, Teleport & Smash)' }
        },
        {
            key: 'GravityMage', name: 'Gravity Mage', resolve: () => GravityMage, sprite: 'imges/gravity_mage.png', costs: [40, 30],
            role: 'Control', difficulty: 'Hard', stats: { hp: 3, mana: 4, speed: 2, range: 3, damage: 4, scaling: 4 },
            info: { passive: 'Passive: Gravity scales slam damage.', a1: 'Gravity Surge (Slows and sinks opponent)', a2: 'Crushing Fall (Slam into opponent for huge damage)' }
        },
        {
            key: 'Duelist', resolve: () => Duelist, sprite: 'imges/duelist.png', crossover: true, costs: [0, 0],
            role: 'Cards', difficulty: 'Hard', stats: { hp: 3, mana: 4, speed: 2, range: 4, damage: 4, scaling: 5 },
            info: { passive: 'Passive: Draw cards to build your hand (max 3). 5 Exodia pieces unleash Obliterate (55% of max HP).', a1: 'Draw/Cycle', a2: 'Play Card' }
        }
    ].forEach(register);

    Roster.addSprites([
        'imges/necmin.png', 'imges/necrdrag.png',
        'imges/dark_magician.png', 'imges/blue-eyes.png', 'imges/kuriboh.png',
        'imges/egyptian_god_slifer.png', 'imges/egyptian_god_obelisk.png', 'imges/egyptian_god_ra.png',
        'imges/apr.png', 'imges/nenblockingversionofapr.png'
    ]);
})(typeof window !== 'undefined' ? window : globalThis);
