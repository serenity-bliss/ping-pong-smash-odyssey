import {
  ARENA_H,
  ARENA_W,
  BASE_PADDLE_H,
  BASE_PADDLE_W,
  BASE_PLAYER_HP,
  BASE_PLAYER_SPEED,
  ENEMY_BASE_Y,
  NET_Y,
  PLAYER_BASE_Y,
  PLAYER_MAX_Y,
  PLAYER_MIN_Y,
  STAGE_CLEAR_HEAL,
  TABLE_LEFT,
  TABLE_RIGHT,
  type Ball,
  type CardId,
  type Fighter,
  type GameState,
} from './types';
import { SoundEngine } from './audio';
import { computePlayerModifiers, getCardById, rollDraftCards } from './cards';
import {
  checkBossPhaseTransitions,
  createInitialBossRuntime,
  TOWER_STAGES,
  updateEnemyAIAndBoss,
  type BossActionCallbacks,
} from './bosses';
import {
  isBallApproachingPlayerHitZone,
  isBallInPerfectZone,
  stepBallsPhysics,
} from './physics';
import { ArenaRenderer } from './renderer';
import { GameUI } from './ui';

export class GameEngine {
  private canvas: HTMLCanvasElement;
  private renderer: ArenaRenderer;
  private audio: SoundEngine;
  private ui: GameUI;
  public state: GameState;

  private keys = new Set<string>();
  private pointerActive = false;
  private pointerX = ARENA_W / 2;
  private pointerY = PLAYER_BASE_Y;
  private lastTime = 0;
  private lastHealed = 0;

  constructor(canvas: HTMLCanvasElement, audio: SoundEngine) {
    this.canvas = canvas;
    this.audio = audio;
    this.renderer = new ArenaRenderer(canvas);

    this.state = this.createInitialRunState();
    this.ui = new GameUI({
      onStartRun: () => this.startNewRun(),
      onSelectCard: (id) => this.selectDraftCard(id),
      onReroll: () => this.rerollDraft(),
      onTogglePause: () => this.togglePause(),
      onRestartRun: () => this.startNewRun(),
      onToggleAudio: () => {
        const enabled = this.audio.toggle();
        this.ui.setAudioLabel(enabled);
      },
      onTriggerUltimate: () => this.triggerDragonFireball(),
      onTouchAction: (kind) => this.triggerSwing(kind),
    });

    this.bindInputs();
    this.ui.syncHUD(this.state);
    this.exposeDebugHook();
    this.lastTime = performance.now();
    requestAnimationFrame((t) => this.loop(t));
  }

  private createFighter(x: number, y: number, width: number, maxHp: number): Fighter {
    return {
      x,
      y,
      vx: 0,
      vy: 0,
      width,
      height: BASE_PADDLE_H,
      hp: maxHp,
      maxHp,
      gauge: 0,
      swingTimer: 0,
      swingKind: null,
      swingCooldown: 0,
      flashTimer: 0,
      slowTimer: 0,
      slowFactor: 1,
      burnTimer: 0,
      burnTickTimer: 0,
      burnDps: 0,
      overheatTimer: 0,
      parryTimer: 0,
      parryCooldown: 3.5,
    };
  }

  private createInitialRunState(): GameState {
    const firstStage = TOWER_STAGES[0];
    return {
      mode: 'start',
      stageIndex: 0,
      stageConfig: firstStage,
      player: this.createFighter(ARENA_W / 2, PLAYER_BASE_Y, BASE_PADDLE_W, BASE_PLAYER_HP),
      enemy: this.createFighter(ARENA_W / 2, ENEMY_BASE_Y, firstStage.paddleW, firstStage.maxHp),
      balls: [],
      nextBallId: 1,
      rallyCount: 0,
      playerRallyHits: 0,
      cards: {},
      rerollsLeft: 1,
      secondWindUsed: false,
      draftOptions: [],
      boss: createInitialBossRuntime(),
      particles: [],
      rings: [],
      lightningArcs: [],
      floatTexts: [],
      hitStopTimer: 0,
      shakeTimer: 0,
      shakeMagnitude: 0,
      serveTimer: 1.0,
      serveSide: 'enemy',
      bulletTimeActive: false,
      bannerTimer: 0,
      bannerTitle: '',
      bannerSub: '',
      stats: {
        stagesCleared: 0,
        perfectSmashes: 0,
        maxRally: 0,
        totalDamageDealt: 0,
        ultimatesUsed: 0,
      },
      elapsed: 0,
    };
  }

  public startNewRun(): void {
    this.audio.unlock();
    this.audio.playCardSelect();
    this.state = this.createInitialRunState();
    this.state.mode = 'playing';
    this.setupStage(0, true);
    this.ui.syncHUD(this.state);
  }

