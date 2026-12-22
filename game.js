"use strict";

/**
 * Jetpack Race — Core Setup
 * Initializes the HTML5 Canvas, game screen, 5 planned levels, and game loop.
 * Gameplay mechanics are intentionally deferred.
 */

const CONFIG = Object.freeze({
  TITLE: "JETPACK RACE",
  SUBTITLE: "2D HTML5 Canvas — Engine Initialized",
  LOGICAL_WIDTH: 960,
  LOGICAL_HEIGHT: 540,
  MAX_DELTA_TIME: 0.05,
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
 * Tracks high-level game state and loop diagnostics.
 */
class GameState {
  constructor() {
    this.screen = "INITIALIZED";
    this.elapsedTime = 0;
    this.fps = 0;
  }

  update(dt) {
    this.elapsedTime += dt;
    if (dt > 0) {
      this.fps = Math.round(1 / dt);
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
    this.ctx.fillStyle = "#0f172a";
    this.ctx.fillRect(0, 0, this.width, this.height);
  }

  drawBackgroundGrid(elapsedTime) {
    const ctx = this.ctx;
    const gridSize = 40;
    const offset = (elapsedTime * 20) % gridSize;

    ctx.save();
    ctx.strokeStyle = "rgba(56, 189, 248, 0.08)";
    ctx.lineWidth = 1;

    for (let x = -offset; x < this.width; x += gridSize) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, this.height);
      ctx.stroke();
    }

    for (let y = 0; y < this.height; y += gridSize) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(this.width, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawGameScreen(state, levels) {
    const ctx = this.ctx;
    const centerX = this.width / 2;

    // Title
    ctx.save();
    ctx.textAlign = "center";
    ctx.fillStyle = "#38bdf8";
    ctx.font = "bold 46px system-ui, -apple-system, sans-serif";
    ctx.fillText(CONFIG.TITLE, centerX, 95);

    // Subtitle
    ctx.fillStyle = "#94a3b8";
    ctx.font = "16px system-ui, -apple-system, sans-serif";
    ctx.fillText(CONFIG.SUBTITLE, centerX, 130);

    // Planned Levels Card
    const cardWidth = 460;
    const cardHeight = 250;
    const cardX = centerX - cardWidth / 2;
    const cardY = 165;

    ctx.fillStyle = "rgba(30, 41, 59, 0.85)";
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(cardX, cardY, cardWidth, cardHeight, 10);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = "left";
    ctx.fillStyle = "#e2e8f0";
    ctx.font = "bold 16px system-ui, -apple-system, sans-serif";
    ctx.fillText("Planned Playable Levels (5)", cardX + 24, cardY + 34);

    ctx.font = "14px system-ui, -apple-system, sans-serif";
    levels.forEach((level, index) => {
      const rowY = cardY + 70 + index * 34;
      ctx.fillStyle = "#cbd5e1";
      ctx.fillText(level.name, cardX + 24, rowY);

      ctx.textAlign = "right";
      ctx.fillStyle = "#64748b";
      ctx.fillText(level.status, cardX + cardWidth - 24, rowY);
      ctx.textAlign = "left";
    });

    // Loop status footer
    ctx.textAlign = "center";
    ctx.fillStyle = "#64748b";
    ctx.font = "13px monospace";
    ctx.fillText(
      `Game Loop Active | ${state.fps} FPS | Ready for gameplay development`,
      centerX,
      this.height - 36
    );
    ctx.restore();
  }

  render(state, levels) {
    this.clear();
    this.drawBackgroundGrid(state.elapsedTime);
    this.drawGameScreen(state, levels);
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

    this.state = new GameState();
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
