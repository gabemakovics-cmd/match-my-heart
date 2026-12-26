// --- GLOBÁLIS SEGÉDVÁLTOZÓK ---
let selectedLevelToPlay = null; 
let scrollTimeout;


function checkHeartRegen() {
    let currentMax = getMaxHearts(); // <--- 5 vagy 8

    if (hearts >= currentMax) return;

    let now = Date.now();
    let diff = now - lastHeartTime;
    let heartsToAdd = Math.floor(diff / HEART_REGEN_TIME);

    if (heartsToAdd > 0) {
        // Itt is a dinamikus maximumot nézzük
        hearts = Math.min(currentMax, hearts + heartsToAdd);
        lastHeartTime += heartsToAdd * HEART_REGEN_TIME; 
        
        saveProgress();
        
        // Frissítjük a UI-t, ha épp látható
        updateMainMenuUI();
    }
}

// UI frissítése (Szürke Play gomb)
function updateMainMenuUI() {
    const currencyEl = document.getElementById('menu-star-currency');
    if (currencyEl) currencyEl.innerHTML = starCurrency;

    const heartsEl = document.getElementById('menu-hearts-count');
    const timerEl = document.getElementById('menu-hearts-timer');
    
    if (heartsEl) heartsEl.innerHTML = hearts;

    if (hearts < getMaxHearts()) {
        timerEl.classList.remove('hidden');
        let now = Date.now();
        let timePassed = now - lastHeartTime;
        let timeLeft = Math.max(0, HEART_REGEN_TIME - timePassed);
        
        let minutes = Math.floor(timeLeft / 60000);
        let seconds = Math.floor((timeLeft % 60000) / 1000);
        timerEl.innerHTML = `${minutes}:${seconds < 10 ? '0' : ''}${seconds}`;
    } else {
        timerEl.classList.add('hidden');
    }
    
    // Play gomb intelligens állapota
    const playBtn = document.getElementById('btn-play');
    const unlimited = typeof isTestModeActive === 'function' && isTestModeActive();
    if (playBtn) {
        if (hearts === 0 && !unlimited) {
            playBtn.classList.add('disabled-btn');
            playBtn.disabled = true;
        } else {
            playBtn.classList.remove('disabled-btn');
            playBtn.disabled = false;
        }
    }
}

// Ezt az időzítőt indítsd el a játék elején (DOMContentLoaded):
setInterval(() => {
    checkHeartRegen();
    // Csak akkor frissítjük a UI-t, ha épp a főmenüben vagy a boltban vagyunk!
    if (!document.getElementById('main-menu').classList.contains('hidden')) {
        updateMainMenuUI();
    }
    if (shopOverlay && !shopOverlay.classList.contains('hidden')) {
        updateShopUI();
    }
}, 1000);


// Navigáció a Kezdőképernyőről a Pályaválasztóba
if (btnEnterGame) {
    btnEnterGame.addEventListener('click', () => {
        playSound('tap');
        triggerHaptic(12);
        transitionToMainMenu();
    });
}


// --- 1. A JÁTÉK INDÍTÁSA GOMB ---
if (btnPlay) {
    btnPlay.onclick = () => {
        playSound('tap');
        triggerHaptic(14);
        const testOn = typeof isTestModeActive === 'function' && isTestModeActive();
        if (hearts > 0 || testOn) {
            triggerPreLevelSplash(selectedLevelToPlay);
        } else {
            openNoHeartsModal("Várj, amíg visszatöltődik, vagy szerezz újat a boltban!");
        }
    };
}

// --- 2. GÖRDÍTÉS ÉS KIVÁLASZTÁS LOGIKA ---
let carouselRafId = null;
function updateCarouselScales() {
    if (!levelButtonsContainer) return;
    const containerRect = levelButtonsContainer.getBoundingClientRect();
    if (containerRect.width === 0) return;
    const containerCenter = containerRect.left + containerRect.width / 2;
    const buttons = levelButtonsContainer.querySelectorAll('.level-btn');
    const maxDist = Math.max(containerRect.width * 0.45, 160);

    buttons.forEach((btn) => {
        const rect = btn.getBoundingClientRect();
        const btnCenter = rect.left + rect.width / 2;
        const norm = Math.min(1, Math.abs(containerCenter - btnCenter) / maxDist);
        const scale = 1.14 - norm * 0.24;
        const opacity = 1 - norm * 0.28;
        btn.style.setProperty('--carousel-scale', scale.toFixed(3));
        btn.style.opacity = opacity.toFixed(3);
    });
}

