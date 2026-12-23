// Mode rules are chosen before the round. Standard Play is a clean versus match.
const Modes = {
    definitions: [
        ['quick', 'Quick Fight', 'One round with the fighters and arena you choose.'],
        ['training', 'Training', 'Practice moves, combos, dodges and hitboxes with a dummy.'],
        ['party', 'Party Draft', 'Draft talents, buy upgrades and survive surprise arena twists.'],
        ['roguelike', 'Roguelike', 'Three lives, ten stages with elites and bosses, and a new power after every win.'],
        ['bossrush', 'Boss Rush', 'Five bosses in their home arenas. Pick a reward after each one.'],
        ['survival', 'Survival', 'Endless waves across changing arenas, with a boss every fifth wave.'],
        ['tag', 'Tag Team', 'Teams of three. Hold Down and both abilities to tag in a reserve.'],
        ['tournament', 'Tournament', 'A four-fighter elimination bracket for friends or CPU opponents.'],
        ['daily', 'Daily Challenge', 'A new matchup, arena, twist and goal every day.'],
        ['online', 'Online Private Room', 'Connect with a friend and fight over a private peer-to-peer room.']
    ],
    relics: [
        { id: 'echo', color: '#c084fc', name: 'Echo Prism', description: 'A moving attack creates an extra echo every four seconds.' },
        { id: 'nova', color: '#fde68a', name: 'Starforge', description: 'Each ultimate unleashes an additional radial burst.' },
        { id: 'flow', color: '#38bdf8', name: 'Flow Crystal', description: 'Dodging restores 12 mana.' },
        { id: 'aegis', color: '#e0f2fe', name: 'Aegis Heart', description: 'An ultimate grants brief immunity.' },
        { id: 'vampire', color: '#ef4444', name: 'Blood Rune', description: 'Recover 12% of damage you deal as health.' },
        { id: 'storm', color: '#facc15', name: 'Storm Caller', description: 'Every third hit of a combo calls down lightning for 14 damage.' },
        { id: 'phoenix', color: '#fb923c', name: 'Phoenix Feather', description: 'Once per fight, survive a knockout and rise with 35% health.' },
        { id: 'frost', color: '#67e8f9', name: 'Frost Sigil', description: 'Dodging near an enemy halves their speed for 2 seconds.' },
        { id: 'thorns', color: '#4ade80', name: 'Thorn Crown', description: 'Enemies take back 25% of the damage they deal to you.' },
        { id: 'overflow', color: '#e879f9', name: 'Mana Overflow', description: 'While your mana is full, recover 3 health per second.' }
    ],
    boons: [
        { id: 'mend', color: '#4ade80', name: 'Field Medic', description: 'Recover an extra 35% health before the next fight.' },
        { id: 'charge', color: '#facc15', name: 'Battle Focus', description: 'Start the next fight with your ultimate ready.' }
    ],
    objectives: [
        { text: 'Win within 45 seconds', met: data => data.duration <= 45, live: game => game.roundTimer <= 45 ? `${Math.ceil(45 - game.roundTimer)}s left` : 'Missed' },
        { text: 'Win with at least 50% health', met: (data, player) => player.health >= player.maxHealth * 0.5, live: game => `${Math.round(Math.max(0, game.player1.health / game.player1.maxHealth) * 100)}%` },
        { text: 'Win after landing a 3-hit combo', met: data => (data.stats?.p1?.bestCombo || 0) >= 3, live: game => `Best ${game.roundStats.p1.bestCombo || 0}/3` },
        { text: 'Win after using an ultimate', met: data => (data.stats?.p1?.ultimates || 0) >= 1, live: game => game.roundStats.p1.ultimates ? 'Done' : 'Not yet' },
        { text: 'Win after dodging 4 times', met: data => (data.stats?.p1?.dodges || 0) >= 4, live: game => `${Math.min(4, game.roundStats.p1.dodges || 0)}/4` },
        { text: 'Win without being hit by a hazard', met: data => !(data.stats?.p1?.hazardsTaken > 0), live: game => game.roundStats.p1.hazardsTaken > 0 ? 'Missed' : 'On track' }
    ],
    relicColor(id) { return this.relics.find(relic => relic.id === id)?.color || '#ffffff'; },
    objective(text) { return this.objectives.find(goal => goal.text === text); },
    modeDetails: {
        quick: ['Local or CPU', 'One round', 'Fighter'],
        party: ['Local or CPU', 'Talent draft', 'Gambler'],
        tag: ['Local or CPU', '3 fighters each', 'Guardian'],
        tournament: ['Local or CPU', 'Elimination bracket', 'Spearman'],
        roguelike: ['Solo', '10 stages / 3 lives', 'Broker'],
        bossrush: ['Solo', '5 bosses', 'GravityMage'],
        survival: ['Solo', 'Endless waves', 'Barbarian'],
        daily: ['Solo', 'Daily objective', 'Sniper'],
        training: ['Practice', 'Free resources', 'Mage'],
        online: ['2 players', 'Private room', 'Devil']
    },
    modeGroups: [
        ['Versus & party', ['quick', 'party', 'tag', 'tournament', 'online']],
        ['Solo challenges', ['roguelike', 'bossrush', 'survival', 'daily']],
        ['Practice', ['training']]
    ],
    init() {
        const grid = document.getElementById('other-mode-grid');
        for (const [groupName, ids] of this.modeGroups) {
            const section = document.createElement('section');
            section.className = 'mode-group';
            const heading = document.createElement('h2');
            heading.textContent = groupName;
            const cards = document.createElement('div');
            cards.className = 'mode-grid mode-library';
            for (const id of ids) {
                const [, title, desc] = this.definitions.find(item => item[0] === id);
                const [players, rule, fighter] = this.modeDetails[id];
                const button = document.createElement('button');
                button.className = 'mode-card mode-tile';
                button.dataset.mode = id;
                if (id === 'training') button.id = 'training-mode-btn';
                button.innerHTML = `<div class="mode-art"><img data-sprite="${Roster.spritePath(fighter)}" alt=""></div><div class="mode-copy"><strong>${title}</strong><p>${desc}</p><span class="mode-spec">${players} <span>${rule}</span></span><small class="mode-record" hidden></small></div>`;
                button.addEventListener('click', () => {
                    document.getElementById('other-modes-screen').hidden = true;
                    if (id === 'online') Online.open();
                    else openSelection(id);
                });
                cards.append(button);
            }
            section.append(heading, cards);
            grid.append(section);
        }
        document.getElementById('other-modes-btn').addEventListener('click', () => {
            this.refreshCards();
            document.getElementById('title-screen').style.display = 'none';
            document.getElementById('other-modes-screen').hidden = false;
        });
        document.getElementById('other-modes-back').addEventListener('click', returnToMenu);
        document.getElementById('achievements-back').addEventListener('click', returnToMenu);
        document.getElementById('achievements-btn').addEventListener('click', () => {
            Progression.render();
            document.getElementById('title-screen').style.display = 'none';
            document.getElementById('achievements-screen').hidden = false;
        });
    },
    refreshCards() {
        for (const id of ['roguelike', 'bossrush', 'survival', 'tournament', 'daily']) {
            const record = document.querySelector(`[data-mode="${id}"] .mode-record`);
            if (!record) continue;
            const best = Progression.data.records[id] || 0;
            const daily = id === 'daily' ? Progression.data.daily[this.daily().recordKey] : null;
            const streak = Progression.dailyStreak();
            const text = id === 'daily' ? (daily?.completed ? 'Today’s challenge cleared' : 'Today’s challenge available') + (streak > 1 ? ` · ${streak}-day streak` : '') :
                best ? (id === 'tournament' ? 'Champion' : `Personal best: ${best}${id === 'survival' ? ' waves' : ' cleared'}`) : '';
            record.textContent = text;
            record.hidden = !text;
        }
    },
    label(mode) { return this.definitions.find(item => item[0] === mode)?.[1] || (mode === 'story' ? 'Story' : 'Versus'); },
    isRun(mode) { return ['roguelike', 'bossrush', 'survival', 'daily', 'tournament'].includes(mode); },
    solo(mode) { return ['roguelike', 'bossrush', 'survival', 'daily'].includes(mode); },
    pool() { return Roster.keys({ includeCrossover: document.getElementById('anime-char-toggle').checked }); },
    randomFighter(exclude) {
        const choices = this.pool().filter(key => key !== exclude);
        return choices[Math.floor(Math.random() * choices.length)] || this.pool()[0];
    },
    daily(day = new Date().toISOString().slice(0, 10), includeCrossover = document.getElementById('anime-char-toggle').checked) {
        let seed = Number(day.replaceAll('-', ''));
        const pick = choices => {
            seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
            return choices[seed % choices.length];
        };
        const pool = Roster.keys({ includeCrossover });
        const p1 = pick(pool);
        const p2 = pick(pool.filter(key => key !== p1));
        const map = pick(MapLayouts).name;
        const objective = pick(this.objectives).text;
        const modifier = pick(window.ModifierPool);
        return { day, p1, p2, map, objective, modifier, recordKey: includeCrossover ? day : day + ':core' };
    },
    bossRoute() {
        const pool = this.pool();
        const candidates = ['Guardian', 'GravityMage', 'Sniper', 'Mahoraga', 'Sukuna', 'Duelist'].filter(key => pool.includes(key));
        return [...candidates, ...pool.filter(key => !candidates.includes(key))].slice(0, 5);
    },
    // Each stage keeps its arena and twist, so retries and the route map always match.
    stagePlan(mode, stage, run) {
        run.plans ||= [];
        while (run.plans.length < stage) run.plans.push(this.planStage(mode, run.plans.length + 1, run));
        return run.plans[stage - 1];
    },
    planStage(mode, stage, run) {
        const pick = list => list[Math.floor(Math.random() * list.length)];
        const previous = run.plans?.at(-1)?.map;
        const map = pick(MapLayouts.map(layout => layout.name).filter(name => name !== previous));
        if (mode === 'bossrush') {
            const home = window.StoryBossRules[run.bosses[stage - 1]];
            return { type: 'boss', map: home?.map || map, modifier: home?.modifier || 'None' };
        }
        const type = stage % 5 === 0 ? 'boss' : mode === 'roguelike' && (stage === 3 || stage === 7) ? 'elite' : 'normal';
        const twisted = type !== 'normal' || (mode === 'survival' && stage % 3 === 0);
        return { type, map, modifier: twisted ? pick(window.ModifierPool.filter(name => name !== 'None')) : 'None' };
    },
    planText(plan) { return plan.map + (plan.modifier && plan.modifier !== 'None' ? ' · ' + plan.modifier : ''); },
    // Titles for the versus splash and the round banner.
    intro(state) {
        const run = state.run;
        if (state.trainingMode) return null;
        switch (state.mode) {
            case 'roguelike': {
                const type = this.stagePlan('roguelike', run.stage, run).type;
                return { title: `${type === 'normal' ? '' : type.toUpperCase() + ' '}STAGE ${run.stage}`, note: `${run.lives} ${run.lives === 1 ? 'life' : 'lives'} left`, splash: true };
            }
            case 'bossrush': return { title: `BOSS ${run.stage} OF ${run.bosses.length}`, splash: true };
            case 'survival': return { title: `${this.stagePlan('survival', run.stage, run).type === 'boss' ? 'BOSS ' : ''}WAVE ${run.stage}`, splash: true };
            case 'tournament': return { title: run.stage === (run.cpu ? 2 : 3) ? 'GRAND FINAL' : 'SEMIFINAL', splash: true };
            case 'daily': return { title: 'DAILY CHALLENGE', note: run.daily.objective, splash: true };
            case 'quick': return { title: 'QUICK FIGHT', splash: true };
            case 'story': return Story.intro(state);
            default: return { title: state.mode === 'tag' && state.round === 1 ? 'TAG TEAM BATTLE' : `ROUND ${state.round}`, splash: state.round === 1 };
        }
    },
    opponentRoute(first, fighter, count) {
        const route = first ? [first] : [];
        const available = this.pool().filter(key => key !== fighter && !route.includes(key));
        while (route.length < count) {
            if (!available.length) available.push(...this.pool().filter(key => key !== route.at(-1) && key !== fighter));
            route.push(available.splice(Math.floor(Math.random() * available.length), 1)[0]);
        }
        return route;
    },
    fighterTile(key, label, state = '', detail = '') {
        const tile = document.createElement('div');
        tile.className = 'route-fighter' + (state ? ' ' + state : '');
        const image = document.createElement('img');
        image.dataset.sprite = Roster.spritePath(key);
        image.alt = '';
        const copy = document.createElement('div');
        const caption = document.createElement('small');
        caption.textContent = label;
        const name = document.createElement('strong');
        name.textContent = Roster.displayName(key);
        copy.append(caption, name);
        if (detail) {
            const info = document.createElement('small');
            info.className = 'route-detail';
            info.textContent = detail;
            copy.append(info);
        }
        tile.append(image, copy);
        return tile;
    },
    setup(mode) {
        const panel = document.getElementById('mode-setup');
        panel.replaceChildren();
        panel.hidden = !['tag', 'tournament', 'daily', 'roguelike', 'bossrush', 'survival', 'party', 'quick'].includes(mode);
        if (panel.hidden) return;
        const desc = document.createElement('p');
        desc.textContent = this.definitions.find(item => item[0] === mode)?.[2] || '';
        panel.append(desc);
        if (mode === 'tag' || mode === 'tournament') {
            const count = mode === 'tag' ? 4 : 2;
            const labels = mode === 'tag' ? ['P1 reserve 1', 'P1 reserve 2', 'P2 reserve 1', 'P2 reserve 2'] : ['Entrant 3', 'Entrant 4'];
            for (let index = 0; index < count; index++) {
                const label = document.createElement('label');
                label.textContent = labels[index] + ' ';
                const select = document.createElement('select');
                select.className = 'mode-fighter-select';
                for (const key of this.pool()) select.add(new Option(Roster.displayName(key), key));
                select.value = this.pool()[(index + 3) % this.pool().length];
                label.append(select);
                panel.append(label);
            }
            this.setupButton(panel, mode === 'tag' ? 'Random teams' : 'Random bracket', () => {
                const keys = this.shuffledPool();
                selectCharacterForPlayer('p1', keys[0]);
                selectCharacterForPlayer('p2', keys[1]);
                panel.querySelectorAll('select').forEach((select, index) => { select.value = keys[index + 2]; });
            });
        }
        if (mode === 'roguelike' || mode === 'bossrush' || mode === 'survival') {
            // A pick left over from another mode shouldn't silently pin the whole run to one arena.
            document.querySelector('.map-btn[data-map="Random"]').click();
            document.querySelector('.modifier-btn[data-modifier="Random"]').click();
        }
        if (mode === 'quick') {
            this.setupButton(
panel, 'Surprise me', () => {
                const keys = this.shuffledPool();
                selectCharacterForPlayer('p1', keys[0]);
                selectCharacterForPlayer('p2', keys[1]);
                const maps = [...document.querySelectorAll('.map-btn:not([data-map="Random"])')];
                maps[Math.floor(Math.random() * maps.length)].click();
            });
        }
        this.dailySetup = null;
        if (mode === 'bossrush' || mode === 'survival') {
            const route = document.createElement('div');
            route.className = 'run-route';
            const keys = mode === 'bossrush' ? this.bossRoute() : [p2Selected || this.randomFighter(p1Selected)];
            keys.forEach((key, index) => route.append(this.fighterTile(key, mode === 'bossrush' ? `Boss ${index + 1}` : 'Opening wave')));
            const note = document.createElement('p');
            note.textContent = 'Leave the arena and modifier on Random and every stage brings its own.';
            panel.append(note);
            panel.append(route);
            selectCharacterForPlayer('p2', keys[0]);
        }
        if (mode === 'daily') {
            const daily = this.dailySetup = this.daily();
            const detail = document.createElement('div');
            detail.className = 'daily-brief';
            const goal = document.createElement('strong');
            goal.textContent = daily.objective;
            const record = Progression.data.daily[daily.recordKey];
            const info = document.createElement('p');
            info.textContent = `${daily.day} · ${this.planText(daily)} · ${record?.completed ? 'Cleared' : 'Incomplete'}${record?.bestTime != null ? ` · Best ${Math.floor(record.bestTime)}s` : ''}`;
            const versus = document.createElement('div');
            versus.className = 'run-route';
            versus.append(this.fighterTile(daily.p1, 'You', 'current'), this.fighterTile(daily.p2, 'Opponent'));
            detail.append(goal, info, versus);
            panel.append(detail);
            selectCharacterForPlayer('p1', daily.p1);
            selectCharacterForPlayer('p2', daily.p2);
        }
    },
    setupButton(panel, text, onClick) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'menu-button setup-shuffle';
        button.textContent = text;
        button.addEventListener('click', onClick);
        panel.append(button);
    },
    shuffledPool() {
        const keys = this.pool().slice();
        for (let i = keys.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [keys[i], keys[j]] = [keys[j], keys[i]];
        }
        return keys;
    },
    createRun(mode) {
        const extra = [...document.querySelectorAll('.mode-fighter-select')].map(select => select.value);
        if (mode === 'tag') return { teams: { p1: [p1Selected, ...extra.slice(0, 2)], p2: [p2Selected, ...extra.slice(2)] } };
        if (!this.isRun(mode)) return null;
        const run = { stage: 1, cleared: 0, lives: 3, relics: [], health: null, opponent: p2Selected, fighter: p1Selected,
            arena: selectedMap, twist: selectedModifier, charged: false };
        if (mode === 'bossrush') {
            run.bosses = this.bossRoute();
            run.opponent = run.bosses[0];
            this.stagePlan(mode, run.bosses.length, run);
        }
        if (mode === 'roguelike') {
            run.route = this.opponentRoute(p2Selected, p1Selected, 10);
            run.opponent = run.route[0];
            this.stagePlan(mode, run.route.length, run);
        }
        if (mode === 'daily') run.daily = this.dailySetup || this.daily();
        if (mode === 'tournament') {
            run.entrants = [p1Selected, p2Selected, ...extra];
            run.bracket = [[0, 1], [2, 3]];
            run.winners = [];
            run.results = [];
            run.advancers = [null, null];
            run.cpu = p2IsNPC;
            if (run.cpu) {
                run.otherFinalist = 2 + Math.floor(Math.random() * 2);
            }
        }
        return run;
    },
    roundClasses(state) {
        const run = state.run;
        if (!run) return null;
        if (state.mode === 'tag') return { p1: run.teams.p1[0], p2: run.teams.p2[0] };
        if (state.mode === 'tournament') {
            const pair = run.bracket[run.stage - 1];
            return { p1: run.entrants[pair[0]], p2: run.entrants[pair[1]] };
        }
        if (state.mode === 'daily') return { p1: run.daily.p1, p2: run.daily.p2 };
        return { p1: run.fighter, p2: run.opponent };
    },
    configureRound(state) {
        const run = state.run;
        if (!run || state.mode === 'tag') return {};
        if (state.mode === 'daily') return { map: run.daily.map, modifier: run.daily.modifier, npcLevel: 'Adept', objective: this.objective(run.daily.objective) };
        if (state.mode === 'tournament') {
            return { npcLevel: run.cpu ? (run.stage === 1 ? 'Adept' : 'Veteran') : state.npcLevel };
        }
        const plan = this.stagePlan(state.mode, run.stage, run);
        const level = run.stage >= 7 ? 'Nightmare' : run.stage >= 4 || plan.type === 'elite' ? 'Veteran' : 'Adept';
        const chosen = value => value && value !== 'Random';
        return {
            // An arena or modifier picked on the setup screen still wins over the planned one.
            map: chosen(run.arena) ? run.arena : plan.map,
            modifier: chosen(run.twist) ? run.twist : plan.modifier,
            npcLevel: level,
            bossPhase: plan.type === 'boss',
            enemyStocks: state.mode === 'survival' ? Math.min(4, 1 + Math.floor((run.stage - 1) / 3)) : undefined
        };
    },
    // Boss Rush and Survival hand out relics and one-fight boons instead of talents.
    runOffers(run) {
        const relics = this.relics.filter(relic => !run.relics.includes(relic.id));
        const offers = [];
        while (offers.length < 2 && relics.length) offers.push({ ...relics.splice(Math.floor(Math.random() * relics.length), 1)[0], kind: 'relic' });
        const boons = this.boons.filter(boon => boon.id !== 'mend' || (run.health ?? 1) < 1);
        while (offers.length < 3 && boons.length) offers.push({ ...boons.splice(Math.floor(Math.random() * boons.length), 1)[0], kind: 'boon' });
        return offers;
    },
    applyReward(state) {
        const reward = state.pendingReward;
        if (!reward || !state.run) return;
        if (reward.kind === 'relic') state.run.relics.push(reward.id);
        else if (reward.kind === 'talent') state.talents.p1.push(reward.id);
        else if (reward.id === 'mend') state.run.health = Math.min(1, (state.run.health ?? 1) + 0.35);
        else if (reward.id === 'charge') state.run.charged = true;
        state.pendingReward = null;
    },
    offers(run, state, count = 3) {
        const pool = this.relics.filter(relic => !run.relics.includes(relic.id)).map(relic => ({ ...relic, kind: 'relic' }));
        for (const talent of window.TalentDefinitions || []) {
            if (!state.talents.p1.includes(talent.id)) pool.push({ id: talent.id, name: talent.name, description: talent.description, kind: 'talent' });
        }
        // Always include an ability evolution when one is available.
        const result = [];
        const relic = pool.filter(item => item.kind === 'relic');
        for (let i = 0; i < (count > 3 ? 2 : 1) && relic.length; i++) result.push(relic.splice(Math.floor(Math.random() * relic.length), 1)[0]);
        const remainder = pool.filter(item => !result.some(pick => pick.id === item.id));
        while (result.length < count && remainder.length) result.push(remainder.splice(Math.floor(Math.random() * remainder.length), 1)[0]);
        return result;
    },
    renderRunProgress(container, state, complete = false) {
        container.replaceChildren();
        const run = state.run;
        if (!run || !this.isRun(state.mode)) { container.hidden = true; return; }
        container.hidden = false;
        if (state.mode === 'tournament') {
            const bracket = document.createElement('div');
            bracket.className = 'tournament-bracket';
            const round = (title, pairs, winners) => {
                const column = document.createElement('div');
                column.className = 'bracket-column';
                const heading = document.createElement('h3');
                heading.textContent = title;
                column.append(heading);
                pairs.forEach((pair, index) => {
                    const match = document.createElement('div');
                    match.className = 'bracket-match';
                    pair.forEach(entrant => {
                        if (entrant == null) {
                            const placeholder = document.createElement('p');
                            placeholder.textContent = 'Awaiting winner';
                            match.append(placeholder);
                        } else match.append(this.fighterTile(run.entrants[entrant], 'Entrant ' + (entrant + 1), winners[index] === entrant ? 'cleared' : ''));
                    });
                    column.append(match);
                });
                return column;
            };
            bracket.append(round('Semifinals', [[0, 1], [2, 3]], run.advancers),
                round('Final', [run.advancers], [run.champion]));
            container.append(bracket);
            return;
        }
        if (state.mode === 'daily') {
            const record = Progression.data.daily[run.daily.recordKey] || {};
            container.textContent = `${run.daily.objective} · ${record.completed ? 'Cleared' : 'Incomplete'}${record.bestTime != null ? ` · Best time ${Math.floor(record.bestTime)}s` : ''}`;
            return;
        }
        const heading = document.createElement('h3');
        const total = state.mode === 'bossrush' ? run.bosses.length : state.mode === 'roguelike' ? run.route.length : null;
        heading.textContent = total ? `${run.cleared} of ${total} cleared` : `${run.cleared} waves cleared`;
        if (state.mode === 'roguelike') heading.textContent += ` · ${run.lives} ${run.lives === 1 ? 'life' : 'lives'} left`;
        container.append(heading);
        const route = document.createElement('div');
        route.className = 'run-route';
        const opponents = run.bosses || run.route || (complete ? [] : [run.opponent]);
        opponents.forEach((key, index) => {
            const stage = total ? index + 1 : run.stage;
            const status = stage <= run.cleared ? 'cleared' : stage === run.stage && !complete ? 'current' : '';
            const label = stage <= run.cleared ? '✓ Stage ' + stage : 'Stage ' + stage;
            const plan = run.plans?.[stage - 1];
            const type = plan?.type === 'elite' ? ' · Elite' : plan?.type === 'boss' && state.mode !== 'bossrush' ? ' · Boss' : '';
            const tile = this.fighterTile(key, label + type, status, plan && run.arena === 'Random' ? this.planText(plan) : '');
            if (type) tile.classList.add('stage-' + plan.type);
            route.append(tile);
        });
        container.append(route);
        const powers = [...run.relics.map(id => this.relics.find(relic => relic.id === id)?.name),
            ...state.talents.p1.map(id => window.TalentDefinitions?.find(talent => talent.id === id)?.name)].filter(Boolean);
        if (powers.length) {
            const owned = document.createElement('p');
            owned.className = 'run-owned';
            owned.textContent = 'Equipped: ' + powers.join(' · ');
            container.append(owned);
        }
        if (run.health != null && !complete) {
            const health = document.createElement('p');
            health.textContent = `Next fight HP: ${Math.round(run.health * 100)}% (includes recovery)`;
            container.append(health);
        }
    },
    showRound(text, offers = []) {
        renderRoundRecap();
        document.getElementById('round-panel-title').textContent = offers.length ? 'Choose Your Reward' : 'Round Results';
        document.getElementById('shop-status').textContent = text;
        document.querySelector('#shop-screen .shop-container').hidden = true;
        const rewards = document.getElementById('run-reward-options');
        rewards.replaceChildren();
        rewards.hidden = !offers.length;
        const next = document.getElementById('shop-continue');
        matchState.pendingReward = null;
        next.disabled = offers.length > 0;
        next.textContent = offers.length ? 'Choose a reward to continue' : this.isRun(matchState.mode) ? 'Continue Run' : 'Start Next Round';
        this.renderRunProgress(document.getElementById('run-progress'), matchState);
        for (const offer of offers) {
            const button = document.createElement('button');
            button.className = 'mode-card reward-card reward-' + offer.kind;
            button.style.setProperty('--glow', offer.color || '#7dd3fc');
            button.style.setProperty('--order', rewards.children.length);
            button.setAttribute('aria-pressed', 'false');
            button.innerHTML = `<small class="reward-rarity">${offer.kind === 'relic' ? 'Legendary relic' : offer.kind === 'boon' ? 'Next fight only' : 'Talent'}</small><strong>${offer.name}</strong><p>${offer.description}</p>`;
            button.addEventListener('click', () => {
                matchState.pendingReward = offer;
                rewards.querySelectorAll('button').forEach(card => {
                    card.classList.toggle('selected', card === button);
                    card.setAttribute('aria-pressed', String(card === button));
                });
                next.disabled = false;
                next.textContent = 'Equip & Continue';
            });
            rewards.append(button);
        }
        document.getElementById('shop-screen').style.display = 'block';
    },
    end(text, winner) {
        showFinalWinner(winner);
        document.getElementById('winner-text').textContent = text;
        this.renderRunProgress(document.getElementById('final-run-progress'), matchState, true);
    },
    finishRound(state, winner, data) {
        const run = state.run;
        if (!this.isRun(state.mode)) return false;
        const mode = state.mode;
        if (winner !== 'draw') run.charged = false;
        if (winner === 'draw') { this.showRound('Draw. Retry this stage.'); return true; }
        if (mode === 'daily') {
            const won = winner === 'p1';
            const met = won && !!this.objective(run.daily.objective)?.met(data, currentGame.player1);
            const key = run.daily.recordKey || run.daily.day;
            const previous = Progression.data.daily[key] || {};
            Progression.data.daily[key] = { completed: !!(previous.completed || met), bestTime: won ? Math.min(previous.bestTime ?? Infinity, data.duration || 0) : previous.bestTime };
            state.newAchievements.push(...Progression.check());
            this.end(met ? 'Daily Challenge Complete!' : won ? 'Victory — objective missed' : 'Daily Challenge Failed', winner);
            return true;
        }
        if (mode === 'tournament') {
            const pair = run.bracket[run.stage - 1];
            const entrant = pair[winner === 'p1' ? 0 : 1];
            run.results.push(`${Roster.displayName(run.entrants[pair[0]])} vs ${Roster.displayName(run.entrants[pair[1]])} — ${Roster.displayName(run.entrants[entrant])} advances`);
            if (run.cpu && winner === 'p2') {
                if (run.stage === 1) run.advancers = [entrant, run.otherFinalist];
                else run.champion = entrant;
                this.end('Tournament Eliminated', 'p2');
                return true;
            }
            run.winners.push(entrant);
            if (run.cpu && run.stage === 1) {
                const beaten = run.otherFinalist === 2 ? 3 : 2;
                run.results.push(`${Roster.displayName(run.entrants[run.otherFinalist])} beats ${Roster.displayName(run.entrants[beaten])}`);
                run.advancers = [entrant, run.otherFinalist];
                run.bracket[1] = [entrant, run.otherFinalist];
            } else if (!run.cpu && run.stage === 2) {
                run.advancers[1] = entrant;
                run.bracket.push(run.winners.slice());
            } else if (run.stage === (run.cpu ? 2 : 3)) {
                run.champion = entrant;
                state.newAchievements.push(...Progression.recordMode('tournament', 1));
                this.end(`${Roster.displayName(run.entrants[entrant])} wins the tournament!`, winner);
                return true;
            } else if (!run.cpu && run.stage === 1) run.advancers[0] = entrant;
            run.stage++;
            const next = run.bracket[run.stage - 1];
            this.showRound(`${run.results.join(' · ')} · Next: ${Roster.displayName(run.entrants[next[0]])} vs ${Roster.displayName(run.entrants[next[1]])}`);
            return true;
        }
        if (winner !== 'p1') {
            if (mode === 'roguelike' && --run.lives > 0) {
                run.health = null;
                this.showRound(`Defeated. ${run.lives} lives remaining. Retry stage ${run.stage}.`);
            } else this.end(`${this.label(mode)} ended — ${run.cleared} cleared`, 'p2');
            return true;
        }
        run.cleared++;
        state.newAchievements.push(...Progression.recordMode(mode, run.cleared));
        if ((mode === 'bossrush' && run.cleared >= run.bosses.length) || (mode === 'roguelike' && run.cleared >= 10)) {
            this.end(`${this.label(mode)} Complete!`, 'p1');
            return true;
        }
        run.stage++;
        if (mode === 'bossrush' || mode === 'survival') {
            run.health = Math.min(1, currentGame.player1.health / currentGame.player1.maxHealth + 0.25);
        }
        run.opponent = mode === 'bossrush' ? run.bosses[run.stage - 1] : mode === 'roguelike' ? run.route[run.stage - 1] : this.randomFighter(run.opponent);
        const cleared = this.stagePlan(mode, run.cleared, run);
        this.stagePlan(mode, run.stage, run);
        const offers = mode === 'roguelike' ? this.offers(run, state, cleared.type === 'normal' ? 3 : 4)
            : mode === 'bossrush' || run.cleared % 3 === 0 ? this.runOffers(run) : [];
        this.showRound(`${mode === 'survival' ? 'Wave' : mode === 'bossrush' ? 'Boss' : 'Stage'} ${run.cleared} cleared.
 Next: ${Roster.displayName(run.opponent)}.${offers.length ? ' Choose one upgrade.' : ''}`, offers);
        return true;
    }
};
