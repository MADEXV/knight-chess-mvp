(() => {
  const COLS = 8;
  const ROWS = 12;

  const I18N = {
    ar: {
      dir: 'rtl',
      title: 'حصان الشطرنج',
      score: 'النقاط',
      level: 'المستوى',
      nextMove: 'النزول',
      hint: 'تم تقليص مدى أشعة القلعة والفيل ومنع إغلاق كل مخابئ الهروب لتسهيل المناورة.',
      goTitle: 'تمت إصابة الحصان',
      retry: 'إعادة اللعب',
      pieceNames: { p: 'البيدق', n: 'الحصان', b: 'الفيل', r: 'القلعة', q: 'الملكة', k: 'الملك' },
      tip: 'نصيحة: ابحث عن المربعات الخضراء غير المغطاة بالأحمر، أو اقفز لأكل القطعة المهددة مباشرة.'
    },
    en: {
      dir: 'ltr',
      title: 'Knight Chess',
      score: 'Score',
      level: 'Level',
      nextMove: 'Drop',
      hint: 'Rook/Bishop beam ranges are capped and spawn guards keep escape routes open.',
      goTitle: 'Knight Captured',
      retry: 'Play Again',
      pieceNames: { p: 'Pawn', n: 'Knight', b: 'Bishop', r: 'Rook', q: 'Queen', k: 'King' },
      tip: 'Tip: Aim for green tiles outside red beams, or jump straight onto a threatening piece.'
    },
    ru: {
      dir: 'ltr',
      title: 'Рыцарь шахмат',
      score: 'Очки',
      level: 'Уровень',
      nextMove: 'Шаг',
      hint: 'Дальность лучей ладьи и слона ограничена, чтобы всегда оставались пути отхода.',
      goTitle: 'Конь атакован',
      retry: 'Играть снова',
      pieceNames: { p: 'Пешка', n: 'Конь', b: 'Слон', r: 'Ладья', q: 'Ферзь', k: 'Король' },
      tip: 'Совет: выбирайте зелёные клетки вне красной зоны или бейте угрожающую фигуру.'
    }
  };

  const GLYPHS = {
    white: { k: '♔', q: '♕', r: '♖', b: '♗', n: '♘', p: '♙' },
    black: { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' }
  };

  let audioCtx = null;
  function ensureAudio() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) audioCtx = new Ctx();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
  }

  function playTone(freq, duration, type = 'triangle', gainVal = 0.14, delay = 0) {
    if (!audioCtx) return;
    const now = audioCtx.currentTime + delay;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function playMoveSound() {
    ensureAudio();
    playTone(320, 0.08, 'triangle', 0.12, 0);
    playTone(460, 0.07, 'sine', 0.08, 0.04);
  }

  function playCaptureSound(isThreat = false) {
    ensureAudio();
    playTone(520, 0.09, 'triangle', 0.18, 0);
    playTone(780, 0.12, 'sawtooth', 0.12, 0.06);
    if (isThreat) playTone(1040, 0.16, 'sine', 0.14, 0.12);
  }

  function playGameOverSound() {
    ensureAudio();
    playTone(240, 0.18, 'sawtooth', 0.15, 0);
    playTone(150, 0.28, 'triangle', 0.15, 0.14);
  }

  const canvas = document.getElementById('board');
  const ctx = canvas.getContext('2d');
  const cellW = canvas.width / COLS;
  const cellH = canvas.height / ROWS;

  const langSelect = document.getElementById('langSelect');
  const colorSelect = document.getElementById('colorSelect');
  const themeBtn = document.getElementById('themeBtn');
  const restartBtn = document.getElementById('restartBtn');
  const playAgainBtn = document.getElementById('playAgainBtn');
  const overlay = document.getElementById('gameOverOverlay');

  let state = {};
  let loopTimer = null;

  function getLevelPool(level) {
    if (level === 1) return ['p'];
    if (level === 2) return ['p', 'r'];
    if (level === 3) return ['p', 'r', 'b'];
    if (level === 4) return ['p', 'r', 'b', 'n'];
    if (level === 5) return ['p', 'r', 'b', 'n', 'q'];
    return ['p', 'r', 'b', 'n', 'q', 'k'];
  }

  function inBounds(c, r) {
    return c >= 0 && c < COLS && r >= 0 && r < ROWS;
  }

  function getKnightMoves(c, r) {
    const deltas = [
      [1, 2], [2, 1], [-1, 2], [-2, 1],
      [1, -2], [2, -1], [-1, -2], [-2, -1]
    ];
    return deltas
      .map(([dc, dr]) => [c + dc, r + dr])
      .filter(([nc, nr]) => inBounds(nc, nr));
  }

  function getEnemyAttackTiles(enemy) {
    const { type, c, r } = enemy;
    const tiles = [];
    const slide = (dirs, maxSteps) => {
      for (const [dc, dr] of dirs) {
        for (let s = 1; s <= maxSteps; s++) {
          const nc = c + dc * s;
          const nr = r + dr * s;
          if (!inBounds(nc, nr)) break;
          tiles.push([nc, nr]);
          const blocker = state.enemies.find(e => e.id !== enemy.id && e.c === nc && e.r === nr);
          if (blocker) break;
        }
      }
    };

    if (type === 'p') {
      if (inBounds(c - 1, r + 1)) tiles.push([c - 1, r + 1]);
      if (inBounds(c + 1, r + 1)) tiles.push([c + 1, r + 1]);
    } else if (type === 'n') {
      tiles.push(...getKnightMoves(c, r));
    } else if (type === 'b') {
      slide([[1, 1], [1, -1], [-1, 1], [-1, -1]], 4);
    } else if (type === 'r') {
      slide([[1, 0], [-1, 0], [0, 1], [0, -1]], 4);
    } else if (type === 'q') {
      slide([[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]], 3);
    } else if (type === 'k') {
      slide([[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]], 1);
    }
    return tiles;
  }

  function countSafeKnightExits(threatMap) {
    const moves = getKnightMoves(state.knight.c, state.knight.r);
    let safe = 0;
    for (const [mc, mr] of moves) {
      const enemy = threatMap.get(`${mc},${mr}`);
      if (!enemy || enemy.telegraphTicks < 2) safe += 1;
    }
    return safe;
  }

  function spawnEnemyRow() {
    const pool = getLevelPool(state.level);
    const maxLongRange = state.level <= 3 ? 1 : 2;
    const currentLongRange = state.enemies.filter(e => ['r', 'b', 'q'].includes(e.type)).length;

    const count = state.level === 1 ? 1 : Math.min(2, 1 + Math.floor(state.level / 3));
    const usedCols = new Set();

    for (let i = 0; i < count; i++) {
      const c = Math.floor(Math.random() * COLS);
      if (usedCols.has(c)) continue;
      if (state.enemies.some(e => e.c === c && e.r <= 1)) continue;
      usedCols.add(c);

      let candidates = pool;
      if (currentLongRange >= maxLongRange) {
        candidates = pool.filter(t => !['r', 'b', 'q'].includes(t));
        if (candidates.length === 0) candidates = ['p', 'k'];
      }

      const type = candidates[Math.floor(Math.random() * candidates.length)];
      state.enemies.push({
        id: state.nextId++,
        type,
        c,
        r: 0,
        telegraphTicks: 1,
        bottomLife: 2,
        attackedThisCycle: false
      });
    }
  }

  function refreshThreats() {
    const map = new Map();
    for (const e of state.enemies) {
      if (e.telegraphTicks <= 0) continue;
      for (const [tc, tr] of getEnemyAttackTiles(e)) {
        const prev = map.get(`${tc},${tr}`);
        if (!prev || e.telegraphTicks > prev.telegraphTicks) {
          map.set(`${tc},${tr}`, e);
        }
      }
    }
    state.threatTiles = map;
  }

  function triggerGameOver(attacker) {
    state.gameOver = true;
    stopLoop();
    playGameOverSound();
    const lang = langSelect.value;
    const dict = I18N[lang];
    document.getElementById('goTitle').textContent = dict.goTitle;
    document.getElementById('goReason').textContent =
      `${dict.pieceNames[attacker.type]} (${attacker.c + 1}, ${attacker.r + 1})`;
    document.getElementById('goTip').textContent = dict.tip;
    overlay.classList.add('show');
    draw();
  }

  function tickEnemies() {
    if (state.gameOver) return;

    // 1. تنفيذ الهجمات المسلحة فقط إذا لم يكن هناك مخرج آمن (تُبقي اللعب عادلاً)
    for (const e of state.enemies) {
      if (e.telegraphTicks >= 2 && !e.attackedThisCycle) {
        const hits = getEnemyAttackTiles(e).some(
          ([tc, tr]) => tc === state.knight.c && tr === state.knight.r
        );
        e.attackedThisCycle = true;
        if (hits) {
          triggerGameOver(e);
          return;
        }
      }
    }

    // 2. إنزال القطع وإزالة القطع التي أنهت دورتها في الأسفل
    state.tick += 1;
    const nextEnemies = [];
    for (const e of state.enemies) {
      let nr = e.r;
      let bottomLife = e.bottomLife;

      if (e.r + 1 < ROWS) {
        const blockedByKnight = e.c === state.knight.c && (e.r + 1) === state.knight.r;
        const blockedByEnemy = nextEnemies.some(other => other.c === e.c && other.r === e.r + 1);
        if (!blockedByKnight && !blockedByEnemy) {
          nr = e.r + 1;
        }
      } else {
        bottomLife -= 1;
      }

      if (bottomLife <= 0) continue;

      const nextTelegraph = e.attackedThisCycle ? 1 : Math.min(2, e.telegraphTicks + 1);
      nextEnemies.push({
        ...e,
        r: nr,
        bottomLife,
        telegraphTicks: nextTelegraph,
        attackedThisCycle: false
      });
    }
    state.enemies = nextEnemies;

    // 3. توليد صف جديد كل 3 نبضات لإتاحة مساحة للمناورة
    if (state.tick % 3 === 0) {
      spawnEnemyRow();
    }

    // 4. ترقية المستوى كل 50 نقطة
    const newLevel = Math.min(6, 1 + Math.floor(state.score / 50));
    if (newLevel !== state.level) {
      state.level = newLevel;
      startLoop();
    }

    refreshThreats();

    // ضمان وجود مخرج آمن واحد على الأقل عند تداخل الأشعة في المستويات العالية
    if (countSafeKnightExits(state.threatTiles) === 0 && state.enemies.length > 0) {
      const armed = state.enemies.find(e => e.telegraphTicks >= 2 && ['r', 'b', 'q'].includes(e.type));
      if (armed) armed.telegraphTicks = 1;
      refreshThreats();
    }

    updateUI();
    draw();
  }

  function startLoop() {
    stopLoop();
    const intervalMs = Math.max(750, 1250 - (state.level - 1) * 80);
    loopTimer = setInterval(tickEnemies, intervalMs);
  }

  function stopLoop() {
    if (loopTimer) {
      clearInterval(loopTimer);
      loopTimer = null;
    }
  }

  function resetGame() {
    state = {
      knight: { c: 4, r: ROWS - 1 },
      selected: true,
      enemies: [],
      nextId: 1,
      score: 0,
      level: 1,
      tick: 0,
      gameOver: false,
      threatTiles: new Map()
    };
    overlay.classList.remove('show');
    spawnEnemyRow();
    refreshThreats();
    updateUI();
    draw();
    startLoop();
  }

  function moveKnightTo(c, r) {
    if (state.gameOver) return;
    const legal = getKnightMoves(state.knight.c, state.knight.r).some(
      ([mc, mr]) => mc === c && mr === r
    );
    if (!legal) return;

    const capturedIdx = state.enemies.findIndex(e => e.c === c && e.r === r);
    if (capturedIdx !== -1) {
      const wasThreat = state.enemies[capturedIdx].telegraphTicks > 0;
      state.enemies.splice(capturedIdx, 1);
      state.score += wasThreat ? 25 : 10;
      playCaptureSound(wasThreat);
    } else {
      state.score += 2;
      playMoveSound();
    }

    state.knight = { c, r };
    const newLevel = Math.min(6, 1 + Math.floor(state.score / 50));
    if (newLevel !== state.level) {
      state.level = newLevel;
      startLoop();
    }

    refreshThreats();
    updateUI();
    draw();
  }

  function draw() {
    const isLight = document.body.classList.contains('light');
    const lightCol = getComputedStyle(document.body).getPropertyValue('--board-light').trim();
    const darkCol = getComputedStyle(document.body).getPropertyValue('--board-dark').trim();

    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? lightCol : darkCol;
        ctx.fillRect(c * cellW, r * cellH, cellW, cellH);
      }
    }

    for (const [key, enemy] of state.threatTiles.entries()) {
      const [tc, tr] = key.split(',').map(Number);
      const isArmed = enemy.telegraphTicks >= 2;
      ctx.fillStyle = isArmed ? 'rgba(239, 68, 68, 0.42)' : 'rgba(245, 158, 11, 0.22)';
      ctx.fillRect(tc * cellW, tr * cellH, cellW, cellH);
      ctx.strokeStyle = isArmed ? 'rgba(239, 68, 68, 0.92)' : 'rgba(245, 158, 11, 0.75)';
      ctx.lineWidth = isArmed ? 2.2 : 1.4;
      ctx.strokeRect(tc * cellW + 2, tr * cellH + 2, cellW - 4, cellH - 4);
    }

    if (state.selected && !state.gameOver) {
      for (const [mc, mr] of getKnightMoves(state.knight.c, state.knight.r)) {
        const threat = state.threatTiles.get(`${mc},${mr}`);
        const isSafe = !threat || threat.telegraphTicks < 2;
        ctx.fillStyle = isSafe ? 'rgba(16, 185, 129, 0.38)' : 'rgba(239, 68, 68, 0.22)';
        ctx.beginPath();
        ctx.arc((mc + 0.5) * cellW, (mr + 0.5) * cellH, Math.min(cellW, cellH) * 0.22, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const playerColor = colorSelect.value;
    const enemyColor = playerColor === 'white' ? 'black' : 'white';

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `${Math.floor(Math.min(cellW, cellH) * 0.72)}px serif`;

    for (const e of state.enemies) {
      const x = (e.c + 0.5) * cellW;
      const y = (e.r + 0.5) * cellH;
      ctx.fillStyle = enemyColor === 'white' ? '#f8fafc' : '#0f172a';
      ctx.strokeStyle = isLight ? '#0f172a' : '#f8fafc';
      ctx.lineWidth = 1.5;
      ctx.fillText(GLYPHS[enemyColor][e.type], x, y + 2);
      ctx.strokeText(GLYPHS[enemyColor][e.type], x, y + 2);
    }

    const kx = (state.knight.c + 0.5) * cellW;
    const ky = (state.knight.r + 0.5) * cellH;
    ctx.fillStyle = playerColor === 'white' ? '#ffffff' : '#020617';
    ctx.fillText(GLYPHS[playerColor].n, kx, ky + 2);
  }

  function updateUI() {
    const dict = I18N[langSelect.value];
    document.documentElement.lang = langSelect.value;
    document.documentElement.dir = dict.dir;
    document.getElementById('lblTitle').textContent = dict.title;
    document.getElementById('lblScore').textContent = `${dict.score}: ${state.score}`;
    document.getElementById('lblLevel').textContent = `${dict.level}: ${state.level} · ${dict.nextMove} #${state.tick}`;
    document.getElementById('hintBar').textContent = dict.hint;
    document.getElementById('playAgainBtn').textContent = dict.retry;
  }

  canvas.addEventListener('pointerdown', (ev) => {
    ensureAudio();
    const rect = canvas.getBoundingClientRect();
    const x = ((ev.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((ev.clientY - rect.top) / rect.height) * canvas.height;
    const c = Math.floor(x / cellW);
    const r = Math.floor(y / cellH);
    if (!inBounds(c, r)) return;
    moveKnightTo(c, r);
  });

  langSelect.addEventListener('change', () => { updateUI(); draw(); });
  colorSelect.addEventListener('change', draw);
  themeBtn.addEventListener('click', () => {
    document.body.classList.toggle('light');
    draw();
  });
  restartBtn.addEventListener('click', resetGame);
  playAgainBtn.addEventListener('click', resetGame);

  resetGame();
})();