  public setupStage(stageIndex: number, fullPlayerReset = false): void {
    const clampedIdx = Math.max(0, Math.min(TOWER_STAGES.length - 1, stageIndex));
    const cfg = TOWER_STAGES[clampedIdx];
    this.state.stageIndex = clampedIdx;
    this.state.stageConfig = cfg;

    const mods = computePlayerModifiers(this.state);
    this.state.player.x = ARENA_W / 2;
    this.state.player.y = PLAYER_BASE_Y;
    this.state.player.width = Math.round(BASE_PADDLE_W * mods.paddleWidthMult);
    this.state.player.slowTimer = 0;
    this.state.player.swingTimer = 0;
    if (fullPlayerReset) {
      this.state.player.hp = BASE_PLAYER_HP;
      this.state.player.gauge = 0;
    }

    this.state.enemy = this.createFighter(ARENA_W / 2, ENEMY_BASE_Y, cfg.paddleW, cfg.maxHp);
    this.state.balls = [];
    this.state.rallyCount = 0;
    this.state.playerRallyHits = 0;
    this.state.boss = createInitialBossRuntime();
    this.state.serveSide = 'enemy';
    this.state.serveTimer = 1.1;

    if (cfg.isBoss) {
      this.audio.playBossPhase();
      this.announceBanner(
        cfg.stage === 5 ? 'STAGE 5 MINI-BOSS' : 'STAGE 10 FINAL BOSS',
        cfg.name,
        2.2
      );
    } else {
      this.announceBanner(`STAGE ${cfg.stage} / 10`, `${cfg.name} • ${cfg.title}`, 1.6);
    }
    this.ui.syncHUD(this.state);
  }

