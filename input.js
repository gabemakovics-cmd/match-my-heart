    let draggedSquare = null;
    let targetSquare = null;
    let selectedSquare = null;
    let startX = 0, startY = 0;
    let dragCellSize = 45;
    let dragMoveX = 0, dragMoveY = 0;
    let dragDirection = null;

function clearSelectedSquare() {
    if (selectedSquare) {
        selectedSquare.classList.remove('candy-selected');
        selectedSquare = null;
    }
}

function areAdjacent(idxA, idxB) {
    const rA = Math.floor(idxA / width), cA = idxA % width;
    const rB = Math.floor(idxB / width), cB = idxB % width;
    return (Math.abs(rA - rB) + Math.abs(cA - cB)) === 1;
}

function animateSwap(sqA, sqB, callback, startOffsetX = 0, startOffsetY = 0) {
    const rA = Math.floor(parseInt(sqA.id) / width), cA = parseInt(sqA.id) % width;
    const rB = Math.floor(parseInt(sqB.id) / width), cB = parseInt(sqB.id) % width;
    const cellSize = sqA.getBoundingClientRect().width || 45;
    const dx = (cB - cA) * cellSize;
    const dy = (rB - rA) * cellSize;

    gameState = 'BUSY';
    activeProcesses++;

    sqA.style.transform = '';
    sqB.style.transform = '';
    sqA.style.zIndex = 100;
    sqB.style.zIndex = 50;

    const cleanup = () => {
        sqA.style.zIndex = '';
        sqB.style.zIndex = '';
        activeProcesses--;
        if (activeProcesses <= 0) {
            activeProcesses = 0;
            gameState = 'IDLE';
        }
        callback();
    };

    if (typeof sqA.animate === 'function') {
        const a1 = sqA.animate(
            [
                { transform: `translate3d(${startOffsetX}px, ${startOffsetY}px, 0) scale(1.04)` },
                { transform: `translate3d(${dx}px, ${dy}px, 0) scale(1)` }
            ],
            { duration: 135, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
        );
        const a2 = sqB.animate(
            [
                { transform: `translate3d(${-startOffsetX}px, ${-startOffsetY}px, 0) scale(1)` },
                { transform: `translate3d(${-dx}px, ${-dy}px, 0) scale(1)` }
            ],
            { duration: 135, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
        );
        Promise.all([a1.finished.catch(() => {}), a2.finished.catch(() => {})]).then(cleanup);
    } else {
        cleanup();
    }
}

function executeAttemptedSwap(sqA, sqB, startOffsetX = 0, startOffsetY = 0) {
    if (!sqA || !sqB) return;
    if (typeof cascadeCombo !== 'undefined') cascadeCombo = 0;

    let htmlA = sqA.innerHTML;
    let htmlB = sqB.innerHTML;

    let isAHoriz = htmlA.includes('power-bg-h');
    let isAVert = htmlA.includes('power-bg-v');
    let isABomb = htmlA.includes('power-bg-bomb');
    let isAColorBomb = htmlA.includes('power-bg-colorbomb');
    let isAPowerup = isAHoriz || isAVert || isABomb || isAColorBomb;

    let isBHoriz = htmlB.includes('power-bg-h');
    let isBVert = htmlB.includes('power-bg-v');
    let isBBomb = htmlB.includes('power-bg-bomb');
    let isBColorBomb = htmlB.includes('power-bg-colorbomb');
    let isBPowerup = isBHoriz || isBVert || isBBomb || isBColorBomb;

    let typeA = isAColorBomb ? 'colorbomb' : (isABomb ? 'bomb' : (isAHoriz ? 'horiz' : 'vert'));
    let typeB = isBColorBomb ? 'colorbomb' : (isBBomb ? 'bomb' : (isBHoriz ? 'horiz' : 'vert'));

    if (typeof playSound === 'function') playSound('swap');
    if (typeof triggerHaptic === 'function') triggerHaptic(8);

    // A: POWERUP KOMBÓ
    if (isAPowerup && isBPowerup) {
        animateSwap(sqA, sqB, () => {
            deductMove();
            if (activeBooster === 'freeSwap') executeBoosterEffect(parseInt(sqB.id));
            lastSwapped = [parseInt(sqA.id), parseInt(sqB.id)];
            damageLayer(lastSwapped[0]);
            damageLayer(lastSwapped[1]);
            sqA.innerHTML = '';
            sqB.innerHTML = '';
            triggerCombo(parseInt(sqB.id), typeA, typeB);
            if (typeof movesDisplay !== 'undefined') movesDisplay.innerHTML = movesLeft;
        }, startOffsetX, startOffsetY);
        return;
    }

    // B: SZIMPLA POWERUP AKTIVÁLÁS
    if (isAPowerup || isBPowerup) {
        animateSwap(sqA, sqB, () => {
            deductMove();
            if (activeBooster === 'freeSwap') executeBoosterEffect(parseInt(sqB.id));
            sqA.innerHTML = htmlB;
            sqB.innerHTML = htmlA;
            if (isAColorBomb) triggerExplosion(parseInt(sqB.id), 'colorbomb', htmlB);
            else if (isAPowerup) triggerExplosion(parseInt(sqB.id), typeA);
            if (isBColorBomb) triggerExplosion(parseInt(sqA.id), 'colorbomb', htmlA);
            else if (isBPowerup) triggerExplosion(parseInt(sqA.id), typeB);
            if (typeof movesDisplay !== 'undefined') movesDisplay.innerHTML = movesLeft;
        }, startOffsetX, startOffsetY);
        return;
    }

    // C: NORMÁL CUKORKA CSERE
    animateSwap(sqA, sqB, () => {
        sqA.innerHTML = htmlB;
        sqB.innerHTML = htmlA;

        let idxA = parseInt(sqA.id);
        let idxB = parseInt(sqB.id);

        if (isSquareInMatch(idxA) || isSquareInMatch(idxB) || isNextSwapFree) {
            lastSwapped = [idxA, idxB];
            deductMove();
            if (activeBooster === 'freeSwap') executeBoosterEffect(idxA);
            if (typeof movesDisplay !== 'undefined') movesDisplay.innerHTML = movesLeft;
            checkMatches();
        } else {
            if (typeof playSound === 'function') playSound('invalid');
            if (typeof triggerHaptic === 'function') triggerHaptic([12, 30, 12]);
            sqA.innerHTML = htmlA;
            sqB.innerHTML = htmlB;

            const rA = Math.floor(idxA / width), cA = idxA % width;
            const rB = Math.floor(idxB / width), cB = idxB % width;
            const cellSize = sqA.getBoundingClientRect().width || 45;
            const dx = (cB - cA) * cellSize;
            const dy = (rB - rA) * cellSize;

            gameState = 'BUSY';
            activeProcesses++;

            const finishInvalid = () => {
                sqA.classList.remove('wrong-swap');
                sqB.classList.remove('wrong-swap');
                activeProcesses--;
                if (activeProcesses <= 0) {
                    activeProcesses = 0;
                    gameState = 'IDLE';
                }
            };

            sqA.classList.add('wrong-swap');
            sqB.classList.add('wrong-swap');
            if (typeof sqA.animate === 'function') {
                const b1 = sqA.animate(
                    [
                        { transform: `translate3d(${dx}px, ${dy}px, 0)` },
                        { transform: 'translate3d(0, 0, 0)' }
                    ],
                    { duration: 190, easing: 'cubic-bezier(0.22, 1.15, 0.36, 1)' }
                );
                const b2 = sqB.animate(
                    [
                        { transform: `translate3d(${-dx}px, ${-dy}px, 0)` },
                        { transform: 'translate3d(0, 0, 0)' }
                    ],
                    { duration: 190, easing: 'cubic-bezier(0.22, 1.15, 0.36, 1)' }
                );
                Promise.all([b1.finished.catch(() => {}), b2.finished.catch(() => {})]).then(finishInvalid);
            } else {
                setGameTimeout(finishInvalid, 190);
            }
        }
    }, startOffsetX, startOffsetY);
}

function handlePointerDown(e) {
    if (gameState === 'LOCKED' || gameState === 'BUSY' || isGamePaused || isPausedForWin) return;

    // --- TESZTMÓD: Powerup elhelyezése kattintással (mobil + desktop) ---
    if (typeof testSpawnTool !== 'undefined' && testSpawnTool && typeof isTestModeActive === 'function' && isTestModeActive()) {
        const idx = parseInt(this.id);
        if (!isNaN(idx) && typeof applyTestSpawnTool === 'function') {
            applyTestSpawnTool(idx);
            return;
        }
    }

    // --- BOOSTEREK: Azonnali elkapás minden cellatípusnál ---
    if (activeBooster) {
        const idx = parseInt(this.id);
        const isWall = this.classList.contains('wall');
        
        // JAVÍTÁS: Csak akkor tekintjük tényleg üresnek a mezőt, ha nem is fal!
        const isEmpty = this.innerHTML === '' && !isWall;

        // Az üres levegőt nem üthetjük és nem cserélhetjük
        if (isEmpty && (activeBooster === 'hammer' || activeBooster === 'freeSwap')) return;
        
        // A falat nem cserélhetjük (de a kalapácsot most már ráengedjük!)
        if (isWall && activeBooster === 'freeSwap') return;

        const currentBoosterType = activeBooster;

        if (!isNaN(idx)) {
            // Ha FreeSwap, ne vonjuk le azonnal, csak jelöljük be az ingyenességet!
            if (currentBoosterType === 'freeSwap') {
                isNextSwapFree = true; 
            } else {
                executeBoosterEffect(idx);
                return; // A kalapács itt megállítja a fv-t, miután lefutott
            }
        }

        if (currentBoosterType !== 'freeSwap') {
            return; 
        }
    }

    // --- NORMÁL JÁTÉKMENET SZŰRŐI ---
    // Ide már csak akkor jutunk, ha nincs aktív booster. 
    // Itt marad az üres/fal/esés tiltása a húzáshoz.
    if (this.innerHTML === '' || this.classList.contains('wall') || this.classList.contains('falling')) return;

    draggedSquare = this;
    startX = e.clientX;
    startY = e.clientY;
    dragCellSize = draggedSquare.getBoundingClientRect().width || 45;
    dragMoveX = 0;
    dragMoveY = 0;
    dragDirection = null;

    draggedSquare.classList.add('active-candy');
    draggedSquare.classList.remove('snap-back');
    draggedSquare.style.transform = 'translate3d(0, 0, 0) scale(1.06)';
    draggedSquare.setPointerCapture(e.pointerId);
}

    document.addEventListener('pointermove', handlePointerMove);
    document.addEventListener('pointerup', handlePointerUp);
    document.addEventListener('pointercancel', handlePointerUp);

function handlePointerMove(e) {
    if (!draggedSquare || gameState === 'LOCKED') return;

    let diffX = e.clientX - startX;
    let diffY = e.clientY - startY;
    let currentCellSize = dragCellSize;

    if (!dragDirection && (Math.abs(diffX) > 5 || Math.abs(diffY) > 5)) {
        if (Math.abs(diffX) > Math.abs(diffY)) dragDirection = 'x';
        else dragDirection = 'y';
    }

    if (!dragDirection) return;

    let moveX = 0, moveY = 0;
    let id = parseInt(draggedSquare.id);

    let minX = (id % width === 0) ? 0 : -currentCellSize;
    let maxX = (id % width === width - 1) ? 0 : currentCellSize;
    let minY = (id < width) ? 0 : -currentCellSize;
    let maxY = (id >= 56) ? 0 : currentCellSize;

    if (maxX !== 0 && squares[id + 1] && squares[id + 1].classList.contains('wall')) maxX = 0;
    if (minX !== 0 && squares[id - 1] && squares[id - 1].classList.contains('wall')) minX = 0;
    if (maxY !== 0 && squares[id + width] && squares[id + width].classList.contains('wall')) maxY = 0;
    if (minY !== 0 && squares[id - width] && squares[id - width].classList.contains('wall')) minY = 0;

    if (dragDirection === 'x') moveX = Math.max(minX, Math.min(maxX, diffX));
    else if (dragDirection === 'y') moveY = Math.max(minY, Math.min(maxY, diffY));

    dragMoveX = moveX;
    dragMoveY = moveY;
    draggedSquare.style.transform = `translate3d(${moveX}px, ${moveY}px, 0) scale(1.06)`;
    draggedSquare.style.zIndex = 100;

    if (targetSquare) {
        targetSquare.style.transform = '';
        targetSquare.style.zIndex = '';
    }
    targetSquare = null;

    if (dragDirection === 'x') {
        if (moveX > 0 && id % width < width - 1) targetSquare = squares[id + 1];
        else if (moveX < 0 && id % width > 0) targetSquare = squares[id - 1];
    } else if (dragDirection === 'y') {
        if (moveY > 0 && id < 56) targetSquare = squares[id + width];
        else if (moveY < 0 && id >= width) targetSquare = squares[id - width];
    }

    if (targetSquare) {
        targetSquare.style.zIndex = 50;
        let targetMoveX = (dragDirection === 'x') ? -moveX : 0;
        let targetMoveY = (dragDirection === 'y') ? -moveY : 0;
        targetSquare.style.transform = `translate3d(${targetMoveX}px, ${targetMoveY}px, 0)`;
    }
}


function handlePointerUp(e) {
    if (!draggedSquare) return;

    draggedSquare.classList.remove('active-candy');
    try { draggedSquare.releasePointerCapture(e.pointerId); } catch (err) {}

    let dragThreshold = dragCellSize * 0.42;
    let draggedFarEnough = Math.abs(dragMoveX) > dragThreshold || Math.abs(dragMoveY) > dragThreshold;

    let draggedHTML = draggedSquare.innerHTML;
    let isDraggedHoriz = draggedHTML.includes('power-bg-h');
    let isDraggedVert = draggedHTML.includes('power-bg-v');
    let isDraggedBomb = draggedHTML.includes('power-bg-bomb');
    let isDraggedColorBomb = draggedHTML.includes('power-bg-colorbomb');
    let isDraggedPowerup = isDraggedHoriz || isDraggedVert || isDraggedBomb || isDraggedColorBomb;

    // 1. HA NEM HÚZTA ELÉG MESSZE (Kattintás: powerup aktiválás vagy kétlépéses tap-to-swap)
    if (!draggedFarEnough) {
        if (isDraggedPowerup && !dragDirection) {
            clearSelectedSquare();
            resetTransforms();
            deductMove();
            let type = isDraggedColorBomb ? 'colorbomb' : (isDraggedBomb ? 'bomb' : (isDraggedHoriz ? 'horiz' : 'vert'));
            triggerExplosion(parseInt(draggedSquare.id), type, null);
            if (typeof movesDisplay !== 'undefined') movesDisplay.innerHTML = movesLeft;
            clearDragVars();
            return;
        }

        if (!dragDirection && activeBooster !== 'freeSwap') {
            const clickedSq = draggedSquare;
            resetTransforms();
            clearDragVars();

            if (!selectedSquare) {
                selectedSquare = clickedSq;
                selectedSquare.classList.add('candy-selected');
                if (typeof playSound === 'function') playSound('tap');
                if (typeof triggerHaptic === 'function') triggerHaptic(6);
                return;
            } else if (selectedSquare === clickedSq) {
                clearSelectedSquare();
                return;
            } else if (areAdjacent(parseInt(selectedSquare.id), parseInt(clickedSq.id))) {
                const firstSq = selectedSquare;
                clearSelectedSquare();
                executeAttemptedSwap(firstSq, clickedSq);
                return;
            } else {
                clearSelectedSquare();
                selectedSquare = clickedSq;
                selectedSquare.classList.add('candy-selected');
                if (typeof playSound === 'function') playSound('tap');
                return;
            }
        }

        if (activeBooster === 'freeSwap') {
            cancelBooster();
            isNextSwapFree = false;
        }
    }

    // 2. HA ELÉG MESSZE HÚZTA ÉS VAN CÉLPONT
    if (draggedFarEnough && targetSquare) {
        clearSelectedSquare();
        const sqA = draggedSquare;
        const sqB = targetSquare;
        const ox = dragMoveX;
        const oy = dragMoveY;
        clearDragVars();
        executeAttemptedSwap(sqA, sqB, ox, oy);
        return;
    }

    // 3. HA NEM VOLT ÉRVÉNYES HÚZÁS, VISSZAPATTAN (WAAPI)
    const sqA = draggedSquare;
    const sqB = targetSquare;
    const ox = dragMoveX;
    const oy = dragMoveY;
    clearDragVars();

    if (activeBooster === 'freeSwap') {
        cancelBooster();
        isNextSwapFree = false;
    }

    if (typeof sqA.animate === 'function' && (ox !== 0 || oy !== 0)) {
        gameState = 'BUSY';
        activeProcesses++;
        sqA.style.transform = '';
        if (sqB) sqB.style.transform = '';
        const snapA = sqA.animate(
            [{ transform: `translate3d(${ox}px, ${oy}px, 0) scale(1.04)` }, { transform: 'translate3d(0, 0, 0) scale(1)' }],
            { duration: 175, easing: 'cubic-bezier(0.22, 1.15, 0.36, 1)' }
        );
        const snapProms = [snapA.finished.catch(() => {})];
        if (sqB) {
            const snapB = sqB.animate(
                [{ transform: `translate3d(${-ox}px, ${-oy}px, 0)` }, { transform: 'translate3d(0, 0, 0)' }],
                { duration: 175, easing: 'cubic-bezier(0.22, 1.15, 0.36, 1)' }
            );
            snapProms.push(snapB.finished.catch(() => {}));
        }
        Promise.all(snapProms).then(() => {
            sqA.style.zIndex = '';
            if (sqB) sqB.style.zIndex = '';
            activeProcesses--;
            if (activeProcesses <= 0) {
                activeProcesses = 0;
                gameState = 'IDLE';
            }
        });
    } else {
        sqA.style.transform = '';
        sqA.style.zIndex = '';
        if (sqB) {
            sqB.style.transform = '';
            sqB.style.zIndex = '';
        }
    }
}

    function resetTransforms() {
        if (draggedSquare) { draggedSquare.style.transform = ''; draggedSquare.style.zIndex = ''; }
        if (targetSquare) { targetSquare.style.transform = ''; targetSquare.style.zIndex = ''; }
    }

    function clearDragVars() {
        draggedSquare = null;
        targetSquare = null;
        dragDirection = null;
        dragMoveX = 0;
        dragMoveY = 0;
    }


function checkIfValidMatch() {
        for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 6; c++) {
                let i = r * width + c;
                let candy = getCandyType(squares[i]);
                if (!candy) continue;
                let matchLength = 1;
                while (c + matchLength < 8 && getCandyType(squares[i + matchLength]) === candy) matchLength++;
                if (matchLength >= 3) return true;
            }
        }
        for (let c = 0; c < 8; c++) {
            for (let r = 0; r < 6; r++) {
                let i = r * width + c;
                let candy = getCandyType(squares[i]);
                if (!candy) continue;
                let matchLength = 1;
                while (r + matchLength < 8 && getCandyType(squares[i + matchLength * width]) === candy) matchLength++;
                if (matchLength >= 3) return true;
            }
        }
        return false;
    }

    function calculatePoints(matchLength) {
        if (matchLength === 3) return 3;
        if (matchLength >= 4) return 5;
        return 0;
    }

