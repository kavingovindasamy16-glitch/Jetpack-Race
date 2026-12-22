"use strict";

/**
 * Jetpack Race — Core Setup
 * Initializes the HTML5 Canvas, game screen, 5 planned levels, and game loop.
 * Gameplay mechanics are intentionally deferred.
 */

const CONFIG = Object.freeze({
  TITLE: "JETPACK RACE",
  SUBTITLE: "2D HTML5 Canvas — Futuristic Racing Arena",
  LOGICAL_WIDTH: 960,
  LOGICAL_HEIGHT: 540,
  MAX_DELTA_TIME: 0.05,
  GROUND_Y: 448,
  ARENA_TOP_Y: 64,
  START_X: 84,
  FINISH_X: 868,
});

/**
 * Metadata for the 5 planned playable levels.
 */
const PLANNED_LEVELS = Object.freeze([
  { id: 1, name: "Level 1: Launchpad Canyon", status: "Planned" },
  { id: 2, name: "Level 2: Skybridge Run", status: "Planned" },
  { id: 3, name: "Level 3: Neon Refinery", status: "Planned" },
  { id: 4, name: "Level 4: Storm Spire", status: "Planned" },
  { id: 5, name: "Level 5: Orbital Gauntlet", status: "Planned" },
]);

/**
 * Synthesizes futuristic game audio (music, jetpack, SFX) via Web Audio API.
 */
class SoundManager {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.musicTimer = null;
    this.noteIndex = 0;
    this.jetpackOsc = null;
    this.jetpackGain = null;
    this.isJetpackOn = false;

    const unlock = () => {
      this.init();
      window.removeEventListener("keydown", unlock);
      window.removeEventListener("pointerdown", unlock);
    };
    window.addEventListener("keydown", unlock);
    window.addEventListener("pointerdown", unlock);
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") this.ctx.resume();
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();
    this.setupJetpackSound();
    this.startMusic();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.jetpackGain && this.ctx) {
      this.jetpackGain.gain.setTargetAtTime(
        this.muted || !this.isJetpackOn ? 0 : 0.045,
        this.ctx.currentTime,
        0.04
      );
    }
  }

  setupJetpackSound() {
    if (!this.ctx) return;
    this.jetpackOsc = this.ctx.createOscillator();
    this.jetpackGain = this.ctx.createGain();
    this.jetpackOsc.type = "sawtooth";
    this.jetpackOsc.frequency.value = 95;
    this.jetpackGain.gain.value = 0;
    this.jetpackOsc.connect(this.jetpackGain);
    this.jetpackGain.connect(this.ctx.destination);
    this.jetpackOsc.start();
  }

  setJetpackActive(active) {
    this.isJetpackOn = active;
    if (!this.ctx || !this.jetpackGain) return;
    const target = active && !this.muted ? 0.045 : 0;
    this.jetpackGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.05);
  }

  startMusic() {
    if (this.musicTimer) return;
    const notes = [220, 261.63, 329.63, 392, 329.63, 261.63, 246.94, 293.66];
    this.musicTimer = setInterval(() => {
      if (!this.ctx || this.muted || this.ctx.state !== "running") return;
      const freq = notes[this.noteIndex % notes.length];
      this.noteIndex++;
      this.playTone(freq, 0.22, "triangle", 0.025);
    }, 280);
  }

  playTone(freq, duration, type = "sine", volume = 0.08, endFreq = null) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, endFreq),
        now + duration
      );
    }
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  playCheckpoint() {
    this.playTone(523.25, 0.1, "sine", 0.09);
    setTimeout(() => this.playTone(659.25, 0.1, "sine", 0.09), 55);
    setTimeout(() => this.playTone(783.99, 0.18, "sine", 0.09), 110);
  }

  playFuelRefill() {
    this.playTone(440, 0.2, "triangle", 0.09, 880);
  }

  playCrash() {
    this.playTone(170, 0.26, "sawtooth", 0.12, 42);
  }

  playVictory() {
    this.playTone(523.25, 0.14, "triangle", 0.1);
    setTimeout(() => this.playTone(659.25, 0.14, "triangle", 0.1), 100);
    setTimeout(() => this.playTone(783.99, 0.14, "triangle", 0.1), 200);
    setTimeout(() => this.playTone(1046.5, 0.3, "triangle", 0.11), 300);
  }
}

/**
 * Tracks keyboard input for jetpack flight controls.
 */
class InputHandler {
  constructor() {
    this.keys = new Set();
    window.addEventListener("keydown", (e) => {
      if (
        ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(
          e.code
        )
      ) {
        e.preventDefault();
      }
      this.keys.add(e.code);
    });
    window.addEventListener("keyup", (e) => {
      this.keys.delete(e.code);
    });
  }

  get left() {
    return this.keys.has("ArrowLeft") || this.keys.has("KeyA");
  }

  get right() {
    return this.keys.has("ArrowRight") || this.keys.has("KeyD");
  }

  get up() {
    return (
      this.keys.has("ArrowUp") ||
      this.keys.has("KeyW") ||
      this.keys.has("Space")
    );
  }
}

/**
 * Represents the 2D jetpack racing player positioned at the starting point.
 */
class Player {
  constructor(x, groundY) {
    this.baseX = x;
    this.baseY = groundY - 26;
    this.x = this.baseX;
    this.y = this.baseY;
    this.vx = 0;
    this.vy = 0;
    this.tilt = 0;
    this.flameScale = 0.4;

    // Physics tuning
    this.halfW = 16;
    this.halfH = 26;
    this.gravity = 620;
    this.thrust = 1280;
    this.moveAccel = 950;
    this.maxVx = 280;
    this.maxVy = 380;

    // Fuel system
    this.maxFuel = 100;
    this.fuel = this.maxFuel;
    this.fuelBurnRate = 28;
  }

