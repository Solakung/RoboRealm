export type Language = 'th' | 'en';
export type PixelQuality = 'chunky' | 'retro' | 'crisp';
export type CameraMode = 'tps' | 'cockpit';
export type GameScreen = 'title' | 'hangar' | 'sortie' | 'briefing' | 'combat' | 'debrief';

export interface BilingualText {
  th: string;
  en: string;
}

export type PartSlot = 'head' | 'core' | 'arms' | 'legs' | 'wings' | 'primary' | 'missile' | 'melee';

export interface PartBonus {
  ap?: number;
  speed?: number;
  en?: number;
  firepower?: number;
  fcs?: number;
}

export interface PartDefinition {
  id: string;
  slot: PartSlot;
  name: string;
  code: string;
  desc: BilingualText;
  cost: number;
  style: number; // geometry variant index
  bonus: PartBonus;
  // Weapon-specific parameters
  weaponStats?: {
    damage: number;
    fireRate: number; // shots per second or cooldown
    projectileSpeed: number;
    maxLocks?: number;
    burstCount?: number;
    spread?: number;
    range?: number;
    color?: string;
    kind?:
      | 'rifle'
      | 'gatling'
      | 'plasma'
      | 'rail'
      | 'shotgun'
      | 'beam'
      | 'swarm'
      | 'micro'
      | 'heavy'
      | 'saber'
      | 'twin'
      | 'greatsword'
      | 'bunker'
      | 'lance';
  };
}

export interface MechColors {
  primary: string;
  secondary: string;
  frame: string;
  energy: string;
}

export interface TuneConfig {
  durability: number; // 0..40
  mobility: number;   // 0..40
  thruster: number;   // 0..40
  firepower: number;  // 0..40
  fcs: number;        // 0..40
}

export interface MechLoadout {
  head: string;
  core: string;
  arms: string;
  legs: string;
  wings: string;
  primary: string;
  missile: string;
  melee: string;
  colors: MechColors;
  tune: TuneConfig;
}

export interface ComputedMechStats {
  maxAp: number;
  cruiseSpeed: number;
  boostSpeed: number;
  quickBoostSpeed: number;
  turnRate: number;
  maxEn: number;
  enRegen: number;
  quickBoostCost: number;
  primaryDamageMult: number;
  meleeDamageMult: number;
  missileDamageMult: number;
  maxLocks: number;
  lockInterval: number; // seconds per lock
  missileReload: number;
  tuneUsed: number;
  tuneBudget: number;
}

export type PortraitId =
  | 'iris'
  | 'vex'
  | 'kestrel'
  | 'redline'
  | 'bastion'
  | 'mirage'
  | 'solaris'
  | 'archon';

export interface RadioMessage {
  speaker: string;
  portrait: PortraitId;
  text: BilingualText;
  duration?: number;
}

export type SkyTheme = 'dawn' | 'storm' | 'crimson' | 'orbit' | 'colosseum';

export type EnemyArchetype =
  | 'drone'
  | 'interceptor'
  | 'corvette'
  | 'turret'
  | 'rival'
  | 'boss_archon';

export interface MissionWave {
  trigger: 'start' | 'clear_prev' | 'beacons_half' | 'beacons_done';
  radio?: RadioMessage;
  spawns: Array<{
    type: EnemyArchetype;
    count: number;
    distance: number;
    altitude: number;
    spread?: number;
    rivalId?: string;
    name?: string;
  }>;
}

export type MissionObjectiveType = 'exterminate' | 'recon' | 'escort' | 'duel' | 'boss';

export interface MissionDefinition {
  id: string;
  code: string;
  mode: 'campaign' | 'arena';
  arenaRank?: string;
  title: BilingualText;
  subtitle: BilingualText;
  objectiveType: MissionObjectiveType;
  objectiveLabel: BilingualText;
  briefing: BilingualText;
  sky: SkyTheme;
  reward: number;
  unlockPartId?: string;
  beaconCount?: number;
  escortHp?: number;
  parTimeSec: number;
  introRadio: RadioMessage[];
  waves: MissionWave[];
  victoryRadio: RadioMessage;
}

export interface RivalProfile {
  id: string;
  callsign: string;
  frameName: string;
  portrait: PortraitId;
  rank: string;
  ap: number;
  speed: number;
  aggressiveness: number;
  missileCount: number;
  loadout: {
    headStyle: number;
    coreStyle: number;
    armsStyle: number;
    legsStyle: number;
    wingsStyle: number;
    colors: MechColors;
  };
  introQuote: BilingualText;
  lowHpQuote: BilingualText;
  defeatQuote: BilingualText;
}

export interface CombatResult {
  missionId: string;
  victory: boolean;
  timeSec: number;
  apPercent: number;
  kills: number;
  rank: 'S' | 'A' | 'B' | 'C' | 'F';
  creditsEarned: number;
  unlockedPartName?: string;
}

export interface GameSettings {
  lang: Language;
  pixelQuality: PixelQuality;
  scanlines: boolean;
  sfxVolume: number;
  bgmVolume: number;
  invertY: boolean;
  forceTouchControls: boolean;
  sensitivity: number;
}

export interface OpenWorldProgress {
  collectedCrates: string[];
  capturedRelays: string[];
  defeatedBosses: string[];
}

export interface SaveData {
  credits: number;
  unlockedParts: string[];
  loadout: MechLoadout;
  squadLoadouts?: MechLoadout[];
  activeSquadIndex?: number;
  achievements?: string[];
  missionRanks: Record<string, 'S' | 'A' | 'B' | 'C'>;
  arenaClears: string[];
  openWorld: OpenWorldProgress;
  settings: GameSettings;
}
