// Story Mode: the campaign's text, star goals, map and contract cards.
// To rewrite the story, edit `chapters`, `epilogue` and `lines`; the rest is logic.
const Story = {
    // Bosses fight in this order. A new fighter that isn't listed joins the last chapter.
    chapters: [
        {
            numeral: 'I', title: 'Opening Bell', color: '#4ade80',
            text: 'The Mana Exchange crashed overnight, and every fighter in the city owes more than they can pay. You are the Broker. You hold the contracts. Beat them in the arena and they sign with you.',
            bosses: ['Priest', 'Devil', 'Fighter', 'Mage', 'Barbarian']
        },
        {
            numeral: 'II', title: 'Bad Debt', color: '#fb923c',
            text: 'Word has spread that you collect in person. The next five would rather bury you than pay.',
            bosses: ['Spearman', 'Necromancer', 'Assassin', 'Trapper', 'Gambler']
        },
        {
            numeral: 'III', title: 'Hostile Takeover', color: '#38bdf8',
            text: 'The big holders have joined forces to protect what is left of the vault. Break the board, one seat at a time.',
            bosses: ['Sniper', 'Alchemist', 'Guardian', 'GravityMage', 'Duelist']
        },
        {
            numeral: 'IV', title: 'Foreign Exchange', color: '#c084fc',
            text: 'The vault was never full of mana. It was a door. Fighters from other worlds are stepping through, and none of them have heard of you.',
            bosses: ['Gojo', 'Sukuna', 'Killua', 'Knuckle', 'Sinbad', 'Aladdin', 'Alibaba', 'Mahoraga', 'Escanor']
        },
        {
            numeral: 'V', title: 'The Grail Clause', color: '#facc15',
            text: 'A golden cup turned up in the vault with one line of small print: the last one standing is owed a wish. The servants have come to collect.',
            bosses: ['Saber', 'Archer', 'Lancer', 'Gilgamesh', 'RiderZero', 'RiderStayNight', 'CasterZero', 'CasterStayNight',
                'AssassinZero', 'AssassinStayNight', 'BerserkerZero', 'BerserkerStayNight']
        },
        {
            numeral: 'VI', title: 'Final Audit', color: '#f87171',
            text: 'Every name in the ledger is crossed off except the last. Nobody remembers writing it. Below the vault, something is breathing.',
            bosses: ['Vader']
        }
    ],
    epilogue: 'The last contract is signed. The Mana Exchange reopens at dawn with your name over the door and the strongest fighters from every world on the payroll. Nobody is late with a payment again.',

    // What each boss says before the fight, when you beat them, and when they beat you.
    // A leading * marks narration, for the ones who never speak.
    lines: {
        Priest: ['Debt is a sin. Allow me to absolve mine.', 'I confess: I did not read the small print.', 'Go in peace. And leave the ledger.'],
        Devil: ['You brought me a contract? I invented those.', "Fine. But I'm keeping the claws.", 'Always read what you sign, little Broker.'],
        Fighter: ['I settle every account in brass.', 'Out of ammo, out of excuses. Where do I sign?', 'Your receipts are on the floor. All two hundred.'],
        Mage: ["Ice or thunder? Pick how you'd like to be refused.", 'Ten years of study, and I never read the last page.', 'Class dismissed.'],
        Barbarian: ['Paper burns. Paper tears. Paper does not scare me.', 'Good hit! I will work for whoever hits like that.', 'Take your little book and go home.'],

        Spearman: ["That's close enough. I can say no from here.", 'You got past the point. Nobody gets past the point.', 'Keep your distance next time. I always do.'],
        Necromancer: ['All my creditors are dead. They work for me now.', "You've hired me, then. The skeletons come too.", "Stay down. I'm sure I can find you a position."],
        Assassin: ["You're looking the wrong way.", 'You saw me coming. I suppose I work for you now.', 'Nothing personal. Somebody paid more.'],
        Trapper: ['Mind your step. And the next one. And the one after.', 'You walked through all of it? Did you even look down?', 'I did tell you to mind your step.'],
        Gambler: ["Double or nothing? I've already got nothing.", "The house wins. You're the house, by the way.", 'Ha! We should do this every payday.'],

        Sniper: ['I watched you walk in. You looked left twice.', "You got close. I don't have a plan for close.", 'You never looked up.'],
        Alchemist: ["Try not to breathe in. It's only safe for me. Mostly.", "Fascinating. You're immune to good sense.", "I'm writing that up as a success."],
        Guardian: ['The vault is behind me. This is as far as you go.', "The shield held. I didn't. The door is yours.", "Nobody gets through. That's the whole job."],
        GravityMage: ['Everything falls to me in the end. Debts included.', "So that's what falling feels like.", 'Stay down. I insist.'],
        Duelist: ["I've got three cards. You've got a clipboard.", 'You drew better. I respect that more than the contract.', "That's game. Shuffle up and try again."],

        Gojo: ["Go ahead, take a swing. I've got all day.", "Huh. You actually reached me. That's new.", 'You did great. You still lost, but you did great.'],
        Sukuna: ["You want my signature? Kneel and I'll carve it.", "Enjoy this. I won't be generous twice.", 'Every shrine needs an offering. How kind of you.'],
        Killua: ["Blink and I've been, gone and come back with snacks.", 'Okay, that was fast. Do you pay in chocolate?', "You ran out of charge. I didn't."],
        Knuckle: ["You lend? I lend too. Let's see who collects first.", 'Beaten on interest! That stings worse than the punch.', "You're deep in the red, pal. No hard feelings."],
        Sinbad: ['I built a country out of good deals. Make me an offer.', "Splendid! Partners, then. Who's buying the wine?", "A fine effort. We'll be using my terms, I think."],
        Aladdin: ['Are you lonely? People with ledgers always look lonely.', 'That was fun! Can my big friend come to work too?', "You should rest. I'll look after your book."],
        Alibaba: ["I've owed worse people more money. Let's go.", "All right, I'll sign. Any chance of an advance?", 'Finally, a debt I could actually beat!'],
        Mahoraga: ['*The wheel above its head turns once. It is learning you.', '*The wheel stops. For once there is nothing left to learn.', '*The wheel turns again. It has already seen everything you do.'],
        Escanor: ['Is it noon already? How unlucky for you.', 'Remarkable. You must let me pour you a drink.', 'Do not feel bad. The sun rises on everyone.'],

        Saber: ['I will honour a fair contract. Win me one.', 'Cleanly done. My sword is yours until the debt is paid.', 'You fought well. Eat something, then try again.'],
        Archer: ["I've seen how this ends. You won't like it.", "Well. That isn't how I remember it.", 'Every blade here is a copy. You still lost to it.'],
        Lancer: ['Finally, someone who looks like a proper fight!', 'Ha! Worth every bruise. Where do I sign?', "The spear doesn't miss. Don't take it personally."],
        Gilgamesh: ['You came to collect from me? I own the vault.', 'Hmph. Consider my service a loan.', 'Put the ledger down. It was mine to begin with.'],
        RiderZero: ["Join my army! No? Then I'll be taking your Exchange!", "HA! A conqueror after my own heart. I'm in!", 'A fine war! Come back tomorrow, and bring friends.'],
        RiderStayNight: ["Don't look too closely. It never ends well.", 'Fine. Keep the contract short and the lights low.', 'You stood very still at the end. They all do.'],
        CasterZero: ['A blank page! Let us paint something dreadful on it!', 'What a finish! I must sketch it before I forget.', 'The sea has plenty more arms where those came from.'],
        CasterStayNight: ['I break contracts for a living. Hand it here.', 'You kept your word. That is rarer than magic.', 'Void. Every page of it.'],
        AssassinZero: ["You'll need a longer form. There are a hundred of us.", "We took a vote. We'd like the job.", 'One of us was behind you the whole time.'],
        AssassinStayNight: ['A fine night for it. Mind the stairs.', "Beautifully done. I'll sign, if I can keep the moon.", 'Three cuts at once. Most people only count one.'],
        BerserkerZero: ['*The black knight tears a railing loose and holds it like a sword.', '*The black knight kneels. The helmet stays on.', '*The black knight drops your own weapon beside you and walks on.'],
        BerserkerStayNight: ['*A roar shakes dust from the ceiling. The ground answers.', '*The giant sits down, very slowly, and waits for orders.', '*The giant has already forgotten you were here.'],

        Vader: ['Your ledger ends at my name.', 'You have earned my signature. Do not ask for my thanks.', 'Your terms were not acceptable.']
    },
    plainLines: ["Let's settle this in the arena.", 'Fair enough. Where do I sign?', 'No deal.'],

    goals: [
        { id: 'win', text: 'Win the fight', met: () => true },
        { id: 'fast', text: 'Win within 60 seconds', met: data => data.duration <= 60 },
        { id: 'healthy', text: 'Win with at least half your health', met: (data, player) => player.health >= player.maxHealth * 0.5 }
    ],

    // ------------------------------ the route ------------------------------
    route() {
        if (!this.fullRoute) {
            const listed = this.chapters.flatMap(chapter => chapter.bosses);
            const extras = Roster.keys().filter(key => key !== 'Broker' && !listed.includes(key));
            this.fullRoute = this.chapters.map((chapter, index) => ({
                ...chapter, index,
                bosses: [...chapter.bosses.filter(key => Roster.has(key)), ...(index === this.chapters.length - 1 ? extras : [])]
            }));
        }
        return this.fullRoute;
    },
    roster() { return this.route().flatMap(chapter => chapter.bosses); },
    chapterOf(key) { return this.route().find(chapter => chapter.bosses.includes(key)); },
    place(key) {
        const { bosses } = this.chapterOf(key);
        return key === this.roster().at(-1) ? 'Final boss' : `Boss ${bosses.indexOf(key) + 1} of ${bosses.length}`;
    },
    say(key, moment) {
        const line = (this.lines[key] || this.plainLines)[['intro', 'beaten', 'wins'].indexOf(moment)];
        return line.startsWith('*') ? line.slice(1) : `“${line}”`;
    },

    // ------------------------------ records ------------------------------
    record(key) { return Progression.data.story[key] || {}; },
    signed(bosses = this.roster(), data = Progression.data) { return bosses.filter(key => data.story[key]?.win).length; },
    mastered(key, data = Progression.data) { return this.goals.every(goal => data.story[key]?.[goal.id]); },
    masteredCount(data = Progression.data) { return this.roster().filter(key => this.mastered(key, data)).length; },
    starCount(bosses = this.roster()) {
        return bosses.reduce((total, key) => total + this.goals.filter(goal => this.record(key)[goal.id]).length, 0);
    },
    // Bosses beaten before stars existed already count as won.
    adopt(unlocked) {
        for (const key of unlocked) {
            if (this.roster().includes(key)) (Progression.data.story[key] ||= {}).win = true;
        }
    },
    // Stars are kept once earned, so one slow clean win and one quick messy win add up.
    finish(key, winner, data, player, level) {
        const result = { key, outcome: winner === 'draw' ? 'draw' : 'loss', gained: [] };
        if (winner !== 'p1') return result;
        const record = Progression.data.story[key] ||= {};
        result.outcome = record.win ? 'rematch' : 'signed';
        for (const goal of this.goals) {
            if (record[goal.id] || !goal.met(data, player)) continue;
            record[goal.id] = true;
            result.gained.push(goal.id);
        }
        record.time = Math.min(record.time ?? Infinity, data.duration);
        const levels = Object.keys(window.NPCLevelDefinitions);
        if (levels.indexOf(level) > levels.indexOf(record.level)) record.level = level;
        const { bosses } = this.chapterOf(key);
        result.chapterDone = result.outcome === 'signed' && this.signed(bosses) === bosses.length;
        // Beating the final boss again replays the ending, so saves from before it existed can see it too.
        result.finale = this.signed() === this.roster().length && (result.outcome === 'signed' || key === this.roster().at(-1));
        return result;
    },

    // Versus splash, round banner and K.O. text. Retries skip the speech.
    intro(state) {
        const key = state.currentClasses.p2;
        const chapter = this.chapterOf(key);
        const place = this.place(key);
        const last = state.storyResult;
        const retry = last?.key === key && ['loss', 'draw'].includes(last.outcome);
        return {
            title: `CHAPTER ${chapter.numeral}: ${chapter.title.toUpperCase()}`, round: place, note: place, splash: true,
            line: retry ? '' : this.say(key, 'intro'),
            victory: this.record(key).win ? 'REMATCH WON' : 'CONTRACT SIGNED'
        };
    },

    // ------------------------------ screens ------------------------------
    view: 0, // the chapter shown on the map
    init() {
        document.getElementById('story-campaign').addEventListener('click', event => {
            const { chapter, boss } = event.target.closest('button')?.dataset || {};
            if (boss) selectStoryBossForFight(boss);
            else if (chapter) {
                this.view = Number(chapter);
                this.render(true);
            }
        });
        document.getElementById('story-map-btn').addEventListener('click', openStoryMap);
    },
    clock(seconds) { return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`; },
    starRow(key) {
        const count = this.starCount([key]);
        return `<span class="story-stars" role="img" aria-label="${count} of ${this.goals.length} stars">${'★'.repeat(count)}${'☆'.repeat(this.goals.length - count)}</span>`;
    },
    render(fresh = false) {
        const map = document.getElementById('story-campaign');
        const card = document.getElementById('story-boss');
        map.hidden = card.hidden = !storyMode;
        if (!storyMode) return;
        const tabs = this.route().map(({ bosses, numeral, title, color, index }) => {
            const open = bosses.some(canSelectStoryBoss);
            const signed = this.signed(bosses);
            const note = !open ? 'Locked' : signed === bosses.length ? 'Complete' : `${signed} of ${bosses.length} signed`;
            return `<button type="button" class="story-tab" data-chapter="${index}" style="--chapter: ${color}" aria-pressed="${index === this.view}"${open ? '' : ' disabled'}>
                <b>${numeral}</b><span>${title}<small>${note}</small></span></button>`;
        });
        const chapter = this.route()[this.view];
        const perRow = chapter.bosses.length > 9 ? Math.ceil(chapter.bosses.length / 2) : chapter.bosses.length;
        const nodes = chapter.bosses.map((key, index) => {
            const status = getStoryBossSelectionStatus(key);
            return `<button type="button" class="story-node ${status}" data-boss="${key}" style="--order: ${index}" aria-pressed="${key === storySelectedOpponent}"${status === 'locked' ? ' disabled' : ''}>
                <span class="story-portrait"><img data-sprite="${Roster.spritePath(key)}" alt=""></span><strong>${Roster.displayName(key)}</strong>${status === 'locked' ? '<span class="story-stars">Locked</span>' : this.starRow(key)}</button>`;
        });
        // Redrawing replaces the buttons, so hand keyboard focus back to the same one.
        const focused = map.contains(document.activeElement) ? { ...document.activeElement.dataset } : null;
        map.innerHTML = `
            <div class="story-tabs">${tabs.join('')}</div>
            <div class="story-chapter${fresh ? ' fresh' : ''}" style="--chapter: ${chapter.color}">
                <div class="story-chapter-head"><h2>${chapter.title}</h2>
                    <span>${this.signed()} of ${this.roster().length} contracts · ${this.starCount()} of ${this.roster().length * this.goals.length} stars</span></div>
                <p>${chapter.text}</p>
                <div class="story-path" style="--per-row: ${perRow}">${nodes.join('')}</div>
            </div>`;
        if (focused) map.querySelector(focused.boss ? `[data-boss="${focused.boss}"]` : `[data-chapter="${focused.chapter}"]`)?.focus({ preventScroll: true });

        const key = storySelectedOpponent;
        const rule = getStoryBossRule(key);
        const record = this.record(key);
        const name = Roster.displayName(key);
        const arena = document.querySelector(`.map-btn[data-map="${rule.map}"] canvas`);
        const best = [record.time === undefined ? '' : `Best time ${this.clock(record.time)}`, record.level ? `hardest win ${record.level}` : ''].filter(Boolean).join(', ');
        const skin = this.mastered(key) ? `Crimson skin for ${name} unlocked in Fighter Mastery.` : `Earn all three stars for a Crimson skin for ${name}.`;
        card.innerHTML = `${this.contract(key, 'intro')}
            <div class="contract-terms">
                ${arena ? `<img src="${arena.toDataURL()}" alt="">` : ''}
                <div><strong>${rule.map}</strong><p>${rule.modifier === 'None' ? 'No extra rules.' : `<b>${rule.modifier}.</b> ${getModifierInfo(rule.modifier).description}`}</p></div>
            </div>
            <p class="contract-note">${record.win ? '' : `Win to unlock ${name} and the ${getRewardName(key)}. `}${skin}${best ? `<br>${best}.` : ''}</p>
            ${record.win ? '<span class="contract-stamp">Signed</span>' : ''}`;
    },
    // Portrait, line and star goals: shared by the map and the results panel.
    contract(key, moment, gained = []) {
        const record = this.record(key);
        const stars = this.goals.map(goal => {
            const order = gained.indexOf(goal.id);
            return `<li class="${record[goal.id] ? 'met' : ''}${order >= 0 ? ' gained' : ''}" style="--order: ${order}"><b>${record[goal.id] ? '★' : '☆'}</b>${goal.text}</li>`;
        });
        return `<div class="contract-head"><img data-sprite="${Roster.spritePath(key)}" alt="">
            <div><small>${this.place(key)} · ${Roster.meta(key).role}</small><h3>${Roster.displayName(key)}</h3>
                <p class="contract-line">${this.say(key, moment)}</p><ul class="contract-stars">${stars.join('')}</ul></div></div>`;
    },
    showResult(state, next) {
        const { key, outcome, gained, chapterDone, finale } = state.storyResult;
        const name = Roster.displayName(key);
        const signed = !!this.record(key).win;
        const won = outcome === 'signed' || outcome === 'rematch';
        const [title, text] = {
            signed: ['Contract Signed', `${name} now fights for you.`],
            rematch: ['Rematch Won', `${name} goes down again.`],
            loss: [signed ? 'Rematch Lost' : 'Contract Refused', `${name} won this one. Try again, or send someone else.`],
            draw: ['No Decision', 'Nobody was left standing. Fight it again.']
        }[outcome];
        Modes.showRound(text);
        document.getElementById('round-panel-title').textContent = title;
        document.getElementById('shop-continue').textContent = finale ? 'See the Ending' : !won ? 'Try Again'
            : next === key ? 'Fight Again' : `Next: ${Roster.displayName(next)}`;
        const chapter = this.chapterOf(key);
        const after = this.route()[chapter.index + 1];
        const card = document.getElementById('story-result');
        card.classList.toggle('fresh', outcome === 'signed');
        card.innerHTML = `${this.contract(key, won ? 'beaten' : 'wins', gained)}
            <span class="contract-stamp${signed ? '' : ' refused'}">${signed ? 'Signed' : 'Refused'}</span>
            ${chapterDone ? `<div class="contract-chapter"><strong>Chapter ${chapter.numeral} complete: ${chapter.title}</strong>${after ? `<p>Next up, ${after.title}. ${after.text}</p>` : ''}</div>` : ''}`;
        if (outcome === 'signed') setTimeout(() => Sound.play('stamp'), 520);
        gained.forEach((id, index) => setTimeout(() => Sound.play('star'), 850 + index * 180));
    },
    // The last page: the closing text and everyone who signed.
    showEnding() {
        const crew = this.roster().map((key, index) => {
            const name = Roster.displayName(key);
            return `<img data-sprite="${Roster.spritePath(key)}" alt="${name}" title="${name}" style="--order: ${index}">`;
        });
        document.getElementById('final-match-summary').innerHTML = `<div class="contract fresh story-ending">
            <p class="contract-line">${this.epilogue}</p>
            <div class="story-crew">${crew.join('')}</div>
            <p class="contract-note">${this.starCount()} of ${this.roster().length * this.goals.length} stars earned.<br>Crimson skin for Broker unlocked in Fighter Mastery.</p>
            <span class="contract-stamp">Paid in full</span></div>`;
        setTimeout(() => Sound.play('stamp'), 520);
    }
};
