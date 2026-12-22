import * as THREE from 'three';
import { EnemyArchetype, MechColors, MechLoadout } from '../types';
import { getPartById } from '../data/catalog';
import { getArmorPixelTexture, getEnergyPixelTexture, getFramePixelTexture } from './pixelTextures';

export interface MechRig {
  root: THREE.Group;
  body: THREE.Group;
  rightArm: THREE.Group;
  leftArm: THREE.Group;
  wings: THREE.Group;
  thrusterFlames: THREE.Mesh[];
  meleeBlade: THREE.Mesh;
  muzzlePoint: THREE.Object3D;
  missilePointL: THREE.Object3D;
  missilePointR: THREE.Object3D;
}

function makeMat(tex: THREE.Texture, emissiveHex?: string, emissiveIntensity = 0): THREE.MeshLambertMaterial {
  return new THREE.MeshLambertMaterial({
    map: tex,
    emissive: emissiveHex ? new THREE.Color(emissiveHex) : new THREE.Color(0x000000),
    emissiveIntensity,
  });
}

function makeGlowMat(hex: string): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    map: getEnergyPixelTexture(hex),
  });
}

function box(w: number, h: number, d: number, mat: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  return m;
}

export interface MechStyleSpec {
  headStyle: number;
  coreStyle: number;
  armsStyle: number;
  legsStyle: number;
  wingsStyle: number;
  primaryStyle: number;
  missileStyle: number;
  meleeStyle: number;
  colors: MechColors;
}

export function loadoutToStyleSpec(loadout: MechLoadout): MechStyleSpec {
  return {
    headStyle: getPartById(loadout.head).style,
    coreStyle: getPartById(loadout.core).style,
    armsStyle: getPartById(loadout.arms).style,
    legsStyle: getPartById(loadout.legs).style,
    wingsStyle: getPartById(loadout.wings).style,
    primaryStyle: getPartById(loadout.primary).style,
    missileStyle: getPartById(loadout.missile).style,
    meleeStyle: getPartById(loadout.melee).style,
    colors: loadout.colors,
  };
}

/**
 * Builds a sharply silhouetted, 100% pixel-textured humanoid Valkyrie-Frame mech.
 * Forward direction is -Z (Three.js camera convention).
 */
