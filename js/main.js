const charMap = Object.fromEntries(Roster.keys().map(key => [key, Roster.classFor(key)]));

const upgradeCosts = { health: 2, mana: 2, speed: 3, damage: 3, potionPower: 2, potionDrops: 2, ultimateFocus: 4 };
const STORY_STORAGE_KEY = 'manaBrawlStoryUnlocks';
const REWARD_STORAGE_KEY = 'manaBrawlRewards';
const STORY_BASE_ORDER = [
    'Priest',
    'Devil',
    'Fighter',
    'Mage',
    'Barbarian',
    'Spearman',
    'Necromancer',
    'Assassin',
    'Trapper',
    'Gambler',
    'Sniper',
    'Alchemist',
    'Guardian',
    'GravityMage',
    'Duelist'
];

let p1Selected = null;
let p2Selected = null;
let selectedMap = 'Random';
let selectedModifier = 'Random';
let selectedGameSpeed = 'Normal';
let selectedStocks = 1;
let selectedMatchFormat = '3';
let selectedMode = 'play';
let selectedRoundTime = 90;
let storyDifficulty = 'Nightmare';
let p2IsNPC = false;
let selectedNPCLevel = 'Adept';
let currentGame = null;
let matchState = null;
let draftState = null;
let randomClassMode = false;
let applyingRandomSelection = false;
let storyMode = false;
let trainingMode = false;
let storyUnlockedClasses = new Set(['Broker']);
let storyCurrentOpponent = null;
let storySelectedOpponent = null;
let unlockedRewards = new Set();

function isAnimeClass(className) {
    return Roster.isCrossover(className);
}

function randomizeClasses() {
    if (storyMode) return;
    randomClassMode = selectedMode === 'play' || selectedMode === 'party';
    applyingRandomSelection = true;
    let classes = Object.keys(charMap);
    
    const animeToggle = document.getElementById('anime-char-toggle');
    if (animeToggle && !animeToggle.checked) {
        classes = classes.filter(c => !isAnimeClass(c));
    }

    const p1Char = classes[Math.floor(Math.random() * classes.length)];
    const p2Char = classes[Math.floor(Math.random() * classes.length)];

    document.querySelectorAll('#p1-select .char-btn').forEach(btn => {
        if (btn.getAttribute('data-char') === p1Char) btn.click();
    });
    document.querySelectorAll('#p2-select .char-btn').forEach(btn => {
        if (btn.getAttribute('data-char') === p2Char) btn.click();
    });
    applyingRandomSelection = false;
    updateRandomClassHint();
}

function updateInfo(player, charName) {
    const infoDiv = document.getElementById(`${player}-info`);
    const info = Roster.info(charName);
    const ultimate = Roster.ultimate(charName);
    const meta = getCharacterMeta(charName);
    const rewardText = unlockedRewards.has(charName)
        ? `<div class="ability reward-line"><strong>Reward:</strong> ${getRewardName(charName)}</div>`
        : '';
    if (info) {
        infoDiv.innerHTML = `
            <div class="char-info-tags">
                <span>${meta.role}</span>
                <span>${meta.difficulty}</span>
            </div>
            <div class="ability"><strong>Passive:</strong> ${info.passive.replace(/^Passive:\s*/i, '')}</div>
            <div class="ability"><strong>Ability 1 (${Input.keyLabel(player, 'attack1')}):</strong> ${info.a1}</div>
            <div class="ability"><strong>Ability 2 (${Input.keyLabel(player, 'attack2')}):</strong> ${info.a2}</div>
            <div class="ability"><strong>Ultimate (${Input.keyLabel(player, 'ultimate')}):</strong> ${ultimate ? `${ultimate.name} - ${ultimate.description}` : 'Arcane Burst when fully charged.'}</div>
            <div class="char-card-stats">${[['HP', 'hp'], ['Mana', 'mana'], ['Speed', 'speed'], ['Range', 'range'], ['Damage', 'damage'], ['Scaling', 'scaling']].map(([label, key]) => `<div><span>${label}</span><div>${renderStatPips(meta.stats[key])}</div></div>`).join('')}</div>
            ${rewardText}
        `;
    }
}

function getCharacterMeta(className) {
    return Roster.meta(className);
}

function getCharacterSpritePath(className) {
    return Roster.spritePath(className);
}

function renderStatPips(value) {
    const filled = Math.max(0, Math.min(5, Math.round(value || 0)));
    return Array.from({ length: 5 }, (_, index) => `<span class="${index < filled ? 'filled' : ''}"></span>`).join('');
}

function decorateCharacterButtons() {
    document.querySelectorAll('.char-btn[data-char]').forEach(btn => {
        const className = btn.getAttribute('data-char');
        const meta = getCharacterMeta(className);
        const displayName = formatClassName(className);
        const reward = unlockedRewards.has(className) ? getRewardName(className) : '';
        btn.innerHTML = `
            <div class="char-card-head">
                <img class="char-card-portrait" src="${getCharacterSpritePath(className)}" alt="">
                <div class="char-card-main">
                    <strong>${displayName}</strong>
                    <span>${meta.role} | ${meta.difficulty}</span>
                </div>
                ${reward ? '<div class="char-card-reward" title="Reward unlocked">★</div>' : ''}
            </div>
        `;
    });
}

function buildCharacterGrids() {
    document.querySelectorAll('.character-grid').forEach(grid => {
        Roster.keys().forEach(key => {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = `char-btn${isAnimeClass(key) ? ' anime-char' : ''}`;
            button.dataset.char = key;
            grid.appendChild(button);
        });
    });
}

function updateControlHints() {
    if (p1Selected) updateInfo('p1', p1Selected);
    if (p2Selected) updateInfo('p2', p2Selected);
    const hint = document.getElementById('control-hint');
    if (hint) hint.textContent = `Double-tap left or right to dodge. Ultimates: ${Input.keyLabel('p1', 'ultimate')} / ${Input.keyLabel('p2', 'ultimate')}. Esc pauses.`;
}

function checkStart() {
    const startBtn = document.getElementById('start-btn');
    const canStartStory = storyMode
        && p1Selected
        && p2Selected
        && storyUnlockedClasses.has(p1Selected)
        && canSelectStoryBoss(p2Selected);
    startBtn.disabled = storyMode ? !canStartStory : !(p1Selected && p2Selected);
}

function updateRandomClassHint() {
    const hint = document.getElementById('random-class-hint');
    if (!hint) return;
    hint.textContent = randomClassMode
        ? 'Random classes are locked in: both players reroll every round.'
        : '';
}

function getModifierInfo(modifier) {
    return window.ModifierDescriptions?.[modifier] || window.ModifierDescriptions?.None;
}

function updateModifierDescription(modifier) {
    const description = document.getElementById('modifier-description');
    const info = getModifierInfo(modifier);
    if (description && info) {
        description.innerHTML = `<strong>${info.name}:</strong> ${info.description}`;
    }
}

function getGameSpeedInfo(speed) {
    return window.GameSpeedDefinitions?.[speed] || window.GameSpeedDefinitions?.Normal || {
        name: speed || 'Normal',
        description: 'Standard health and damage.',
        healthMultiplier: 1,
        damageMultiplier: 1,
        timeScale: 1
    };
}

function updateGameSpeedDescription(speed) {
    const description = document.getElementById('game-speed-description');
    const info = getGameSpeedInfo(speed);
    if (description && info) {
        description.innerHTML = `<strong>${info.name}:</strong> ${info.description}`;
    }
}

