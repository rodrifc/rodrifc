/* ==========================================================================
   Lab Module 02 — Arkanoid RFC_ (Minimalist Editorial Canvas Game)
   ========================================================================== */

const BEST_KEY = 'rfc-arkanoid-best';

// 3 curated architectural brick maps (1 = standard, 2 = reinforced)
const LEVELS = [
  // Level 1: Swiss Grid
  [
    [1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    [1, 2, 1, 1, 2, 2, 1, 1, 2, 1],
    [1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    [0, 1, 1, 1, 1, 1, 1, 1, 1, 0],
    [0, 0, 1, 1, 1, 1, 1, 1, 0, 0]
  ],
  // Level 2: Geometric RFC Motif
  [
    [2, 2, 0, 2, 2, 2, 0, 2, 2, 2],
    [2, 0, 2, 2, 0, 0, 0, 2, 0, 0],
    [2, 2, 0, 2, 2, 0, 0, 2, 0, 0],
    [2, 0, 2, 2, 0, 0, 0, 2, 2, 2],
    [1, 1, 0, 0, 1, 1, 1, 1, 1, 1]
  ],
  // Level 3: Firewall Layers
  [
    [2, 2, 2, 2, 2, 2, 2, 2, 2, 2],
    [1, 0, 2, 1, 2, 2, 1, 2, 0, 1],
    [1, 1, 1, 2, 1, 1, 2, 1, 1, 1],
    [2, 1, 0, 1, 1, 1, 1, 0, 1, 2],
    [1, 1, 1, 1, 2, 2, 1, 1, 1, 1]
  ]
];

export function initArkanoid() {
  const canvas = document.getElementById('ark-canvas');
  if (!canvas) return { pauseIfRunning() {} };

  const ctx = canvas.getContext('2d');
  const W = canvas.width; // 800
  const H = canvas.height; // 500

  const scoreEl = document.getElementById('ark-score');
  const bestEl = document.getElementById('ark-best');
  const levelEl = document.getElementById('ark-level');
  const livesEl = document.getElementById('ark-lives');
  const overlay = document.getElementById('ark-overlay');
  const overlayTitle = document.getElementById('ark-overlay-title');
  const overlaySub = document.getElementById('ark-overlay-sub');
  const startBtn = document.getElementById('ark-start-btn');
  const pauseBtn = document.getElementById('ark-pause-btn');
  const restartBtn = document.getElementById('ark-restart-btn');
  const soundBtn = document.getElementById('ark-sound-btn');

  let audioCtx = null;
  let soundEnabled = true;

  function beep(freq, dur = 0.06, type = 'triangle', gainVal = 0.07) {
    if (!soundEnabled) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
      gain.gain.setValueAtTime(gainVal, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + dur);
    } catch {
      // Ignore Web Audio blocks
    }
  }

  let state = 'ready'; // ready | playing | paused | gameover
  let score = 0;
  let best = Number(localStorage.getItem(BEST_KEY) || 0);
  let level = 1;
  let lives = 3;
  let bricks = [];
  let particles = [];
  let trail = [];

  const paddle = { w: 118, h: 12, x: (W - 118) / 2, y: H - 34, speed: 540 };
  const ball = { x: W / 2, y: H - 52, r: 7, vx: 0, vy: 0, baseSpeed: 390 };
  const keys = { left: false, right: false };

  function syncHud() {
    if (score > best) {
      best = score;
      localStorage.setItem(BEST_KEY, String(best));
    }
    scoreEl.textContent = String(score);
    bestEl.textContent = String(best);
    levelEl.textContent = String(level);
    livesEl.textContent = String(lives);
  }

  function buildBricks(lvl) {
    const map = LEVELS[(lvl - 1) % LEVELS.length];
    const cols = map[0].length;
    const padX = 36;
    const topY = 58;
    const gap = 8;
    const bw = (W - padX * 2 - gap * (cols - 1)) / cols;
    const bh = 22;

    bricks = [];
    map.forEach((row, r) => {
      row.forEach((cell, c) => {
        if (!cell) return;
        bricks.push({
          x: padX + c * (bw + gap),
          y: topY + r * (bh + gap),
          w: bw,
          h: bh,
          hp: cell,
          maxHp: cell,
          row: r
        });
      });
    });
  }

  function resetBall() {
    ball.x = paddle.x + paddle.w / 2;
    ball.y = paddle.y - ball.r - 2;
    const speed = ball.baseSpeed + (level - 1) * 32;
    const angle = (-Math.PI / 2) + (Math.random() * 0.55 - 0.275);
    ball.vx = Math.cos(angle) * speed;
    ball.vy = Math.sin(angle) * speed;
    trail = [];
  }

  function resetGame() {
    score = 0;
    level = 1;
    lives = 3;
    paddle.x = (W - paddle.w) / 2;
    particles = [];
    buildBricks(level);
    resetBall();
    syncHud();
  }

  function showOverlay(title, sub, btnLabel) {
    overlayTitle.textContent = title;
    overlaySub.textContent = sub;
    startBtn.textContent = btnLabel;
    overlay.classList.remove('is-hidden');
  }

  function hideOverlay() {
    overlay.classList.add('is-hidden');
  }

  function startOrResume() {
    if (state === 'gameover') {
      resetGame();
    }
    state = 'playing';
    hideOverlay();
    pauseBtn.textContent = 'Pausa';
    beep(520, 0.07);
  }

  function togglePause() {
    if (state === 'playing') {
      state = 'paused';
      pauseBtn.textContent = 'Continuar';
      showOverlay('PAUSA', 'Presioná Continuar o Barra Espaciadora', 'Continuar');
    } else if (state === 'paused') {
      startOrResume();
    }
  }

  function spawnParticles(x, y, color) {
    for (let i = 0; i < 8; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 60 + Math.random() * 140;
      particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 0.42,
        color
      });
    }
  }

  function update(dt) {
    if (state !== 'playing') return;

    if (keys.left) paddle.x -= paddle.speed * dt;
    if (keys.right) paddle.x += paddle.speed * dt;
    paddle.x = Math.max(12, Math.min(W - paddle.w - 12, paddle.x));

    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;

    trail.push({ x: ball.x, y: ball.y });
    if (trail.length > 9) trail.shift();

    // Wall collisions
    if (ball.x - ball.r < 0) {
      ball.x = ball.r;
      ball.vx = Math.abs(ball.vx);
      beep(320, 0.04);
    } else if (ball.x + ball.r > W) {
      ball.x = W - ball.r;
      ball.vx = -Math.abs(ball.vx);
      beep(320, 0.04);
    }

    if (ball.y - ball.r < 0) {
      ball.y = ball.r;
      ball.vy = Math.abs(ball.vy);
      beep(360, 0.04);
    }

    // Paddle collision
    if (
      ball.vy > 0 &&
      ball.y + ball.r >= paddle.y &&
      ball.y - ball.r <= paddle.y + paddle.h &&
      ball.x >= paddle.x - 4 &&
      ball.x <= paddle.x + paddle.w + 4
    ) {
      const hitPos = (ball.x - (paddle.x + paddle.w / 2)) / (paddle.w / 2);
      const maxBounce = Math.PI * 0.36;
      const angle = hitPos * maxBounce;
      const spd = Math.min(620, Math.hypot(ball.vx, ball.vy) * 1.015);
      ball.vx = Math.sin(angle) * spd;
      ball.vy = -Math.cos(angle) * spd;
      ball.y = paddle.y - ball.r - 1;
      beep(440, 0.05);
    }

    // Brick collisions
    for (let i = bricks.length - 1; i >= 0; i--) {
      const b = bricks[i];
      if (
        ball.x + ball.r > b.x &&
        ball.x - ball.r < b.x + b.w &&
        ball.y + ball.r > b.y &&
        ball.y - ball.r < b.y + b.h
      ) {
        const overlapX = Math.min(ball.x + ball.r - b.x, b.x + b.w - (ball.x - ball.r));
        const overlapY = Math.min(ball.y + ball.r - b.y, b.y + b.h - (ball.y - ball.r));
        if (overlapX < overlapY) {
          ball.vx = -ball.vx;
        } else {
          ball.vy = -ball.vy;
        }

        b.hp -= 1;
        if (b.hp <= 0) {
          score += b.maxHp === 2 ? 25 : 10;
          spawnParticles(b.x + b.w / 2, b.y + b.h / 2, b.maxHp === 2 ? '#9bd0e6' : '#75b6d2');
          bricks.splice(i, 1);
          beep(640 + b.row * 40, 0.06);
        } else {
          score += 5;
          beep(490, 0.05);
        }
        syncHud();
        break;
      }
    }

    // Level cleared
    if (bricks.length === 0) {
      level++;
      score += 100;
      buildBricks(level);
      resetBall();
      syncHud();
      state = 'paused';
      beep(780, 0.14);
      showOverlay(`NIVEL ${level - 1} SUPERADO`, `Siguiente grilla: Nivel ${level}`, 'Continuar');
      return;
    }

    // Bottom miss
    if (ball.y - ball.r > H) {
      lives--;
      syncHud();
      beep(180, 0.16, 'sawtooth', 0.06);
      if (lives <= 0) {
        state = 'gameover';
        showOverlay('FIN DE PARTIDA', `Puntaje final: ${score} · Récord: ${best}`, 'Jugar de nuevo');
      } else {
        resetBall();
      }
    }

    // Update particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) particles.splice(i, 1);
    }
  }

  function draw() {
    // Background + subtle architectural grid
    ctx.fillStyle = '#080c14';
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = 'rgba(117, 182, 210, 0.06)';
    ctx.lineWidth = 1;
    for (let x = 40; x < W; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    for (let y = 40; y < H; y += 40) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    // Bricks
    bricks.forEach((b) => {
      if (b.hp === 2) {
        ctx.fillStyle = '#75b6d2';
        ctx.strokeStyle = '#c4e6f5';
      } else {
        const shades = ['#2a6585', '#327598', '#3e85a9', '#4f96b9', '#61a7c8'];
        ctx.fillStyle = shades[b.row % shades.length];
        ctx.strokeStyle = 'rgba(155, 208, 230, 0.45)';
      }
      ctx.beginPath();
      ctx.roundRect(b.x, b.y, b.w, b.h, 3);
      ctx.fill();
      ctx.stroke();
    });

    // Ball trail
    trail.forEach((pt, idx) => {
      const alpha = (idx + 1) / trail.length * 0.28;
      ctx.fillStyle = `rgba(117, 182, 210, ${alpha})`;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, ball.r * 0.72, 0, Math.PI * 2);
      ctx.fill();
    });

    // Paddle (reminiscent of the RFC_ cursor bar)
    ctx.fillStyle = '#ecf1f7';
    ctx.beginPath();
    ctx.roundRect(paddle.x, paddle.y, paddle.w, paddle.h, 4);
    ctx.fill();
    ctx.fillStyle = '#75b6d2';
    ctx.fillRect(paddle.x + 12, paddle.y + 4, 24, 4);

    // Ball
    ctx.fillStyle = '#9bd0e6';
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
    ctx.fill();

    // Particles
    particles.forEach((p) => {
      ctx.globalAlpha = Math.max(0, p.life / 0.42);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
    });
    ctx.globalAlpha = 1;
  }

  let lastTs = 0;
  function loop(ts) {
    const dt = Math.min(0.033, (ts - lastTs) / 1000 || 0);
    lastTs = ts;
    update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  function pointerToPaddle(clientX) {
    const rect = canvas.getBoundingClientRect();
    const rel = (clientX - rect.left) / rect.width;
    paddle.x = Math.max(12, Math.min(W - paddle.w - 12, rel * W - paddle.w / 2));
  }

  canvas.addEventListener('pointermove', (e) => {
    if (state === 'playing' || state === 'ready') pointerToPaddle(e.clientX);
  });
  canvas.addEventListener('touchmove', (e) => {
    if (e.touches[0]) pointerToPaddle(e.touches[0].clientX);
  }, { passive: true });

  document.addEventListener('keydown', (e) => {
    const panelActive = document.getElementById('panel-rompebloques')?.classList.contains('is-active');
    if (!panelActive) return;
    if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'a') keys.left = true;
    if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'd') keys.right = true;
    if (e.code === 'Space' && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') {
      e.preventDefault();
      if (state === 'ready' || state === 'gameover') startOrResume();
      else togglePause();
    }
  });

  document.addEventListener('keyup', (e) => {
    if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'a') keys.left = false;
    if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'd') keys.right = false;
  });

  startBtn.addEventListener('click', startOrResume);
  pauseBtn.addEventListener('click', togglePause);
  restartBtn.addEventListener('click', () => {
    resetGame();
    state = 'playing';
    hideOverlay();
    pauseBtn.textContent = 'Pausa';
  });
  soundBtn.addEventListener('click', () => {
    soundEnabled = !soundEnabled;
    soundBtn.textContent = soundEnabled ? 'Sonido: Sí' : 'Sonido: No';
  });

  resetGame();
  requestAnimationFrame(loop);

  return {
    pauseIfRunning() {
      if (state === 'playing') togglePause();
    }
  };
}
