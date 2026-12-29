import {
  NET_Y,
  TABLE_BOTTOM,
  TABLE_LEFT,
  TABLE_RIGHT,
  TABLE_TOP,
  type Ball,
  type Fighter,
  type GameState,
} from './types';
import { computePlayerModifiers } from './cards';
import type { SoundEngine } from './audio';

export const GRAVITY_Z = 960;
export const PERFECT_RING_RADIUS = 72;

export interface PhysicsCallbacks {
  onPlayerHit: (ball: Ball, hitType: 'normal' | 'perfect' | 'spin' | 'drop') => void;
  onEnemyHit: (ball: Ball) => void;
  onBallMissedByPlayer: (ball: Ball) => void;
  onBallMissedByEnemy: (ball: Ball) => void;
  onEmpSpawn: (x: number, y: number) => void;
  onZigZagSnap: (ball: Ball) => void;
  onTimeCutBlink: (ball: Ball) => void;
}

export function getBallColor(ball: Ball): string {
  if (ball.kind === 'fireball') return '#ff5722';
  if (ball.kind === 'laser') return '#f43f5e';
  if (ball.kind === 'phantom_decoy') return '#38bdf8';
  if (ball.kind === 'mirage_fake') return '#a855f7';
  if (ball.ignited) return '#fb923c';
  if (ball.kind === 'perfect') return '#fbbf24';
  if (ball.kind === 'spin') return '#22d3ee';
  if (ball.kind === 'drop') return '#c084fc';
  if (ball.isMirageReal) return '#fde047';
  const spd = Math.hypot(ball.vx, ball.vy);
  if (spd > 700) return '#fb923c';
  if (spd > 540) return '#fde047';
  return '#f8fafc';
}

export function isBallInPerfectZone(ball: Ball, player: Fighter): boolean {
  if (!ball.isReal || ball.vy <= 0) return false;
  const dx = Math.abs(ball.x - player.x);
  const dy = player.y - ball.y;
  const halfReach = player.width * 0.5 + ball.radius + 26;
  return dx <= halfReach && dy >= -18 && dy <= PERFECT_RING_RADIUS + 20;
}

export function isBallApproachingPlayerHitZone(ball: Ball, player: Fighter): boolean {
  if (!ball.isReal || ball.vy <= 0) return false;
  return ball.y >= NET_Y + 65 && ball.y <= player.y + 16;
}