function updateStockDescription() {
    const value = document.getElementById('stock-value');
    const description = document.getElementById('stock-description');
    if (value) value.textContent = selectedStocks === 1 ? '1 life' : `${selectedStocks} lives`;
    if (description) {
        description.textContent = selectedStocks === 1
            ? 'Classic rounds: one KO decides the round.'
            : `Each fighter has ${selectedStocks} lives before the round ends.`;
    }
}

function getNPCLevelInfo(level) {
    return window.NPCLevelDefinitions?.[level] || window.NPCLevelDefinitions?.Adept || {
        name: level || 'Adept',
        description: 'Balanced NPC behavior.',
        ai: {},
        upgradePriority: ['damage', 'health', 'mana', 'speed']
    };
}

function updateNPCLevelDescription() {
    const description = document.getElementById('npc-level-description');
    const info = getNPCLevelInfo(selectedNPCLevel);
    if (description && info) description.textContent = info.description || '';
}

function updateNPCLevelVisibility() {
    const panel = document.getElementById('npc-level-panel');
    if (panel) panel.style.display = p2IsNPC ? 'flex' : 'none';
    updateNPCLevelDescription();
}

function resolveRoundModifier(mode, previousModifier = null) {
    const modifierPool = window.ModifierPool || ['None', 'Low Gravity', 'Heavy Gravity', 'Arcane Surge', 'Mana Drought', 'Sudden Death', 'Orb Storm', 'Ultimate Fever', 'Haste', 'Glass Cannon', 'Hazard Rush'];
    if (mode !== 'Random') return mode;

    const available = modifierPool.filter(modifier => modifier !== previousModifier);
    const pool = available.length > 0 ? available : modifierPool;
    return pool[Math.floor(Math.random() * pool.length)];
}

function getStoryRoster() {
    const orderedClasses = [...STORY_BASE_ORDER, ...(window.AnimeCharacterNames || [])];
    const orderedSet = new Set(orderedClasses);
    const fallbackClasses = Object.keys(charMap).filter(className => className !== 'Broker' && !orderedSet.has(className));
    return [...orderedClasses, ...fallbackClasses].filter(className => charMap[className] && className !== 'Broker');
}

function getUnlockedStoryBosses() {
    return getStoryRoster().filter(className => storyUnlockedClasses.has(className));
}

function loadStoryProgress() {
    storyUnlockedClasses = new Set(['Broker']);
    loadRewards();
    try {
        const saved = JSON.parse(window.localStorage.getItem(STORY_STORAGE_KEY) || '[]');
        saved.forEach(className => {
            if (charMap[className]) storyUnlockedClasses.add(className);
        });
    } catch (error) {
        storyUnlockedClasses = new Set(['Broker']);
    }
}

function saveStoryProgress() {
    try {
        window.localStorage.setItem(STORY_STORAGE_KEY, JSON.stringify([...storyUnlockedClasses]));
    } catch (error) {
        // Story progress still works for the current session if storage is unavailable.
    }
}

function loadRewards() {
    unlockedRewards = new Set();
    try {
        const saved = JSON.parse(window.localStorage.getItem(REWARD_STORAGE_KEY) || '[]');
        saved.forEach(className => {
            if (charMap[className]) unlockedRewards.add(className);
        });
    } catch (error) {
        unlockedRewards = new Set();
    }
    renderUnlockablesPanel();
}

function saveRewards() {
    try {
        window.localStorage.setItem(REWARD_STORAGE_KEY, JSON.stringify([...unlockedRewards]));
    } catch (error) {
        // Cosmetic rewards can still be shown for the current session.
    }
}

function getRewardName(className) {
    return window.UnlockableRewards?.[className] || `${formatClassName(className)} Badge`;
}

function awardStoryReward(className) {
    if (!className || unlockedRewards.has(className)) return null;
    unlockedRewards.add(className);
    saveRewards();
    renderUnlockablesPanel();
    return getRewardName(className);
}

function renderUnlockablesPanel() {
    const lists = document.querySelectorAll('.unlockables-list');
    if (!lists.length) return;

    const rewardEntries = Object.keys(window.UnlockableRewards || {})
        .filter(className => charMap[className])
        .sort((a, b) => getStoryRoster().indexOf(a) - getStoryRoster().indexOf(b));

    const markup = rewardEntries.map(className => {
        const unlocked = unlockedRewards.has(className);
        const classLabel = formatClassName(className);
        const rule = getStoryBossRule(className);
        const status = unlocked ? 'Unlocked' : 'Locked';
        const requirement = `Beat ${classLabel} in Story Mode`;
        const detail = rule ? `${rule.map} | ${rule.modifier}` : 'Story Mode boss fight';
        return `
            <div class="unlockable-item ${unlocked ? 'unlocked' : 'locked'}">
                <div class="unlockable-top">
                    <strong>${getRewardName(className)}</strong>
                    <span>${status}</span>
                </div>
                <div class="unlockable-class">${classLabel}</div>
                <div class="unlockable-how">${requirement}</div>
                <div class="unlockable-detail">${detail}</div>
            </div>
        `;
    }).join('');

    lists.forEach(list => {
        list.innerHTML = markup;
    });
}

function getNextStoryOpponent() {
    return getStoryRoster().find(className => !storyUnlockedClasses.has(className)) || null;
}

function getStoryBossSelectionStatus(className) {
    if (!className || className === 'Broker') return 'locked';
    if (storyUnlockedClasses.has(className)) return 'rematch';
    if (getStoryRoster().filter(key => !storyUnlockedClasses.has(key)).slice(0, 3).includes(className)) return 'next';
    return 'locked';
}

function canSelectStoryBoss(className) {
    const status = getStoryBossSelectionStatus(className);
    return status === 'next' || status === 'rematch';
}

function selectStoryOpponent(preferredOpponent = null) {
    storyCurrentOpponent = getNextStoryOpponent();
    const rematchBosses = getUnlockedStoryBosses();
    const fallbackOpponent = storyCurrentOpponent || rematchBosses[0] || null;
    storySelectedOpponent = canSelectStoryBoss(preferredOpponent) ? preferredOpponent : fallbackOpponent;
    p2Selected = storySelectedOpponent;
    return storySelectedOpponent;
}

function selectStoryBossForFight(className) {
    if (!canSelectStoryBoss(className)) return false;
    storySelectedOpponent = className;
    selectCharacterForPlayer('p2', className);
    updateStorySelectionUI();
    return true;
}

function getStoryBossRule(className) {
    return window.StoryBossRules?.[className] || {
        map: 'Central Arena',
        modifier: 'None'
    };
}

function storyProgressText() {
    const total = getStoryRoster().length + 1;
    return `${storyUnlockedClasses.size} / ${total} classes unlocked`;
}

