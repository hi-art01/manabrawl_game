const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script src="(js\/[^"?]+)/g)].map(match => match[1]);

function runtime() {
    const context = vm.createContext({ console, setTimeout, clearTimeout, navigator: {} });
    context.window = context;
    for (const script of scripts) {
        if (['js/main.js', 'js/menus.js', 'js/audio.js', 'js/fx.js', 'js/projectile_fx.js', 'js/map_fx.js'].includes(script)) continue;
        vm.runInContext(fs.readFileSync(path.join(root, script), 'utf8'), context, { filename: script });
    }
    vm.runInContext(`
        const charMap = Object.fromEntries(Roster.keys().map(key => [key, Roster.classFor(key)]));
        const makeGame = (p1 = 'Fighter', p2 = 'Barbarian', options = {}) =>
            new Game({ canvas: { width: 1280, height: 800 } }, charMap[p1], charMap[p2],
                options.map || 'Central Arena', false, { countdown: false, ...options });
    `, context);
    return code => vm.runInContext(code, context);
}

test('fighter movement is independent of 60 Hz and 144 Hz rendering', () => {
    const run = runtime();
    const [x60, x144] = run(`
        [60, 144].map(fps => {
            const game = makeGame();
            game.input.keys.KeyD = true;
            for (let frame = 0; frame < fps; frame++) game.advance(1 / fps);
            game.input.releaseAll();
            const x = game.player1.x;
            game.destroy();
            return x;
        })
    `);
    assert.equal(x60, x144);
});

test('double-tap dodge is temporary and damage builds ultimate charge without changing attack damage', () => {
    const run = runtime();
    const result = run(`
        (() => {
            const game = makeGame('Fighter', 'Barbarian', { combatFeatures: true });
            game.prepareCombatInput('p1', { right: true }, Game.STEP);
            game.prepareCombatInput('p1', {}, Game.STEP);
            game.roundTimer += 0.1;
            game.prepareCombatInput('p1', { right: true }, Game.STEP);
            const before = game.player1.health;
            game.player1.takeDamage(20);
            const dodged = game.player1.health === before && game.player1.evadeCooldown > 0;
            game.prepareCombatInput('p1', {}, 0.2);
            const damage = game.dealDamage(game.player2, game.player1, 20);
            return [dodged, damage, game.player1.ultimateCharge, game.player2.ultimateCharge];
        })()
    `);
    assert.equal(result[0], true);
    assert.equal(result[1], 20);
    assert.equal(result[2], 7);
    assert.equal(result[3], 11);
});

test('tag reserves keep their health and are eliminated when they lose a stock', () => {
    const run = runtime();
    const result = run(`
        (() => {
            const game = makeGame('Fighter', 'Barbarian', { teams: { p1: ['Fighter', 'Mage', 'Priest'], p2: ['Barbarian', 'Devil', 'Assassin'] } });
            game.player1.health = 47;
            game.switchTeamMember('p1', false);
            const reserve = game.player1.getClassKey();
            game.player1.health = 0;
            game.processDefeats();
            const afterKO = game.player1.getClassKey();
            game.roundTimer += 6;
            game.switchTeamMember('p1', false);
            return [reserve, afterKO, game.player1.getClassKey(), game.player1.health, game.stockCounts.p1];
        })()
    `);
    assert.deepEqual(Array.from(result), ['Mage', 'Priest', 'Fighter', 47, 2]);
});

test('a finite round ends by stocks then health percentage', () => {
    const run = runtime();
    assert.equal(run(`
        (() => {
            let winner;
            const game = makeGame('Fighter', 'Barbarian', { timeLimit: 60, onRoundEnd: tag => { winner = tag; } });
            game.player1.health = game.player1.maxHealth * 0.5;
            game.player2.health = game.player2.maxHealth * 0.4;
            game.roundTimer = 60;
            game.checkTimeLimit();
            return winner;
        })()
    `), 'p1');
});

