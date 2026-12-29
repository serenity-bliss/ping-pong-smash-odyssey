import type { CardId, GameState, SkillCardDef } from './types';
import { getCardById, getCardStacks } from './cards';
import { TOWER_STAGES } from './bosses';
import { isBallInPerfectZone } from './physics';

export interface UICallbacks {
  onStartRun: () => void;
  onSelectCard: (cardId: CardId) => void;
  onReroll: () => void;
  onTogglePause: () => void;
  onRestartRun: () => void;
  onToggleAudio: () => void;
  onTriggerUltimate: () => void;
  onTouchAction: (kind: 'smash' | 'spin' | 'drop') => void;
}

export class GameUI {
  private playerHpText = document.getElementById('playerHpText')!;
  private playerHpFill = document.getElementById('playerHpFill')!;
  private playerGaugeText = document.getElementById('playerGaugeText')!;
  private playerGaugeFill = document.getElementById('playerGaugeFill')!;

  private enemyNameText = document.getElementById('enemyNameText')!;
  private enemyHpText = document.getElementById('enemyHpText')!;
  private enemyHpFill = document.getElementById('enemyHpFill')!;
  private enemyGaugeText = document.getElementById('enemyGaugeText')!;
  private enemyGaugeFill = document.getElementById('enemyGaugeFill')!;
  private enemyStatusTag = document.getElementById('enemyStatusTag')!;

  private stageLabel = document.getElementById('stageLabel')!;
  private phaseBadge = document.getElementById('phaseBadge')!;
  private rallyCountText = document.getElementById('rallyCountText')!;
  private ballPowerText = document.getElementById('ballPowerText')!;

  private btnUltimate = document.getElementById('btnUltimate') as HTMLButtonElement;
  private btnAudio = document.getElementById('btnAudio') as HTMLButtonElement;
  private btnPause = document.getElementById('btnPause') as HTMLButtonElement;

  private btnTouchSmash = document.getElementById('btnTouchSmash') as HTMLButtonElement;
  private btnTouchSpin = document.getElementById('btnTouchSpin') as HTMLButtonElement;
  private btnTouchDrop = document.getElementById('btnTouchDrop') as HTMLButtonElement;
  private btnTouchUlt = document.getElementById('btnTouchUlt') as HTMLButtonElement;

  private eventBanner = document.getElementById('eventBanner')!;
  private eventBannerSub = document.getElementById('eventBannerSub')!;
  private eventBannerTitle = document.getElementById('eventBannerTitle')!;

  private startOverlay = document.getElementById('startOverlay')!;
  private draftOverlay = document.getElementById('draftOverlay')!;
  private pauseOverlay = document.getElementById('pauseOverlay')!;
  private endOverlay = document.getElementById('endOverlay')!;

  private draftStageBanner = document.getElementById('draftStageBanner')!;
  private draftCardsGrid = document.getElementById('draftCardsGrid')!;
  private btnReroll = document.getElementById('btnReroll') as HTMLButtonElement;

  private endKicker = document.getElementById('endKicker')!;
  private endTitle = document.getElementById('endTitle')!;
  private endSubtitle = document.getElementById('endSubtitle')!;
  private endStatsGrid = document.getElementById('endStatsGrid')!;

  private towerNodes = document.getElementById('towerNodes')!;
  private towerCountText = document.getElementById('towerCountText')!;
  private collectedCards = document.getElementById('collectedCards')!;
  private cardCountText = document.getElementById('cardCountText')!;

  private lastDeckSignature = '';
  private lastTowerStage = -1;
  private callbacks: UICallbacks;

