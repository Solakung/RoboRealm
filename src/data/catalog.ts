import { ComputedMechStats, MechColors, MechLoadout, PartDefinition, PartSlot } from '../types';

export const TUNE_BUDGET = 100;
export const TUNE_MAX_PER_STAT = 40;

export const PARTS_CATALOG: PartDefinition[] = [
  // HEADS
  {
    id: 'head_kestrel',
    slot: 'head',
    name: 'KESTREL-01',
    code: 'HD-K01',
    desc: { th: 'หัวมาตรฐานพร้อมไวเซอร์กว้าง (Cockpit: จอเล็งมาตรฐาน)', en: 'Balanced tactical visor unit (Cockpit: Standard Fighter Optics).' },
    cost: 0,
    style: 0,
    bonus: { fcs: 2 },
  },
  {
    id: 'head_valkyrie',
    slot: 'head',
    name: 'VALKYRIE-X',
    code: 'HD-VX2',
    desc: { th: 'หัวติดครีบ V-Fin คู่ เพิ่มความเร็วล็อกเป้า (Cockpit: กรอบเล็ง V-Crest)', en: 'Dual V-fin ace head with faster lock-on (Cockpit: V-Crest Visor HUD).' },
    cost: 900,
    style: 1,
    bonus: { fcs: 4, speed: 1 },
  },
  {
    id: 'head_cyclops',
    slot: 'head',
    name: 'CYCLOPS-R',
    code: 'HD-CR4',
    desc: { th: 'หัวเกราะหนาตาเดียว (Cockpit: เซนเซอร์สแกนตาเดียว Mono-Eye)', en: 'Armored mono-eye recon head (Cockpit: Sweeping Mono-Eye Scanner).' },
    cost: 1100,
    style: 2,
    bonus: { ap: 4, fcs: 2 },
  },
  {
    id: 'head_seraph',
    slot: 'head',
    name: 'SERAPH-PRIME',
    code: 'HD-SP9',
    desc: { th: 'หัวบัญชาการติดหงอนคู่ (Cockpit: แถบพลังงานคู่ Seraph Crown)', en: 'Command crest head with extra EN (Cockpit: Dual Crown Telemetry).' },
    cost: 1800,
    style: 3,
    bonus: { en: 4, fcs: 3 },
  },

  // CORES
  {
    id: 'core_aegis',
    slot: 'core',
    name: 'AEGIS-LIGHT',
    code: 'CR-AL1',
    desc: { th: 'ลำตัวแอโรไดนามิก (Cockpit: ห้องนักบินเครื่องบินรบ HOTAS คันโยกคู่)', en: 'Sleek aero torso (Cockpit: Fighter-Jet Canopy & HOTAS Sticks).' },
    cost: 0,
    style: 0,
    bonus: { speed: 2, en: 2 },
  },
  {
    id: 'core_titan',
    slot: 'core',
    name: 'TITAN-CORE',
    code: 'CR-TC5',
    desc: { th: 'ลำตัวเกราะเหลี่ยมหนา (Cockpit: ห้องบังคับเกราะหนักสลักหมุด + คันเร่งคู่)', en: 'Armored chest block (Cockpit: Heavy Riveted Bunker & Twin Lever).' },
    cost: 1200,
    style: 1,
    bonus: { ap: 6 },
  },
  {
    id: 'core_nova',
    slot: 'core',
    name: 'NOVA-REACTOR',
    code: 'CR-NR8',
    desc: { th: 'ลำตัวเตาปฏิกรณ์คู่ (Cockpit: จอพาโนรามา 360° ไร้เสาบังตา)', en: 'Twin-vent output core (Cockpit: Panoramic 360° Linear Monitor).' },
    cost: 1900,
    style: 2,
    bonus: { en: 5, speed: 2 },
  },

  // ARMS
  {
    id: 'arms_striker',
    slot: 'arms',
    name: 'STRIKER-A',
    code: 'AM-S01',
    desc: { th: 'แขนมาตรฐานตอบสนองไว คุมแรงถีบปืนได้ดี', en: 'Agile manipulator arms tuned for crisp recoil recovery.' },
    cost: 0,
    style: 0,
    bonus: { firepower: 2 },
  },
  {
    id: 'arms_bulwark',
    slot: 'arms',
    name: 'BULWARK-H',
    code: 'AM-BH3',
    desc: { th: 'เกราะไหล่ใหญ่ดุดัน เสริมความทนทานและพลังโจมตี', en: 'Heavy boxy shoulder pauldrons with extra armor & recoil dampers.' },
    cost: 1100,
    style: 1,
    bonus: { ap: 4, firepower: 3 },
  },
  {
    id: 'arms_razor',
    slot: 'arms',
    name: 'RAZOR-SWEEP',
    code: 'AM-RS7',
    desc: { th: 'เกราะไหล่ทรงปีกแหลม เสริมความเร็วและการฟันดาบ', en: 'Swept aerodynamic blades on shoulders for agile dogfights.' },
    cost: 1650,
    style: 2,
    bonus: { speed: 3, firepower: 3 },
  },

  // LEGS
  {
    id: 'legs_vanguard',
    slot: 'legs',
    name: 'VANGUARD-L',
    code: 'LG-V01',
    desc: { th: 'ขาสองข้างมาตรฐานทรงสมดุล ติดท่อไอพ่นน่อง', en: 'Standard bipedal thrusters with balanced aerial stabilizers.' },
    cost: 0,
    style: 0,
    bonus: { speed: 2 },
  },
  {
    id: 'legs_aero',
    slot: 'legs',
    name: 'AERO-STRIDE',
    code: 'LG-AS4',
    desc: { th: 'ขาข้อต่อย้อน (Reverse-Joint) ดีดตัวและแดชได้เฉียบคม', en: 'Reverse-joint digitigrade legs built for explosive quick-boosts.' },
    cost: 1300,
    style: 1,
    bonus: { speed: 5, en: 2 },
  },
  {
    id: 'legs_fortress',
    slot: 'legs',
    name: 'FORTRESS-G',
    code: 'LG-FG6',
    desc: { th: 'ขาเกราะหนักบูสเตอร์คู่ เพิ่มความอึดและความนิ่ง', en: 'Heavy wide-stance armored boots with high-capacity dampeners.' },
    cost: 1500,
    style: 2,
    bonus: { ap: 6, en: 1 },
  },

  // WINGS / THRUSTERS
  {
    id: 'wings_delta',
    slot: 'wings',
    name: 'TWIN-DELTA',
    code: 'WG-TD1',
    desc: { th: 'ปีกเครื่องบินรบคู่ พุ่งแหวกอากาศได้เสถียร', en: 'Swept fighter delta wings with twin main vector nozzles.' },
    cost: 0,
    style: 0,
    bonus: { speed: 2, en: 2 },
  },
  {
    id: 'wings_seraph',
    slot: 'wings',
    name: 'SERAPH-6',
    code: 'WG-S6X',
    desc: { th: 'ปีกพลังงาน 6 แฉก สไตล์หุ่นเอซสุดอลังการ', en: 'Six-binder luminous energy wings inspired by orbital aces.' },
    cost: 2200,
    style: 1,
    bonus: { speed: 4, en: 4 },
  },
  {
    id: 'wings_cluster',
    slot: 'wings',
    name: 'JET-CLUSTER',
    code: 'WG-JC4',
    desc: { th: 'แผงท่อไอพ่น 4 กระบอก เน้นแรงขับมหาศาล', en: 'Quad heavy vernier thruster rack for raw acceleration.' },
    cost: 1400,
    style: 2,
    bonus: { en: 5, ap: 2 },
  },
  {
    id: 'wings_halo',
    slot: 'wings',
    name: 'ORBIT-HALO',
    code: 'WG-OH9',
    desc: { th: 'วงแหวนพลังงานวงโคจร เพิ่มความคล่องตัวทุกทิศทาง', en: 'Segmented orbital halo accelerator ring with 360-degree thrust.' },
    cost: 2600,
    style: 3,
    bonus: { speed: 4, fcs: 4 },
  },

  // PRIMARY WEAPONS
  {
    id: 'wpn_rifle',
    slot: 'primary',
    name: 'AR-77 PULSE RIFLE',
    code: 'WP-R77',
    desc: { th: 'ปืนไรเฟิลอัตโนมัติความเร็วกระสุนสูง ยิงแม่นต่อเนื่อง', en: 'Reliable rapid-fire kinetic pulse rifle with crisp muzzle velocity.' },
    cost: 0,
    style: 0,
    bonus: {},
    weaponStats: {
      kind: 'rifle',
      damage: 22,
      fireRate: 7.5,
      projectileSpeed: 290,
      spread: 0.012,
      range: 420,
      color: '#ffd24c',
    },
  },
  {
    id: 'wpn_gatling',
    slot: 'primary',
    name: 'VULCAN-6 GATLING',
    code: 'WP-G06',
    desc: { th: 'ปืนกลโรตารีสาดห่ากระสุนรัวสุดมันส์', en: 'High-RPM rotary cannon that floods the sky with tracer rounds.' },
    cost: 1400,
    style: 1,
    bonus: {},
    weaponStats: {
      kind: 'gatling',
      damage: 13,
      fireRate: 15,
      projectileSpeed: 270,
      spread: 0.028,
      range: 360,
      color: '#ff9436',
    },
  },
  {
    id: 'wpn_plasma',
    slot: 'primary',
    name: 'ION-BURST CASTER',
    code: 'WP-P40',
    desc: { th: 'ปืนพลาสมาพลังทำลายสูง ยิงเป็นก้อนพลังงานสีฟ้าอมเขียว', en: 'High-impact cyan plasma bolts that shred heavy armor.' },
    cost: 1900,
    style: 2,
    bonus: {},
    weaponStats: {
      kind: 'plasma',
      damage: 46,
      fireRate: 3.4,
      projectileSpeed: 245,
      spread: 0.008,
      range: 400,
      color: '#3ef0d0',
    },
  },
  {
    id: 'wpn_rail',
    slot: 'primary',
    name: 'LANCE RAILGUN',
    code: 'WP-RL9',
    desc: { th: 'เรลกันความเร็วเหนือเสียง เจาะเกราะบอสได้ในนัดเดียว', en: 'Hypersonic electromagnetic railgun built to punch through bosses.' },
    cost: 2500,
    style: 3,
    bonus: {},
    weaponStats: {
      kind: 'rail',
      damage: 98,
      fireRate: 1.55,
      projectileSpeed: 460,
      spread: 0.002,
      range: 520,
      color: '#7cf7ff',
    },
  },
  {
    id: 'wpn_shotgun',
    slot: 'primary',
    name: 'FLAK-6 SCATTERGUN',
    code: 'WP-SG6',
    desc: { th: 'ปืนลูกซองหุ่นรบ สาดกระสุนกระจาย 6 นัด ทำลายเกราะระยะใกล้รุนแรงมาก!', en: 'Heavy mecha scattergun blasting a 6-pellet spread that shreds close targets.' },
    cost: 1200,
    style: 4,
    bonus: {},
    weaponStats: {
      kind: 'shotgun',
      damage: 24,
      burstCount: 6,
      fireRate: 1.75,
      projectileSpeed: 260,
      spread: 0.095,
      range: 240,
      color: '#ffae3b',
    },
  },
  {
    id: 'wpn_beam',
    slot: 'primary',
    name: 'HYPER BEAM CANNON',
    code: 'WP-BC8',
    desc: { th: 'ปืนใหญ่ลำแสงพลังงานสูง ยิงลำแสงพลาสมาขนาดมหึมาทะลุเป้าหมาย!', en: 'Gundam-class heavy beam cannon firing colossal high-output plasma beams.' },
    cost: 2600,
    style: 5,
    bonus: {},
    weaponStats: {
      kind: 'beam',
      damage: 135,
      fireRate: 1.15,
      projectileSpeed: 390,
      spread: 0.003,
      range: 520,
      color: '#ff4cf0',
    },
  },

  // MISSILE PODS
  {
    id: 'msl_swarm6',
    slot: 'missile',
    name: 'SWARM-6 POD',
    code: 'MS-S06',
    desc: { th: 'มิสไซล์ล็อกหลายเป้า 6 นัด วงโค้งสวย ไล่ตามศัตรูแม่นยำ', en: '6-cell curved homing missile pod with crisp tracking arcs.' },
    cost: 0,
    style: 0,
    bonus: {},
    weaponStats: {
      kind: 'swarm',
      damage: 44,
      fireRate: 1,
      projectileSpeed: 150,
      maxLocks: 6,
      color: '#ff9d2e',
    },
  },
  {
    id: 'msl_micro12',
    slot: 'missile',
    name: 'ITANO-12 MICRO',
    code: 'MS-M12',
    desc: { th: 'ฝูงไมโครมิสไซล์สูงสุด 12 นัด! สาดห่ามิสไซล์เต็มท้องฟ้า', en: '12-cell micro-missile barrage for maximum sky-filling salvos.' },
    cost: 1850,
    style: 1,
    bonus: {},
    weaponStats: {
      kind: 'micro',
      damage: 29,
      fireRate: 1,
      projectileSpeed: 165,
      maxLocks: 12,
      color: '#ff5263',
    },
  },
  {
    id: 'msl_heavy4',
    slot: 'missile',
    name: 'VALKYRIE HEAVY-4',
    code: 'MS-H04',
    desc: { th: 'หัวรบหนัก 4 ลูก แรงระเบิดมหาศาล เหมาะกับสู้บอสและอารีน่า', en: '4 heavy warhead torpedoes dealing massive burst damage to aces.' },
    cost: 2100,
    style: 2,
    bonus: {},
    weaponStats: {
      kind: 'heavy',
      damage: 88,
      fireRate: 1,
      projectileSpeed: 138,
      maxLocks: 4,
      color: '#ffd23f',
    },
  },

  // MELEE BLADES & CLOSE-COMBAT ARMS
  {
    id: 'mel_saber',
    slot: 'melee',
    name: 'PLASMA SABER',
    code: 'ML-S01',
    desc: { th: 'ดาบพลังงานพุ่งฟันระยะประชิด พุ่งล็อกเป้าอัตโนมัติ (กด Q/F)', en: 'High-output energy saber with homing lunge dash (Q/F).' },
    cost: 0,
    style: 0,
    bonus: {},
    weaponStats: {
      kind: 'saber',
      damage: 145,
      fireRate: 1.4,
      projectileSpeed: 0,
      range: 56,
      color: '#3ef0d0',
    },
  },
  {
    id: 'mel_twin',
    slot: 'melee',
    name: 'TWIN FANG BLADE',
    code: 'ML-TF2',
    desc: { th: 'มีดพลาสมาคู่ คูลดาวน์ไว พุ่งเข้าฟันซ้ำได้ต่อเนื่อง', en: 'Rapid-cycling dual energy daggers for relentless close combat.' },
    cost: 1350,
    style: 1,
    bonus: {},
    weaponStats: {
      kind: 'twin',
      damage: 118,
      fireRate: 0.85,
      projectileSpeed: 0,
      range: 52,
      color: '#ff9d2e',
    },
  },
  {
    id: 'mel_great',
    slot: 'melee',
    name: 'SOLAR GREATSWORD',
    code: 'ML-SG9',
    desc: { th: 'ดาบใหญ่คลื่นความร้อน ฟันกวาดวงกว้างและแรงมหาศาล', en: 'Massive broad energy blade with wide cleave radius and lethal burst.' },
    cost: 2200,
    style: 2,
    bonus: {},
    weaponStats: {
      kind: 'greatsword',
      damage: 225,
      fireRate: 1.95,
      projectileSpeed: 0,
      range: 68,
      color: '#ff425b',
    },
  },
  {
    id: 'mel_bunker',
    slot: 'melee',
    name: 'TITAN PILE BUNKER',
    code: 'ML-PB5',
    desc: { th: 'หมุดเหล็กกระแทกเจาะเกราะ พุ่งอัดระเบิดแรงกระแทกปลิดชีพบอสในทีเดียว!', en: 'Explosive pneumatic Pile Bunker delivering devastating armor-piercing spikes!' },
    cost: 1750,
    style: 3,
    bonus: {},
    weaponStats: {
      kind: 'bunker',
      damage: 290,
      fireRate: 2.2,
      projectileSpeed: 0,
      range: 46,
      color: '#ffd23f',
    },
  },
  {
    id: 'mel_lance',
    slot: 'melee',
    name: 'HYPER BEAM LANCE',
    code: 'ML-BL7',
    desc: { th: 'หอกลำแสงระยะไกลพิเศษ พุ่งเสียบทะลุศัตรูจากระยะ 80 เมตร!', en: 'Long-reach energy lance that lunges through targets from extreme range!' },
    cost: 2000,
    style: 4,
    bonus: {},
    weaponStats: {
      kind: 'lance',
      damage: 195,
      fireRate: 1.6,
      projectileSpeed: 0,
      range: 82,
      color: '#4ce8ff',
    },
  },
];

