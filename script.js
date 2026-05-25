const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const refs = {
  device: document.getElementById("gameDevice"),
  overlay: document.getElementById("overlay"),
  questBox: document.getElementById("questBox"),
  questTitle: document.getElementById("questTitle"),
  questCopy: document.getElementById("questCopy"),
  hudQuest: document.getElementById("hudQuest"),
  coinText: document.getElementById("coinText"),
  dreamText: document.getElementById("dreamText"),
  photoText: document.getElementById("photoText"),
  xpFill: document.getElementById("xpFill"),
  analog: document.getElementById("analog"),
  knob: document.getElementById("analogKnob"),
  jump: document.getElementById("jumpButton"),
  action: document.getElementById("actionButton"),
  sound: document.getElementById("soundButton"),
  cheat: document.getElementById("cheatButton"),
  toastLayer: document.getElementById("toastLayer"),
  confettiLayer: document.getElementById("confettiLayer"),
  bgm: document.getElementById("bgm"),
  sfxJump: document.getElementById("sfxJump"),
  sfxCoin: document.getElementById("sfxCoin"),
  sfxHit: document.getElementById("sfxHit"),
  sfxSuccess: document.getElementById("sfxSuccess")
};

const W = 960;
const H = 540;
const GROUND_Y = 438;
const LEVELS_PER_MAP = 10;
const GRAVITY = 1920;

const MAPS = [
  {
    id: "spike-city",
    short: "MAP 1",
    name: "Map 1: Kota Kado",
    subtitle: "10 level ulang tahun penuh kado, lilin, platform hilang, dan laser yang suka bercanda.",
    sky: ["#10243f", "#1e6fa0", "#64d2b2", "#2c914d"],
    hillA: "#288e74",
    hillB: "#38a35d",
    platform: "#a64d3f",
    platformTop: "#48bd45",
    accent: "#78e7ff"
  },
  {
    id: "factory-panic",
    short: "MAP 2",
    name: "Map 2: Pabrik Kue Panik",
    subtitle: "10 level dapur kue bergerak, crusher dadakan, dan saw yang lebih agresif.",
    sky: ["#1a1230", "#2b3369", "#9b4d73", "#315748"],
    hillA: "#4f3c7a",
    hillB: "#27695a",
    platform: "#6f4fbc",
    platformTop: "#ffcf37",
    accent: "#f43f5e"
  }
];

const heroImg = new Image();
heroImg.src = "assets/intan-saravina-hero.png";

const PHOTO_TOTAL = 10;
const photoImages = Array.from({ length: PHOTO_TOTAL }, (_, i) => {
  const index = i + 1;
  const srcs = [
    `assets/photos/intan-${String(index).padStart(2, "0")}.jpg`,
    `assets/photos/intan-${String(index).padStart(2, "0")}.png`,
    `assets/photos/intan-${String(index).padStart(2, "0")}.jpeg`,
    `assets/photos/intan-${String(index).padStart(2, "0")}.webp`
  ];
  const img = new Image();
  img.dataset.try = "0";
  img.onload = () => {
    img.dataset.ok = "1";
  };
  img.onerror = () => {
    const next = Number(img.dataset.try) + 1;
    if (next < srcs.length) {
      img.dataset.try = String(next);
      img.src = srcs[next];
    } else {
      img.dataset.ok = "0";
    }
  };
  img.src = srcs[0];
  return img;
});

let platformSeed = 0;

const state = {
  mode: "menu",
  muted: false,
  mapIndex: 0,
  levelNo: 1,
  level: null,
  levelTime: 0,
  runDeaths: 0,
  levelDeaths: 0,
  coins: 0,
  cameraX: 0,
  checkpoint: { x: 72, y: GROUND_Y },
  keys: new Set(),
  input: { x: 0, active: false },
  player: {
    x: 72,
    y: 270,
    w: 44,
    h: 92,
    vx: 0,
    vy: 0,
    onGround: false,
    coyote: 0,
    jumpBuffer: 0,
    facing: 1,
    invincible: 0,
    controlReverse: 0,
    dashReady: true,
    dashing: 0,
    dashCooldown: 0,
    groundType: null,
    trailClock: 0
  },
  nearFinish: false,
  safeMode: false,
  brutalMode: false,
  hazardsPaused: false,
  freezeTime: 0,
  chaser: null,
  previousMode: "play",
  shake: 0,
  flash: 0,
  lastTime: 0,
  toastCooldown: 0,
  particles: [],
  afterimages: [],
  crumble: Object.create(null)
};

window.__gameState = state;

const deathLines = [
  "Jebakannya muncul telat. Kamu tidak salah, levelnya memang jahat.",
  "Satu pixel lagi, tapi pixel itu tidak punya belas kasihan.",
  "Checkpoint menyelamatkan harga diri untuk sementara.",
  "Itu bukan jalan pintas. Itu jebakan dengan percaya diri tinggi.",
  "Level ini dirancang untuk bikin tangan kaku. Lanjut."
];

function init() {
  canvas.width = W;
  canvas.height = H;
  refs.questBox.classList.add("hidden");
  bindControls();
  showMainMenu();
  requestAnimationFrame(loop);
}

function bindControls() {
  refs.sound.addEventListener("click", () => {
    state.muted = !state.muted;
    refs.sound.classList.toggle("muted", state.muted);
    refs.sound.textContent = state.muted ? "OFF" : "SFX";
    refs.bgm.muted = state.muted;
    [refs.sfxJump, refs.sfxCoin, refs.sfxHit, refs.sfxSuccess].forEach((audio) => {
      audio.muted = state.muted;
    });
    if (!state.muted) startAudio();
  });

  refs.cheat.addEventListener("click", openCheatMenu);
  refs.jump.addEventListener("pointerdown", queueJump);
  refs.action.addEventListener("pointerdown", action);

  refs.analog.addEventListener("pointerdown", (event) => {
    refs.analog.setPointerCapture(event.pointerId);
    state.input.active = true;
    moveAnalog(event);
  });
  refs.analog.addEventListener("pointermove", (event) => {
    if (state.input.active) moveAnalog(event);
  });
  refs.analog.addEventListener("pointerup", resetAnalog);
  refs.analog.addEventListener("pointercancel", resetAnalog);

  window.addEventListener("keydown", (event) => {
    if (isTypingField(event.target)) return;
    const key = event.key.toLowerCase();
    if (!["arrowleft", "arrowright", "arrowup", " ", "a", "d", "w", "shift", "k", "r", "c", "enter"].includes(key)) return;
    event.preventDefault();
    state.keys.add(key);
    if (key === " " || key === "arrowup" || key === "w") queueJump();
    if (key === "shift" || key === "k") action();
    if (key === "r" && state.mode === "play") die("Reset ke checkpoint.", true);
    if (key === "c" && state.mode === "play") openCheatMenu();
  });
  window.addEventListener("keyup", (event) => {
    if (isTypingField(event.target)) return;
    state.keys.delete(event.key.toLowerCase());
  });
}

function isTypingField(target) {
  if (!target) return false;
  const tag = target.tagName?.toLowerCase();
  return tag === "input" || tag === "textarea" || target.isContentEditable;
}

function showMainMenu() {
  state.mode = "menu";
  state.level = null;
  state.coins = 0;
  state.nearFinish = false;
  updateHud();
  refs.overlay.className = "overlay show";
  refs.overlay.innerHTML = `
    <article class="menu-card rage-card main-menu-card">
      <span class="badge">Birthday Rage Parkour</span>
      <h1>Selamat Ulang Tahun <span>Intan Saravina</span></h1>
      <p class="orientation-note">A/D atau analog untuk gerak, W/Space untuk lompat, Shift/K atau DASH untuk dash.</p>
      <p>Hadiah ulang tahunnya bukan level yang manis-manis saja: ada kado jebakan, lilin laser, kue finish, dan confetti setiap level selesai.</p>
      <div class="map-grid">
        ${MAPS.map((map, index) => `
          <button class="map-button" type="button" data-map="${index}">
            <strong>${map.name}</strong>
            <span>${map.subtitle}</span>
            <em>10 level</em>
          </button>
        `).join("")}
      </div>
    </article>
  `;
  refs.overlay.querySelectorAll("[data-map]").forEach((button) => {
    button.addEventListener("click", () => {
      startAudio();
      startMap(Number(button.dataset.map));
    });
  });
}

function startMap(mapIndex) {
  state.mapIndex = mapIndex;
  state.runDeaths = 0;
  loadLevel(1);
}

