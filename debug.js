// --- TESZTMÓD ÉS DEBUG RENDSZER ---
// Kapcsolható a képernyő jobb felső sarkában lévő TESZT gombbal,
// vagy URL/localStorage útján (?debug=1 / mmh_test_mode=1).

const TEST_MODE_KEY = 'mmh_test_mode';
const TEST_INF_MOVES_KEY = 'mmh_test_inf_moves';

let testModeEnabled = (() => {
    try {
        return new URLSearchParams(window.location.search).get('debug') === '1'
            || localStorage.getItem('mmh_debug') === '1'
            || localStorage.getItem(TEST_MODE_KEY) === '1';
    } catch (e) {
        return false;
    }
})();

let infiniteMovesEnabled = (() => {
    try {
        return localStorage.getItem(TEST_INF_MOVES_KEY) === '1';
    } catch (e) {
        return false;
    }
})();

let testSpawnTool = null; // null | 'horiz' | 'vert' | 'bomb' | 'colorbomb' | 'clearTile'
let hoveredSquareId = null;

function isTestModeActive() {
    return testModeEnabled;
}

function isInfiniteMovesActive() {
    return testModeEnabled && infiniteMovesEnabled;
}

function syncTestModeUI() {
    const fab = document.getElementById('btn-test-mode-fab');
    const toggleBtn = document.getElementById('btn-test-toggle-mode');
    const infMovesBtn = document.getElementById('btn-test-toggle-inf-moves');
    const spawnStatus = document.getElementById('test-spawn-status');
    const levelSelect = document.getElementById('test-level-select');

    if (fab) {
        fab.classList.toggle('hidden', !testModeEnabled);
        fab.classList.toggle('active', testModeEnabled);
        fab.textContent = '🧪 TESZT BE';
    }
    if (toggleBtn) {
        toggleBtn.classList.toggle('active', testModeEnabled);
        toggleBtn.textContent = testModeEnabled ? 'Tesztmód: BE' : 'Tesztmód: KI';
    }
    if (infMovesBtn) {
        infMovesBtn.classList.toggle('active', infiniteMovesEnabled);
        infMovesBtn.textContent = infiniteMovesEnabled ? 'Végtelen lépés: BE' : 'Végtelen lépés: KI';
    }
    if (spawnStatus) {
        const labels = {
            horiz: 'Aktív eszköz: ↔ Rakéta (kattints egy mezőre)',
            vert: 'Aktív eszköz: ↕ Rakéta (kattints egy mezőre)',
            bomb: 'Aktív eszköz: 💣 Bomba (kattints egy mezőre)',
            colorbomb: 'Aktív eszköz: 💎 Gyémántszív (kattints egy mezőre)',
            clearTile: 'Aktív eszköz: 🧹 Mező törlése (kattints egy mezőre)'
        };
        spawnStatus.textContent = testSpawnTool ? (labels[testSpawnTool] || '') : 'Nincs aktív elhelyező eszköz';
        spawnStatus.classList.toggle('active', Boolean(testSpawnTool));
    }

    document.querySelectorAll('.test-tool-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.spawnTool === testSpawnTool);
    });

    if (levelSelect && typeof levelsConfig !== 'undefined' && levelSelect.options.length !== levelsConfig.length) {
        levelSelect.innerHTML = '';
        levelsConfig.forEach((cfg, idx) => {
            const num = idx + 1;
            const opt = document.createElement('option');
            opt.value = String(num);
            opt.textContent = `${num}. Szint (${cfg.colors} szín, ${cfg.moves} lépés)`;
            levelSelect.appendChild(opt);
        });
    }
    if (levelSelect && typeof currentLevel !== 'undefined') {
        const gameScreenEl = document.getElementById('game-screen');
        if (gameScreenEl && !gameScreenEl.classList.contains('hidden')) {
            levelSelect.value = String(currentLevel);
        }
    }

    if (typeof updateMainMenuUI === 'function') updateMainMenuUI();
    if (typeof updateBoosterBarUI === 'function') updateBoosterBarUI();
    if (typeof movesDisplay !== 'undefined' && movesDisplay && typeof movesLeft !== 'undefined') {
        const gameScreenEl = document.getElementById('game-screen');
        if (gameScreenEl && !gameScreenEl.classList.contains('hidden')) {
            movesDisplay.innerHTML = isInfiniteMovesActive() ? '∞' : movesLeft;
        }
    }
}