function isSquareInMatch(idx) {
    let candy = getCandyType(squares[idx]);
    // Ha üres vagy powerup, az nem számít normál match-nek
    if (!candy) return false;

    let r = Math.floor(idx / width);
    let c = idx % width;

    // 1. Vízszintes ellenőrzés (balra + jobbra)
    let hCount = 1;
    // Megszámoljuk hány azonos van balra
    let checkC = c - 1;
    while (checkC >= 0 && getCandyType(squares[r * width + checkC]) === candy) {
        hCount++;
        checkC--;
    }
    // Megszámoljuk hány azonos van jobbra
    checkC = c + 1;
    while (checkC < width && getCandyType(squares[r * width + checkC]) === candy) {
        hCount++;
        checkC++;
    }
    if (hCount >= 3) return true;

    // 2. Függőleges ellenőrzés (fel + le)
    let vCount = 1;
    // Megszámoljuk hány azonos van fel
    let checkR = r - 1;
    while (checkR >= 0 && getCandyType(squares[checkR * width + c]) === candy) {
        vCount++;
        checkR--;
    }
    // Megszámoljuk hány azonos van le
    checkR = r + 1;
    while (checkR < 8 && getCandyType(squares[checkR * width + c]) === candy) {
        vCount++;
        checkR++;
    }
    if (vCount >= 3) return true;

    return false;
}

function deductMove() {
    if (typeof isInfiniteMovesActive === 'function' && isInfiniteMovesActive()) {
        if (movesDisplay) movesDisplay.innerHTML = '∞';
        needsSaving = true;
        return;
    }
    if (isNextSwapFree) {
        isNextSwapFree = false;
        
        const movesBox = document.querySelector('.moves-box');
        if (movesBox) {
            // 1. Kinyitjuk a lakatot
            movesBox.classList.add('unlocking');
            
            // 2. Egy extra villanás a doboznak (sikerélmény!)
            movesBox.style.borderColor = "#2ecc71"; // Zöld villanás (siker)
            
            // 3. Megvárjuk a lassabb animációt (0.7 másodperc)
            setTimeout(() => {
                movesBox.classList.remove('locked-status');
                movesBox.classList.remove('unlocking');
                movesBox.style.borderColor = ""; // Visszaáll az eredeti keret
            }, 700); 
        }
        return; 
    }
    // ... normál menet ...
    movesLeft--;
    if (movesDisplay) movesDisplay.innerHTML = movesLeft;
    needsSaving = true;
}