test('returning tag fighters keep their exact ultimate charge and total team health settles a timeout', () => {
    const run = runtime();
    const result = run(`
        (() => {
            let winner;
            const game = makeGame('Fighter', 'Barbarian', {
                modifier: 'Ultimate Fever', timeLimit: 60,
                teams: { p1: ['Fighter', 'Mage', 'Priest'], p2: ['Barbarian', 'Devil', 'Assassin'] },
                onRoundEnd: tag => { winner = tag; }
            });
            game.player1.ultimateCharge = 17;
            game.player1.ultimateReady = false;
            game.player1.health = game.player1.maxHealth * 0.4;
            game.switchTeamMember('p1', false);
            game.roundTimer += 6;
            game.player1.health = game.player1.maxHealth * 0.5;
            game.switchTeamMember('p1', false);
            game.roundTimer += 6;
            game.switchTeamMember('p1', false);
            const charge = game.player1.ultimateCharge;
            game.player2.health = game.player2.maxHealth * 0.3;
            game.roundTimer = 60;
            game.checkTimeLimit();
            return [charge, winner];
        })()
    `);
    assert.deepEqual(Array.from(result), [17, 'p2']);
});

test('interactive arena platforms move and crumbling platforms respawn', () => {
    const run = runtime();
    const values = run(`
        (() => {
            const foundry = makeGame('Fighter', 'Barbarian', { map: 'Mana Foundry' });
            const moving = foundry.platforms.find(platform => platform.moving);
            const start = moving.x;
            foundry.roundTimer = 1;
            foundry.updateInteractiveArena(Game.STEP);
            const moved = moving.x !== start;
            const citadel = makeGame('Fighter', 'Barbarian', { map: 'Crumbling Citadel' });
            const platform = citadel.platforms.find(p => p.breakable);
            citadel.player1.x = platform.x + 10;
            citadel.player1.y = platform.y - citadel.player1.height;
            citadel.player1.grounded = true;
            citadel.updateInteractiveArena(1.5);
            const broken = !citadel.platforms.includes(platform);
            citadel.player1.grounded = false;
            citadel.roundTimer = 6;
            citadel.updateInteractiveArena(Game.STEP);
            return [moved, broken, citadel.platforms.includes(platform)];
        })()
    `);
    assert.deepEqual(Array.from(values), [true, true, true]);
});

test('a persistent map hazard hits each fighter once and Guardian blocks 90%', () => {
    const run = runtime();
    const [damage1, damage2, blockedDamage] = run(`
        (() => {
            const game = makeGame('Fighter', 'Guardian');
            const hazard = new Projectile(0, 0, 0, 0, 'hazard', 'red', 20, 'map_hazard');
            hazard.width = game.width;
            hazard.height = game.height;
            game.addProjectile(hazard);
            const [first, second] = [game.player1, game.player2];
            for (let frame = 0; frame < 12; frame++) game.checkCollisions();
            const damage = [first.maxHealth - first.health, second.maxHealth - second.health];
            second.isBlocking = true;
            second.damageReduction = 0.9;
            const before = second.health;
            second.takeDamage(100);
            damage.push(before - second.health);
            return damage;
        })()
    `);
    assert.equal(damage1, 20);
    assert.equal(damage2, 20);
    assert.ok(Math.abs(blockedDamage - 10) < 0.001);
});

test('double K.O. resolves by damage with an equal-damage draw', () => {
    const run = runtime();
    assert.equal(run(`makeGame().resolveWinner(true, true)`), 'draw');
    assert.equal(run(`
        (() => {
            const game = makeGame();
            game.roundStats.p2.damageDealt = 50;
            game.roundStats.p1.damageDealt = 25;
            return game.resolveWinner(true, true);
        })()
    `), 'p2');
});