function setTestMode(enabled) {
    testModeEnabled = Boolean(enabled);
    if (!testModeEnabled) {
        testSpawnTool = null;
    }
    try {
        localStorage.setItem(TEST_MODE_KEY, testModeEnabled ? '1' : '0');
    } catch (e) {}

    syncTestModeUI();
    if (typeof updateMenu === 'function') updateMenu();
    if (typeof showTestToast === 'function') {
        showTestToast(testModeEnabled ? 'Tesztmód BEKAPCSOLVA (végtelen szív, booster, minden pálya nyitva)' : 'Tesztmód KIKAPCSOLVA');
    }
}

function showTestToast(text) {
    const old = document.querySelector('.test-toast');
    if (old) old.remove();
    const el = document.createElement('div');
    el.className = 'test-toast';
    el.textContent = text;
    document.body.appendChild(el);
    setTimeout(() => {
        el.classList.add('fade-out');
        setTimeout(() => el.remove(), 260);
    }, 1700);
}

function openTestPanel() {
    const panel = document.getElementById('test-panel-overlay');
    if (!panel) return;
    syncTestModeUI();
    if (typeof openOverlay === 'function') openOverlay(panel);
    else panel.classList.remove('hidden');
}

function closeTestPanel() {
    const panel = document.getElementById('test-panel-overlay');
    if (!panel) return;
    if (typeof closeOverlay === 'function') closeOverlay(panel);
    else panel.classList.add('hidden');
}

function applyTestSpawnTool(idx) {
    if (!testSpawnTool || !squares[idx]) return;
    const sq = squares[idx];
    if (testSpawnTool === 'clearTile') {
        if (sq.classList.contains('wall')) {
            if (typeof wallHealth !== 'undefined') wallHealth[idx] = 0;
            sq.classList.remove('wall', 'wall-strong', 'wall-cracked');
        }
        if (typeof layerHealth !== 'undefined' && layerHealth[idx] > 0) {
            layerHealth[idx] = 0;
            if (typeof glassSquares !== 'undefined' && glassSquares[idx]) {
                glassSquares[idx].classList.remove('glass-1', 'glass-2');
            }
        }
        sq.innerHTML = '';
        if (typeof updateGoalUI === 'function') updateGoalUI();
        if (typeof scheduleBoardStep === 'function') scheduleBoardStep();
        showTestToast(`Mező #${idx} törölve`);
        return;
    }

    if (sq.classList.contains('wall')) {
        if (typeof wallHealth !== 'undefined') wallHealth[idx] = 0;
        sq.classList.remove('wall', 'wall-strong', 'wall-cracked');
    }
    if (testSpawnTool === 'horiz') sq.innerHTML = powerHorizHTML;
    else if (testSpawnTool === 'vert') sq.innerHTML = powerVertHTML;
    else if (testSpawnTool === 'bomb') sq.innerHTML = powerBombHTML;
    else if (testSpawnTool === 'colorbomb') sq.innerHTML = powerColorBombHTML;

    if (typeof playSound === 'function') playSound('powerup');
    if (typeof updateGoalUI === 'function') updateGoalUI();
    showTestToast(`Elhelyezve (#${idx})`);
}

function testInstantWin() {
    const gameScreenEl = document.getElementById('game-screen');
    if (!gameScreenEl || gameScreenEl.classList.contains('hidden')) {
        showTestToast('Előbb indíts el egy pályát!');
        return;
    }
    const cfg = levelsConfig[currentLevel - 1];
    if (!cfg) return;

    // Minden cél teljesítése
    for (let i = 0; i < layerHealth.length; i++) {
        layerHealth[i] = 0;
        if (glassSquares[i]) glassSquares[i].classList.remove('glass-1', 'glass-2');
    }
    squares.forEach((sq, i) => {
        if (sq && sq.classList.contains('wall')) {
            if (typeof wallHealth !== 'undefined') wallHealth[i] = 0;
            sq.classList.remove('wall', 'wall-strong', 'wall-cracked');
            sq.innerHTML = '';
        }
    });
    if (cfg.goals) {
        cfg.goals.forEach(g => {
            if (g.type === 'collect') collectedItems[g.target] = g.amount;
        });
    }
    if (cfg.starThresholds && score < cfg.starThresholds[0]) {
        score = cfg.starThresholds[0];
    }
    if (typeof updateGoalUI === 'function') updateGoalUI();
    closeTestPanel();
    if (typeof checkWinCondition === 'function') checkWinCondition();
}