if (levelButtonsContainer) {
    levelButtonsContainer.addEventListener('scroll', () => {
        if (!carouselRafId) {
            carouselRafId = requestAnimationFrame(() => {
                carouselRafId = null;
                updateCarouselScales();
            });
        }
        clearTimeout(scrollTimeout);
        scrollTimeout = setTimeout(detectCenteredLevel, 90);
    }, { passive: true });
}

function detectCenteredLevel() {
    const containerRect = levelButtonsContainer.getBoundingClientRect();
    const containerCenter = containerRect.left + containerRect.width / 2;
    
    let closestBtn = null;
    let minDistance = Infinity;
    let closestLevelNum = 1;

    const buttons = levelButtonsContainer.querySelectorAll('.level-btn');
    
    buttons.forEach((btn, index) => {
        const rect = btn.getBoundingClientRect();
        const btnCenter = rect.left + rect.width / 2;
        const distance = Math.abs(containerCenter - btnCenter);

        if (distance < minDistance) {
            minDistance = distance;
            closestBtn = btn;
            closestLevelNum = index + 1;
        }
    });

    if (closestBtn) {
        const testOn = typeof isTestModeActive === 'function' && isTestModeActive();
        let maxOpen = testOn ? levelsConfig.length : Math.min(unlockedLevel, levelsConfig.length);
        
        // Ha zártra görgetne, visszarántjuk az utolsó nyitottra
        if (closestLevelNum > maxOpen) {
            const targetBtn = buttons[maxOpen - 1];
            targetBtn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
        } else {
            // Ha érvényes pályán állt meg, frissítjük a célokat
            selectLevel(closestLevelNum, closestBtn);
        }
    }
}

// --- 3. MENÜ GENERÁLÁSA ---
function updateMenu() {
    levelButtonsContainer.innerHTML = ''; 
    const testOn = typeof isTestModeActive === 'function' && isTestModeActive();
    let maxOpen = testOn ? levelsConfig.length : Math.min(unlockedLevel, levelsConfig.length);

    // Ha van mentés, abból olvassuk ki, meddig jutottunk (felülírja az unlockLevel-t)
    let savedMax = 0;
    for (let lvl in userProgress) {
        if (userProgress[lvl].unlocked) savedMax = Math.max(savedMax, parseInt(lvl));
    }
    if (savedMax > maxOpen) maxOpen = savedMax;

    levelsConfig.forEach((config, index) => {
        let levelNum = index + 1;
        let btn = document.createElement('button');
        btn.className = 'level-btn';
        
        // Adatok lekérése a mentésből
        let levelData = userProgress[levelNum] || { stars: 0, highScore: 0, unlocked: false };
        let stars = levelData.stars;

        // Gomb tartalma: Szám + Csillagok konténer
        // A számot egy külön span-be tesszük, hogy formázható legyen
        btn.innerHTML = `<span class="level-number">${levelNum}</span>`;
        
        // Csillagok kirajzolása a gomb belsejébe (alulra)
        let starContainer = document.createElement('div');
        starContainer.className = 'btn-stars';
        for (let i = 0; i < 3; i++) {
            let s = document.createElement('span');
            s.innerHTML = renderIconImg('star', 'level-star-img', '');
            if (i < stars) s.classList.add('star-filled');
            starContainer.appendChild(s);
        }
        btn.appendChild(starContainer);

        // Állapotok beállítása
        if (levelNum < maxOpen || (levelNum === maxOpen && levelData.unlocked)) {
            // Már megcsinált vagy nyitott pálya
            if (stars === 3) {
                btn.classList.add('level-gold'); // Aranykeret
            } else {
                btn.classList.add('level-completed');
            }
        } else if (levelNum === maxOpen) {
            // Éppen következő (még 0 csillagos)
            btn.classList.add('level-current');
        } else {
            // Zárt
            btn.classList.add('level-locked');
        }
        
        btn.onclick = () => {
            if (levelNum > maxOpen) return; // Zártra nem kattintunk
            btn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
            // Fontos: a kattintás csak görget, a detectCenteredLevel hívja majd meg a selectLevel-t!
        };

        levelButtonsContainer.appendChild(btn);
    });

    requestAnimationFrame(() => {
        const btns = levelButtonsContainer.querySelectorAll('.level-btn');
        let targetLevel = selectedLevelToPlay || maxOpen;
        if (targetLevel > maxOpen) targetLevel = maxOpen;

        const startBtn = btns[targetLevel - 1];
        if (startBtn) {
            startBtn.scrollIntoView({ behavior: 'auto', inline: 'center', block: 'nearest' });
            selectLevel(targetLevel, startBtn);
        }
        updateCarouselScales();
    });
}

