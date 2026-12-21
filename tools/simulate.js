// Headless AI-vs-AI round robin: finds crashes, broken state and balance outliers.
// Usage: node tools/simulate.js [rounds per ordered pairing = 2] [seed = 1]
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { Worker, isMainThread, parentPort, workerData } = require('node:worker_threads');

const root = path.resolve(__dirname, '..');

// Plays every pairing whose index belongs to this shard. Each pairing has its own seed,
// so results don't depend on how many workers run.
function simulate({ rounds, seed, shard, shards }) {
    const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    const skip = new Set(['js/main.js', 'js/menus.js', 'js/audio.js', 'js/fx.js', 'js/projectile_fx.js', 'js/map_fx.js']);
    const results = [];
    const problems = [];
    const context = vm.createContext({
        setTimeout, clearTimeout, navigator: {}, results, problems, rounds, seed, shard, shards,
        console: { ...console, error: (label, error) => problems.push(`${label} ${error?.stack?.split('\n').slice(0, 2).join(' ') || ''}`) }
    });
    context.window = context;
    for (const [, script] of html.matchAll(/<script src="(js\/[^"?]+)/g)) {
        if (!skip.has(script)) vm.runInContext(fs.readFileSync(path.join(root, script), 'utf8'), context, { filename: script });
    }
    vm.runInContext(`{
        let state = 0;
        Math.random = () => {
            state = (state + 0x6D2B79F5) | 0;
            let t = Math.imul(state ^ (state >>> 15), 1 | state);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
        const check = (game, player) => {
            const key = player.getClassKey();
            for (const field of ['x', 'y', 'vx', 'vy', 'health', 'mana', 'ultimateCharge']) {
                if (!Number.isFinite(player[field])) throw new Error(key + '.' + field + ' is not finite');
            }
            if (player.x < -5 || player.x + player.width > game.width + 5 || player.y > game.floorY) throw new Error(key + ' left the arena');
        };
        const keys = Roster.keys();
        const pairs = keys.flatMap(a => keys.filter(b => b !== a).map(b => [a, b]));
        pairs.forEach(([a, b], index) => {
            if (index % shards !== shard) return;
            state = seed * 1000003 + index * 7919;
            for (let round = 0; round < rounds; round++) {
                try {
                    let result = null;
                    const game = new Game({ canvas: { width: 1280, height: 800 } }, Roster.classFor(a), Roster.classFor(b), 'Random', false,
                        { countdown: false, combatFeatures: true, timeLimit: 90, onRoundEnd: (winner, info) => { result = { winner, info }; } });
                    // Neither side is flagged as the NPC, so both get identical AI settings and no stat bonuses.
                    game.getInputFor = tag => tag === 'p1' ? game.getAIInput(game.player1, game.player2) : game.getAIInput(game.player2, game.player1);
                    for (let step = 0; step < 100 * 60 && game.running; step++) {
                        game.step(Game.STEP);
                        check(game, game.player1);
                        check(game, game.player2);
                        if (game.projectiles.length > 400) throw new Error('projectile leak');
                    }
                    if (!result) throw new Error('round never ended');
                    results.push([a, b, result.winner, result.info.reason, result.info.duration,
                        result.info.stats.p1.damageDealt, result.info.stats.p2.damageDealt]);
                } catch (error) {
                    problems.push(a + ' vs ' + b + ': ' + error.stack.split('\\n').slice(0, 2).join(' '));
                }
            }
        });
    }`, context);
    return { results, problems };
}

function report(parts) {
    const stats = {};
    const reasons = {};
    for (const [a, b, winner, reason, seconds, damage1, damage2] of parts.flatMap(part => part.results)) {
        reasons[reason] = (reasons[reason] || 0) + 1;
        for (const [key, tag, damage] of [[a, 'p1', damage1], [b, 'p2', damage2]]) {
            const s = stats[key] ||= { rounds: 0, points: 0, damage: 0, seconds: 0 };
            s.rounds += 1;
            s.points += winner === tag ? 1 : winner === 'draw' ? 0.5 : 0;
            s.damage += damage;
            s.seconds += seconds;
        }
    }
    const rows = Object.entries(stats).sort(([, a], [, b]) => b.points / b.rounds - a.points / a.rounds);
    console.log('win %  damage  seconds  fighter');
    for (const [fighter, s] of rows) {
        const cells = [100 * s.points / s.rounds, s.damage / s.rounds, s.seconds / s.rounds].map(value => String(Math.round(value)));
        console.log(`${cells[0].padStart(5)}  ${cells[1].padStart(6)}  ${cells[2].padStart(7)}  ${fighter}`);
    }
    console.log('Round endings:', JSON.stringify(reasons));
    const problems = parts.flatMap(part => part.problems);
    if (!problems.length) return console.log('No crashes or invalid state.');
    console.log(`Problems (${problems.length}):`);
    problems.slice(0, 20).forEach(problem => console.log('  ' + problem));
    process.exitCode = 1;
}

if (isMainThread) {
    const rounds = Number(process.argv[2]) || 2;
    const seed = Number(process.argv[3]) || 1;
    // Half the cores at most, so the computer stays usable.
    const shards = Math.max(1, Math.min(4, Math.floor(os.cpus().length / 2)));
    Promise.all(Array.from({ length: shards }, (_, shard) => new Promise((resolve, reject) => {
        const worker = new Worker(__filename, { workerData: { rounds, seed, shard, shards } });
        worker.once('message', resolve);
        worker.once('error', reject);
    }))).then(report);
} else {
    parentPort.postMessage(simulate(workerData));
}