test('trap detonation deals damage and melee hitboxes follow their owner', () => {
    const run = runtime();
    const [damage, travel] = run(`
        (() => {
            const game = makeGame('Trapper');
            const trapper = game.player1;
            trapper.ability1(game);
            const trap = game.projectiles[0];
            game.player2.x = trap.x;
            game.player2.y = trap.y - game.player2.height + 25;
            trapper.ability2(game);
            const before = game.player2.health;
            game.checkCollisions();
            const melee = new Projectile(trapper.x + 30, trapper.y, 0, 0, 'p1', 'red', 5, 'claw');
            game.addProjectile(melee);
            const x = melee.x;
            trapper.x += 40;
            game.followOwner(melee);
            return [before - game.player2.health, melee.x - x];
        })()
    `);
    assert.equal(damage, 25);
    assert.equal(travel, 40);
});

test('failed god commands do not spend charge or count as ultimates', () => {
    const run = runtime();
    const [uses, charge] = run(`
        (() => {
            const game = makeGame('Duelist');
            game.player1.activeGodSummon = { active: true, godType: 'obelisk' };
            game.player1.hand = [];
            game.player1.gainUltimateCharge(100);
            game.handleUltimateInput(game.player1, true, 'p1');
            return [game.roundStats.p1.ultimates, game.player1.ultimateCharge];
        })()
    `);
    assert.equal(uses, 0);
    assert.equal(charge, 100);
});

test('timed slows do not overwrite base speed and scheduled effects stop on destruction', () => {
    const run = runtime();
    const [speed, slow, restored, calls] = run(`
        (() => {
            const game = makeGame();
            const player = game.player1;
            player.speed += 2;
            const base = player.speed;
            player.addSlow('gravity', 0.5, 1);
            player.addSlow('mine', 0.7, 2);
            player.addVulnerability('flood', 0.3, 2);
            player.addVulnerability('flood', 0.3, 2);
            const slow = player.getSpeedFactor();
            player.updateStatusEffects(1.1);
            if (player.getSpeedFactor() !== 0.7 || player.getVulnerability() !== 0.3) throw new Error('Status effect stacked or expired early');
            player.updateStatusEffects(1);
            let calls = 0;
            game.schedule(0.5, () => calls++);
            game.updateTimers(0.25);
            game.destroy();
            game.updateTimers(1);
            return [base, slow, player.speed * player.getSpeedFactor(), calls];
        })()
    `);
    assert.equal(slow, 0.5);
    assert.equal(speed, restored);
    assert.equal(calls, 0);
});

test('knockback applies a push without immediately changing x', () => {
    const run = runtime();
    const [start, afterHit, afterStep] = run(`
        (() => {
            const game = makeGame();
            const player = game.player2;
            const start = player.x;
            player.applyKnockback(-80, { lift: false });
            const afterHit = player.x;
            game.step(Game.STEP);
            return [start, afterHit, player.x];
        })()
    `);
    assert.equal(start, afterHit);
    assert.ok(afterStep < afterHit && afterStep > start - 80);
});

test('Exodia is map-sized and cannot kill a full-health opponent on Titan Expanse', () => {
    const run = runtime();
    const [width, height, health] = run(`
        (() => {
            const game = makeGame('Duelist', 'Barbarian', { map: 'Titan Expanse' });
            const duelist = game.player1;
            duelist.exodiaPieces = 4;
            duelist.hand = [{ name: 'Exodia Piece', type: 'exodia', mana: 0 }];
            duelist.currentCard = duelist.hand[0];
            duelist.ability2(game);
            const attack = game.projectiles.find(p => p.type === 'exodia');
            game.checkCollisions();
            return [attack.width, attack.height, game.player2.health / game.player2.maxHealth];
        })()
    `);
    assert.equal(width, 2600);
    assert.equal(height, 1600);
    assert.ok(Math.abs(health - 0.45) < 0.001);
});

test('every registered fighter and preloaded sprite resolves', () => {
    const run = runtime();
    const paths = run(`
        (() => {
            for (const key of Roster.keys()) {
                const game = makeGame(key);
                if (game.player1.getClassKey() !== key) throw new Error(key + ' has incorrect class key');
                game.step(Game.STEP);
                game.destroy();
            }
            return Roster.allSpritePaths();
        })()
    `);
    for (const sprite of paths) assert.ok(fs.existsSync(path.join(root, sprite)), sprite);
});