function updateStorySelectionUI() {
    const runMode = Modes.isRun(selectedMode);
    const daily = selectedMode === 'daily';
    document.getElementById('match-format-selection').hidden = storyMode || trainingMode || runMode || selectedMode === 'quick';
    document.getElementById('modifier-selection').hidden = storyMode || trainingMode || daily;
    document.getElementById('stock-selection').hidden = trainingMode || runMode || selectedMode === 'tag';
    document.getElementById('round-time-selection').hidden = trainingMode || daily;
    document.getElementById('game-speed-selection').hidden = trainingMode || daily;
    document.querySelector('.npc-toggle').hidden = trainingMode || Modes.solo(selectedMode);
    document.querySelector('#p2-select h2').textContent = trainingMode ? 'Training Dummy' : 'Player 2';
    document.getElementById('start-btn').textContent = trainingMode ? 'Start Training' : 'Start Fight';
    document.getElementById('selection-screen').querySelector('h1').textContent = selectedMode === 'play' ? 'Select Your Fighter' : Modes.label(selectedMode) + ' Setup';
    const activeMap = storyMode ? getStoryBossRule(storySelectedOpponent).map : daily ? (Modes.dailySetup || Modes.daily()).map : selectedMap;
    document.querySelectorAll('.map-btn').forEach(button => {
        button.disabled = storyMode || daily;
        button.classList.toggle('selected', button.dataset.map === activeMap);
    });
    updateMapDescription(activeMap);
    const status = document.getElementById('story-mode-status');
    if (status) {
        if (storyMode) {
            const nextName = storyCurrentOpponent ? formatClassName(storyCurrentOpponent) : 'All cleared';
            const selectedName = storySelectedOpponent ? formatClassName(storySelectedOpponent) : 'None';
            const selectedLabel = storyUnlockedClasses.has(storySelectedOpponent) ? 'Rematch boss' : 'Available boss';
            const rule = storySelectedOpponent ? getStoryBossRule(storySelectedOpponent) : null;
            const ruleText = rule ? ` Map: <strong>${rule.map}</strong>. Modifier: <strong>${rule.modifier}</strong>.` : '';
            status.style.display = 'block';
            status.innerHTML = `<strong>Story Mode:</strong> Defeat bosses to unlock them. Next unlock: <strong>${nextName}</strong>. ${selectedLabel}: <strong>${selectedName}</strong>.${ruleText} Choose a difficulty and an available boss. ${storyProgressText()}.`;
        } else {
            status.style.display = 'none';
            status.textContent = '';
        }
    }

    document.querySelectorAll('#p1-select .char-btn').forEach(btn => {
        const className = btn.getAttribute('data-char');
        const locked = storyMode && !storyUnlockedClasses.has(className);
        btn.classList.toggle('locked', locked);
        btn.disabled = daily;
        btn.setAttribute('title', locked ? 'Locked in Story Mode. Defeat this class to unlock it.' : '');
    });

    decorateCharacterButtons();
    renderUnlockablesPanel();

    const fixedOpponent = ['bossrush', 'survival', 'daily'].includes(selectedMode);
    document.querySelector('#p2-select .character-grid').hidden = fixedOpponent;
    document.querySelector('#p2-select h2').textContent = fixedOpponent ? 'Opponent' : 'Player 2';
    document.querySelectorAll('#p2-select .char-btn').forEach(btn => {
        const className = btn.getAttribute('data-char');
        const bossStatus = getStoryBossSelectionStatus(className);
        btn.classList.toggle('locked', storyMode && bossStatus === 'locked');
        btn.disabled = daily || ['bossrush', 'survival'].includes(selectedMode);
        btn.classList.toggle('story-next', storyMode && bossStatus === 'next');
        btn.classList.toggle('story-rematch', storyMode && bossStatus === 'rematch');
        btn.classList.toggle('selected', className === p2Selected);
        btn.setAttribute('title', storyMode
            ? (bossStatus === 'next'
                ? 'Next Story boss.'
                : (bossStatus === 'rematch' ? 'Defeated boss. Click to rematch.' : 'Locked Story boss. Defeat earlier bosses to unlock it.'))
            : '');
    });

    const npcToggle = document.getElementById('p2-npc-mode');
    const npcLevelSelect = document.getElementById('npc-level-select');
    const randomBtn = document.getElementById('random-btn');
    if (randomBtn) randomBtn.disabled = storyMode || daily;
    if (storyMode) {
        if (npcToggle) {
            npcToggle.checked = true;
            npcToggle.disabled = true;
        }
        if (npcLevelSelect) {
            npcLevelSelect.value = storyDifficulty;
            npcLevelSelect.disabled = false;
        }
        p2IsNPC = true;
        selectedNPCLevel = storyDifficulty;
        updateNPCLevelVisibility();
    } else {
        if (npcToggle) npcToggle.disabled = Modes.solo(selectedMode);
        if (npcLevelSelect) npcLevelSelect.disabled = false;
    }

    checkStart();
}

function selectCharacterForPlayer(player, className) {
    const selector = `#${player}-select .char-btn`;
    document.querySelectorAll(selector).forEach(btn => {
        btn.classList.toggle('selected', btn.getAttribute('data-char') === className);
    });
    if (player === 'p1') p1Selected = className;
    else p2Selected = className;
    updateInfo(player, className);
}

function buildNewMatchState() {
    const storyOpponent = storyMode ? storySelectedOpponent : p2Selected;
    return {
        round: 1,
        mode: selectedMode,
        modeLabel: Modes.label(selectedMode),
        run: Modes.createRun(selectedMode),
        powerUpgrades: selectedMode === 'party',
        endless: storyMode || Modes.isRun(selectedMode) || selectedMatchFormat === 'endless',
        targetWins: selectedMode === 'quick' ? 1 : storyMode || Modes.isRun(selectedMode) || selectedMatchFormat === 'endless' ? null : Math.ceil(Number(selectedMatchFormat) / 2),
        score: { p1: 0, p2: 0 },
        coins: { p1: 0, p2: 0 },
        upgrades: {
            p1: { health: 0, mana: 0, speed: 0, damage: 0, potionPower: 0, potionDrops: 0, ultimateFocus: 0 },
            p2: { health: 0, mana: 0, speed: 0, damage: 0, potionPower: 0, potionDrops: 0, ultimateFocus: 0 }
        },
        talents: { p1: [], p2: [] },
        randomClassMode,
        currentClasses: { p1: p1Selected, p2: storyOpponent },
        npcLevel: selectedNPCLevel,
        modifierMode: trainingMode ? 'None' : selectedModifier,
        modifier: null,
        gameSpeed: trainingMode || selectedMode === 'daily' ? 'Normal' : selectedGameSpeed,
        stocksPerRound: trainingMode || Modes.isRun(selectedMode) || selectedMode === 'quick' ? 1 : selectedMode === 'tag' ? 3 : selectedStocks,
        timeLimit: trainingMode ? 0 : selectedMode === 'daily' ? 90 : selectedRoundTime,
        storyMode,
        trainingMode,
        storyOpponent,
        lastRoundSummary: null,
        recentReward: null
    };
}

function startGame() {
    if (storyMode) {
        p2IsNPC = true;
        selectedNPCLevel = storyDifficulty;
        storyCurrentOpponent = getNextStoryOpponent();
        if (!canSelectStoryBoss(storySelectedOpponent)) selectStoryOpponent(p2Selected);
        else p2Selected = storySelectedOpponent;
    }
    if (!p1Selected || !p2Selected) return;

    if (document.getElementById('start-btn').disabled) return;
    matchState = buildNewMatchState();
    if (!matchState.powerUpgrades) {
        document.getElementById('selection-screen').style.display = 'none';
        document.getElementById('game-container').style.display = 'block';
        launchRound();
        return;
    }
    startTalentDraft();
}

function startTalentDraft() {
    if (currentGame) currentGame.destroy();
    currentGame = null;
    Menus.setGame(null);
    Game.activeTraining = null;
    Game.setTrainingPanelVisible(false);
    document.body.classList.remove('in-match');
    draftState = {
        currentPlayer: 'p1',
        remainingTalentIds: (window.TalentDefinitions || []).map(talent => talent.id),
        picks: { p1: [], p2: [] },
        requiredPicks: 3
    };

    document.getElementById('selection-screen').style.display = 'none';
    document.getElementById('talent-draft-screen').style.display = 'block';
    document.getElementById('game-container').style.display = 'none';
    document.getElementById('game-over').style.display = 'none';
    document.getElementById('shop-screen').style.display = 'none';
    document.getElementById('draft-start-fight').style.display = 'none';
    const recap = document.getElementById('round-recap');
    const reward = document.getElementById('reward-recap');
    if (recap) recap.innerHTML = '';
    if (reward) {
        reward.style.display = 'none';
        reward.textContent = '';
    }
    renderTalentDraft();
}