function loadLevel(levelNo) {
  state.levelNo = Math.max(1, Math.min(LEVELS_PER_MAP, levelNo));
  state.level = buildLevel(state.mapIndex, state.levelNo);
  state.mode = "play";
  state.levelTime = 0;
  state.levelDeaths = 0;
  state.coins = 0;
  state.cameraX = 0;
  state.checkpoint = { x: 72, y: GROUND_Y };
  state.nearFinish = false;
  state.safeMode = false;
  state.brutalMode = false;
  state.hazardsPaused = false;
  state.freezeTime = 0;
  state.chaser = null;
  state.shake = 0;
  state.flash = 0;
  state.toastCooldown = 0;
  state.particles = [];
  state.afterimages = [];
  state.crumble = Object.create(null);
  resetPlayer(72, GROUND_Y);
  hideOverlay();
  updateHud();
  toast(`HBD RUN ${currentMap().short} LEVEL ${state.levelNo}/10`);
}

function buildLevel(mapIndex, levelNo) {
  platformSeed = 0;
  const map = MAPS[mapIndex];
  const rnd = makeRandom(9000 + mapIndex * 1000 + levelNo * 97);
  const difficulty = levelNo + mapIndex * 2.4;
  const platforms = [];
  const spikes = [];
  const hiddenSpikes = [];
  const saws = [];
  const lasers = [];
  const crushers = [];
  const bumpers = [];
  const windZones = [];
  const coins = [];
  const fakeCoins = [];
  const banners = [];

  platforms.push(makePlatform(0, GROUND_Y, 520, "start"));

  let x = 560;
  let lastY = GROUND_Y;
  const segments = 8 + levelNo + mapIndex;
  for (let i = 0; i < segments; i += 1) {
    const gap = clamp(118 + difficulty * 8 + rnd() * (72 + difficulty * 6), 135, 310);
    const width = clamp(238 - difficulty * 8 + rnd() * 104, 88, 250);
    const shifts = [-72, -54, -36, 0, 44, 58, 74];
    let y = i % 4 === 0 ? GROUND_Y : clamp(lastY + pickWithRandom(shifts, rnd), 270, GROUND_Y);
    if (Math.abs(y - lastY) > 92) y = lastY + Math.sign(y - lastY) * 86;
    x += gap;

    const type = choosePlatformType(i, levelNo, mapIndex, rnd);
    const platform = makePlatform(x, y, width, type, movingOptions(type, i, levelNo, mapIndex, rnd));
    platforms.push(platform);

    addCoinsForPlatform(coins, fakeCoins, platform, rnd, difficulty);
    addPhotoBanner(banners, platform, i, levelNo, mapIndex);
    addHazardsForPlatform(spikes, hiddenSpikes, saws, lasers, crushers, bumpers, platform, lastY, i, levelNo, mapIndex, rnd);
    if (i % 5 === 2 || (mapIndex === 1 && i % 4 === 1)) addWindZone(windZones, platform, rnd, levelNo);

    x += width;
    lastY = y;
  }

  const finishGap = clamp(165 + difficulty * 9, 190, 315);
  const finishX = x + finishGap;
  platforms.push(makePlatform(finishX, GROUND_Y, 560, "finish"));
  spikes.push({ x: finishX - 116, y: GROUND_Y - 34, w: 76, h: 34, surprise: false });

  const worldW = finishX + 680;
  const finish = { x: finishX + 420, y: GROUND_Y, w: 96, h: 142 };
  return {
    map,
    levelNo,
    difficulty,
    worldW,
    finish,
    coinTarget: coins.length,
    platforms,
    spikes,
    hiddenSpikes,
    saws,
    lasers,
    crushers,
    bumpers,
    windZones,
    coins,
    fakeCoins,
    banners
  };
}

function addPhotoBanner(banners, platform, segmentIndex, levelNo, mapIndex) {
  const shouldPlace = segmentIndex === 1 || segmentIndex === 5 || (segmentIndex > 6 && segmentIndex % 6 === 0);
  if (!shouldPlace) return;
  const photoIndex = ((mapIndex * LEVELS_PER_MAP + levelNo + segmentIndex) % PHOTO_TOTAL) + 1;
  banners.push({
    x: platform.x + Math.min(platform.w - 34, Math.max(34, platform.w * 0.52)),
    y: platform.y,
    index: photoIndex,
    viewed: false,
    checkpointX: Math.max(72, platform.x + 24),
    checkpointY: platform.y
  });
}

function choosePlatformType(i, levelNo, mapIndex, rnd) {
  if (i < 2) return i === 0 ? "stone" : "tiny";
  const pool = ["stone", "tiny", "moving", "blink", "crumble", "conveyorR", "conveyorL"];
  if (levelNo > 3) pool.push("ice", "blink", "crumble");
  if (mapIndex === 1) pool.push("moving", "conveyorL", "crusherFloor");
  return pickWithRandom(pool, rnd);
}

function movingOptions(type, i, levelNo, mapIndex, rnd) {
  if (type === "moving") {
    return rnd() > 0.45
      ? { moveY: 38 + levelNo * 4, speed: 1.45 + rnd() * 0.75, phase: rnd() * 5 }
      : { moveX: 54 + levelNo * 7, speed: 1.35 + rnd() * 0.65, phase: rnd() * 5 };
  }
  if (type === "blink") return { speed: 2.15 + levelNo * 0.17 + mapIndex * 0.35, phase: rnd() * 6 };
  if (type === "conveyorR") return { conveyor: 112 + levelNo * 9 };
  if (type === "conveyorL") return { conveyor: -126 - levelNo * 10 };
  if (type === "crusherFloor") return { moveY: 18 + levelNo * 3, speed: 2.1 + rnd(), phase: rnd() * 4 };
  return {};
}

function addCoinsForPlatform(coins, fakeCoins, platform, rnd, difficulty) {
  const count = platform.w > 150 ? 2 : 1;
  for (let i = 0; i < count; i += 1) {
    if (rnd() < 0.2) continue;
    coins.push({
      x: platform.x + 34 + i * Math.max(42, platform.w / 2),
      y: platform.y - 58 - rnd() * 34,
      r: 14,
      taken: false
    });
  }
  if (rnd() < 0.2 + difficulty * 0.03) {
    fakeCoins.push({
      x: platform.x + platform.w - 34,
      y: platform.y - 68,
      r: 15,
      triggered: false
    });
  }
}

function addHazardsForPlatform(spikes, hiddenSpikes, saws, lasers, crushers, bumpers, platform, lastY, i, levelNo, mapIndex, rnd) {
  if (platform.type !== "start" && platform.type !== "finish" && platform.w > 95 && rnd() < 0.42 + levelNo * 0.035) {
    const w = clamp(38 + rnd() * 58, 36, platform.w - 28);
    spikes.push({ x: platform.x + 20 + rnd() * Math.max(1, platform.w - w - 38), y: platform.y - 32, w, h: 32, surprise: false });
  }

  if (platform.w > 115 && levelNo > 1 && rnd() < 0.2 + levelNo * 0.035) {
    hiddenSpikes.push({
      x: platform.x + 18 + rnd() * Math.max(1, platform.w - 72),
      y: platform.y - 34,
      w: 58,
      h: 34,
      triggerX: platform.x - 72,
      revealed: false
    });
  }

  if (i > 0 && rnd() < 0.52 + levelNo * 0.025) {
    saws.push({
      x: platform.x - 72 - rnd() * 46,
      y: clamp(Math.min(lastY, platform.y) - 48 - rnd() * 44, 210, 388),
      r: 21 + Math.min(7, levelNo),
      axis: rnd() > 0.5 ? "x" : "y",
      amp: 42 + levelNo * 5 + rnd() * 34,
      speed: 1.8 + levelNo * 0.12 + mapIndex * 0.45 + rnd() * 0.8,
      phase: rnd() * 6,
      chase: mapIndex === 1 || levelNo >= 6
    });
  }

  if (i > 1 && i % 3 === 0) {
    lasers.push({
      x: platform.x - 48,
      y: 188 + rnd() * 58,
      w: 18,
      h: 238,
      period: clamp(2.2 - levelNo * 0.08, 1.08, 2.2),
      duty: clamp(0.42 + levelNo * 0.025, 0.42, 0.72),
      phase: rnd() * 2
    });
  }

  if ((mapIndex === 1 || levelNo > 4) && i % 4 === 2) {
    crushers.push({
      x: platform.x + platform.w / 2 - 28,
      y: 86,
      w: 56,
      h: 126 + rnd() * 60,
      restY: 72 + rnd() * 60,
      dropY: platform.y - 112,
      speed: 390 + levelNo * 35,
      triggerX: platform.x - 110,
      active: false,
      returning: false
    });
  }

  if (i % 5 === 1) {
    bumpers.push({
      x: platform.x + platform.w * 0.42,
      y: platform.y - 18,
      w: 64,
      h: 18,
      power: -850 - levelNo * 18,
      usedAt: -10
    });
  }
}