test('Sniper criticals only execute low-health targets', () => {
    const run = runtime();
    const [fullHealthHit, lowHealthHit] = run(`
        (() => {
            const game = makeGame('Sniper', 'Barbarian');
            Math.random = () => 0;
            game.player1.mana = 100;
            game.player1.ability1(game);
            const shot = game.projectiles.find(p => p.type === 'snipe');
            const target = game.player2;
            game.resolveProjectileHit(shot, target);
            const high = target.health / target.maxHealth;
            target.health = target.maxHealth * 0.3;
            game.resolveProjectileHit(shot, target);
            return [high, target.health];
        })()
    `);
    assert.ok(Math.abs(fullHealthHit - 0.6) < 0.001);
    assert.equal(lowHealthHit, 0);
});

test('Broker, Gambler and Mahoraga have bounded abilities and boss health', () => {
    const run = runtime();
    const [inversion, immunity, bossHealth, expectedHealth] = run(`
        (() => {
            const broker = makeGame('Broker');
            broker.player1.brokerUltimate(broker);
            broker.projectiles.find(p => p.type === 'broker_syringe').onHit(broker.player2);
            Math.random = () => 0;
            const gambler = makeGame('Gambler');
            gambler.player1.gamblerUltimate(gambler);
            gambler.projectiles.find(p => p.type === 'roulette_wheel').onEnd();
            const story = makeGame('Fighter', 'Mahoraga', { storyBoss: true });
            const base = new Mahoraga(0, 0, 'red');
            return [broker.player2.invertedControlsTimer, gambler.player1.ultimateImmunityTimer,
                story.player2.maxHealth, (base.maxHealth + 60) * 2];
        })()
    `);
    assert.equal(inversion, 4);
    assert.equal(immunity, 10);
    assert.equal(bossHealth, expectedHealth);
});

test('AI fighters drop off a platform to recover their thrown spear', () => {
    const run = runtime();
    for (const fighter of ['Spearman', 'Lancer']) {
        // The enemy stands far to the right and the spear lies below to the left.
        const recovered = run(`
            (() => {
                const game = makeGame('${fighter}', 'Barbarian');
                const p1 = game.player1;
                const platform = game.platforms.find(p => p.y < game.floorY - 200);
                p1.x = platform.x + 20;
                p1.y = platform.y - p1.height;
                p1.facingDirection = -1;
                p1.mana = p1.maxMana;
                p1.ability2(game);
                const thrown = p1.disarmed;
                game.updateHazards = () => {};
                game.getInputFor = tag => tag === 'p1' ? game.getAIInput(p1, game.player2) : {};
                for (let i = 0; i < 300 && p1.disarmed; i++) game.step(Game.STEP);
                return thrown && !p1.disarmed;
            })()
        `);
        assert.equal(recovered, true, fighter);
    }
});

test('a spear that hits a wall falls to the floor, and Sniper cannot dash out of the arena', () => {
    const run = runtime();
    for (const fighter of ['Spearman', 'Lancer']) {
        const [height, floor, stopped] = run(`
            (() => {
                const game = makeGame('${fighter}');
                const p1 = game.player1;
                p1.x = 10;
                p1.y = 100;
                p1.facingDirection = -1;
                p1.mana = p1.maxMana;
                p1.ability2(game);
                const spear = game.projectiles.find(p => p.isSpear);
                for (let i = 0; i < 120; i++) spear.update(Game.STEP, game);
                return [spear.y + spear.height, game.floorY, spear.stopped];
            })()
        `);
        assert.equal(height, floor, fighter);
        assert.equal(stopped, true, fighter);
    }
    assert.equal(run(`
        (() => {
            const game = makeGame('Sniper');
            game.player1.x = 40;
            game.player1.facingDirection = -1;
            game.player1.mana = 100;
            game.player1.ability2(game);
            return game.player1.x;
        })()
    `), 0);
});

