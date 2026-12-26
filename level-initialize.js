function setGameTimeout(callback, delay) {
    const timer = setTimeout(() => {
        // TRÜKK: Ha szünet van, nem futtatjuk le, hanem visszadobjuk a sor végére
        if (isGamePaused) {
            // Újrapróbálkozunk 100ms múlva
            setGameTimeout(callback, 100); 
            return;
        }

        callback();
        activeTimeouts = activeTimeouts.filter(t => t !== timer);
    }, delay);
    
    activeTimeouts.push(timer);
    return timer;
}

let activeFallAnims = [];

function pauseGame() {
    isGamePaused = true;
    const grid = document.querySelector('.grid');
    if (grid) grid.classList.add('game-paused');

    const effects = document.getElementById('effects-layer');
    if (effects) effects.classList.add('game-paused');

    activeFallAnims.forEach(a => {
        try { if (a.playState === 'running') a.pause(); } catch (e) {}
    });
}

function resumeGame() {
    isGamePaused = false;
    const grid = document.querySelector('.grid');
    if (grid) grid.classList.remove('game-paused');

    const effects = document.getElementById('effects-layer');
    if (effects) effects.classList.remove('game-paused');

    activeFallAnims.forEach(a => {
        try { if (a.playState === 'paused') a.play(); } catch (e) {}
    });
}


// A mindent törlő gomb
function clearAllEffects() {
    // 1. Megállítunk minden futó időzítőt
    activeTimeouts.forEach(t => clearTimeout(t));
    activeTimeouts = [];
    
    // 2. Kiürítjük a vizuális réteget
    if (effectsLayer) effectsLayer.innerHTML = '';
    
    // 3. Eltüntetjük a villámokat (biztonsági tartalék)
    document.querySelectorAll('.lightning-beam, .shockwave, .giant-bomb-ghost, .single-bomb-ghost').forEach(el => el.remove());
}

let cascadeCombo = 0;
let _boardStepScheduled = false;

function scheduleBoardStep() {
    if (_boardStepScheduled || isGamePaused || draggedSquare) return;
    _boardStepScheduled = true;
    requestAnimationFrame(() => {
        _boardStepScheduled = false;
        if (isGamePaused || draggedSquare || gameState !== 'IDLE') return;

        if (needsSaving) {
            saveCurrentMatchState();
            needsSaving = false;
        }

        if (moveDown()) return;

        checkMatches();

        if (gameState === 'IDLE') {
            checkGameOver();

            if (movesLeft > 0 && !hasPossibleMove() && !isGameWon) {
                gameState = 'LOCKED';

                let toast = document.createElement('div');
                toast.innerHTML = "Nincs több lépés! Átrendezés...";
                toast.className = "shuffle-toast";
                document.body.appendChild(toast);

                setGameTimeout(() => {
                    shuffleBoard();
                    toast.remove();
                    gameState = 'IDLE';
                    scheduleBoardStep();
                }, 1500);
            }
        }
    });
}

function startGame(isResuming = false) { // Kap egy paramétert
    isGameWon = false;
    isPausedForWin = false;
    bonusPhaseActive = false;

    gameState = 'IDLE';
    activeProcesses = 0;
    cascadeCombo = 0;

    // CSAK AKKOR nullázunk, ha nem mentésből jövünk!
    if (!isResuming) {
        collectedItems = {}; 
        updateGoalUI();
    }
    
    // 2. Színek számának visszaállítása az alapértelmezettre
    let config = levelsConfig[currentLevel - 1];
    if (config) {
        currentActiveColors = config.colors;
        currentColorPool = getLevelColorPool(config);
    }

    if (typeof clearDragVars === 'function') clearDragVars();

    // Visszahozzuk a bal felső menügombot, amit a győzelemkor elrejtettünk
    const btnBackMenu = document.getElementById('btn-back-menu');
    if (btnBackMenu) btnBackMenu.classList.remove('invisible-btn');
    
    // Eltüntetjük a győzelmi animáció esetleges maradékait
    if (successText) successText.classList.remove('show-anim');
    if (successOverlay) successOverlay.classList.add('hidden');
    if (skipOverlay) skipOverlay.classList.add('hidden');

    if (typeof gameLoop !== 'undefined') clearInterval(gameLoop);
    gameLoop = window.setInterval(function() {
        if (isGamePaused || draggedSquare) return;
        if (gameState === 'IDLE') {
            scheduleBoardStep();
        }
    }, 120);
    scheduleBoardStep();
}



