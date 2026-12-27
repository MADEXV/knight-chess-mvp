(() => {
  const COLS = 8;
  const ROWS = 12;

  const I18N = {
    ar: {
      dir: 'rtl',
      title: 'حصان الشطرنج',
      score: 'النقاط',
      level: 'المستوى',
      hint: 'اضغط على الحصان ثم اختر مربعاً قانونياً (L). الأحمر يعني هجوماً وشيكاً.',
      goTitle: 'تمت إصابة الحصان',
      retry: 'إعادة اللعب',
      pieceNames: { p: 'البيدق', n: 'الحصان', b: 'الفيل', r: 'القلعة', q: 'الملكة', k: 'الملك' },
      tip: 'نصيحة: راقب الشعاع الأحمر قبل نهاية الدورة، واقفز خارج نطاق الهجوم أو أكل القطعة المهددة.'
    },
    en: {
      dir: 'ltr',
      title: 'Knight Chess',
      score: 'Score',
      level: 'Level',
      hint: 'Tap your Knight, then choose a legal L-move. Red tiles show incoming attacks.',
      goTitle: 'Knight Captured',
      retry: 'Play Again',
      pieceNames: { p: 'Pawn', n: 'Knight', b: 'Bishop', r: 'Rook', q: 'Queen', k: 'King' },
      tip: 'Tip: Watch the red telegraph before the turn ends—jump out of range or capture the attacker.'
    },
    ru: {
      dir: 'ltr',
      title: 'Рыцарь шахмат',
      score: 'Очки',
      level: 'Уровень',
      hint: 'Нажмите на коня и выберите ход буквой «Г». Красное — угроза атаки.',
      goTitle: 'Конь атакован',
      retry: 'Играть снова',
      pieceNames: { p: 'Пешка', n: 'Конь', b: 'Слон', r: 'Ладья', q: 'Ферзь', k: 'Король' },
      tip: 'Совет: следите за красным предупреждением и уходите с линии удара или бейте фигуру.'
    }
  };

  const GLYPHS = {
    white: { k: '♔', q: '♕', r: '♖', b: '♗', n: '♘', p: '♙' },
    black: { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' }
  };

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
    const slide = (dirs, maxSteps = 99) => {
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
      slide([[1, 1], [1, -1], [-1, 1], [-1, -1]]);
    } else if (type === 'r') {
      slide([[1, 0], [-1, 0], [0, 1], [0, -1]]);
    } else if (type === 'q') {
      slide([[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]]);
    } else if (type === 'k') {
      slide([[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]], 1);
    }
    return tiles;
  }

  function spawnEnemyRow() {
    const pool = getLevelPool(state.level);
    const count = Math.min(3, 1 + Math.floor(state.level / 2));
    const usedCols = new Set();
    for (let i = 0; i < count; i++) {
      const c = Math.floor(Math.random() * COLS);
      if (usedCols.has(c)) continue;
      usedCols.add(c);
      const type = pool[Math.floor(Math.random() * pool.length)];
      state.enemies.push({
        id: state.nextId++,
        type,
        c,
        r: 0,
        telegraphed: false,
        attackedThisCycle: false
      });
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
      turn: 0,
      gameOver: false,
      threatTiles: new Map(),
      attackerInfo: null
    };
    overlay.classList.remove('show');
    spawnEnemyRow();
    refreshThreats();
    updateUI();
    draw();
  }

  function refreshThreats() {
    const map = new Map();
    for (const e of state.enemies) {
      if (!e.telegraphed) continue;
      for (const [tc, tr] of getEnemyAttackTiles(e)) {
        map.set(`${tc},${tr}`, e);
      }
    }
    state.threatTiles = map;
  }

  function advanceEnemyCycle() {
    for (const e of state.enemies) {
      if (e.telegraphed && !e.attackedThisCycle) {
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

    state.enemies = state.enemies
      .map(e => ({
        ...e,
        r: e.r + (state.turn % 2 === 0 ? 1 : 0),
        telegraphed: !e.telegraphed,
        attackedThisCycle: false
      }))
      .filter(e => e.r < ROWS);

    if (state.turn % 2 === 0) {
      spawnEnemyRow();
    }

    refreshThreats();
  }

  function triggerGameOver(attacker) {
    state.gameOver = true;
    const lang = langSelect.value;
    const dict = I18N[lang];
    document.getElementById('goTitle').textContent = dict.goTitle;
    document.getElementById('goReason').textContent =
      `${dict.pieceNames[attacker.type]} (${attacker.c + 1}, ${attacker.r + 1})`;
    document.getElementById('goTip').textContent = dict.tip;
    overlay.classList.add('show');
  }

  function moveKnightTo(c, r) {
    if (state.gameOver) return;
    const legal = getKnightMoves(state.knight.c, state.knight.r).some(
      ([mc, mr]) => mc === c && mr === r
    );
    if (!legal) return;

    const capturedIdx = state.enemies.findIndex(e => e.c === c && e.r === r);
    if (capturedIdx !== -1) {
      const wasThreat = state.enemies[capturedIdx].telegraphed;
      state.enemies.splice(capturedIdx, 1);
      state.score += wasThreat ? 25 : 10;
    } else {
      state.score += 2;
    }

    state.knight = { c, r };
    state.turn += 1;
    state.level = Math.min(10, 1 + Math.floor(state.score / 80));

    advanceEnemyCycle();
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

    for (const [key] of state.threatTiles.entries()) {
      const [tc, tr] = key.split(',').map(Number);
      ctx.fillStyle = 'rgba(239, 68, 68, 0.36)';
      ctx.fillRect(tc * cellW, tr * cellH, cellW, cellH);
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.9)';
      ctx.lineWidth = 2;
      ctx.strokeRect(tc * cellW + 2, tr * cellH + 2, cellW - 4, cellH - 4);
    }

    if (state.selected && !state.gameOver) {
      for (const [mc, mr] of getKnightMoves(state.knight.c, state.knight.r)) {
        ctx.fillStyle = 'rgba(16, 185, 129, 0.35)';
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
    document.getElementById('lblLevel').textContent = `${dict.level}: ${state.level}`;
    document.getElementById('hintBar').textContent = dict.hint;
    document.getElementById('playAgainBtn').textContent = dict.retry;
  }

  canvas.addEventListener('pointerdown', (ev) => {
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