test('stage plans give bosses their home arena and mark elites, boss waves and chosen arenas', () => {
    const run = runtime();
    const result = run(`
        (() => {
            const rush = { bosses: ['Guardian', 'Sniper'] };
            const second = Modes.stagePlan('bossrush', 2, rush);
            const rogue = {};
            Modes.stagePlan('roguelike', 10, rogue);
            const wave = { stage: 5, arena: 'Random', twist: 'Random' };
            const rule = Modes.configureRound({ mode: 'survival', run: wave });
            const picked = Modes.configureRound({ mode: 'survival', run: { stage: 1, arena: 'Riftway', twist: 'Haste' } });
            return [second.map, second.modifier, rogue.plans.map(plan => plan.type[0]).join(''),
                rogue.plans.every((plan, i) => i === 0 || plan.map !== rogue.plans[i - 1].map),
                Modes.stagePlan('roguelike', 4, rogue) === rogue.plans[3], rule.bossPhase, rule.enemyStocks, picked.map, picked.modifier];
        })()
    `);
    assert.deepEqual(Array.from(result), ['Titan Expanse', 'Glass Cannon', 'nnenbnennb', true, true, true, 2, 'Riftway', 'Haste']);
});

test('run rewards offer unowned relics and boons apply once chosen', () => {
    const run = runtime();
    const result = run(`
        (() => {
            const state = { run: { relics: ['echo'], health: 0.4 }, talents: { p1: [] } };
            const offers = Modes.runOffers(state.run);
            const elite = Modes.offers(state.run, state, 4);
            for (const reward of [{ kind: 'boon', id: 'mend' }, { kind: 'boon', id: 'charge' }, { kind: 'relic', id: 'storm' }, { kind: 'talent', id: 'warheart' }]) {
                state.pendingReward = reward;
                Modes.applyReward(state);
            }
            return [offers.map(offer => offer.kind).join(), offers.some(offer => offer.id === 'echo'), elite.length,
                state.run.health, state.run.charged, state.run.relics.join(), state.talents.p1.join(), state.pendingReward];
        })()
    `);
    assert.deepEqual(Array.from(result), ['relic,relic,boon', false, 4, 0.75, true, 'echo,storm', 'warheart', null]);
});

test('new relics strike, reflect, slow, heal and revive without chaining into each other', () => {
    const run = runtime();
    const result = run(`
        (() => {
            const game = makeGame('Fighter', 'Barbarian', { relics: ['storm', 'thorns', 'frost', 'overflow', 'phoenix'] });
            const [p1, p2] = [game.player1, game.player2];
            p1.x = 300;
            p2.x = 400;
            const start = p2.health;
            for (let i = 0; i < 3; i++) game.dealDamage(p1, p2, 2);
            const storm = start - p2.health;
            const hits = game.roundStats.p1.hits;
            const before = p2.health;
            game.dealDamage(p2, p1, 20);
            const reflected = before - p2.health;
            game.performDodge(p1, 1);
            const slow = p2.getSpeedFactor();
            p1.health = 50;
            p1.mana = p1.maxMana;
            game.updateModeRules(1);
            const healed = p1.health - 50;
            p1.health = 0;
            game.processDefeats();
            const revived = p1.health / p1.maxHealth;
            const survived = game.stockCounts.p1;
            p1.health = 0;
            game.processDefeats();
            return [storm, hits, reflected, slow, healed, revived, survived, game.stockCounts.p1];
        })()
    `);
    assert.deepEqual(Array.from(result, value => Math.round(value * 100) / 100), [20, 3, 5, 0.5, 3, 0.35, 1, 0]);
});

test('nobody spawns inside a portal, and a tag-in shoves a nearby enemy away', () => {
    const run = runtime();
    const result = run(`
        (() => {
            const rift = makeGame('Fighter', 'Barbarian', { map: 'Riftway' });
            const start = rift.player1.x;
            rift.step(Game.STEP);
            const game = makeGame('Fighter', 'Barbarian', { teams: { p1: ['Fighter', 'Mage'], p2: ['Barbarian', 'Devil'] } });
            game.player1.x = 500;
            game.player2.x = 600;
            game.switchTeamMember('p1', false);
            const health = game.player2.health;
            for (let i = 0; i < 20; i++) game.step(Game.STEP);
            return [Math.abs(rift.player1.x - start) < 5, game.player2.x > 630, game.player2.health === health];
        })()
    `);
    assert.deepEqual(Array.from(result), [true, true, true]);
});