// --- 4. CÉLOK MEGJELENÍTÉSE ---
// Célok és Rekord megjelenítése
function selectLevel(levelNum, btnElement) {
    selectedLevelToPlay = levelNum;

    document.querySelectorAll('.level-btn').forEach(b => b.classList.remove('level-selected'));
    btnElement.classList.add('level-selected');

    const goalsContainer = document.getElementById('info-goals');
    const badgeEl = document.getElementById('menu-highscore-badge');
    
    goalsContainer.innerHTML = '';

    // Fixált helyű Rekord kezelése
    let levelData = userProgress[levelNum] || { highScore: 0 };
    if (levelData.highScore > 0) {
        badgeEl.innerHTML = `<svg class="trophy-svg-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 21h8"/><path d="M12 17v4"/><path d="M7 4h10v5a5 5 0 0 1-10 0V4Z"/><path d="M7 6H4v2a3 3 0 0 0 3 3"/><path d="M17 6h3v2a3 3 0 0 1-3 3"/></svg> <span>${levelData.highScore}</span>`;
        badgeEl.classList.remove('hidden');
    } else {
        badgeEl.classList.add('hidden'); // Ha nincs rekord, eltűnik, de a helye megmarad!
    }

    let config = levelsConfig[levelNum - 1];
    config.goals.forEach(goal => {
        let goalSpan = document.createElement('div');
        if (goal.type === 'glass' || goal.type === 'wall') goalSpan.innerHTML = renderGoalIconHTML(goal, 'goal-preview-img');
        else if (goal.type === 'collect') goalSpan.innerHTML = `${renderGoalIconHTML(goal, 'goal-preview-img')} <span>x${goal.amount}</span>`;
        goalsContainer.appendChild(goalSpan);
    });

    document.getElementById('level-info-panel').classList.remove('hidden');
}


// --- SHOP FUNKCIÓK ---

function updateShopUI() {
    // 1. Egyenleg és szívek frissítése
    const starVal = document.getElementById('shop-stars-value');
    if (starVal) starVal.innerHTML = starCurrency;

    const heartsVal = document.getElementById('shop-hearts-value');
    const maxHearts = getMaxHearts();
    if (heartsVal) heartsVal.textContent = `${hearts} / ${maxHearts}`;

    const heartsPill = document.getElementById('shop-hearts-pill');
    if (heartsPill) heartsPill.classList.toggle('limit-active', maxHearts === 8);

    // 2. Szív gombok kezelése (A korábbi kódod marad, de letisztítva)
    updateHeartButtons();

    // 3. Boosterek kezelése (Ciklussal, hogy ne kelljen 5x leírni)
    const boosterTypes = ['hammer', 'rowClear', 'colClear', 'freeSwap', 'shuffle'];
    
    boosterTypes.forEach(type => {
        // Darabszám frissítése
        const countEl = document.getElementById(`count-${type}`);
        if (countEl) countEl.innerHTML = boosters[type];

        // Gomb állapotának frissítése (Vásárolható-e?)
        const btn = document.getElementById(`btn-buy-${type}`);
        if (btn) {
            const priceKey = type.toUpperCase().replace('CLEAR', '_CLEAR').replace('SWAP', '_SWAP');
            const price = SHOP_PRICES[priceKey];

            if (starCurrency >= price) {
                btn.classList.remove('disabled');
                btn.disabled = false;
            } else {
                btn.classList.add('disabled');
                btn.disabled = true;
            }
        }
    });
}

// Segédfüggvény a szív gombokhoz, hogy ne legyen túl hosszú az updateShopUI
function updateHeartButtons() {
    const btnHeart = document.getElementById('btn-buy-heart');
    if (btnHeart) {
        const canBuy = starCurrency >= SHOP_PRICES.ONE_HEART && hearts < getMaxHearts();
        btnHeart.classList.toggle('disabled', !canBuy);
        btnHeart.disabled = !canBuy;
        btnHeart.innerHTML = (hearts >= getMaxHearts()) ? "TELE" : `${SHOP_PRICES.ONE_HEART} ${renderIconImg('star', 'inline-star-img', 'csillag')}`;
    }

    const btnRefill = document.getElementById('btn-buy-refill');
    if (btnRefill) {
        const canBuy = starCurrency >= SHOP_PRICES.FULL_REFILL && hearts < getMaxHearts();
        btnRefill.classList.toggle('disabled', !canBuy);
        btnRefill.disabled = !canBuy;
        btnRefill.innerHTML = (hearts >= getMaxHearts()) ? "TELE" : `${SHOP_PRICES.FULL_REFILL} ${renderIconImg('star', 'inline-star-img', 'csillag')}`;
    }

    const btnLimit = document.getElementById('btn-buy-limit');
    if (btnLimit) {
        const canBuy = starCurrency >= SHOP_PRICES.LIMIT_BOOST;
        btnLimit.classList.toggle('disabled', !canBuy);
        btnLimit.disabled = !canBuy;
        
        if (getMaxHearts() === 8) {
            let minsLeft = Math.ceil((heartLimitExpiry - Date.now()) / 60000);
            btnLimit.innerHTML = `AKTÍV (${minsLeft}p)`;
        } else {
            btnLimit.innerHTML = `${SHOP_PRICES.LIMIT_BOOST} ${renderIconImg('star', 'inline-star-img', 'csillag')}`;
        }
    }
}

