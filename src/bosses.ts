import {
  ARENA_W,
  ENEMY_BASE_Y,
  ENEMY_MAX_Y,
  ENEMY_MIN_Y,
  NET_Y,
  TABLE_LEFT,
  TABLE_RIGHT,
  type Ball,
  type GameState,
  type StageConfig,
} from './types';
import type { SoundEngine } from './audio';

export const TOWER_STAGES: StageConfig[] = [
  {
    stage: 1,
    name: 'KIRA',
    title: 'NEON NOVICE',
    maxHp: 70,
    paddleW: 94,
    moveSpeed: 310,
    reactionDelay: 0.12,
    baseShotSpeed: 380,
    spinChance: 0.12,
    dropChance: 0.08,
    smashChance: 0.12,
    accentColor: '#38bdf8',
    isBoss: false,
    bossType: 'none',
  },
  {
    stage: 2,
    name: 'REX',
    title: 'BASELINE STRIKER',
    maxHp: 85,
    paddleW: 98,
    moveSpeed: 345,
    reactionDelay: 0.1,
    baseShotSpeed: 410,
    spinChance: 0.18,
    dropChance: 0.1,
    smashChance: 0.24,
    accentColor: '#fb923c',
    isBoss: false,
    bossType: 'none',
  },
  {
    stage: 3,
    name: 'MIRA',
    title: 'CURVE ARTIST',
    maxHp: 100,
    paddleW: 98,
    moveSpeed: 370,
    reactionDelay: 0.09,
    baseShotSpeed: 425,
    spinChance: 0.45,
    dropChance: 0.12,
    smashChance: 0.2,
    accentColor: '#a855f7',
    isBoss: false,
    bossType: 'none',
  },
  {
    stage: 4,
    name: 'JIN',
    title: 'NET RUSHER',
    maxHp: 115,
    paddleW: 102,
    moveSpeed: 400,
    reactionDelay: 0.08,
    baseShotSpeed: 445,
    spinChance: 0.25,
    dropChance: 0.36,
    smashChance: 0.26,
    accentColor: '#34d399',
    isBoss: false,
    bossType: 'none',
  },
  {
    stage: 5,
    name: 'ROBO-PONG MK.V',
    title: 'MINI-BOSS',
    maxHp: 200,
    paddleW: 122,
    moveSpeed: 415,
    reactionDelay: 0.07,
    baseShotSpeed: 465,
    spinChance: 0.22,
    dropChance: 0.14,
    smashChance: 0.32,
    accentColor: '#f43f5e',
    isBoss: true,
    bossType: 'robo_pong',
  },
  {
    stage: 6,
    name: 'ZARA',
    title: 'VOLT DUELIST',
    maxHp: 135,
    paddleW: 104,
    moveSpeed: 445,
    reactionDelay: 0.065,
    baseShotSpeed: 475,
    spinChance: 0.3,
    dropChance: 0.16,
    smashChance: 0.34,
    accentColor: '#facc15',
    isBoss: false,
    bossType: 'none',
  },
  {
    stage: 7,
    name: 'VEX',
    title: 'TWIN-SPIN ELITE',
    maxHp: 155,
    paddleW: 108,
    moveSpeed: 465,
    reactionDelay: 0.06,
    baseShotSpeed: 490,
    spinChance: 0.56,
    dropChance: 0.2,
    smashChance: 0.32,
    accentColor: '#c084fc',
    isBoss: false,
    bossType: 'none',
  },
  {
    stage: 8,
    name: 'TITAN',
    title: 'IRON WALL',
    maxHp: 180,
    paddleW: 134,
    moveSpeed: 430,
    reactionDelay: 0.06,
    baseShotSpeed: 505,
    spinChance: 0.22,
    dropChance: 0.15,
    smashChance: 0.45,
    accentColor: '#94a3b8',
    isBoss: false,
    bossType: 'none',
  },
  {
    stage: 9,
    name: 'SORA',
    title: 'PHANTOM ACE',
    maxHp: 200,
    paddleW: 112,
    moveSpeed: 505,
    reactionDelay: 0.05,
    baseShotSpeed: 525,
    spinChance: 0.4,
    dropChance: 0.32,
    smashChance: 0.44,
    accentColor: '#22d3ee',
    isBoss: false,
    bossType: 'none',
  },
  {
    stage: 10,
    name: 'GRANDMASTER KURO',
    title: 'FINAL BOSS',
    maxHp: 350,
    paddleW: 126,
    moveSpeed: 510,
    reactionDelay: 0.045,
    baseShotSpeed: 530,
    spinChance: 0.42,
    dropChance: 0.32,
    smashChance: 0.45,
    accentColor: '#fbbf24',
    isBoss: true,
    bossType: 'grandmaster_kuro',
  },
];