function completeTalentDraft() {
    if (!isDraftComplete()) return;

    matchState.talents = {
        p1: [...draftState.picks.p1],
        p2: [...draftState.picks.p2]
    };

    document.getElementById('talent-draft-screen').style.display = 'none';
    document.getElementById('game-container').style.display = 'block';
    document.getElementById('game-over').style.display = 'none';
    document.getElementById('shop-screen').style.display = 'none';
    launchRound();
}

function launchRound() {
    if (currentGame) currentGame.destroy();
    document.getElementById('message-area').textContent = '';
    const canvas = document.getElementById('gameCanvas');
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const roundClasses = resolveRoundClasses();
    const p1Class = charMap[roundClasses.p1];
    const p2Class = charMap[roundClasses.p2];
    const storyRule = matchState.storyMode ? getStoryBossRule(roundClasses.p2) : null;
    const modeRule = Modes.configureRound(matchState);
    const roundMap = modeRule.map || (storyRule ? storyRule.map : selectedMap);
    matchState.modifier = modeRule.modifier || (storyRule ? storyRule.modifier : resolveRoundModifier(matchState.modifierMode, matchState.modifier));
    document.getElementById('game-over').style.display = 'none';
    document.getElementById('shop-screen').style.display = 'none';
    document.getElementById('game-container').style.display = 'block';
    matchState.storyRule = storyRule;
    updateRoundClassLabels(roundClasses);

    currentGame = new Game(ctx, p1Class, p2Class, roundMap, p2IsNPC || matchState.trainingMode, {
        matchState,
        roundNumber: matchState.round,
        modifier: matchState.modifier,
        npcLevel: modeRule.npcLevel || matchState.npcLevel,
        npcStatBonuses: Modes.solo(matchState.mode) || document.getElementById('npc-bonuses').checked,
        gameSpeed: matchState.gameSpeed,
        stocksPerRound: matchState.stocksPerRound,
        storyMode: matchState.storyMode,
        storyBoss: matchState.storyMode,
        bossPhase: modeRule.bossPhase,
        enemyStocks: modeRule.enemyStocks,
        teams: matchState.run?.teams,
        relics: matchState.run?.relics,
        intro: Modes.intro(matchState),
        objective: modeRule.objective,
        partyEvents: matchState.mode === 'party',
        timeLimit: matchState.timeLimit,
        combatFeatures: true,
        captureHighlights: !matchState.trainingMode,
        cosmeticFor: key => Progression.cosmeticColor(key),
        trainingMode: matchState.trainingMode,
        includeCrossover: document.getElementById('anime-char-toggle').checked,
        upgrades: matchState.powerUpgrades ? matchState.upgrades : {},
        talents: matchState.powerUpgrades || matchState.mode === 'roguelike' ? matchState.talents : {},
        onRoundEnd: handleRoundEnd
    });
    if (matchState.run?.health != null) currentGame.player1.health = Math.max(1, currentGame.player1.maxHealth * matchState.run.health);
    if (matchState.run?.charged) currentGame.player1.gainUltimateCharge(currentGame.player1.ultimateRequirement || 100);
    if (matchState.mode === 'online') Online.attachGame(currentGame);
    Menus.setGame(currentGame);
    Game.activeTraining = matchState.trainingMode ? currentGame : null;
    Game.setTrainingPanelVisible(matchState.trainingMode);
    document.body.classList.add('in-match');
    currentGame.start();
    currentGame.updateUI();
}

function resolveRoundClasses() {
    const modeClasses = Modes.roundClasses(matchState);
    if (modeClasses) {
        matchState.currentClasses = modeClasses;
        return modeClasses;
    }
    if (matchState.storyMode) {
        storyCurrentOpponent = getNextStoryOpponent();
        if (!canSelectStoryBoss(storySelectedOpponent)) selectStoryOpponent(matchState.storyOpponent || p2Selected);
        matchState.currentClasses = { p1: p1Selected, p2: storySelectedOpponent };
        matchState.storyOpponent = storySelectedOpponent;
        return matchState.currentClasses;
    }

    if (!matchState.randomClassMode) {
        matchState.currentClasses = { p1: p1Selected, p2: p2Selected };
        return matchState.currentClasses;
    }

    let classes = Object.keys(charMap);
    const animeToggle = document.getElementById('anime-char-toggle');
    if (animeToggle && !animeToggle.checked) {
        classes = classes.filter(c => !isAnimeClass(c));
    }

    const previous = matchState.currentClasses || {};
    const p1Pool = classes.filter(className => className !== previous.p1);
    const p2Pool = classes.filter(className => className !== previous.p2);
    matchState.currentClasses = {
        p1: p1Pool[Math.floor(Math.random() * p1Pool.length)] || classes[0],
        p2: p2Pool[Math.floor(Math.random() * p2Pool.length)] || classes[0]
    };
    return matchState.currentClasses;
}

function formatClassName(className) {
    return Roster.displayName(className);
}

function updateRoundClassLabels(roundClasses) {
    const p1Name = document.querySelector('#p1-hud .name');
    const p2Name = document.querySelector('#p2-hud .name');
    const shopP1Name = document.querySelector('#shop-p1 h2');
    const shopP2Name = document.querySelector('#shop-p2 h2');
    const npcInfo = getNPCLevelInfo(matchState?.npcLevel || selectedNPCLevel);
    const p2Label = matchState?.trainingMode ? 'Dummy' : matchState?.storyMode ? 'Story Boss' : (p2IsNPC ? `NPC (${npcInfo.name})` : 'Player 2');

    const p1Text = `Player 1 - ${formatClassName(roundClasses.p1)}`;
    const p2Text = `${p2Label} - ${formatClassName(roundClasses.p2)}`;
    if (p1Name) p1Name.textContent = p1Text;
    if (p2Name) p2Name.textContent = p2Text;
    if (shopP1Name) shopP1Name.textContent = p1Text;
    if (shopP2Name) shopP2Name.textContent = p2Text;
}

function getTalentById(talentId) {
    return (window.TalentDefinitions || []).find(talent => talent.id === talentId);
}

function renderPickedTalents(playerTag) {
    const list = document.getElementById(`${playerTag}-drafted-talents`);
    const count = document.getElementById(`draft-${playerTag}-count`);
    if (!list || !count || !draftState) return;

    const picks = draftState.picks[playerTag];
    count.textContent = `${picks.length} / ${draftState.requiredPicks}`;
    list.innerHTML = picks.map(talentId => {
        const talent = getTalentById(talentId);
        if (!talent) return '';
        return `
            <div class="drafted-talent">
                <strong>${talent.name}</strong>
                <span>${talent.description}</span>
            </div>
        `;
    }).join('');
}

function isDraftComplete() {
    return draftState
        && draftState.picks.p1.length >= draftState.requiredPicks
        && draftState.picks.p2.length >= draftState.requiredPicks;
}

