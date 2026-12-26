// Mentés: Minden sikeres lépés vagy pukkanás végén hívd meg
function saveCurrentMatchState() {
    const gridState = squares.map(sq => ({
        html: sq.innerHTML,
        className: sq.className
    }));

    const gameStateToSave = {
        level: currentLevel,
        moves: movesLeft,
        score: score,
        goals: JSON.parse(JSON.stringify(collectedItems)),
        grid: gridState,
        layerHealth: [...layerHealth],
        wallHealth: [...wallHealth],
        timestamp: Date.now()
    };

    localStorage.setItem('activeMatchState', JSON.stringify(gameStateToSave));
}

// Betöltés: Ez állítja vissza a változókat és a pályát
function resumeSavedGame(state) {
    movesLeft = state.moves;
    score = state.score;
    collectedItems = {};
    if (state.goals) {
        Object.keys(state.goals).forEach(key => {
            const normalizedKey = (typeof normalizeCandyId === 'function' && normalizeCandyId(key)) || key;
            collectedItems[normalizedKey] = (collectedItems[normalizedKey] || 0) + state.goals[key];
        });
    }
    layerHealth = state.layerHealth || [];
    wallHealth = state.wallHealth || squares.map(sq => sq && sq.classList.contains('wall') ? (sq.classList.contains('wall-strong') ? 2 : 1) : 0);

    if (movesDisplay) {
        movesDisplay.innerHTML = (typeof isInfiniteMovesActive === 'function' && isInfiniteMovesActive()) ? '∞' : movesLeft;
    }
    if (scoreDisplay) scoreDisplay.innerHTML = score;

    state.grid.forEach((data, i) => {
        if (squares[i]) {
            squares[i].className = data.className;
            squares[i].innerHTML = (typeof upgradeSavedTileHTML === 'function')
                ? upgradeSavedTileHTML(data.html)
                : data.html;
            if (squares[i].classList.contains('wall')) {
                squares[i].classList.remove('wall-strong', 'wall-cracked');
                if (wallHealth[i] === 2) squares[i].classList.add('wall-strong');
                else if (wallHealth[i] === 1 && data.className.includes('wall-cracked')) squares[i].classList.add('wall-cracked');
            }
        }
    });

    glassSquares.forEach((glassTile, i) => {
        if (glassTile) {
            glassTile.classList.remove('glass-2', 'glass-1');
            if (layerHealth[i] === 1) glassTile.classList.add('glass-1');
            else if (layerHealth[i] === 2) glassTile.classList.add('glass-2');
        }
    });

    updateGoalUI();
    return true;
}

// --- KÉP ELŐBETÖLTŐ ÉS DEKÓDOLÓ ---
const preloadedImageCache = new Map();

function preloadImage(src) {
    if (!src) return Promise.resolve();
    if (preloadedImageCache.has(src)) return preloadedImageCache.get(src);

    const promise = new Promise((resolve) => {
        const img = new Image();
        let settled = false;
        const done = () => {
            if (settled) return;
            settled = true;
            resolve();
        };

        img.onload = () => {
            if (typeof img.decode === 'function') {
                img.decode().then(done).catch(done);
            } else {
                done();
            }
        };
        img.onerror = done;
        img.src = src;

        if (img.complete) {
            if (typeof img.decode === 'function') {
                img.decode().then(done).catch(done);
            } else {
                done();
            }
        }
    });

    preloadedImageCache.set(src, promise);
    return promise;
}

function preloadAssets(urls, onProgress, timeoutMs = 8000) {
    const unique = [...new Set(urls.filter(Boolean))];
    if (unique.length === 0) {
        if (onProgress) onProgress(1);
        return Promise.resolve();
    }

    let loaded = 0;
    const allDone = Promise.all(
        unique.map((url) =>
            preloadImage(url).then(() => {
                loaded++;
                if (onProgress) onProgress(loaded / unique.length);
            })
        )
    );

    const timeout = new Promise((resolve) => setTimeout(resolve, timeoutMs));
    return Promise.race([allDone, timeout]);
}