export function buildValkyrieMech(spec: MechStyleSpec): MechRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const primaryMat = makeMat(getArmorPixelTexture(spec.colors.primary, spec.colors.secondary));
  const secondaryMat = makeMat(getArmorPixelTexture(spec.colors.secondary, spec.colors.primary));
  const frameMat = makeMat(getFramePixelTexture(spec.colors.frame));
  const glowMat = makeGlowMat(spec.colors.energy);

  // --- CORE / TORSO ---
  const coreGroup = new THREE.Group();
  body.add(coreGroup);

  if (spec.coreStyle === 1) {
    // TITAN-CORE: chunky angular fortress chest
    coreGroup.add(box(2.1, 1.9, 1.5, primaryMat, 0, 0.35, 0));
    coreGroup.add(box(2.3, 0.7, 1.65, secondaryMat, 0, 0.85, -0.05));
    coreGroup.add(box(1.1, 0.55, 0.25, glowMat, 0, 0.35, -0.78));
  } else if (spec.coreStyle === 2) {
    // NOVA-REACTOR: twin reactor vents + sleek center
    coreGroup.add(box(1.8, 1.8, 1.4, primaryMat, 0, 0.35, 0));
    coreGroup.add(box(0.5, 0.9, 0.45, secondaryMat, -0.72, 0.55, -0.65));
    coreGroup.add(box(0.5, 0.9, 0.45, secondaryMat, 0.72, 0.55, -0.65));
    coreGroup.add(box(0.32, 0.65, 0.16, glowMat, -0.72, 0.55, -0.88));
    coreGroup.add(box(0.32, 0.65, 0.16, glowMat, 0.72, 0.55, -0.88));
  } else {
    // AEGIS-LIGHT: sleek fighter torso
    coreGroup.add(box(1.75, 1.75, 1.35, primaryMat, 0, 0.35, 0));
    coreGroup.add(box(1.15, 0.7, 1.55, secondaryMat, 0, 0.55, -0.1));
    coreGroup.add(box(0.75, 0.3, 0.2, glowMat, 0, 0.6, -0.86));
  }
  // Waist & Pelvis
  coreGroup.add(box(1.05, 0.6, 0.95, frameMat, 0, -0.68, 0));
  coreGroup.add(box(1.65, 0.62, 1.2, primaryMat, 0, -1.15, 0));
  coreGroup.add(box(0.45, 0.75, 1.3, secondaryMat, 0, -1.2, -0.06)); // center skirt

  // --- HEAD ---
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.65, -0.05);
  body.add(headGroup);

  headGroup.add(box(0.5, 0.32, 0.5, frameMat, 0, -0.25, 0)); // neck
  if (spec.headStyle === 1) {
    // VALKYRIE-X: sharp Gundam/AC-like twin V-fin
    headGroup.add(box(0.95, 0.82, 1.05, primaryMat, 0, 0.15, 0));
    headGroup.add(box(0.75, 0.24, 0.18, glowMat, 0, 0.16, -0.52));
    const finL = box(0.95, 0.14, 0.14, secondaryMat, -0.48, 0.58, -0.45);
    finL.rotation.z = -0.5;
    const finR = box(0.95, 0.14, 0.14, secondaryMat, 0.48, 0.58, -0.45);
    finR.rotation.z = 0.5;
    headGroup.add(finL, finR);
    headGroup.add(box(0.22, 0.42, 0.85, secondaryMat, 0, 0.65, 0.05));
  } else if (spec.headStyle === 2) {
    // CYCLOPS-R: armored mono-eye recon head
    headGroup.add(box(1.1, 0.85, 1.15, primaryMat, 0, 0.15, 0));
    headGroup.add(box(0.92, 0.3, 0.2, frameMat, 0, 0.15, -0.55));
    headGroup.add(box(0.32, 0.24, 0.2, glowMat, 0, 0.15, -0.62));
    headGroup.add(box(0.18, 0.85, 0.18, secondaryMat, 0.48, 0.65, 0.2)); // antenna
  } else if (spec.headStyle === 3) {
    // SERAPH-PRIME: tall crowned command unit
    headGroup.add(box(0.92, 0.86, 1.05, primaryMat, 0, 0.16, 0));
    headGroup.add(box(0.78, 0.22, 0.18, glowMat, 0, 0.18, -0.52));
    headGroup.add(box(0.24, 0.72, 1.25, secondaryMat, 0, 0.72, 0.15));
    headGroup.add(box(0.14, 0.55, 0.14, glowMat, -0.42, 0.68, -0.2));
    headGroup.add(box(0.14, 0.55, 0.14, glowMat, 0.42, 0.68, -0.2));
  } else {
    // KESTREL-01: clean fighter visor
    headGroup.add(box(0.94, 0.78, 1.08, primaryMat, 0, 0.12, 0));
    headGroup.add(box(0.8, 0.26, 0.18, glowMat, 0, 0.14, -0.54));
    headGroup.add(box(0.24, 0.28, 0.9, secondaryMat, 0, 0.58, 0.05));
  }

  // --- SHOULDER MISSILE PODS ---
  const missilePointL = new THREE.Object3D();
  const missilePointR = new THREE.Object3D();
  const podSize = spec.missileStyle === 1 ? [0.75, 0.78, 1.1] : spec.missileStyle === 2 ? [0.85, 0.68, 1.35] : [0.65, 0.62, 1.0];
  const podL = box(podSize[0], podSize[1], podSize[2], secondaryMat, -1.45, 1.48, 0.35);
  const podR = box(podSize[0], podSize[1], podSize[2], secondaryMat, 1.45, 1.48, 0.35);
  const capL = box(podSize[0] * 0.78, podSize[1] * 0.72, 0.14, frameMat, -1.45, 1.48, 0.35 - podSize[2] * 0.5);
  const capR = box(podSize[0] * 0.78, podSize[1] * 0.72, 0.14, frameMat, 1.45, 1.48, 0.35 - podSize[2] * 0.5);
  missilePointL.position.set(-1.45, 1.7, 0.1);
  missilePointR.position.set(1.45, 1.7, 0.1);
  body.add(podL, podR, capL, capR, missilePointL, missilePointR);

  // --- ARMS ---
  const buildArm = (side: -1 | 1): THREE.Group => {
    const arm = new THREE.Group();
    arm.position.set(side * 1.42, 0.9, 0);

    // Shoulder pauldron
    if (spec.armsStyle === 1) {
      // BULWARK-H
      arm.add(box(1.15, 1.05, 1.25, secondaryMat, side * 0.35, 0.2, 0));
      arm.add(box(0.2, 0.8, 0.9, glowMat, side * 0.95, 0.2, 0));
    } else if (spec.armsStyle === 2) {
      // RAZOR-SWEEP
      const wingShoulder = box(1.35, 0.52, 1.1, secondaryMat, side * 0.45, 0.32, 0.05);
      wingShoulder.rotation.z = side * 0.38;
      arm.add(wingShoulder);
    } else {
      // STRIKER-A
      arm.add(box(0.88, 0.78, 0.95, secondaryMat, side * 0.2, 0.16, 0));
    }
    // Upper arm & forearm
    arm.add(box(0.55, 1.05, 0.55, frameMat, side * 0.25, -0.55, 0));
    arm.add(box(0.68, 1.15, 0.75, primaryMat, side * 0.25, -1.35, -0.22));
    return arm;
  };

  const rightArm = buildArm(1);
  const leftArm = buildArm(-1);
  body.add(rightArm, leftArm);

  // Primary Weapon mounted on Right Arm
  const muzzlePoint = new THREE.Object3D();
  const gunGroup = new THREE.Group();
  gunGroup.position.set(0.28, -1.4, -0.75);
  if (spec.primaryStyle === 1) {
    // GATLING
    gunGroup.add(box(0.58, 0.58, 1.25, frameMat, 0, 0, -0.35));
    gunGroup.add(box(0.42, 0.42, 1.55, secondaryMat, 0, 0, -1.55));
    muzzlePoint.position.set(0, 0, -2.4);
  } else if (spec.primaryStyle === 2) {
    // PLASMA CASTER
    gunGroup.add(box(0.54, 0.64, 1.85, primaryMat, 0, 0, -0.7));
    gunGroup.add(box(0.62, 0.24, 1.2, glowMat, 0, 0.12, -1.0));
    muzzlePoint.position.set(0, 0, -1.9);
  } else if (spec.primaryStyle === 3) {
    // RAILGUN
    gunGroup.add(box(0.45, 0.58, 1.35, frameMat, 0, 0, -0.4));
    gunGroup.add(box(0.16, 0.44, 2.5, secondaryMat, -0.16, 0.05, -1.85));
    gunGroup.add(box(0.16, 0.44, 2.5, secondaryMat, 0.16, 0.05, -1.85));
    gunGroup.add(box(0.12, 0.14, 2.3, glowMat, 0, 0.05, -1.85));
    muzzlePoint.position.set(0, 0, -3.2);
  } else {
    // PULSE RIFLE
    gunGroup.add(box(0.42, 0.54, 1.9, frameMat, 0, 0, -0.75));
    gunGroup.add(box(0.48, 0.25, 1.15, secondaryMat, 0, 0.18, -0.55));
    gunGroup.add(box(0.18, 0.18, 0.75, glowMat, 0, 0.02, -1.65));
    muzzlePoint.position.set(0, 0, -2.1);
  }
  gunGroup.add(muzzlePoint);
  rightArm.add(gunGroup);

  // Melee Blade Emitter on Left Arm (hidden/retracted unless slashing)
  leftArm.add(box(0.32, 0.38, 1.05, secondaryMat, -0.35, -1.38, -0.55));
  const bladeLen = spec.meleeStyle === 2 ? 5.2 : spec.meleeStyle === 1 ? 3.2 : 4.1;
  const bladeWidth = spec.meleeStyle === 2 ? 0.52 : 0.24;
  const meleeBlade = box(bladeWidth, 0.16, bladeLen, glowMat, -0.35, -1.38, -1.1 - bladeLen * 0.5);
  meleeBlade.visible = false;
  leftArm.add(meleeBlade);

  // --- LEGS ---
  const buildLeg = (side: -1 | 1): THREE.Group => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.62, -1.45, 0);
    if (spec.legsStyle === 1) {
      // AERO-STRIDE (Reverse-Joint)
      const thigh = box(0.62, 1.35, 0.72, primaryMat, 0, -0.55, -0.18);
      thigh.rotation.x = 0.28;
      const shin = box(0.56, 1.55, 0.68, secondaryMat, 0, -1.75, 0.25);
      shin.rotation.x = -0.32;
      const foot = box(0.65, 0.42, 1.35, frameMat, 0, -2.55, -0.2);
      leg.add(thigh, shin, foot);
    } else if (spec.legsStyle === 2) {
      // FORTRESS-G (Heavy)
      leg.add(box(0.88, 1.3, 0.95, primaryMat, 0, -0.6, 0));
      leg.add(box(1.05, 1.45, 1.15, secondaryMat, 0, -1.85, 0.06));
      leg.add(box(1.12, 0.48, 1.55, frameMat, 0, -2.65, -0.15));
    } else {
      // VANGUARD-L (Standard)
      leg.add(box(0.7, 1.3, 0.8, primaryMat, 0, -0.6, 0));
      leg.add(box(0.76, 1.45, 0.86, secondaryMat, 0, -1.82, 0.08));
      leg.add(box(0.76, 0.42, 1.35, frameMat, 0, -2.6, -0.18));
    }
    // Calf thruster
    leg.add(box(0.36, 0.42, 0.36, frameMat, 0, -1.75, 0.58));
    return leg;
  };
  body.add(buildLeg(-1), buildLeg(1));

  // --- WINGS / BACKPACK THRUSTERS ---
  const wings = new THREE.Group();
  wings.position.set(0, 0.55, 0.85);
  body.add(wings);

  // Core backpack
  wings.add(box(1.5, 1.3, 0.82, frameMat, 0, 0, 0.1));

  const thrusterFlames: THREE.Mesh[] = [];
  const addThruster = (x: number, y: number, z: number, scale = 1) => {
    wings.add(box(0.46 * scale, 0.46 * scale, 0.55 * scale, frameMat, x, y, z));
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.24 * scale, 1.45 * scale, 4),
      glowMat
    );
    flame.rotation.x = Math.PI * 0.5;
    flame.position.set(x, y, z + 0.85 * scale);
    wings.add(flame);
    thrusterFlames.push(flame);
  };

  if (spec.wingsStyle === 1) {
    // SERAPH-6: 6 luminous binders
    for (const side of [-1, 1]) {
      const angles = [0.55, 0.12, -0.32];
      angles.forEach((ang, idx) => {
        const binder = new THREE.Group();
        binder.position.set(side * 0.8, 0.35 - idx * 0.35, 0.25);
        binder.rotation.z = side * ang;
        binder.rotation.y = side * -0.25;
        binder.add(box(2.7 - idx * 0.35, 0.24, 0.55, primaryMat, side * (1.35 - idx * 0.15), 0, 0));
        binder.add(box(2.5 - idx * 0.35, 0.12, 0.22, glowMat, side * (1.35 - idx * 0.15), -0.16, 0.18));
        wings.add(binder);
      });
    }
    addThruster(-0.48, -0.15, 0.45, 1.05);
    addThruster(0.48, -0.15, 0.45, 1.05);
  } else if (spec.wingsStyle === 2) {
    // JET-CLUSTER: 4 heavy thruster pods
    wings.add(box(2.6, 0.85, 0.85, secondaryMat, 0, 0.2, 0.2));
    addThruster(-0.95, 0.35, 0.55, 1.05);
    addThruster(0.95, 0.35, 0.55, 1.05);
    addThruster(-0.55, -0.35, 0.5, 1.15);
    addThruster(0.55, -0.35, 0.5, 1.15);
  } else if (spec.wingsStyle === 3) {
    // ORBIT-HALO: segmented orbital ring
    const ringSegs = 8;
    const radius = 2.35;
    for (let i = 0; i < ringSegs; i++) {
      const a = (i / ringSegs) * Math.PI * 2;
      const seg = box(0.9, 0.3, 0.35, i % 2 === 0 ? primaryMat : secondaryMat, Math.cos(a) * radius, Math.sin(a) * radius + 0.3, 0.45);
      seg.rotation.z = a + Math.PI * 0.5;
      wings.add(seg);
      const glow = box(0.75, 0.14, 0.4, glowMat, Math.cos(a) * (radius - 0.18), Math.sin(a) * (radius - 0.18) + 0.3, 0.45);
      glow.rotation.z = a + Math.PI * 0.5;
      wings.add(glow);
    }
    addThruster(-0.45, -0.1, 0.45, 1.1);
    addThruster(0.45, -0.1, 0.45, 1.1);
  } else {
    // TWIN-DELTA: sleek swept fighter wings
    for (const side of [-1, 1]) {
      const wMain = box(2.8, 0.22, 1.25, primaryMat, side * 1.9, 0.28, 0.35);
      wMain.rotation.z = side * 0.22;
      wMain.rotation.y = side * -0.3;
      const wTrim = box(2.4, 0.16, 0.3, secondaryMat, side * 1.9, 0.34, -0.1);
      wTrim.rotation.z = side * 0.22;
      wTrim.rotation.y = side * -0.3;
      const wSub = box(1.4, 0.18, 0.72, secondaryMat, side * 1.2, -0.45, 0.3);
      wSub.rotation.z = side * -0.3;
      wings.add(wMain, wTrim, wSub);
    }
    addThruster(-0.48, -0.15, 0.45, 1.0);
    addThruster(0.48, -0.15, 0.45, 1.0);
  }

  return {
    root,
    body,
    rightArm,
    leftArm,
    wings,
    thrusterFlames,
    meleeBlade,
    muzzlePoint,
    missilePointL,
    missilePointR,
  };
}

