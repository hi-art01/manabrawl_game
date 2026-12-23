// Local progression is cosmetic. It never modifies competitive fighter stats.
const Progression = {
    key: 'manaBrawlProgressionV1',
    data: { fighters: {}, earned: [], totals: {}, records: {}, daily: {}, cosmetics: {}, story: {} },
    achievements: [
        ['first-win', 'First Victory', 'Win a fight', data => (data.totals.wins || 0) >= 1],
        ['ten-wins', 'Arena Regular', 'Win 10 fights', data => (data.totals.wins || 0) >= 10],
        ['collector', 'Versatile', 'Win with 10 different fighters', data => Object.values(data.fighters).filter(f => f.wins > 0).length >= 10],
        ['combo', 'Combo Artist', 'Land a 5-hit combo', data => (data.totals.bestCombo || 0) >= 5],
        ['ultimate', 'Mana Master', 'Use 20 ultimates', data => (data.totals.ultimates || 0) >= 20],
        ['dodge', 'Untouchable', 'Perform 30 dodges', data => (data.totals.dodges || 0) >= 30],
        ['rogue', 'Relic Hunter', 'Clear 5 roguelike fights', data => (data.records.roguelike || 0) >= 5],
        ['survival', 'Last Stand', 'Survive 5 waves', data => (data.records.survival || 0) >= 5],
        ['boss', 'Boss Slayer', 'Complete Boss Rush', data => (data.records.bossrush || 0) >= 5],
        ['tournament', 'Champion', 'Win a tournament', data => (data.records.tournament || 0) >= 1],
        ['daily', 'Daily Challenger', 'Clear a daily challenge', data => Object.values(data.daily).some(value => value.completed)],
        ['rogue-clear', 'Relic King', 'Complete a Roguelike run', data => (data.records.roguelike || 0) >= 10],
        ['survival-ten', 'Unbreakable', 'Survive 10 waves', data => (data.records.survival || 0) >= 10],
        ['streak', 'Daily Devotion', 'Clear challenges 3 days in a row', data => Progression.dailyStreak(data) >= 3],
        ['story-chapter', 'Open for Business', 'Finish the first Story chapter', data => Story.signed(Story.chapters[0].bosses, data) >= Story.chapters[0].bosses.length],
        ['story-stars', 'Perfect Books', 'Earn all three stars against 10 Story bosses', data => Story.masteredCount(data) >= 10],
        ['story-clear', 'Paid in Full', 'Sign every fighter in Story Mode', data => Story.signed(undefined, data) >= Story.roster().length],
        ['secret', '???', 'A hidden achievement', data => (data.totals.flawless || 0) >= 1, 'Flawless Victory']
    ],
    load() {
        try {
            const saved = JSON.parse(localStorage.getItem(this.key) || '{}');
            for (const key of Object.keys(this.data)) {
                if (saved[key] && typeof saved[key] === 'object') this.data[key] = saved[key];
            }
        } catch {}
    },
    save() {
        try { localStorage.setItem(this.key, JSON.stringify(this.data)); } catch {}
    },
    // Days cleared in a row. Today only counts once cleared, but an unplayed today doesn't break the run.
    dailyStreak(data = this.data, today = new Date().toISOString().slice(0, 10)) {
        const cleared = new Set(Object.entries(data.daily).filter(([, record]) => record.completed).map(([key]) => key.slice(0, 10)));
        const day = new Date(today + 'T00:00:00Z');
        const key = () => day.toISOString().slice(0, 10);
        if (!cleared.has(key())) day.setUTCDate(day.getUTCDate() - 1);
        let streak = 0;
        while (cleared.has(key())) {
            streak++;
            day.setUTCDate(day.getUTCDate() - 1);
        }
        return streak;
    },
    recordRound(winner, classes, stats, humanP2) {
        for (const tag of humanP2 ? ['p1', 'p2'] : ['p1']) {
            const key = classes[tag];
            if (!Roster.has(key)) continue;
            const fighter = this.data.fighters[key] || (this.data.fighters[key] = { fights: 0, wins: 0, xp: 0 });
            const round = stats?.[tag] || {};
            const won = winner === tag;
            fighter.fights++;
            if (won) fighter.wins++;
            fighter.xp += 25 + (won ? 50 : 0) + Math.min(50, Math.floor((round.damageDealt || 0) / 4));
            const totals = this.data.totals;
            totals.fights = (totals.fights || 0) + 1;
            totals.wins = (totals.wins || 0) + Number(won);
            totals.ultimates = (totals.ultimates || 0) + (round.ultimates || 0);
            totals.dodges = (totals.dodges || 0) + (round.dodges || 0);
            totals.bestCombo = Math.max(totals.bestCombo || 0, round.bestCombo || 0);
            if (won && !(round.damageTaken > 0)) totals.flawless = (totals.flawless || 0) + 1;
        }
        return this.check();
    },
    recordMode(mode, value) {
        this.data.records[mode] = Math.max(this.data.records[mode] || 0, value);
        return this.check();
    },
    check() {
        const newlyEarned = [];
        for (const [id, name, , condition, secretName] of this.achievements) {
            if (condition(this.data) && !this.data.earned.includes(id)) {
                this.data.earned.push(id);
                newlyEarned.push(secretName || name);
            }
        }
        this.save();
        return newlyEarned;
    },
    mastery(key) {
        const fighter = this.data.fighters[key] || { xp: 0, fights: 0, wins: 0 };
        const level = 1 + Math.floor(fighter.xp / 250);
        return { ...fighter, level, title: level >= 10 ? 'Legend' : level >= 5 ? 'Expert' : level >= 3 ? 'Veteran' : 'Rookie' };
    },
    cosmeticOptions(key) {
        const record = this.mastery(key);
        const options = [['default', 'Original', null]];
        if (record.level >= 3) options.push(['gold', 'Golden', '#facc15']);
        if (record.level >= 5) options.push(['arcane', 'Arcane', '#c084fc']);
        // The Broker is never a boss, so theirs comes from finishing the campaign.
        if (key === 'Broker' ? this.data.earned.includes('story-clear') : Story.mastered(key)) options.push(['crimson', 'Crimson', '#ef4444']);
        if (this.data.earned.includes('secret')) options.push(['spectral', 'Spectral', '#67e8f9']);
        return options;
    },
    cosmeticColor(key) {
        return this.cosmeticOptions(key).find(([id]) => id === this.data.cosmetics[key])?.[2] || null;
    },
    achievementProgress(id) {
        const { totals, records, fighters, daily } = this.data;
        const criteria = {
            'first-win': [totals.wins, 1], 'ten-wins': [totals.wins, 10],
            collector: [Object.values(fighters).filter(fighter => fighter.wins > 0).length, 10],
            combo: [totals.bestCombo, 5], ultimate: [totals.ultimates, 20], dodge: [totals.dodges, 30],
            rogue: [records.roguelike, 5], survival: [records.survival, 5], boss: [records.bossrush, 5],
            'rogue-clear': [records.roguelike, 10], 'survival-ten': [records.survival, 10], streak: [this.dailyStreak(), 3],
            'story-chapter': [Story.signed(Story.chapters[0].bosses), Story.chapters[0].bosses.length],
            'story-stars': [Story.masteredCount(), 10], 'story-clear': [Story.signed(), Story.roster().length],
            tournament: [records.tournament, 1], daily: [Object.values(daily).filter(record => record.completed).length, 1]
        };
        const value = criteria[id];
        return value ? [Math.min(value[1], value[0] || 0), value[1]] : null;
    },
    init() {
        document.getElementById('mastery-search').addEventListener('input', () => this.renderMastery());
        document.getElementById('mastery-sort').addEventListener('change', () => this.renderMastery());
    },
    render() {
        const overview = document.getElementById('achievement-overview');
        overview.replaceChildren();
        const records = [
            ['Achievements', `${this.data.earned.length}/${this.achievements.length}`],
            ['Wins', this.data.totals.wins || 0],
            ['Best combo', this.data.totals.bestCombo || 0],
            ['Survival waves', this.data.records.survival || 0],
            ['Roguelike stages', this.data.records.roguelike || 0],
            ['Story stars', `${Story.starCount()}/${Story.roster().length * Story.goals.length}`]
        ];
        for (const [label, value] of records) {
            const stat = document.createElement('div');
            stat.className = 'achievement-stat';
            stat.innerHTML = `<strong>${value}</strong><span>${label}</span>`;
            overview.append(stat);
        }
        const list = document.getElementById('achievement-list');
        list.replaceChildren();
        for (const [id, name, description, , secretName] of this.achievements) {
            const earned = this.data.earned.includes(id);
            const card = document.createElement('article');
            card.className = 'mode-card achievement-card' + (earned ? ' earned' : '');
            card.innerHTML = `<strong>${earned ? '✓ ' : '○ '}${earned && secretName ? secretName : name}</strong><p>${earned && secretName ? 'Win without taking damage' : description}</p>`;
            const progress = this.achievementProgress(id);
            if (progress) {
                const meter = document.createElement('progress');
                meter.max = progress[1];
                meter.value = earned ? progress[1] : progress[0];
                meter.setAttribute('aria-label', name + ' progress');
                const caption = document.createElement('small');
                caption.textContent = `${meter.value} / ${meter.max}`;
                card.append(meter, caption);
            }
            list.append(card);
        }
        this.renderMastery();
        renderUnlockablesPanel();
    },
    renderMastery() {
        const mastery = document.getElementById('mastery-list');
        mastery.replaceChildren();
        const query = document.getElementById('mastery-search').value.trim().toLowerCase();
        const sort = document.getElementById('mastery-sort').value;
        const keys = Roster.keys().filter(key => Roster.displayName(key).toLowerCase().includes(query));
        keys.sort((a, b) => {
            if (sort === 'name') return Roster.displayName(a).localeCompare(Roster.displayName(b));
            return this.mastery(b)[sort] - this.mastery(a)[sort] || Roster.displayName(a).localeCompare(Roster.displayName(b));
        });
        for (const key of keys) {
            const record = this.mastery(key);
            const item = document.createElement('article');
            item.className = 'mastery-card';
            item.innerHTML = `<img data-sprite="${Roster.spritePath(key)}" alt=""><div><strong>${Roster.displayName(key)}</strong><p>Lv. ${record.level} · ${record.title}</p><progress max="250" value="${record.xp % 250}"></progress><small>${record.wins}/${record.fights} wins</small></div>`;
            const select = document.createElement('select');
            select.setAttribute('aria-label', Roster.displayName(key) + ' skin');
            for (const [id, label] of this.cosmeticOptions(key)) select.add(new Option(label, id));
            select.value = this.data.cosmetics[key] || 'default';
            select.addEventListener('change', () => {
                this.data.cosmetics[key] = select.value;
                this.save();
            });
            if (select.options.length > 1) item.querySelector('div').append(select);
            else {
                const hint = document.createElement('small');
                hint.textContent = 'Golden skin at level 3';
                item.querySelector('div').append(hint);
            }
            mastery.append(item);
        }
        if (!keys.length) {
            const empty = document.createElement('p');
            empty.textContent = 'No fighters match that search.';
            mastery.append(empty);
        }
    }
};