export interface BossActionCallbacks {
  spawnBall: (params: Partial<Ball> & { x: number; y: number; vx: number; vy: number }) => Ball;
  announceBanner: (sub: string, title: string, duration?: number) => void;
  spawnRing: (x: number, y: number, maxR: number, color: string) => void;
  spawnFloatText: (x: number, y: number, text: string, color: string, size?: number) => void;
  triggerShake: (mag: number, dur: number) => void;
}

export function createInitialBossRuntime(): GameState['boss'] {
  return {
    phase: 1,
    skillCooldown: 4.5,
    secondaryCooldown: 7.5,
    rapidFireLeft: 0,
    rapidFireDelay: 0,
    laserTelegraph: null,
    gravityWell: null,
    empZones: [],
    aiDistractTimer: 0,
    aiTargetX: ARENA_W / 2,
    aiTargetY: ENEMY_BASE_Y,
  };
}

export function checkBossPhaseTransitions(
  state: GameState,
  audio: SoundEngine,
  cb: BossActionCallbacks
): void {
  const cfg = state.stageConfig;
  if (!cfg.isBoss) return;
  const hpRatio = state.enemy.hp / state.enemy.maxHp;

  if (cfg.bossType === 'robo_pong') {
    if (state.boss.phase === 1 && hpRatio < 0.5 && state.enemy.hp > 0) {
      state.boss.phase = 2;
      state.boss.laserTelegraph = null;
      state.boss.rapidFireLeft = 0;
      state.boss.skillCooldown = 2.4;
      state.boss.secondaryCooldown = 4.5;
      audio.playBossPhase();
      cb.triggerShake(12, 0.45);
      cb.spawnRing(state.enemy.x, state.enemy.y, 180, '#ef4444');
      cb.announceBanner('ROBO-PONG MK.V • PHASE 2', 'OVERCLOCK MODE', 2.2);
    }
  } else if (cfg.bossType === 'grandmaster_kuro') {
    if (state.boss.phase === 1 && hpRatio <= 0.6 && state.enemy.hp > 0) {
      state.boss.phase = 2;
      state.boss.skillCooldown = 3.0;
      state.boss.gravityWell = {
        x: ARENA_W / 2,
        y: NET_Y,
        radius: 130,
        strength: 460,
        angle: 0,
      };
      state.enemy.parryCooldown = 2.0;
      audio.playBossPhase();
      cb.triggerShake(12, 0.45);
      cb.spawnRing(ARENA_W / 2, NET_Y, 190, '#a855f7');
      cb.announceBanner('GRANDMASTER KURO • PHASE 2', 'VOID DOMAIN', 2.2);
    } else if (state.boss.phase === 2 && hpRatio <= 0.25 && state.enemy.hp > 0) {
      state.boss.phase = 3;
      state.boss.skillCooldown = 2.2;
      state.boss.secondaryCooldown = 3.2;
      audio.playBossPhase();
      cb.triggerShake(15, 0.55);
      cb.spawnRing(state.enemy.x, state.enemy.y, 220, '#fbbf24');
      cb.announceBanner('GRANDMASTER KURO • PHASE 3', 'TRANSCENDENCE', 2.4);
    }
  }
}