function renderTalentDraft() {
    if (!draftState) return;

    const npcInfo = getNPCLevelInfo(matchState?.npcLevel || selectedNPCLevel);
    const currentLabel = draftState.currentPlayer === 'p1' ? 'Player 1' : (p2IsNPC ? `NPC (${npcInfo.name})` : 'Player 2');
    const status = document.getElementById('draft-status');
    const options = document.getElementById('talent-options');
    const startFightBtn = document.getElementById('draft-start-fight');

    document.getElementById('draft-p1')?.classList.toggle('active', draftState.currentPlayer === 'p1' && !isDraftComplete());
    document.getElementById('draft-p2')?.classList.toggle('active', draftState.currentPlayer === 'p2' && !isDraftComplete());
    renderPickedTalents('p1');
    renderPickedTalents('p2');

    if (isDraftComplete()) {
        if (status) status.textContent = 'Draft complete. Start the fight when ready.';
        if (options) options.innerHTML = '';
        if (startFightBtn) startFightBtn.style.display = 'inline-block';
        return;
    }

    if (status) status.textContent = `${currentLabel}, choose a talent.`;
    if (startFightBtn) startFightBtn.style.display = 'none';
    if (!options) return;

    options.innerHTML = draftState.remainingTalentIds.map(talentId => {
        const talent = getTalentById(talentId);
        if (!talent) return '';
        return `
            <button class="talent-btn" data-talent="${talent.id}">
                <strong>${talent.name}</strong>
                <span>${talent.description}</span>
            </button>
        `;
    }).join('');

    options.querySelectorAll('.talent-btn').forEach(btn => {
        btn.addEventListener('click', () => pickTalent(btn.getAttribute('data-talent')));
    });

    if (draftState.currentPlayer === 'p2' && p2IsNPC) {
        const pendingDraft = draftState;
        window.setTimeout(() => {
            if (draftState === pendingDraft) autoPickNPCTalent();
        }, 300);
    }
}

function pickTalent(talentId) {
    if (!draftState || isDraftComplete()) return;
    if (!draftState.remainingTalentIds.includes(talentId)) return;

    const playerTag = draftState.currentPlayer;
    if (draftState.picks[playerTag].length >= draftState.requiredPicks) return;

    draftState.picks[playerTag].push(talentId);
    draftState.remainingTalentIds = draftState.remainingTalentIds.filter(id => id !== talentId);

    if (!isDraftComplete()) {
        draftState.currentPlayer = playerTag === 'p1' ? 'p2' : 'p1';
    }

    renderTalentDraft();
}

function autoPickNPCTalent() {
    if (!draftState || draftState.currentPlayer !== 'p2' || !p2IsNPC || isDraftComplete()) return;
    const remaining = draftState.remainingTalentIds;
    if (remaining.length === 0) return;
    const npcInfo = getNPCLevelInfo(matchState?.npcLevel || selectedNPCLevel);
    const talentPriority = [
        'deep-reserves',
        'vital-spark',
        'shadow-step',
        'spellbreaker',
        'duelist-stance',
        'siphon-hits',
        'vampiric-core',
        'warheart',
        'quick-cast',
        'ultimate-spark',
        'mirror-guard',
        'windrunner',
        'sharp-edge',
        'quick-boots',
        'starlit-focus',
        'arcane-vessel',
        'mana-bloom',
        'iron-skin',
        'colossus-blood',
        'spring-step'
    ];
    const shouldUsePriority = Math.random() < (npcInfo.ai?.draftSkill ?? 1);
    const bestTalent = shouldUsePriority
        ? talentPriority.find(talentId => remaining.includes(talentId)) || remaining[0]
        : remaining[Math.floor(Math.random() * remaining.length)];
    pickTalent(bestTalent);
}

function handleRoundEnd(winnerTag, roundData = {}) {
    Menus.setGame(null);
    Highlights.store(currentGame);
    matchState.newAchievements = matchState.trainingMode ? [] : Progression.recordRound(winnerTag, matchState.currentClasses, roundData.stats, !p2IsNPC && matchState.mode !== 'online');
    const draw = winnerTag === 'draw';
    const loserTag = draw ? null : winnerTag === 'p1' ? 'p2' : 'p1';
    if (!draw) {
        matchState.score[winnerTag] += 1;
        if (matchState.powerUpgrades) {
            matchState.coins[winnerTag] += 3;
            matchState.coins[loserTag] += 2;
        }
    }
    matchState.lastRoundSummary = {
        winnerTag,
        loserTag,
        duration: roundData.duration || 0,
        reason: roundData.reason || 'ko',
        mapName: roundData.mapName || matchState.storyRule?.map || selectedMap,
        modifier: roundData.modifier || matchState.modifier || 'None',
        stats: roundData.stats || { p1: {}, p2: {} },
        stocksPerRound: roundData.stocksPerRound || matchState.stocksPerRound || 1,
        stocksRemaining: roundData.stocksRemaining || null,
        classes: { ...(matchState.currentClasses || {}) },
        roundNumber: matchState.round
    };
    matchState.recentReward = null;
    const storyOpponent = matchState.storyMode ? matchState.storyOpponent : null;
    const unlockedNewStoryBoss = matchState.storyMode
        && winnerTag === 'p1'
        && storyOpponent
        && !storyUnlockedClasses.has(storyOpponent);

    if (unlockedNewStoryBoss) {
        storyUnlockedClasses.add(storyOpponent);
        saveStoryProgress();
        matchState.recentReward = awardStoryReward(storyOpponent);
        selectStoryOpponent();
        matchState.storyOpponent = storySelectedOpponent;
        matchState.lastStoryResult = 'progress';
    } else if (matchState.storyMode && winnerTag === 'p1' && storyOpponent) {
        selectStoryOpponent(storyCurrentOpponent || storyOpponent);
        matchState.storyOpponent = storySelectedOpponent;
        matchState.lastStoryResult = 'rematch';
    } else if (matchState.storyMode && winnerTag === 'p2' && storyOpponent) {
        storySelectedOpponent = storyOpponent;
        p2Selected = storyOpponent;
        matchState.storyOpponent = storySelectedOpponent;
        matchState.lastStoryResult = 'loss';
    }

    matchState.round += 1;
    if (Modes.finishRound(matchState, winnerTag, roundData)) return;
    if (!draw && matchState.targetWins && matchState.score[winnerTag] >= matchState.targetWins) {
        showFinalWinner(winnerTag);
        return;
    }
    if (unlockedNewStoryBoss && !storyCurrentOpponent) {
        showFinalWinner('p1');
        return;
    }
    showShop(winnerTag);
}

function autoSpendNPCUpgrades() {
    if (!p2IsNPC) return;

    const npcInfo = getNPCLevelInfo(matchState?.npcLevel || selectedNPCLevel);
    const priorities = npcInfo.upgradePriority || ['damage', 'health', 'mana', 'speed'];
    const defaultExtras = ['ultimateFocus', 'potionPower', 'potionDrops'];
    const desperateHealth = matchState.score.p1 > matchState.score.p2
        ? ['health', 'damage', 'ultimateFocus', 'mana', 'potionPower', 'speed', 'potionDrops']
        : [...priorities, ...defaultExtras];
    const order = matchState.modifier === 'Arcane Surge'
        ? ['mana', 'damage', 'ultimateFocus', 'potionPower', 'health', 'speed', 'potionDrops']
        : desperateHealth;

    let bought = true;
    while (bought) {
        bought = false;
        for (const upgrade of order) {
            if (matchState.coins.p2 >= upgradeCosts[upgrade]) {
                buyUpgrade('p2', upgrade);
                bought = true;
                break;
            }
        }
    }
}

function formatStatNumber(value) {
    return Math.round(value || 0).toString();
}

function getPlayerRoundLabel(playerTag, summary = matchState?.lastRoundSummary) {
    const className = summary?.classes?.[playerTag] || matchState?.currentClasses?.[playerTag] || '';
    if (playerTag === 'p1') return `Player 1 - ${formatClassName(className)}`;
    const npcInfo = getNPCLevelInfo(matchState?.npcLevel || selectedNPCLevel);
    const prefix = matchState?.storyMode ? 'Story Boss' : (p2IsNPC ? `NPC (${npcInfo.name})` : 'Player 2');
    return `${prefix} - ${formatClassName(className)}`;
}