  private bindInputs(): void {
    window.addEventListener('keydown', (e) => {
      const code = e.code;
      this.keys.add(code);

      if (code === 'Escape' || code === 'KeyP') {
        if (this.state.mode === 'playing' || this.state.mode === 'paused') {
          this.togglePause();
        }
        return;
      }

      if (this.state.mode !== 'playing') return;

      if (code === 'Space') {
        e.preventDefault();
        this.audio.unlock();
        this.triggerSwing('smash');
      } else if (code === 'ShiftLeft' || code === 'ShiftRight') {
        this.audio.unlock();
        this.triggerSwing('spin');
      } else if (code === 'KeyQ' || code === 'KeyE') {
        this.audio.unlock();
        this.triggerDragonFireball();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    const updatePointerFromEvent = (e: PointerEvent) => {
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      this.pointerX = ((e.clientX - rect.left) / rect.width) * ARENA_W;
      const rawY = ((e.clientY - rect.top) / rect.height) * ARENA_H;
      // Lift paddle slightly above thumb on touchscreens so fingers don't hide the paddle
      this.pointerY = e.pointerType === 'touch' ? rawY - 46 : rawY;
      this.pointerActive = true;
    };

    this.canvas.addEventListener('pointermove', (e) => {
      updatePointerFromEvent(e);
    });

    this.canvas.addEventListener('pointerdown', (e) => {
      this.audio.unlock();
      updatePointerFromEvent(e);
      if (this.state.mode !== 'playing') return;
      // On touchscreens, dragging moves the paddle; dedicated touch buttons trigger Smash/Spin/Drop
      if (e.pointerType === 'touch') return;
      if (e.button === 2) {
        this.triggerSwing('spin');
      } else {
        this.triggerSwing('smash');
      }
    });

    this.canvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
    });
  }

  public togglePause(): void {
    if (this.state.mode === 'playing') {
      this.state.mode = 'paused';
      this.ui.syncHUD(this.state);
    } else if (this.state.mode === 'paused') {
      this.state.mode = 'playing';
      this.lastTime = performance.now();
      this.ui.syncHUD(this.state);
    }
  }

  public triggerSwing(kind: 'smash' | 'spin' | 'drop'): void {
    if (this.state.mode !== 'playing') return;
    this.audio.unlock();
    const p = this.state.player;
    if (p.swingCooldown > 0) return;
    p.swingTimer = 0.21;
    p.swingKind = kind;
    p.swingCooldown = 0.24;

    // Immediate timing-ring check so pressing Space / Click / Touch Smash catches the ball cleanly!
    for (const ball of this.state.balls) {
      if (isBallInPerfectZone(ball, p)) {
        if (kind === 'smash') {
          this.handlePlayerHit(ball, 'perfect');
        } else if (kind === 'drop') {
          this.handlePlayerHit(ball, 'drop');
        } else {
          const dropInput = this.keys.has('KeyS') || this.keys.has('ArrowDown');
          this.handlePlayerHit(ball, dropInput ? 'drop' : 'spin');
        }
        return;
      }
    }
  }

  public triggerDragonFireball(): void {
    if (this.state.mode !== 'playing') return;
    const p = this.state.player;
    if (p.gauge < 100) return;

    const mods = computePlayerModifiers(this.state);
    p.gauge = 0;
    this.state.stats.ultimatesUsed++;

    const angle = Math.atan2(this.state.enemy.y - p.y, this.state.enemy.x - p.x);
    const speed = 960;
    this.spawnBall({
      x: p.x,
      y: p.y - 18,
      vx: Math.cos(angle) * speed,
      vy: Math.min(-720, Math.sin(angle) * speed),
      vz: 160,
      radius: 13,
      owner: 'player',
      kind: 'fireball',
      power: Math.round(36 * mods.damageMult),
      isReal: true,
      ignited: true,
      piercesGuard: true,
    });

    this.audio.playDragonFireball();
    this.state.hitStopTimer = 0.08;
    this.triggerShake(13, 0.35);
    this.spawnRing(p.x, p.y, 150, '#f97316');
    this.spawnParticles(p.x, p.y - 10, '#fb923c', 26);
    this.spawnFloatText(p.x, p.y - 38, '🐉 DRAGON FIREBALL!', '#fde047', 18);
    this.ui.syncHUD(this.state);
  }

  private spawnBall(
    params: Partial<Ball> & { x: number; y: number; vx: number; vy: number }
  ): Ball {
    const ball: Ball = {
      id: this.state.nextBallId++,
      x: params.x,
      y: params.y,
      z: params.z ?? 26,
      vx: params.vx,
      vy: params.vy,
      vz: params.vz ?? 220,
      radius: params.radius ?? 9,
      owner: params.owner ?? 'enemy',
      kind: params.kind ?? 'normal',
      power: params.power ?? 12,
      isReal: params.isReal ?? true,
      isMirageReal: params.isMirageReal ?? false,
      ignited: params.ignited ?? false,
      spinAccel: params.spinAccel ?? 0,
      zigzagPending: params.zigzagPending ?? false,
      isDropShot: params.isDropShot ?? false,
      gravityScale: params.gravityScale ?? 1,
      empOnBounce: params.empOnBounce ?? false,
      empTriggered: false,
      piercesGuard: params.piercesGuard ?? false,
      isLaserShot: params.isLaserShot ?? false,
      timeCutFrozen: 0,
      timeCutDirX: 0,
      timeCutDirY: 1,
      timeCutDone: false,
      trail: [],
      bounces: 0,
      age: 0,
    };
    this.state.balls.push(ball);
    return ball;
  }

  private serveBall(): void {
    const cfg = this.state.stageConfig;
    const fromPlayer = this.state.serveSide === 'player';
    const startX = fromPlayer ? this.state.player.x : this.state.enemy.x;
    const startY = fromPlayer ? this.state.player.y - 22 : this.state.enemy.y + 22;
    const spreadVx = (Math.random() - 0.5) * 160;
    const spd = Math.max(360, cfg.baseShotSpeed * 0.9);

    this.spawnBall({
      x: startX,
      y: startY,
      vx: spreadVx,
      vy: fromPlayer ? -spd : spd,
      vz: 230,
      owner: fromPlayer ? 'player' : 'enemy',
      kind: 'normal',
      power: 12,
      isReal: true,
    });
    this.audio.playPaddleHit(0, false);
  }

  private getBossCallbacks(): BossActionCallbacks {
    return {
      spawnBall: (params) => this.spawnBall(params),
      announceBanner: (sub, title, dur) => this.announceBanner(sub, title, dur),
      spawnRing: (x, y, maxR, color) => this.spawnRing(x, y, maxR, color),
      spawnFloatText: (x, y, text, color, size) =>
        this.spawnFloatText(x, y, text, color, size),
      triggerShake: (mag, dur) => this.triggerShake(mag, dur),
    };
  }

  private handlePlayerHit(ball: Ball, requestedType: 'normal' | 'perfect' | 'spin' | 'drop'): void {
    const p = this.state.player;
    const mods = computePlayerModifiers(this.state);
    const holdingSpin = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const holdingDown = this.keys.has('KeyS') || this.keys.has('ArrowDown');

    let hitType = requestedType;
    if (hitType === 'normal' && holdingSpin) {
      hitType = holdingDown ? 'drop' : 'spin';
    } else if (hitType === 'spin' && holdingDown) {
      hitType = 'drop';
    }

    this.state.rallyCount++;
    this.state.playerRallyHits++;
    if (this.state.rallyCount > this.state.stats.maxRally) {
      this.state.stats.maxRally = this.state.rallyCount;
    }

    // Check ROBO-PONG Laser Sight Perfect Smash Counter -> Overheat Stun!
    const wasLaserCountered = ball.isLaserShot && hitType === 'perfect';

    const hitOffset = Math.max(-1, Math.min(1, (ball.x - p.x) / (p.width * 0.55)));
    const rallyBonusSpeed = Math.min(260, this.state.rallyCount * 22);
    const baseSpeed = Math.max(430, Math.hypot(ball.vx, ball.vy) * 1.04) + rallyBonusSpeed * 0.25;

    let speed = Math.min(760, baseSpeed);
    let vx = hitOffset * 320 + p.vx * 0.22;
    let vy = -speed;
    let vz = 230;
    let spinAccel = 0;
    let isDrop = false;
    let gravityScale = 1;
    let gaugeGain = 13;

    // Reset enemy-only flags on clean player return
    ball.isMirageReal = false;
    ball.empOnBounce = false;
    ball.empTriggered = false;
    ball.isLaserShot = false;
    ball.timeCutDone = false;
    ball.owner = 'player';
    ball.bounces = 0;
    ball.y = Math.min(ball.y, p.y - p.height * 0.5 - ball.radius - 2);

    if (hitType === 'perfect') {
      this.state.stats.perfectSmashes++;
      speed = Math.min(940, Math.max(660, baseSpeed * 1.55));
      vy = -speed;
      vx = hitOffset * 370 + p.vx * 0.25;
      vz = 155;
      ball.kind = 'perfect';
      ball.power = Math.round((ball.power + 8 + this.state.rallyCount * 1.2) * 1.35 * mods.damageMult);
      gaugeGain = 28;

      this.audio.playPerfectSmash();
      this.state.hitStopTimer = 0.055;
      this.triggerShake(9, 0.22);
      this.spawnRing(ball.x, ball.y, 95, '#fbbf24');
      this.spawnParticles(ball.x, ball.y, '#fbbf24', 18);
      this.spawnFloatText(ball.x, ball.y - 26, 'PERFECT SMASH!', '#fde047', 17);

      // Blazing Paddle: Perfect Smash ignites ball!
      if (mods.burnDps > 0) {
        ball.ignited = true;
        this.spawnParticles(ball.x, ball.y, '#f97316', 12);
      }

      // Phantom Ball: Perfect Smash spawns decoy clone ball(s)!
      for (let c = 0; c < mods.phantomCount; c++) {
        const mirrorVx = -vx + (c % 2 === 0 ? 110 : -110);
        this.spawnBall({
          x: ball.x,
          y: ball.y,
          vx: mirrorVx,
          vy: vy * 0.96,
          vz,
          owner: 'player',
          kind: 'phantom_decoy',
          power: 0,
          isReal: false,
        });
      }

      // Robo-Pong MK.V Laser Sight Counter -> Instant Overheat Stun!
      if (wasLaserCountered && this.state.stageConfig.bossType === 'robo_pong') {
        this.state.enemy.overheatTimer = 2.0;
        this.state.boss.laserTelegraph = null;
        this.triggerShake(12, 0.35);
        this.spawnRing(this.state.enemy.x, this.state.enemy.y, 140, '#f59e0b');
        this.spawnFloatText(
          this.state.enemy.x,
          this.state.enemy.y + 38,
          '⚡ OVERHEAT STUN! (1.5x DMG)',
          '#fde047',
          16
        );
      }
    } else if (hitType === 'spin') {
      speed = Math.min(720, baseSpeed * 1.05);
      const curveDir = hitOffset !== 0 ? Math.sign(hitOffset) : p.vx >= 0 ? 1 : -1;
      vx = -curveDir * 190 + hitOffset * 160;
      vy = -speed;
      spinAccel = curveDir * 520;
      ball.kind = 'spin';
      ball.zigzagPending = mods.hasZigZag;
      ball.power = Math.round((ball.power + 4) * mods.damageMult);
      gaugeGain = 18;
      this.audio.playPaddleHit(this.state.rallyCount, true);
      this.spawnParticles(ball.x, ball.y, '#22d3ee', 10);
      this.spawnFloatText(ball.x, ball.y - 22, mods.hasZigZag ? 'ZIG-ZAG SPIN!' : 'SPIN CURVE!', '#67e8f9', 14);
    } else if (hitType === 'drop') {
      isDrop = true;
      gravityScale = 1.25 * mods.dropGravityMult;
      vx = hitOffset * 190;
      vy = -370;
      vz = 155;
      ball.kind = 'drop';
      ball.power = Math.round((ball.power + 3) * mods.damageMult);
      gaugeGain = 16;
      this.audio.playPaddleHit(this.state.rallyCount, true);
      this.spawnParticles(ball.x, ball.y, '#c084fc', 10);
      this.spawnFloatText(
        ball.x,
        ball.y - 22,
        mods.dropGravityMult > 1 ? 'GRAVITY DROP!' : 'DROP SHOT!',
        '#d8b4fe',
        14
      );
    } else {
      ball.kind = 'normal';
      ball.power = Math.round(Math.max(12, ball.power + 2.5) * (mods.damageMult > 1 ? 1 + (mods.damageMult - 1) * 0.35 : 1));
      this.audio.playPaddleHit(this.state.rallyCount, false);
      this.spawnParticles(ball.x, ball.y, '#38bdf8', 7);
    }

    ball.vx = vx;
    ball.vy = vy;
    ball.vz = vz;
    ball.spinAccel = spinAccel;
    ball.isDropShot = isDrop;
    ball.gravityScale = gravityScale;

    // Charge Special Gauge (+Overcharge Core multiplier)
    p.gauge = Math.min(100, p.gauge + gaugeGain * mods.gaugeChargeMult);

    // Chain Lightning Synergy: every 3rd rally hit zaps the enemy!
    if (mods.chainLightningStacks > 0 && this.state.playerRallyHits % 3 === 0) {
      this.triggerChainLightning(mods.chainLightningStacks, mods.damageMult);
    }
  }

  private handleEnemyHit(ball: Ball): void {
    const e = this.state.enemy;
    const cfg = this.state.stageConfig;
    const mods = computePlayerModifiers(this.state);

    // Grandmaster Kuro Phase 2+ Counter-Parry Check!
    if (cfg.bossType === 'grandmaster_kuro' && e.parryTimer > 0) {
      const breaksParry = ball.kind === 'perfect' || ball.kind === 'spin' || ball.kind === 'drop';
      if (breaksParry) {
        e.parryTimer = 0;
        this.audio.playParryClang();
        this.triggerShake(9, 0.25);
        this.spawnRing(e.x, e.y, 110, '#22d3ee');
        this.spawnFloatText(e.x, e.y + 36, 'PARRY BROKEN!', '#67e8f9', 16);
        this.applyDamageToEnemy(Math.round(ball.power * 0.85), ball.ignited);
      } else {
        // Reflect normal hit at 2x speed!
        this.audio.playParryClang();
        this.triggerShake(8, 0.2);
        const angle = Math.atan2(this.state.player.y - e.y, this.state.player.x - e.x);
        const reflectSpeed = Math.min(920, Math.hypot(ball.vx, ball.vy) * 1.85);
        ball.vx = Math.cos(angle) * reflectSpeed;
        ball.vy = Math.abs(Math.sin(angle) * reflectSpeed);
        ball.owner = 'enemy';
        ball.kind = 'laser';
        ball.power = Math.round(ball.power * 1.45);
        ball.y = e.y + e.height * 0.5 + ball.radius + 3;
        this.spawnRing(ball.x, ball.y, 90, '#c084fc');
        this.spawnFloatText(e.x, e.y + 34, 'COUNTER-PARRY x2!', '#f0abfc', 16);
        return;
      }
    }

    // Blazing Paddle chip burn even when enemy manages to block an ignited Perfect Smash!
    if (ball.ignited && mods.burnDps > 0) {
      this.inflictEnemyBurn(mods.burnDps);
    }

    this.state.rallyCount++;
    if (this.state.rallyCount > this.state.stats.maxRally) {
      this.state.stats.maxRally = this.state.rallyCount;
    }

    const aimX = Math.max(
      TABLE_LEFT + 38,
      Math.min(TABLE_RIGHT - 38, this.state.player.x + (Math.random() - 0.5) * 240)
    );
    const dx = aimX - e.x;
    const dy = this.state.player.y - e.y;
    const dist = Math.hypot(dx, dy);

    let speed = Math.min(
      740,
      Math.max(cfg.baseShotSpeed, Math.hypot(ball.vx, ball.vy) * 1.03) + this.state.rallyCount * 10
    );
    let spinAccel = 0;
    let isDrop = false;
    let gravityScale = 1;
    let kind: Ball['kind'] = 'normal';

    const roll = Math.random();
    if (roll < cfg.dropChance) {
      isDrop = true;
      kind = 'drop';
      speed = 390;
      gravityScale = 1.4;
    } else if (roll < cfg.dropChance + cfg.spinChance) {
      kind = 'spin';
      spinAccel = (Math.random() < 0.5 ? -1 : 1) * (320 + cfg.stage * 24);
    } else if (roll < cfg.dropChance + cfg.spinChance + cfg.smashChance) {
      kind = 'perfect';
      speed = Math.min(780, speed * 1.18);
    }

    ball.owner = 'enemy';
    ball.kind = kind;
    ball.ignited = false;
    ball.zigzagPending = false;
    ball.isLaserShot = false;
    ball.isMirageReal = false;
    ball.piercesGuard = false;
    ball.isDropShot = isDrop;
    ball.gravityScale = gravityScale;
    ball.empOnBounce = cfg.bossType === 'robo_pong' && this.state.boss.phase === 2;
    ball.empTriggered = false;
    ball.bounces = 0;
    ball.y = e.y + e.height * 0.5 + ball.radius + 3;
    ball.vx = (dx / dist) * speed;
    ball.vy = Math.max(290, (dy / dist) * speed);
    ball.vz = isDrop ? 150 : 225;
    ball.spinAccel = spinAccel;
    ball.power = Math.round(Math.min(48, 10 + cfg.stage * 1.1 + this.state.rallyCount * 1.4));

    e.gauge = Math.min(100, e.gauge + 14);
    this.audio.playPaddleHit(this.state.rallyCount, kind === 'spin');
    this.spawnParticles(ball.x, ball.y, cfg.accentColor, 8);
  }

  private triggerChainLightning(stacks: number, damageMult: number): void {
    const p = this.state.player;
    const e = this.state.enemy;
    const dmg = Math.round((12 + (stacks - 1) * 7) * damageMult);

    // Build jagged lightning polyline from player to enemy
    const pts: Array<{ x: number; y: number }> = [];
    const segs = 7;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const jitter = i === 0 || i === segs ? 0 : (Math.random() - 0.5) * 44;
      pts.push({
        x: p.x + (e.x - p.x) * t + jitter,
        y: p.y + (e.y - p.y) * t,
      });
    }
    this.state.lightningArcs.push({ points: pts, life: 0.26, maxLife: 0.26 });

    e.slowTimer = Math.max(e.slowTimer, 2.2);
    e.slowFactor = 0.55;
    this.audio.playLightning();
    this.applyDamageToEnemy(dmg, false, '⚡');
  }