export function updateEnemyAIAndBoss(
  state: GameState,
  dt: number,
  audio: SoundEngine,
  cb: BossActionCallbacks
): void {
  const enemy = state.enemy;
  const cfg = state.stageConfig;

  // Update Gravity Well swirl
  if (state.boss.gravityWell) {
    state.boss.gravityWell.angle += dt * 2.8;
  }

  // Update EMP Zones
  for (let i = state.boss.empZones.length - 1; i >= 0; i--) {
    state.boss.empZones[i].life -= dt;
    if (state.boss.empZones[i].life <= 0) {
      state.boss.empZones.splice(i, 1);
    }
  }

  // Overheat stun completely locks ROBO-PONG movement & skills
  if (enemy.overheatTimer > 0) {
    enemy.overheatTimer = Math.max(0, enemy.overheatTimer - dt);
    enemy.vx *= 0.85;
    enemy.vy *= 0.85;
    return;
  }

  // Counter-Parry timer for Grandmaster Kuro Phase 2+
  if (cfg.bossType === 'grandmaster_kuro' && state.boss.phase >= 2) {
    if (enemy.parryTimer > 0) {
      enemy.parryTimer = Math.max(0, enemy.parryTimer - dt);
    } else {
      enemy.parryCooldown -= dt;
      if (enemy.parryCooldown <= 0) {
        enemy.parryTimer = 2.6;
        enemy.parryCooldown = state.boss.phase === 3 ? 5.2 : 6.4;
        cb.spawnFloatText(enemy.x, enemy.y + 34, 'PARRY STANCE!', '#c084fc', 14);
      }
    }
  }

  // Find incoming ball to track (Phantom Ball decoys can momentarily bait AI!)
  const incoming = state.balls.filter((b) => b.vy < 0 && b.y > enemy.y - 25);
  let targetBall: Ball | null = null;
  if (incoming.length > 0) {
    // Decoys have a brief chance to distract AI
    const decoy = incoming.find((b) => b.kind === 'phantom_decoy');
    if (decoy && state.boss.aiDistractTimer <= 0 && Math.random() < 0.04) {
      state.boss.aiDistractTimer = 0.45;
    }
    if (state.boss.aiDistractTimer > 0 && decoy) {
      state.boss.aiDistractTimer -= dt;
      targetBall = decoy;
    } else {
      // Closest real ball to enemy baseline
      const reals = incoming.filter((b) => b.isReal);
      const candidates = reals.length > 0 ? reals : incoming;
      candidates.sort((a, b) => a.y - b.y);
      targetBall = candidates[0];
    }
  }

  let desiredX = ARENA_W / 2;
  let desiredY = ENEMY_BASE_Y;

  if (targetBall) {
    // Predictive horizontal intercept with slight imperfection scaled by stage
    const timeToReach = Math.max(0, (targetBall.y - enemy.y) / Math.max(120, Math.abs(targetBall.vy)));
    const predictedX = targetBall.x + targetBall.vx * Math.min(0.45, timeToReach * 0.6);
    const clampedPred = Math.max(TABLE_LEFT + 20, Math.min(TABLE_RIGHT - 20, predictedX));
    desiredX = clampedPred;
    // Rush forward slightly for short drop shots
    if (targetBall.isDropShot && targetBall.y < NET_Y + 40) {
      desiredY = Math.min(ENEMY_MAX_Y - 12, ENEMY_BASE_Y + 75);
    }
  } else {
    // Gently patrol near center when waiting
    desiredX = ARENA_W / 2 + Math.sin(state.elapsed * 1.6) * 70;
    desiredY = ENEMY_BASE_Y;
  }

  // Smooth AI velocity movement
  let speed = cfg.moveSpeed;
  if (cfg.bossType === 'robo_pong' && state.boss.phase === 2) speed *= 1.18;
  if (cfg.bossType === 'grandmaster_kuro' && state.boss.phase === 3) speed *= 1.15;
  if (enemy.slowTimer > 0) speed *= enemy.slowFactor;

  const dx = desiredX - enemy.x;
  const dy = desiredY - enemy.y;
  const maxStep = speed * dt;
  const moveX = Math.abs(dx) > maxStep ? Math.sign(dx) * maxStep : dx;
  const moveY = Math.abs(dy) > maxStep ? Math.sign(dy) * maxStep : dy;

  enemy.vx = moveX / Math.max(dt, 0.001);
  enemy.vy = moveY / Math.max(dt, 0.001);
  enemy.x = Math.max(
    TABLE_LEFT - 10 + enemy.width / 2,
    Math.min(TABLE_RIGHT + 10 - enemy.width / 2, enemy.x + moveX)
  );
  enemy.y = Math.max(ENEMY_MIN_Y, Math.min(ENEMY_MAX_Y, enemy.y + moveY));

  // Don't fire boss specials while waiting for serve
  if (state.serveTimer > 0) return;

  // === BOSS SPECIAL SKILL ROUTINES ===
  if (cfg.bossType === 'robo_pong') {
    updateRoboPongBoss(state, dt, audio, cb);
  } else if (cfg.bossType === 'grandmaster_kuro') {
    updateKuroBoss(state, dt, audio, cb);
  }
}