function buyItem(type) {
    let cost = 0;
    
    // Ár meghatározása a SHOP_PRICES alapján (amit a globals.js-be írtunk)
    switch(type) {
        case 'heart': cost = SHOP_PRICES.ONE_HEART; break;
        case 'refill': cost = SHOP_PRICES.FULL_REFILL; break;
        case 'limit': cost = SHOP_PRICES.LIMIT_BOOST; break;
        case 'hammer': cost = SHOP_PRICES.HAMMER; break;
        case 'rowClear': cost = SHOP_PRICES.ROW_CLEAR; break;
        case 'colClear': cost = SHOP_PRICES.COL_CLEAR; break;
        case 'freeSwap': cost = SHOP_PRICES.FREE_SWAP; break;
        case 'shuffle': cost = SHOP_PRICES.SHUFFLE; break;
    }

    if (starCurrency < cost) return;

    let success = false;

    // Speciális tárgyak (Szívek)
    if (type === 'heart' && hearts < getMaxHearts()) { hearts++; success = true; }
    else if (type === 'refill' && hearts < getMaxHearts()) { hearts = getMaxHearts(); success = true; }
    else if (type === 'limit') {
        heartLimitExpiry = Date.now() + (60 * 60 * 1000);
        hearts = 8;
        success = true;
    }
    // Boosterek ( Inventory növelése )
    else if (boosters.hasOwnProperty(type)) {
        boosters[type]++;
        success = true;
    }
    
        // --- ÚJ: Frissítjük a bónuszokat a pályán, hogy ne 0-t mutassanak ---
    if (typeof updateBoosterBarUI === 'function') {
        updateBoosterBarUI();
    }

    if (success) {
        starCurrency -= cost;
        saveProgress();
        updateShopUI();
        updateMainMenuUI();
        if (typeof playSound === 'function') playSound('buy');
        if (typeof triggerHaptic === 'function') triggerHaptic(15);

        const pulseEl = (el) => {
            if (!el) return;
            el.classList.remove('shop-buy-pop');
            void el.offsetWidth;
            el.classList.add('shop-buy-pop');
        };
        pulseEl(document.querySelector(`.shop-item[data-shop-item="${type}"]`));
        pulseEl(document.getElementById('shop-stars-pill'));
        if (type === 'heart' || type === 'refill' || type === 'limit') {
            pulseEl(document.getElementById('shop-hearts-pill'));
        }
        console.log(`Sikeres vásárlás: ${type}. Jelenleg: ${boosters[type] || hearts}`);
    }
}


// --- NINCS ELÉG SZÍV MODAL ---
function openNoHeartsModal(message) {
    const modal = document.getElementById('no-hearts-screen');
    const msgEl = document.getElementById('no-hearts-message');
    if (msgEl && message) msgEl.textContent = message;

    if (typeof playSound === 'function') playSound('invalid');
    if (typeof triggerHaptic === 'function') triggerHaptic(12);

    if (modal) {
        if (typeof openOverlay === 'function') openOverlay(modal);
        else modal.classList.remove('hidden');
    }
}

function closeNoHeartsModal(openShopAfter = false) {
    const modal = document.getElementById('no-hearts-screen');
    const finish = () => {
        if (openShopAfter && typeof openShop === 'function') {
            openShop();
            const livesTab = document.querySelector('.shop-tab[data-tab="lives"]');
            if (livesTab) livesTab.click();
        }
    };

    if (modal && typeof closeOverlay === 'function') {
        closeOverlay(modal, finish);
    } else {
        if (modal) modal.classList.add('hidden');
        finish();
    }
}

const btnNoHeartsClose = document.getElementById('btn-no-hearts-close');
if (btnNoHeartsClose) {
    btnNoHeartsClose.onclick = () => {
        if (typeof playSound === 'function') playSound('tap');
        closeNoHeartsModal(false);
    };
}

const btnNoHeartsShop = document.getElementById('btn-no-hearts-shop');
if (btnNoHeartsShop) {
    btnNoHeartsShop.onclick = () => {
        if (typeof playSound === 'function') playSound('tap');
        closeNoHeartsModal(true);
    };
}