let glassSquares = []; // Ebben tároljuk majd a fix üveglapokat

function createBoard() {
    grid.innerHTML = '';
    squares.length = 0;
    glassSquares = []; // Nullázzuk az üveglistát
    layerHealth = [];   
    wallHealth = [];

    // 1. Betöltjük az aktuális pálya adatait
    let config = levelsConfig[currentLevel - 1];
    currentActiveColors = config.colors;
    currentColorPool = getLevelColorPool(config);
    const strongWallSet = new Set(config.strongWalls || []);
    const allWalls = new Set([...(config.walls || []), ...(config.strongWalls || [])]);

    // CSAK AKKOR állítjuk be a config szerinti lépéseket, ha NINCS mentés a pályán
    if (!localStorage.getItem('activeMatchState')) {
        movesLeft = config.moves;
    }
    
    if (movesDisplay) {
        movesDisplay.innerHTML = (typeof isInfiniteMovesActive === 'function' && isInfiniteMovesActive()) ? '∞' : movesLeft;
    }

    // Háttér réteg
    let bgLayer = document.createElement('div');
    bgLayer.id = 'grid-bg-layer';
    bgLayer.style.backgroundImage = `url('${config.backgroundImage}')`;
    grid.appendChild(bgLayer);

    // --- A: ÜVEG RÉTEG LÉTREHOZÁSA (Ez a padló) ---
    // Ez a réteg a cukorkák ALATT lesz, és sosem mozog
    let glassContainer = document.createElement('div');
    glassContainer.id = 'glass-grid-container';
    grid.appendChild(glassContainer);

    // Feltöltjük a 64 db üveglappal a térkép alapján
    for (let i = 0; i < width * width; i++) {
        let glassDiv = document.createElement('div');
        glassDiv.classList.add('glass-tile'); 
        
        let r = Math.floor(i / width);
        let c = i % width;
        
        // Kiolvassuk a térképről az üveg állapotát
        let health = 0;
        if (config.glassLayout && config.glassLayout[r] && config.glassLayout[r][c]) {
             health = parseInt(config.glassLayout[r][c]);
        }
        
        layerHealth.push(health);
        
        if (health === 1) glassDiv.classList.add('glass-1');
        if (health === 2) glassDiv.classList.add('glass-2');
        
        glassContainer.appendChild(glassDiv);
        glassSquares.push(glassDiv); // Eltároljuk, hogy a damageLayer megtalálja
    }

    // --- B: CUKORKA RÉTEG LÉTREHOZÁSA (Ez a tartalom) ---
    // Ez a réteg az üveg FELETT lesz
    let candyContainer = document.createElement('div');
    candyContainer.id = 'candy-grid-container';
    grid.appendChild(candyContainer);

    // Feltöltjük a cukorkákkal (a te eredeti logikáddal)
    for (let i = 0; i < width * width; i++) {
        // A katalógus alapján döntjük el, mi legyen fal (1 HP sima, 2 HP erős)
        let isWall = allWalls.has(i);
        let wHp = isWall ? (strongWallSet.has(i) ? 2 : 1) : 0;
        let randomCandy = '';
        
        if (!isWall) {
            randomCandy = pickRandomLevelCandy();
            
            let preventRow = false;
            if (i % width > 1 && squares[i-1] && getCandyType(squares[i-1]) === randomCandy && squares[i-2] && getCandyType(squares[i-2]) === randomCandy) preventRow = true;
            
            let preventCol = false;
            if (i >= width * 2 && squares[i-width] && getCandyType(squares[i-width]) === randomCandy && squares[i-width*2] && getCandyType(squares[i-width*2]) === randomCandy) preventCol = true;

            if (preventRow || preventCol) {
                i--;
                continue; 
            }
        }

        wallHealth.push(wHp);

        const square = document.createElement('div');
        square.setAttribute('id', i);
        square.classList.add('candy-square');

        // Tartalom beállítása: Fal vagy Szív
        if (isWall) {
            square.classList.add('wall');
            if (wHp === 2) square.classList.add('wall-strong');
            square.innerHTML = '';
        } else {
            square.innerHTML = renderCandyHTML(randomCandy);
        }

        square.addEventListener('pointerdown', handlePointerDown);
        square.addEventListener('mouseenter', () => { hoveredSquareId = square.id; });
        
        candyContainer.appendChild(square); // A cukros dobozba tesszük
        squares.push(square);
    }

    // --- C: KEZDŐ POWERUPOK ELHELYEZÉSE (opcionális) ---
    if (Array.isArray(config.startingPowerups)) {
        config.startingPowerups.forEach(sp => {
            const sq = squares[sp.index];
            if (!sq || sq.classList.contains('wall')) return;
            if (sp.type === 'horiz') sq.innerHTML = powerHorizHTML;
            else if (sp.type === 'vert') sq.innerHTML = powerVertHTML;
            else if (sp.type === 'bomb') sq.innerHTML = powerBombHTML;
            else if (sp.type === 'colorbomb') sq.innerHTML = powerColorBombHTML;
        });
    }

    updateGoalUI();
}



