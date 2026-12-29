import {
  ARENA_H,
  ARENA_W,
  NET_Y,
  TABLE_BOTTOM,
  TABLE_H,
  TABLE_LEFT,
  TABLE_RIGHT,
  TABLE_TOP,
  TABLE_W,
  type Ball,
  type Fighter,
  type GameState,
} from './types';
import { getBallColor, isBallInPerfectZone, PERFECT_RING_RADIUS } from './physics';
import { getCardStacks } from './cards';

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export class ArenaRenderer {
  private ctx: CanvasRenderingContext2D;

  constructor(canvas: HTMLCanvasElement) {
    const context = canvas.getContext('2d');
    if (!context) throw new Error('2D canvas context unavailable');
    this.ctx = context;
  }

  public render(state: GameState): void {
    const ctx = this.ctx;
    ctx.save();

    // Screen Shake
    if (state.shakeTimer > 0) {
      const mag = state.shakeMagnitude * Math.min(1, state.shakeTimer * 4);
      ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
    }

    // 1. Arena Backdrop
    this.drawBackdrop(ctx, state);

    // 2. 2.5D Neon Arcade Table
    this.drawTable(ctx, state);

    // 3. Floor Effects (EMP Zones, Gravity Well, Perfect Zone Guide)
    this.drawEmpZones(ctx, state);
    this.drawGravityWell(ctx, state);
    this.drawPlayerHitZoneGuide(ctx, state);

    // 4. Net across Center Court
    this.drawNet(ctx, state);

    // 5. Boss Laser Sight Telegraph
    this.drawLaserTelegraph(ctx, state);

    // 6. Fighters (Enemy Top, Player Bottom)
    this.drawEnemyPaddle(ctx, state);
    this.drawPlayerPaddle(ctx, state);

    // 7. Balls, Shadows, Trails & Timing Rings
    for (const ball of state.balls) {
      this.drawBall(ctx, ball, state);
    }

    // 8. Visual FX (Shockwaves, Chain Lightning, Particles, Floating Text)
    this.drawShockwaves(ctx, state);
    this.drawLightningArcs(ctx, state);
    this.drawParticles(ctx, state);
    this.drawFloatingTexts(ctx, state);

    // 9. Bullet Time Vignette & Serve Prompt
    if (state.bulletTimeActive) {
      this.drawBulletTimeOverlay(ctx, state.elapsed);
    }
    if (state.mode === 'playing' && state.serveTimer > 0 && state.bannerTimer <= 0.15) {
      this.drawServeCountdown(ctx, state);
    }

    ctx.restore();
  }

  private drawBackdrop(ctx: CanvasRenderingContext2D, state: GameState): void {
    const bgGrad = ctx.createRadialGradient(
      ARENA_W / 2,
      NET_Y,
      80,
      ARENA_W / 2,
      NET_Y,
      540
    );
    const isOverclock =
      state.stageConfig.bossType === 'robo_pong' && state.boss.phase === 2;
    const isVoid =
      state.stageConfig.bossType === 'grandmaster_kuro' && state.boss.phase >= 2;

    if (isOverclock) {
      bgGrad.addColorStop(0, '#220b15');
      bgGrad.addColorStop(1, '#08050d');
    } else if (isVoid) {
      bgGrad.addColorStop(0, '#180d2e');
      bgGrad.addColorStop(1, '#050610');
    } else {
      bgGrad.addColorStop(0, '#0d1a38');
      bgGrad.addColorStop(1, '#050914');
    }
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, ARENA_W, ARENA_H);

    // Subtle court floor accent frame outside table
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
    ctx.lineWidth = 2;
    roundRect(ctx, 26, 26, ARENA_W - 52, ARENA_H - 52, 22);
    ctx.stroke();
  }

  private drawTable(ctx: CanvasRenderingContext2D, state: GameState): void {
    // Drop shadow beneath 2.5D table
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    roundRect(ctx, TABLE_LEFT + 6, TABLE_TOP + 18, TABLE_W, TABLE_H, 14);
    ctx.fill();

    // 2.5D Table Apron / Thickness
    ctx.fillStyle = '#091836';
    roundRect(ctx, TABLE_LEFT, TABLE_TOP + 10, TABLE_W, TABLE_H, 12);
    ctx.fill();

    // Main Table Surface
    const surfaceGrad = ctx.createLinearGradient(0, TABLE_TOP, 0, TABLE_BOTTOM);
    if (state.stageConfig.bossType === 'grandmaster_kuro' && state.boss.phase >= 2) {
      surfaceGrad.addColorStop(0, '#1b1138');
      surfaceGrad.addColorStop(0.5, '#13183b');
      surfaceGrad.addColorStop(1, '#11224a');
    } else if (state.stageConfig.bossType === 'robo_pong' && state.boss.phase === 2) {
      surfaceGrad.addColorStop(0, '#2a1223');
      surfaceGrad.addColorStop(0.5, '#162044');
      surfaceGrad.addColorStop(1, '#0f2854');
    } else {
      surfaceGrad.addColorStop(0, '#0f2957');
      surfaceGrad.addColorStop(0.5, '#133570');
      surfaceGrad.addColorStop(1, '#0d2652');
    }
    ctx.fillStyle = surfaceGrad;
    roundRect(ctx, TABLE_LEFT, TABLE_TOP, TABLE_W, TABLE_H, 12);
    ctx.fill();

    // Inner Neon Court Lines
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.78)';
    ctx.lineWidth = 3;
    roundRect(ctx, TABLE_LEFT + 6, TABLE_TOP + 6, TABLE_W - 12, TABLE_H - 12, 8);
    ctx.stroke();

    // Center vertical service line
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.32)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(ARENA_W / 2, TABLE_TOP + 8);
    ctx.lineTo(ARENA_W / 2, TABLE_BOTTOM - 8);
    ctx.stroke();

    // Center glowing emblem ring
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.16)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ARENA_W / 2, NET_Y, 64, 0, Math.PI * 2);
    ctx.stroke();

    // Glowing Side Cushion Rails
    ctx.save();
    ctx.shadowColor = '#06b6d4';
    ctx.shadowBlur = 12;
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(TABLE_LEFT, TABLE_TOP + 10);
    ctx.lineTo(TABLE_LEFT, TABLE_BOTTOM - 10);
    ctx.moveTo(TABLE_RIGHT, TABLE_TOP + 10);
    ctx.lineTo(TABLE_RIGHT, TABLE_BOTTOM - 10);
    ctx.stroke();
    ctx.restore();
  }

  private drawNet(ctx: CanvasRenderingContext2D, state: GameState): void {
    // Net shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.fillRect(TABLE_LEFT - 8, NET_Y + 4, TABLE_W + 16, 8);

    // Net mesh strip
    const hasGravityNet = getCardStacks(state, 'gravity_net') > 0;
    ctx.fillStyle = hasGravityNet
      ? 'rgba(192, 132, 252, 0.32)'
      : 'rgba(226, 232, 240, 0.25)';
    ctx.fillRect(TABLE_LEFT - 10, NET_Y - 7, TABLE_W + 20, 14);

    // Crisp top tape of net
    ctx.strokeStyle = hasGravityNet ? '#d8b4fe' : '#f8fafc';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(TABLE_LEFT - 12, NET_Y - 6);
    ctx.lineTo(TABLE_RIGHT + 12, NET_Y - 6);
    ctx.stroke();

    // Net posts (left & right)
    ctx.fillStyle = '#334155';
    roundRect(ctx, TABLE_LEFT - 18, NET_Y - 11, 12, 22, 3);
    ctx.fill();
    roundRect(ctx, TABLE_RIGHT + 6, NET_Y - 11, 12, 22, 3);
    ctx.fill();
  }

  private drawEmpZones(ctx: CanvasRenderingContext2D, state: GameState): void {
    for (const emp of state.boss.empZones) {
      const alpha = Math.min(1, emp.life / 0.8) * 0.75;
      ctx.save();
      const grad = ctx.createRadialGradient(emp.x, emp.y, 6, emp.x, emp.y, emp.radius);
      grad.addColorStop(0, `rgba(56, 189, 248, ${0.42 * alpha})`);
      grad.addColorStop(0.7, `rgba(14, 165, 233, ${0.2 * alpha})`);
      grad.addColorStop(1, 'rgba(14, 165, 233, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(emp.x, emp.y, emp.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = `rgba(125, 211, 252, ${0.85 * alpha})`;
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.arc(emp.x, emp.y, emp.radius * 0.92, state.elapsed * 2, state.elapsed * 2 + Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = `rgba(186, 230, 253, ${alpha})`;
      ctx.font = '800 11px ui-sans-serif, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('EMP SLOW', emp.x, emp.y + 4);
      ctx.restore();
    }
  }

  private drawGravityWell(ctx: CanvasRenderingContext2D, state: GameState): void {
    const gw = state.boss.gravityWell;
    if (!gw) return;

    ctx.save();
    const grad = ctx.createRadialGradient(gw.x, gw.y, 8, gw.x, gw.y, gw.radius);
    grad.addColorStop(0, 'rgba(15, 5, 35, 0.92)');
    grad.addColorStop(0.45, 'rgba(126, 34, 206, 0.45)');
    grad.addColorStop(0.8, 'rgba(168, 85, 247, 0.16)');
    grad.addColorStop(1, 'rgba(168, 85, 247, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(gw.x, gw.y, gw.radius, 0, Math.PI * 2);
    ctx.fill();

    // Orbiting void rings
    for (let r = 0; r < 3; r++) {
      const rad = 26 + r * 30;
      ctx.strokeStyle = r === 0 ? '#f0abfc' : 'rgba(192, 132, 252, 0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(gw.x, gw.y, rad, gw.angle * (r % 2 === 0 ? 1 : -1.2), gw.angle * (r % 2 === 0 ? 1 : -1.2) + Math.PI * 1.35);
      ctx.stroke();
    }

    // Event horizon core
    ctx.fillStyle = '#090414';
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(gw.x, gw.y, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private drawPlayerHitZoneGuide(ctx: CanvasRenderingContext2D, state: GameState): void {
    const p = state.player;
    const anyInPerfect = state.balls.some((b) => isBallInPerfectZone(b, p));

    // Subtle timing zone arc in front of player paddle
    ctx.save();
    ctx.strokeStyle = anyInPerfect
      ? 'rgba(251, 191, 36, 0.65)'
      : 'rgba(34, 211, 238, 0.16)';
    ctx.lineWidth = anyInPerfect ? 2.5 : 1.5;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.arc(p.x, p.y, PERFECT_RING_RADIUS, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  private drawLaserTelegraph(ctx: CanvasRenderingContext2D, state: GameState): void {
    const lt = state.boss.laserTelegraph;
    if (!lt) return;

    const progress = 1 - lt.timer / lt.duration;
    const pulse = 0.55 + Math.sin(state.elapsed * 38) * 0.45;
    ctx.save();
    ctx.strokeStyle = `rgba(244, 63, 94, ${0.4 + progress * 0.6})`;
    ctx.lineWidth = 2 + progress * 5;
    ctx.setLineDash(progress > 0.7 ? [] : [10, 6]);
    ctx.beginPath();
    ctx.moveTo(lt.startX, lt.startY);
    ctx.lineTo(lt.targetX, lt.targetY + 55);
    ctx.stroke();
    ctx.setLineDash([]);

    // Lock-on reticle
    ctx.strokeStyle = `rgba(254, 202, 202, ${pulse})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(lt.targetX, lt.targetY, 26 - progress * 10, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  private drawPlayerPaddle(ctx: CanvasRenderingContext2D, state: GameState): void {
    const p = state.player;
    const hw = p.width / 2;
    const hh = p.height / 2;
    const hasBlaze = getCardStacks(state, 'blazing_paddle') > 0;
    const hasGlass = getCardStacks(state, 'glass_cannon') > 0;

    ctx.save();

    // Active Smash / Spin Swing Arc Visual!
    if (p.swingTimer > 0) {
      const ratio = p.swingTimer / 0.19;
      ctx.strokeStyle = p.swingKind === 'smash' ? `rgba(251, 191, 36, ${ratio})` : `rgba(34, 211, 238, ${ratio})`;
      ctx.lineWidth = 5 * ratio + 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, hw + 18, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    }

    // Shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    roundRect(ctx, p.x - hw + 3, p.y - hh + 8, p.width, p.height, 9);
    ctx.fill();

    // Glow
    ctx.shadowColor = p.flashTimer > 0 ? '#ef4444' : hasBlaze ? '#f97316' : '#06b6d4';
    ctx.shadowBlur = p.gauge >= 100 ? 22 : 14;

    // Paddle Body
    const grad = ctx.createLinearGradient(p.x - hw, p.y, p.x + hw, p.y);
    if (p.flashTimer > 0) {
      grad.addColorStop(0, '#f43f5e');
      grad.addColorStop(1, '#fda4af');
    } else if (hasGlass) {
      grad.addColorStop(0, '#f97316');
      grad.addColorStop(0.5, '#fbbf24');
      grad.addColorStop(1, '#f97316');
    } else {
      grad.addColorStop(0, '#0284c7');
      grad.addColorStop(0.5, '#22d3ee');
      grad.addColorStop(1, '#0284c7');
    }
    ctx.fillStyle = grad;
    roundRect(ctx, p.x - hw, p.y - hh, p.width, p.height, 9);
    ctx.fill();

    // Top strike edge highlight
    ctx.fillStyle = '#ffffff';
    roundRect(ctx, p.x - hw + 8, p.y - hh + 2, p.width - 16, 4, 2);
    ctx.fill();

    // Slowed by EMP visual indicator
    if (p.slowTimer > 0) {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      roundRect(ctx, p.x - hw - 4, p.y - hh - 4, p.width + 8, p.height + 8, 11);
      ctx.stroke();
    }

    // Chain Lightning charge pips below paddle
    if (getCardStacks(state, 'chain_lightning') > 0) {
      const charges = state.playerRallyHits % 3;
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = i < charges ? '#fde047' : 'rgba(148, 163, 184, 0.35)';
        ctx.beginPath();
        ctx.arc(p.x - 14 + i * 14, p.y + hh + 12, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  private drawEnemyPaddle(ctx: CanvasRenderingContext2D, state: GameState): void {
    const e = state.enemy;
    const cfg = state.stageConfig;
    const hw = e.width / 2;
    const hh = e.height / 2;

    ctx.save();

    // Kuro Counter-Parry Shield Arc!
    if (e.parryTimer > 0) {
      ctx.strokeStyle = '#fbbf24';
      ctx.shadowColor = '#a855f7';
      ctx.shadowBlur = 14;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(e.x, e.y, hw + 14, Math.PI * 0.12, Math.PI * 0.88);
      ctx.stroke();

      ctx.shadowBlur = 0;
      ctx.fillStyle = '#fde047';
      ctx.font = '900 11px ui-sans-serif, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('PARRY ACTIVE', e.x, e.y - hh - 10);
    }

    // Shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    roundRect(ctx, e.x - hw + 3, e.y - hh + 8, e.width, e.height, 9);
    ctx.fill();

    // Determine boss / enemy colors
    let mainColor = cfg.accentColor;
    if (cfg.bossType === 'robo_pong' && state.boss.phase === 2) {
      mainColor = '#ef4444';
    }
    if (e.overheatTimer > 0) {
      mainColor = '#f59e0b';
    } else if (e.flashTimer > 0) {
      mainColor = '#ffffff';
    }

    ctx.shadowColor = mainColor;
    ctx.shadowBlur = cfg.isBoss ? 20 : 12;
    ctx.fillStyle = mainColor;
    roundRect(ctx, e.x - hw, e.y - hh, e.width, e.height, 9);
    ctx.fill();

    // Boss special visual details
    if (cfg.bossType === 'robo_pong') {
      // Mechanical twin cannons on ends + optic core
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(e.x - hw + 8, e.y + hh - 2, 12, 10);
      ctx.fillRect(e.x + hw - 20, e.y + hh - 2, 12, 10);
      ctx.fillStyle = state.boss.phase === 2 ? '#fef08a' : '#38bdf8';
      ctx.beginPath();
      ctx.arc(e.x, e.y, 6, 0, Math.PI * 2);
      ctx.fill();
    } else if (cfg.bossType === 'grandmaster_kuro') {
      // Obsidian core with gold trim
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#090714';
      roundRect(ctx, e.x - hw + 6, e.y - hh + 3, e.width - 12, e.height - 6, 6);
      ctx.fill();
      ctx.fillStyle = state.boss.phase === 3 ? '#f43f5e' : '#fbbf24';
      ctx.beginPath();
      ctx.arc(e.x, e.y, 6.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      roundRect(ctx, e.x - hw + 10, e.y + hh - 5, e.width - 20, 3, 2);
      ctx.fill();
    }

    // Status Badges (Burn / Overheat / Slowed)
    const statuses: Array<{ label: string; color: string }> = [];
    if (e.overheatTimer > 0) statuses.push({ label: 'OVERHEAT 1.5x', color: '#fbbf24' });
    if (e.burnTimer > 0) statuses.push({ label: '🔥 BURN', color: '#fb923c' });
    if (e.slowTimer > 0) statuses.push({ label: '⚡ SLOW', color: '#38bdf8' });

    if (statuses.length > 0) {
      ctx.font = '900 11px ui-sans-serif, system-ui, sans-serif';
      ctx.textAlign = 'center';
      statuses.forEach((st, idx) => {
        ctx.fillStyle = st.color;
        ctx.fillText(st.label, e.x, e.y - hh - 10 - idx * 14);
      });
    }

    ctx.restore();
  }

  private drawBall(ctx: CanvasRenderingContext2D, ball: Ball, state: GameState): void {
    const color = getBallColor(ball);
    const visualY = ball.y - ball.z * 0.42;
    const scale = 1 + Math.min(0.45, ball.z / 260);
    const r = ball.radius * scale;

    ctx.save();

    // 1. Dynamic Ball Trail
    for (let i = 0; i < ball.trail.length; i++) {
      const tp = ball.trail[i];
      const t = (i + 1) / ball.trail.length;
      const ty = tp.y - tp.z * 0.42;
      ctx.globalAlpha = t * (ball.isReal ? 0.55 : 0.28);
      ctx.fillStyle = tp.color;
      ctx.beginPath();
      ctx.arc(tp.x, ty, tp.radius * t * 0.95, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 2. Ground Shadow (subtle cue for Mirage Serve: real ball has crisp dark shadow, fake has faint purple shadow)
    ctx.fillStyle = ball.isReal ? 'rgba(0, 0, 0, 0.42)' : 'rgba(168, 85, 247, 0.22)';
    ctx.beginPath();
    ctx.ellipse(ball.x, ball.y + 4, ball.radius * 0.9, ball.radius * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();

    // 3. Timing Ring on approaching real balls near player!
    if (ball.isReal && ball.vy > 0 && ball.y > NET_Y + 40 && ball.y <= state.player.y + 18) {
      const dist = Math.max(0, state.player.y - ball.y);
      const inSweetSpot = isBallInPerfectZone(ball, state.player);
      const ringR = Math.max(r + 5, r + (dist / 260) * 34);
      ctx.strokeStyle = inSweetSpot ? '#fbbf24' : 'rgba(34, 211, 238, 0.65)';
      ctx.lineWidth = inSweetSpot ? 3.2 : 1.8;
      ctx.beginPath();
      ctx.arc(ball.x, visualY, ringR, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 4. Time Cut Freeze Reticle & Blink Preview (Grandmaster Kuro Phase 3)
    if (ball.timeCutFrozen > 0) {
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(ball.x, visualY, r + 14, 0, Math.PI * 2);
      ctx.stroke();

      // Faint blink trajectory vector
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.8)';
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(ball.x, visualY);
      ctx.lineTo(ball.x + ball.timeCutDirX * 145, visualY + ball.timeCutDirY * 145);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // 5. Ball Core Sphere
    ctx.globalAlpha = ball.isReal ? 1 : 0.72;
    ctx.shadowColor = color;
    ctx.shadowBlur = ball.kind === 'fireball' ? 26 : ball.kind === 'perfect' ? 18 : 10;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(ball.x, visualY, r, 0, Math.PI * 2);
    ctx.fill();

    // Inner specular highlight
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.beginPath();
    ctx.arc(ball.x - r * 0.28, visualY - r * 0.28, r * 0.34, 0, Math.PI * 2);
    ctx.fill();

    // Subtle Gold Glint on Kuro's real Mirage Serve ball
    if (ball.isMirageReal) {
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(ball.x, visualY, r + 4, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Blazing fire ring if ignited
    if (ball.ignited || ball.kind === 'fireball') {
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(ball.x, visualY, r + 3 + Math.sin(state.elapsed * 30) * 1.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawShockwaves(ctx: CanvasRenderingContext2D, state: GameState): void {
    for (const ring of state.rings) {
      const alpha = Math.max(0, ring.life / ring.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = ring.lineWidth * alpha + 1;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, ring.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawLightningArcs(ctx: CanvasRenderingContext2D, state: GameState): void {
    for (const arc of state.lightningArcs) {
      if (arc.points.length < 2) continue;
      const alpha = Math.max(0, arc.life / arc.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = 16;
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(arc.points[0].x, arc.points[0].y);
      for (let i = 1; i < arc.points.length; i++) {
        ctx.lineTo(arc.points[i].x, arc.points[i].y);
      }
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawParticles(ctx: CanvasRenderingContext2D, state: GameState): void {
    for (const p of state.particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * alpha + 0.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawFloatingTexts(ctx: CanvasRenderingContext2D, state: GameState): void {
    ctx.save();
    ctx.textAlign = 'center';
    for (const ft of state.floatTexts) {
      const alpha = Math.min(1, Math.max(0, ft.life / (ft.maxLife * 0.65)));
      ctx.globalAlpha = alpha;
      ctx.font = `900 ${ft.size}px ui-sans-serif, system-ui, sans-serif`;
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(4, 7, 16, 0.9)';
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.restore();
  }

  private drawBulletTimeOverlay(ctx: CanvasRenderingContext2D, elapsed: number): void {
    ctx.save();
    const grad = ctx.createRadialGradient(
      ARENA_W / 2,
      ARENA_H / 2,
      ARENA_W * 0.3,
      ARENA_W / 2,
      ARENA_H / 2,
      ARENA_H * 0.62
    );
    grad.addColorStop(0, 'rgba(6, 182, 212, 0)');
    grad.addColorStop(1, `rgba(6, 182, 212, ${0.22 + Math.sin(elapsed * 8) * 0.04})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, ARENA_W, ARENA_H);

    ctx.fillStyle = '#67e8f9';
    ctx.font = '900 12px ui-sans-serif, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('⏳ TIME DILATOR • 50% SLOW-MO', ARENA_W / 2, TABLE_BOTTOM + 44);
    ctx.restore();
  }

  private drawServeCountdown(ctx: CanvasRenderingContext2D, state: GameState): void {
    ctx.save();
    ctx.fillStyle = 'rgba(6, 10, 22, 0.72)';
    roundRect(ctx, ARENA_W / 2 - 110, NET_Y - 22, 220, 44, 12);
    ctx.fill();
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 16px ui-sans-serif, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      state.serveSide === 'player' ? 'SERVING...' : 'INCOMING SERVE!',
      ARENA_W / 2,
      NET_Y + 6
    );
    ctx.restore();
  }
}

export function createPaddleSnapshot(f: Fighter): Fighter {
  return { ...f };
}
