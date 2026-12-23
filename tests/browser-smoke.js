const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { createServer } = require('../server');
const server = createServer();

async function verify() {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const browser = await chromium.launch({ headless: true });
    try {
        const page = await browser.newPage({ viewport: { width: 1024, height: 640 } });
        const errors = [];
        let spriteFailureInjected = false;
        await page.route('**/imges/priest.png', async route => {
            if (!spriteFailureInjected) {
                spriteFailureInjected = true;
                await route.fulfill({ status: 404, body: 'Temporary image delivery failure' });
                return;
            }
            await route.continue();
        });
        page.on('pageerror', error => errors.push(error.message));
        page.on('console', message => {
            if (message.type() === 'error' &&
                !(spriteFailureInjected && message.location().url.endsWith('/imges/priest.png') && message.text().includes('404'))) errors.push(message.text());
        });
        page.on('response', response => {
            if (response.status() >= 400 && !response.url().endsWith('/favicon.ico') &&
                !(response.status() === 404 && spriteFailureInjected && response.url().endsWith('/imges/priest.png'))) errors.push(`${response.status()} ${response.url()}`);
        });
        const url = `http://127.0.0.1:${server.address().port}/`;
        await page.goto(url);
        assert.equal(await page.locator('script[src^="js/"]').count(), 0, 'Server delivers game scripts with the homepage');
        await page.waitForFunction(() => Roster.allSpritePaths().every(src => Assets.isReady(Assets.image(src))), null, { timeout: 45000 });
        await page.waitForFunction(() => Array.from(document.querySelectorAll('img[data-sprite]')).every(img => img.complete && img.naturalWidth > 0), null, { timeout: 15000 });
        assert.equal(spriteFailureInjected, true);
        await page.locator('#settings-btn').click();
        await page.locator('#settings-dialog').waitFor({ state: 'visible' });
        await page.locator('#setting-damageNumbers').uncheck();
        assert.equal(await page.evaluate(() => Settings.get('damageNumbers')), false);
        await page.locator('#key-bindings .binding-button').first().click();
        await page.keyboard.press('KeyQ');
        assert.equal(await page.evaluate(() => Input.bindings.p1.left), 'KeyQ');
        await page.locator('#reset-bindings').click();
        assert.equal(await page.evaluate(() => Input.bindings.p1.left), 'KeyA');
        if (await page.locator('#fullscreen-btn').isEnabled()) {
            await page.locator('#fullscreen-btn').click();
            await page.waitForFunction(() => !!document.fullscreenElement);
            await page.locator('#fullscreen-btn').click();
            await page.waitForFunction(() => !document.fullscreenElement);
        }
        await page.locator('#close-settings').click();
        await page.waitForFunction(() => Sound.ready() && Sound.music.name === 'menu');

        await page.locator('#anime-char-toggle').uncheck();
        await page.locator('#to-selection-btn').click();
        assert.equal(await page.locator('#p1-select .char-btn:visible').count(), 15);
        assert.equal(await page.locator('.map-btn canvas').count(), 10);
        await page.locator('#selection-back').click();
        await page.locator('#anime-char-toggle').check();
        await page.locator('#other-modes-btn').click();
        await page.locator('#training-mode-btn').click();
        assert.equal(await page.locator('#p1-select .char-btn:visible').count(), 38);
        await page.locator('#p1-select [data-char="Fighter"]').click();
        await page.locator('#p2-select [data-char="Barbarian"]').click();
        await page.locator('[data-map="Titan Expanse"] canvas').click();
        await page.locator('#start-btn').click();
        await page.waitForFunction(() => currentGame?.roundTimer > 0.1);
        assert.equal(await page.evaluate(() => currentGame.trainingMode && currentGame.mapName), 'Titan Expanse');
        assert.equal(await page.locator('.hud-ability').count(), 6);
        assert.equal(await page.locator('#training-panel').isVisible(), true);
        const fitted = await page.locator('#game-container').boundingBox();
        assert.ok(fitted.width <= 1024 && fitted.y >= 0 && fitted.y + fitted.height <= 640);
        await page.keyboard.down('KeyD');
        const x = await page.evaluate(() => currentGame.player1.x);
        await page.waitForTimeout(250);
        await page.keyboard.up('KeyD');
        assert.ok(await page.evaluate(() => currentGame.player1.x) > x);
        await page.locator('[data-dummy="jump"]').click();
        assert.equal(await page.evaluate(() => Game.trainingOptions.dummy), 'jump');
        await page.keyboard.press('Escape');
        await page.locator('#pause-screen').waitFor({ state: 'visible' });
        assert.ok((await page.locator('#pause-moves').innerText()).includes('Rapid Fire'));
        const timer = await page.evaluate(() => currentGame.roundTimer);
        await page.waitForTimeout(200);
        assert.equal(await page.evaluate(() => currentGame.roundTimer), timer);
        await page.locator('#pause-settings-btn').click();
        await page.locator('#setting-screenShake').fill('0');
        assert.equal(await page.evaluate(() => Settings.get('screenShake')), 0);
        await page.locator('#close-settings').click();
        await page.locator('#resume-btn').click();
        await page.waitForFunction(previous => currentGame.roundTimer > previous, timer);
        await page.setViewportSize({ width: 480, height: 800 });
        const mobileArena = await page.locator('#game-container').boundingBox();
        const mobileHealth = await page.locator('#p2-health').boundingBox();
        assert.ok(mobileArena.width <= 480 && mobileHealth.x + mobileHealth.width <= 480);
        await page.setViewportSize({ width: 1024, height: 640 });

        // Inject standard gamepad state to exercise movement and the Start button.
        await page.evaluate(() => {
            window.testPad = { index: 0, connected: true, axes: [1, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
            Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [window.testPad] });
        });
        const gamepadX = await page.evaluate(() => currentGame.player1.x);
        await page.waitForTimeout(250);
        assert.ok(await page.evaluate(() => currentGame.player1.x) > gamepadX);
        await page.evaluate(() => { window.testPad.axes[0] = 0; window.testPad.buttons[9].pressed = true; });
        await page.locator('#pause-screen').waitFor({ state: 'visible' });
        await page.evaluate(() => { window.testPad.buttons[9].pressed = false; });
        await page.locator('#quit-match-btn').click();
        await page.locator('#title-screen').waitFor({ state: 'visible' });
        assert.equal(await page.evaluate(() => currentGame === null), true);
        assert.equal(await page.locator('#training-panel').isVisible(), false);

        await page.locator('#to-selection-btn').click();
        await page.locator('[data-map="Central Arena"] canvas').click();
        await page.locator('[data-modifier="None"]').click();
        await page.locator('#match-format').selectOption('3');
        await page.locator('#start-btn').click();
        assert.equal(await page.locator('#talent-draft-screen').isVisible(), false);
        assert.equal(await page.evaluate(() => currentGame.player1.talentIds.length + currentGame.player2.talentIds.length), 0);
        assert.equal(await page.evaluate(() => !!currentGame.countdown), true);
        assert.equal(await page.evaluate(() => currentGame.roundTimer), 0);
        assert.equal(await page.evaluate(() => matchState.targetWins), 2);
        // Let an actual simultaneous defeat run through the K.O. sequence.
        await page.waitForFunction(() => !currentGame.countdown);
        await page.evaluate(() => {
            currentGame.player1.health = 0;
            currentGame.player2.health = 0;
        });
        await page.locator('#shop-screen').waitFor({ state: 'visible' });
        assert.equal(await page.evaluate(() => matchState.score.p1 + matchState.score.p2), 0);
        assert.equal(await page.locator('#shop-screen .shop-container').isVisible(), false);
        await page.locator('#shop-continue').click();
        await page.evaluate(() => currentGame.roundOver('p1'));
        await page.locator('#shop-continue').click();
        await page.evaluate(() => currentGame.roundOver('p1'));
        await page.locator('#game-over').waitFor({ state: 'visible' });
        assert.match(await page.locator('#winner-text').innerText(), /2 – 0/);
        await page.locator('#game-over-menu').click();
        await page.locator('#other-modes-btn').click();
        await page.locator('[data-mode="party"]').click();
        await page.locator('#start-btn').click();
        for (let pick = 0; pick < 6; pick++) await page.locator('.talent-btn:not([data-talent="vital-spark"])').first().click();
        await page.locator('#draft-start-fight').click();
        await page.evaluate(() => currentGame.roundOver('p1'));
        assert.equal(await page.locator('#shop-screen .shop-container').isVisible(), true);
        await page.locator('#shop-p1 [data-upgrade="health"]').click();
        assert.equal(await page.evaluate(() => matchState.upgrades.p1.health), 1);
        await page.locator('#shop-quit').click();
        await page.locator('#other-modes-btn').click();
        await page.locator('[data-mode="roguelike"]').click();
        await page.locator('#start-btn').click();
        assert.equal(await page.evaluate(() => matchState.run.stage), 1);
        await page.evaluate(() => currentGame.roundOver('p1'));
        assert.equal(await page.locator('#run-reward-options button').count(), 3);
        assert.equal(await page.locator('#run-progress .route-fighter').count(), 10);
        await page.locator('#run-reward-options button').first().click();
        await page.locator('#run-reward-options button').nth(1).click();
        assert.equal(await page.locator('#run-reward-options .selected').count(), 1);
        await page.locator('#run-reward-options button').first().click();
        assert.equal(await page.evaluate(() => matchState.run.relics.length), 0);
        await page.locator('#shop-continue').click();
        assert.equal(await page.evaluate(() => matchState.run.stage), 2);
        assert.equal(await page.evaluate(() => currentGame.relics.size), 1);
        await page.evaluate(() => currentGame.roundOver('p2'));
        await page.locator('#shop-quit').click();
        await page.locator('#other-modes-btn').click();
        await page.locator('[data-mode="tag"]').click();
        await page.locator('#start-btn').click();
        assert.equal(await page.evaluate(() => currentGame.stockCounts.p1), 3);
        await page.evaluate(() => currentGame.switchTeamMember('p1', false));
        assert.equal(await page.evaluate(() => currentGame.teams.p1.active), 1);
        await page.evaluate(() => currentGame.roundOver('p1'));
        await page.locator('#shop-quit').click();
        // Run modes keep their own stage progression and standard fights keep a clean loadout.
        for (const mode of ['bossrush', 'survival']) {
            await page.locator('#other-modes-btn').click();
            await page.locator(`[data-mode="${mode}"]`).click();
            await page.locator('#start-btn').click();
            await page.evaluate(() => currentGame.roundOver('p1'));
            if (mode === 'bossrush') await page.locator('#run-reward-options button').first().click();
            await page.locator('#shop-continue').click();
            assert.equal(await page.evaluate(() => matchState.run.stage), 2);

            await page.evaluate(() => currentGame.roundOver('p2'));
            await page.locator('#game-over-menu').click();
        }
        await page.locator('#other-modes-btn').click();
        await page.locator('[data-mode="tournament"]').click();
        await page.locator('#p2-npc-mode').uncheck();
        await page.locator('#start-btn').click();
        for (let round = 0; round < 3; round++) {
            await page.evaluate(() => currentGame.roundOver('p1'));
            if (round < 2) await page.locator('#shop-continue').click();
        }
        assert.match(await page.locator('#winner-text').innerText(), /wins the tournament/);
        await page.locator('#game-over-menu').click();
        await page.locator('#other-modes-btn').click();
        await page.locator('[data-mode="daily"]').click();
        assert.equal(await page.locator('#p1-select .char-btn:disabled').count(), 38);
        await page.locator('#start-btn').click();
        await page.evaluate(() => currentGame.roundOver('p1'));
        await page.locator('#game-over-menu').click();
        await page.locator('#achievements-btn').click();
        assert.equal(await page.locator('.mastery-card').count(), 38);
        assert.ok(await page.locator('.achievement-card.earned').count() > 0);
        await page.locator('#mastery-search').fill('Fighter');
        assert.equal(await page.locator('.mastery-card').count(), 1);
        await page.locator('#mastery-search').fill('');
        await page.locator('#achievements-back').click();
        await page.locator('#story-mode-btn').click();
        assert.equal(await page.locator('#p1-select [data-char="Broker"]').evaluate(button => button.classList.contains('selected')), true);
        assert.equal(await page.locator('#p2-select [data-char="Priest"]').evaluate(button => button.classList.contains('selected')), true);
        assert.equal(await page.locator('.story-node').count(), 5);
        assert.equal(await page.locator('#story-boss h3').innerText(), 'Priest');
        assert.equal(await page.locator('#map-selection').isVisible(), false);
        assert.equal(await page.locator('#start-btn').innerText(), 'Fight Priest');
        await page.locator('#start-btn').click();
        await page.evaluate(() => currentGame.roundOver('p2'));
        assert.equal(await page.locator('#round-panel-title').innerText(), 'Contract Refused');
        await page.locator('#shop-continue').click();
        await page.evaluate(() => currentGame.roundOver('p1'));
        assert.equal(await page.locator('#round-panel-title').innerText(), 'Contract Signed');
        assert.equal(await page.locator('#shop-continue').innerText(), 'Next: Devil');
        await page.locator('#story-map-btn').click();
        assert.equal(await page.locator('.story-node.rematch').count(), 1);
        assert.equal(await page.locator('#start-btn').innerText(), 'Fight Devil');
        await page.locator('#selection-back').click();

        // Verify every fighter can render on the largest map during countdown and combat.
        const roster = await page.evaluate(() => {
            const canvas = document.getElementById('gameCanvas');
            const keys = Roster.keys();
            for (const key of keys) {
                const game = new Game(canvas.getContext('2d'), Roster.classFor(key), Barbarian, 'Titan Expanse', false);
                game.draw();
                game.countdown = null;
                game.player1.mana = game.player1.maxMana;
                game.player1.gainUltimateCharge(100);
                game.input.keys.KeyF = true;
                game.input.keys.KeyG = true;
                game.input.keys.KeyR = true;
                game.step(Game.STEP);
                game.draw();
                game.input.releaseAll();
                game.destroy();
            }
            return keys.length;
        });
        assert.equal(roster, 38);
        await page.reload();
        assert.equal(await page.evaluate(() => Settings.get('damageNumbers')), false);
        if (process.env.MANABRAWL_TEST_ONLINE === '1') {
            const guest = await browser.newPage({ viewport: { width: 1024, height: 640 } });
            guest.on('pageerror', error => errors.push(error.message));
            await guest.goto(url);
            for (const room of [page, guest]) {
                await room.locator('#other-modes-btn').click();
                await room.locator('[data-mode="online"]').click();
            }
            await page.locator('#online-host').click();
            await page.locator('#online-controls').waitFor({ state: 'visible' });
            const code = await page.locator('#online-code-out').inputValue();
            assert.match(code, /^[A-Z2-9]{6}$/);
            assert.equal(await page.locator('#online-player-count').textContent(), '1 / 2');
            await guest.locator('#online-code-in').fill(code.toLowerCase());
            await guest.locator('#online-join').click();
            await guest.locator('#online-controls').waitFor({ state: 'visible' });
            await page.waitForFunction(() => document.getElementById('online-player-count').textContent === '2 / 2');
            await page.waitForFunction(() => Online.channel?.readyState === 'open' && !!Online.guestFighter);
            await page.locator('#online-start').click();
            await guest.waitForFunction(() => Online.playing);
            await page.evaluate(() => { currentGame.countdown = null; });
            const startX = await page.evaluate(() => currentGame.player2.x);
            await guest.keyboard.down('KeyA');
            await page.waitForFunction(x => currentGame.player2.x < x - 5, startX);
            await guest.keyboard.up('KeyA');
            await page.evaluate(() => currentGame.roundOver('p1'));
            await guest.waitForFunction(() => !Online.playing);
            await guest.close();
            await page.locator('#game-over-menu').click();
            console.log('Peer-to-peer room connected and guest input moved the remote fighter.');
        }
        assert.deepEqual(errors, []);
        console.log('Browser smoke passed: settings, key rebinding, audio, roster, maps, training, gamepad, pause, match flow, story setup, and all 38 fighters.');
    } finally {
        await browser.close();
    }
}

verify().catch(error => {
    console.error(error);
    process.exitCode = 1;
}).finally(() => server.close());