const Highlights = {
    frames: [],
    timer: null,
    index: 0,
    playing: false,
    store(game) {
        this.frames = game?.replayFrames?.slice() || [];
        for (const id of ['round-replay', 'final-replay']) document.getElementById(id).disabled = !this.frames.length;
    },
    open() {
        if (!this.frames.length) return;
        const dialog = document.getElementById('replay-dialog');
        this.index = 0;
        document.getElementById('replay-scrub').max = this.frames.length - 1;
        dialog.showModal();
        this.draw();
        this.playing = true;
        this.schedule();
    },
    draw() {
        const canvas = document.getElementById('replay-canvas');
        if (!this.frames[this.index]) return;
        canvas.getContext('2d').drawImage(this.frames[this.index], 0, 0, canvas.width, canvas.height);
        document.getElementById('replay-scrub').value = this.index;
        document.getElementById('replay-time').textContent = `${(this.index * 0.12).toFixed(1)}s / ${((this.frames.length - 1) * 0.12).toFixed(1)}s`;
    },
    schedule() {
        clearInterval(this.timer);
        document.getElementById('replay-toggle').textContent = this.playing ? 'Pause' : this.index === this.frames.length - 1 ? 'Replay' : 'Play';
        if (!this.playing) return;
        const speed = Number(document.getElementById('replay-speed').value) || 1;
        this.timer = setInterval(() => {
            if (this.index >= this.frames.length - 1) {
                this.playing = false;
                this.schedule();
                return;
            }
            this.index++;
            this.draw();
        }, 120 / speed);
    },
    init() {
        for (const id of ['round-replay', 'final-replay']) document.getElementById(id).addEventListener('click', () => this.open());
        const dialog = document.getElementById('replay-dialog');
        document.getElementById('replay-close').addEventListener('click', () => dialog.close());
        document.getElementById('replay-toggle').addEventListener('click', () => {
            if (!this.playing && this.index === this.frames.length - 1) { this.index = 0; this.draw(); }
            this.playing = !this.playing;
            this.schedule();
        });
        document.getElementById('replay-scrub').addEventListener('input', event => {
            this.index = Number(event.target.value);
            this.playing = false;
            this.draw();
            this.schedule();
        });
        document.getElementById('replay-speed').addEventListener('change', () => this.schedule());
        dialog.addEventListener('close', () => { clearInterval(this.timer); this.timer = null; this.playing = false; });
    }
};
