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
