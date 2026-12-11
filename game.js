(function () {
  "use strict";

  const STORAGE_URL_KEY = "foodchain_sheets_url";
  const STORAGE_SCORES_KEY = "foodchain_local_scores";

  // ==================== State ====================
  const state = {
    playerInfo: { name: "", classroom: "", number: "" },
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
    collectedIds: new Set(),
    cameraX: 0,
    transitioning: false,

    // Sorting state
    selectedCardId: null,
    slotAssignments: []
  };

  // ==================== DOM References ====================
  const screens = {
    start: document.getElementById("start-screen"),
    adventure: document.getElementById("adventure-screen"),
    sorting: document.getElementById("sorting-screen"),
    summary: document.getElementById("summary-screen")
  };

  const els = {
    playerForm: document.getElementById("player-form"),
    studentName: document.getElementById("student-name"),
    studentClass: document.getElementById("student-class"),
    studentNo: document.getElementById("student-no"),
    connectionPill: document.getElementById("sheets-connection-pill"),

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
        "🟡 โหมดบันทึกคะแนนในเครื่อง (ยังไม่ได้ตั้งค่า Google Sheets URL — กดปุ่ม '⚙️ ตั้งค่า Sheets' เพื่อเชื่อมต่อ)";
    }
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

  let toastTimer = null;
  function showToast(msg) {
    els.adventureToast.textContent = msg;
    els.adventureToast.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.adventureToast.classList.add("hidden");
    }, 1800);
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
    const level = window.GAME_LEVELS[index];
    state.hearts = window.GAME_CONFIG.MAX_HEARTS || 3;
    state.collectedIds = new Set();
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
    const level = window.GAME_LEVELS[state.levelIndex];
    const totalLevels = window.GAME_LEVELS.length;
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

  function gameLoop(now) {
    const dt = Math.min(0.05, (now - state.lastFrameTime) / 1000);
    state.lastFrameTime = now;

    updatePhysics(dt, now);
    renderAdventure(now);

    if (screens.adventure.classList.contains("active")) {
      state.animFrameId = requestAnimationFrame(gameLoop);
    }
  }

  function updatePhysics(dt) {
    const level = window.GAME_LEVELS[state.levelIndex];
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
    }

    const prevBottom = p.y + p.h;
    p.vy += gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;

    // World bounds
    if (p.x < 10) p.x = 10;
    if (p.x + p.w > level.worldWidth - 10) p.x = level.worldWidth - 10 - p.w;

    // One-way platform & ground collisions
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

    // Camera follow
    const targetCamX = p.x + p.w / 2 - els.canvas.width / 2;
    state.cameraX = Math.max(0, Math.min(level.worldWidth - els.canvas.width, targetCamX));

    // Check hazards
    if (p.invuln <= 0) {
      for (const hz of level.hazards) {
        const hit =
          p.x + 6 < hz.x + hz.w - 4 &&
          p.x + p.w - 6 > hz.x + 4 &&
          p.y + 6 < hz.y + hz.h &&
          p.y + p.h > hz.y + 4;
        if (hit) {
          state.hearts -= 1;
          p.invuln = 1.4;
          p.vy = -340;
          updateAdventureHud();
          showToast(`โอ๊ะ! ชน${hz.label} (-1 หัวใจ)`);
          if (state.hearts <= 0) {
            cancelAnimationFrame(state.animFrameId);
            finishGame(false);
            return;
          }
          break;
        }
      }
    }

    // Check collectibles
    if (!state.transitioning) {
      for (const org of level.organisms) {
        if (state.collectedIds.has(org.id)) continue;
        const cx = p.x + p.w / 2;
        const cy = p.y + p.h / 2;
        const dist = Math.hypot(cx - org.x, cy - org.y);
        if (dist < 42) {
          state.collectedIds.add(org.id);
          state.score += 50;
          updateAdventureHud();
          showToast(`เก็บ ${org.emoji} ${org.name} ได้แล้ว! (+50 คะแนน)`);

          if (state.collectedIds.size === level.organisms.length) {
            state.transitioning = true;
            showToast("🎉 เก็บครบแล้ว! กำลังเข้าสู่ด่านเรียงโซ่อาหาร...");
            setTimeout(() => {
              cancelAnimationFrame(state.animFrameId);
              openSortingPhase();
            }, 950);
          }
        }
      }
    }
  }

  function renderAdventure(now) {
    const level = window.GAME_LEVELS[state.levelIndex];
    const w = els.canvas.width;
    const h = els.canvas.height;
    const t = level.theme;

    // Sky gradient
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, t.skyTop);
    grad.addColorStop(1, t.skyBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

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
    for (const hz of level.hazards) {
      ctx.font = "30px sans-serif";
      ctx.fillText(hz.emoji, hz.x + hz.w / 2, hz.y + hz.h / 2);
    }

    // Collectible organisms
    for (const org of level.organisms) {
      if (state.collectedIds.has(org.id)) continue;
      const bob = Math.sin(now / 260 + org.x) * 5;

      // Glow circle
      ctx.fillStyle = "rgba(255, 255, 255, 0.88)";
      ctx.strokeStyle = t.accent;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(org.x, org.y + bob, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.font = "28px sans-serif";
      ctx.fillText(org.emoji, org.x, org.y + bob + 1);

      // Name tag
      ctx.font = "bold 13px Prompt, sans-serif";
      ctx.fillStyle = "#0f172a";
      ctx.fillText(org.name, org.x, org.y + bob + 38);
    }

    // Player character (Explorer)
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

    // Legs
    const legSwing = p.vx !== 0 && p.onGround ? Math.sin(p.walkPhase) * 5 : 0;
    ctx.fillStyle = "#1e3a8a";
    ctx.fillRect(-10, 34, 7, 14 + legSwing * 0.4);
    ctx.fillRect(3, 34, 7, 14 - legSwing * 0.4);

    // Body (shirt)
    ctx.fillStyle = "#16a34a";
    ctx.beginPath();
    ctx.roundRect(-13, 16, 26, 20, 6);
    ctx.fill();

    // Head
    ctx.fillStyle = "#fde68a";
    ctx.beginPath();
    ctx.arc(0, 10, 12, 0, Math.PI * 2);
    ctx.fill();

    // Explorer hat
    ctx.fillStyle = "#b45309";
    ctx.fillRect(-15, 0, 30, 5);
    ctx.beginPath();
    ctx.roundRect(-10, -8, 20, 9, 4);
    ctx.fill();

    // Eye
    ctx.fillStyle = "#0f172a";
    ctx.beginPath();
    ctx.arc(p.facing * 4, 10, 2.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  // ==================== Sorting Phase ====================
  function openSortingPhase() {
    const level = window.GAME_LEVELS[state.levelIndex];
    const totalLevels = window.GAME_LEVELS.length;

    els.sortLevelBadge.textContent = `ด่าน ${level.id}/${totalLevels}`;
    els.sortTitle.textContent = `เรียงลำดับโซ่อาหาร: ${level.name}`;
    els.sortScore.textContent = state.score;
    els.sortFeedback.classList.add("hidden");
    els.btnCheckChain.classList.remove("hidden");
    els.btnClearSlots.classList.remove("hidden");
    els.btnNextLevel.classList.add("hidden");

    state.selectedCardId = null;
    state.slotAssignments = new Array(level.organisms.length).fill(null);

    renderSortingBoard();
    showScreen("sorting");
  }

  function renderSortingBoard() {
    const level = window.GAME_LEVELS[state.levelIndex];
    const assignedSet = new Set(state.slotAssignments.filter(Boolean));
    const poolItems = shuffleArray(level.organisms.filter((o) => !assignedSet.has(o.id)));

    // Render pool
    els.cardPool.innerHTML = "";
    if (poolItems.length === 0) {
      const note = document.createElement("div");
      note.style.color = "#64748b";
      note.style.padding = "18px";
      note.textContent = "นำการ์ดไปวางในช่องครบแล้ว กด 'ตรวจคำตอบ' ได้เลย!";
      els.cardPool.appendChild(note);
    } else {
      poolItems.forEach((org) => {
        const card = createOrgCard(org);
        els.cardPool.appendChild(card);
      });
    }

    // Render slots
    els.chainSlots.innerHTML = "";
    level.organisms.forEach((_, idx) => {
      const slot = document.createElement("div");
      slot.className = "chain-slot";
      slot.dataset.slotIndex = String(idx);

      const roleLabel = document.createElement("div");
      roleLabel.className = "slot-role";
      roleLabel.textContent = idx === 0 ? "1. ผู้ผลิต" : `${idx + 1}. ผู้บริโภคลำดับที่ ${idx}`;
      slot.appendChild(roleLabel);

      const orgId = state.slotAssignments[idx];
      if (orgId) {
        const org = level.organisms.find((o) => o.id === orgId);
        const card = createOrgCard(org, true);
        slot.appendChild(card);
      } else {
        const placeholder = document.createElement("div");
        placeholder.style.color = "#94a3b8";
        placeholder.style.fontSize = "0.85rem";
        placeholder.textContent = "วางที่นี่";
        slot.appendChild(placeholder);
      }

      // Drag & Drop handlers
      slot.addEventListener("dragover", (e) => {
        e.preventDefault();
        slot.classList.add("drag-over");
      });
      slot.addEventListener("dragleave", () => {
        slot.classList.remove("drag-over");
      });
      slot.addEventListener("drop", (e) => {
        e.preventDefault();
        slot.classList.remove("drag-over");
        const droppedId = e.dataTransfer.getData("text/plain");
        if (droppedId) {
          placeCardInSlot(droppedId, idx);
        }
      });

      // Click-to-place or click-to-remove
      slot.addEventListener("click", () => {
        if (state.selectedCardId) {
          placeCardInSlot(state.selectedCardId, idx);
        } else if (state.slotAssignments[idx]) {
          state.slotAssignments[idx] = null;
          renderSortingBoard();
        }
      });

      els.chainSlots.appendChild(slot);

      if (idx < level.organisms.length - 1) {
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
    // Remove from any previous slot
    state.slotAssignments = state.slotAssignments.map((id) => (id === orgId ? null : id));
    state.slotAssignments[slotIndex] = orgId;
    state.selectedCardId = null;
    els.sortFeedback.classList.add("hidden");
    renderSortingBoard();
  }

  function checkSortingAnswer() {
    const level = window.GAME_LEVELS[state.levelIndex];
    if (state.slotAssignments.some((id) => !id)) {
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

      els.sortFeedback.className = "feedback-box success";
      els.sortFeedback.innerHTML = `<strong>🎉 ถูกต้อง! (+${levelBonus} คะแนน)</strong><br>${level.explanation}`;
      els.sortFeedback.classList.remove("hidden");

      els.btnCheckChain.classList.add("hidden");
      els.btnClearSlots.classList.add("hidden");
      els.btnNextLevel.classList.remove("hidden");

      const isLast = state.levelIndex === window.GAME_LEVELS.length - 1;
      els.btnNextLevel.textContent = isLast ? "🏆 ดูสรุปผลคะแนน" : "➡️ ไปด่านถัดไป";
    } else {
      state.score = Math.max(0, state.score - 10);
      els.sortScore.textContent = state.score;
      els.sortFeedback.className = "feedback-box error";
      els.sortFeedback.innerHTML = `<strong>❌ ยังไม่ถูกทั้งหมด (-10 คะแนน)</strong><br>คำใบ้: ${level.hint}`;
      els.sortFeedback.classList.remove("hidden");
    }
  }

  // ==================== Summary & Google Sheets Sync ====================
  async function finishGame(completedAll) {
    stopGlobalTimer();
    const totalLevels = window.GAME_LEVELS.length;
    const accuracy =
      state.totalChecks > 0 ? Math.round((state.correctChecks / state.totalChecks) * 100) : 0;

    els.summaryEmoji.textContent = completedAll ? "🏆" : "💪";
    els.summaryHeading.textContent = completedAll
      ? "ยอดเยี่ยมมาก! ผ่านครบทุกด่านแล้ว"
      : "จบการผจญภัย! ลองใหม่อีกครั้งนะ";
    els.summaryPlayerInfo.textContent = `${state.playerInfo.name} | ชั้น ${state.playerInfo.classroom} | เลขที่ ${state.playerInfo.number}`;
    els.sumScore.textContent = state.score;
    els.sumLevels.textContent = `${state.levelsCleared} / ${totalLevels}`;
    els.sumAccuracy.textContent = `${accuracy}%`;
    els.sumTime.textContent = formatTime(state.elapsedSec);

    showScreen("summary");

    const payload = {
      timestamp: new Date().toISOString(),
      name: state.playerInfo.name,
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
    } catch (_) {
      // ignore storage errors
    }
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
    } catch (err) {
      // Fallback for GAS CORS redirect quirk
      try {
        await fetch(url, {
          method: "POST",
          mode: "no-cors",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify(payload)
        });
        els.syncStatusBox.textContent = "✅ ส่งข้อมูลคะแนนไปยัง Google Sheets เรียบร้อยแล้ว!";
      } catch (err2) {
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
  els.playerForm.addEventListener("submit", (e) => {
    e.preventDefault();
    state.playerInfo = {
      name: els.studentName.value.trim(),
      classroom: els.studentClass.value.trim(),
      number: els.studentNo.value.trim()
    };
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
    const level = window.GAME_LEVELS[state.levelIndex];
    state.slotAssignments = new Array(level.organisms.length).fill(null);
    state.selectedCardId = null;
    els.sortFeedback.classList.add("hidden");
    renderSortingBoard();
  });

  els.btnCheckChain.addEventListener("click", checkSortingAnswer);

  els.btnNextLevel.addEventListener("click", () => {
    if (state.levelIndex < window.GAME_LEVELS.length - 1) {
      startLevel(state.levelIndex + 1);
    } else {
      finishGame(true);
    }
  });

  els.btnRetrySync.addEventListener("click", () => {
    if (state.lastPayload) syncScoreToGoogleSheets(state.lastPayload);
  });

  els.btnPlayAgain.addEventListener("click", () => {
    showScreen("start");
  });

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
})();