function addWindZone(windZones, platform, rnd, levelNo) {
  windZones.push({
    x: platform.x - 90,
    y: 138 + rnd() * 52,
    w: 280 + levelNo * 12,
    h: 245,
    fx: (rnd() > 0.5 ? 1 : -1) * (175 + levelNo * 18),
    fy: -24 - rnd() * 70
  });
}

function makePlatform(x, y, w, type, options = {}) {
  platformSeed += 1;
  const h = y >= GROUND_Y - 4 ? 150 : 34;
  return { id: `p${platformSeed}`, x, y, w, h, type, phase: 0, speed: 1, ...options };
}

function startAudio() {
  refs.bgm.volume = 0.28;
  refs.bgm.play().catch(() => {});
}

function playSound(name) {
  if (state.muted) return;
  const node = refs[name];
  if (!node) return;
  node.currentTime = 0;
  node.play().catch(() => {});
}

function hideOverlay() {
  refs.overlay.className = "overlay";
  refs.overlay.innerHTML = "";
}

function moveAnalog(event) {
  const rect = refs.analog.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const dx = event.clientX - cx;
  const max = rect.width * 0.34;
  const x = Math.max(-max, Math.min(max, dx));
  state.input.x = x / max;
  refs.knob.style.transform = `translate(calc(-50% + ${x}px), -50%)`;
}

function resetAnalog() {
  state.input.active = false;
  state.input.x = 0;
  refs.knob.style.transform = "translate(-50%, -50%)";
}

function queueJump() {
  if (state.mode !== "play") return;
  state.player.jumpBuffer = 0.14;
}

function action() {
  if (state.mode !== "play") return;
  dash();
}

function dash() {
  const p = state.player;
  if (p.dashCooldown > 0 || (!p.dashReady && !p.onGround)) {
    nudge("Dash belum balik.");
    return;
  }
  p.dashing = 0.18;
  p.dashCooldown = 0.34;
  p.dashReady = false;
  p.vx = p.facing * 805;
  p.vy = Math.min(p.vy, -135);
  p.trailClock = 0;
  state.shake = Math.max(state.shake, 0.12);
  playSound("sfxJump");
  spawnBurst(p.x, p.y - 42, "#78e7ff", 14, 230);
}

function inputX() {
  let x = state.input.x;
  if (state.keys.has("arrowleft") || state.keys.has("a")) x -= 1;
  if (state.keys.has("arrowright") || state.keys.has("d")) x += 1;
  x = Math.max(-1, Math.min(1, x));
  return state.player.controlReverse > 0 ? -x : x;
}

function loop(time) {
  const dt = Math.min(0.033, (time - state.lastTime) / 1000 || 0);
  state.lastTime = time;
  if (state.mode === "play") update(dt);
  draw();
  requestAnimationFrame(loop);
}

function update(dt) {
  state.levelTime += dt;
  state.shake = Math.max(0, state.shake - dt * 1.7);
  state.flash = Math.max(0, state.flash - dt * 2.8);
  state.toastCooldown = Math.max(0, state.toastCooldown - dt);

  updatePlayer(dt);
  updateCrushers(dt);
  updateChaser(dt);
  collectCoins();
  touchPhotoBanners();
  revealHiddenTraps();
  checkHazards();
  checkFinish();
  updateCamera();
  updateParticles(dt);
  updateHud();
}

function updatePlayer(dt) {
  const p = state.player;
  const oldGrounded = p.onGround;
  const oldGroundType = p.groundType;
  if (oldGrounded) p.coyote = 0.12;
  else p.coyote = Math.max(0, p.coyote - dt);

  p.onGround = false;
  p.groundType = null;
  p.jumpBuffer = Math.max(0, p.jumpBuffer - dt);
  p.invincible = Math.max(0, p.invincible - dt);
  p.controlReverse = Math.max(0, p.controlReverse - dt);
  p.dashCooldown = Math.max(0, p.dashCooldown - dt);
  p.dashing = Math.max(0, p.dashing - dt);

  const input = inputX();
  if (Math.abs(input) > 0.08) p.facing = input > 0 ? 1 : -1;

  if (p.jumpBuffer > 0 && (oldGrounded || p.coyote > 0)) {
    p.vy = -690;
    p.coyote = 0;
    p.jumpBuffer = 0;
    playSound("sfxJump");
    spawnDust(p.x, p.y, 16);
  }

  applyWind(dt);

  if (p.dashing <= 0) {
    const slick = oldGrounded && oldGroundType === "ice";
    const target = input * (slick ? 345 : 326);
    const accel = slick ? 4.4 : oldGrounded ? 12.5 : 7.4;
    p.vx += (target - p.vx) * Math.min(1, dt * accel);
  } else {
    p.trailClock -= dt;
    if (p.trailClock <= 0) {
      p.trailClock = 0.035;
      state.afterimages.push({ x: p.x, y: p.y, facing: p.facing, life: 0.22, max: 0.22 });
    }
  }

  p.vy += GRAVITY * dt;
  p.vy = Math.min(p.vy, 1040);

  movePlayer(p.vx * dt, 0);
  movePlayer(0, p.vy * dt);

  if (p.onGround) {
    p.dashReady = true;
    const standing = platformAtFeet();
    if (standing?.source?.conveyor) movePlayer(standing.source.conveyor * dt, 0);
  }

  p.x = Math.max(20, Math.min(state.level.worldW - 28, p.x));
  if (p.y > H + 230) die("Jurang menyetujui keputusanmu.", false);
}

function applyWind(dt) {
  if (state.safeMode) return;
  const rect = playerRect();
  state.level.windZones.forEach((zone) => {
    if (rects(rect, zone)) {
      state.player.vx += zone.fx * dt;
      state.player.vy += zone.fy * dt;
      if (Math.random() < 0.25) spawnParticle(state.player.x, state.player.y - 62, rand(-50, 50), rand(-110, 20), "#b7fff3", 0.42, rand(2, 5));
    }
  });
}

function movePlayer(dx, dy) {
  const p = state.player;
  p.x += dx;
  if (dx !== 0) {
    let hit = firstPlatformHit(playerRect());
    let guard = 0;
    while (hit && guard < 26) {
      if (dx > 0) p.x = hit.x - p.w / 2 - 0.01;
      else p.x = hit.x + hit.w + p.w / 2 + 0.01;
      p.vx = 0;
      hit = firstPlatformHit(playerRect());
      guard += 1;
    }
  }

  p.y += dy;
  if (dy !== 0) {
    let hit = firstPlatformHit(playerRect());
    let guard = 0;
    while (hit && guard < 26) {
      if (dy > 0) {
        p.y = hit.y;
        p.onGround = true;
        p.groundType = hit.source.type;
        p.vy = 0;
        handleLanding(hit.source);
      } else {
        p.y = hit.y + hit.h + p.h + 0.01;
        p.vy = 80;
      }
      hit = firstPlatformHit(playerRect());
      guard += 1;
    }
  }

  state.level.bumpers.forEach((bumper) => {
    if (rects(playerRect(), bumper) && state.levelTime - bumper.usedAt > 0.25 && p.vy >= -60) {
      bumper.usedAt = state.levelTime;
      p.vy = bumper.power;
      p.dashReady = true;
      state.shake = Math.max(state.shake, 0.18);
      playSound("sfxJump");
      spawnBurst(bumper.x + bumper.w / 2, bumper.y, "#ffcf37", 18, 270);
    }
  });
}

function handleLanding(platform) {
  if (platform.type === "crumble" && !state.crumble[platform.id]) {
    state.crumble[platform.id] = state.levelTime;
    nudge("Lantai ini tidak tahan tekanan hidup.");
  }
  if (platform.type === "ice" && Math.random() < 0.05) {
    spawnParticle(state.player.x, state.player.y, rand(-90, 90), rand(-30, 20), "#d8fbff", 0.45, 3);
  }
}