  private inflictEnemyBurn(dps: number): void {
    this.state.enemy.burnTimer = 3.0;
    this.state.enemy.burnTickTimer = 0.45;
    this.state.enemy.burnDps = Math.max(this.state.enemy.burnDps, dps);
  }

  private applyDamageToEnemy(rawDamage: number, ignite: boolean, prefix = ''): void {
    const e = this.state.enemy;
    const mods = computePlayerModifiers(this.state);
    const overheatMult = e.overheatTimer > 0 ? 1.5 : 1.0;
    const finalDmg = Math.max(1, Math.round(rawDamage * overheatMult));

    e.hp = Math.max(0, e.hp - finalDmg);
    e.flashTimer = 0.16;
    this.state.stats.totalDamageDealt += finalDmg;

    if (ignite && mods.burnDps > 0) {
      this.inflictEnemyBurn(mods.burnDps);
    }

    // Vampiric Smash Lifesteal!
    if (mods.lifestealRatio > 0 && this.state.player.hp > 0) {
      const heal = Math.max(1, Math.round(finalDmg * mods.lifestealRatio));
      const actualHeal = Math.min(this.state.player.maxHp - this.state.player.hp, heal);
      if (actualHeal > 0) {
        this.state.player.hp += actualHeal;
        this.spawnFloatText(
          this.state.player.x,
          this.state.player.y - 26,
          `+${actualHeal} HP`,
          '#34d399',
          14
        );
      }
    }

    this.audio.playDamage(false);
    this.triggerShake(7, 0.18);
    this.spawnParticles(e.x, e.y, '#fb7185', 14);
    this.spawnFloatText(
      e.x + (Math.random() - 0.5) * 32,
      e.y + 34,
      `${prefix}-${finalDmg}`,
      '#fb7185',
      18
    );

    checkBossPhaseTransitions(this.state, this.audio, this.getBossCallbacks());

    if (e.hp <= 0) {
      this.onStageWon();
    }
  }