  update(dt, elapsedTime, input, solids = []) {
    // Horizontal movement with smooth acceleration & damping
    if (input.left && !input.right) {
      this.vx -= this.moveAccel * dt;
    } else if (input.right && !input.left) {
      this.vx += this.moveAccel * dt;
    } else {
      this.vx *= Math.pow(0.08, dt);
      if (Math.abs(this.vx) < 2) this.vx = 0;
    }
    this.vx = Math.max(-this.maxVx, Math.min(this.maxVx, this.vx));

    // Vertical movement: gravity + jetpack thrust (requires fuel)
    this.vy += this.gravity * dt;
    const isThrusting = input.up && this.fuel > 0;
    if (isThrusting) {
      this.vy -= this.thrust * dt;
      this.fuel = Math.max(0, this.fuel - this.fuelBurnRate * dt);
      this.flameScale = 1.0 + Math.abs(Math.sin(elapsedTime * 22)) * 0.55;
    } else if (this.fuel > 0) {
      this.flameScale = 0.25 + Math.abs(Math.sin(elapsedTime * 10)) * 0.15;
    } else {
      this.flameScale = 0;
    }
    this.vy = Math.max(-this.maxVy, Math.min(this.maxVy, this.vy));

    // Integrate X and resolve horizontal solid collisions
    this.x += this.vx * dt;
    for (const s of solids) {
      if (
        this.x + this.halfW > s.x &&
        this.x - this.halfW < s.x + s.width &&
        this.y + this.halfH > s.y &&
        this.y - this.halfH < s.y + s.height
      ) {
        if (this.vx > 0) {
          this.x = s.x - this.halfW;
        } else if (this.vx < 0) {
          this.x = s.x + s.width + this.halfW;
        }
        this.vx = 0;
      }
    }

    // Integrate Y and resolve vertical solid collisions
    this.y += this.vy * dt;
    for (const s of solids) {
      if (
        this.x + this.halfW > s.x &&
        this.x - this.halfW < s.x + s.width &&
        this.y + this.halfH > s.y &&
        this.y - this.halfH < s.y + s.height
      ) {
        if (this.vy > 0) {
          this.y = s.y - this.halfH;
        } else if (this.vy < 0) {
          this.y = s.y + s.height + this.halfH;
        }
        this.vy = 0;
      }
    }

    // Smooth tilt based on horizontal velocity
    const targetTilt = (this.vx / this.maxVx) * 0.22;
    this.tilt += (targetTilt - this.tilt) * Math.min(1, dt * 10);

    // Screen & arena boundary limits
    const minX = 24;
    const maxX = CONFIG.LOGICAL_WIDTH - 24;
    const minY = CONFIG.ARENA_TOP_Y + 28;
    const maxY = CONFIG.GROUND_Y - this.halfH;

    if (this.x < minX) {
      this.x = minX;
      this.vx = 0;
    } else if (this.x > maxX) {
      this.x = maxX;
      this.vx = 0;
    }

    if (this.y < minY) {
      this.y = minY;
      if (this.vy < 0) this.vy = 0;
    } else if (this.y > maxY) {
      this.y = maxY;
      if (this.vy > 0) this.vy = 0;
    }
  }

  draw(ctx) {
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.tilt);

    // Jetpack thruster flame (animated, hidden when fuel is empty)
    if (this.flameScale > 0) {
      const flameH = 18 * this.flameScale;
      ctx.fillStyle = "#f97316";
      ctx.beginPath();
      ctx.moveTo(-17, 10);
      ctx.lineTo(-12, 10 + flameH);
      ctx.lineTo(-7, 10);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = "#fde047";
      ctx.beginPath();
      ctx.moveTo(-15, 10);
      ctx.lineTo(-12, 10 + flameH * 0.6);
      ctx.lineTo(-9, 10);
      ctx.closePath();
      ctx.fill();
    }

    // Jetpack unit
    ctx.fillStyle = "#475569";
    ctx.strokeStyle = "#94a3b8";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-18, -10, 11, 22, 3);
    ctx.fill();
    ctx.stroke();

    // Jetpack nozzle
    ctx.fillStyle = "#334155";
    ctx.fillRect(-16, 10, 7, 4);

    // Racing suit torso
    ctx.fillStyle = "#1e293b";
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-7, -12, 16, 24, 5);
    ctx.fill();
    ctx.stroke();

    // Legs (angled for flight)
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-2, 12);
    ctx.lineTo(-6, 24);
    ctx.moveTo(4, 12);
    ctx.lineTo(2, 23);
    ctx.stroke();

    // Helmet
    ctx.fillStyle = "#f8fafc";
    ctx.beginPath();
    ctx.arc(2, -20, 10, 0, Math.PI * 2);
    ctx.fill();

    // Glowing visor
    ctx.fillStyle = "#22d3ee";
    ctx.beginPath();
    ctx.roundRect(3, -24, 9, 7, 3);
    ctx.fill();

    // Neon chest accent
    ctx.fillStyle = "#38bdf8";
    ctx.fillRect(-2, -6, 6, 3);

    ctx.restore();
  }
}

/**
 * Represents a fuel refill station in the arena.
 */