const noHeartsOverlayEl = document.getElementById('no-hearts-screen');
if (noHeartsOverlayEl) {
    noHeartsOverlayEl.addEventListener('click', (e) => {
        if (e.target === noHeartsOverlayEl) closeNoHeartsModal(false);
    });
}

// --- KÉPERNYŐVÁLTÓ FUNKCIÓ ---
function showScreen(screenElement) {
    const noHeartsScreen = document.getElementById('no-hearts-screen');
    [loadingScreen, startScreen, mainMenu, gameScreen, galleryScreen, shopOverlay, winScreen, confirmScreen, noHeartsScreen, gameOverScreen, successOverlay, skipOverlay].forEach(s => {
        if (s && s !== screenElement) {
            clearTimeout(s._closeTimer);
            s.classList.add('hidden');
            s.classList.remove('fade-out', 'screen-enter', 'overlay-entering', 'overlay-closing');
        }
    });

    if (screenElement) {
        clearTimeout(screenElement._closeTimer);
        screenElement.classList.remove('hidden', 'fade-out', 'overlay-closing');
        screenElement.classList.remove('screen-enter');
        void screenElement.offsetWidth;
        screenElement.classList.add('screen-enter');
    }
}


// --- GYORS, APP-SZERŰ ÁTMENET A FŐMENÜBE ---
function transitionToMainMenu() {
    showScreen(mainMenu);
    if (typeof updateMenu === 'function') updateMenu();
    if (typeof updateMainMenuUI === 'function') updateMainMenuUI();
}


// --- ESEMÉNYKEZELŐK ---

btnGallery.addEventListener('click', () => {
    if (typeof playSound === 'function') playSound('tap');
    if (typeof triggerHaptic === 'function') triggerHaptic(8);
    loadGallery();
    showScreen(galleryScreen);
});

btnBackGallery.addEventListener('click', () => {
    if (typeof playSound === 'function') playSound('tap');
    showScreen(mainMenu);
});

// --- KILÉPÉS MEGERŐSÍTÉSE (Okosított) ---

if (btnBackMenu) {
    btnBackMenu.addEventListener('click', () => {
        if (typeof playSound === 'function') playSound('tap');
        pauseGame();

        let config = levelsConfig[currentLevel - 1];
        let maxMoves = config ? config.moves : 0;

        let hasActionTaken = (movesLeft < maxMoves) || hasUsedBooster;
        const testOn = typeof isTestModeActive === 'function' && isTestModeActive();

        if (hasActionTaken && !isGameWon && !testOn) {
            const penaltyText = document.querySelector('.heart-penalty-text');
            if (penaltyText) penaltyText.style.display = 'flex';

            if (confirmScreen) openOverlay(confirmScreen);
        } else {
            resumeGame();
            localStorage.removeItem('activeMatchState');
            if (typeof gameLoop !== 'undefined') clearInterval(gameLoop);
            transitionToMainMenu();
        }
    });
}

// Igen gomb (Kilépés + Szívvesztés)
if (btnYes) {
    btnYes.onclick = () => {
        if (typeof playSound === 'function') playSound('tap');
        resumeGame();
        closeOverlay(confirmScreen, () => {
            const testOn = typeof isTestModeActive === 'function' && isTestModeActive();
            if (!testOn && hearts > 0 && !isGameWon) {
                hearts--;
                if (hearts === getMaxHearts() - 1) {
                    lastHeartTime = Date.now();
                }
                saveProgress();
            }

            localStorage.removeItem('activeMatchState');
            if (typeof gameLoop !== 'undefined') clearInterval(gameLoop);
            transitionToMainMenu();
        });
    };
}

// Nem gomb (Folytatás)
if (btnNo) {
    btnNo.onclick = () => {
        if (typeof playSound === 'function') playSound('tap');
        closeOverlay(confirmScreen, () => {
            resumeGame();
        });
    };
}

// --- GAME OVER GOMBOK ---

// Újrapróbálom gomb
if (btnGameOverRestart) {
    btnGameOverRestart.addEventListener('click', () => {
        if (typeof playSound === 'function') playSound('tap');
        const testOn = typeof isTestModeActive === 'function' && isTestModeActive();
        if (hearts > 0 || testOn) {
            closeOverlay(gameOverScreen, () => {
                score = 0;
                if (typeof scoreDisplay !== 'undefined') scoreDisplay.innerHTML = score;
                localStorage.removeItem('activeMatchState');
                triggerPreLevelSplash(currentLevel);
            });
        } else {
            closeOverlay(gameOverScreen, () => {
                transitionToMainMenu();
                openNoHeartsModal("Nincs elég szíved az újrakezdéshez!");
            });
        }
    });
}