  constructor(callbacks: UICallbacks) {
    this.callbacks = callbacks;

    document.getElementById('btnStartRun')!.addEventListener('click', () => {
      this.callbacks.onStartRun();
    });
    this.btnReroll.addEventListener('click', () => {
      this.callbacks.onReroll();
    });
    this.btnPause.addEventListener('click', () => {
      this.callbacks.onTogglePause();
    });
    document.getElementById('btnResume')!.addEventListener('click', () => {
      this.callbacks.onTogglePause();
    });
    document.getElementById('btnRestartFromPause')!.addEventListener('click', () => {
      this.callbacks.onRestartRun();
    });
    document.getElementById('btnPlayAgain')!.addEventListener('click', () => {
      this.callbacks.onRestartRun();
    });
    this.btnAudio.addEventListener('click', () => {
      this.callbacks.onToggleAudio();
    });
    this.btnUltimate.addEventListener('click', () => {
      this.callbacks.onTriggerUltimate();
    });

    // Zero-latency multi-touch action buttons for mobile play
    const wireTouchBtn = (el: HTMLButtonElement, fn: () => void) => {
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (!el.disabled) fn();
      });
    };
    wireTouchBtn(this.btnTouchSmash, () => this.callbacks.onTouchAction('smash'));
    wireTouchBtn(this.btnTouchSpin, () => this.callbacks.onTouchAction('spin'));
    wireTouchBtn(this.btnTouchDrop, () => this.callbacks.onTouchAction('drop'));
    wireTouchBtn(this.btnTouchUlt, () => this.callbacks.onTriggerUltimate());
  }

  public setAudioLabel(enabled: boolean): void {
    this.btnAudio.textContent = enabled ? '🔊 SFX' : '🔇 MUTE';
  }

  public syncHUD(state: GameState): void {
    const p = state.player;
    const e = state.enemy;
    const cfg = state.stageConfig;

    // Player HP & Gauge
    const pHpPct = Math.max(0, Math.min(100, (p.hp / p.maxHp) * 100));
    this.playerHpText.textContent = `${Math.ceil(p.hp)} / ${p.maxHp}`;
    this.playerHpFill.style.width = `${pHpPct}%`;

    const pGauge = Math.floor(Math.max(0, Math.min(100, p.gauge)));
    this.playerGaugeText.textContent = `${pGauge}%`;
    this.playerGaugeFill.style.width = `${pGauge}%`;
    this.playerGaugeFill.classList.toggle('ready', pGauge >= 100);
    const ultDisabled = pGauge < 100 || state.mode !== 'playing';
    this.btnUltimate.disabled = ultDisabled;
    this.btnTouchUlt.disabled = ultDisabled;
    this.btnTouchUlt.classList.toggle('ult-ready', !ultDisabled);

    // Highlight mobile Smash button when ball is inside the Perfect Timing Ring!
    const inPerfectWindow =
      state.mode === 'playing' && state.balls.some((b) => isBallInPerfectZone(b, p));
    this.btnTouchSmash.classList.toggle('timing-hot', inPerfectWindow);

    // Enemy HP & Gauge
    const eHpPct = Math.max(0, Math.min(100, (e.hp / e.maxHp) * 100));
    this.enemyNameText.textContent = `${cfg.name} • ${cfg.title}`;
    this.enemyHpText.textContent = `${Math.ceil(e.hp)} / ${e.maxHp}`;
    this.enemyHpFill.style.width = `${eHpPct}%`;

    const eGauge = Math.floor(Math.max(0, Math.min(100, e.gauge)));
    this.enemyGaugeText.textContent = `${eGauge}%`;
    this.enemyGaugeFill.style.width = `${eGauge}%`;
    this.enemyStatusTag.textContent = e.overheatTimer > 0
      ? 'OVERHEAT!'
      : e.parryTimer > 0
        ? 'PARRY!'
        : cfg.isBoss
          ? 'BOSS'
          : 'ENEMY';

    // Stage & Boss Phase
    this.stageLabel.textContent = `STAGE ${cfg.stage} / ${TOWER_STAGES.length}`;
    if (cfg.isBoss) {
      this.phaseBadge.classList.remove('hidden');
      const phaseLabel =
        cfg.bossType === 'robo_pong'
          ? state.boss.phase === 2
            ? 'PHASE 2 • OVERCLOCK'
            : 'PHASE 1'
          : state.boss.phase === 3
            ? 'PHASE 3 • TRANSCEND'
            : state.boss.phase === 2
              ? 'PHASE 2 • VOID'
              : 'PHASE 1';
      this.phaseBadge.textContent = phaseLabel;
    } else {
      this.phaseBadge.classList.add('hidden');
    }

    // Rally & Active Ball Power
    this.rallyCountText.textContent = `RALLY ${state.rallyCount}`;
    const maxBallPwr = state.balls.reduce(
      (max, b) => (b.isReal ? Math.max(max, Math.round(b.power)) : max),
      12
    );
    this.ballPowerText.textContent = `PWR ${maxBallPwr}`;

    // Event Banner
    if (state.bannerTimer > 0) {
      this.eventBanner.classList.remove('hidden');
      this.eventBannerSub.textContent = state.bannerSub;
      this.eventBannerTitle.textContent = state.bannerTitle;
    } else {
      this.eventBanner.classList.add('hidden');
    }

    // Modals Visibility
    this.startOverlay.classList.toggle('hidden', state.mode !== 'start');
    this.draftOverlay.classList.toggle('hidden', state.mode !== 'draft');
    this.pauseOverlay.classList.toggle('hidden', state.mode !== 'paused');
    this.endOverlay.classList.toggle(
      'hidden',
      state.mode !== 'gameover' && state.mode !== 'victory'
    );

    // Sync Sidebar Tower & Deck when changed
    if (this.lastTowerStage !== state.stageIndex) {
      this.lastTowerStage = state.stageIndex;
      this.renderTowerNodes(state.stageIndex);
    }

    const deckSig = JSON.stringify(state.cards) + '|' + state.secondWindUsed;
    if (this.lastDeckSignature !== deckSig) {
      this.lastDeckSignature = deckSig;
      this.renderCollectedCards(state);
    }
  }

  public renderDraftModal(state: GameState, healedAmount: number): void {
    const clearedStage = state.stageIndex + 1;
    this.draftStageBanner.textContent = `STAGE ${clearedStage} CLEARED • +${healedAmount} HP RESTORED`;
    this.btnReroll.disabled = state.rerollsLeft <= 0;
    this.btnReroll.textContent = `🎲 REROLL (${state.rerollsLeft} LEFT)`;

    this.draftCardsGrid.innerHTML = '';
    state.draftOptions.forEach((card: SkillCardDef) => {
      const stacks = getCardStacks(state, card.id);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `skill-card-btn rarity-${card.rarity}`;
      btn.dataset.cardId = card.id;
      btn.innerHTML = `
        <div class="card-top-meta">
          <span class="card-icon">${card.icon}</span>
          <span class="rarity-pill">${card.rarity}</span>
        </div>
        <div class="card-category">${card.category}</div>
        <div class="card-name">${card.name}</div>
        <div class="card-desc">${card.desc}</div>
        ${stacks > 0 ? `<div class="card-stack-note">OWNED x${stacks} → x${stacks + 1}</div>` : ''}
      `;
      btn.addEventListener('click', () => this.callbacks.onSelectCard(card.id));
      this.draftCardsGrid.appendChild(btn);
    });
  }

  public renderEndScreen(state: GameState, victory: boolean): void {
    this.endKicker.textContent = victory ? 'TOWER CONQUERED!' : 'DEFEATED IN ARENA';
    this.endTitle.textContent = victory ? 'SMASH ODYSSEY COMPLETE' : 'GAME OVER';
    this.endSubtitle.textContent = victory
      ? 'You defeated Grandmaster Kuro and mastered the 10-Stage Neon Tower!'
      : `Eliminated on Stage ${state.stageConfig.stage}: ${state.stageConfig.name}.`;

    const totalCards = Object.values(state.cards).reduce((sum, n) => sum + (n ?? 0), 0);
    this.endStatsGrid.innerHTML = `
      <div class="stat-box">
        <div class="stat-box-label">STAGES CLEARED</div>
        <div class="stat-box-val">${state.stats.stagesCleared} / 10</div>
      </div>
      <div class="stat-box">
        <div class="stat-box-label">PERFECT SMASHES</div>
        <div class="stat-box-val">${state.stats.perfectSmashes}</div>
      </div>
      <div class="stat-box">
        <div class="stat-box-label">MAX RALLY</div>
        <div class="stat-box-val">${state.stats.maxRally}</div>
      </div>
      <div class="stat-box">
        <div class="stat-box-label">CARDS DRAFTED</div>
        <div class="stat-box-val">${totalCards}</div>
      </div>
    `;
  }

  private renderTowerNodes(currentIndex: number): void {
    this.towerCountText.textContent = `${currentIndex + 1} / ${TOWER_STAGES.length}`;
    this.towerNodes.innerHTML = '';
    TOWER_STAGES.forEach((st, idx) => {
      const node = document.createElement('div');
      const classes = ['tower-node'];
      if (st.isBoss) classes.push('boss-node');
      if (idx < currentIndex) classes.push('cleared');
      else if (idx === currentIndex) classes.push('current');
      node.className = classes.join(' ');
      node.title = `Stage ${st.stage}: ${st.name} (${st.title})`;
      node.textContent = st.isBoss ? (st.stage === 10 ? '👑' : '🤖') : String(st.stage);
      this.towerNodes.appendChild(node);
    });
  }

  private renderCollectedCards(state: GameState): void {
    const entries = Object.entries(state.cards).filter(([, count]) => (count ?? 0) > 0) as Array<
      [CardId, number]
    >;
    const total = entries.reduce((sum, [, count]) => sum + count, 0);
    this.cardCountText.textContent = `${total} CARD${total === 1 ? '' : 'S'}`;

    if (entries.length === 0) {
      this.collectedCards.innerHTML =
        '<div class="empty-deck">Win Stage 1 to draft your first skill card!</div>';
      return;
    }

    this.collectedCards.innerHTML = '';
    for (const [id, count] of entries) {
      const def = getCardById(id);
      const chip = document.createElement('div');
      chip.className = `collected-chip rarity-${def.rarity}`;
      chip.title = def.desc;
      const spentNote = id === 'second_wind' && state.secondWindUsed ? ' (USED)' : '';
      chip.innerHTML = `
        <span class="collected-chip-icon">${def.icon}</span>
        <div class="collected-chip-body">
          <div class="collected-chip-name">
            <span>${def.name}${spentNote}</span>
            ${count > 1 ? `<span class="stack-badge">x${count}</span>` : ''}
          </div>
          <div class="collected-chip-desc">${def.shortDesc}</div>
        </div>
      `;
      this.collectedCards.appendChild(chip);
    }
  }
}
