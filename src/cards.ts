import type { CardId, GameState, Rarity, SkillCardDef } from './types';

export const CARD_POOL: SkillCardDef[] = [
  // OFFENSE
  {
    id: 'blazing_paddle',
    name: 'Blazing Paddle',
    rarity: 'rare',
    category: 'Offense',
    icon: '🔥',
    desc: 'Perfect Smashes ignite the ball, inflicting Burn damage over time for 3 seconds.',
    shortDesc: 'Perfect Smash ignites (3s Burn DoT)',
    maxStacks: 3,
  },
  {
    id: 'heavy_rubber',
    name: 'Heavy Rubber',
    rarity: 'common',
    category: 'Offense',
    icon: '🧱',
    desc: '+25% base damage on all shots, at the cost of -10% movement speed.',
    shortDesc: '+25% DMG, -10% move speed',
    maxStacks: 4,
  },
  {
    id: 'glass_cannon',
    name: 'Glass Cannon',
    rarity: 'epic',
    category: 'Offense',
    icon: '💥',
    desc: 'Deal 2x damage to enemies, but take 1.5x damage when you miss.',
    shortDesc: 'Deal 2x DMG, take 1.5x DMG',
    maxStacks: 2,
  },

  // TRICK & CONTROL
  {
    id: 'phantom_ball',
    name: 'Phantom Ball',
    rarity: 'epic',
    category: 'Trick & Control',
    icon: '👻',
    desc: 'Perfect Smash spawns 1 decoy clone ball alongside the real ball to bait enemies.',
    shortDesc: 'Perfect Smash spawns decoy clone',
    maxStacks: 2,
  },
  {
    id: 'zigzag_spin',
    name: 'Zig-Zag Spin',
    rarity: 'rare',
    category: 'Trick & Control',
    icon: '⚡',
    desc: 'Spin shots sharply snap and change horizontal angle once after crossing the net.',
    shortDesc: 'Spin shots snap angle past net',
    maxStacks: 3,
  },
  {
    id: 'gravity_net',
    name: 'Gravity Net',
    rarity: 'common',
    category: 'Trick & Control',
    icon: '🧲',
    desc: 'Drop shots fall 40% faster, plunging abruptly just beyond the net.',
    shortDesc: 'Drop shots fall 40% faster',
    maxStacks: 3,
  },

  // DEFENSE & UTILITY
  {
    id: 'giant_paddle',
    name: 'Giant Paddle',
    rarity: 'common',
    category: 'Defense & Utility',
    icon: '🛡️',
    desc: 'Increases your paddle width by +30%, expanding reach and defense.',
    shortDesc: '+30% paddle width',
    maxStacks: 3,
  },
  {
    id: 'vampiric_smash',
    name: 'Vampiric Smash',
    rarity: 'rare',
    category: 'Defense & Utility',
    icon: '🩸',
    desc: 'Heal yourself for 15% of all damage dealt to enemies.',
    shortDesc: 'Heal 15% of damage dealt',
    maxStacks: 3,
  },
  {
    id: 'second_wind',
    name: 'Second Wind',
    rarity: 'legendary',
    category: 'Defense & Utility',
    icon: '🪽',
    desc: 'Revive once per run at 50% HP with a massive shockwave knockback.',
    shortDesc: 'Revive once at 50% HP + shockwave',
    maxStacks: 1,
  },

  // LEGENDARY SYNERGIES
  {
    id: 'time_dilator',
    name: 'Time Dilator',
    rarity: 'legendary',
    category: 'Legendary Synergy',
    icon: '⏳',
    desc: 'Slows time by 50% (bullet time) whenever a hostile ball approaches your hit zone.',
    shortDesc: '50% bullet time near hit zone',
    maxStacks: 1,
  },
  {
    id: 'chain_lightning',
    name: 'Chain Lightning',
    rarity: 'legendary',
    category: 'Legendary Synergy',
    icon: '🌩️',
    desc: 'Every 3rd rally hit zaps the enemy, slowing them and dealing instant shock damage.',
    shortDesc: 'Every 3rd hit zaps & slows enemy',
    maxStacks: 3,
  },
  {
    id: 'overcharge_core',
    name: 'Overcharge Core',
    rarity: 'epic',
    category: 'Legendary Synergy',
    icon: '🔋',
    desc: 'Special Gauge charges 50% faster for rapid Dragon Fireball barrages.',
    shortDesc: '+50% Special Gauge charge speed',
    maxStacks: 3,
  },
];