export function stepBallsPhysics(
  state: GameState,
  dt: number,
  audio: SoundEngine,
  cb: PhysicsCallbacks
): void {
  const substeps = 2;
  const subDt = dt / substeps;
  const mods = computePlayerModifiers(state);

  for (let i = state.balls.length - 1; i >= 0; i--) {
    const ball = state.balls[i];
    ball.age += dt;

    // Handle Grandmaster Kuro Phase 3 Time Cut freeze & blink!
    if (ball.timeCutFrozen > 0) {
      ball.timeCutFrozen -= dt;
      if (ball.timeCutFrozen <= 0) {
        const blinkDist = 115;
        ball.x = Math.max(
          TABLE_LEFT + 22,
          Math.min(TABLE_RIGHT - 22, ball.x + ball.timeCutDirX * blinkDist)
        );
        ball.y = Math.min(state.player.y - 45, ball.y + ball.timeCutDirY * blinkDist);
        const extremeSpeed = 830;
        ball.vx = ball.timeCutDirX * extremeSpeed;
        ball.vy = ball.timeCutDirY * extremeSpeed;
        ball.power = Math.max(ball.power, 26);
        cb.onTimeCutBlink(ball);
      }
      continue;
    }

    let removed = false;

    for (let s = 0; s < substeps; s++) {
      const prevY = ball.y;

      // Apply Spin Magnus curve
      if (ball.spinAccel !== 0) {
        ball.vx += ball.spinAccel * subDt;
      }

      // Apply Grandmaster Kuro Phase 2+ Gravity Well bending!
      if (state.boss.gravityWell && ball.kind !== 'fireball') {
        const gw = state.boss.gravityWell;
        const dx = gw.x - ball.x;
        const dy = gw.y - ball.y;
        const dist = Math.hypot(dx, dy);
        if (dist < gw.radius * 1.45 && dist > 16) {
          const pull = (1 - dist / (gw.radius * 1.45)) * gw.strength;
          // Tangential + inward pull for dramatic orbital bending
          const nx = dx / dist;
          const ny = dy / dist;
          ball.vx += (nx * pull * 0.85 - ny * pull * 0.55) * subDt;
          ball.vy += (ny * pull * 0.4 + nx * pull * 0.25) * subDt;
        }
      }

      // Advance position
      ball.x += ball.vx * subDt;
      ball.y += ball.vy * subDt;

      // 2.5D vertical arc physics (Drop Shots & Gravity Net!)
      const effGrav = GRAVITY_Z * ball.gravityScale;
      ball.vz -= effGrav * subDt;
      ball.z += ball.vz * subDt;

      if (ball.z <= 0) {
        ball.z = 0;
        if (Math.abs(ball.vz) > 80) {
          ball.vz = Math.abs(ball.vz) * (ball.isDropShot ? 0.58 : 0.72);
          ball.bounces++;
          if (ball.isReal) {
            const triggerEmp = ball.empOnBounce && !ball.empTriggered && ball.y > NET_Y + 25;
            audio.playTableBounce(triggerEmp);
            if (triggerEmp) {
              ball.empTriggered = true;
              cb.onEmpSpawn(ball.x, ball.y);
            }
          }
          // Drop shot loses forward momentum faster after landing past the net
          if (ball.isDropShot && ball.bounces >= 1) {
            ball.vy *= 0.88;
            ball.vx *= 0.9;
          }
        } else {
          ball.vz = 0;
        }
      }

      // Zig-Zag Spin: sharply reverse/snap horizontal angle once after crossing NET_Y!
      if (ball.zigzagPending && prevY >= NET_Y && ball.y < NET_Y) {
        ball.zigzagPending = false;
        const snapDir = ball.vx >= 0 ? -1 : 1;
        const snapMag = Math.max(240, Math.abs(ball.vx) * 1.45) * mods.zigzagBoost;
        ball.vx = snapDir * Math.min(460, snapMag);
        ball.spinAccel = -ball.spinAccel * 0.65;
        cb.onZigZagSnap(ball);
      }

      // Side wall cushions (keep rallies intense inside neon barriers)
      if (ball.x - ball.radius < TABLE_LEFT) {
        ball.x = TABLE_LEFT + ball.radius;
        ball.vx = Math.abs(ball.vx) * 0.92;
        if (ball.isReal) audio.playTableBounce(false);
      } else if (ball.x + ball.radius > TABLE_RIGHT) {
        ball.x = TABLE_RIGHT - ball.radius;
        ball.vx = -Math.abs(ball.vx) * 0.92;
        if (ball.isReal) audio.playTableBounce(false);
      }

      // Check Player Paddle Collision (when ball moving downward)
      if (ball.vy > 0) {
        const p = state.player;
        const hitX = Math.abs(ball.x - p.x) <= p.width * 0.5 + ball.radius + 6;
        const hitY =
          ball.y + ball.radius >= p.y - p.height * 0.5 - 4 &&
          ball.y - ball.radius <= p.y + p.height * 0.5 + 14;

        if (hitX && hitY) {
          if (!ball.isReal) {
            // Mirage fake ball dissolves cleanly on touch
            state.balls.splice(i, 1);
            removed = true;
            break;
          }
          // Determine hit type based on active swing state
          let hitType: 'normal' | 'perfect' | 'spin' | 'drop' = 'normal';
          if (p.swingTimer > 0 && p.swingKind === 'smash') {
            hitType = 'perfect';
          } else if (p.swingTimer > 0 && p.swingKind === 'spin') {
            hitType = 'spin';
          } else if (p.swingTimer > 0 && p.swingKind === 'drop') {
            hitType = 'drop';
          }
          cb.onPlayerHit(ball, hitType);
          break;
        }
      }

      // Check Enemy Paddle Collision (when ball moving upward)
      if (ball.vy < 0) {
        const e = state.enemy;
        const hitX = Math.abs(ball.x - e.x) <= e.width * 0.5 + ball.radius + 4;
        const hitY =
          ball.y - ball.radius <= e.y + e.height * 0.5 + 4 &&
          ball.y + ball.radius >= e.y - e.height * 0.5 - 12;

        if (hitX && hitY && e.overheatTimer <= 0) {
          if (!ball.isReal) {
            // Phantom decoy vanishes in smoke upon enemy contact
            state.balls.splice(i, 1);
            removed = true;
            break;
          }
          if (ball.piercesGuard) {
            // Dragon Fireball blasts straight through enemy guard!
            cb.onBallMissedByEnemy(ball);
            state.balls.splice(i, 1);
            removed = true;
            break;
          }
          cb.onEnemyHit(ball);
          break;
        }
      }

      // Check Out-of-Bounds / Missed Ball Past Baselines
      if (ball.y > TABLE_BOTTOM + 48) {
        if (ball.isReal) {
          cb.onBallMissedByPlayer(ball);
        }
        state.balls.splice(i, 1);
        removed = true;
        break;
      }
      if (ball.y < TABLE_TOP - 48) {
        if (ball.isReal) {
          cb.onBallMissedByEnemy(ball);
        }
        state.balls.splice(i, 1);
        removed = true;
        break;
      }
    }

    if (removed) continue;

    // Record dynamic trail point
    ball.trail.push({
      x: ball.x,
      y: ball.y,
      z: ball.z,
      color: getBallColor(ball),
      radius: ball.radius,
    });
    const maxTrail = ball.kind === 'fireball' ? 22 : ball.kind === 'perfect' ? 18 : 13;
    if (ball.trail.length > maxTrail) {
      ball.trail.shift();
    }
  }
}