export const PAINT_PRESETS: Array<{ name: string; colors: MechColors }> = [
  {
    name: 'KESTREL STD',
    colors: { primary: '#dfe6ee', secondary: '#ff9d2e', frame: '#2c3745', energy: '#3ef0d0' },
  },
  {
    name: 'CRIMSON ACE',
    colors: { primary: '#c92e3d', secondary: '#f2c14e', frame: '#241b21', energy: '#ffe169' },
  },
  {
    name: 'NIGHT OPS',
    colors: { primary: '#253242', secondary: '#4f6d8a', frame: '#131921', energy: '#3ef0d0' },
  },
  {
    name: 'DESERT SAND',
    colors: { primary: '#c9ad7f', secondary: '#6b4c35', frame: '#332d27', energy: '#ff8a2b' },
  },
  {
    name: 'STRATUM GOLD',
    colors: { primary: '#e3b341', secondary: '#fff1c9', frame: '#2e2920', energy: '#4ce8ff' },
  },
  {
    name: 'EMERALD SPEC',
    colors: { primary: '#396b59', secondary: '#a8d5ba', frame: '#1c2623', energy: '#ff6b35' },
  },
  {
    name: 'GOLD CHROME',
    colors: { primary: '#f5c542', secondary: '#fff1b8', frame: '#2b2416', energy: '#3ef0d0' },
  },
];