function renderRoundRecap() {
    const recap = document.getElementById('round-recap');
    const reward = document.getElementById('reward-recap');
    const summary = matchState?.lastRoundSummary;
    if (!recap || !summary) return;

    const p1 = summary.stats.p1 || {};
    const p2 = summary.stats.p2 || {};
    const winnerLabel = summary.winnerTag === 'draw' ? 'Draw' : getPlayerRoundLabel(summary.winnerTag, summary);
    const finishLabel = summary.reason === 'time' ? 'Time expired' : summary.winnerTag === 'draw' ? 'Double K.O.' : 'K.O.';
    const duration = summary.duration ? `${Math.floor(summary.duration / 60)}:${String(Math.floor(summary.duration % 60)).padStart(2, '0')}` : '--';
    const winnerStats = summary.stats[summary.winnerTag] || {};
    const loserStats = summary.stats[summary.loserTag] || {};
    const stockText = summary.stocksPerRound > 1 ? ` | ${summary.stocksPerRound}-stock` : '';
    const chips = summary.winnerTag === 'draw' ? [
        ['P1 taken', p1.damageTaken], ['P2 taken', p2.damageTaken],
        ['P1 pickups', p1.pickups], ['P2 pickups', p2.pickups],
        ['P1 ult', p1.ultimates], ['P2 ult', p2.ultimates]
    ] : [
        ['Damage', winnerStats.damageDealt],
        ['Taken', winnerStats.damageTaken],
        ['Mana', winnerStats.manaGained],
        ['Pickups', winnerStats.pickups],
        ['Ult', winnerStats.ultimates],
        ['Enemy dmg', loserStats.damageDealt]
    ];

    recap.innerHTML = `
        <div class="recap-head">
            <div>
                <strong>${winnerLabel}</strong>
                <span>Round ${summary.roundNumber}${stockText} | ${duration} | ${finishLabel} | ${summary.mapName} | ${summary.modifier}</span>
            </div>
        </div>
        <div class="recap-vs">
            <span>${getPlayerRoundLabel('p1', summary)}</span>
            <strong>${formatStatNumber(p1.damageDealt)} - ${formatStatNumber(p2.damageDealt)}</strong>
            <span>${getPlayerRoundLabel('p2', summary)}</span>
        </div>
        <div class="recap-chips">
            ${chips.map(chip => `
                <div class="recap-chip"><span>${chip[0]}</span><strong>${formatStatNumber(chip[1])}</strong></div>
            `).join('')}
        </div>
    `;

    if (reward) {
        const rewards = [matchState.recentReward ? 'Unlocked: ' + matchState.recentReward : '',
            ...(matchState.newAchievements || []).map(name => 'Achievement: ' + name)].filter(Boolean);
        if (rewards.length) {
            reward.style.display = 'block';
            reward.textContent = rewards.join(' · ');
        } else {
            reward.style.display = 'none';
            reward.textContent = '';
        }
    }
}

function showShop(winnerTag) {
    if (!matchState.powerUpgrades) {
        const winner = winnerTag === 'draw' ? 'Draw' : winnerTag === 'p1' ? 'Player 1 wins' : p2IsNPC ? 'NPC wins' : 'Player 2 wins';
        const storyText = matchState.storyMode && storySelectedOpponent ? ` · Next boss: ${formatClassName(storySelectedOpponent)}` : '';
        Modes.showRound(`${winner} · Score ${matchState.score.p1}–${matchState.score.p2}${storyText}`);
        return;
    }
    document.getElementById('round-panel-title').textContent = 'Round Shop';
    document.querySelector('#shop-screen .shop-container').hidden = false;
    document.getElementById('run-reward-options').hidden = true;
    document.getElementById('run-progress').hidden = true;
    document.getElementById('shop-continue').disabled = false;
    document.getElementById('shop-continue').textContent = 'Start Next Round';
    renderRoundRecap();
    if (winnerTag === 'draw') {
        document.getElementById('shop-status').textContent = `Double K.O. – round drawn. Score: ${matchState.score.p1} - ${matchState.score.p2}. Fight another round to break the tie.`;
        updateShopUI();
        document.getElementById('shop-screen').style.display = 'block';
        return;
    }
    if (matchState.storyMode) {
        const won = winnerTag === 'p1';
        const nextRule = storyCurrentOpponent ? getStoryBossRule(storyCurrentOpponent) : null;
        const nextText = storyCurrentOpponent
            ? `Next boss: ${formatClassName(storyCurrentOpponent)} on ${nextRule.map} with ${nextRule.modifier}.`
            : 'All classes unlocked.';
        const defeatedName = formatClassName(matchState.currentClasses.p2);
        document.getElementById('shop-status').textContent = won
            ? (matchState.lastStoryResult === 'progress'
                ? `Unlocked ${defeatedName}. ${nextText} ${storyProgressText()} Spend your points, then continue.`
                : `Won rematch against ${defeatedName}. ${nextText} ${storyProgressText()} Spend your points, then continue.`)
            : `Defeated by ${defeatedName}. Retry the same boss after spending your points.`;
        autoSpendNPCUpgrades();
        updateShopUI();
        document.getElementById('shop-screen').style.display = 'block';
        updateStorySelectionUI();
        renderRoundRecap();
        return;
    }

    const nextClassText = matchState.randomClassMode ? ' Next round will reroll both classes.' : '';
    const npcInfo = getNPCLevelInfo(matchState?.npcLevel || selectedNPCLevel);
    const winnerLabel = winnerTag === 'p1' ? 'Player 1' : (p2IsNPC ? `NPC (${npcInfo.name})` : 'Player 2');
    document.getElementById('shop-status').textContent = `${winnerLabel} won round ${matchState.round - 1}. Score: ${matchState.score.p1} - ${matchState.score.p2}. Spend your points, then continue.${nextClassText}`;
    autoSpendNPCUpgrades();
    updateShopUI();
    document.getElementById('shop-screen').style.display = 'block';
    renderRoundRecap();
}

function updateShopUI() {
    document.getElementById('shop-p1-coins').textContent = `Coins: ${matchState.coins.p1}`;
    document.getElementById('shop-p2-coins').textContent = `Coins: ${matchState.coins.p2}`;
    for (const button of document.querySelectorAll('.shop-btn')) {
        const { player, upgrade } = button.dataset;
        button.disabled = (player === 'p2' && p2IsNPC) || matchState.coins[player] < upgradeCosts[upgrade];
        if (!button.dataset.baseLabel) button.dataset.baseLabel = button.textContent;
        const level = matchState.upgrades[player][upgrade] || 0;
        button.textContent = button.dataset.baseLabel + (level ? ` · Lv. ${level}` : '');
    }
}

function buyUpgrade(playerTag, upgrade) {
    if (!matchState?.powerUpgrades) return;
    const cost = upgradeCosts[upgrade];
    if (matchState.coins[playerTag] < cost) return;
    matchState.coins[playerTag] -= cost;
    matchState.upgrades[playerTag][upgrade] += 1;
    updateShopUI();
}

function continueAfterShop() {
    if (!matchState || document.getElementById('shop-continue').disabled) return;
    Modes.applyReward(matchState);

    document.getElementById('shop-screen').style.display = 'none';
    if (matchState?.storyMode) {
        if (!canSelectStoryBoss(storySelectedOpponent)) selectStoryOpponent(matchState.storyOpponent || p2Selected);
        p2Selected = storySelectedOpponent;
        matchState.npcLevel = storyDifficulty;
        matchState.storyOpponent = storySelectedOpponent;
        updateStorySelectionUI();
    }
    launchRound();
}