  private applyDamageToPlayer(rawDamage: number): void {
    const p = this.state.player;
    const mods = computePlayerModifiers(this.state);
    const finalDmg = Math.max(1, Math.round(rawDamage * mods.damageTakenMult));

    p.hp = Math.max(0, p.hp - finalDmg);
    p.flashTimer = 0.22;
    this.audio.playDamage(true);
    this.triggerShake(11, 0.26);
    this.spawnParticles(p.x, p.y, '#f43f5e', 16);
    this.spawnFloatText(p.x, p.y - 30, `-${finalDmg} HP`, '#f43f5e', 19);

    if (p.hp <= 0) {
      // Second Wind Legendary Revive!
      if (mods.hasSecondWindReady) {
        this.state.secondWindUsed = true;
        p.hp = Math.round(p.maxHp * 0.5);
        this.audio.playSecondWind();
        this.state.hitStopTimer = 0.1;
        this.triggerShake(15, 0.45);
        this.spawnRing(p.x, p.y, 260, '#fbbf24');
        this.spawnParticles(p.x, p.y, '#fde047', 34);
        this.announceBanner('LEGENDARY REVIVE', 'SECOND WIND!', 1.8);

        // Shockwave Knockback blasts all balls away and stuns enemy briefly
        for (const ball of this.state.balls) {
          if (ball.isReal) {
            ball.vy = -Math.max(580, Math.abs(ball.vy));
            ball.owner = 'player';
          }
        }
        this.state.enemy.slowTimer = 2.0;
        this.state.enemy.slowFactor = 0.45;
        return;
      }

      // Game Over
      this.state.mode = 'gameover';
      this.state.balls = [];
      this.ui.renderEndScreen(this.state, false);
      this.ui.syncHUD(this.state);
    }
  }