function testInstantLose() {
    const gameScreenEl = document.getElementById('game-screen');
    if (!gameScreenEl || gameScreenEl.classList.contains('hidden')) {
        showTestToast('Előbb indíts el egy pályát!');
        return;
    }
    isGameWon = false;
    infiniteMovesEnabled = false;
    try { localStorage.setItem(TEST_INF_MOVES_KEY, '0'); } catch (e) {}
    movesLeft = 0;
    if (movesDisplay) movesDisplay.innerHTML = '0';
    gameState = 'IDLE';
    closeTestPanel();
    if (typeof checkGameOver === 'function') checkGameOver();
}

function testClearObstacles() {
    const gameScreenEl = document.getElementById('game-screen');
    if (!gameScreenEl || gameScreenEl.classList.contains('hidden')) {
        showTestToast('Előbb indíts el egy pályát!');
        return;
    }
    for (let i = 0; i < layerHealth.length; i++) {
        layerHealth[i] = 0;
        if (glassSquares[i]) glassSquares[i].classList.remove('glass-1', 'glass-2');
    }
    squares.forEach((sq, i) => {
        if (sq && sq.classList.contains('wall')) {
            if (typeof wallHealth !== 'undefined') wallHealth[i] = 0;
            sq.classList.remove('wall', 'wall-strong', 'wall-cracked');
            sq.innerHTML = '';
        }
    });
    if (typeof updateGoalUI === 'function') updateGoalUI();
    if (typeof scheduleBoardStep === 'function') scheduleBoardStep();
    showTestToast('Minden fal és üveg törölve!');
}