function updateRoboPongBoss(
  state: GameState,
  dt: number,
  audio: SoundEngine,
  cb: BossActionCallbacks
): void {
  const enemy = state.enemy;
  const boss = state.boss;

  // Handle active Laser Sight Telegraph
  if (boss.laserTelegraph) {
    const lt = boss.laserTelegraph;
    lt.startX = enemy.x;
    lt.startY = enemy.y + 18;
    // Track player slowly during first 60% of telegraph, then lock!
    if (lt.timer > lt.duration * 0.4) {
      lt.targetX += (state.player.x - lt.targetX) * Math.min(1, dt * 5);
      lt.targetY = state.player.y;
    }
    lt.timer -= dt;
    if (lt.timer <= 0) {
      // Fire Laser Sight Smash!
      const angle = Math.atan2(lt.targetY - lt.startY, lt.targetX - lt.startX);
      const speed = 780;
      cb.spawnBall({
        x: lt.startX,
        y: lt.startY + 6,
        vx: Math.cos(angle) * speed,
        vy: Math.abs(Math.sin(angle) * speed),
        vz: 140,
        owner: 'enemy',
        kind: 'laser',
        power: 24,
        isReal: true,
        isLaserShot: true,
      });
      audio.playPerfectSmash();
      cb.triggerShake(7, 0.22);
      cb.spawnFloatText(enemy.x, enemy.y + 34, 'LASER SMASH!', '#f43f5e', 14);
      boss.laserTelegraph = null;
    }
    return;
  }

  // Handle queued Rapid Fire burst (Phase 1)
  if (boss.rapidFireLeft > 0) {
    boss.rapidFireDelay -= dt;
    if (boss.rapidFireDelay <= 0) {
      const lanes = [-145, 0, 145];
      const laneIdx = 3 - boss.rapidFireLeft;
      const aimX = Math.max(TABLE_LEFT + 40, Math.min(TABLE_RIGHT - 40, state.player.x + lanes[laneIdx % 3]));
      const angle = Math.atan2(state.player.y - enemy.y, aimX - enemy.x);
      const spd = 490;
      cb.spawnBall({
        x: enemy.x,
        y: enemy.y + 20,
        vx: Math.cos(angle) * spd,
        vy: Math.abs(Math.sin(angle) * spd),
        vz: 210,
        owner: 'enemy',
        kind: 'normal',
        power: 13,
        isReal: true,
      });
      audio.playPaddleHit(laneIdx + 2, false);
      boss.rapidFireLeft--;
      boss.rapidFireDelay = 0.28;
    }
    return;
  }

  // Skill Cooldowns
  boss.skillCooldown -= dt;
  enemy.gauge = Math.min(100, enemy.gauge + dt * (boss.phase === 2 ? 18 : 13));

  if (boss.skillCooldown <= 0 && state.balls.length < 4) {
    enemy.gauge = 0;
    if (boss.phase === 1) {
      // Alternate between Rapid Fire (3-ball burst) and Laser Sight Smash
      if (Math.random() < 0.5) {
        boss.rapidFireLeft = 3;
        boss.rapidFireDelay = 0.05;
        cb.spawnFloatText(enemy.x, enemy.y + 34, 'RAPID FIRE x3!', '#fb923c', 14);
        boss.skillCooldown = 5.4;
      } else {
        boss.laserTelegraph = {
          startX: enemy.x,
          startY: enemy.y + 18,
          targetX: state.player.x,
          targetY: state.player.y,
          timer: 0.9,
          duration: 0.9,
        };
        audio.playLaserCharge();
        cb.spawnFloatText(enemy.x, enemy.y + 34, 'LASER LOCK!', '#ef4444', 14);
        boss.skillCooldown = 6.2;
      }
    } else {
      // Phase 2: OVERCLOCK MODE — Twin Cannon (2 real balls simultaneously) + EMP Bounce
      const spread = 135;
      [-1, 1].forEach((dir) => {
        const startX = enemy.x + dir * 42;
        const targetX = Math.max(
          TABLE_LEFT + 35,
          Math.min(TABLE_RIGHT - 35, state.player.x + dir * spread)
        );
        const angle = Math.atan2(state.player.y - enemy.y, targetX - startX);
        const spd = 540;
        cb.spawnBall({
          x: startX,
          y: enemy.y + 20,
          vx: Math.cos(angle) * spd,
          vy: Math.abs(Math.sin(angle) * spd),
          vz: 240,
          owner: 'enemy',
          kind: 'normal',
          power: 16,
          isReal: true,
          empOnBounce: true,
        });
      });
      audio.playPerfectSmash();
      cb.triggerShake(6, 0.2);
      cb.spawnFloatText(enemy.x, enemy.y + 34, 'TWIN EMP CANNON!', '#ef4444', 15);
      boss.skillCooldown = 5.0;
    }
  }
}