  private onStageWon(): void {
    this.state.balls = [];
    this.state.stats.stagesCleared = Math.max(
      this.state.stats.stagesCleared,
      this.state.stageIndex + 1
    );
    this.audio.playCardSelect();

    if (this.state.stageIndex >= TOWER_STAGES.length - 1) {
      this.state.mode = 'victory';
      this.ui.renderEndScreen(this.state, true);
      this.ui.syncHUD(this.state);
      return;
    }

    // Partial heal between stages
    const prevHp = this.state.player.hp;
    this.state.player.hp = Math.min(this.state.player.maxHp, this.state.player.hp + STAGE_CLEAR_HEAL);
    this.lastHealed = Math.round(this.state.player.hp - prevHp);

    // Open 3-Card Draft Modal
    this.state.draftOptions = rollDraftCards(this.state);
    this.state.mode = 'draft';
    this.ui.renderDraftModal(this.state, this.lastHealed);
    this.ui.syncHUD(this.state);
  }

  public selectDraftCard(cardId: CardId): void {
    if (this.state.mode !== 'draft') return;
    this.state.cards[cardId] = (this.state.cards[cardId] ?? 0) + 1;
    const def = getCardById(cardId);
    this.audio.playCardSelect();
    this.state.mode = 'playing';
    this.setupStage(this.state.stageIndex + 1, false);
    this.spawnFloatText(this.state.player.x, this.state.player.y - 36, `+ ${def.name}`, '#fbbf24', 15);
    this.ui.syncHUD(this.state);
  }

  public rerollDraft(): void {
    if (this.state.mode !== 'draft' || this.state.rerollsLeft <= 0) return;
    this.state.rerollsLeft--;
    const exclude = this.state.draftOptions.map((c) => c.id);
    this.state.draftOptions = rollDraftCards(this.state, exclude);
    this.audio.playUiClick();
    this.ui.renderDraftModal(this.state, this.lastHealed);
  }

  private announceBanner(sub: string, title: string, duration = 1.8): void {
    this.state.bannerSub = sub;
    this.state.bannerTitle = title;
    this.state.bannerTimer = duration;
  }