function updateGlassDisplay() {
    let currentTotalGlass = layerHealth.reduce((a, b) => a + b, 0);
    if (glassDisplay) {
        glassDisplay.innerHTML = currentTotalGlass;
    }
}

// Az üveg sebezése és a kinézet frissítése
function damageLayer(idx) {
    if (layerHealth[idx] > 0) {
        layerHealth[idx]--;

        let glassTile = glassSquares[idx];
        glassTile.classList.remove('glass-2', 'glass-1');

        if (layerHealth[idx] === 1) {
            glassTile.classList.add('glass-1');
        }

        if (typeof addScore === 'function' && typeof SCORE_VALUES !== 'undefined') {
            addScore(SCORE_VALUES.GLASS_BREAK);
        }

        if (typeof spawnPopParticles === 'function') {
            spawnPopParticles(idx, 'ice');
        }
    }
}

// A kristályfal sebezése (1 HP normál, 2 HP erős fal)
function damageWall(idx) {
    const square = squares[idx];
    if (!square || !square.classList.contains('wall')) return false;

    if (typeof wallHealth[idx] === 'undefined' || wallHealth[idx] <= 0) {
        wallHealth[idx] = square.classList.contains('wall-strong') ? 2 : 1;
    }

    wallHealth[idx]--;

    if (wallHealth[idx] > 0) {
        square.classList.remove('wall-strong');
        square.classList.add('wall-cracked');
        if (typeof addScore === 'function' && typeof SCORE_VALUES !== 'undefined') {
            addScore(SCORE_VALUES.GLASS_BREAK);
        }
        if (typeof spawnPopParticles === 'function') {
            spawnPopParticles(idx, 'wall');
        }
        needsSaving = true;
        return false; // Megrepedt, de még áll
    }

    // Teljesen összetört
    wallHealth[idx] = 0;
    if (typeof addScore === 'function' && typeof SCORE_VALUES !== 'undefined') {
        addScore(SCORE_VALUES.WALL_BREAK, idx);
    }
    square.classList.remove('wall', 'wall-strong', 'wall-cracked');
    square.classList.add('wall-crumble');
    square.innerHTML = '';
    if (typeof spawnPopParticles === 'function') {
        spawnPopParticles(idx, 'wall');
    }
    damageLayer(idx);
    setGameTimeout(() => {
        square.classList.remove('wall-crumble');
    }, 260);
    needsSaving = true;
    return true;
}