function platformAtFeet() {
  const feet = { x: state.player.x - state.player.w / 2 + 5, y: state.player.y + 2, w: state.player.w - 10, h: 5 };
  return solidPlatforms().find((item) => rects(feet, item));
}

function firstPlatformHit(rect) {
  return solidPlatforms().find((item) => rects(rect, item));
}

function solidPlatforms() {
  const items = state.level.platforms.map((item) => platformRect(item)).filter((item) => item.visible);
  if (state.safeMode) {
    items.push({
      x: 0,
      y: GROUND_Y,
      w: state.level.finish.x + 220,
      h: 150,
      visible: true,
      alpha: 1,
      source: { type: "safeRoad" }
    });
  }
  return items;
}

function platformRect(item) {
  let x = item.x;
  let y = item.y;
  const t = movingTime();
  const speedScale = state.brutalMode ? 1.75 : 1;
  if (item.moveX) x += Math.sin(t * item.speed * speedScale + item.phase) * item.moveX;
  if (item.moveY) y += Math.sin(t * item.speed * speedScale + item.phase) * item.moveY;

  let visible = true;
  let alpha = 1;
  if (item.type === "blink") {
    const wave = Math.sin(t * item.speed * speedScale + item.phase);
    visible = state.safeMode || wave > -0.24;
    alpha = visible ? 0.54 + ((wave + 1) / 2) * 0.46 : 0.13;
  }
  if (item.type === "crumble" && state.crumble[item.id]) {
    const age = state.levelTime - state.crumble[item.id];
    if (!state.safeMode && age > 0.42 && age < 2.15) visible = false;
    if (age >= 2.15) delete state.crumble[item.id];
    alpha = Math.max(0.16, 1 - age / 0.48);
  }

  return { x, y, w: item.w, h: item.h, visible, alpha, source: item };
}

function movingTime() {
  return state.hazardsPaused ? state.freezeTime : state.levelTime;
}

function updateCrushers(dt) {
  if (state.safeMode || state.hazardsPaused) return;
  state.level.crushers.forEach((crusher) => {
    if (!crusher.active && Math.abs(state.player.x - crusher.triggerX) < 190) crusher.active = true;
    if (crusher.active && !crusher.returning) {
      crusher.y += crusher.speed * dt * (state.brutalMode ? 1.55 : 1);
      if (crusher.y >= crusher.dropY) crusher.returning = true;
    } else if (crusher.returning) {
      crusher.y -= crusher.speed * 0.55 * dt;
      if (crusher.y <= crusher.restY) {
        crusher.y = crusher.restY;
        crusher.active = false;
        crusher.returning = false;
      }
    }
  });
}

function updateChaser(dt) {
  if (!state.brutalMode || state.safeMode) return;
  if (!state.chaser) state.chaser = { x: Math.max(0, state.player.x - 720), speed: 185 + state.levelNo * 22 };
  const desired = state.player.x - (620 - state.levelNo * 10);
  state.chaser.x = Math.max(state.chaser.x + state.chaser.speed * dt, desired);
  if (state.chaser.x > state.player.x - 28 && state.player.invincible <= 0) die("Mode brutal sudah sampai di belakangmu.", false);
}

function collectCoins() {
  state.level.coins.forEach((coin) => {
    if (coin.taken) return;
    const d = Math.hypot(state.player.x - coin.x, state.player.y - 48 - coin.y);
    if (d < 42) {
      coin.taken = true;
      state.coins += 1;
      playSound("sfxCoin");
      spawnBurst(coin.x, coin.y, "#ffcf37", 13, 190);
      floatingText(worldToScreenX(coin.x), coin.y, "+1");
    }
  });

  if (state.safeMode) return;
  state.level.fakeCoins.forEach((coin) => {
    if (coin.triggered) return;
    const d = Math.hypot(state.player.x - coin.x, state.player.y - 48 - coin.y);
    if (d < 42) {
      coin.triggered = true;
      state.player.controlReverse = state.brutalMode ? 3.4 : 2.25;
      state.player.vx = -state.player.facing * 470;
      state.player.vy = -390;
      revealNearestHiddenTrap(coin.x);
      state.shake = 0.38;
      state.flash = 0.36;
      playSound("sfxHit");
      spawnBurst(coin.x, coin.y, "#f43f5e", 28, 320);
      toast("Fake coin. Kontrol dibalik.");
    }
  });
}

function touchPhotoBanners() {
  state.level.banners.forEach((banner) => {
    if (banner.viewed) return;
    const nearX = Math.abs(state.player.x - banner.x) < 62;
    const nearY = Math.abs(state.player.y - banner.y) < 126;
    if (!nearX || !nearY) return;
    banner.viewed = true;
    state.checkpoint = { x: banner.checkpointX, y: banner.checkpointY };
    playSound("sfxSuccess");
    spawnBurst(banner.x, banner.y - 94, "#78e7ff", 22, 240);
    floatingText(worldToScreenX(banner.x), banner.y - 132, "PHOTO CP");
    toast(`Banner foto ${banner.index} aktif. Checkpoint baru.`);
  });
}

function revealHiddenTraps() {
  if (state.safeMode) return;
  state.level.hiddenSpikes.forEach((spike) => {
    if (!spike.revealed && state.player.x > spike.triggerX) {
      spike.revealed = true;
      spawnBurst(spike.x + spike.w / 2, spike.y - 8, "#f43f5e", 10, 170);
    }
  });
}

function revealNearestHiddenTrap(x) {
  const trap = state.level.hiddenSpikes.find((spike) => !spike.revealed && Math.abs(spike.x - x) < 260);
  if (trap) trap.revealed = true;
}

function checkHazards() {
  if (state.safeMode || state.player.invincible > 0) return;
  const rect = playerRect();
  if (state.level.spikes.some((spike) => rects(rect, spike))) {
    die("Spike muncul sebagai keputusan buruk.", false);
    return;
  }
  if (state.level.hiddenSpikes.some((spike) => spike.revealed && rects(rect, spike))) {
    die("Spike rahasia. Sangat tidak sopan.", false);
    return;
  }
  for (const saw of state.level.saws) {
    const pos = sawPosition(saw);
    if (circleRect(pos.x, pos.y, saw.r * 0.86, rect)) {
      die("Saw mengejar mimpi dengan terlalu serius.", false);
      return;
    }
  }
  for (const laser of state.level.lasers) {
    if (laserActive(laser) && rects(rect, laser)) {
      die("Laser merah tidak sedang bercanda.", false);
      return;
    }
  }
  for (const crusher of state.level.crushers) {
    if (rects(rect, crusher)) {
      die("Crusher jatuhnya tepat waktu. Sayangnya.", false);
      return;
    }
  }
}

function checkFinish() {
  const finish = finishRect();
  state.nearFinish = rects(playerRect(), { x: finish.x - 70, y: finish.y - 18, w: finish.w + 140, h: finish.h + 36 });
  if (rects(playerRect(), finish)) completeLevel();
}

function finishRect() {
  const finish = state.level.finish;
  return { x: finish.x - finish.w / 2, y: finish.y - finish.h, w: finish.w, h: finish.h };
}

function die(reason, manual) {
  if (!manual && state.player.invincible > 0) return;
  state.runDeaths += 1;
  state.levelDeaths += 1;
  state.shake = 0.52;
  state.flash = 0.45;
  refs.device.classList.remove("is-hit");
  void refs.device.offsetWidth;
  refs.device.classList.add("is-hit");
  playSound("sfxHit");
  spawnBurst(state.player.x, state.player.y - 44, "#f43f5e", 34, 360);
  toast(reason || pick(deathLines));
  resetPlayer(state.checkpoint.x, state.checkpoint.y);
  if (state.brutalMode) state.chaser = { x: Math.max(0, state.player.x - 680), speed: 205 + state.levelNo * 24 };
}

function resetPlayer(x, y) {
  Object.assign(state.player, {
    x,
    y: y - 8,
    vx: 0,
    vy: 0,
    onGround: false,
    coyote: 0,
    jumpBuffer: 0,
    facing: 1,
    invincible: 1.3,
    controlReverse: 0,
    dashReady: true,
    dashing: 0,
    dashCooldown: 0,
    groundType: null,
    trailClock: 0
  });
  state.afterimages = [];
}