export const DEFAULT_LOADOUT: MechLoadout = {
  head: 'head_kestrel',
  core: 'core_aegis',
  arms: 'arms_striker',
  legs: 'legs_vanguard',
  wings: 'wings_delta',
  primary: 'wpn_rifle',
  missile: 'msl_swarm6',
  melee: 'mel_saber',
  colors: { ...PAINT_PRESETS[0].colors },
  tune: {
    durability: 20,
    mobility: 20,
    thruster: 20,
    firepower: 20,
    fcs: 20,
  },
};

export function createStarterSquad(primaryLoadout: MechLoadout): MechLoadout[] {
  const clone = (l: MechLoadout): MechLoadout => ({
    ...l,
    colors: { ...l.colors },
    tune: { ...l.tune },
  });
  return [
    clone(primaryLoadout),
    // Slot 2: PHANTOM-X (Hyper-Agility Reverse-Joint Striker!)
    {
      head: 'head_valkyrie',
      core: 'core_aegis',
      arms: 'arms_razor',
      legs: 'legs_aero',
      wings: 'wings_seraph',
      primary: 'wpn_shotgun',
      missile: 'msl_micro12',
      melee: 'mel_twin',
      colors: { primary: '#1e2c3d', secondary: '#3ef0d0', frame: '#121820', energy: '#7cf7ff' },
      tune: { durability: 10, mobility: 36, thruster: 28, firepower: 18, fcs: 8 },
    },
    // Slot 3: TITAN-REX (Heavy Siege Fortress!)
    {
      head: 'head_cyclops',
      core: 'core_titan',
      arms: 'arms_bulwark',
      legs: 'legs_fortress',
      wings: 'wings_delta',
      primary: 'wpn_gatling',
      missile: 'msl_heavy4',
      melee: 'mel_bunker',
      colors: { primary: '#5e2329', secondary: '#f5c542', frame: '#1f1c1c', energy: '#ff9d2e' },
      tune: { durability: 36, mobility: 8, thruster: 18, firepower: 26, fcs: 12 },
    },
  ];
}