test('party twists run cleanly and moon gravity wears off', () => {

    const run = runtime();
    const result = run(`
        (() => {
            const game = makeGame('Fighter', 'Barbarian', { partyEvents: true });
            const base = game.gravityMultiplier;
            game.player2.health = game.player2.maxHealth * 0.5;
            for (const event of Game.PARTY_EVENTS) game.triggerPartyEvent(event);
            const during = game.gravityMultiplier;
            game.updateTimers(8.1);
            game.partyTimer = 0;
            game.updateModeRules(Game.STEP);
            return [during < base, game.potions.length >= 6, game.ultimateOrbs.length >= 3, game.hazardWarnings.length >= 4,
                game.player1.ultimateCharge >= 50, game.player2.health / game.player2.maxHealth, game.partyTimer];
        })()
    `);
    assert.deepEqual(Array.from(result), [true, true, true, true, true, 0.75, 18]);
    assert.equal(run(`
        (() => {
            const game = makeGame();
            Game.PARTY_EVENTS.find(event => event.name === 'MOON JUMP').run(game);
            game.updateTimers(8.1);
            return game.gravityMultiplier;
        })()
    `), 1);
});

test('daily challenges are repeatable, every goal can be judged and streaks count back from today', () => {
    const run = runtime();
    const result = run(`
        (() => {
            const first = Modes.daily('2026-12-21', true);
            const again = Modes.daily('2026-12-21', true);
            const game = makeGame();
            const goals = Modes.objectives.every(goal => typeof goal.live(game) === 'string'
                && typeof goal.met({ duration: 30, stats: game.roundStats }, game.player1) === 'boolean');
            const data = { daily: { '2026-12-18': { completed: true }, '2026-12-19:core': { completed: true }, '2026-12-20': { completed: true }, '2026-12-16': { completed: true } } };
            return [JSON.stringify(first) === JSON.stringify(again), ModifierPool.includes(first.modifier), !!Modes.objective(first.objective),
                goals, Progression.dailyStreak(data, '2026-12-21'), Progression.dailyStreak(data, '2026-12-23')];
        })()
    `);
    assert.deepEqual(Array.from(result), [true, true, true, true, 3, 0]);
});

test('the campaign visits every fighter except the Broker once, each with three lines of their own', () => {
    const run = runtime();
    const result = run(`
        (() => {
            const bosses = Story.roster();
            const lines = bosses.flatMap(key => Story.lines[key] || []);
            return [bosses.slice().sort().join() === Roster.keys().filter(key => key !== 'Broker').sort().join(),
                lines.length === bosses.length * 3, new Set(lines).size === lines.length,
                Story.place('Priest'), Story.place('Vader'), Story.say('Vader', 'intro'), Story.say('BerserkerZero', 'beaten')];
        })()
    `);
    assert.deepEqual(Array.from(result), [true, true, true, 'Boss 1 of 5', 'Final boss',
        '“Your ledger ends at my name.”', 'The black knight kneels. The helmet stays on.']);
});