  private triggerShake(mag: number, dur: number): void {
    this.state.shakeMagnitude = Math.max(this.state.shakeMagnitude, mag);
    this.state.shakeTimer = Math.max(this.state.shakeTimer, dur);
  }

  private spawnRing(x: number, y: number, maxRadius: number, color: string): void {
    this.state.rings.push({
      x,
      y,
      radius: 12,
      maxRadius,
      color,
      life: 0.36,
      maxLife: 0.36,
      lineWidth: 5,
    });
  }

  private spawnParticles(x: number, y: number, color: string, count: number): void {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 70 + Math.random() * 210;
      this.state.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: 2.5 + Math.random() * 3.5,
        color,
        life: 0.32 + Math.random() * 0.28,
        maxLife: 0.6,
      });
    }
    if (this.state.particles.length > 180) {
      this.state.particles.splice(0, this.state.particles.length - 180);
    }
  }

  private spawnFloatText(
    x: number,
    y: number,
    text: string,
    color: string,
    size = 15
  ): void {
    this.state.floatTexts.push({
      x,
      y,
      vy: -54,
      text,
      color,
      size,
      life: 0.95,
      maxLife: 0.95,
    });
  }

  private updatePlayerMovement(dt: number): void {
    const p = this.state.player;
    const mods = computePlayerModifiers(this.state);

    // Check if inside any ROBO-PONG EMP Slow Zone
    const inEmp = this.state.boss.empZones.some(
      (z) => Math.hypot(p.x - z.x, p.y - z.y) <= z.radius
    );
    if (inEmp) {
      p.slowTimer = 0.25;
      p.slowFactor = 0.55;
    }

    const speed =
      BASE_PLAYER_SPEED * mods.moveSpeedMult * (p.slowTimer > 0 ? p.slowFactor : 1);

    let keyX = 0;
    let keyY = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) keyX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) keyX += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) keyY -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) keyY += 1;

    const prevX = p.x;
    const prevY = p.y;

    if (keyX !== 0 || keyY !== 0) {
      this.pointerActive = false;
      const mag = Math.hypot(keyX, keyY);
      p.x += (keyX / mag) * speed * dt;
      p.y += (keyY / mag) * speed * dt;
    } else if (this.pointerActive) {
      const dx = this.pointerX - p.x;
      const dy = Math.max(PLAYER_MIN_Y, Math.min(PLAYER_MAX_Y, this.pointerY)) - p.y;
      const dist = Math.hypot(dx, dy);
      const maxStep = speed * 1.45 * dt;
      if (dist > 1) {
        const step = Math.min(dist, maxStep);
        p.x += (dx / dist) * step;
        p.y += (dy / dist) * step;
      }
    }

    const minX = TABLE_LEFT - 14 + p.width / 2;
    const maxX = TABLE_RIGHT + 14 - p.width / 2;
    p.x = Math.max(minX, Math.min(maxX, p.x));
    p.y = Math.max(PLAYER_MIN_Y, Math.min(PLAYER_MAX_Y, p.y));

    p.vx = (p.x - prevX) / Math.max(dt, 0.001);
    p.vy = (p.y - prevY) / Math.max(dt, 0.001);
  }

  private updateBurnAndTimers(dt: number): void {
    const p = this.state.player;
    const e = this.state.enemy;

    p.swingTimer = Math.max(0, p.swingTimer - dt);
    p.swingCooldown = Math.max(0, p.swingCooldown - dt);
    p.flashTimer = Math.max(0, p.flashTimer - dt);
    p.slowTimer = Math.max(0, p.slowTimer - dt);

    e.flashTimer = Math.max(0, e.flashTimer - dt);
    e.slowTimer = Math.max(0, e.slowTimer - dt);

    // Blazing Paddle Burn DoT on enemy (ticks every 0.5s for 3s)
    if (e.burnTimer > 0 && e.hp > 0) {
      e.burnTimer = Math.max(0, e.burnTimer - dt);
      e.burnTickTimer -= dt;
      if (e.burnTickTimer <= 0) {
        e.burnTickTimer = 0.5;
        const tickDmg = Math.max(1, Math.round(e.burnDps * 0.5));
        this.applyDamageToEnemy(tickDmg, false, '🔥');
      }
    }
  }

  private updateVisualFx(dt: number): void {
    for (let i = this.state.particles.length - 1; i >= 0; i--) {
      const pt = this.state.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= 0.94;
      pt.vy *= 0.94;
      pt.life -= dt;
      if (pt.life <= 0) this.state.particles.splice(i, 1);
    }

    for (let i = this.state.rings.length - 1; i >= 0; i--) {
      const r = this.state.rings[i];
      r.life -= dt;
      const t = 1 - Math.max(0, r.life / r.maxLife);
      r.radius = 12 + (r.maxRadius - 12) * t;
      if (r.life <= 0) this.state.rings.splice(i, 1);
    }

    for (let i = this.state.lightningArcs.length - 1; i >= 0; i--) {
      this.state.lightningArcs[i].life -= dt;
      if (this.state.lightningArcs[i].life <= 0) {
        this.state.lightningArcs.splice(i, 1);
      }
    }

    for (let i = this.state.floatTexts.length - 1; i >= 0; i--) {
      const ft = this.state.floatTexts[i];
      ft.y += ft.vy * dt;
      ft.vy *= 0.95;
      ft.life -= dt;
      if (ft.life <= 0) this.state.floatTexts.splice(i, 1);
    }
  }

  private loop(now: number): void {
    const rawDt = Math.min(0.05, Math.max(0, (now - this.lastTime) / 1000));
    this.lastTime = now;

    this.state.elapsed += rawDt;
    if (this.state.bannerTimer > 0) {
      this.state.bannerTimer = Math.max(0, this.state.bannerTimer - rawDt);
    }
    if (this.state.shakeTimer > 0) {
      this.state.shakeTimer = Math.max(0, this.state.shakeTimer - rawDt);
    }

    if (this.state.mode === 'playing') {
      if (this.state.hitStopTimer > 0) {
        this.state.hitStopTimer = Math.max(0, this.state.hitStopTimer - rawDt);
        this.updateVisualFx(rawDt * 0.25);
      } else {
        // Time Dilator Legendary Synergy: 50% bullet time when hostile real ball enters player hit zone!
        const mods = computePlayerModifiers(this.state);
        const triggerBulletTime =
          mods.hasTimeDilator &&
          this.state.balls.some((b) => isBallApproachingPlayerHitZone(b, this.state.player));
        this.state.bulletTimeActive = triggerBulletTime;

        const simDt = triggerBulletTime ? rawDt * 0.5 : rawDt;

        // Player stays responsive even in bullet time!
        this.updatePlayerMovement(triggerBulletTime ? rawDt * 0.85 : rawDt);
        this.updateBurnAndTimers(simDt);

        if (this.state.mode === 'playing') {
          updateEnemyAIAndBoss(this.state, simDt, this.audio, this.getBossCallbacks());

          // Serve countdown when no real balls are in play
          const hasRealBall = this.state.balls.some((b) => b.isReal);
          if (!hasRealBall && this.state.boss.rapidFireLeft <= 0 && !this.state.boss.laserTelegraph) {
            this.state.serveTimer -= simDt;
            if (this.state.serveTimer <= 0) {
              this.serveBall();
            }
          }

          stepBallsPhysics(this.state, simDt, this.audio, {
            onPlayerHit: (ball, hitType) => this.handlePlayerHit(ball, hitType),
            onEnemyHit: (ball) => this.handleEnemyHit(ball),
            onBallMissedByPlayer: (ball) => {
              this.state.rallyCount = 0;
              this.state.playerRallyHits = 0;
              this.state.serveSide = 'enemy';
              this.state.serveTimer = 0.85;
              this.applyDamageToPlayer(ball.power);
            },
            onBallMissedByEnemy: (ball) => {
              this.state.rallyCount = 0;
              this.state.serveSide = 'player';
              this.state.serveTimer = 0.85;
              this.applyDamageToEnemy(ball.power, ball.ignited);
            },
            onEmpSpawn: (x, y) => {
              this.state.boss.empZones.push({
                x,
                y: Math.max(NET_Y + 45, y),
                radius: 68,
                life: 3.6,
                maxLife: 3.6,
              });
              this.spawnRing(x, y, 76, '#38bdf8');
            },
            onZigZagSnap: (ball) => {
              this.audio.playLightning();
              this.spawnRing(ball.x, ball.y, 48, '#22d3ee');
              this.spawnParticles(ball.x, ball.y, '#22d3ee', 10);
              this.spawnFloatText(ball.x, ball.y - 18, 'ZIG-ZAG!', '#67e8f9', 13);
            },
            onTimeCutBlink: (ball) => {
              this.audio.playPerfectSmash();
              this.triggerShake(8, 0.2);
              this.spawnRing(ball.x, ball.y, 70, '#fbbf24');
              this.spawnParticles(ball.x, ball.y, '#f43f5e', 14);
            },
          });

          this.updateVisualFx(simDt);
        }
      }
    } else {
      this.state.bulletTimeActive = false;
      this.updateVisualFx(rawDt);
    }

    this.renderer.render(this.state);
    this.ui.syncHUD(this.state);
    requestAnimationFrame((t) => this.loop(t));
  }

  private exposeDebugHook(): void {
    (window as unknown as Record<string, unknown>).__SMASH_ODYSSEY__ = {
      getState: () => this.state,
      jumpToStage: (stageNum: number) => {
        this.state.mode = 'playing';
        this.setupStage(stageNum - 1, false);
      },
      grantCard: (cardId: CardId) => {
        this.state.cards[cardId] = (this.state.cards[cardId] ?? 0) + 1;
        const mods = computePlayerModifiers(this.state);
        this.state.player.width = Math.round(BASE_PADDLE_W * mods.paddleWidthMult);
        this.ui.syncHUD(this.state);
      },
      damageEnemy: (amt: number) => {
        if (this.state.mode === 'playing') {
          this.applyDamageToEnemy(amt, false);
        }
      },
      fillGauge: () => {
        this.state.player.gauge = 100;
        this.ui.syncHUD(this.state);
      },
      triggerUltimate: () => this.triggerDragonFireball(),
    };
  }
}