function initTestModeUI() {
    const fab = document.getElementById('btn-test-mode-fab');
    const closeBtn = document.getElementById('btn-close-test-panel');
    const overlay = document.getElementById('test-panel-overlay');
    const toggleBtn = document.getElementById('btn-test-toggle-mode');
    const infMovesBtn = document.getElementById('btn-test-toggle-inf-moves');
    const jumpBtn = document.getElementById('btn-test-jump-level');
    const levelSelect = document.getElementById('test-level-select');

    if (fab) fab.addEventListener('click', openTestPanel);
    if (closeBtn) closeBtn.addEventListener('click', closeTestPanel);
    if (overlay) {
        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) closeTestPanel();
        });
    }
    if (toggleBtn) toggleBtn.addEventListener('click', () => setTestMode(!testModeEnabled));
    if (infMovesBtn) {
        infMovesBtn.addEventListener('click', () => {
            if (!testModeEnabled) setTestMode(true);
            infiniteMovesEnabled = !infiniteMovesEnabled;
            try { localStorage.setItem(TEST_INF_MOVES_KEY, infiniteMovesEnabled ? '1' : '0'); } catch (e) {}
            syncTestModeUI();
        });
    }
    if (jumpBtn && levelSelect) {
        jumpBtn.addEventListener('click', () => {
            if (!testModeEnabled) setTestMode(true);
            const lvl = parseInt(levelSelect.value, 10) || 1;
            localStorage.removeItem('activeMatchState');
            if (typeof gameLoop !== 'undefined') clearInterval(gameLoop);
            if (typeof resumeGame === 'function') resumeGame();
            closeTestPanel();
            if (typeof triggerPreLevelSplash === 'function') triggerPreLevelSplash(lvl);
        });
    }

    const bind = (id, fn) => {
        const el = document.getElementById(id);
        if (el) el.addEventListener('click', fn);
    };

    bind('btn-test-add-moves', () => {
        if (!testModeEnabled) setTestMode(true);
        movesLeft += 5;
        if (movesDisplay) movesDisplay.innerHTML = isInfiniteMovesActive() ? '∞' : movesLeft;
        showTestToast('+5 lépés');
    });
    bind('btn-test-one-move', () => {
        if (!testModeEnabled) setTestMode(true);
        infiniteMovesEnabled = false;
        try { localStorage.setItem(TEST_INF_MOVES_KEY, '0'); } catch (e) {}
        movesLeft = 1;
        syncTestModeUI();
        showTestToast('Lépések beállítva: 1');
    });
    bind('btn-test-win', testInstantWin);
    bind('btn-test-lose', testInstantLose);
    bind('btn-test-clear-obs', testClearObstacles);
    bind('btn-test-shuffle', () => {
        if (typeof shuffleBoard === 'function') shuffleBoard();
        showTestToast('Tábla megkeverve!');
    });
    bind('btn-test-add-stars', () => {
        starCurrency += 50;
        if (typeof saveProgress === 'function') saveProgress();
        if (typeof updateMainMenuUI === 'function') updateMainMenuUI();
        if (typeof updateShopUI === 'function') updateShopUI();
        showTestToast('+50 csillag');
    });
    bind('btn-test-refill-hearts', () => {
        hearts = getMaxHearts();
        lastHeartTime = Date.now();
        if (typeof saveProgress === 'function') saveProgress();
        if (typeof updateMainMenuUI === 'function') updateMainMenuUI();
        if (typeof updateShopUI === 'function') updateShopUI();
        showTestToast('Szívek feltöltve!');
    });
    bind('btn-test-add-boosters', () => {
        Object.keys(boosters).forEach(k => { boosters[k] = (boosters[k] || 0) + 5; });
        if (typeof saveProgress === 'function') saveProgress();
        if (typeof updateBoosterBarUI === 'function') updateBoosterBarUI();
        if (typeof updateShopUI === 'function') updateShopUI();
        showTestToast('Minden booster +5');
    });
    bind('btn-test-reset-save', () => {
        if (confirm('Biztosan törlöd a helyi mentést? (A tesztmód beállítás megmarad.)')) {
            localStorage.removeItem('match3_save_data');
            localStorage.removeItem('activeMatchState');
            localStorage.removeItem('LevelProgress');
            location.reload();
        }
    });

    document.querySelectorAll('.test-tool-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            if (!testModeEnabled) setTestMode(true);
            const tool = btn.dataset.spawnTool;
            testSpawnTool = (testSpawnTool === tool) ? null : tool;
            syncTestModeUI();
            if (testSpawnTool) {
                closeTestPanel();
                showTestToast('Kattints egy mezőre az elhelyezéshez!');
            }
        });
    });

    // --- REJTETT ELŐHOZÁS: 5 gyors koppintás a logón vagy a pontszámon ---
    let secretTapCount = 0;
    let secretTapTimer = null;
    const handleSecretTap = () => {
        secretTapCount++;
        clearTimeout(secretTapTimer);
        if (secretTapCount >= 5) {
            secretTapCount = 0;
            if (!testModeEnabled) setTestMode(true);
            openTestPanel();
            return;
        }
        secretTapTimer = setTimeout(() => { secretTapCount = 0; }, 1800);
    };

    document.querySelectorAll('.menu-logo-img, .hero-logo-img, .score-text').forEach(el => {
        el.style.pointerEvents = 'auto';
        el.addEventListener('pointerdown', handleSecretTap);
    });

    syncTestModeUI();
}

document.addEventListener('DOMContentLoaded', initTestModeUI);

// --- BILLENTYŰZETES GYORSGOMBOK (desktop + tesztmód) ---
window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        if (!testModeEnabled) setTestMode(true);
        openTestPanel();
        return;
    }
    if (!testModeEnabled || hoveredSquareId === null) return;
    if (!squares[hoveredSquareId]) return;

    if (e.key === '1') {
        squares[hoveredSquareId].innerHTML = powerHorizHTML;
    } else if (e.key === '2') {
        squares[hoveredSquareId].innerHTML = powerVertHTML;
    } else if (e.key === '3') {
        squares[hoveredSquareId].innerHTML = powerBombHTML;
    } else if (e.key === '4') {
        squares[hoveredSquareId].innerHTML = powerColorBombHTML;
    } else if (e.key === '0') {
        score += 100;
        if (scoreDisplay) scoreDisplay.innerHTML = score;
        if (typeof checkWinCondition === 'function') checkWinCondition();
    } else if (e.key === 'Escape' && testSpawnTool) {
        testSpawnTool = null;
        syncTestModeUI();
    }
});