function completeLevel() {
  if (state.mode !== "play") return;
  state.mode = "levelClear";
  playSound("sfxSuccess");
  confetti(80);
  const hasNext = state.levelNo < LEVELS_PER_MAP;
  refs.overlay.className = "overlay show";
  refs.overlay.innerHTML = `
    <article class="victory-card rage-card level-clear-card">
      <span class="badge">Birthday Level Clear</span>
      <h2>Lilin ${state.levelNo} <span>Menyala</span></h2>
      <p>Satu lilin ulang tahun berhasil dinyalakan. Death level ini: ${state.levelDeaths}. Total death map: ${state.runDeaths}. Koin/kado yang berhasil dicuri: ${state.coins}/${state.level.coinTarget}.</p>
      <div class="menu-actions">
        ${hasNext ? `<button class="primary-button" id="nextLevel" type="button">Lanjut Level Berikutnya</button>` : `<button class="primary-button" id="finishMap" type="button">Selesaikan Map</button>`}
        <button class="secondary-button" id="retryLevel" type="button">Ulang Level Ini</button>
        <button class="secondary-button danger-button" id="backMenu" type="button">Tidak, Menu Utama</button>
      </div>
    </article>
  `;
  if (hasNext) {
    document.getElementById("nextLevel").addEventListener("click", () => loadLevel(state.levelNo + 1), { once: true });
  } else {
    document.getElementById("finishMap").addEventListener("click", showMapComplete, { once: true });
  }
  document.getElementById("retryLevel").addEventListener("click", () => loadLevel(state.levelNo), { once: true });
  document.getElementById("backMenu").addEventListener("click", showMainMenu, { once: true });
}

function showMapComplete() {
  state.mode = "mapClear";
  confetti(120);
  const nextMap = state.mapIndex === 0 ? 1 : 0;
  refs.overlay.className = "overlay show";
  refs.overlay.innerHTML = `
    <article class="victory-card rage-card">
      <span class="badge">Birthday Map Clear</span>
      <h2>10 Lilin <span>Terkumpul</span></h2>
      <p>Kamu menamatkan ${currentMap().short} dengan ${state.runDeaths} total death. Kue ulang tahun Intan selamat, walau jari pemain mungkin tidak.</p>
      <div class="menu-actions">
        <button class="primary-button" id="otherMap" type="button">Coba ${MAPS[nextMap].short}</button>
        <button class="secondary-button" id="menuDone" type="button">Menu Utama</button>
      </div>
    </article>
  `;
  document.getElementById("otherMap").addEventListener("click", () => startMap(nextMap), { once: true });
  document.getElementById("menuDone").addEventListener("click", showMainMenu, { once: true });
}

function openCheatMenu() {
  if (state.mode === "cheat") return;
  state.previousMode = state.mode === "play" ? "play" : "menu";
  state.mode = "cheat";
  refs.overlay.className = "overlay show";
  refs.overlay.innerHTML = `
    <article class="menu-card rage-card cheat-card">
      <span class="badge">Cheat Code</span>
      <h1>Menu Cheat</h1>
      <p>Ketik kode rahasia lalu tekan Enter.</p>
      <form id="cheatForm" class="cheat-form">
        <input id="cheatInput" name="cheat" type="text" autocomplete="off" placeholder="masukkan kode">
        <button class="primary-button" type="submit">Kirim</button>
      </form>
      <button class="secondary-button" id="closeCheat" type="button">Tutup</button>
    </article>
  `;
  const input = document.getElementById("cheatInput");
  input.focus();
  input.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    applyCheat(input.value.trim().toLowerCase());
  });
  document.getElementById("closeCheat").addEventListener("click", closeCheatMenu, { once: true });
  document.getElementById("cheatForm").addEventListener("submit", (event) => {
    event.preventDefault();
    applyCheat(input.value.trim().toLowerCase());
  });
}

function applyCheat(code) {
  if (!state.level) {
    toast("Mulai map dulu baru cheat bisa bekerja.");
    closeCheatMenu();
    return;
  }
  if (code === "dahlahcapek") {
    state.safeMode = true;
    state.brutalMode = false;
    state.hazardsPaused = true;
    state.freezeTime = state.levelTime;
    state.chaser = null;
    state.player.invincible = 999;
    state.player.controlReverse = 0;
    state.player.dashReady = true;
    closeCheatMenu();
    toast("Mode capek aktif. Jalan lurus ke finish dibuka.");
    spawnBurst(state.player.x, state.player.y - 60, "#78e7ff", 42, 360);
    return;
  }
  if (code === "kurangsusah") {
    state.safeMode = false;
    state.hazardsPaused = false;
    state.brutalMode = true;
    state.chaser = { x: Math.max(0, state.player.x - 650), speed: 235 + state.levelNo * 28 };
    state.level.hiddenSpikes.forEach((spike) => {
      if (Math.abs(spike.x - state.player.x) < 360) spike.revealed = true;
    });
    closeCheatMenu();
    toast("Mode kurang susah aktif. Rintangan mulai ngejar.");
    state.shake = 0.4;
    state.flash = 0.32;
    return;
  }
  toast("Kode tidak dikenal.");
}

function closeCheatMenu() {
  hideOverlay();
  state.mode = state.previousMode === "play" && state.level ? "play" : "menu";
  if (state.mode === "menu" && !state.level) showMainMenu();
}

function updateCamera() {
  const target = state.player.x - W * 0.42;
  state.cameraX += (target - state.cameraX) * 0.13;
  state.cameraX = Math.max(0, Math.min(state.level.worldW - W, state.cameraX));
}

function updateHud() {
  const map = currentMap();
  document.body.dataset.gameMode = state.mode;
  document.body.dataset.map = map.short;
  document.body.dataset.level = state.level ? String(state.levelNo) : "0";
  document.body.dataset.safeMode = state.safeMode ? "true" : "false";
  document.body.dataset.brutalMode = state.brutalMode ? "true" : "false";
  document.body.dataset.photoBanners = state.level ? String(state.level.banners.length) : "0";
  refs.hudQuest.textContent = state.level ? `${map.short} LEVEL ${state.levelNo}/10` : "Pilih Map";
  refs.coinText.textContent = String(state.coins).padStart(2, "0");
  refs.dreamText.textContent = `DEATHS ${String(state.runDeaths).padStart(2, "0")}`;
  refs.photoText.textContent = state.level ? `${map.short} ${state.levelNo}/10` : "2 MAP";
  refs.action.textContent = "DASH";

  if (!state.level) {
    refs.xpFill.style.width = "0%";
    return;
  }
  const progress = clamp(state.player.x / Math.max(1, state.level.finish.x), 0, 1);
  refs.xpFill.style.width = `${Math.round(progress * 100)}%`;
}

function currentMap() {
  return MAPS[state.mapIndex] || MAPS[0];
}

function draw() {
  const shakeX = state.shake > 0 ? rand(-8, 8) * state.shake : 0;
  const shakeY = state.shake > 0 ? rand(-6, 6) * state.shake : 0;
  ctx.save();
  ctx.translate(shakeX, shakeY);
  drawSky();
  if (state.level) drawWorld();
  else drawMenuPreview();
  ctx.restore();

  if (state.flash > 0) {
    ctx.fillStyle = `rgba(255, 55, 82, ${state.flash * 0.28})`;
    ctx.fillRect(0, 0, W, H);
  }
}

function drawSky() {
  const map = currentMap();
  const gradient = ctx.createLinearGradient(0, 0, 0, H);
  map.sky.forEach((color, index) => gradient.addColorStop(index / (map.sky.length - 1), color));
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, W, H);
  drawMoon(map);
  drawCloud(760 - state.cameraX * 0.12, 92, 1);
  drawCloud(260 - state.cameraX * 0.08, 130, 0.72);
  drawCity(0.1, "#173653", 306);
  drawHills(0.18, map.hillA, 360);
  drawHills(0.34, map.hillB, 402);
}

function drawMoon(map) {
  ctx.save();
  ctx.fillStyle = map.accent;
  ctx.beginPath();
  ctx.arc(790, 78, 38, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(16, 36, 63, 0.45)";
  ctx.beginPath();
  ctx.arc(804, 68, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawCity(rate, color, base) {
  ctx.fillStyle = color;
  const offset = state.cameraX * rate % 180;
  for (let x = -180; x < W + 180; x += 90) {
    const sx = x - offset;
    const h = 54 + Math.abs((x / 90) % 4) * 16;
    ctx.fillRect(sx, base - h, 56, h);
    ctx.fillRect(sx + 62, base - h * 0.72, 32, h * 0.72);
  }
}

function drawHills(rate, color, base) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let x = -120; x <= W + 160; x += 160) {
    const sx = x - (state.cameraX * rate % 160);
    ctx.quadraticCurveTo(sx + 80, base - 100, sx + 160, base);
  }
  ctx.lineTo(W, H);
  ctx.closePath();
  ctx.fill();
}

function drawCloud(x, y, scale) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = "rgba(255,255,255,0.86)";
  circle(-34, 10, 24);
  circle(-8, -2, 32);
  circle(24, 8, 25);
  ctx.fillRect(-52, 8, 100, 22);
  ctx.restore();
}