/**
 * Builds distinct pixel-textured enemy units (Drones, Interceptors, Corvettes, Turrets, Bosses).
 */
export function buildEnemyMesh(type: EnemyArchetype, customColors?: MechColors): THREE.Group {
  const g = new THREE.Group();

  const colors: MechColors = customColors ?? {
    primary: type === 'boss_archon' ? '#252b38' : type === 'corvette' ? '#4f5d6b' : '#3a4654',
    secondary: type === 'boss_archon' ? '#d9293e' : type === 'interceptor' ? '#ff7b29' : '#c93846',
    frame: '#1a2029',
    energy: type === 'boss_archon' ? '#ff2442' : '#ff4757',
  };

  const pMat = makeMat(getArmorPixelTexture(colors.primary, colors.secondary));
  const sMat = makeMat(getArmorPixelTexture(colors.secondary, colors.primary));
  const fMat = makeMat(getFramePixelTexture(colors.frame));
  const eMat = makeGlowMat(colors.energy);

  if (type === 'drone') {
    g.add(box(2.2, 1.3, 2.5, pMat, 0, 0, 0));
    g.add(box(4.4, 0.28, 1.2, sMat, 0, 0.1, 0.2));
    g.add(box(1.1, 0.55, 0.35, eMat, 0, 0.05, -1.25));
    g.add(box(0.5, 0.5, 0.6, fMat, -0.65, -0.5, 0.9));
    g.add(box(0.5, 0.5, 0.6, fMat, 0.65, -0.5, 0.9));
  } else if (type === 'interceptor') {
    g.add(box(1.9, 1.2, 4.6, pMat, 0, 0, 0));
    const wingL = box(3.6, 0.24, 1.9, sMat, -2.4, 0, 0.5);
    wingL.rotation.y = 0.35;
    const wingR = box(3.6, 0.24, 1.9, sMat, 2.4, 0, 0.5);
    wingR.rotation.y = -0.35;
    g.add(wingL, wingR);
    g.add(box(0.9, 0.48, 0.85, eMat, 0, 0.35, -1.6));
    g.add(box(0.55, 0.55, 0.5, eMat, -0.55, 0, 2.35));
    g.add(box(0.55, 0.55, 0.5, eMat, 0.55, 0, 2.35));
  } else if (type === 'corvette') {
    g.add(box(6.5, 3.6, 12.5, pMat, 0, 0, 0));
    g.add(box(9.8, 1.2, 6.2, sMat, 0, 0.3, 1.2));
    g.add(box(2.6, 1.8, 3.4, fMat, 0, 2.3, -1.5));
    g.add(box(2.2, 0.55, 0.4, eMat, 0, 2.5, -3.25));
    // Twin missile batteries
    g.add(box(1.8, 1.5, 2.8, sMat, -4.2, 1.4, -0.6));
    g.add(box(1.8, 1.5, 2.8, sMat, 4.2, 1.4, -0.6));
    // Rear glowing engines
    g.add(box(1.6, 1.4, 0.6, eMat, -2.0, 0, 6.4));
    g.add(box(1.6, 1.4, 0.6, eMat, 2.0, 0, 6.4));
  } else if (type === 'turret') {
    g.add(box(6.0, 4.2, 6.0, fMat, 0, 0, 0));
    g.add(box(4.4, 2.6, 4.4, pMat, 0, 3.0, 0));
    g.add(box(1.1, 1.1, 5.2, sMat, -1.3, 3.2, -3.5));
    g.add(box(1.1, 1.1, 5.2, sMat, 1.3, 3.2, -3.5));
    g.add(box(2.2, 1.0, 0.5, eMat, 0, 3.2, -2.25));
  } else if (type === 'boss_archon') {
    // Colossal OMEGA ARCHON // ZERO-WING aerial dreadnought-mecha
    g.add(box(5.6, 6.4, 4.2, pMat, 0, 0, 0));
    g.add(box(3.4, 2.4, 3.0, sMat, 0, 4.4, -0.4));
    g.add(box(2.4, 0.8, 0.6, eMat, 0, 4.5, -1.95)); // crimson visor
    // Massive halo + 6 serrated mega-wings
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const w = box(10.5 - i * 1.5, 0.75, 2.2, i === 1 ? sMat : pMat, side * (7.2 - i * 0.6), 3.6 - i * 2.3, 1.8);
        w.rotation.z = side * (0.42 - i * 0.34);
        w.rotation.y = side * -0.25;
        g.add(w);
        const strip = box(9.5 - i * 1.5, 0.3, 0.5, eMat, side * (7.2 - i * 0.6), 3.2 - i * 2.3, 2.4);
        strip.rotation.z = side * (0.42 - i * 0.34);
        strip.rotation.y = side * -0.25;
        g.add(strip);
      }
      // Heavy weapon arms
      g.add(box(2.6, 5.2, 2.8, fMat, side * 4.4, -0.6, -1.2));
      g.add(box(1.4, 1.6, 6.2, sMat, side * 4.4, -2.0, -4.6));
      g.add(box(0.8, 0.8, 1.2, eMat, side * 4.4, -2.0, -7.8));
    }
    // Lower thruster skirt
    g.add(box(4.8, 4.2, 3.4, fMat, 0, -5.2, 0.3));
    g.add(box(3.2, 1.6, 1.2, eMat, 0, -6.5, 1.9));
  }

  return g;
}