function showFinalWinner(winnerTag) {
    const winnerText = storyMode && winnerTag === 'p1'
        ? 'Story Complete! Every class is unlocked.'
        : `${winnerTag === 'p1' ? 'Player 1' : p2IsNPC ? 'NPC' : 'Player 2'} Wins the Match! (${matchState.score.p1} – ${matchState.score.p2})`;
    document.getElementById('winner-text').innerText = winnerText;
    const stats = matchState.lastRoundSummary?.stats;
    document.getElementById('final-match-summary').textContent = stats ? `Best combos: ${stats.p1?.bestCombo || 0} – ${stats.p2?.bestCombo || 0} · Damage: ${Math.round(stats.p1?.damageDealt || 0)} – ${Math.round(stats.p2?.damageDealt || 0)}` : '';
    if (matchState.newAchievements?.length) document.getElementById('final-match-summary').textContent += ` · Unlocked: ${matchState.newAchievements.join(', ')}`;
    document.getElementById('final-run-progress').hidden = true;
    const run = Modes.isRun(matchState.mode);
    const same = document.getElementById('rematch-same');
    const random = document.getElementById('rematch-random');
    same.textContent = matchState.mode === 'online' ? 'Return to Room' : matchState.mode === 'daily' ? 'Retry Challenge' : run ? 'New Run' : 'Play Again (Same Classes)';
    random.hidden = run || matchState.storyMode || matchState.mode === 'online' || matchState.mode === 'tag';
    document.getElementById('game-over').style.display = 'block';
}

function restartMatch(randomClasses = false) {
    if (matchState?.mode === 'online') { Online.returnToRoom(); return; }
    document.getElementById('game-over').style.display = 'none';
    document.getElementById('shop-screen').style.display = 'none';

    if (randomClasses) {
        randomizeClasses();
    } else {
        randomClassMode = false;
    }

    matchState = buildNewMatchState();
    if (matchState.powerUpgrades) startTalentDraft();
    else launchRound();
}

function returnToMenu() {
    Online.close();
    if (currentGame) currentGame.destroy();
    currentGame = null;
    matchState = null;
    draftState = null;
    Menus.setGame(null);
    Game.activeTraining = null;
    Game.setTrainingPanelVisible(false);
    Input.preventGameKeys = false;
    Input.releaseAll();
    document.body.classList.remove('in-match');
    ['selection-screen', 'talent-draft-screen', 'game-container', 'shop-screen', 'game-over'].forEach(id => {
        document.getElementById(id).style.display = 'none';
    });
    document.getElementById('title-screen').style.display = 'block';
    for (const id of ['other-modes-screen', 'achievements-screen', 'online-screen']) document.getElementById(id).hidden = true;
    Sound.playMusic('menu');
}

function openSelection(mode) {
    selectedMode = mode;
    storyMode = mode === 'story';
    trainingMode = mode === 'training';
    document.getElementById('title-screen').style.display = 'none';
    document.getElementById('other-modes-screen').hidden = true;
    document.getElementById('selection-screen').style.display = 'block';
    const animeToggle = document.getElementById('anime-char-toggle');
    const npcToggle = document.getElementById('p2-npc-mode');
    const npcLevel = document.getElementById('npc-level-select');
    if (storyMode) {
        loadStoryProgress();
        p2IsNPC = true;
        selectedNPCLevel = storyDifficulty;
        npcLevel.value = storyDifficulty;
        randomClassMode = false;
        animeToggle.checked = true;
        selectStoryOpponent();
        selectCharacterForPlayer('p1', storyUnlockedClasses.has(p1Selected) ? p1Selected : 'Broker');
        if (storySelectedOpponent) selectCharacterForPlayer('p2', storySelectedOpponent);
    } else {
        if (npcToggle.disabled) {
            npcToggle.checked = false;
            npcLevel.value = 'Adept';
        }
        p2IsNPC = npcToggle.checked;
        selectedNPCLevel = npcLevel.value;
        if (trainingMode) randomClassMode = false;
    }
    document.querySelectorAll('.char-btn.anime-char').forEach(button => {
        button.hidden = !animeToggle.checked;
        if (button.hidden) button.classList.remove('selected');
    });
    if (!animeToggle.checked) {
        if (isAnimeClass(p1Selected)) {
            p1Selected = null;
            document.getElementById('p1-info').replaceChildren();
        }
        if (isAnimeClass(p2Selected)) {
            p2Selected = null;
            document.getElementById('p2-info').replaceChildren();
        }
    }
    if (trainingMode) {
        if (!p1Selected) selectCharacterForPlayer('p1', 'Fighter');
        if (!p2Selected) selectCharacterForPlayer('p2', 'Barbarian');
    }
    if (Modes.solo(mode)) {
        p2IsNPC = true;
        npcToggle.checked = true;
        npcToggle.disabled = true;
        if (!p1Selected) selectCharacterForPlayer('p1', 'Fighter');
        if (!p2Selected) selectCharacterForPlayer('p2', 'Barbarian');
    }
    if (Modes.isRun(mode) || mode === 'tag' || mode === 'quick') randomClassMode = false;
    Modes.setup(mode);
    updateNPCLevelVisibility();
    updateNPCLevelDescription();
    updateStorySelectionUI();
    updateControlHints();
    updateRandomClassHint();
}

function buildMapPreviews() {
    const container = document.querySelector('.map-btns');
    container.replaceChildren();
    [{ name: 'Random' }, ...MapLayouts].forEach(layout => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = `map-btn${layout.name === selectedMap ? ' selected' : ''}`;
        button.dataset.map = layout.name;
        const name = document.createElement('span');
        name.textContent = layout.name;
        if (layout.platforms) {
            const canvas = document.createElement('canvas');
            canvas.width = 160;
            canvas.height = 96;
            canvas.setAttribute('aria-hidden', 'true');
            const ctx = canvas.getContext('2d');
            const width = layout.width || 1280;
            const height = layout.height || 800;
            const theme = Game.prototype.getMapTheme(layout.theme || layout.name);
            const sky = ctx.createLinearGradient(0, 0, 0, canvas.height);
            sky.addColorStop(0, theme.skyTop);
            sky.addColorStop(1, theme.skyBottom);
            ctx.fillStyle = sky;
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.scale(canvas.width / width, canvas.height / height);
            ctx.fillStyle = theme.floorTop;
            ctx.fillRect(0, height - 100, width, 100);
            layout.platforms.forEach(platform => {
                ctx.fillStyle = platform.breakable ? '#fb7185' : platform.moving ? '#7dd3fc' : theme.platformTop;
                ctx.fillRect(platform.x, platform.y, platform.w, Math.max(platform.h, 18));
            });
            if (layout.interaction?.shrine) {
                const shrine = layout.interaction.shrine;
                ctx.beginPath();
                ctx.strokeStyle = '#38bdf8';
                ctx.lineWidth = 16;
                ctx.arc(shrine.x, shrine.y, 95, 0, Math.PI * 2);
                ctx.stroke();
            }
            for (const portal of layout.interaction?.portals || []) {
                ctx.beginPath();
                ctx.strokeStyle = '#c084fc';
                ctx.lineWidth = 16;
                ctx.ellipse(portal.x, portal.y, 35, 72, 0, 0, Math.PI * 2);
                ctx.stroke();
            }
            button.appendChild(canvas);
        } else {
            const random = document.createElement('span');
            random.className = 'random-map-preview';
            random.textContent = '?';
            button.appendChild(random);
        }
        button.appendChild(name);
        container.appendChild(button);
    });
}