class FuelRefillPoint {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.radius = 16;
    this.cooldown = 0;
    this.respawnTime = 5;
  }

  update(dt, player) {
    if (this.cooldown > 0) {
      this.cooldown = Math.max(0, this.cooldown - dt);
      return;
    }

    const dist = Math.hypot(player.x - this.x, player.y - this.y);
    if (dist < this.radius + 18 && player.fuel < player.maxFuel) {
      player.fuel = Math.min(player.maxFuel, player.fuel + 50);
      this.cooldown = this.respawnTime;
    }
  }

  draw(ctx, elapsedTime) {
    ctx.save();
    const bob = Math.sin(elapsedTime * 3 + this.x) * 3;
    const drawY = this.y + bob;

    if (this.cooldown > 0) {
      // Recharging indicator
      ctx.strokeStyle = "rgba(16, 185, 129, 0.35)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(this.x, drawY, this.radius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = "rgba(148, 163, 184, 0.6)";
      ctx.font = "10px monospace";
      ctx.textAlign = "center";
      ctx.fillText(`${Math.ceil(this.cooldown)}s`, this.x, drawY + 3);
    } else {
      // Active glowing fuel cell
      const pulse = 0.7 + 0.3 * Math.sin(elapsedTime * 4);
      ctx.fillStyle = `rgba(16, 185, 129, ${(0.2 * pulse).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(this.x, drawY, this.radius + 6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#10b981";
      ctx.strokeStyle = "#6ee7b7";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(this.x - 10, drawY - 13, 20, 26, 4);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#064e3b";
      ctx.font = "bold 11px monospace";
      ctx.textAlign = "center";
      ctx.fillText("F", this.x, drawY + 4);
    }
    ctx.restore();
  }
}

/**
 * Represents a racing checkpoint gate along the track.
 */
class Checkpoint {
  constructor(id, x, minY = CONFIG.ARENA_TOP_Y + 30, maxY = CONFIG.GROUND_Y - 12) {
    this.id = id;
    this.x = x;
    this.minY = minY;
    this.maxY = maxY;
    this.completed = false;
    this.active = false;
  }

  checkPass(player) {
    if (!this.active || this.completed) return false;
    if (
      Math.abs(player.x - this.x) < 22 &&
      player.y >= this.minY &&
      player.y <= this.maxY
    ) {
      this.completed = true;
      this.active = false;
      return true;
    }
    return false;
  }

  draw(ctx, elapsedTime) {
    ctx.save();
    const topY = this.minY;
    const bottomY = this.maxY;

    if (this.completed) {
      // Completed checkpoint: emerald green
      ctx.strokeStyle = "rgba(16, 185, 129, 0.75)";
      ctx.lineWidth = 3;
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(this.x, topY);
      ctx.lineTo(this.x, bottomY);
      ctx.stroke();

      ctx.fillStyle = "#10b981";
      ctx.font = "bold 11px monospace";
      ctx.textAlign = "center";
      ctx.fillText(`✓ CP${this.id}`, this.x, topY - 8);
    } else if (this.active) {
      // Active checkpoint: pulsing amber/gold
      const pulse = 0.65 + 0.35 * Math.sin(elapsedTime * 5);
      ctx.strokeStyle = `rgba(251, 191, 36, ${pulse.toFixed(2)})`;
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(this.x, topY);
      ctx.lineTo(this.x, bottomY);
      ctx.stroke();

      ctx.fillStyle = "#fbbf24";
      ctx.font = "bold 11px monospace";
      ctx.textAlign = "center";
      ctx.fillText(`▶ CP${this.id}`, this.x, topY - 8);
    } else {
      // Upcoming checkpoint: subtle slate
      ctx.strokeStyle = "rgba(148, 163, 184, 0.25)";
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 8]);
      ctx.beginPath();
      ctx.moveTo(this.x, topY);
      ctx.lineTo(this.x, bottomY);
      ctx.stroke();

      ctx.fillStyle = "rgba(148, 163, 184, 0.5)";
      ctx.font = "11px monospace";
      ctx.textAlign = "center";
      ctx.fillText(`CP${this.id}`, this.x, topY - 8);
    }

    ctx.restore();
  }
}

/**
 * Represents a dangerous laser barrier, rotating barrier, or timed hazard.
 */
class Hazard {
  constructor(
    x,
    y,
    width,
    height,
    moveAxis = null,
    moveRange = 0,
    moveSpeed = 0,
    options = {}
  ) {
    this.baseX = x;
    this.baseY = y;
    this.x = x;
    this.y = y;
    this.width = width;
    this.height = height;
    this.moveAxis = moveAxis;
    this.moveRange = moveRange;
    this.moveSpeed = moveSpeed;

    // Rotating barrier options
    this.isRotating = Boolean(options.isRotating);
    this.rotSpeed = options.rotSpeed || 0;
    this.angle = options.angle || 0;

    // Timed laser pattern options
    this.cyclePeriod = options.cyclePeriod || 0;
    this.activeDuration = options.activeDuration || 0;
    this.phaseOffset = options.phaseOffset || 0;
    this.isActiveNow = true;
    this.isWarningNow = false;
  }

  update(elapsedTime) {
    if (this.moveAxis && this.moveRange !== 0) {
      const offset = Math.sin(elapsedTime * this.moveSpeed) * this.moveRange;
      if (this.moveAxis === "y") {
        this.y = this.baseY + offset;
      } else if (this.moveAxis === "x") {
        this.x = this.baseX + offset;
      }
    }

    if (this.isRotating) {
      this.angle = elapsedTime * this.rotSpeed;
    }

    if (this.cyclePeriod > 0) {
      const t = (elapsedTime + this.phaseOffset) % this.cyclePeriod;
      const warnStart = Math.max(0, this.cyclePeriod - this.activeDuration - 0.75);
      if (t >= this.cyclePeriod - this.activeDuration) {
        this.isActiveNow = true;
        this.isWarningNow = false;
      } else if (t >= warnStart) {
        this.isActiveNow = false;
        this.isWarningNow = true;
      } else {
        this.isActiveNow = false;
        this.isWarningNow = false;
      }
    } else {
      this.isActiveNow = true;
      this.isWarningNow = false;
    }
  }

  checkHit(player) {
    if (!this.isActiveNow) return false;

    if (this.isRotating) {
      const cx = this.x + this.width / 2;
      const cy = this.y + this.height / 2;
      const dx = player.x - cx;
      const dy = player.y - cy;
      const cos = Math.cos(-this.angle);
      const sin = Math.sin(-this.angle);
      const localX = dx * cos - dy * sin;
      const localY = dx * sin + dy * cos;
      return (
        Math.abs(localX) < this.width / 2 + player.halfW * 0.75 &&
        Math.abs(localY) < this.height / 2 + player.halfH * 0.75
      );
    }

    return (
      player.x + player.halfW > this.x &&
      player.x - player.halfW < this.x + this.width &&
      player.y + player.halfH > this.y &&
      player.y - player.halfH < this.y + this.height
    );
  }

  draw(ctx, elapsedTime) {
    ctx.save();
    const cx = this.x + this.width / 2;
    const cy = this.y + this.height / 2;

    if (this.isRotating) {
      ctx.translate(cx, cy);
      ctx.rotate(this.angle);
      ctx.fillStyle = "rgba(239, 68, 68, 0.3)";
      ctx.fillRect(
        -this.width / 2 - 3,
        -this.height / 2 - 3,
        this.width + 6,
        this.height + 6
      );
      ctx.fillStyle = "#ef4444";
      ctx.fillRect(-this.width / 2, -this.height / 2, this.width, this.height);
      ctx.fillStyle = "#fecaca";
      ctx.fillRect(-this.width / 2, -1.5, this.width, 3);
      ctx.fillStyle = "#f8fafc";
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    if (this.isWarningNow) {
      const blink = 0.4 + 0.6 * Math.abs(Math.sin(elapsedTime * 16));
      ctx.strokeStyle = `rgba(251, 191, 36, ${blink.toFixed(2)})`;
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.strokeRect(this.x, this.y, this.width, this.height);
      ctx.fillStyle = "#fbbf24";
      ctx.font = "bold 11px monospace";
      ctx.textAlign = "center";
      ctx.fillText("!", cx, this.y - 6);
      ctx.restore();
      return;
    }

    if (!this.isActiveNow) {
      ctx.strokeStyle = "rgba(148, 163, 184, 0.2)";
      ctx.lineWidth = 1;
      ctx.strokeRect(this.x, this.y, this.width, this.height);
      ctx.restore();
      return;
    }

    const pulse = 0.7 + 0.3 * Math.sin(elapsedTime * 12);
    ctx.fillStyle = `rgba(239, 68, 68, ${(0.35 * pulse).toFixed(2)})`;
    ctx.fillRect(this.x - 3, this.y - 3, this.width + 6, this.height + 6);

    ctx.fillStyle = "#ef4444";
    ctx.fillRect(this.x, this.y, this.width, this.height);

    ctx.fillStyle = "#fecaca";
    if (this.width < this.height) {
      ctx.fillRect(this.x + this.width / 2 - 1.5, this.y, 3, this.height);
    } else {
      ctx.fillRect(this.x, this.y + this.height / 2 - 1.5, this.width, 3);
    }
    ctx.restore();
  }
}

/**
 * Represents a solid platform or obstacle in the racing arena.
 */
class SolidBlock {
  constructor(
    x,
    y,
    width,
    height,
    type = "platform",
    moveAxis = null,
    moveRange = 0,
    moveSpeed = 0
  ) {
    this.baseX = x;
    this.baseY = y;
    this.x = x;
    this.y = y;
    this.width = width;
    this.height = height;
    this.type = type;
    this.moveAxis = moveAxis;
    this.moveRange = moveRange;
    this.moveSpeed = moveSpeed;
  }

  update(elapsedTime) {
    if (!this.moveAxis || this.moveRange === 0) return;
    const offset = Math.sin(elapsedTime * this.moveSpeed) * this.moveRange;
    if (this.moveAxis === "y") {
      this.y = this.baseY + offset;
    } else if (this.moveAxis === "x") {
      this.x = this.baseX + offset;
    }
  }

  draw(ctx) {
    ctx.save();
    const isObstacle = this.type === "obstacle";
    ctx.fillStyle = isObstacle ? "#311b2c" : "#1e293b";
    ctx.strokeStyle = isObstacle ? "#f43f5e" : "#38bdf8";
    ctx.lineWidth = 2;

    ctx.beginPath();
    ctx.roundRect(this.x, this.y, this.width, this.height, 4);
    ctx.fill();
    ctx.stroke();

    // Accent stripe
    ctx.fillStyle = isObstacle
      ? "rgba(244, 63, 94, 0.35)"
      : "rgba(56, 189, 248, 0.25)";
    ctx.fillRect(this.x + 3, this.y + 3, this.width - 6, 4);
    ctx.restore();
  }
}

/**
 * Tracks high-level game state and loop diagnostics.
 */
class GameState {
  constructor(input, sound) {
    this.screen = "MENU";
    this.elapsedTime = 0;
    this.fps = 0;
    this.currentLevel = 1;
    this.unlockedLevel = 1;
    this.bestScores = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    this.leaderboard = [];
    this.transitionAlpha = 0;
    this.loadProgress();
    this.input = input;
    this.sound = sound;
    this.overlay = document.getElementById("uiOverlay");
    this.loadLevel(this.currentLevel, false);

    window.addEventListener("keydown", (e) => {
      if (e.code === "KeyM") {
        this.sound.toggleMute();
      } else if (e.code === "KeyP" || e.code === "Escape") {
        if (this.screen === "PLAYING") this.setScreen("PAUSED");
        else if (this.screen === "PAUSED") this.setScreen("PLAYING");
      } else if (e.code === "KeyR" && this.screen !== "MENU") {
        this.loadLevel(this.currentLevel, true);
      } else if (
        e.code === "KeyN" &&
        this.screen === "LEVEL_COMPLETE" &&
        this.currentLevel < this.unlockedLevel
      ) {
        this.loadLevel(this.currentLevel + 1, true);
      } else if (e.key >= "1" && e.key <= "5" && this.screen === "PLAYING") {
        const targetLevel = Number(e.key);
        if (targetLevel <= this.unlockedLevel) {
          this.loadLevel(targetLevel, true);
        }
      }
    });
  }

  loadProgress() {
    try {
      const raw = localStorage.getItem("jetpack_race_save_v1");
      if (!raw) return;
      const data = JSON.parse(raw);
      if (data.unlockedLevel) {
        this.unlockedLevel = Math.min(5, Math.max(1, data.unlockedLevel));
      }
      if (data.bestScores) {
        this.bestScores = { ...this.bestScores, ...data.bestScores };
      }
      if (Array.isArray(data.leaderboard)) {
        this.leaderboard = data.leaderboard.slice(0, 5);
      }
    } catch {
      // Ignore storage errors in restricted environments
    }
  }

  saveProgress() {
    try {
      localStorage.setItem(
        "jetpack_race_save_v1",
        JSON.stringify({
          unlockedLevel: this.unlockedLevel,
          bestScores: this.bestScores,
          leaderboard: this.leaderboard.slice(0, 5),
        })
      );
    } catch {
      // Ignore storage errors
    }
  }

  setScreen(screen) {
    this.screen = screen;
    if (screen !== "PLAYING") {
      this.sound.setJetpackActive(false);
    }
    this.renderOverlay();
  }

  renderOverlay() {
    if (!this.overlay) return;
    if (this.screen === "PLAYING") {
      this.overlay.innerHTML = `<button class="ui-btn ui-pause-corner" id="btnPause">Pause (P)</button>`;
      document
        .getElementById("btnPause")
        ?.addEventListener("click", () => this.setScreen("PAUSED"));
      return;
    }

    if (this.screen === "MENU") {
      const levelBtns = PLANNED_LEVELS.map((lvl) => {
        const unlocked = lvl.id <= this.unlockedLevel;
        return `<button class="ui-btn" data-lvl="${lvl.id}" ${
          unlocked ? "" : "disabled"
        }>LVL ${lvl.id}${unlocked ? "" : " 🔒"}</button>`;
      }).join("");
      const topHtml = this.leaderboard.length
        ? `<div style="margin-top:14px;font-size:11px;color:#94a3b8;font-family:monospace">TOP SCORES: ${this.leaderboard
            .slice(0, 3)
            .map((e, i) => `#${i + 1} L${e.level}:${e.score}`)
            .join("  |  ")}</div>`
        : "";
      this.overlay.innerHTML = `
        <div class="ui-card">
          <h1>JETPACK RACE</h1>
          <p>Select a level or start your race</p>
          <div class="ui-btn-row">
            <button class="ui-btn primary" id="btnStart">Start Game</button>
          </div>
          <div class="ui-btn-row">${levelBtns}</div>
          ${topHtml}
        </div>`;
      document
        .getElementById("btnStart")
        ?.addEventListener("click", () =>
          this.loadLevel(this.unlockedLevel, true)
        );
      this.overlay.querySelectorAll("[data-lvl]").forEach((btn) => {
        btn.addEventListener("click", () =>
          this.loadLevel(Number(btn.dataset.lvl), true)
        );
      });
      return;
    }

    if (this.screen === "PAUSED") {
      this.overlay.innerHTML = `
        <div class="ui-card">
          <h1>PAUSED</h1>
          <p>Level ${this.currentLevel} — Take a breather</p>
          <div class="ui-btn-row">
            <button class="ui-btn primary" id="btnResume">Resume</button>
            <button class="ui-btn" id="btnRestart">Restart</button>
            <button class="ui-btn" id="btnMenu">Main Menu</button>
          </div>
        </div>`;
      document
        .getElementById("btnResume")
        ?.addEventListener("click", () => this.setScreen("PLAYING"));
      document
        .getElementById("btnRestart")
        ?.addEventListener("click", () =>
          this.loadLevel(this.currentLevel, true)
        );
      document
        .getElementById("btnMenu")
        ?.addEventListener("click", () => this.setScreen("MENU"));
      return;
    }

    if (this.screen === "GAME_OVER") {
      this.overlay.innerHTML = `
        <div class="ui-card" style="border-color:#ef4444">
          <h1 style="color:#ef4444">GAME OVER</h1>
          <p>Out of fuel! Score: ${this.score}</p>
          <div class="ui-btn-row">
            <button class="ui-btn primary" id="btnRestart">Restart</button>
            <button class="ui-btn" id="btnMenu">Main Menu</button>
          </div>
        </div>`;
      document
        .getElementById("btnRestart")
        ?.addEventListener("click", () =>
          this.loadLevel(this.currentLevel, true)
        );
      document
        .getElementById("btnMenu")
        ?.addEventListener("click", () => this.setScreen("MENU"));
      return;
    }

    if (this.screen === "LEVEL_COMPLETE" || this.screen === "VICTORY") {
      const isVictory = this.screen === "VICTORY";
      const mins = String(Math.floor(this.raceTime / 60)).padStart(2, "0");
      const secs = (this.raceTime % 60).toFixed(1).padStart(4, "0");
      this.overlay.innerHTML = `
        <div class="ui-card" style="border-color:${
          isVictory ? "#fbbf24" : "#10b981"
        }">
          <h1 style="color:${isVictory ? "#fbbf24" : "#10b981"}">${
        isVictory ? "VICTORY!" : `LEVEL ${this.currentLevel} COMPLETE!`
      }</h1>
          <p>Score: ${this.score} | Time: ${mins}:${secs}</p>
          <div class="ui-btn-row">
            ${
              !isVictory
                ? `<button class="ui-btn primary" id="btnNext">Next Level</button>`
                : ""
            }
            <button class="ui-btn" id="btnRestart">Restart</button>
            <button class="ui-btn" id="btnMenu">Main Menu</button>
          </div>
        </div>`;
      document
        .getElementById("btnNext")
        ?.addEventListener("click", () =>
          this.loadLevel(this.currentLevel + 1, true)
        );
      document
        .getElementById("btnRestart")
        ?.addEventListener("click", () =>
          this.loadLevel(this.currentLevel, true)
        );
      document
        .getElementById("btnMenu")
        ?.addEventListener("click", () => this.setScreen("MENU"));
    }
  }

  loadLevel(levelNum, startPlaying = true) {
    this.currentLevel = levelNum;
    this.score = 0;
    this.completedCheckpoints = 0;
    this.raceFinished = false;
    this.scoreBreakdown = null;
    this.raceTime = 0;
    this.hitCooldown = 0;
    this.screenShake = 0;
    this.transitionAlpha = startPlaying ? 0.85 : 0;
    this.sparks = [];
    this.hazards = [];
    this.player = new Player(CONFIG.START_X, CONFIG.GROUND_Y);

    if (levelNum === 1) {
      // Level 1: Easy tutorial racing track
      this.player.fuelBurnRate = 18;
      this.solids = [
        new SolidBlock(150, 380, 95, 18, "platform"),
        new SolidBlock(360, 330, 95, 18, "platform"),
        new SolidBlock(485, 385, 24, 63, "obstacle"),
        new SolidBlock(580, 360, 95, 18, "platform"),
      ];
      this.fuelRefills = [
        new FuelRefillPoint(280, 300),
        new FuelRefillPoint(495, 250),
        new FuelRefillPoint(700, 300),
      ];
      this.hazards = [
        new Hazard(493, 120, 8, 120, null, 0, 0, {
          cyclePeriod: 4.0,
          activeDuration: 1.4,
        }),
      ];
    } else if (levelNum === 2) {
      // Level 2: Harder track with moving obstacles & limited fuel
      this.player.fuelBurnRate = 32;
      this.solids = [
        new SolidBlock(145, 360, 65, 18, "platform"),
        new SolidBlock(295, 190, 26, 110, "obstacle", "y", 95, 2.2),
        new SolidBlock(410, 325, 65, 18, "platform"),
        new SolidBlock(545, 220, 26, 100, "obstacle", "y", 105, 2.6),
        new SolidBlock(670, 150, 26, 140, "obstacle"),
        new SolidBlock(730, 345, 65, 18, "platform"),
        new SolidBlock(810, 64, 22, 165, "obstacle"),
      ];
      this.fuelRefills = [
        new FuelRefillPoint(310, 145),
        new FuelRefillPoint(610, 340),
      ];
      this.hazards = [
        new Hazard(455, 200, 85, 10, null, 0, 0, {
          isRotating: true,
          rotSpeed: 1.4,
        }),
      ];
    } else if (levelNum === 3) {
      // Level 3: Difficult track with narrow passages, moving platforms, and high/low checkpoints
      this.player.fuelBurnRate = 36;
      this.solids = [
        new SolidBlock(145, 340, 65, 16, "platform", "y", 55, 1.8),
        new SolidBlock(290, 64, 24, 150, "obstacle"),
        new SolidBlock(290, 300, 24, 148, "obstacle"),
        new SolidBlock(445, 290, 65, 16, "platform", "x", 50, 2.0),
        new SolidBlock(560, 210, 24, 110, "obstacle", "y", 95, 2.6),
        new SolidBlock(665, 320, 65, 16, "platform", "y", 60, 2.2),
        new SolidBlock(795, 64, 24, 175, "obstacle"),
      ];
      this.fuelRefills = [
        new FuelRefillPoint(302, 255),
        new FuelRefillPoint(572, 115),
      ];
      this.hazards = [
        new Hazard(455, 175, 90, 10, null, 0, 0, {
          isRotating: true,
          rotSpeed: 1.9,
        }),
        new Hazard(710, 110, 8, 130, null, 0, 0, {
          cyclePeriod: 3.2,
          activeDuration: 1.4,
          phaseOffset: 1.0,
        }),
      ];
      this.checkpoints = [
        new Checkpoint(1, 230, 85, 210),
        new Checkpoint(2, 410, 290, 435),
        new Checkpoint(3, 615, 85, 210),
        new Checkpoint(4, 755, 290, 435),
      ];
      this.checkpoints[0].active = true;
      return;
    } else if (levelNum === 4) {
      // Level 4: Dangerous laser barriers, moving hazards, and difficult flying paths
      this.player.fuelBurnRate = 40;
      this.solids = [
        new SolidBlock(140, 355, 60, 16, "platform"),
        new SolidBlock(325, 290, 55, 16, "platform"),
        new SolidBlock(510, 210, 24, 120, "obstacle"),
        new SolidBlock(695, 330, 55, 16, "platform"),
      ];
      this.hazards = [
        new Hazard(265, 140, 10, 160, "y", 75, 2.4),
        new Hazard(410, 235, 90, 10, "x", 45, 2.8),
        new Hazard(635, 110, 10, 155, "y", 85, 3.0),
        new Hazard(790, 180, 10, 170, "y", 70, 3.2),
      ];
      this.fuelRefills = [
        new FuelRefillPoint(352, 145),
        new FuelRefillPoint(605, 350),
      ];
      this.checkpoints = [
        new Checkpoint(1, 215, 90, 200),
        new Checkpoint(2, 385, 295, 430),
        new Checkpoint(3, 580, 90, 200),
        new Checkpoint(4, 745, 285, 425),
      ];
      this.checkpoints[0].active = true;
      return;
    } else {
      // Level 5: Hardest final racing challenge
      this.player.fuelBurnRate = 45;
      this.solids = [
        new SolidBlock(140, 355, 55, 16, "platform", "y", 50, 2.4),
        new SolidBlock(285, 64, 24, 145, "obstacle"),
        new SolidBlock(285, 305, 24, 143, "obstacle"),
        new SolidBlock(435, 285, 55, 16, "platform", "x", 45, 2.6),
        new SolidBlock(515, 200, 24, 125, "obstacle", "y", 85, 3.0),
        new SolidBlock(655, 325, 55, 16, "platform", "y", 55, 2.8),
        new SolidBlock(795, 64, 24, 180, "obstacle"),
      ];
      this.hazards = [
        new Hazard(245, 140, 10, 150, "y", 80, 3.4),
        new Hazard(395, 230, 85, 10, "x", 45, 3.6),
        new Hazard(600, 110, 10, 160, "y", 90, 3.8),
        new Hazard(710, 160, 10, 140, "y", 85, 4.0),
        new Hazard(825, 200, 10, 165, "y", 75, 4.2),
      ];
      this.fuelRefills = [
        new FuelRefillPoint(315, 255),
        new FuelRefillPoint(620, 145),
      ];
      this.checkpoints = [
        new Checkpoint(1, 215, 95, 195),
        new Checkpoint(2, 385, 310, 415),
        new Checkpoint(3, 565, 95, 195),
        new Checkpoint(4, 735, 305, 410),
      ];
      this.checkpoints[0].active = true;
      return;
    }
    this.checkpoints = [
      new Checkpoint(1, 240),
      new Checkpoint(2, 420),
      new Checkpoint(3, 600),
      new Checkpoint(4, 770),
    ];
    this.checkpoints[0].active = true;
    this.setScreen(startPlaying ? "PLAYING" : "MENU");
  }

  update(dt) {
    this.elapsedTime += dt;
    if (dt > 0) {
      this.fps = Math.round(1 / dt);
    }
    if (this.screen !== "PLAYING") return;
    if (this.transitionAlpha > 0) {
      this.transitionAlpha = Math.max(0, this.transitionAlpha - dt * 2.4);
    }
    if (!this.raceFinished) {
      this.raceTime += dt;
    }
    if (this.hitCooldown > 0) {
      this.hitCooldown = Math.max(0, this.hitCooldown - dt);
    }
    if (this.screenShake > 0) {
      this.screenShake = Math.max(0, this.screenShake - dt);
    }
    this.sparks = this.sparks.filter((s) => {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 180 * dt;
      s.life -= dt;
      return s.life > 0;
    });

    const isThrusting = this.input.up && this.player.fuel > 0;
    this.sound.setJetpackActive(isThrusting);
    if (isThrusting && this.sparks.length < 60 && Math.random() < 0.65) {
      this.sparks.push({
        x: this.player.x - 12 + (Math.random() - 0.5) * 6,
        y: this.player.y + 14,
        vx: (Math.random() - 0.5) * 40 - this.player.vx * 0.2,
        vy: 90 + Math.random() * 60,
        life: 0.28,
        color: Math.random() < 0.5 ? "251, 146, 60" : "253, 224, 71",
      });
    }

    this.solids.forEach((solid) => solid.update(this.elapsedTime));
    this.hazards.forEach((hazard) => hazard.update(this.elapsedTime));
    this.player.update(dt, this.elapsedTime, this.input, this.solids);

    this.fuelRefills.forEach((refill) => {
      const wasReady = refill.cooldown === 0;
      refill.update(dt, this.player);
      if (wasReady && refill.cooldown > 0) {
        this.sound.playFuelRefill();
        for (let i = 0; i < 10; i++) {
          const ang = (Math.PI * 2 * i) / 10;
          this.sparks.push({
            x: refill.x,
            y: refill.y,
            vx: Math.cos(ang) * 90,
            vy: Math.sin(ang) * 90,
            life: 0.35,
            color: "16, 185, 129",
          });
        }
      }
    });

    if (this.hitCooldown <= 0) {
      for (const hazard of this.hazards) {
        if (hazard.checkHit(this.player)) {
          this.sound.playCrash();
          this.score = Math.max(0, this.score - 50);
          this.player.fuel = Math.max(0, this.player.fuel - 20);
          this.player.vx = -160;
          this.player.vy = -120;
          this.hitCooldown = 0.8;
          this.screenShake = 0.22;
          for (let i = 0; i < 12; i++) {
            const ang = (Math.PI * 2 * i) / 12;
            this.sparks.push({
              x: this.player.x,
              y: this.player.y,
              vx: Math.cos(ang) * 140,
              vy: Math.sin(ang) * 140,
              life: 0.35,
              color: "239, 68, 68",
            });
          }
          break;
        }
      }
    }

    for (let i = 0; i < this.checkpoints.length; i++) {
      if (this.checkpoints[i].checkPass(this.player)) {
        this.sound.playCheckpoint();
        this.completedCheckpoints += 1;
        this.score += 100;
        for (let p = 0; p < 10; p++) {
          const ang = (Math.PI * 2 * p) / 10;
          this.sparks.push({
            x: this.checkpoints[i].x,
            y: this.player.y,
            vx: Math.cos(ang) * 100,
            vy: Math.sin(ang) * 100,
            life: 0.35,
            color: "251, 191, 36",
          });
        }
        if (i + 1 < this.checkpoints.length) {
          this.checkpoints[i + 1].active = true;
        }
      }
    }

    if (
      !this.raceFinished &&
      this.completedCheckpoints === this.checkpoints.length &&
      this.player.x >= CONFIG.FINISH_X - 10
    ) {
      this.raceFinished = true;
      this.sound.playVictory();
      const parTime = 25 + this.currentLevel * 3;
      const timeBonus = Math.max(0, Math.round((parTime - this.raceTime) * 15));
      const fuelBonus = Math.round(this.player.fuel * 3);
      const finishBonus = 250;
      this.score += finishBonus + timeBonus + fuelBonus;
      this.scoreBreakdown = {
        timeBonus,
        fuelBonus,
        finishBonus,
        total: this.score,
      };
      if (this.currentLevel === this.unlockedLevel && this.unlockedLevel < 5) {
        this.unlockedLevel += 1;
      }
      if (this.score > (this.bestScores[this.currentLevel] || 0)) {
        this.bestScores[this.currentLevel] = this.score;
      }
      this.leaderboard.push({
        level: this.currentLevel,
        score: this.score,
        time: Number(this.raceTime.toFixed(1)),
      });
      this.leaderboard.sort((a, b) => b.score - a.score);
      this.leaderboard = this.leaderboard.slice(0, 5);
      this.saveProgress();
      this.setScreen(this.currentLevel === 5 ? "VICTORY" : "LEVEL_COMPLETE");
    }

    if (
      !this.raceFinished &&
      this.player.fuel <= 0 &&
      this.player.y >= CONFIG.GROUND_Y - this.player.halfH - 1 &&
      Math.abs(this.player.vy) < 5
    ) {
      this.setScreen("GAME_OVER");
    }
  }
}

/**
 * Handles Canvas configuration, DPR scaling, and screen rendering.
 */
class Renderer {
  constructor(canvas, width, height) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.width = width;
    this.height = height;
    this.configureCanvas();
  }

  configureCanvas() {
    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = this.width * dpr;
    this.canvas.height = this.height * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  clear() {
    this.ctx.fillStyle = "#060b19";
    this.ctx.fillRect(0, 0, this.width, this.height);
  }

  drawSkyBackground(elapsedTime) {
    const ctx = this.ctx;

    // Deep futuristic sky gradient
    const skyGrad = ctx.createLinearGradient(0, 0, 0, CONFIG.GROUND_Y);
    skyGrad.addColorStop(0, "#050914");
    skyGrad.addColorStop(0.55, "#0d1b36");
    skyGrad.addColorStop(1, "#172a4a");
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, this.width, CONFIG.GROUND_Y);

    // Subtle twinkling stars
    ctx.save();
    for (let i = 0; i < 45; i++) {
      const sx = (i * 197 + 31) % this.width;
      const sy = (i * 89 + 19) % (CONFIG.GROUND_Y - 120);
      const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(elapsedTime * 1.5 + i));
      ctx.fillStyle = `rgba(226, 232, 240, ${twinkle.toFixed(2)})`;
      ctx.fillRect(sx, sy, i % 3 === 0 ? 2 : 1.5, i % 3 === 0 ? 2 : 1.5);
    }
    ctx.restore();

    // Distant futuristic skyline silhouettes
    ctx.save();
    ctx.fillStyle = "#0b1426";
    const buildings = [
      { x: 20, w: 55, h: 110 },
      { x: 85, w: 40, h: 75 },
      { x: 140, w: 70, h: 135 },
      { x: 230, w: 50, h: 90 },
      { x: 300, w: 80, h: 150 },
      { x: 405, w: 45, h: 85 },
      { x: 470, w: 65, h: 125 },
      { x: 560, w: 55, h: 95 },
      { x: 640, w: 75, h: 145 },
      { x: 740, w: 50, h: 100 },
      { x: 810, w: 65, h: 130 },
      { x: 890, w: 55, h: 80 },
    ];
    buildings.forEach((b) => {
      const by = CONFIG.GROUND_Y - b.h;
      ctx.fillRect(b.x, by, b.w, b.h);
      // Neon roof accent
      ctx.fillStyle = "rgba(56, 189, 248, 0.22)";
      ctx.fillRect(b.x + 4, by, b.w - 8, 2);
      ctx.fillStyle = "#0b1426";
    });
    ctx.restore();
  }

  drawRacingArena(elapsedTime) {
    const ctx = this.ctx;
    const gridSize = 48;
    const offset = (elapsedTime * 18) % gridSize;

    // Subtle arena energy grid
    ctx.save();
    ctx.strokeStyle = "rgba(56, 189, 248, 0.07)";
    ctx.lineWidth = 1;

    for (let x = -offset; x < this.width; x += gridSize) {
      ctx.beginPath();
      ctx.moveTo(x, CONFIG.ARENA_TOP_Y);
      ctx.lineTo(x, CONFIG.GROUND_Y);
      ctx.stroke();
    }

    for (let y = CONFIG.ARENA_TOP_Y; y < CONFIG.GROUND_Y; y += gridSize) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(this.width, y);
      ctx.stroke();
    }

    // Upper arena boundary beam
    ctx.strokeStyle = "rgba(56, 189, 248, 0.45)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, CONFIG.ARENA_TOP_Y);
    ctx.lineTo(this.width, CONFIG.ARENA_TOP_Y);
    ctx.stroke();

    // Distance markers along the arena floor
    ctx.fillStyle = "rgba(148, 163, 184, 0.55)";
    ctx.font = "11px monospace";
    ctx.textAlign = "center";
    const markers = ["0m", "250m", "500m", "750m", "1000m"];
    markers.forEach((label, idx) => {
      const mx =
        CONFIG.START_X +
        ((CONFIG.FINISH_X - CONFIG.START_X) * idx) / (markers.length - 1);
      ctx.fillText(label, mx, CONFIG.GROUND_Y - 10);
    });
    ctx.restore();
  }

  drawGroundPlatform() {
    const ctx = this.ctx;
    const groundHeight = this.height - CONFIG.GROUND_Y;

    // Metallic platform base
    const groundGrad = ctx.createLinearGradient(0, CONFIG.GROUND_Y, 0, this.height);
    groundGrad.addColorStop(0, "#1e293b");
    groundGrad.addColorStop(1, "#090d16");
    ctx.fillStyle = groundGrad;
    ctx.fillRect(0, CONFIG.GROUND_Y, this.width, groundHeight);

    // Neon cyan top rail
    ctx.fillStyle = "#38bdf8";
    ctx.fillRect(0, CONFIG.GROUND_Y, this.width, 3);

    // Tech panel seams
    ctx.save();
    ctx.strokeStyle = "rgba(148, 163, 184, 0.16)";
    ctx.lineWidth = 1.5;
    for (let x = 0; x < this.width; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, CONFIG.GROUND_Y + 3);
      ctx.lineTo(x - 16, this.height);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawStartAndFinish(elapsedTime) {
    const ctx = this.ctx;
    const pulse = 0.65 + 0.35 * Math.sin(elapsedTime * 3);

    // Starting Point (Launchpad)
    ctx.save();
    ctx.fillStyle = "rgba(34, 211, 238, 0.18)";
    ctx.fillRect(CONFIG.START_X - 28, CONFIG.GROUND_Y - 8, 56, 8);
    ctx.fillStyle = `rgba(34, 211, 238, ${pulse.toFixed(2)})`;
    ctx.fillRect(CONFIG.START_X - 22, CONFIG.GROUND_Y - 4, 44, 4);

    // Start pylon
    ctx.strokeStyle = "#22d3ee";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(CONFIG.START_X - 24, CONFIG.GROUND_Y);
    ctx.lineTo(CONFIG.START_X - 24, CONFIG.GROUND_Y - 78);
    ctx.stroke();

    ctx.fillStyle = "#22d3ee";
    ctx.font = "bold 11px monospace";
    ctx.textAlign = "center";
    ctx.fillText("START", CONFIG.START_X, CONFIG.GROUND_Y - 86);
    ctx.restore();

    // Finish Line (Neon Gate)
    ctx.save();
    ctx.strokeStyle = "#f472b6";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(CONFIG.FINISH_X, CONFIG.GROUND_Y);
    ctx.lineTo(CONFIG.FINISH_X, CONFIG.ARENA_TOP_Y + 24);
    ctx.stroke();

    // Checkered finish strip
    const tileSize = 10;
    for (let y = CONFIG.ARENA_TOP_Y + 28; y < CONFIG.GROUND_Y - 10; y += tileSize) {
      const isEven = Math.floor(y / tileSize) % 2 === 0;
      ctx.fillStyle = isEven ? "#f8fafc" : "#ec4899";
      ctx.fillRect(CONFIG.FINISH_X + 4, y, 8, tileSize);
    }

    ctx.fillStyle = `rgba(244, 114, 182, ${pulse.toFixed(2)})`;
    ctx.font = "bold 11px monospace";
    ctx.textAlign = "center";
    ctx.fillText("FINISH", CONFIG.FINISH_X + 4, CONFIG.ARENA_TOP_Y + 18);
    ctx.restore();
  }

  drawGameScreen(state, levels) {
    const ctx = this.ctx;
    const centerX = this.width / 2;

    // Top HUD Bar
    ctx.save();
    ctx.fillStyle = "rgba(11, 17, 32, 0.9)";
    ctx.fillRect(0, 0, this.width, CONFIG.ARENA_TOP_Y);
    ctx.strokeStyle = "rgba(56, 189, 248, 0.3)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, CONFIG.ARENA_TOP_Y);
    ctx.lineTo(this.width, CONFIG.ARENA_TOP_Y);
    ctx.stroke();

    // Title & Current Level
    ctx.textAlign = "left";
    ctx.fillStyle = "#38bdf8";
    ctx.font = "bold 18px system-ui, -apple-system, sans-serif";
    ctx.fillText(CONFIG.TITLE, 18, 28);

    ctx.fillStyle = "#94a3b8";
    ctx.font = "bold 11px monospace";
    ctx.fillText(`LEVEL ${state.currentLevel} / ${levels.length}`, 18, 48);

    // Fuel Bar in HUD
    const fuelRatio = state.player.fuel / state.player.maxFuel;
    const barX = 165;
    const barY = 21;
    const barW = 145;
    const barH = 22;

    ctx.fillStyle = "#1e293b";
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(barX, barY, barW, barH, 6);
    ctx.fill();
    ctx.stroke();

    const fuelColor =
      fuelRatio > 0.5 ? "#10b981" : fuelRatio > 0.2 ? "#f59e0b" : "#ef4444";
    if (fuelRatio > 0) {
      ctx.fillStyle = fuelColor;
      ctx.beginPath();
      ctx.roundRect(barX + 2, barY + 2, (barW - 4) * fuelRatio, barH - 4, 4);
      ctx.fill();
    }

    ctx.textAlign = "center";
    ctx.fillStyle = "#f8fafc";
    ctx.font = "bold 11px monospace";
    ctx.fillText(
      `FUEL ${Math.ceil(state.player.fuel)}%`,
      barX + barW / 2,
      barY + 15
    );

    // Telemetry Cards: Timer, Score, Checkpoints, Speed
    const mins = String(Math.floor(state.raceTime / 60)).padStart(2, "0");
    const secs = (state.raceTime % 60).toFixed(1).padStart(4, "0");
    const speed = Math.round(Math.hypot(state.player.vx, state.player.vy));

    const telemetry = [
      { label: "TIME", value: `${mins}:${secs}`, color: "#38bdf8" },
      { label: "SCORE", value: `${state.score}`, color: "#fbbf24" },
      {
        label: "CP",
        value: `${state.completedCheckpoints}/${state.checkpoints.length}`,
        color: "#10b981",
      },
      { label: "SPEED", value: `${speed}`, color: "#c084fc" },
    ];

    telemetry.forEach((item, idx) => {
      const cardX = 326 + idx * 78;
      const cardY = 14;
      ctx.fillStyle = "rgba(30, 41, 59, 0.85)";
      ctx.strokeStyle = "#334155";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(cardX, cardY, 72, 36, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#94a3b8";
      ctx.font = "9px monospace";
      ctx.fillText(item.label, cardX + 36, cardY + 12);

      ctx.fillStyle = item.color;
      ctx.font = "bold 12px monospace";
      ctx.fillText(item.value, cardX + 36, cardY + 28);
    });

    // 5 Level Pills in HUD
    levels.forEach((level, idx) => {
      const pillX = 648 + idx * 48;
      const pillY = 20;
      const isActive = level.id === state.currentLevel;
      const isUnlocked = level.id <= state.unlockedLevel;
      ctx.fillStyle = isActive
        ? "rgba(56, 189, 248, 0.25)"
        : isUnlocked
        ? "rgba(30, 41, 59, 0.9)"
        : "rgba(15, 23, 42, 0.6)";
      ctx.strokeStyle = isActive
        ? "#38bdf8"
        : isUnlocked
        ? "#334155"
        : "#1e293b";
      ctx.lineWidth = isActive ? 1.5 : 1;
      ctx.beginPath();
      ctx.roundRect(pillX, pillY, 42, 24, 5);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = isActive
        ? "#38bdf8"
        : isUnlocked
        ? "#cbd5e1"
        : "#475569";
      ctx.font = "bold 10px monospace";
      ctx.fillText(`L${level.id}`, pillX + 21, pillY + 16);
    });

    // FPS Counter
    ctx.textAlign = "right";
    ctx.fillStyle = "#64748b";
    ctx.font = "11px monospace";
    ctx.fillText(`${state.fps} FPS`, this.width - 14, 36);

    // Bottom status bar on ground platform
    ctx.textAlign = "center";
    ctx.fillStyle = "#cbd5e1";
    ctx.font = "12px monospace";
    ctx.fillText(
      "W/A/D, Arrows, or Space: Fly  |  1-5: Switch Level  |  R: Restart",
      centerX,
      this.height - 20
    );
    ctx.restore();
  }

  drawTutorialAndCompletion(state) {
    const ctx = this.ctx;

    if (state.currentLevel === 1 && state.screen === "PLAYING") {
      ctx.save();
      ctx.font = "bold 11px monospace";
      ctx.textAlign = "center";
      ctx.fillStyle = "rgba(56, 189, 248, 0.9)";
      ctx.fillText("1. HOLD [W / UP / SPACE] TO FLY", 145, 165);
      ctx.fillStyle = "rgba(16, 185, 129, 0.9)";
      ctx.fillText("2. COLLECT [F] FOR FUEL", 280, 270);
      ctx.fillStyle = "rgba(251, 191, 36, 0.9)";
      ctx.fillText("3. PASS CHECKPOINTS", 495, 165);
      ctx.fillStyle = "rgba(244, 114, 182, 0.9)";
      ctx.fillText("4. REACH FINISH!", 780, 165);
      ctx.restore();
    }
  }

  render(state, levels) {
    this.clear();
    this.ctx.save();
    if (state.screenShake > 0) {
      const mag = 5 * (state.screenShake / 0.22);
      this.ctx.translate(
        (Math.random() - 0.5) * mag * 2,
        (Math.random() - 0.5) * mag * 2
      );
    }
    this.drawSkyBackground(state.elapsedTime);
    this.drawRacingArena(state.elapsedTime);
    this.drawGroundPlatform();
    this.drawStartAndFinish(state.elapsedTime);
    state.checkpoints.forEach((cp) => cp.draw(this.ctx, state.elapsedTime));
    state.solids.forEach((solid) => solid.draw(this.ctx));
    state.hazards.forEach((hazard) => hazard.draw(this.ctx, state.elapsedTime));
    state.fuelRefills.forEach((refill) =>
      refill.draw(this.ctx, state.elapsedTime)
    );
    state.sparks.forEach((s) => {
      const rgb = s.color || "251, 146, 60";
      this.ctx.fillStyle = `rgba(${rgb}, ${(s.life / 0.35).toFixed(2)})`;
      this.ctx.fillRect(s.x - 2, s.y - 2, 4, 4);
    });
    state.player.draw(this.ctx);
    this.ctx.restore();
    this.drawGameScreen(state, levels);
    this.drawTutorialAndCompletion(state);
    if (state.transitionAlpha > 0) {
      this.ctx.fillStyle = `rgba(6, 11, 25, ${state.transitionAlpha.toFixed(
        2
      )})`;
      this.ctx.fillRect(0, 0, this.width, this.height);
    }
  }
}

/**
 * Manages the requestAnimationFrame loop with clamped delta time.
 */
class GameLoop {
  constructor(onUpdate, onRender) {
    this.onUpdate = onUpdate;
    this.onRender = onRender;
    this.isRunning = false;
    this.lastTimestamp = 0;
    this.rafId = null;
    this.tick = this.tick.bind(this);
  }

  start() {
    if (this.isRunning) return;
    this.isRunning = true;
    this.lastTimestamp = performance.now();
    this.rafId = requestAnimationFrame(this.tick);
  }

  stop() {
    if (!this.isRunning) return;
    this.isRunning = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  tick(timestamp) {
    if (!this.isRunning) return;

    const rawDt = (timestamp - this.lastTimestamp) / 1000;
    const dt = Math.min(Math.max(rawDt, 0), CONFIG.MAX_DELTA_TIME);
    this.lastTimestamp = timestamp;

    this.onUpdate(dt);
    this.onRender();

    this.rafId = requestAnimationFrame(this.tick);
  }
}

/**
 * Main application coordinator.
 */
class JetpackRaceGame {
  constructor(canvasId) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) {
      throw new Error(`Canvas element #${canvasId} not found.`);
    }

    this.input = new InputHandler();
    this.sound = new SoundManager();
    this.state = new GameState(this.input, this.sound);
    this.renderer = new Renderer(
      canvas,
      CONFIG.LOGICAL_WIDTH,
      CONFIG.LOGICAL_HEIGHT
    );
    this.loop = new GameLoop(
      (dt) => this.state.update(dt),
      () => this.renderer.render(this.state, PLANNED_LEVELS)
    );

    window.addEventListener("resize", () => this.renderer.configureCanvas());
  }

  init() {
    this.loop.start();
  }
}

document.addEventListener("DOMContentLoaded", () => {
  const game = new JetpackRaceGame("gameCanvas");
  game.init();
});