/**
 * Builds the friendly sky-transport carrier "HERON-2" for Escort missions.
 */
export function buildEscortCarrier(): THREE.Group {
  const g = new THREE.Group();
  const hullMat = makeMat(getArmorPixelTexture('#c8d4e0', '#3ef0d0'));
  const trimMat = makeMat(getArmorPixelTexture('#2b5269', '#ff9d2e'));
  const frameMat = makeMat(getFramePixelTexture('#263240'));
  const glowMat = makeGlowMat('#3ef0d0');

  g.add(box(11, 5.2, 24, hullMat, 0, 0, 0));
  g.add(box(17, 1.5, 9, trimMat, 0, 0.5, 2));
  g.add(box(4.5, 3.2, 6, trimMat, 0, 4.0, -3));
  g.add(box(3.8, 0.9, 0.5, glowMat, 0, 4.4, -6.1));
  g.add(box(2.4, 2.2, 1.2, glowMat, -3.5, 0, 12.2));
  g.add(box(2.4, 2.2, 1.2, glowMat, 3.5, 0, 12.2));
  g.add(box(12, 1.4, 14, frameMat, 0, -2.8, 0));
  return g;
}

/**
 * Builds a floating glowing pixel Relay Beacon for Recon missions.
 */
export function buildRelayBeacon(): THREE.Group {
  const g = new THREE.Group();
  const frameMat = makeMat(getFramePixelTexture('#2c3847'));
  const trimMat = makeMat(getArmorPixelTexture('#ff9d2e', '#ffffff'));
  const glowMat = makeGlowMat('#3ef0d0');

  g.add(box(2.8, 8.5, 2.8, frameMat, 0, 0, 0));
  g.add(box(5.6, 1.2, 5.6, trimMat, 0, 2.2, 0));
  g.add(box(5.6, 1.2, 5.6, trimMat, 0, -2.2, 0));
  g.add(box(2.2, 2.2, 2.2, glowMat, 0, 5.5, 0));
  // Tall vertical signal beam
  const beam = new THREE.Mesh(
    new THREE.BoxGeometry(0.65, 58, 0.65),
    new THREE.MeshBasicMaterial({ color: 0x3ef0d0, transparent: true, opacity: 0.45 })
  );
  beam.position.set(0, 34, 0);
  g.add(beam);
  return g;
}