function updateMapDescription(name) {
    const field = document.getElementById('map-description');
    const layout = MapLayouts.find(map => map.name === name);
    field.textContent = layout?.description || (name === 'Random' ? 'A random arena each round.' : '');
}

document.addEventListener('DOMContentLoaded', () => {
    const playBtn = document.getElementById('to-selection-btn');
    const storyBtn = document.getElementById('story-mode-btn');
    const titleUnlockablesBtn = document.getElementById('title-unlockables-btn');
    const titleUnlockablesPanel = document.getElementById('title-unlockables-panel');
    const stockSlider = document.getElementById('stock-slider');
    buildCharacterGrids();
    buildMapPreviews();
    Menus.init();
    Progression.load();
    Progression.init();
    Modes.init();
    Highlights.init();
    Online.init();
    Menus.setGame(null);
    Assets.preload(Roster.allSpritePaths());
    Sound.playMusic('menu');
    loadRewards();
    decorateCharacterButtons();

    playBtn.addEventListener('click', () => openSelection('play'));
    storyBtn.addEventListener('click', () => openSelection('story'));
    document.getElementById('round-time').addEventListener('change', event => { selectedRoundTime = Number(event.target.value); });
    document.getElementById('selection-back').addEventListener('click', returnToMenu);
    document.getElementById('quit-match-btn').addEventListener('click', returnToMenu);
    document.getElementById('shop-quit').addEventListener('click', returnToMenu);
    document.getElementById('game-over-menu').addEventListener('click', returnToMenu);
    document.getElementById('draft-back').addEventListener('click', () => {
        draftState = null;
        matchState = null;
        document.getElementById('talent-draft-screen').style.display = 'none';
        document.getElementById('selection-screen').style.display = 'block';
    });
    document.getElementById('match-format').addEventListener('change', event => {
        selectedMatchFormat = event.target.value;
    });

    if (titleUnlockablesBtn && titleUnlockablesPanel) {
        titleUnlockablesBtn.addEventListener('click', () => {
            renderUnlockablesPanel();
            const isOpen = titleUnlockablesPanel.style.display !== 'none';
            titleUnlockablesPanel.style.display = isOpen ? 'none' : 'block';
            titleUnlockablesBtn.classList.toggle('active', !isOpen);
        });
    }

    if (stockSlider) {
        selectedStocks = Number(stockSlider.value) || selectedStocks;
        stockSlider.addEventListener('input', (e) => {
            selectedStocks = Number(e.target.value) || 1;
            updateStockDescription();
        });
        updateStockDescription();
    }

    document.querySelectorAll('.map-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            if (storyMode) return;
            document.querySelectorAll('.map-btn').forEach(b => b.classList.remove('selected'));
            e.currentTarget.classList.add('selected');
            selectedMap = e.currentTarget.getAttribute('data-map');
            updateMapDescription(selectedMap);
        });
    });

    document.querySelectorAll('.modifier-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            if (storyMode) return;
            document.querySelectorAll('.modifier-btn').forEach(b => b.classList.remove('selected'));
            e.target.classList.add('selected');
            selectedModifier = e.target.getAttribute('data-modifier');
            updateModifierDescription(selectedModifier);
        });

        const modifier = btn.getAttribute('data-modifier');
        const info = getModifierInfo(modifier);
        if (info) btn.setAttribute('title', info.description);
    });

    document.querySelectorAll('.game-speed-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            document.querySelectorAll('.game-speed-btn').forEach(b => b.classList.remove('selected'));
            e.target.classList.add('selected');
            selectedGameSpeed = e.target.getAttribute('data-speed');
            updateGameSpeedDescription(selectedGameSpeed);
        });

        const speed = btn.getAttribute('data-speed');
        const info = getGameSpeedInfo(speed);
        if (info) btn.setAttribute('title', info.description);
    });

    const npcToggle = document.getElementById('p2-npc-mode');
    if (npcToggle) {
        npcToggle.addEventListener('change', (e) => {
            p2IsNPC = e.target.checked;
            updateNPCLevelVisibility();
        });
    }

    const npcLevelSelect = document.getElementById('npc-level-select');
    if (npcLevelSelect) {
        selectedNPCLevel = npcLevelSelect.value || selectedNPCLevel;
        npcLevelSelect.addEventListener('change', (e) => {
            selectedNPCLevel = e.target.value;
            if (storyMode) storyDifficulty = e.target.value;
            updateNPCLevelDescription();
        });
    }

    document.querySelectorAll('#p1-select .char-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const selectedButton = e.currentTarget;
            const chosen = selectedButton.getAttribute('data-char');
            if (selectedMode === 'daily' || (storyMode && !storyUnlockedClasses.has(chosen))) return;
            document.querySelectorAll('#p1-select .char-btn').forEach(b => b.classList.remove('selected'));
            selectedButton.classList.add('selected');
            p1Selected = chosen;
            if (!applyingRandomSelection) {
                randomClassMode = false;
                updateRandomClassHint();
            }
            updateInfo('p1', p1Selected);
            updateStorySelectionUI();
            checkStart();
        });
    });

    document.querySelectorAll('#p2-select .char-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const selectedButton = e.currentTarget;
            const chosen = selectedButton.getAttribute('data-char');
            if (selectedMode === 'daily') return;
            if (storyMode) {
                selectStoryBossForFight(chosen);
                checkStart();
                return;
            }
            document.querySelectorAll('#p2-select .char-btn').forEach(b => b.classList.remove('selected'));
            selectedButton.classList.add('selected');
            p2Selected = chosen;
            if (!applyingRandomSelection) {
                randomClassMode = false;
                updateRandomClassHint();
            }
            updateInfo('p2', p2Selected);
            checkStart();
        });
    });

    document.getElementById('start-btn').addEventListener('click', startGame);
    document.getElementById('draft-start-fight')?.addEventListener('click', completeTalentDraft);
    document.getElementById('random-btn').addEventListener('click', randomizeClasses);
    document.getElementById('rematch-same')?.addEventListener('click', () => restartMatch(false));
    document.getElementById('rematch-random')?.addEventListener('click', () => restartMatch(true));
    document.getElementById('shop-continue')?.addEventListener('click', continueAfterShop);

    document.querySelectorAll('.shop-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            buyUpgrade(btn.getAttribute('data-player'), btn.getAttribute('data-upgrade'));
        });
    });

    window.addEventListener('keydown', (e) => {
        if (e.defaultPrevented || e.repeat || Menus.dialog.open || e.target.closest?.('button, input, select, textarea')) return;
        if (e.key === 'Enter' && p1Selected && p2Selected && document.getElementById('selection-screen').style.display !== 'none') {
            startGame();
        }
    });

    const hint = document.createElement('div');
    hint.className = 'key-hint';
    hint.id = 'control-hint';
    const selectionScreenForHints = document.querySelector('#selection-screen');
    if (selectionScreenForHints) selectionScreenForHints.appendChild(hint);
    const randomHint = document.createElement('div');
    randomHint.id = 'random-class-hint';
    randomHint.className = 'key-hint random-class-hint';
    if (selectionScreenForHints) selectionScreenForHints.appendChild(randomHint);
    updateModifierDescription(selectedModifier);
    updateGameSpeedDescription(selectedGameSpeed);
    updateStockDescription();
    updateNPCLevelVisibility();
    loadStoryProgress();
    updateStorySelectionUI();
    updateRandomClassHint();
    updateControlHints();
});