export function getCardById(id: CardId): SkillCardDef {
  const found = CARD_POOL.find((c) => c.id === id);
  if (!found) throw new Error(`Unknown card id: ${id}`);
  return found;
}

export function getCardStacks(state: GameState, id: CardId): number {
  return state.cards[id] ?? 0;
}

export interface PlayerModifiers {
  damageMult: number;
  damageTakenMult: number;
  moveSpeedMult: number;
  paddleWidthMult: number;
  gaugeChargeMult: number;
  lifestealRatio: number;
  burnDps: number;
  dropGravityMult: number;
  phantomCount: number;
  hasZigZag: boolean;
  zigzagBoost: number;
  hasTimeDilator: boolean;
  chainLightningStacks: number;
  hasSecondWindReady: boolean;
}

export function computePlayerModifiers(state: GameState): PlayerModifiers {
  const heavy = getCardStacks(state, 'heavy_rubber');
  const glass = getCardStacks(state, 'glass_cannon');
  const giant = getCardStacks(state, 'giant_paddle');
  const vamp = getCardStacks(state, 'vampiric_smash');
  const blaze = getCardStacks(state, 'blazing_paddle');
  const grav = getCardStacks(state, 'gravity_net');
  const overcharge = getCardStacks(state, 'overcharge_core');
  const phantom = getCardStacks(state, 'phantom_ball');
  const zigzag = getCardStacks(state, 'zigzag_spin');
  const timeDilator = getCardStacks(state, 'time_dilator');
  const lightning = getCardStacks(state, 'chain_lightning');
  const secondWind = getCardStacks(state, 'second_wind');

  return {
    damageMult: (1 + heavy * 0.25) * Math.pow(2, glass),
    damageTakenMult: Math.pow(1.5, glass),
    moveSpeedMult: Math.max(0.55, Math.pow(0.9, heavy)),
    paddleWidthMult: 1 + giant * 0.3,
    gaugeChargeMult: 1 + overcharge * 0.5,
    lifestealRatio: vamp * 0.15,
    burnDps: blaze > 0 ? 5 + (blaze - 1) * 3 : 0,
    dropGravityMult: 1 + grav * 0.4,
    phantomCount: phantom,
    hasZigZag: zigzag > 0,
    zigzagBoost: 1 + (zigzag - 1) * 0.25,
    hasTimeDilator: timeDilator > 0,
    chainLightningStacks: lightning,
    hasSecondWindReady: secondWind > 0 && !state.secondWindUsed,
  };
}

function rarityWeight(rarity: Rarity, stageNumber: number): number {
  const lateBonus = Math.min(1, stageNumber / 8);
  switch (rarity) {
    case 'common':
      return Math.max(18, 42 - lateBonus * 16);
    case 'rare':
      return 32;
    case 'epic':
      return 18 + lateBonus * 10;
    case 'legendary':
      return 10 + lateBonus * 12;
  }
}

export function rollDraftCards(
  state: GameState,
  excludeIds: CardId[] = []
): SkillCardDef[] {
  const eligible = CARD_POOL.filter((card) => {
    const owned = getCardStacks(state, card.id);
    if (owned >= card.maxStacks) return false;
    if (card.id === 'second_wind' && state.secondWindUsed) return false;
    return true;
  });

  const pool = eligible.filter((c) => !excludeIds.includes(c.id));
  const source = pool.length >= 3 ? [...pool] : [...eligible];
  const picked: SkillCardDef[] = [];

  while (picked.length < 3 && source.length > 0) {
    const totalW = source.reduce(
      (sum, c) => sum + rarityWeight(c.rarity, state.stageIndex + 1),
      0
    );
    let r = Math.random() * totalW;
    let chosenIdx = 0;
    for (let i = 0; i < source.length; i++) {
      r -= rarityWeight(source[i].rarity, state.stageIndex + 1);
      if (r <= 0) {
        chosenIdx = i;
        break;
      }
    }
    picked.push(source[chosenIdx]);
    source.splice(chosenIdx, 1);
  }

  return picked;
}