test('story stars add up over several wins, keep the best result and ignore losses', () => {
    const run = runtime();
    const result = run(`
        (() => {
            const hurt = { health: 10, maxHealth: 100 };
            const healthy = { health: 50, maxHealth: 100 };
            const lost = Story.finish('Priest', 'p2', { duration: 5 }, healthy, 'Rookie');
            const afterLoss = Story.starCount();
            const first = Story.finish('Priest', 'p1', { duration: 40 }, hurt, 'Nightmare');
            const locked = Progression.cosmeticOptions('Priest').some(([id]) => id === 'crimson');
            const second = Story.finish('Priest', 'p1', { duration: 90 }, healthy, 'Rookie');
            const { time, level } = Story.record('Priest');
            Story.adopt(['Broker', 'Priest', 'Devil']);
            return [lost.outcome, afterLoss, first.outcome, first.gained.join(), locked, second.outcome, second.gained.join(), time, level,
                Progression.cosmeticOptions('Priest').some(([id]) => id === 'crimson'), Story.signed(), Story.starCount()];
        })()
    `);
    assert.deepEqual(Array.from(result), ['loss', 0, 'signed', 'win,fast', false, 'rematch', 'healthy', 40, 'Nightmare', true, 2, 4]);
});

test('each story chapter is announced once, the ending replays with the final boss, and both unlock rewards', () => {
    const run = runtime();
    const result = run(`
        (() => {
            const fight = key => Story.finish(key, 'p1', { duration: 30 }, { health: 1, maxHealth: 1 }, 'Adept');
            const results = Story.roster().map(fight);
            const earned = Progression.check();
            return [results.filter(result => result.chapterDone).map(result => result.key).join(), results.filter(result => result.finale).map(result => result.key).join(),
                fight('Barbarian').chapterDone, fight('Barbarian').finale, fight('Vader').finale, earned.join(), Progression.cosmeticOptions('Broker').map(([id]) => id).join()];
        })()
    `);
    assert.deepEqual(Array.from(result), ['Barbarian,Gambler,Duelist,Escanor,BerserkerStayNight,Vader', 'Vader', false, false, true,
        'Open for Business,Perfect Books,Paid in Full', 'default,crimson']);
});

test('a story boss speaks before the first try but not on a retry', () => {
    const run = runtime();
    const result = run(`
        (() => {
            const state = { mode: 'story', currentClasses: { p1: 'Broker', p2: 'Devil' } };
            const first = Modes.intro(state);
            state.storyResult = { key: 'Devil', outcome: 'loss' };
            const retry = Modes.intro(state);
            state.storyResult = { key: 'Priest', outcome: 'signed' };
            return [first.title, first.round, first.victory, first.line, retry.line, Modes.intro(state).line === first.line];
        })()
    `);
    assert.deepEqual(Array.from(result), ['CHAPTER I: OPENING BELL', 'Boss 2 of 5', 'CONTRACT SIGNED', '“You brought me a contract? I invented those.”', '', true]);
});

test('K.O. banners name the winner and the computer gets no confetti', () => {
    const run = runtime();
    const result = run(`
        (() => {
            const finish = (winner, cpu, introInfo) => {
                delete window.FX;
                const game = makeGame('Fighter', 'Devil');
                window.FX = { teamColor: () => '#ffffff', reducedMotion: true };
                let banner = '';
                let confetti = false;
                game.fx = { ko() {}, banner: text => { banner = text; }, confetti: () => { confetti = true; } };
                game.p2IsNPC = cpu;
                game.introInfo = introInfo;
                game.startKOSequence(winner, { p1: winner === 'p2', p2: winner === 'p1' });
                game.victoryFx({ winnerTag: winner, t: 1 });
                return banner + (confetti ? ' + confetti' : '');
            };
            return [finish('p1', true, { victory: 'CONTRACT SIGNED' }), finish('p1', true), finish('p2', true), finish('p2', false)];
        })()
    `);
    assert.deepEqual(Array.from(result), ['CONTRACT SIGNED + confetti', 'PLAYER 1 WINS + confetti', 'DEVIL WINS', 'PLAYER 2 WINS + confetti']);
});

test('Necromancer minion death refunds mana independently of constructor names', () => {

    const run = runtime();
    const mana = run(`
        (() => {
            const game = makeGame('Necromancer');
            game.player1.mana = 0;
            Object.defineProperty(Necromancer, 'name', { value: 'n' });
            new Minion(0, 0, 'p1', 'skeleton').die(game);
            return game.player1.mana;
        })()
    `);
    assert.equal(mana, 20);
});