// Vissza a menübe gomb
if (btnGameOverMenu) {
    btnGameOverMenu.addEventListener('click', () => {
        if (typeof playSound === 'function') playSound('tap');
        closeOverlay(gameOverScreen, () => {
            if (typeof gameLoop !== 'undefined') clearInterval(gameLoop);
            localStorage.removeItem('activeMatchState');
            transitionToMainMenu();
        });
    });
}

// Újrajátszás gomb a győzelmi képernyőn
const btnRestartFromWin = document.getElementById('btn-restart-from-win');
if (btnRestartFromWin) {
    btnRestartFromWin.onclick = () => {
        if (typeof playSound === 'function') playSound('tap');
        const testOn = typeof isTestModeActive === 'function' && isTestModeActive();
        if (hearts > 0 || testOn) {
            if (typeof gameLoop !== 'undefined') clearInterval(gameLoop);
            closeOverlay(winScreen, () => {
                triggerPreLevelSplash(currentLevel);
            });
        } else {
            closeOverlay(winScreen, () => {
                transitionToMainMenu();
                openNoHeartsModal("Nincs elég szíved az újrakezdéshez!");
            });
        }
    };
}

// --- PRE-LEVEL SPLASH LOGIKA (Gyors, átkattintható + előtöltéssel) ---
function triggerPreLevelSplash(levelNum) {
    const config = levelsConfig[levelNum - 1];
    if (!config) return;

    if (typeof preloadImage === 'function' && config.backgroundImage) {
        preloadImage(config.backgroundImage);
    }

    showScreen(loadingScreen);

    const brandEl = document.getElementById('loader-brand-content');
    const tipsEl = document.getElementById('loader-tips-content');
    const splashEl = document.getElementById('loader-splash-content');
    if (brandEl) brandEl.classList.add('hidden');
    if (tipsEl) tipsEl.classList.add('hidden');
    if (splashEl) splashEl.classList.remove('hidden');

    document.getElementById('splash-level-number').innerHTML = `${levelNum}. Szint`;
    document.getElementById('splash-moves-count').innerHTML = config.moves;

    const goalsContainer = document.getElementById('splash-goals');
    goalsContainer.innerHTML = '';

    let totalWalls = ((config.walls ? config.walls.length : 0) + (config.strongWalls ? config.strongWalls.length : 0));
    let totalGlass = 0;
    if (config.glassLayout) {
        config.glassLayout.forEach(row => { for (let char of row) totalGlass += parseInt(char); });
    }

    config.goals.forEach((goal, index) => {
        let iconHTML = '', amount = 0;
        if (goal.type === 'glass') { iconHTML = renderGoalIconHTML(goal, 'splash-goal-img'); amount = totalGlass; }
        else if (goal.type === 'wall') { iconHTML = renderGoalIconHTML(goal, 'splash-goal-img'); amount = totalWalls; }
        else if (goal.type === 'collect') { iconHTML = renderGoalIconHTML(goal, 'splash-goal-img'); amount = goal.amount; }

        if (amount > 0) {
            let delay = index * 0.1;
            goalsContainer.innerHTML += `
                <div class="splash-goal-item" style="animation-delay: ${delay}s">
                    <span class="splash-goal-emoji">${iconHTML}</span>
                    <span class="splash-goal-amount">x${amount}</span>
                </div>
            `;
        }
    });

    startLevel(levelNum, true);

    let finished = false;
    const finishSplash = () => {
        if (finished) return;
        finished = true;
        clearTimeout(autoTimer);
        loadingScreen.removeEventListener('pointerdown', finishSplash);
        loadingScreen.classList.add('fade-out');

        setTimeout(() => {
            showScreen(gameScreen);
            if (tipsEl) tipsEl.classList.remove('hidden');
            if (splashEl) splashEl.classList.add('hidden');
            loadingScreen.classList.remove('fade-out');
        }, 240);
    };

    const autoTimer = setTimeout(finishSplash, 1350);
    setTimeout(() => {
        if (!finished) loadingScreen.addEventListener('pointerdown', finishSplash, { once: true });
    }, 280);
}


