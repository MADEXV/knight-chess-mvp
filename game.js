(() => {
  const COLS = 8;
  const ROWS = 12;
  const BASE_W = 480;
  const BASE_H = 720;
  const LEVEL_STEP_POINTS = 70;
  const BEST_STREAK_KEY = 'knight_chess_best_streak_v1';
  const BEST_SCORE_KEY = 'knight_chess_best_score_v1';
  const MUTE_KEY = 'knight_chess_muted_v1';

  const PIECE_VALUES = {
    p: 10,
    b: 30,
    r: 35,
    n: 45,
    q: 60,
    k: 100
  };

  const THREAT_BONUS = {
    p: 10,
    b: 15,
    r: 20,
    n: 25,
    q: 30,
    k: 40
  };

  const I18N = {
    ar: {
      dir: 'rtl',
      title: 'حصان الشطرنج',
      score: 'النقاط',
      bestScore: 'الأعلى',
      kills: 'القتلات',
      maxStreak: 'أقصى سلسلة',
      level: 'LV',
      nextMove: 'النزول',
      hint: 'بيدق 10 · فيل 30 · قلعة 35 · حصان 45 · ملكة 60 · ملك 100 · الأحمر = أقصى سلسلة.',
      goTitle: 'تمت إصابة الحصان',
      retry: 'إعادة اللعب',
      pieceNames: { p: 'البيدق', n: 'الحصان', b: 'الفيل', r: 'القلعة', q: 'الملكة', k: 'الملك' },
      tip: 'نصيحة: ابحث عن المربعات الخضراء غير المغطاة بالأحمر، أو اقفز لأكل القطعة المهددة مباشرة.'
    },
    en: {
      dir: 'ltr',
      title: 'Knight Chess',
      score: 'Score',
      bestScore: 'Best',
      kills: 'Kills',
      maxStreak: 'Best Streak',
      level: 'LV',
      nextMove: 'Drop',
      hint: 'P:10 · B:30 · R:35 · N:45 · Q:60 · K:100 · Red = Best streak.',
      goTitle: 'Knight Captured',
      retry: 'Play Again',
      pieceNames: { p: 'Pawn', n: 'Knight', b: 'Bishop', r: 'Rook', q: 'Queen', k: 'King' },
      tip: 'Tip: Aim for green tiles outside red beams, or jump straight onto a threatening piece.'
    },
    ru: {
      dir: 'ltr',
      title: 'Рыцарь шахмат',
      score: 'Очки',
      bestScore: 'Рекорд',
      kills: 'Снято',
      maxStreak: 'Макс. серия',
      level: 'LV',
      nextMove: 'Шаг',
      hint: 'П:10 · С:30 · Л:35 · К:45 · Ф:60 · Кр:100 · Красный = рекорд серии.',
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
  let noiseBuffer = null;
  let isMuted = loadMuted();

  function loadInt(key) {
    try {
      const v = parseInt(localStorage.getItem(key) || '0', 10);
      return Number.isFinite(v) && v > 0 ? v : 0;
    } catch (_) {
      return 0;
    }
  }

  function saveInt(key, v) {
    try {
      localStorage.setItem(key, String(v));
    } catch (_) {}
  }

  function loadMuted() {
    try {
      return localStorage.getItem(MUTE_KEY) === '1';
    } catch (_) {
      return false;
    }
  }

  function saveMuted(v) {
    try {
      localStorage.setItem(MUTE_KEY, v ? '1' : '0');
    } catch (_) {}
  }

  function ensureAudio() {
    if (isMuted) return;
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) audioCtx = new Ctx();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    if (audioCtx && !noiseBuffer) {
      const length = Math.floor(audioCtx.sampleRate * 0.25);
      const buffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      noiseBuffer = buffer;
    }
  }

  function playTone(freq, duration, type = 'triangle', gainVal = 0.14, delay = 0, endFreq = null) {
    if (isMuted || !audioCtx) return;
    const now = audioCtx.currentTime + delay;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function playNoiseBurst(duration, filterType, freq, q, gainVal, delay = 0) {
    if (isMuted || !audioCtx || !noiseBuffer) return;
    const now = audioCtx.currentTime + delay;
    const src = audioCtx.createBufferSource();
    src.buffer = noiseBuffer;

    const filter = audioCtx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freq, now);
    filter.Q.setValueAtTime(q, now);

    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(audioCtx.destination);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  function playMoveSound() {
    ensureAudio();
    playTone(195, 0.075, 'triangle', 0.24, 0, 115);
    playNoiseBurst(0.045, 'bandpass', 520, 3.2, 0.16, 0);
  }

  function playCaptureSound(isThreat = false, streak = 1) {
    ensureAudio();
    const pitchBoost = Math.min(1.45, 1 + (streak - 1) * 0.07);
    playNoiseBurst(0.055, 'highpass', 2400 * pitchBoost, 1.8, 0.32, 0);
    playTone(980 * pitchBoost, 0.05, 'square', 0.13, 0.01, 310);
    playNoiseBurst(0.075, 'bandpass', 1850 * pitchBoost, 4.5, 0.26, 0.045);
    playTone(640 * pitchBoost, 0.07, 'sawtooth', 0.1, 0.055, 180);
    if (isThreat) {
      playNoiseBurst(0.06, 'highpass', 2900, 2.2, 0.24, 0.105);
    }
  }

  function playGameOverSound() {
    ensureAudio();
    playTone(220, 0.18, 'sawtooth', 0.15, 0, 120);
    playTone(145, 0.26, 'triangle', 0.15, 0.12, 75);
  }

  const canvas = document.getElementById('board');
  const ctx = canvas.getContext('2d');
  let cellW = BASE_W / COLS;
  let cellH = BASE_H / ROWS;

  function syncCanvasDpr() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    canvas.width = Math.round(BASE_W * dpr);
    canvas.height = Math.round(BASE_H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cellW = BASE_W / COLS;
    cellH = BASE_H / ROWS;
  }

  const langSelect = document.getElementById('langSelect');
  const colorSelect = document.getElementById('colorSelect');
  const muteBtn = document.getElementById('muteBtn');
  const themeBtn = document.getElementById('themeBtn');
  const restartBtn = document.getElementById('restartBtn');
  const playAgainBtn = document.getElementById('playAgainBtn');
  const overlay = document.getElementById('gameOverOverlay');
  const goStats = document.getElementById('goStats');
  const scoreNum = document.getElementById('scoreNum');
  const streakNum = document.getElementById('streakNum');
  const bestStreakNum = document.getElementById('bestStreakNum');

  let state = {};
  let loopTimer = null;
  let rafId = null;
  let lastFrameTime = performance.now();

  function calcLevel(score) {
    return Math.min(6, 1 + Math.floor(score / LEVEL_STEP_POINTS));
  }

  function getMaxEnemies(level) {
    if (level <= 2) return 5;
    if (level <= 4) return 6;
    return 7;
  }

  function getLevelPool(level) {
    if (level === 1) return ['p'];
    if (level === 2) return ['p', 'r'];
    if (level === 3) return ['p', 'r', 'b'];
    if (level === 4) return ['p', 'r', 'b', 'n'];
    if (level === 5) return ['p', 'r', 'b', 'n', 'q'];
    return ['p', 'r', 'b', 'n', 'q', 'k'];
  }

  function getStreakAura(streak) {
    if (streak < 2) return null;
    if (streak === 2) return { color: 'rgba(250, 204, 21, 0.85)', glow: 'rgba(250, 204, 21, 0.35)', width: 4 };
    if (streak === 3) return { color: 'rgba(249, 115, 22, 0.92)', glow: 'rgba(249, 115, 22, 0.42)', width: 5 };
    if (streak === 4) return { color: 'rgba(239, 68, 68, 0.95)', glow: 'rgba(239, 68, 68, 0.48)', width: 6 };
    if (streak === 5) return { color: 'rgba(220, 38, 38, 1)', glow: 'rgba(220, 38, 38, 0.62)', width: 7 };
    return { color: 'rgba(153, 27, 27, 1)', glow: 'rgba(185, 28, 28, 0.78)', width: 8.5 };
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
      slide([[1, 1], [1, -1], [-1, 1], [-1, -1]], 3);
    } else if (type === 'r') {
      slide([[1, 0], [-1, 0], [0, 1], [0, -1]], 3);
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
    const maxEnemies = getMaxEnemies(state.level);
    if (state.enemies.length >= maxEnemies) return;

    const pool = getLevelPool(state.level);
    const maxLongRange = state.level <= 3 ? 1 : 2;
    const currentLongRange = state.enemies.filter(e => ['r', 'b', 'q'].includes(e.type)).length;
    const slotsLeft = maxEnemies - state.enemies.length;
    const count = Math.min(slotsLeft, state.level === 1 ? 1 : 2);

    const usedCols = new Set();
    for (let i = 0; i < count; i++) {
      const c = Math.floor(Math.random() * COLS);
      if (usedCols.has(c)) continue;
      if (state.enemies.some(e => Math.abs(e.c - c) <= 1 && e.r <= 1)) continue;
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
        renderC: c,
        renderR: -0.7,
        telegraphTicks: 1,
        bottomLife: state.level >= 4 ? 1 : 2,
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
    if (goStats) {
      goStats.textContent =
        `${dict.bestScore}: ${state.bestScore} · ${dict.kills}: ${state.kills} · ${dict.maxStreak}: ${state.bestStreak}`;
    }
    document.getElementById('goTip').textContent = dict.tip;
    overlay.style.background = 'rgba(15, 23, 42, 0.8)';
    overlay.classList.add('show');
  }

  function tickEnemies() {
    if (state.gameOver) return;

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

    const maxEnemies = getMaxEnemies(state.level);
    while (state.enemies.length > maxEnemies) {
      const bottomIdx = state.enemies.findIndex(e => e.r >= ROWS - 2);
      if (bottomIdx === -1) break;
      state.enemies.splice(bottomIdx, 1);
    }

    if (state.tick % 3 === 0) {
      spawnEnemyRow();
    }

    const newLevel = calcLevel(state.score);
    if (newLevel !== state.level) {
      state.level = newLevel;
      startLoop();
    }

    refreshThreats();

    if (countSafeKnightExits(state.threatTiles) === 0 && state.enemies.length > 0) {
      const armed = state.enemies.find(e => e.telegraphTicks >= 2 && ['r', 'b', 'q'].includes(e.type));
      if (armed) armed.telegraphTicks = 1;
      refreshThreats();
    }

    updateUI();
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
      knight: { c: 4, r: ROWS - 1, renderC: 4, renderR: ROWS - 1, hopPulse: 0 },
      selected: true,
      enemies: [],
      nextId: 1,
      score: 0,
      bestScore: loadInt(BEST_SCORE_KEY),
      kills: 0,
      streak: 0,
      bestStreak: loadInt(BEST_STREAK_KEY),
      level: 1,
      tick: 0,
      gameOver: false,
      threatTiles: new Map(),
      burst: null,
      floatingTexts: []
    };
    overlay.classList.remove('show');
    spawnEnemyRow();
    refreshThreats();
    updateUI();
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
      const target = state.enemies[capturedIdx];
      const wasThreat = target.telegraphTicks > 0;
      const basePts = PIECE_VALUES[target.type] || 10;
      const bonusPts = wasThreat ? (THREAT_BONUS[target.type] || 10) : 0;
      const gained = basePts + bonusPts;

      state.kills += 1;
      state.streak += 1;
      if (state.streak > state.bestStreak) {
        state.bestStreak = state.streak;
        saveInt(BEST_STREAK_KEY, state.bestStreak);
      }

      state.enemies.splice(capturedIdx, 1);
      state.score += gained;
      if (state.score > state.bestScore) {
        state.bestScore = state.score;
        saveInt(BEST_SCORE_KEY, state.bestScore);
      }
      state.burst = { c, r, life: 1, color: wasThreat ? '#f59e0b' : '#ef4444' };
      state.floatingTexts.push({ c, r, text: `+${gained}`, life: 1 });
      playCaptureSound(wasThreat, state.streak);
    } else {
      state.streak = 0;
      state.score += 2;
      if (state.score > state.bestScore) {
        state.bestScore = state.score;
        saveInt(BEST_SCORE_KEY, state.bestScore);
      }
      playMoveSound();
    }

    state.knight.c = c;
    state.knight.r = r;
    state.knight.hopPulse = 1;

    const newLevel = calcLevel(state.score);
    if (newLevel !== state.level) {
      state.level = newLevel;
      startLoop();
    }

    refreshThreats();
    updateUI();
  }

  function drawPiece(glyph, x, y, side, isKnight = false, scale = 1, aura = null, now = 0) {
    const radius = Math.min(cellW, cellH) * 0.36 * scale;

    ctx.save();

    if (isKnight && aura) {
      const pulse = 1 + 0.14 * Math.sin(now * 0.012);
      ctx.beginPath();
      ctx.arc(x, y, radius * 1.32 * pulse, 0, Math.PI * 2);
      ctx.fillStyle = aura.glow;
      ctx.fill();
      ctx.lineWidth = aura.width;
      ctx.strokeStyle = aura.color;
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    if (side === 'white') {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
      ctx.fill();
      ctx.lineWidth = isKnight ? 2.5 : 1.5;
      ctx.strokeStyle = isKnight ? '#38bdf8' : '#e2e8f0';
      ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(248, 250, 252, 0.86)';
      ctx.fill();
      ctx.lineWidth = isKnight ? 2.5 : 1.5;
      ctx.strokeStyle = isKnight ? '#0284c7' : '#0f172a';
      ctx.stroke();
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `${Math.floor(Math.min(cellW, cellH) * 0.68 * scale)}px serif`;
    if (side === 'white') {
      ctx.fillStyle = '#fffbeb';
      ctx.strokeStyle = '#090d16';
      ctx.lineWidth = 2.2;
      ctx.strokeText(glyph, x, y + 1.5);
      ctx.fillText(glyph, x, y + 1.5);
    } else {
      ctx.fillStyle = '#090d16';
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 1.2;
      ctx.strokeText(glyph, x, y + 1.5);
      ctx.fillText(glyph, x, y + 1.5);
    }
    ctx.restore();
  }

  function updateSmoothPositions(dt) {
    const lerp = Math.min(1, dt * 11);

    if (state.knight) {
      state.knight.renderC += (state.knight.c - state.knight.renderC) * lerp;
      state.knight.renderR += (state.knight.r - state.knight.renderR) * lerp;
      state.knight.hopPulse = Math.max(0, state.knight.hopPulse - dt * 3.5);
    }

    for (const e of state.enemies) {
      e.renderC += (e.c - e.renderC) * lerp;
      e.renderR += (e.r - e.renderR) * lerp;
    }

    if (state.burst) {
      state.burst.life -= dt * 2.8;
      if (state.burst.life <= 0) state.burst = null;
    }

    if (state.floatingTexts) {
      for (const ft of state.floatingTexts) ft.life -= dt * 1.3;
      state.floatingTexts = state.floatingTexts.filter(ft => ft.life > 0);
    }
  }

  function draw(now) {
    const dt = Math.min(0.05, (now - lastFrameTime) / 1000);
    lastFrameTime = now;

    if (state.enemies) updateSmoothPositions(dt);

    const lightCol = getComputedStyle(document.body).getPropertyValue('--board-light').trim();
    const darkCol = getComputedStyle(document.body).getPropertyValue('--board-dark').trim();

    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? lightCol : darkCol;
        ctx.fillRect(c * cellW, r * cellH, cellW, cellH);
      }
    }

    const pulse = 0.5 + 0.5 * Math.sin(now * 0.008);
    for (const [key, enemy] of state.threatTiles.entries()) {
      const [tc, tr] = key.split(',').map(Number);
      const isArmed = enemy.telegraphTicks >= 2;
      ctx.fillStyle = isArmed
        ? `rgba(239, 68, 68, ${0.32 + pulse * 0.18})`
        : 'rgba(245, 158, 11, 0.22)';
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

    for (const e of state.enemies) {
      const x = (e.renderC + 0.5) * cellW;
      const y = (e.renderR + 0.5) * cellH;
      drawPiece(GLYPHS[enemyColor][e.type], x, y, enemyColor, false, 1, null, now);
    }

    if (state.burst) {
      const bx = (state.burst.c + 0.5) * cellW;
      const by = (state.burst.r + 0.5) * cellH;
      const rad = Math.min(cellW, cellH) * (0.35 + (1 - state.burst.life) * 0.55);
      ctx.save();
      ctx.globalAlpha = Math.max(0, state.burst.life);
      ctx.strokeStyle = state.burst.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(bx, by, rad, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    const aura = getStreakAura(state.streak);
    const kx = (state.knight.renderC + 0.5) * cellW;
    const ky = (state.knight.renderR + 0.5) * cellH;
    const hopScale = 1 + state.knight.hopPulse * 0.14;
    drawPiece(GLYPHS[playerColor].n, kx, ky, playerColor, true, hopScale, aura, now);

    for (const ft of state.floatingTexts) {
      const fx = (ft.c + 0.5) * cellW;
      const fy = (ft.r + 0.25) * cellH - (1 - ft.life) * 24;
      ctx.save();
      ctx.globalAlpha = Math.max(0, ft.life);
      ctx.font = 'bold 17px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#090d16';
      ctx.lineWidth = 3;
      ctx.strokeText(ft.text, fx, fy);
      ctx.fillStyle = '#fef08a';
      ctx.fillText(ft.text, fx, fy);
      ctx.restore();
    }

    rafId = requestAnimationFrame(draw);
  }

  function updateMuteUI() {
    if (!muteBtn) return;
    muteBtn.textContent = isMuted ? '🔇' : '🔊';
    muteBtn.classList.toggle('muted-active', isMuted);
  }

  function updateUI() {
    const dict = I18N[langSelect.value];
    document.documentElement.lang = langSelect.value;
    document.documentElement.dir = dict.dir;
    document.getElementById('lblTitle').textContent = dict.title;
    document.getElementById('lblScore').textContent = String(state.score);
    document.getElementById('lblLevel').textContent = `${dict.level} ${state.level} · #${state.tick}`;
    document.getElementById('hintBar').textContent = dict.hint;
    document.getElementById('playAgainBtn').textContent = dict.retry;

    if (scoreNum) scoreNum.textContent = String(state.score);
    if (streakNum) streakNum.textContent = state.streak >= 2 ? `x${state.streak}` : '0';
    if (bestStreakNum) bestStreakNum.textContent = String(state.bestStreak);
    updateMuteUI();
  }

  canvas.addEventListener('pointerdown', (ev) => {
    ensureAudio();
    const rect = canvas.getBoundingClientRect();
    const x = ((ev.clientX - rect.left) / rect.width) * BASE_W;
    const y = ((ev.clientY - rect.top) / rect.height) * BASE_H;
    const c = Math.floor(x / cellW);
    const r = Math.floor(y / cellH);
    if (!inBounds(c, r)) return;
    moveKnightTo(c, r);
  });

  muteBtn.addEventListener('click', () => {
    isMuted = !isMuted;
    saveMuted(isMuted);
    if (!isMuted) ensureAudio();
    updateMuteUI();
  });

  langSelect.addEventListener('change', () => { updateUI(); });
  colorSelect.addEventListener('change', () => {});
  themeBtn.addEventListener('click', () => {
    document.body.classList.toggle('light');
  });
  restartBtn.addEventListener('click', resetGame);
  playAgainBtn.addEventListener('click', resetGame);
  window.addEventListener('resize', syncCanvasDpr);

  syncCanvasDpr();
  resetGame();
  if (rafId) cancelAnimationFrame(rafId);
  rafId = requestAnimationFrame(draw);
})();