export function getPartById(id: string): PartDefinition {
  return PARTS_CATALOG.find((p) => p.id === id) ?? PARTS_CATALOG[0];
}

export function getPartsBySlot(slot: PartSlot): PartDefinition[] {
  return PARTS_CATALOG.filter((p) => p.slot === slot);
}

/**
 * Computes final combat performance following the OMEGA PHENEX design:
 * Parts give minor 2-6% silhouette flavor bonuses, while TUNE drives the real build stats.
 */
export function computeMechStats(loadout: MechLoadout): ComputedMechStats {
  const equipped = [
    getPartById(loadout.head),
    getPartById(loadout.core),
    getPartById(loadout.arms),
    getPartById(loadout.legs),
    getPartById(loadout.wings),
  ];

  let bonusAp = 0;
  let bonusSpeed = 0;
  let bonusEn = 0;
  let bonusFire = 0;
  let bonusFcs = 0;

  for (const p of equipped) {
    bonusAp += p.bonus.ap ?? 0;
    bonusSpeed += p.bonus.speed ?? 0;
    bonusEn += p.bonus.en ?? 0;
    bonusFire += p.bonus.firepower ?? 0;
    bonusFcs += p.bonus.fcs ?? 0;
  }

  const t = loadout.tune;
  const tuneUsed = t.durability + t.mobility + t.thruster + t.firepower + t.fcs;

  const missilePart = getPartById(loadout.missile);
  const baseLocks = missilePart.weaponStats?.maxLocks ?? 6;
  const extraLocks = Math.floor((t.fcs + bonusFcs * 0.5) / 14);

  return {
    maxAp: Math.round(900 + t.durability * 30 + bonusAp * 10),
    cruiseSpeed: 54 + t.mobility * 0.95 + bonusSpeed * 0.6,
    boostSpeed: 98 + t.mobility * 1.45 + bonusSpeed * 0.85,
    quickBoostSpeed: 168 + t.mobility * 2.1 + bonusSpeed * 1.2,
    turnRate: 2.3 + t.mobility * 0.035 + bonusSpeed * 0.015,
    maxEn: Math.round(100 + t.thruster * 2.5 + bonusEn * 1.5),
    enRegen: 36 + t.thruster * 1.05 + bonusEn * 0.65,
    quickBoostCost: Math.max(14, 28 - t.thruster * 0.28),
    primaryDamageMult: 0.85 + t.firepower * 0.02 + bonusFire * 0.008,
    meleeDamageMult: 0.85 + t.firepower * 0.024 + bonusFire * 0.01,
    missileDamageMult: 0.85 + t.fcs * 0.015 + t.firepower * 0.01,
    maxLocks: Math.min(14, baseLocks + extraLocks),
    lockInterval: Math.max(0.065, 0.19 - t.fcs * 0.0028 - bonusFcs * 0.0015),
    missileReload: Math.max(1.5, 3.6 - t.fcs * 0.042),
    tuneUsed,
    tuneBudget: TUNE_BUDGET,
  };
}