function drawMenuPreview() {
  ctx.save();
  drawBirthdayBackdrop(0);
  ctx.fillStyle = "rgba(255, 242, 200, 0.16)";
  for (let i = 0; i < 12; i += 1) {
    const x = 90 + i * 86;
    const y = GROUND_Y - (i % 3) * 38;
    roundRect(ctx, x, y, 62, 18, 6, true);
  }
  drawSpikes({ x: 525, y: GROUND_Y - 34, w: 140, h: 34 });
  drawCake(760, GROUND_Y + 2, 1.1, "HBD");
  ctx.restore();
}

function drawWorld() {
  ctx.save();
  ctx.translate(-state.cameraX, 0);
  drawBirthdayBackdrop(state.cameraX);
  drawWindZones();
  if (state.safeMode) drawSafeRoad();
  state.level.platforms.forEach(drawPlatform);
  drawBumpers();
  state.level.spikes.forEach(drawSpikes);
  state.level.hiddenSpikes.forEach(drawHiddenSpike);
  state.level.lasers.forEach(drawLaser);
  state.level.crushers.forEach(drawCrusher);
  state.level.saws.forEach(drawSaw);
  state.level.fakeCoins.forEach(drawFakeCoin);
  state.level.coins.forEach(drawCoin);
  state.level.banners.forEach(drawPhotoBanner);
  drawFinish();
  drawChaser();
  drawAfterimages();
  drawParticles();
  drawPlayer();
  ctx.restore();
}

function drawBirthdayBackdrop(cameraX) {
  const drift = cameraX * 0.18;
  for (let i = 0; i < 12; i += 1) {
    const x = 180 + i * 520 - drift % 520;
    const y = 84 + (i % 3) * 38 + Math.sin(state.levelTime * 1.8 + i) * 7;
    drawBalloon(x, y, i % 2 === 0 ? "#ffcf37" : "#f43f5e");
  }
  for (let i = 0; i < 10; i += 1) {
    const x = 330 + i * 690;
    drawGift(x, GROUND_Y - 18, i % 2 === 0 ? "#3157b7" : "#48bd45");
  }
}

function drawBalloon(x, y, color) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, 18, 24, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.45)";
  ctx.beginPath();
  ctx.ellipse(x - 7, y - 8, 5, 8, -0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.62)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, y + 24);
  ctx.quadraticCurveTo(x + 8, y + 46, x - 3, y + 68);
  ctx.stroke();
  ctx.restore();
}

