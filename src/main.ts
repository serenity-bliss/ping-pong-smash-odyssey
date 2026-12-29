import './style.css';
import { SoundEngine } from './audio';
import { GameEngine } from './engine';

function mountQaToolbar(engine: GameEngine): void {
  if (!window.location.search.includes('qa=1')) return;
  const bar = document.createElement('div');
  bar.id = 'qaToolbar';
  bar.style.cssText =
    'position:fixed;bottom:8px;left:50%;transform:translateX(-50%);z-index:99;display:flex;gap:6px;flex-wrap:wrap;background:#0f172a;border:1px solid #38bdf8;padding:6px 10px;border-radius:10px;';

  const addBtn = (label: string, onClick: () => void) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.style.cssText =
      'background:#1e293b;color:#e0f2fe;border:1px solid #38bdf8;border-radius:6px;padding:4px 8px;font-size:11px;font-weight:800;cursor:pointer;';
    b.addEventListener('click', onClick);
    bar.appendChild(b);
  };

  const hook = (window as unknown as Record<string, {
    fillGauge: () => void;
    damageEnemy: (n: number) => void;
    jumpToStage: (n: number) => void;
    grantCard: (id: string) => void;
  }>).__SMASH_ODYSSEY__;

  addBtn('QA: Fill Gauge', () => hook.fillGauge());
  addBtn('QA: Clear Stage', () => hook.damageEnemy(999));
  addBtn('QA: Boss 5 MK.V', () => hook.jumpToStage(5));
  addBtn('QA: Dmg -110', () => hook.damageEnemy(110));
  addBtn('QA: Boss 10 Kuro', () => hook.jumpToStage(10));
  addBtn('QA: Dmg -150', () => hook.damageEnemy(150));
  addBtn('QA: Dmg -130', () => hook.damageEnemy(130));
  addBtn('QA: Grant Synergies', () => {
    hook.grantCard('blazing_paddle');
    hook.grantCard('time_dilator');
    hook.grantCard('chain_lightning');
    hook.grantCard('giant_paddle');
    void engine;
  });

  document.body.appendChild(bar);
}

function bootstrap(): void {
  const canvas = document.getElementById('gameCanvas') as HTMLCanvasElement | null;
  if (!canvas) {
    throw new Error('Could not find #gameCanvas element');
  }
  const audio = new SoundEngine();
  const engine = new GameEngine(canvas, audio);
  mountQaToolbar(engine);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap);
} else {
  bootstrap();
}
