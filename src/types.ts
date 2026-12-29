export const ARENA_W = 720;
export const ARENA_H = 820;

export const TABLE_LEFT = 90;
export const TABLE_RIGHT = 630;
export const TABLE_TOP = 90;
export const TABLE_BOTTOM = 730;
export const TABLE_W = TABLE_RIGHT - TABLE_LEFT;
export const TABLE_H = TABLE_BOTTOM - TABLE_TOP;
export const NET_Y = 410;

export const PLAYER_BASE_Y = 700;
export const ENEMY_BASE_Y = 120;
export const PLAYER_MIN_Y = NET_Y + 95;
export const PLAYER_MAX_Y = TABLE_BOTTOM + 22;
export const ENEMY_MIN_Y = TABLE_TOP - 18;
export const ENEMY_MAX_Y = NET_Y - 95;

export const BASE_PLAYER_HP = 100;
export const STAGE_CLEAR_HEAL = 25;
export const BASE_PADDLE_W = 104;
export const BASE_PADDLE_H = 18;
export const BASE_PLAYER_SPEED = 560;

export type Rarity = 'common' | 'rare' | 'epic' | 'legendary';
export type CardCategory = 'Offense' | 'Trick & Control' | 'Defense & Utility' | 'Legendary Synergy';

export type CardId =
  | 'blazing_paddle'
  | 'heavy_rubber'
  | 'glass_cannon'
  | 'phantom_ball'
  | 'zigzag_spin'
  | 'gravity_net'
  | 'giant_paddle'
  | 'vampiric_smash'
  | 'second_wind'
  | 'time_dilator'
  | 'chain_lightning'
  | 'overcharge_core';

export interface SkillCardDef {
  id: CardId;
  name: string;
  rarity: Rarity;
  category: CardCategory;
  icon: string;
  desc: string;
  shortDesc: string;
  maxStacks: number;
}

export type GameMode = 'start' | 'playing' | 'draft' | 'paused' | 'gameover' | 'victory';
export type BossType = 'none' | 'robo_pong' | 'grandmaster_kuro';

export interface StageConfig {
  stage: number;
  name: string;
  title: string;
  maxHp: number;
  paddleW: number;
  moveSpeed: number;
  reactionDelay: number;
  baseShotSpeed: number;
  spinChance: number;
  dropChance: number;
  smashChance: number;
  accentColor: string;
  isBoss: boolean;
  bossType: BossType;
}

export interface TrailPoint {
  x: number;
  y: number;
  z: number;
  color: string;
  radius: number;
}

export type BallKind =
  | 'normal'
  | 'perfect'
  | 'spin'
  | 'drop'
  | 'fireball'
  | 'laser'
  | 'mirage_fake'
  | 'phantom_decoy';

export interface Ball {
  id: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  radius: number;
  owner: 'player' | 'enemy';
  kind: BallKind;
  power: number;
  isReal: boolean;
  isMirageReal: boolean; // Grandmaster Kuro real ball with subtle gold glint
  ignited: boolean;      // Blazing Paddle fire
  spinAccel: number;     // Lateral Magnus acceleration
  zigzagPending: boolean;// Zig-Zag Spin triggers once after crossing NET_Y
  isDropShot: boolean;
  gravityScale: number;
  empOnBounce: boolean;  // ROBO-PONG Phase 2 EMP Bounce
  empTriggered: boolean;
  piercesGuard: boolean; // Dragon Fireball
  isLaserShot: boolean;  // ROBO-PONG Laser Sight Smash (Perfect Smash triggers Overheat!)
  timeCutFrozen: number; // Grandmaster Kuro Phase 3 Time Cut freeze timer
  timeCutDirX: number;
  timeCutDirY: number;
  timeCutDone: boolean;
  trail: TrailPoint[];
  bounces: number;
  age: number;
}

export interface Fighter {
  x: number;
  y: number;
  vx: number;
  vy: number;
  width: number;
  height: number;
  hp: number;
  maxHp: number;
  gauge: number; // 0..100
  swingTimer: number;    // >0 during active smash swing
  swingKind: 'smash' | 'spin' | 'drop' | null;
  swingCooldown: number;
  flashTimer: number;
  slowTimer: number;
  slowFactor: number;
  burnTimer: number;
  burnTickTimer: number;
  burnDps: number;
  overheatTimer: number; // ROBO-PONG stun + 1.5x dmg taken
  parryTimer: number;    // KURO Phase 2 Counter-Parry active window
  parryCooldown: number;
}

export interface EmpZone {
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
}

export interface GravityWell {
  x: number;
  y: number;
  radius: number;
  strength: number;
  angle: number;
}

export interface LaserTelegraph {
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  timer: number;
  duration: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface ShockwaveRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  life: number;
  maxLife: number;
  lineWidth: number;
}

export interface LightningArc {
  points: Array<{ x: number; y: number }>;
  life: number;
  maxLife: number;
}

export interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  size: number;
  life: number;
  maxLife: number;
}

export interface BossRuntime {
  phase: 1 | 2 | 3;
  skillCooldown: number;
  secondaryCooldown: number;
  rapidFireLeft: number;
  rapidFireDelay: number;
  laserTelegraph: LaserTelegraph | null;
  gravityWell: GravityWell | null;
  empZones: EmpZone[];
  aiDistractTimer: number;
  aiTargetX: number;
  aiTargetY: number;
}

export interface RunStats {
  stagesCleared: number;
  perfectSmashes: number;
  maxRally: number;
  totalDamageDealt: number;
  ultimatesUsed: number;
}

export interface GameState {
  mode: GameMode;
  stageIndex: number; // 0..9
  stageConfig: StageConfig;
  player: Fighter;
  enemy: Fighter;
  balls: Ball[];
  nextBallId: number;
  rallyCount: number;
  playerRallyHits: number; // For Chain Lightning (every 3rd hit)
  cards: Partial<Record<CardId, number>>;
  rerollsLeft: number;
  secondWindUsed: boolean;
  draftOptions: SkillCardDef[];
  boss: BossRuntime;
  particles: Particle[];
  rings: ShockwaveRing[];
  lightningArcs: LightningArc[];
  floatTexts: FloatingText[];
  hitStopTimer: number;
  shakeTimer: number;
  shakeMagnitude: number;
  serveTimer: number;
  serveSide: 'player' | 'enemy';
  bulletTimeActive: boolean;
  bannerTimer: number;
  bannerTitle: string;
  bannerSub: string;
  stats: RunStats;
  elapsed: number;
}
