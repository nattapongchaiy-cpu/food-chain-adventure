(function () {
  "use strict";

  const STORAGE_URL_KEY = "foodchain_sheets_url";
  const STORAGE_SCORES_KEY = "foodchain_local_scores";

  // ==================== Web Audio SFX ====================
  const SFX = {
    ctx: null,
    enabled: true,
    ensureCtx() {
      if (!this.enabled) return null;
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) this.ctx = new AudioCtx();
      }
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    },
    tone(freq, dur, type = "sine", vol = 0.14, slideTo = null) {
      const ctx = this.ensureCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + dur);
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + dur);
    },
    jump() {
      this.tone(280, 0.14, "triangle", 0.12, 540);
    },
    collect() {
      this.tone(520, 0.1, "sine", 0.15, 780);
      setTimeout(() => this.tone(880, 0.12, "sine", 0.14), 70);
    },
    hurt() {
      this.tone(220, 0.22, "sawtooth", 0.12, 95);
    },
    error() {
      this.tone(260, 0.16, "square", 0.09, 180);
    },
    success() {
      this.tone(523, 0.12, "triangle", 0.15);
      setTimeout(() => this.tone(659, 0.12, "triangle", 0.15), 110);
      setTimeout(() => this.tone(784, 0.2, "triangle", 0.16), 220);
    },
    win() {
      const notes = [523, 659, 784, 1046];
      notes.forEach((n, i) => setTimeout(() => this.tone(n, 0.18, "triangle", 0.16), i * 110));
    }
  };

  // ==================== State ====================
  const state = {
    playerInfo: { mode: "solo", name: "", team: "", classroom: "", number: "" },
    activeLevels: [],
    levelIndex: 0,
    score: 0,
    hearts: window.GAME_CONFIG.MAX_HEARTS || 3,
    levelsCleared: 0,
    totalChecks: 0,
    correctChecks: 0,
    startTimeMs: 0,
    elapsedSec: 0,
    timerId: null,
    lastPayload: null,

    // Adventure physics state
    animFrameId: null,
    lastFrameTime: 0,
    keys: { left: false, right: false, jump: false },
    player: { x: 70, y: 340, vx: 0, vy: 0, w: 36, h: 48, onGround: false, facing: 1, invuln: 0, walkPhase: 0 },
    activeEnemies: [],
    collectedIds: new Set(),
    dismissedDecoys: new Set(),
    cameraX: 0,
    transitioning: false,

    // Sorting state
    selectedCardId: null,
    slotAssignments: [],

    // Food web state (Level 5)
    webSelectedFrom: null,
    webUserLinks: [],
    webWrongSet: new Set()
  };

  // ==================== DOM References ====================
  const screens = {
    start: document.getElementById("start-screen"),
    adventure: document.getElementById("adventure-screen"),
    sorting: document.getElementById("sorting-screen"),
    web: document.getElementById("web-screen"),
    summary: document.getElementById("summary-screen")
  };

  const els = {
    playerForm: document.getElementById("player-form"),
    studentName: document.getElementById("student-name"),
    labelStudentName: document.getElementById("label-student-name"),
    teamNameGroup: document.getElementById("team-name-group"),
    teamName: document.getElementById("team-name"),
    studentClass: document.getElementById("student-class"),
    studentNo: document.getElementById("student-no"),
    connectionPill: document.getElementById("sheets-connection-pill"),
    btnSoundStart: document.getElementById("btn-toggle-sound-start"),
    btnSoundHud: document.getElementById("btn-toggle-sound-hud"),

    hudLevelBadge: document.getElementById("hud-level-badge"),
    hudLevelName: document.getElementById("hud-level-name"),
    hudLevelSub: document.getElementById("hud-level-sub"),
    hudHearts: document.getElementById("hud-hearts"),
    hudCollected: document.getElementById("hud-collected"),
    hudScore: document.getElementById("hud-score"),
    hudTime: document.getElementById("hud-time"),
    collectedBadges: document.getElementById("collected-badges"),
    adventureToast: document.getElementById("adventure-toast"),
    canvas: document.getElementById("game-canvas"),

    ctrlLeft: document.getElementById("ctrl-left"),
    ctrlRight: document.getElementById("ctrl-right"),
    ctrlJump: document.getElementById("ctrl-jump"),

    sortLevelBadge: document.getElementById("sort-level-badge"),
    sortTitle: document.getElementById("sort-title"),
    sortScore: document.getElementById("sort-score"),
    cardPool: document.getElementById("card-pool"),
    chainSlots: document.getElementById("chain-slots"),
    sortFeedback: document.getElementById("sort-feedback"),
    btnClearSlots: document.getElementById("btn-clear-slots"),
    btnCheckChain: document.getElementById("btn-check-chain"),
    btnNextLevel: document.getElementById("btn-next-level"),
    bonusQuizBox: document.getElementById("bonus-quiz-box"),
    quizQuestion: document.getElementById("quiz-question"),
    quizOptions: document.getElementById("quiz-options"),
    quizFeedback: document.getElementById("quiz-feedback"),

    webLevelBadge: document.getElementById("web-level-badge"),
    webTitle: document.getElementById("web-title"),
    webTargetCount: document.getElementById("web-target-count"),
    webLinkCount: document.getElementById("web-link-count"),
    webArrowsLayer: document.getElementById("web-arrows-layer"),
    webNodesLayer: document.getElementById("web-nodes-layer"),
    webFeedback: document.getElementById("web-feedback"),
    btnClearWeb: document.getElementById("btn-clear-web"),
    btnCheckWeb: document.getElementById("btn-check-web"),
    btnFinishWeb: document.getElementById("btn-finish-web"),
    webQuizBox: document.getElementById("web-quiz-box"),
    webQuizQuestion: document.getElementById("web-quiz-question"),
    webQuizOptions: document.getElementById("web-quiz-options"),
    webQuizFeedback: document.getElementById("web-quiz-feedback"),

    summaryEmoji: document.getElementById("summary-emoji"),
    summaryHeading: document.getElementById("summary-heading"),
    summaryPlayerInfo: document.getElementById("summary-player-info"),
    sumScore: document.getElementById("sum-score"),
    sumLevels: document.getElementById("sum-levels"),
    sumAccuracy: document.getElementById("sum-accuracy"),
    sumTime: document.getElementById("sum-time"),
    syncStatusBox: document.getElementById("sync-status-box"),
    btnRetrySync: document.getElementById("btn-retry-sync"),
    btnPlayAgain: document.getElementById("btn-play-again"),

    leaderboardModal: document.getElementById("leaderboard-modal"),
    leaderboardBody: document.getElementById("leaderboard-body"),
    leaderboardSourceNote: document.getElementById("leaderboard-source-note"),
    settingsModal: document.getElementById("settings-modal"),
    inputScriptUrl: document.getElementById("input-script-url"),
    btnSaveSettings: document.getElementById("btn-save-settings")
  };

  const ctx = els.canvas.getContext("2d");

  // ==================== Helpers ====================
  function getScriptUrl() {
    const saved = localStorage.getItem(STORAGE_URL_KEY);
    if (saved && saved.trim()) return saved.trim();
    return (window.GAME_CONFIG.APPS_SCRIPT_URL || "").trim();
  }

  function updateConnectionPill() {
    const url = getScriptUrl();
    if (url) {
      els.connectionPill.textContent = "🟢 เชื่อมต่อ Google Sheets พร้อมบันทึกคะแนนออนไลน์แล้ว";
    } else {
      els.connectionPill.textContent =
        "🟡 โหมดบันทึกคะแนนในเครื่อง (กดปุ่ม '⚙️ ตั้งค่า Sheets' เพื่อเชื่อมต่อ)";
    }
  }

  function updateSoundButtons() {
    els.btnSoundStart.textContent = SFX.enabled ? "🔊 เสียง: เปิด" : "🔇 เสียง: ปิด";
    els.btnSoundHud.textContent = SFX.enabled ? "🔊" : "🔇";
  }

  function showScreen(name) {
    Object.values(screens).forEach((s) => s.classList.remove("active"));
    screens[name].classList.add("active");
  }

  function formatTime(totalSec) {
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  function shuffleArray(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function buildActiveLevels() {
    return window.GAME_LEVELS.map((lvl) => {
      const variant = lvl.variants[Math.floor(Math.random() * lvl.variants.length)];
      return Object.assign({ id: lvl.id, type: lvl.type }, variant);
    });
  }

  function currentLevel() {
    return state.activeLevels[state.levelIndex];
  }

  let toastTimer = null;
  function showToast(msg) {
    els.adventureToast.textContent = msg;
    els.adventureToast.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.adventureToast.classList.add("hidden");
    }, 2100);
  }

  function startGlobalTimer() {
    stopGlobalTimer();
    state.startTimeMs = Date.now();
    state.elapsedSec = 0;
    els.hudTime.textContent = "00:00";
    state.timerId = setInterval(() => {
      state.elapsedSec = Math.floor((Date.now() - state.startTimeMs) / 1000);
      els.hudTime.textContent = formatTime(state.elapsedSec);
    }, 500);
  }

  function stopGlobalTimer() {
    if (state.timerId) {
      clearInterval(state.timerId);
      state.timerId = null;
    }
  }

  // ==================== Adventure Phase ====================
  function startLevel(index) {
    state.levelIndex = index;
    const level = currentLevel();
    state.hearts = window.GAME_CONFIG.MAX_HEARTS || 3;
    state.collectedIds = new Set();
    state.dismissedDecoys = new Set();
    state.transitioning = false;
    state.player = {
      x: level.spawn.x,
      y: level.spawn.y,
      vx: 0,
      vy: 0,
      w: 36,
      h: 48,
      onGround: false,
      facing: 1,
      invuln: 0,
      walkPhase: 0
    };
    state.activeEnemies = (level.enemies || []).map((en) =>
      Object.assign({ dir: 1 }, en)
    );
    state.cameraX = 0;
    state.keys = { left: false, right: false, jump: false };

    updateAdventureHud();
    showScreen("adventure");
    showToast(`เริ่ม ${level.name}!`);

    cancelAnimationFrame(state.animFrameId);
    state.lastFrameTime = performance.now();
    state.animFrameId = requestAnimationFrame(gameLoop);
  }

  function updateAdventureHud() {
    const level = currentLevel();
    const totalLevels = state.activeLevels.length;
    els.hudLevelBadge.textContent = `ด่าน ${level.id}/${totalLevels}`;
    els.hudLevelName.textContent = level.name;
    els.hudLevelSub.textContent = level.subtitle;
    els.hudHearts.textContent = "❤️".repeat(Math.max(0, state.hearts)) || "💔";
    els.hudCollected.textContent = `${state.collectedIds.size}/${level.organisms.length}`;
    els.hudScore.textContent = state.score;

    els.collectedBadges.innerHTML = "";
    if (state.collectedIds.size === 0) {
      const span = document.createElement("span");
      span.style.color = "#64748b";
      span.style.fontSize = "0.88rem";
      span.textContent = "ยังไม่มี — เดินเก็บในฉากได้เลย!";
      els.collectedBadges.appendChild(span);
    } else {
      level.organisms.forEach((org) => {
        if (state.collectedIds.has(org.id)) {
          const pill = document.createElement("span");
          pill.className = "organism-pill";
          pill.textContent = `${org.emoji} ${org.name}`;
          els.collectedBadges.appendChild(pill);
        }
      });
    }
  }

  function hurtPlayer(reasonText) {
    state.hearts -= 1;
    state.player.invuln = 1.45;
    state.player.vy = -340;
    SFX.hurt();
    updateAdventureHud();
    showToast(reasonText);
    if (state.hearts <= 0) {
      cancelAnimationFrame(state.animFrameId);
      finishGame(false);
    }
  }

  function gameLoop(now) {
    const dt = Math.min(0.05, (now - state.lastFrameTime) / 1000);
    state.lastFrameTime = now;

    updatePhysics(dt);
    renderAdventure(now);

    if (screens.adventure.classList.contains("active")) {
      state.animFrameId = requestAnimationFrame(gameLoop);
    }
  }

  function updatePhysics(dt) {
    const level = currentLevel();
    const p = state.player;
    const speed = 285;
    const gravity = 1350;
    const jumpVel = -595;

    if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);

    if (state.keys.left && !state.keys.right) {
      p.vx = -speed;
      p.facing = -1;
      p.walkPhase += dt * 12;
    } else if (state.keys.right && !state.keys.left) {
      p.vx = speed;
      p.facing = 1;
      p.walkPhase += dt * 12;
    } else {
      p.vx = 0;
    }

    if (state.keys.jump && p.onGround) {
      p.vy = jumpVel;
      p.onGround = false;
      SFX.jump();
    }

    const prevBottom = p.y + p.h;
    p.vy += gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;

    if (p.x < 10) p.x = 10;
    if (p.x + p.w > level.worldWidth - 10) p.x = level.worldWidth - 10 - p.w;

    p.onGround = false;
    for (const plat of level.platforms) {
      const horizOverlap = p.x + p.w > plat.x + 4 && p.x < plat.x + plat.w - 4;
      if (horizOverlap && p.vy >= 0 && prevBottom <= plat.y + 10 && p.y + p.h >= plat.y) {
        p.y = plat.y - p.h;
        p.vy = 0;
        p.onGround = true;
        break;
      }
    }

    const targetCamX = p.x + p.w / 2 - els.canvas.width / 2;
    state.cameraX = Math.max(0, Math.min(level.worldWidth - els.canvas.width, targetCamX));

    // Update patrolling enemies
    for (const en of state.activeEnemies) {
      en.x += en.dir * en.speed * dt;
      if (en.x <= en.minX) {
        en.x = en.minX;
        en.dir = 1;
      } else if (en.x >= en.maxX) {
        en.x = en.maxX;
        en.dir = -1;
      }
      if (p.invuln <= 0) {
        const hit =
          p.x + 6 < en.x + en.w - 4 &&
          p.x + p.w - 6 > en.x + 4 &&
          p.y + 6 < en.y + en.h &&
          p.y + p.h > en.y + 4;
        if (hit) {
          hurtPlayer(`โอ๊ะ! โดน${en.label}ชน (-1 หัวใจ)`);
          return;
        }
      }
    }

    // Static hazards
    if (p.invuln <= 0) {
      for (const hz of level.hazards || []) {
        const hit =
          p.x + 6 < hz.x + hz.w - 4 &&
          p.x + p.w - 6 > hz.x + 4 &&
          p.y + 6 < hz.y + hz.h &&
          p.y + p.h > hz.y + 4;
        if (hit) {
          hurtPlayer(`โอ๊ะ! ชน${hz.label} (-1 หัวใจ)`);
          return;
        }
      }
    }

    // Decoys (wrong ecosystem organisms)
    const cx = p.x + p.w / 2;
    const cy = p.y + p.h / 2;
    for (const dec of level.decoys || []) {
      if (state.dismissedDecoys.has(dec.id)) continue;
      if (Math.hypot(cx - dec.x, cy - dec.y) < 40) {
        state.dismissedDecoys.add(dec.id);
        state.score = Math.max(0, state.score - 20);
        hurtPlayer(`❌ ตัวหลอก! ${dec.emoji} ${dec.reason} (-1 หัวใจ)`);
        return;
      }
    }

    // Target collectibles
    if (!state.transitioning) {
      for (const org of level.organisms) {
        if (state.collectedIds.has(org.id)) continue;
        if (Math.hypot(cx - org.x, cy - org.y) < 42) {
          state.collectedIds.add(org.id);
          state.score += 50;
          SFX.collect();
          updateAdventureHud();
          showToast(`เก็บ ${org.emoji} ${org.name} ได้แล้ว! (+50 คะแนน)`);

          if (state.collectedIds.size === level.organisms.length) {
            state.transitioning = true;
            showToast(
              level.type === "web"
                ? "🎉 เก็บครบแล้ว! ไปเชื่อมสายใยอาหารกันเลย..."
                : "🎉 เก็บครบแล้ว! กำลังเข้าสู่ด่านเรียงโซ่อาหาร..."
            );
            setTimeout(() => {
              cancelAnimationFrame(state.animFrameId);
              if (level.type === "web") {
                openFoodWebPhase();
              } else {
                openSortingPhase();
              }
            }, 950);
          }
        }
      }
    }
  }

  function renderAdventure(now) {
    const level = currentLevel();
    const w = els.canvas.width;
    const h = els.canvas.height;
    const t = level.theme;

    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, t.skyTop);
    grad.addColorStop(1, t.skyBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Sun in top-right
    ctx.fillStyle = "#fde047";
    ctx.beginPath();
    ctx.arc(w - 75, 68, 30, 0, Math.PI * 2);
    ctx.fill();

    // Parallax clouds
    ctx.fillStyle = "rgba(255, 255, 255, 0.78)";
    for (let i = 0; i < 6; i++) {
      const cx = ((i * 290 - state.cameraX * 0.25) % (w + 220)) - 100;
      const cy = 58 + (i % 3) * 38;
      ctx.beginPath();
      ctx.arc(cx, cy, 24, 0, Math.PI * 2);
      ctx.arc(cx + 24, cy - 8, 28, 0, Math.PI * 2);
      ctx.arc(cx + 52, cy, 22, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.save();
    ctx.translate(-state.cameraX, 0);

    // Platforms & ground
    for (const plat of level.platforms) {
      if (plat.isGround) {
        ctx.fillStyle = t.groundBody;
        ctx.fillRect(plat.x, plat.y, plat.w, plat.h);
        ctx.fillStyle = t.groundTop;
        ctx.fillRect(plat.x, plat.y, plat.w, 16);
      } else {
        ctx.fillStyle = t.platform;
        ctx.strokeStyle = t.platformBorder;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(plat.x, plat.y, plat.w, plat.h, 10);
        ctx.fill();
        ctx.stroke();
      }
    }

    // Hazards
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const hz of level.hazards || []) {
      ctx.font = "30px sans-serif";
      ctx.fillText(hz.emoji, hz.x + hz.w / 2, hz.y + hz.h / 2);
    }

    // Moving enemies
    for (const en of state.activeEnemies) {
      ctx.save();
      ctx.translate(en.x + en.w / 2, en.y + en.h / 2);
      if (en.dir > 0) ctx.scale(-1, 1);
      ctx.font = "32px sans-serif";
      ctx.fillText(en.emoji, 0, 0);
      ctx.restore();
    }

    // Decoys (look like orbs, subtly dashed red-orange ring to hint caution)
    for (const dec of level.decoys || []) {
      if (state.dismissedDecoys.has(dec.id)) continue;
      const bob = Math.sin(now / 260 + dec.x) * 5;
      ctx.fillStyle = "rgba(255, 255, 255, 0.88)";
      ctx.strokeStyle = t.accent;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(dec.x, dec.y + bob, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.font = "28px sans-serif";
      ctx.fillText(dec.emoji, dec.x, dec.y + bob + 1);

      ctx.font = "bold 13px Prompt, sans-serif";
      ctx.fillStyle = "#0f172a";
      ctx.fillText(dec.name, dec.x, dec.y + bob + 38);
    }

    // Collectible organisms
    for (const org of level.organisms) {
      if (state.collectedIds.has(org.id)) continue;
      const bob = Math.sin(now / 260 + org.x) * 5;

      ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
      ctx.strokeStyle = t.accent;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(org.x, org.y + bob, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.font = "28px sans-serif";
      ctx.fillText(org.emoji, org.x, org.y + bob + 1);

      ctx.font = "bold 13px Prompt, sans-serif";
      ctx.fillStyle = "#0f172a";
      ctx.fillText(org.name, org.x, org.y + bob + 38);
    }

    // Explorer player
    const p = state.player;
    if (p.invuln <= 0 || Math.floor(now / 100) % 2 === 0) {
      drawExplorer(p);
    }

    ctx.restore();
  }

  function drawExplorer(p) {
    const cx = p.x + p.w / 2;
    ctx.save();
    ctx.translate(cx, p.y);

    const legSwing = p.vx !== 0 && p.onGround ? Math.sin(p.walkPhase) * 5 : 0;
    ctx.fillStyle = "#1e3a8a";
    ctx.fillRect(-10, 34, 7, 14 + legSwing * 0.4);
    ctx.fillRect(3, 34, 7, 14 - legSwing * 0.4);

    ctx.fillStyle = "#16a34a";
    ctx.beginPath();
    ctx.roundRect(-13, 16, 26, 20, 6);
    ctx.fill();

    ctx.fillStyle = "#fde68a";
    ctx.beginPath();
    ctx.arc(0, 10, 12, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#b45309";
    ctx.fillRect(-15, 0, 30, 5);
    ctx.beginPath();
    ctx.roundRect(-10, -8, 20, 9, 4);
    ctx.fill();

    ctx.fillStyle = "#0f172a";
    ctx.beginPath();
    ctx.arc(p.facing * 4, 10, 2.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  // ==================== Bonus Quiz Helper ====================
  function renderBonusQuiz(quiz, boxEl, qEl, optsEl, fbEl, onScoreChange) {
    if (!quiz) return;
    boxEl.classList.remove("hidden");
    qEl.textContent = quiz.question;
    fbEl.classList.add("hidden");
    optsEl.innerHTML = "";

    const shuffled = shuffleArray(quiz.options);
    shuffled.forEach((opt) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "quiz-opt-btn";
      btn.textContent = opt.text;
      btn.addEventListener("click", () => {
        const allBtns = optsEl.querySelectorAll(".quiz-opt-btn");
        allBtns.forEach((b) => (b.disabled = true));
        if (opt.correct) {
          btn.classList.add("correct");
          state.score += 50;
          SFX.success();
          fbEl.textContent = `✅ ถูกต้อง! (+50 คะแนน) ${quiz.explanation}`;
          if (onScoreChange) onScoreChange();
        } else {
          btn.classList.add("wrong");
          SFX.error();
          fbEl.textContent = `💡 ยังไม่ตรงนะ: ${quiz.explanation}`;
        }
        fbEl.classList.remove("hidden");
      });
      optsEl.appendChild(btn);
    });
  }

  // ==================== Sorting Phase (Levels 1-4) ====================
  function openSortingPhase() {
    const level = currentLevel();
    const totalLevels = state.activeLevels.length;

    els.sortLevelBadge.textContent = `ด่าน ${level.id}/${totalLevels}`;
    els.sortTitle.textContent = `เรียงลำดับโซ่อาหาร: ${level.name}`;
    els.sortScore.textContent = state.score;
    els.sortFeedback.classList.add("hidden");
    els.bonusQuizBox.classList.add("hidden");
    els.btnCheckChain.classList.remove("hidden");
    els.btnClearSlots.classList.remove("hidden");
    els.btnNextLevel.classList.add("hidden");

    state.selectedCardId = null;
    state.slotAssignments = new Array(level.organisms.length).fill(null);

    renderSortingBoard();
    showScreen("sorting");
  }

  function renderSortingBoard() {
    const level = currentLevel();
    const assignedSet = new Set(state.slotAssignments.filter(Boolean));
    const poolItems = shuffleArray(level.organisms.filter((o) => !assignedSet.has(o.id)));

    els.cardPool.innerHTML = "";
    if (poolItems.length === 0) {
      const note = document.createElement("div");
      note.style.color = "#64748b";
      note.style.padding = "18px";
      note.textContent = "นำการ์ดไปวางในช่องครบแล้ว กด 'ตรวจคำตอบ' ได้เลย!";
      els.cardPool.appendChild(note);
    } else {
      poolItems.forEach((org) => els.cardPool.appendChild(createOrgCard(org)));
    }

    els.chainSlots.innerHTML = "";

    // Sun energy origin
    const sunDiv = document.createElement("div");
    sunDiv.className = "sun-slot";
    sunDiv.innerHTML = `<span class="sun-icon">☀️</span><span>แสงอาทิตย์</span>`;
    els.chainSlots.appendChild(sunDiv);

    const sunArrow = document.createElement("div");
    sunArrow.className = "chain-arrow";
    sunArrow.textContent = "→";
    els.chainSlots.appendChild(sunArrow);

    const orderedOrgs = level.organisms.slice().sort((a, b) => a.order - b.order);

    orderedOrgs.forEach((expectedOrg, idx) => {
      const slot = document.createElement("div");
      slot.className = "chain-slot";
      slot.dataset.slotIndex = String(idx);

      const roleLabel = document.createElement("div");
      roleLabel.className = "slot-role";
      roleLabel.textContent = `${idx + 1}. ${expectedOrg.role}`;
      slot.appendChild(roleLabel);

      const orgId = state.slotAssignments[idx];
      if (orgId) {
        const org = level.organisms.find((o) => o.id === orgId);
        slot.appendChild(createOrgCard(org, true));
      } else {
        const placeholder = document.createElement("div");
        placeholder.style.color = "#94a3b8";
        placeholder.style.fontSize = "0.84rem";
        placeholder.textContent = "วางที่นี่";
        slot.appendChild(placeholder);
      }

      slot.addEventListener("dragover", (e) => {
        e.preventDefault();
        slot.classList.add("drag-over");
      });
      slot.addEventListener("dragleave", () => slot.classList.remove("drag-over"));
      slot.addEventListener("drop", (e) => {
        e.preventDefault();
        slot.classList.remove("drag-over");
        const droppedId = e.dataTransfer.getData("text/plain");
        if (droppedId) placeCardInSlot(droppedId, idx);
      });

      slot.addEventListener("click", () => {
        if (state.selectedCardId) {
          placeCardInSlot(state.selectedCardId, idx);
        } else if (state.slotAssignments[idx]) {
          state.slotAssignments[idx] = null;
          renderSortingBoard();
        }
      });

      els.chainSlots.appendChild(slot);

      if (idx < orderedOrgs.length - 1) {
        const arrow = document.createElement("div");
        arrow.className = "chain-arrow";
        arrow.textContent = "→";
        els.chainSlots.appendChild(arrow);
      }
    });
  }

  function createOrgCard(org, inSlot = false) {
    const card = document.createElement("div");
    card.className = "org-card" + (state.selectedCardId === org.id ? " selected" : "");
    card.draggable = true;
    card.innerHTML = `<span class="emoji">${org.emoji}</span><span class="name">${org.name}</span>`;

    card.addEventListener("dragstart", (e) => {
      e.dataTransfer.setData("text/plain", org.id);
      state.selectedCardId = org.id;
    });

    if (!inSlot) {
      card.addEventListener("click", (e) => {
        e.stopPropagation();
        state.selectedCardId = state.selectedCardId === org.id ? null : org.id;
        renderSortingBoard();
      });
    }
    return card;
  }

  function placeCardInSlot(orgId, slotIndex) {
    state.slotAssignments = state.slotAssignments.map((id) => (id === orgId ? null : id));
    state.slotAssignments[slotIndex] = orgId;
    state.selectedCardId = null;
    els.sortFeedback.classList.add("hidden");
    renderSortingBoard();
  }

  function checkSortingAnswer() {
    const level = currentLevel();
    if (state.slotAssignments.some((id) => !id)) {
      SFX.error();
      els.sortFeedback.className = "feedback-box error";
      els.sortFeedback.textContent = "⚠️ กรุณาวางสิ่งมีชีวิตให้ครบทุกช่องก่อนตรวจคำตอบครับ";
      els.sortFeedback.classList.remove("hidden");
      return;
    }

    state.totalChecks += 1;
    let allCorrect = true;
    const slotEls = els.chainSlots.querySelectorAll(".chain-slot");

    state.slotAssignments.forEach((orgId, idx) => {
      const org = level.organisms.find((o) => o.id === orgId);
      const isRight = org && org.order === idx;
      slotEls[idx].classList.remove("correct", "wrong");
      slotEls[idx].classList.add(isRight ? "correct" : "wrong");
      if (!isRight) allCorrect = false;
    });

    if (allCorrect) {
      state.correctChecks += 1;
      state.levelsCleared = Math.max(state.levelsCleared, state.levelIndex + 1);
      const levelBonus = 150 + state.hearts * 30;
      state.score += levelBonus;
      els.sortScore.textContent = state.score;
      SFX.success();

      els.sortFeedback.className = "feedback-box success";
      els.sortFeedback.innerHTML = `<strong>🎉 ถูกต้อง! (+${levelBonus} คะแนน)</strong><br>${level.explanation}`;
      els.sortFeedback.classList.remove("hidden");

      renderBonusQuiz(
        level.bonusQuiz,
        els.bonusQuizBox,
        els.quizQuestion,
        els.quizOptions,
        els.quizFeedback,
        () => {
          els.sortScore.textContent = state.score;
        }
      );

      els.btnCheckChain.classList.add("hidden");
      els.btnClearSlots.classList.add("hidden");
      els.btnNextLevel.classList.remove("hidden");
      const isLast = state.levelIndex === state.activeLevels.length - 1;
      els.btnNextLevel.textContent = isLast ? "🏆 ดูสรุปผลคะแนน" : "➡️ ไปด่านถัดไป";
    } else {
      state.score = Math.max(0, state.score - 10);
      els.sortScore.textContent = state.score;
      SFX.error();
      els.sortFeedback.className = "feedback-box error";
      els.sortFeedback.innerHTML = `<strong>❌ ยังไม่ถูกทั้งหมด (-10 คะแนน)</strong><br>คำใบ้: ${level.hint}`;
      els.sortFeedback.classList.remove("hidden");
    }
  }

  // ==================== Food Web Phase (Level 5) ====================
  function openFoodWebPhase() {
    const level = currentLevel();
    state.webSelectedFrom = null;
    state.webUserLinks = [];
    state.webWrongSet = new Set();

    els.webLevelBadge.textContent = `ด่าน ${level.id}/${state.activeLevels.length} • สายใยอาหาร`;
    els.webTitle.textContent = level.name;
    els.webTargetCount.textContent = String(level.webLinks.length);
    els.webFeedback.classList.add("hidden");
    els.webQuizBox.classList.add("hidden");
    els.btnCheckWeb.classList.remove("hidden");
    els.btnClearWeb.classList.remove("hidden");
    els.btnFinishWeb.classList.add("hidden");

    renderFoodWeb();
    showScreen("web");
  }

  function renderFoodWeb() {
    const level = currentLevel();
    els.webLinkCount.textContent = `${state.webUserLinks.length}/${level.webLinks.length}`;

    // Render nodes
    els.webNodesLayer.innerHTML = "";
    level.organisms.forEach((org) => {
      const node = document.createElement("div");
      node.className = "web-node" + (state.webSelectedFrom === org.id ? " selected" : "");
      node.style.left = `${org.webX}%`;
      node.style.top = `${org.webY}%`;
      node.innerHTML = `<span class="emoji">${org.emoji}</span><span class="name">${org.name}</span><span class="role">${org.role}</span>`;

      node.addEventListener("click", () => {
        if (!state.webSelectedFrom) {
          state.webSelectedFrom = org.id;
        } else if (state.webSelectedFrom === org.id) {
          state.webSelectedFrom = null;
        } else {
          const exists = state.webUserLinks.some(
            (l) => l.from === state.webSelectedFrom && l.to === org.id
          );
          if (!exists) {
            state.webUserLinks.push({ from: state.webSelectedFrom, to: org.id });
            SFX.collect();
          }
          state.webSelectedFrom = null;
          state.webWrongSet.clear();
          els.webFeedback.classList.add("hidden");
        }
        renderFoodWeb();
      });

      els.webNodesLayer.appendChild(node);
    });

    // Render SVG arrows
    els.webArrowsLayer.innerHTML = "";
    state.webUserLinks.forEach((link, idx) => {
      const fromOrg = level.organisms.find((o) => o.id === link.from);
      const toOrg = level.organisms.find((o) => o.id === link.to);
      if (!fromOrg || !toOrg) return;

      const x1 = (fromOrg.webX / 100) * 800;
      const y1 = (fromOrg.webY / 100) * 380;
      const x2 = (toOrg.webX / 100) * 800;
      const y2 = (toOrg.webY / 100) * 380;

      // Shorten line endpoints so arrow sits nicely near box edge
      const dx = x2 - x1;
      const dy = y2 - y1;
      const dist = Math.hypot(dx, dy) || 1;
      const padStart = 54;
      const padEnd = 58;
      const sx = x1 + (dx / dist) * padStart;
      const sy = y1 + (dy / dist) * padStart;
      const ex = x2 - (dx / dist) * padEnd;
      const ey = y2 - (dy / dist) * padEnd;

      const key = `${link.from}->${link.to}`;
      const isWrong = state.webWrongSet.has(key);

      const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
      line.setAttribute("x1", String(sx));
      line.setAttribute("y1", String(sy));
      line.setAttribute("x2", String(ex));
      line.setAttribute("y2", String(ey));
      line.setAttribute("stroke", isWrong ? "#dc2626" : "#16a34a");
      line.setAttribute("stroke-width", "4");
      line.setAttribute("marker-end", isWrong ? "url(#arrowhead-wrong)" : "url(#arrowhead)");
      line.classList.add("web-arrow-line");
      line.addEventListener("click", () => {
        state.webUserLinks.splice(idx, 1);
        state.webWrongSet.clear();
        renderFoodWeb();
      });

      els.webArrowsLayer.appendChild(line);
    });
  }

  function checkFoodWebAnswer() {
    const level = currentLevel();
    state.totalChecks += 1;

    const targetKeys = new Set(level.webLinks.map((l) => `${l.from}->${l.to}`));
    const userKeys = new Set(state.webUserLinks.map((l) => `${l.from}->${l.to}`));

    state.webWrongSet.clear();
    let wrongCount = 0;
    userKeys.forEach((k) => {
      if (!targetKeys.has(k)) {
        state.webWrongSet.add(k);
        wrongCount += 1;
      }
    });

    let missingCount = 0;
    targetKeys.forEach((k) => {
      if (!userKeys.has(k)) missingCount += 1;
    });

    renderFoodWeb();

    if (wrongCount === 0 && missingCount === 0) {
      state.correctChecks += 1;
      state.levelsCleared = Math.max(state.levelsCleared, state.levelIndex + 1);
      const bonus = 200 + state.hearts * 30;
      state.score += bonus;
      SFX.win();

      els.webFeedback.className = "feedback-box success";
      els.webFeedback.innerHTML = `<strong>🎉 สุดยอด! เชื่อมสายใยอาหารครบสมบูรณ์ (+${bonus} คะแนน)</strong><br>${level.explanation}`;
      els.webFeedback.classList.remove("hidden");

      renderBonusQuiz(
        level.bonusQuiz,
        els.webQuizBox,
        els.webQuizQuestion,
        els.webQuizOptions,
        els.webQuizFeedback
      );

      els.btnCheckWeb.classList.add("hidden");
      els.btnClearWeb.classList.add("hidden");
      els.btnFinishWeb.classList.remove("hidden");
    } else {
      state.score = Math.max(0, state.score - 10);
      SFX.error();
      els.webFeedback.className = "feedback-box error";
      els.webFeedback.innerHTML = `<strong>❌ ยังไม่ครบหรือมีเส้นไม่ถูกต้อง (-10 คะแนน)</strong> (เส้นสีแดงคือเส้นที่ผิด: ${wrongCount} เส้น, ยังขาดอีก ${missingCount} เส้น)<br>คำใบ้: ${level.hint}`;
      els.webFeedback.classList.remove("hidden");
    }
  }

  // ==================== Summary & Google Sheets Sync ====================
  async function finishGame(completedAll) {
    stopGlobalTimer();
    const totalLevels = state.activeLevels.length;
    const accuracy =
      state.totalChecks > 0 ? Math.round((state.correctChecks / state.totalChecks) * 100) : 0;

    if (completedAll) SFX.win();

    const displayName =
      state.playerInfo.mode === "team" && state.playerInfo.team
        ? `[${state.playerInfo.team}] ${state.playerInfo.name}`
        : state.playerInfo.name;

    els.summaryEmoji.textContent = completedAll ? "🏆" : "💪";
    els.summaryHeading.textContent = completedAll
      ? "ยอดเยี่ยมมาก! ผ่านครบทุกด่านแล้ว"
      : "จบการผจญภัย! ลองใหม่อีกครั้งนะ";
    els.summaryPlayerInfo.textContent = `${displayName} | ชั้น ${state.playerInfo.classroom} | เลขที่ ${state.playerInfo.number}`;
    els.sumScore.textContent = state.score;
    els.sumLevels.textContent = `${state.levelsCleared} / ${totalLevels}`;
    els.sumAccuracy.textContent = `${accuracy}%`;
    els.sumTime.textContent = formatTime(state.elapsedSec);

    showScreen("summary");

    const payload = {
      timestamp: new Date().toISOString(),
      name: displayName,
      classroom: state.playerInfo.classroom,
      number: state.playerInfo.number,
      score: state.score,
      levelsCleared: state.levelsCleared,
      accuracy: `${accuracy}%`,
      durationSec: state.elapsedSec
    };
    state.lastPayload = payload;
    saveLocalScore(payload);
    await syncScoreToGoogleSheets(payload);
  }

  function saveLocalScore(payload) {
    try {
      const list = JSON.parse(localStorage.getItem(STORAGE_SCORES_KEY) || "[]");
      list.push(payload);
      list.sort((a, b) => b.score - a.score);
      localStorage.setItem(STORAGE_SCORES_KEY, JSON.stringify(list.slice(0, 50)));
    } catch (_) {}
  }

  async function syncScoreToGoogleSheets(payload) {
    const url = getScriptUrl();
    if (!url) {
      els.syncStatusBox.textContent =
        "💾 บันทึกคะแนนลงในเครื่องเรียบร้อย (ยังไม่ได้ตั้งค่า Google Sheets URL)";
      els.btnRetrySync.classList.add("hidden");
      return;
    }

    els.syncStatusBox.textContent = "⏳ กำลังส่งคะแนนไปยัง Google Sheets...";
    els.btnRetrySync.classList.add("hidden");

    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(payload)
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      els.syncStatusBox.textContent = "✅ บันทึกคะแนนลง Google Sheets สำเร็จแล้ว!";
    } catch (_) {
      try {
        await fetch(url, {
          method: "POST",
          mode: "no-cors",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify(payload)
        });
        els.syncStatusBox.textContent = "✅ ส่งข้อมูลคะแนนไปยัง Google Sheets เรียบร้อยแล้ว!";
      } catch (_) {
        els.syncStatusBox.textContent =
          "❌ ส่งคะแนนไป Google Sheets ไม่สำเร็จ (บันทึกในเครื่องไว้ให้แล้ว)";
        els.btnRetrySync.classList.remove("hidden");
      }
    }
  }

  async function openLeaderboard() {
    els.leaderboardModal.classList.remove("hidden");
    els.leaderboardBody.innerHTML = '<tr><td colspan="5" class="empty-cell">กำลังโหลด...</td></tr>';

    const url = getScriptUrl();
    if (url) {
      els.leaderboardSourceNote.textContent = "ข้อมูลอันดับจาก Google Sheets";
      try {
        const res = await fetch(`${url}?action=leaderboard`);
        const data = await res.json();
        if (Array.isArray(data.scores)) {
          renderLeaderboardRows(data.scores);
          return;
        }
      } catch (_) {
        els.leaderboardSourceNote.textContent =
          "เชื่อมต่อ Google Sheets ไม่ได้ แสดงคะแนนที่บันทึกในเครื่องแทน";
      }
    } else {
      els.leaderboardSourceNote.textContent = "แสดงคะแนนที่บันทึกในเครื่องเบราว์เซอร์นี้";
    }

    const localList = JSON.parse(localStorage.getItem(STORAGE_SCORES_KEY) || "[]");
    renderLeaderboardRows(localList);
  }

  function renderLeaderboardRows(rows) {
    if (!rows || rows.length === 0) {
      els.leaderboardBody.innerHTML =
        '<tr><td colspan="5" class="empty-cell">ยังไม่มีข้อมูลคะแนน</td></tr>';
      return;
    }
    els.leaderboardBody.innerHTML = "";
    rows.slice(0, 15).forEach((row, i) => {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td>${i + 1}</td>
        <td>${escapeHtml(row.name || "-")}</td>
        <td>${escapeHtml(row.classroom || "-")}</td>
        <td><strong>${Number(row.score || 0)}</strong></td>
        <td>${Number(row.levelsCleared || 0)}/${window.GAME_LEVELS.length}</td>
      `;
      els.leaderboardBody.appendChild(tr);
    });
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  // ==================== Event Bindings ====================
  document.querySelectorAll('input[name="play-mode"]').forEach((radio) => {
    radio.addEventListener("change", () => {
      const isTeam = radio.value === "team" && radio.checked;
      els.teamNameGroup.classList.toggle("hidden", !isTeam);
      els.teamName.required = isTeam;
      els.labelStudentName.innerHTML = isTeam
        ? 'ชื่อตัวแทน / สมาชิกทีม <span class="req">*</span>'
        : 'ชื่อ - นามสกุล <span class="req">*</span>';
    });
  });

  function toggleSound() {
    SFX.enabled = !SFX.enabled;
    updateSoundButtons();
    if (SFX.enabled) SFX.collect();
  }
  els.btnSoundStart.addEventListener("click", toggleSound);
  els.btnSoundHud.addEventListener("click", toggleSound);

  els.playerForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const mode = document.querySelector('input[name="play-mode"]:checked').value;
    state.playerInfo = {
      mode,
      name: els.studentName.value.trim(),
      team: mode === "team" ? els.teamName.value.trim() : "",
      classroom: els.studentClass.value.trim(),
      number: els.studentNo.value.trim()
    };
    state.activeLevels = buildActiveLevels();
    state.score = 0;
    state.levelsCleared = 0;
    state.totalChecks = 0;
    state.correctChecks = 0;
    startGlobalTimer();
    startLevel(0);
  });

  // Keyboard controls
  window.addEventListener("keydown", (e) => {
    if (!screens.adventure.classList.contains("active")) return;
    if (e.code === "ArrowLeft" || e.code === "KeyA") state.keys.left = true;
    if (e.code === "ArrowRight" || e.code === "KeyD") state.keys.right = true;
    if (e.code === "ArrowUp" || e.code === "KeyW" || e.code === "Space") {
      e.preventDefault();
      state.keys.jump = true;
    }
  });

  window.addEventListener("keyup", (e) => {
    if (e.code === "ArrowLeft" || e.code === "KeyA") state.keys.left = false;
    if (e.code === "ArrowRight" || e.code === "KeyD") state.keys.right = false;
    if (e.code === "ArrowUp" || e.code === "KeyW" || e.code === "Space") state.keys.jump = false;
  });

  // Touch / Mouse buttons
  function bindHoldButton(btn, keyName) {
    const down = (e) => {
      e.preventDefault();
      state.keys[keyName] = true;
    };
    const up = (e) => {
      e.preventDefault();
      state.keys[keyName] = false;
    };
    btn.addEventListener("mousedown", down);
    btn.addEventListener("touchstart", down, { passive: false });
    window.addEventListener("mouseup", up);
    window.addEventListener("touchend", up);
  }
  bindHoldButton(els.ctrlLeft, "left");
  bindHoldButton(els.ctrlRight, "right");
  bindHoldButton(els.ctrlJump, "jump");

  // Sorting buttons
  els.btnClearSlots.addEventListener("click", () => {
    const level = currentLevel();
    state.slotAssignments = new Array(level.organisms.length).fill(null);
    state.selectedCardId = null;
    els.sortFeedback.classList.add("hidden");
    renderSortingBoard();
  });
  els.btnCheckChain.addEventListener("click", checkSortingAnswer);
  els.btnNextLevel.addEventListener("click", () => {
    if (state.levelIndex < state.activeLevels.length - 1) {
      startLevel(state.levelIndex + 1);
    } else {
      finishGame(true);
    }
  });

  // Food web buttons
  els.btnClearWeb.addEventListener("click", () => {
    state.webUserLinks = [];
    state.webSelectedFrom = null;
    state.webWrongSet.clear();
    els.webFeedback.classList.add("hidden");
    renderFoodWeb();
  });
  els.btnCheckWeb.addEventListener("click", checkFoodWebAnswer);
  els.btnFinishWeb.addEventListener("click", () => finishGame(true));

  // Summary buttons
  els.btnRetrySync.addEventListener("click", () => {
    if (state.lastPayload) syncScoreToGoogleSheets(state.lastPayload);
  });
  els.btnPlayAgain.addEventListener("click", () => showScreen("start"));

  // Modals
  document.getElementById("btn-open-leaderboard").addEventListener("click", openLeaderboard);
  document.getElementById("btn-summary-leaderboard").addEventListener("click", openLeaderboard);
  document.getElementById("btn-open-settings").addEventListener("click", () => {
    els.inputScriptUrl.value = getScriptUrl();
    els.settingsModal.classList.remove("hidden");
  });
  els.btnSaveSettings.addEventListener("click", () => {
    localStorage.setItem(STORAGE_URL_KEY, els.inputScriptUrl.value.trim());
    updateConnectionPill();
    els.settingsModal.classList.add("hidden");
  });
  document.querySelectorAll(".modal-close").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.getElementById(btn.dataset.close).classList.add("hidden");
    });
  });

  // Init
  updateConnectionPill();
  updateSoundButtons();
})();