function updateKuroBoss(
  state: GameState,
  dt: number,
  audio: SoundEngine,
  cb: BossActionCallbacks
): void {
  const enemy = state.enemy;
  const boss = state.boss;

  boss.skillCooldown -= dt;
  enemy.gauge = Math.min(100, enemy.gauge + dt * (boss.phase === 3 ? 20 : 14));

  // Phase 3: TRANSCENDENCE — Time Cut freezes an active hostile ball mid-air for 0.5s, then blinks it forward!
  if (boss.phase === 3) {
    boss.secondaryCooldown -= dt;
    if (boss.secondaryCooldown <= 0) {
      const candidate = state.balls.find(
        (b) =>
          b.isReal &&
          b.owner === 'enemy' &&
          !b.timeCutDone &&
          b.timeCutFrozen <= 0 &&
          b.y > NET_Y - 50 &&
          b.y < NET_Y + 120 &&
          b.vy > 0
      );
      if (candidate) {
        candidate.timeCutFrozen = 0.5;
        candidate.timeCutDone = true;
        // Aim blink slightly toward player's side with readable trajectory line
        const aimX = Math.max(
          TABLE_LEFT + 40,
          Math.min(TABLE_RIGHT - 40, state.player.x + (Math.random() - 0.5) * 140)
        );
        const angle = Math.atan2(state.player.y - candidate.y, aimX - candidate.x);
        candidate.timeCutDirX = Math.cos(angle);
        candidate.timeCutDirY = Math.max(0.55, Math.sin(angle));
        audio.playTimeCut();
        cb.spawnRing(candidate.x, candidate.y, 90, '#fbbf24');
        cb.spawnFloatText(candidate.x, candidate.y - 24, 'TIME CUT!', '#fbbf24', 16);
        boss.secondaryCooldown = 4.2;
      }
    }
  }

  if (boss.skillCooldown <= 0 && state.balls.length < 4) {
    enemy.gauge = 0;
    const roll = Math.random();
    if (roll < 0.55) {
      // Mirage Serve: 1 real ball with subtle gold glint + 1 fake mirage ball
      const realSide = Math.random() < 0.5 ? -1 : 1;
      const baseSpeed = 520 + (boss.phase - 1) * 35;

      // Real ball (subtle gold glint)
      const realTargetX = Math.max(TABLE_LEFT + 45, Math.min(TABLE_RIGHT - 45, state.player.x + realSide * 110));
      const rAng = Math.atan2(state.player.y - enemy.y, realTargetX - enemy.x);
      cb.spawnBall({
        x: enemy.x,
        y: enemy.y + 20,
        vx: Math.cos(rAng) * baseSpeed,
        vy: Math.abs(Math.sin(rAng) * baseSpeed),
        vz: 230,
        owner: 'enemy',
        kind: 'normal',
        power: 19,
        isReal: true,
        isMirageReal: true,
      });

      // Fake Mirage ball
      const fakeTargetX = Math.max(TABLE_LEFT + 45, Math.min(TABLE_RIGHT - 45, state.player.x - realSide * 120));
      const fAng = Math.atan2(state.player.y - enemy.y, fakeTargetX - enemy.x);
      cb.spawnBall({
        x: enemy.x,
        y: enemy.y + 20,
        vx: Math.cos(fAng) * (baseSpeed * 0.96),
        vy: Math.abs(Math.sin(fAng) * (baseSpeed * 0.96)),
        vz: 230,
        owner: 'enemy',
        kind: 'mirage_fake',
        power: 0,
        isReal: false,
      });

      audio.playPaddleHit(5, true);
      cb.spawnFloatText(enemy.x, enemy.y + 34, 'MIRAGE SERVE!', '#fbbf24', 15);
      boss.skillCooldown = boss.phase === 3 ? 4.4 : 5.4;
    } else {
      // Shadow Drop: fast short net drop shot!
      const dropTargetX = Math.max(TABLE_LEFT + 55, Math.min(TABLE_RIGHT - 55, state.player.x + (Math.random() - 0.5) * 160));
      const dx = dropTargetX - enemy.x;
      const dy = NET_Y + 130 - enemy.y;
      const dist = Math.hypot(dx, dy);
      const spd = 430;
      cb.spawnBall({
        x: enemy.x,
        y: enemy.y + 24,
        vx: (dx / dist) * spd,
        vy: (dy / dist) * spd,
        vz: 145,
        owner: 'enemy',
        kind: 'drop',
        power: 17,
        isReal: true,
        isDropShot: true,
        gravityScale: 1.55,
      });
      audio.playPaddleHit(4, true);
      cb.spawnFloatText(enemy.x, enemy.y + 34, 'SHADOW DROP!', '#a855f7', 15);
      boss.skillCooldown = boss.phase === 3 ? 4.0 : 5.0;
    }
  }
}