// Pálya indítása
function startLevel(level, isQuiet = false) {
    const saved = localStorage.getItem('activeMatchState');
    let state = null;
    let isResuming = false;
    
    if (saved) {
        state = JSON.parse(saved);
        // Ha nem adtál meg szintet (pl. frissítés), vagy ugyanazt a szintet választottad
        if (level === undefined || state.level === level) {
            currentLevel = state.level;
            isResuming = true;
        } else {
            // Ha a menüben egy MÁSIK szintre kattintottál, töröljük a régit
            localStorage.removeItem('activeMatchState');
            currentLevel = level;
        }
    } else {
        currentLevel = level;
    }

    hasUsedBooster = false;

    // 1. Tábla alapjainak legenerálása (ez rakja le az üveget és a falakat is az 1. szint szerint)
    grid.innerHTML = '';
    squares.length = 0;
    createBoard(); 

    // 2. Megpróbáljuk felülírni az alap pályát a mentéssel
    let resumed = false;
    if (isResuming && state) {
        resumed = resumeSavedGame(state); 
    }

    // 3. Ha NINCS MENTÉS, csak akkor nullázzuk a pontokat és a UI-t
    if (!resumed) {
        score = 0;
        collectedItems = {};
        if (scoreDisplay) scoreDisplay.innerHTML = score;
        
        document.getElementById('score-fill').style.width = '0%';
        document.getElementById('score-text').innerHTML = '0';
        document.querySelectorAll('.star-marker').forEach(s => s.classList.remove('active'));
    }

    // 4. Felső sáv és csillag-határok beállítása (ez mindenképp kell)
    const topBar = document.getElementById('game-top-bar');
    if (topBar) topBar.classList.remove('hidden');

    let config = levelsConfig[currentLevel - 1];
    if (config && config.starThresholds) {
        const maxScore = config.starThresholds[2] * 1.1; 
        
        document.getElementById('star-marker-1').style.left = (config.starThresholds[0] / maxScore * 100) + '%';
        document.getElementById('star-marker-2').style.left = (config.starThresholds[1] / maxScore * 100) + '%';
        document.getElementById('star-marker-3').style.left = (config.starThresholds[2] / maxScore * 100) + '%';
        
        document.getElementById('score-fill').classList.remove('bonus-rainbow');
        document.querySelector('.score-progress-bg').classList.remove('bonus-glow');
    }

    if (typeof updateBoosterBarUI === 'function') {
        updateBoosterBarUI();
    }
    
    if (!isQuiet) {
        showScreen(gameScreen);
    }
    
    startGame(isResuming);
}

let _goalUiRafPending = false;
function scheduleGoalUIUpdate() {
    if (_goalUiRafPending) return;
    _goalUiRafPending = true;
    requestAnimationFrame(() => {
        _goalUiRafPending = false;
        updateGoalUI();
    });
}

function updateGoalUI() {
    const container = document.getElementById('goal-container');
    if (!container) return;

    let config = levelsConfig[currentLevel - 1];
    if (!config) return;

    if (config.starThresholds) {
        const maxScore = config.starThresholds[2] * 1.1;
        let percent = Math.min(100, (score / maxScore) * 100);

        const scoreFill = document.getElementById('score-fill');
        const scoreText = document.getElementById('score-text');

        if (scoreFill) scoreFill.style.width = percent + '%';
        if (scoreText) scoreText.textContent = score;

        if (score >= config.starThresholds[0]) document.getElementById('star-marker-1').classList.add('active');
        if (score >= config.starThresholds[1]) document.getElementById('star-marker-2').classList.add('active');
        if (score >= config.starThresholds[2]) document.getElementById('star-marker-3').classList.add('active');
    }

    let totalWalls = ((config.walls ? config.walls.length : 0) + (config.strongWalls ? config.strongWalls.length : 0));
    let totalGlass = 0;
    if (config.glassLayout) {
        config.glassLayout.forEach(row => {
            for (let char of row) totalGlass += parseInt(char);
        });
    }

    const levelKey = `${currentLevel}:${config.goals.length}`;
    const canReuse = container.dataset.levelKey === levelKey && container.children.length === config.goals.length;
    if (!canReuse) {
        container.innerHTML = '';
        container.dataset.levelKey = levelKey;
    }

    config.goals.forEach((goal, idx) => {
        let current = 0;
        let max = 1;

        if (goal.type === 'glass') {
            max = totalGlass;
            let remaining = layerHealth.reduce((a, b) => a + b, 0);
            current = max - remaining;
        } else if (goal.type === 'wall') {
            max = totalWalls;
            let remaining = squares.filter(sq => sq.classList.contains('wall')).length;
            current = max - remaining;
        } else if (goal.type === 'collect') {
            max = goal.amount;
            current = collectedItems[goal.target] || 0;
        }

        let isDone = current >= max;
        let percent = Math.min(100, (current / max) * 100);
        if (isNaN(percent) || max === 0) percent = 100;
        const label = isDone ? '✔' : `${Math.min(current, max)} / ${max}`;

        if (canReuse) {
            const barWrapper = container.children[idx];
            barWrapper.classList.toggle('goal-completed', isDone);
            const fillEl = barWrapper.querySelector('.goal-progress-fill');
            const textEl = barWrapper.querySelector('.goal-progress-text');
            if (fillEl) fillEl.style.width = `${percent}%`;
            if (textEl && textEl.textContent !== label) textEl.textContent = label;
        } else {
            const iconHTML = renderGoalIconHTML(goal, 'hud-goal-img');
            const barWrapper = document.createElement('div');
            barWrapper.className = `goal-bar-wrapper ${isDone ? 'goal-completed' : ''}`;
            barWrapper.innerHTML = `
                <div class="goal-emoji">${iconHTML}</div>
                <div class="goal-progress-bg">
                    <div class="goal-progress-fill" style="width: ${percent}%"></div>
                    <div class="goal-progress-text">${label}</div>
                </div>
            `;
            container.appendChild(barWrapper);
        }
    });
}