function drawGift(x, y, color) {
  ctx.save();
  ctx.fillStyle = "rgba(0,0,0,0.2)";
  ctx.beginPath();
  ctx.ellipse(x + 18, y + 19, 34, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = color;
  roundRect(ctx, x - 20, y - 24, 40, 38, 6, true);
  ctx.fillStyle = "#ffcf37";
  ctx.fillRect(x - 4, y - 24, 8, 38);
  ctx.fillRect(x - 20, y - 8, 40, 8);
  ctx.fillStyle = "#fff2c8";
  ctx.beginPath();
  ctx.ellipse(x - 7, y - 28, 12, 7, -0.35, 0, Math.PI * 2);
  ctx.ellipse(x + 7, y - 28, 12, 7, 0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawCake(x, y, scale, label) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = "rgba(0,0,0,0.22)";
  ctx.beginPath();
  ctx.ellipse(0, 7, 72, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#fff2c8";
  roundRect(ctx, -62, -62, 124, 62, 12, true);
  ctx.fillStyle = "#f43f5e";
  roundRect(ctx, -62, -62, 124, 18, 10, true);
  ctx.fillStyle = "#ffcf37";
  for (let i = -36; i <= 36; i += 24) {
    roundRect(ctx, i - 4, -86, 8, 25, 3, true);
    ctx.fillStyle = "#fffdf0";
    ctx.beginPath();
    ctx.moveTo(i, -99);
    ctx.quadraticCurveTo(i + 8, -88, i, -80);
    ctx.quadraticCurveTo(i - 8, -88, i, -99);
    ctx.fill();
    ctx.fillStyle = "#ffcf37";
  }
  ctx.fillStyle = "#351e11";
  ctx.font = "900 18px system-ui";
  ctx.textAlign = "center";
  ctx.fillText(label, 0, -26);
  ctx.restore();
}

function drawWindZones() {
  if (state.safeMode) return;
  state.level.windZones.forEach((zone) => {
    const pulse = 0.15 + Math.sin(movingTime() * 4 + zone.x) * 0.05;
    ctx.fillStyle = `rgba(183, 255, 243, ${pulse})`;
    roundRect(ctx, zone.x, zone.y, zone.w, zone.h, 10, true);
    ctx.fillStyle = "rgba(255,255,255,0.45)";
    for (let x = zone.x + 28; x < zone.x + zone.w; x += 54) {
      arrow(x, zone.y + zone.h / 2 + Math.sin(movingTime() * 5 + x) * 32, zone.fx > 0 ? 1 : -1);
    }
  });
}

function drawSafeRoad() {
  ctx.fillStyle = "rgba(120, 231, 255, 0.34)";
  roundRect(ctx, 0, GROUND_Y - 10, state.level.finish.x + 240, 30, 10, true);
  ctx.fillStyle = "#d8fbff";
  ctx.font = "900 18px system-ui";
  ctx.textAlign = "center";
  ctx.fillText("CHEAT ROAD", state.player.x + 120, GROUND_Y - 34);
}

function drawPlatform(item) {
  const rect = platformRect(item);
  ctx.save();
  ctx.globalAlpha = rect.alpha;
  const colors = platformColors(item.type);
  ctx.fillStyle = colors.body;
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, item.type === "tiny" ? 5 : 8, true);
  ctx.fillStyle = colors.top;
  roundRect(ctx, rect.x, rect.y - 5, rect.w, 12, 6, true);
  if (item.type === "blink") {
    ctx.strokeStyle = "#78e7ff";
    ctx.lineWidth = 4;
    ctx.strokeRect(rect.x + 3, rect.y + 3, rect.w - 6, rect.h - 6);
  }
  if (item.type === "crumble") {
    ctx.strokeStyle = "#3a2113";
    ctx.lineWidth = 3;
    for (let x = rect.x + 18; x < rect.x + rect.w - 10; x += 32) line(x, rect.y + 5, x - 10, rect.y + rect.h - 4);
  }
  if (item.type === "conveyorR" || item.type === "conveyorL") {
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    for (let x = rect.x + 20; x < rect.x + rect.w - 10; x += 34) arrow(x, rect.y + 16, item.conveyor > 0 ? 1 : -1, 0.52);
  }
  if (item.type === "ice") {
    ctx.fillStyle = "rgba(255,255,255,0.44)";
    for (let x = rect.x + 12; x < rect.x + rect.w - 20; x += 44) roundRect(ctx, x, rect.y + 10, 28, 5, 3, true);
  }
  ctx.restore();
}

function platformColors(type) {
  const map = currentMap();
  if (type === "start") return { body: "#89543d", top: "#4fcb62" };
  if (type === "finish") return { body: "#6d3d91", top: "#ffcf37" };
  if (type === "ice") return { body: "#75d7f0", top: "#d8fbff" };
  if (type === "blink") return { body: "#3157b7", top: "#78e7ff" };
  if (type === "crumble") return { body: "#9c6b42", top: "#f0b35d" };
  if (type === "conveyorR" || type === "conveyorL") return { body: "#303846", top: "#ffcf37" };
  if (type === "moving" || type === "crusherFloor") return { body: "#6f4fbc", top: "#c6b7ff" };
  if (type === "safeRoad") return { body: "#78e7ff", top: "#d8fbff" };
  return { body: map.platform, top: map.platformTop };
}

function drawBumpers() {
  state.level.bumpers.forEach((bumper) => {
    const glow = state.levelTime - bumper.usedAt < 0.18 ? 1 : 0;
    ctx.fillStyle = glow ? "#fff2c8" : "#ffcf37";
    roundRect(ctx, bumper.x, bumper.y, bumper.w, bumper.h, 9, true);
    ctx.fillStyle = "#f43f5e";
    roundRect(ctx, bumper.x + 8, bumper.y + 5, bumper.w - 16, 6, 3, true);
  });
}

function drawSpikes(spike) {
  ctx.fillStyle = "#3a2113";
  ctx.fillRect(spike.x, spike.y + spike.h - 6, spike.w, 6);
  const count = Math.max(2, Math.floor(spike.w / 22));
  const step = spike.w / count;
  for (let i = 0; i < count; i += 1) {
    ctx.fillStyle = i % 2 ? "#f43f5e" : "#ffcf37";
    ctx.beginPath();
    ctx.moveTo(spike.x + i * step, spike.y + spike.h);
    ctx.lineTo(spike.x + i * step + step / 2, spike.y);
    ctx.lineTo(spike.x + (i + 1) * step, spike.y + spike.h);
    ctx.closePath();
    ctx.fill();
  }
}

function drawHiddenSpike(spike) {
  if (!spike.revealed) return;
  drawSpikes(spike);
}

function drawSaw(saw) {
  const pos = sawPosition(saw);
  ctx.save();
  ctx.translate(pos.x, pos.y);
  ctx.rotate(movingTime() * 7 * (state.brutalMode ? 1.8 : 1));
  ctx.fillStyle = "#252b35";
  for (let i = 0; i < 12; i += 1) {
    ctx.rotate(Math.PI / 6);
    ctx.beginPath();
    ctx.moveTo(0, -saw.r - 8);
    ctx.lineTo(8, -saw.r + 4);
    ctx.lineTo(-8, -saw.r + 4);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = state.brutalMode && saw.chase ? "#ffd2dc" : "#d9e5ee";
  circle(0, 0, saw.r);
  ctx.fillStyle = "#f43f5e";
  circle(0, 0, 7);
  ctx.restore();
}

function sawPosition(saw) {
  const t = movingTime();
  const speedScale = state.brutalMode ? 1.65 : 1;
  let x = saw.x;
  let y = saw.y;
  if (saw.axis === "x") x += Math.sin(t * saw.speed * speedScale + saw.phase) * saw.amp;
  if (saw.axis === "y") y += Math.sin(t * saw.speed * speedScale + saw.phase) * saw.amp;
  if (state.brutalMode && saw.chase && Math.abs(state.player.x - saw.x) < 620) {
    x += clamp(state.player.x - saw.x, -180, 180) * 0.42;
    y += clamp((state.player.y - 54) - saw.y, -130, 130) * 0.22;
  }
  return { x, y };
}

function drawLaser(laser) {
  const active = laserActive(laser);
  const warmup = laserWarmup(laser);
  ctx.fillStyle = active ? "rgba(244, 63, 94, 0.28)" : warmup ? "rgba(255, 207, 55, 0.22)" : "rgba(255,255,255,0.08)";
  roundRect(ctx, laser.x - 18, laser.y, laser.w + 36, laser.h, 8, true);
  ctx.fillStyle = active ? "#f43f5e" : warmup ? "#ffcf37" : "rgba(255,255,255,0.22)";
  roundRect(ctx, laser.x, laser.y, laser.w, laser.h, 6, true);
  ctx.fillStyle = "#351e11";
  roundRect(ctx, laser.x - 18, laser.y - 18, laser.w + 36, 18, 6, true);
  roundRect(ctx, laser.x - 18, laser.y + laser.h, laser.w + 36, 18, 6, true);
}

function laserActive(laser) {
  if (state.safeMode || state.hazardsPaused) return false;
  const speedScale = state.brutalMode ? 1.5 : 1;
  const phase = ((state.levelTime * speedScale + laser.phase) % laser.period) / laser.period;
  return phase < laser.duty;
}

function laserWarmup(laser) {
  const speedScale = state.brutalMode ? 1.5 : 1;
  const phase = ((state.levelTime * speedScale + laser.phase) % laser.period) / laser.period;
  return phase > laser.duty && phase < laser.duty + 0.16;
}

function drawCrusher(crusher) {
  ctx.fillStyle = "#351e11";
  roundRect(ctx, crusher.x - 12, 0, crusher.w + 24, 28, 8, true);
  ctx.fillStyle = state.brutalMode ? "#f43f5e" : "#6f4fbc";
  roundRect(ctx, crusher.x, crusher.y, crusher.w, crusher.h, 8, true);
  ctx.fillStyle = "#ffcf37";
  for (let x = crusher.x + 10; x < crusher.x + crusher.w - 8; x += 18) {
    ctx.beginPath();
    ctx.moveTo(x, crusher.y + crusher.h);
    ctx.lineTo(x + 8, crusher.y + crusher.h + 16);
    ctx.lineTo(x + 16, crusher.y + crusher.h);
    ctx.closePath();
    ctx.fill();
  }
}

function drawCoin(coin) {
  if (coin.taken) return;
  const bob = Math.sin(state.levelTime * 5 + coin.x) * 5;
  ctx.fillStyle = "#b8750d";
  circle(coin.x, coin.y + bob, coin.r + 3);
  ctx.fillStyle = "#ffcf37";
  circle(coin.x, coin.y + bob, coin.r);
  ctx.strokeStyle = "#fff2a3";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(coin.x, coin.y + bob, coin.r - 6, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "#351e11";
  ctx.font = "900 12px system-ui";
  ctx.textAlign = "center";
  ctx.fillText("HBD", coin.x, coin.y + bob + 4);
}

function drawFakeCoin(coin) {
  if (coin.triggered || state.safeMode) return;
  const bob = Math.sin(state.levelTime * 6 + coin.x) * 7;
  ctx.save();
  ctx.translate(coin.x, coin.y + bob);
  ctx.rotate(Math.sin(state.levelTime * 8 + coin.x) * 0.18);
  ctx.fillStyle = "#7f1d1d";
  circle(0, 0, coin.r + 4);
  ctx.fillStyle = "#ffcf37";
  circle(0, 0, coin.r);
  ctx.fillStyle = "#f43f5e";
  ctx.font = "900 18px system-ui";
  ctx.textAlign = "center";
  ctx.fillText("?", 0, 7);
  ctx.restore();
}

function drawPhotoBanner(banner) {
  const img = photoImages[banner.index - 1];
  const glow = banner.viewed ? 0.55 + Math.sin(state.levelTime * 5 + banner.x) * 0.18 : 0.14;
  ctx.save();
  ctx.fillStyle = "#5f3926";
  ctx.fillRect(banner.x - 7, banner.y - 124, 14, 124);
  ctx.fillStyle = banner.viewed ? "#78e7ff" : "#ffcf37";
  circle(banner.x, banner.y - 128, 12);
  ctx.fillStyle = `rgba(120, 231, 255, ${glow})`;
  circle(banner.x + 52, banner.y - 96, 62);
  ctx.fillStyle = "#351e11";
  roundRect(ctx, banner.x + 10, banner.y - 154, 106, 88, 8, true);
  ctx.fillStyle = banner.viewed ? "#d8fbff" : "#fff2c8";
  roundRect(ctx, banner.x + 17, banner.y - 147, 92, 74, 6, true);
  if (img?.dataset.ok === "1") {
    drawCoverImage(img, banner.x + 17, banner.y - 147, 92, 74, 6);
  } else {
    ctx.fillStyle = banner.viewed ? "#78e7ff" : "#ffcf37";
    roundRect(ctx, banner.x + 17, banner.y - 147, 92, 74, 6, true);
    ctx.fillStyle = "#351e11";
    ctx.font = "900 13px system-ui";
    ctx.textAlign = "center";
    ctx.fillText("FOTO", banner.x + 63, banner.y - 119);
    ctx.fillText(String(banner.index).padStart(2, "0"), banner.x + 63, banner.y - 98);
  }
  ctx.fillStyle = "#fffdf0";
  ctx.font = "900 13px system-ui";
  ctx.textAlign = "center";
  ctx.fillText(banner.viewed ? "CHECKPOINT" : "PHOTO", banner.x + 63, banner.y - 164);
  ctx.restore();
}

function drawCoverImage(img, x, y, w, h, radius) {
  const ratio = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const sw = w / ratio;
  const sh = h / ratio;
  const sx = (img.naturalWidth - sw) / 2;
  const sy = (img.naturalHeight - sh) / 2;
  ctx.save();
  roundRect(ctx, x, y, w, h, radius, false);
  ctx.clip();
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
  ctx.restore();
}

function drawFinish() {
  const finish = state.level.finish;
  const pulse = Math.sin(state.levelTime * 5) * 0.08 + 1;
  ctx.save();
  ctx.translate(finish.x, finish.y);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = state.nearFinish ? "rgba(120, 231, 255, 0.36)" : "rgba(244, 63, 94, 0.2)";
  circle(0, -76, 96);
  drawCake(0, -22, 0.82, "HBD INTAN");
  ctx.fillStyle = state.safeMode ? "#48bd45" : "#6d3d91";
  roundRect(ctx, -50, -144, 100, 54, 9, true);
  ctx.fillStyle = "#fff2c8";
  ctx.font = "900 14px system-ui";
  ctx.textAlign = "center";
  ctx.fillText("FINISH", 0, -120);
  ctx.fillText(`LILIN ${state.levelNo}`, 0, -101);
  ctx.fillStyle = "#5f3926";
  ctx.fillRect(-8, -58, 16, 58);
  ctx.restore();
}

function drawChaser() {
  if (!state.brutalMode || !state.chaser || state.safeMode) return;
  const x = state.chaser.x;
  ctx.fillStyle = "rgba(244, 63, 94, 0.35)";
  ctx.fillRect(x - 28, 0, 56, H);
  ctx.fillStyle = "#f43f5e";
  ctx.fillRect(x - 12, 0, 24, H);
  ctx.fillStyle = "#fff2c8";
  ctx.font = "900 16px system-ui";
  ctx.textAlign = "center";
  ctx.save();
  ctx.translate(x, 132);
  ctx.rotate(-Math.PI / 2);
  ctx.fillText("MODE BRUTAL", 0, 0);
  ctx.restore();
}

function drawAfterimages() {
  state.afterimages.forEach((ghost) => {
    const alpha = ghost.life / ghost.max;
    ctx.save();
    ctx.globalAlpha = alpha * 0.38;
    ctx.translate(ghost.x, ghost.y);
    if (ghost.facing < 0) ctx.scale(-1, 1);
    ctx.fillStyle = "#78e7ff";
    roundRect(ctx, -25, -92, 50, 92, 16, true);
    ctx.restore();
  });
}

function drawPlayer() {
  const p = state.player;
  ctx.save();
  ctx.globalAlpha = p.invincible > 0 && Math.floor(state.levelTime * 15) % 2 === 0 ? 0.52 : 1;
  ctx.translate(p.x, p.y);
  if (p.facing < 0) ctx.scale(-1, 1);
  const bob = p.onGround && Math.abs(p.vx) > 30 ? Math.sin(state.levelTime * 16) * 4 : 0;
  ctx.fillStyle = "rgba(0,0,0,0.24)";
  ctx.beginPath();
  ctx.ellipse(0, 4, 28, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  if (p.dashing > 0) {
    ctx.fillStyle = "rgba(120, 231, 255, 0.45)";
    roundRect(ctx, -47, -88 + bob, 94, 80, 20, true);
  }
  if (heroImg.complete && heroImg.naturalWidth > 0) {
    ctx.drawImage(heroImg, -42, -124 + bob, 84, 126);
  } else {
    ctx.fillStyle = "#fff2c8";
    roundRect(ctx, -22, -86 + bob, 44, 86, 12, true);
  }
  if (p.controlReverse > 0) {
    ctx.fillStyle = "#f43f5e";
    ctx.font = "900 18px system-ui";
    ctx.textAlign = "center";
    ctx.fillText("REVERSE", 0, -132);
  }
  ctx.restore();
}

function updateParticles(dt) {
  state.particles = state.particles.filter((particle) => {
    particle.life -= dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vy += 520 * dt;
    return particle.life > 0;
  });
  state.afterimages = state.afterimages.filter((ghost) => {
    ghost.life -= dt;
    return ghost.life > 0;
  });
}

function drawParticles() {
  state.particles.forEach((particle) => {
    const alpha = Math.max(0, particle.life / particle.max);
    ctx.fillStyle = colorWithAlpha(particle.color, alpha);
    circle(particle.x, particle.y, particle.size * alpha);
  });
}

function spawnDust(x, y, amount) {
  for (let i = 0; i < amount; i += 1) {
    spawnParticle(x + rand(-20, 20), y - 8, rand(-120, 120), rand(-90, -20), "#fff2c8", 0.42, rand(2, 5));
  }
}

function spawnBurst(x, y, color, amount, power) {
  for (let i = 0; i < amount; i += 1) {
    const angle = rand(0, Math.PI * 2);
    const speed = rand(power * 0.25, power);
    spawnParticle(x, y, Math.cos(angle) * speed, Math.sin(angle) * speed, color, rand(0.35, 0.72), rand(2, 6));
  }
}

function spawnParticle(x, y, vx, vy, color, life, size) {
  state.particles.push({ x, y, vx, vy, color, life, max: life, size });
}

function playerRect() {
  const p = state.player;
  return { x: p.x - p.w / 2, y: p.y - p.h, w: p.w, h: p.h };
}

function rects(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function circleRect(cx, cy, r, rect) {
  const x = Math.max(rect.x, Math.min(cx, rect.x + rect.w));
  const y = Math.max(rect.y, Math.min(cy, rect.y + rect.h));
  return Math.hypot(cx - x, cy - y) < r;
}

function worldToScreenX(x) {
  return x - state.cameraX;
}

function colorWithAlpha(color, alpha) {
  const hex = color.replace("#", "");
  const value = parseInt(hex, 16);
  const r = (value >> 16) & 255;
  const g = (value >> 8) & 255;
  const b = value & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function circle(x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function line(x1, y1, x2, y2) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function arrow(x, y, dir, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(dir * scale, scale);
  ctx.beginPath();
  ctx.moveTo(-18, -8);
  ctx.lineTo(4, -8);
  ctx.lineTo(4, -16);
  ctx.lineTo(22, 0);
  ctx.lineTo(4, 16);
  ctx.lineTo(4, 8);
  ctx.lineTo(-18, 8);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function roundRect(context, x, y, w, h, r, fill) {
  const radius = Math.min(r, w / 2, h / 2);
  context.beginPath();
  context.moveTo(x + radius, y);
  context.arcTo(x + w, y, x + w, y + h, radius);
  context.arcTo(x + w, y + h, x, y + h, radius);
  context.arcTo(x, y + h, x, y, radius);
  context.arcTo(x, y, x + w, y, radius);
  context.closePath();
  if (fill) context.fill();
}

function rand(min, max) {
  return Math.random() * (max - min) + min;
}

function pick(items) {
  return items[Math.floor(Math.random() * items.length)];
}

function pickWithRandom(items, rnd) {
  return items[Math.floor(rnd() * items.length)];
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function makeRandom(seed) {
  return function random() {
    seed |= 0;
    seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function toast(text) {
  const node = document.createElement("div");
  node.className = "toast";
  node.textContent = text;
  refs.toastLayer.appendChild(node);
  setTimeout(() => node.remove(), 1320);
}

function nudge(text) {
  if (state.toastCooldown > 0) return;
  state.toastCooldown = 0.7;
  toast(text);
}

function floatingText(x, y, text) {
  const node = document.createElement("span");
  node.className = "float-text";
  node.textContent = text;
  node.style.left = `${x}px`;
  node.style.top = `${y}px`;
  refs.toastLayer.appendChild(node);
  setTimeout(() => node.remove(), 820);
}

function confetti(amount) {
  const colors = ["#ffcf37", "#f58b3b", "#48bd45", "#78e7ff", "#fff2c8", "#f43f5e"];
  for (let i = 0; i < amount; i += 1) {
    const node = document.createElement("span");
    node.className = "confetti";
    node.style.setProperty("--x", `${rand(0, 100)}%`);
    node.style.setProperty("--w", `${rand(6, 13)}px`);
    node.style.setProperty("--h", `${rand(8, 18)}px`);
    node.style.setProperty("--c", pick(colors));
    node.style.setProperty("--r", `${rand(0, 360)}deg`);
    node.style.setProperty("--d", `${rand(1.7, 3.2)}s`);
    node.style.setProperty("--drift", `${rand(-90, 90)}px`);
    refs.confettiLayer.appendChild(node);
    setTimeout(() => node.remove(), 3400);
  }
}

init();