function getStartupAssetList(savedState) {
    const uiAssets = [
        'assets/theme/bg-cozy.jpg',
        'assets/ui/logo-ribbon.png',
        'assets/ui/banner-palyak.png',
        'assets/ui/banner-bolt.png',
        'assets/ui/card-gold.png',
        'assets/ui/card-pink.png',
        'assets/ui/card-locked.png',
        'assets/ui/pill-cream.png',
        'assets/ui/btn-shop.png',
        'assets/ui/btn-close.png',
        'assets/ui/btn-play.png',
        'assets/ui/btn-gallery.png',
        'assets/ui/btn-home.png',
        'assets/ui/btn-restart.png',
        'assets/ui/leaf-sprig.png',
        'assets/ui/modal-card-bg.png',
        'assets/ui/score-pill-bg.png'
    ];
    const heartAssets = Object.values(CANDY_SPRITES);
    const iconAssets = Object.values(UI_ICONS);
    const list = [...uiAssets, ...heartAssets, ...iconAssets];

    if (savedState && savedState.level && typeof levelsConfig !== 'undefined') {
        const cfg = levelsConfig[savedState.level - 1];
        if (cfg && cfg.backgroundImage) list.push(cfg.backgroundImage);
    } else if (typeof levelsConfig !== 'undefined' && levelsConfig[0] && levelsConfig[0].backgroundImage) {
        list.push(levelsConfig[0].backgroundImage);
    }

    return list;
}

// --- JÁTÉK INDÍTÁSA (INITIALIZATION) ---
document.addEventListener('DOMContentLoaded', () => {
    const brandContent = document.getElementById('loader-brand-content');
    const tipsContent = document.getElementById('loader-tips-content');
    const splashContent = document.getElementById('loader-splash-content');
    const bar = document.getElementById('brand-loading-bar-fill');
    const loadingText = brandContent ? brandContent.querySelector('.loading-text') : null;

    if (tipsContent) tipsContent.classList.add('hidden');
    if (splashContent) splashContent.classList.add('hidden');
    if (brandContent) brandContent.classList.remove('hidden');

    showScreen(loadingScreen);

    loadProgress();
    if (typeof updateBoosterBarUI === 'function') updateBoosterBarUI();

    const savedRaw = localStorage.getItem('activeMatchState');
    let savedState = null;
    try {
        if (savedRaw) savedState = JSON.parse(savedRaw);
    } catch (e) {
        localStorage.removeItem('activeMatchState');
    }

    if (bar) {
        bar.style.transition = 'width 0.18s ease-out';
        bar.style.width = '8%';
    }

    const startTimestamp = performance.now();
    const minBrandTime = 650;
    const assetsToLoad = getStartupAssetList(savedState);

    preloadAssets(assetsToLoad, (ratio) => {
        if (bar) {
            const pct = Math.max(8, Math.round(ratio * 100));
            bar.style.width = `${pct}%`;
        }
    }).then(() => {
        if (bar) bar.style.width = '100%';
        if (loadingText) loadingText.textContent = 'Kész!';

        const elapsed = performance.now() - startTimestamp;
        const remaining = Math.max(0, minBrandTime - elapsed);

        setTimeout(() => {
            loadingScreen.classList.add('fade-out');

            setTimeout(() => {
                if (savedState) {
                    startLevel();
                } else {
                    showScreen(startScreen);
                }

                loadingScreen.classList.remove('fade-out');
                if (brandContent) brandContent.classList.add('hidden');
                if (tipsContent) tipsContent.classList.remove('hidden');

                const randomTip = loadingTips[Math.floor(Math.random() * loadingTips.length)];
                const tipIcon = document.getElementById('loading-tip-icon');
                const tipTitle = document.getElementById('loading-tip-title');
                const tipText = document.getElementById('loading-tip-text');
                if (tipIcon) tipIcon.innerHTML = randomTip.icon;
                if (tipTitle) tipTitle.innerHTML = randomTip.title;
                if (tipText) tipText.innerHTML = randomTip.text;
            }, 260);
        }, remaining);
    });
});