// Vissza a menübe gomb a győzelmi képernyőn
if (btnBackFromWin) {
    btnBackFromWin.onclick = () => {
        if (typeof gameLoop !== 'undefined') clearInterval(gameLoop);
        
        // --- ÚJ: Ha nyertél, a menü a KÖVETKEZŐ pályára fog ugrani ---
        if (typeof levelsConfig !== 'undefined') {
            selectedLevelToPlay = Math.min(currentLevel + 1, levelsConfig.length);
        }
        
        transitionToMainMenu(); 
    };
}


function loadGallery() {
    const galleryContainer = document.getElementById('gallery-container');
    if (!galleryContainer) return;
    
    galleryContainer.innerHTML = ''; 

    // A userProgress az elsődleges igazságforrás; régi mentésnél visszaesünk az unlockedLevel-re
    const hasStarredProgress = Object.values(userProgress || {}).some(p => p && p.stars > 0);
    const completedLevelNums = [];

    levelsConfig.forEach((_, idx) => {
        const levelNum = idx + 1;
        const levelData = userProgress[levelNum];
        const isDone = hasStarredProgress
            ? Boolean(levelData && levelData.stars > 0)
            : levelNum < unlockedLevel;
        if (isDone) completedLevelNums.push(levelNum);
    });

    if (completedLevelNums.length === 0) {
        galleryContainer.innerHTML = `<div class="gallery-empty-card modal-card"><img class="gallery-empty-heart" src="assets/hearts/heart-pink.png" alt="" draggable="false"><p>Még nincsenek emlékeid.<br>Teljesítsd az első pályát!</p></div>`;
        return;
    }

    completedLevelNums.forEach((levelNum) => {
        let i = levelNum - 1;
        let isThreeStars = userProgress[levelNum] && userProgress[levelNum].stars === 3;

        let card = document.createElement('div');
        card.className = `gallery-card${isThreeStars ? ' gallery-gold-frame' : ''}`;

        let img = document.createElement('img');
        img.src = levelsConfig[i].backgroundImage;
        img.className = 'gallery-item';
        img.alt = `${levelNum}. szint emléke`;

        let label = document.createElement('span');
        label.className = 'gallery-level-pill';
        label.textContent = `${levelNum}. Szint`;

        let badge = document.createElement('div');
        badge.className = 'gallery-corner-badge';
        badge.innerHTML = isThreeStars
            ? renderIconImg('star', 'gallery-badge-icon', '3 csillag')
            : `<img class="gallery-badge-icon" src="assets/hearts/heart-pink.png" alt="" draggable="false">`;

        card.appendChild(img);
        card.appendChild(label);
        card.appendChild(badge);

        // --- NAGYÍTÁS (Lightbox) AKTIVÁLÁSA ---
        card.addEventListener('click', () => {
            const lightboxImg = document.getElementById('lightbox-img');
            const lightbox = document.getElementById('lightbox');

            if (lightboxImg && lightbox) {
                if (typeof playSound === 'function') playSound('tap');
                lightboxImg.src = img.src;
                if (typeof openOverlay === 'function') openOverlay(lightbox);
                else lightbox.classList.remove('hidden');
            }
        });

        galleryContainer.appendChild(card);
    });
}

// --- LIGHTBOX BEZÁRÁSA ---
document.getElementById('lightbox-close').addEventListener('click', () => {
    closeOverlay(document.getElementById('lightbox'));
});

// Ha a sötét háttérre kattintasz, akkor is záródjon be
document.getElementById('lightbox').addEventListener('click', (e) => {
    if (e.target.id === 'lightbox') {
        closeOverlay(document.getElementById('lightbox'));
    }
});

updateMenu();