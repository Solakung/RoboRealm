import * as THREE from 'three';
import { EnemyArchetype, MechColors, MechLoadout } from '../types';
import { getPartById } from '../data/catalog';
import { getArmorPixelTexture, getEnergyPixelTexture, getFramePixelTexture } from './pixelTextures';

export interface LimbRig {
  hip: THREE.Group;
  knee: THREE.Group;
  ankle: THREE.Group;
}

export interface ArmRig {
  shoulder: THREE.Group;
  elbow: THREE.Group;
}

export interface MechRig {
  root: THREE.Group;
  body: THREE.Group; // pelvis/waist root for overall tilt & bob
  torso: THREE.Group;
  head: THREE.Group;
  rightArm: ArmRig;
  leftArm: ArmRig;
  leftLeg: LimbRig;
  rightLeg: LimbRig;
  wings: THREE.Group;
  leftWingPivot: THREE.Group;
  rightWingPivot: THREE.Group;
  thrusterFlames: THREE.Mesh[];
  footThrusterFlames: THREE.Mesh[];
  meleeBlade: THREE.Mesh;
  muzzlePoint: THREE.Object3D;
  missilePointL: THREE.Object3D;
  missilePointR: THREE.Object3D;
  animPhase: number;
}

export interface MechAnimParams {
  mode: 'hangar' | 'title' | 'combat';
  timeSec: number;
  grounded: boolean;
  speedRatio: number; // 0..1+
  moveLocalX: number; // -1..1 (right positive)
  moveLocalZ: number; // -1..1 (forward positive)
  moveLocalY: number; // -1..1 (up positive)
  pitchRad: number;
  boosting: boolean;
  quickBoosting: boolean;
  ecoThrusting?: boolean;
  afterburnerClimb?: boolean;
  pullupRatio?: number; // 0..1 fighter-jet high-G dive pull-up arc
  pullupIntensity?: number; // 0..1 intensity from entry dive speed
  falling?: boolean;
  velY?: number;
  landingRatio?: number; // 0..1 touchdown knee-bend crouch shock absorber
  recoil: number; // 0..1
  meleeTimer: number; // >0 when slashing
  meleeDuration?: number; // total duration of current slash
  meleeComboStep?: number; // 0 = horizontal, 1 = rising uppercut, 2 = 360 spin finisher
  overdriveCutinRatio?: number; // 0..1 during Genshin/WuWa-style Overdrive burst cutscene
  groundSkating?: boolean; // Armored Core ground hover-skate boost across hills/decks
  yawRate?: number; // rad/s turn rate for aerodynamic banking roll
  heavyLanding?: boolean; // high-velocity meteor touchdown slam
  coreStyle?: number; // 0 = Aegis, 1 = Titan, 2 = Nova
  legStyle?: number; // 0 = Bipedal, 1 = Reverse-Joint, 2 = Fortress Heavy
  torsoTwistRad?: number; // independent upper-body swivel relative to lower-body legYaw!
  slopePitch?: number; // grounded terrain forward slope pitch rad
  slopeRoll?: number; // grounded terrain lateral slope roll rad
  brakingRatio?: number; // 0..1 counter-thruster skid/air-brake intensity
  assaultBoosting?: boolean; // AC6 supersonic horizontal Assault Boost cruise
  boostKickRatio?: number; // 0..1 AC6 flying thruster Boost Kick attack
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

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * Math.min(1, t);
}

function easeOutCubic(x: number): number {
  const t = Math.max(0, Math.min(1, x));
  return 1 - Math.pow(1 - t, 3);
}

function easeInOutQuad(x: number): number {
  const t = Math.max(0, Math.min(1, x));
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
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
 * Builds an articulated, multi-joint 100% pixel-textured humanoid Valkyrie-Frame mech.
 * Separate shoulder/elbow, hip/knee/ankle, waist/torso, head, and wing-flap pivots
 * enable fluid walking, aerial hovering, jet-boost leaning, strafing, recoil, and blade slashes.
 * Forward direction is -Z.
 */
export function buildValkyrieMech(spec: MechStyleSpec): MechRig {
  const root = new THREE.Group();
  const body = new THREE.Group(); // Pelvis level
  root.add(body);

  const primaryMat = makeMat(getArmorPixelTexture(spec.colors.primary, spec.colors.secondary));
  const secondaryMat = makeMat(getArmorPixelTexture(spec.colors.secondary, spec.colors.primary));
  const frameMat = makeMat(getFramePixelTexture(spec.colors.frame));
  const glowMat = makeGlowMat(spec.colors.energy);

  // --- PELVIS / WAIST BASE ---
  body.add(box(1.55, 0.52, 1.12, primaryMat, 0, -0.78, 0));
  body.add(box(0.46, 0.72, 1.24, secondaryMat, 0, -0.84, -0.06)); // center skirt
  // Side hip armor flaps
  const skirtL = box(0.24, 0.65, 0.95, secondaryMat, -0.92, -0.92, 0.02);
  skirtL.rotation.z = -0.18;
  const skirtR = box(0.24, 0.65, 0.95, secondaryMat, 0.92, -0.92, 0.02);
  skirtR.rotation.z = 0.18;
  body.add(skirtL, skirtR);

  // --- ARTICULATED TORSO (pivots at waist) ---
  const torso = new THREE.Group();
  torso.position.set(0, -0.46, 0);
  body.add(torso);

  // Waist mechanical joint cylinder
  torso.add(box(0.95, 0.54, 0.85, frameMat, 0, 0.18, 0));

  if (spec.coreStyle === 1) {
    // TITAN-CORE: chunky angular fortress chest
    torso.add(box(2.05, 1.65, 1.48, primaryMat, 0, 1.05, 0));
    torso.add(box(2.22, 0.62, 1.62, secondaryMat, 0, 1.48, -0.05));
    torso.add(box(1.05, 0.48, 0.22, glowMat, 0, 1.05, -0.78));
  } else if (spec.coreStyle === 2) {
    // NOVA-REACTOR: twin reactor vents
    torso.add(box(1.78, 1.62, 1.38, primaryMat, 0, 1.05, 0));
    torso.add(box(0.48, 0.85, 0.42, secondaryMat, -0.7, 1.22, -0.62));
    torso.add(box(0.48, 0.85, 0.42, secondaryMat, 0.7, 1.22, -0.62));
    torso.add(box(0.3, 0.6, 0.14, glowMat, -0.7, 1.22, -0.84));
    torso.add(box(0.3, 0.6, 0.14, glowMat, 0.7, 1.22, -0.84));
  } else {
    // AEGIS-LIGHT: sleek fighter torso
    torso.add(box(1.7, 1.58, 1.32, primaryMat, 0, 1.05, 0));
    torso.add(box(1.12, 0.66, 1.52, secondaryMat, 0, 1.22, -0.1));
    torso.add(box(0.72, 0.28, 0.2, glowMat, 0, 1.26, -0.86));
  }

  // --- ARTICULATED HEAD ---
  const head = new THREE.Group();
  head.position.set(0, 2.02, -0.05);
  torso.add(head);

  head.add(box(0.46, 0.34, 0.46, frameMat, 0, -0.06, 0)); // neck joint
  if (spec.headStyle === 1) {
    // VALKYRIE-X: sharp twin V-fin
    head.add(box(0.92, 0.78, 1.02, primaryMat, 0, 0.36, 0));
    head.add(box(0.74, 0.22, 0.18, glowMat, 0, 0.37, -0.51));
    const finL = box(0.95, 0.14, 0.14, secondaryMat, -0.48, 0.78, -0.45);
    finL.rotation.z = -0.5;
    const finR = box(0.95, 0.14, 0.14, secondaryMat, 0.48, 0.78, -0.45);
    finR.rotation.z = 0.5;
    head.add(finL, finR);
    head.add(box(0.22, 0.4, 0.85, secondaryMat, 0, 0.84, 0.05));
  } else if (spec.headStyle === 2) {
    // CYCLOPS-R: mono-eye recon
    head.add(box(1.06, 0.82, 1.12, primaryMat, 0, 0.36, 0));
    head.add(box(0.88, 0.28, 0.2, frameMat, 0, 0.36, -0.54));
    head.add(box(0.32, 0.22, 0.2, glowMat, 0, 0.36, -0.6));
    head.add(box(0.16, 0.85, 0.16, secondaryMat, 0.46, 0.86, 0.2));
  } else if (spec.headStyle === 3) {
    // SERAPH-PRIME: crowned command
    head.add(box(0.9, 0.84, 1.02, primaryMat, 0, 0.38, 0));
    head.add(box(0.76, 0.22, 0.18, glowMat, 0, 0.4, -0.5));
    head.add(box(0.22, 0.7, 1.22, secondaryMat, 0, 0.92, 0.15));
    head.add(box(0.14, 0.52, 0.14, glowMat, -0.42, 0.88, -0.2));
    head.add(box(0.14, 0.52, 0.14, glowMat, 0.42, 0.88, -0.2));
  } else {
    // KESTREL-01: clean fighter visor
    head.add(box(0.92, 0.76, 1.06, primaryMat, 0, 0.34, 0));
    head.add(box(0.78, 0.25, 0.18, glowMat, 0, 0.36, -0.53));
    head.add(box(0.24, 0.28, 0.88, secondaryMat, 0, 0.78, 0.05));
  }

  // --- SHOULDER MISSILE PODS (attached to torso) ---
  const missilePointL = new THREE.Object3D();
  const missilePointR = new THREE.Object3D();
  const podSize =
    spec.missileStyle === 1
      ? [0.72, 0.74, 1.08]
      : spec.missileStyle === 2
        ? [0.82, 0.65, 1.32]
        : [0.62, 0.58, 0.98];
  const podL = box(podSize[0], podSize[1], podSize[2], secondaryMat, -1.35, 2.02, 0.35);
  const podR = box(podSize[0], podSize[1], podSize[2], secondaryMat, 1.35, 2.02, 0.35);
  const capL = box(podSize[0] * 0.78, podSize[1] * 0.72, 0.14, frameMat, -1.35, 2.02, 0.35 - podSize[2] * 0.5);
  const capR = box(podSize[0] * 0.78, podSize[1] * 0.72, 0.14, frameMat, 1.35, 2.02, 0.35 - podSize[2] * 0.5);
  missilePointL.position.set(-1.35, 2.25, 0.1);
  missilePointR.position.set(1.35, 2.25, 0.1);
  torso.add(podL, podR, capL, capR, missilePointL, missilePointR);

  // --- ARTICULATED ARMS (Shoulder -> Upper Arm -> Elbow -> Forearm) ---
  const buildArticulatedArm = (side: -1 | 1): ArmRig => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 1.32, 1.56, 0);
    torso.add(shoulder);

    // Shoulder joint ball/drum
    shoulder.add(box(0.46, 0.46, 0.46, frameMat, 0, 0, 0));

    // Shoulder pauldron
    if (spec.armsStyle === 1) {
      shoulder.add(box(1.12, 0.98, 1.2, secondaryMat, side * 0.42, 0.18, 0));
      shoulder.add(box(0.18, 0.74, 0.85, glowMat, side * 1.0, 0.18, 0));
    } else if (spec.armsStyle === 2) {
      const wingShoulder = box(1.32, 0.46, 1.05, secondaryMat, side * 0.52, 0.28, 0.05);
      wingShoulder.rotation.z = side * 0.36;
      shoulder.add(wingShoulder);
    } else {
      shoulder.add(box(0.84, 0.72, 0.9, secondaryMat, side * 0.32, 0.16, 0));
    }

    // Upper Arm (clearly separated from torso)
    shoulder.add(box(0.48, 0.98, 0.48, frameMat, side * 0.36, -0.58, 0));
    shoulder.add(box(0.56, 0.62, 0.56, primaryMat, side * 0.36, -0.54, 0));

    // Elbow pivot
    const elbow = new THREE.Group();
    elbow.position.set(side * 0.36, -1.14, 0);
    shoulder.add(elbow);

    // Elbow joint drum
    elbow.add(box(0.44, 0.4, 0.44, frameMat, 0, 0, 0));
    // Forearm + wrist guard
    elbow.add(box(0.62, 1.08, 0.68, primaryMat, 0, -0.58, -0.06));
    elbow.add(box(0.68, 0.34, 0.74, secondaryMat, 0, -0.95, -0.08));
    // Hand manipulator
    elbow.add(box(0.42, 0.36, 0.46, frameMat, 0, -1.24, -0.08));

    return { shoulder, elbow };
  };

  const rightArm = buildArticulatedArm(1);
  const leftArm = buildArticulatedArm(-1);

  // Primary Weapon mounted cleanly on Right Forearm/Hand
  const muzzlePoint = new THREE.Object3D();
  const gunGroup = new THREE.Group();
  gunGroup.position.set(0.06, -1.18, -0.45);
  if (spec.primaryStyle === 1) {
    // GATLING
    gunGroup.add(box(0.54, 0.54, 1.2, frameMat, 0, 0, -0.35));
    gunGroup.add(box(0.4, 0.4, 1.55, secondaryMat, 0, 0, -1.55));
    muzzlePoint.position.set(0, 0, -2.4);
  } else if (spec.primaryStyle === 2) {
    // PLASMA CASTER
    gunGroup.add(box(0.5, 0.6, 1.8, primaryMat, 0, 0, -0.7));
    gunGroup.add(box(0.58, 0.22, 1.15, glowMat, 0, 0.12, -1.0));
    muzzlePoint.position.set(0, 0, -1.9);
  } else if (spec.primaryStyle === 3) {
    // RAILGUN
    gunGroup.add(box(0.44, 0.54, 1.3, frameMat, 0, 0, -0.4));
    gunGroup.add(box(0.15, 0.42, 2.45, secondaryMat, -0.15, 0.05, -1.85));
    gunGroup.add(box(0.15, 0.42, 2.45, secondaryMat, 0.15, 0.05, -1.85));
    gunGroup.add(box(0.12, 0.14, 2.25, glowMat, 0, 0.05, -1.85));
    muzzlePoint.position.set(0, 0, -3.2);
  } else if (spec.primaryStyle === 4) {
    // FLAK-6 SCATTERGUN (Wide twin-bore mecha shotgun)
    gunGroup.add(box(0.66, 0.58, 1.45, frameMat, 0, 0, -0.5));
    gunGroup.add(box(0.76, 0.36, 1.1, secondaryMat, 0, 0.08, -1.25));
    gunGroup.add(box(0.24, 0.24, 0.45, glowMat, -0.18, 0.08, -1.85));
    gunGroup.add(box(0.24, 0.24, 0.45, glowMat, 0.18, 0.08, -1.85));
    muzzlePoint.position.set(0, 0, -2.1);
  } else if (spec.primaryStyle === 5) {
    // HYPER BEAM CANNON (Oversized Gundam-class heavy cannon)
    gunGroup.add(box(0.74, 0.78, 2.6, primaryMat, 0, 0.1, -0.85));
    gunGroup.add(box(0.84, 0.42, 1.9, secondaryMat, 0, 0.22, -1.4));
    gunGroup.add(box(0.42, 0.42, 2.1, glowMat, 0, 0.1, -2.1));
    muzzlePoint.position.set(0, 0.1, -3.35);
  } else {
    // PULSE RIFLE
    gunGroup.add(box(0.4, 0.5, 1.85, frameMat, 0, 0, -0.72));
    gunGroup.add(box(0.46, 0.24, 1.1, secondaryMat, 0, 0.18, -0.55));
    gunGroup.add(box(0.18, 0.18, 0.72, glowMat, 0, 0.02, -1.62));
    muzzlePoint.position.set(0, 0, -2.08);
  }
  gunGroup.add(muzzlePoint);
  rightArm.elbow.add(gunGroup);

  // Left Forearm Shield/Emitter + Melee Weapon (Saber / Twin / Greatsword / Pile Bunker / Beam Lance)
  if (spec.meleeStyle === 3) {
    // TITAN PILE BUNKER: heavy armored pneumatic ram housing
    leftArm.elbow.add(box(0.68, 0.72, 2.15, secondaryMat, -0.34, -0.82, -0.65));
    leftArm.elbow.add(box(0.76, 0.44, 0.9, frameMat, -0.34, -0.82, -1.45));
  } else {
    leftArm.elbow.add(box(0.24, 0.85, 0.92, secondaryMat, -0.38, -0.68, -0.25));
  }
  const bladeLen =
    spec.meleeStyle === 4 ? 6.6 : spec.meleeStyle === 2 ? 5.2 : spec.meleeStyle === 3 ? 3.8 : spec.meleeStyle === 1 ? 3.3 : 4.2;
  const bladeWidth = spec.meleeStyle === 2 ? 0.52 : spec.meleeStyle === 3 ? 0.34 : 0.24;
  const bladeH = spec.meleeStyle === 3 || spec.meleeStyle === 4 ? 0.32 : 0.16;
  const meleeBlade = box(bladeWidth, bladeH, bladeLen, glowMat, -0.34, -0.92, -0.95 - bladeLen * 0.5);
  meleeBlade.visible = false;
  leftArm.elbow.add(meleeBlade);

  // Shared Multi-Layer Turbo Jet Materials (for Backpack + Foot/Calf Vernier Thrusters!)
  const thrusterFlames: THREE.Mesh[] = [];
  const footThrusterFlames: THREE.Mesh[] = [];
  const outerJetMat = new THREE.MeshBasicMaterial({
    color: spec.colors.energy,
    transparent: true,
    opacity: 0.72,
  });
  const coreJetMat = new THREE.MeshBasicMaterial({
    color: '#ffffff',
    transparent: true,
    opacity: 0.95,
  });
  const afterburnerHaloMat = new THREE.MeshBasicMaterial({
    color: '#ff9d2e',
    transparent: true,
    opacity: 0.48,
  });

  const makeFootJetCone = (scale: number): THREE.Mesh => {
    const outerGeo = new THREE.ConeGeometry(0.26 * scale, 1.85 * scale, 6);
    outerGeo.translate(0, 0.92 * scale, 0);
    const flame = new THREE.Mesh(outerGeo, outerJetMat);

    const coreGeo = new THREE.ConeGeometry(0.12 * scale, 1.25 * scale, 5);
    coreGeo.translate(0, 0.62 * scale, 0);
    flame.add(new THREE.Mesh(coreGeo, coreJetMat));

    const haloGeo = new THREE.ConeGeometry(0.34 * scale, 0.66 * scale, 6);
    haloGeo.translate(0, 0.33 * scale, 0);
    flame.add(new THREE.Mesh(haloGeo, afterburnerHaloMat));

    flame.visible = false;
    return flame;
  };

  // --- ARTICULATED LEGS (Hip -> Thigh -> Knee -> Shin -> Ankle -> Foot + Sole/Calf Thrusters!) ---
  const buildArticulatedLeg = (side: -1 | 1): LimbRig => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.68, -1.04, 0); // Clear lateral stance spacing!
    body.add(hip);

    // Hip ball joint
    hip.add(box(0.46, 0.44, 0.46, frameMat, 0, 0, 0));

    // Thigh
    const thighW = spec.legsStyle === 2 ? 0.82 : spec.legsStyle === 1 ? 0.58 : 0.66;
    const thighD = spec.legsStyle === 2 ? 0.9 : 0.72;
    hip.add(box(thighW, 1.24, thighD, primaryMat, 0, -0.66, 0));

    // Knee pivot
    const knee = new THREE.Group();
    knee.position.set(0, -1.32, spec.legsStyle === 1 ? 0.12 : 0);
    hip.add(knee);

    // Mechanical Knee joint + Knee armor guard
    knee.add(box(0.5, 0.42, 0.54, frameMat, 0, 0, 0));
    knee.add(box(thighW * 0.88, 0.52, 0.3, secondaryMat, 0, 0.08, -thighD * 0.52));

    // Shin
    const shinW = spec.legsStyle === 2 ? 0.96 : spec.legsStyle === 1 ? 0.54 : 0.72;
    const shinD = spec.legsStyle === 2 ? 1.05 : 0.8;
    const shin = box(shinW, 1.38, shinD, secondaryMat, 0, -0.76, 0.04);
    knee.add(shin);

    // Calf vernier thruster + glowing nozzle + jet cone angled down-back
    knee.add(box(0.36, 0.46, 0.36, frameMat, 0, -0.64, shinD * 0.58));
    knee.add(box(0.24, 0.12, 0.24, glowMat, 0, -0.88, shinD * 0.62));
    const calfFlame = makeFootJetCone(0.72);
    calfFlame.rotation.x = Math.PI * 0.78;
    calfFlame.position.set(0, -0.88, shinD * 0.64);
    knee.add(calfFlame);
    footThrusterFlames.push(calfFlame);

    // Ankle pivot
    const ankle = new THREE.Group();
    ankle.position.set(0, -1.5, 0.04);
    knee.add(ankle);

    ankle.add(box(0.42, 0.3, 0.44, frameMat, 0, 0, 0));
    const footW = spec.legsStyle === 2 ? 1.04 : 0.74;
    const footL = spec.legsStyle === 2 ? 1.52 : 1.32;
    ankle.add(box(footW, 0.36, footL, frameMat, 0, -0.22, -0.22));
    ankle.add(box(footW * 0.86, 0.22, footL * 0.55, primaryMat, 0, -0.08, -0.35));

    // Foot Sole Thruster Nozzle (Iron Man / Gundam Hover & High-G Retro-Braking!)
    ankle.add(box(footW * 0.52, 0.14, footL * 0.44, frameMat, 0, -0.42, -0.14));
    ankle.add(box(footW * 0.36, 0.08, footL * 0.3, glowMat, 0, -0.49, -0.14));
    const soleFlame = makeFootJetCone(1.0);
    soleFlame.rotation.x = Math.PI; // Points straight down out of the foot sole
    soleFlame.position.set(0, -0.48, -0.14);
    ankle.add(soleFlame);
    footThrusterFlames.push(soleFlame);

    return { hip, knee, ankle };
  };

  const leftLeg = buildArticulatedLeg(-1);
  const rightLeg = buildArticulatedLeg(1);

  // --- ARTICULATED WINGS / BACKPACK THRUSTERS ---
  const wings = new THREE.Group();
  wings.position.set(0, 1.24, 0.82);
  torso.add(wings);

  wings.add(box(1.45, 1.24, 0.78, frameMat, 0, 0, 0.08));

  const leftWingPivot = new THREE.Group();
  leftWingPivot.position.set(-0.68, 0.15, 0.22);
  const rightWingPivot = new THREE.Group();
  rightWingPivot.position.set(0.68, 0.15, 0.22);
  wings.add(leftWingPivot, rightWingPivot);

  const addThruster = (parent: THREE.Object3D, x: number, y: number, z: number, scale = 1) => {
    // Armored vernier nozzle housing + glowing inner ring
    parent.add(box(0.46 * scale, 0.46 * scale, 0.54 * scale, frameMat, x, y, z));
    parent.add(box(0.32 * scale, 0.32 * scale, 0.1 * scale, glowMat, x, y, z + 0.28 * scale));

    // Outer plasma jet cone anchored cleanly at the nozzle exit so scaling stretches outward!
    const outerGeo = new THREE.ConeGeometry(0.32 * scale, 2.25 * scale, 6);
    outerGeo.translate(0, 1.12 * scale, 0);
    const flame = new THREE.Mesh(outerGeo, outerJetMat);
    flame.rotation.x = Math.PI * 0.5;
    flame.position.set(x, y, z + 0.28 * scale);

    // White-hot inner Mach core
    const coreGeo = new THREE.ConeGeometry(0.15 * scale, 1.55 * scale, 5);
    coreGeo.translate(0, 0.78 * scale, 0);
    const coreMesh = new THREE.Mesh(coreGeo, coreJetMat);
    flame.add(coreMesh);

    // Amber-orange turbo afterburner shock diamond near nozzle
    const haloGeo = new THREE.ConeGeometry(0.42 * scale, 0.88 * scale, 6);
    haloGeo.translate(0, 0.44 * scale, 0);
    const haloMesh = new THREE.Mesh(haloGeo, afterburnerHaloMat);
    flame.add(haloMesh);

    parent.add(flame);
    thrusterFlames.push(flame);
  };

  if (spec.wingsStyle === 1) {
    // SERAPH-6: 6 luminous articulated binders
    const attachBinders = (pivot: THREE.Group, side: -1 | 1) => {
      const angles = [0.55, 0.12, -0.32];
      angles.forEach((ang, idx) => {
        const binder = new THREE.Group();
        binder.position.set(0, 0.2 - idx * 0.34, 0.08);
        binder.rotation.z = side * ang;
        binder.rotation.y = side * -0.22;
        binder.add(box(2.7 - idx * 0.35, 0.22, 0.54, primaryMat, side * (1.35 - idx * 0.15), 0, 0));
        binder.add(box(2.5 - idx * 0.35, 0.12, 0.22, glowMat, side * (1.35 - idx * 0.15), -0.15, 0.18));
        pivot.add(binder);
      });
    };
    attachBinders(leftWingPivot, -1);
    attachBinders(rightWingPivot, 1);
    addThruster(wings, -0.46, -0.15, 0.45, 1.05);
    addThruster(wings, 0.46, -0.15, 0.45, 1.05);
  } else if (spec.wingsStyle === 2) {
    // JET-CLUSTER: 4 heavy thruster pods
    leftWingPivot.add(box(1.15, 0.82, 0.82, secondaryMat, -0.42, 0.05, 0.12));
    rightWingPivot.add(box(1.15, 0.82, 0.82, secondaryMat, 0.42, 0.05, 0.12));
    addThruster(leftWingPivot, -0.5, 0.22, 0.45, 1.05);
    addThruster(rightWingPivot, 0.5, 0.22, 0.45, 1.05);
    addThruster(wings, -0.52, -0.35, 0.5, 1.15);
    addThruster(wings, 0.52, -0.35, 0.5, 1.15);
  } else if (spec.wingsStyle === 3) {
    // ORBIT-HALO: segmented orbital ring
    const ringSegs = 8;
    const radius = 2.3;
    for (let i = 0; i < ringSegs; i++) {
      const a = (i / ringSegs) * Math.PI * 2;
      const seg = box(
        0.88,
        0.28,
        0.34,
        i % 2 === 0 ? primaryMat : secondaryMat,
        Math.cos(a) * radius,
        Math.sin(a) * radius + 0.2,
        0.42
      );
      seg.rotation.z = a + Math.PI * 0.5;
      wings.add(seg);
      const glow = box(
        0.72,
        0.14,
        0.38,
        glowMat,
        Math.cos(a) * (radius - 0.18),
        Math.sin(a) * (radius - 0.18) + 0.2,
        0.42
      );
      glow.rotation.z = a + Math.PI * 0.5;
      wings.add(glow);
    }
    addThruster(wings, -0.45, -0.1, 0.45, 1.1);
    addThruster(wings, 0.45, -0.1, 0.45, 1.1);
  } else {
    // TWIN-DELTA: articulated swept fighter wings
    const attachDelta = (pivot: THREE.Group, side: -1 | 1) => {
      const wMain = box(2.8, 0.22, 1.24, primaryMat, side * 1.38, 0.15, 0.18);
      wMain.rotation.z = side * 0.22;
      wMain.rotation.y = side * -0.28;
      const wTrim = box(2.4, 0.16, 0.3, secondaryMat, side * 1.38, 0.21, -0.26);
      wTrim.rotation.z = side * 0.22;
      wTrim.rotation.y = side * -0.28;
      const wSub = box(1.35, 0.18, 0.7, secondaryMat, side * 0.72, -0.56, 0.15);
      wSub.rotation.z = side * -0.3;
      pivot.add(wMain, wTrim, wSub);
    };
    attachDelta(leftWingPivot, -1);
    attachDelta(rightWingPivot, 1);
    addThruster(wings, -0.46, -0.15, 0.45, 1.0);
    addThruster(wings, 0.46, -0.15, 0.45, 1.0);
  }

  return {
    root,
    body,
    torso,
    head,
    rightArm,
    leftArm,
    leftLeg,
    rightLeg,
    wings,
    leftWingPivot,
    rightWingPivot,
    thrusterFlames,
    footThrusterFlames,
    meleeBlade,
    muzzlePoint,
    missilePointL,
    missilePointR,
    animPhase: 0,
  };
}

/**
 * Procedurally animates all articulated joints of a MechRig based on walking,
 * hovering, high-speed boosting, strafing, weapon recoil, and melee slash state!
 */
export function animateMechRig(rig: MechRig, p: MechAnimParams, dt: number): void {
  const s = Math.min(1, dt * 13);
  const t = p.timeSec;

  // 1. HANGAR SHOWCASE ALIVE IDLE
  if (p.mode === 'hangar') {
    const breath = Math.sin(t * 2.1);
    rig.body.position.y = lerp(rig.body.position.y, 0.04 * breath, s);
    rig.body.rotation.x = lerp(rig.body.rotation.x, 0.02, s);
    rig.body.rotation.z = lerp(rig.body.rotation.z, 0, s);

    rig.torso.rotation.x = lerp(rig.torso.rotation.x, 0.03 + breath * 0.025, s);
    rig.torso.rotation.y = lerp(rig.torso.rotation.y, Math.sin(t * 0.65) * 0.06, s);
    rig.head.rotation.y = lerp(rig.head.rotation.y, Math.sin(t * 0.85) * 0.22, s);
    rig.head.rotation.x = lerp(rig.head.rotation.x, -0.04, s);

    // Athletic hero stance (knees slightly bent, feet planted wide)
    rig.leftLeg.hip.rotation.set(lerp(rig.leftLeg.hip.rotation.x, 0.08, s), 0, lerp(rig.leftLeg.hip.rotation.z, -0.07, s));
    rig.leftLeg.knee.rotation.x = lerp(rig.leftLeg.knee.rotation.x, -0.16, s);
    rig.leftLeg.ankle.rotation.x = lerp(rig.leftLeg.ankle.rotation.x, 0.08, s);

    rig.rightLeg.hip.rotation.set(lerp(rig.rightLeg.hip.rotation.x, -0.06, s), 0, lerp(rig.rightLeg.hip.rotation.z, 0.07, s));
    rig.rightLeg.knee.rotation.x = lerp(rig.rightLeg.knee.rotation.x, -0.12, s);
    rig.rightLeg.ankle.rotation.x = lerp(rig.rightLeg.ankle.rotation.x, 0.14, s);

    // Arms poised ready with slight sway
    rig.rightArm.shoulder.rotation.set(lerp(rig.rightArm.shoulder.rotation.x, 0.32, s), 0, lerp(rig.rightArm.shoulder.rotation.z, 0.08, s));
    rig.rightArm.elbow.rotation.x = lerp(rig.rightArm.elbow.rotation.x, 0.55 + breath * 0.04, s);

    rig.leftArm.shoulder.rotation.set(lerp(rig.leftArm.shoulder.rotation.x, 0.12, s), 0, lerp(rig.leftArm.shoulder.rotation.z, -0.1, s));
    rig.leftArm.elbow.rotation.x = lerp(rig.leftArm.elbow.rotation.x, 0.35 - breath * 0.04, s);

    rig.leftWingPivot.rotation.y = lerp(rig.leftWingPivot.rotation.y, 0.12 + breath * 0.04, s);
    rig.rightWingPivot.rotation.y = lerp(rig.rightWingPivot.rotation.y, -0.12 - breath * 0.04, s);

    for (const flame of rig.thrusterFlames) {
      flame.visible = true;
      flame.scale.set(0.55, 0.45 + Math.sin(t * 20) * 0.12, 0.55);
    }
    for (const fFlame of rig.footThrusterFlames) {
      fFlame.visible = false;
    }
    return;
  }

  // 2. TITLE SCREEN HEROIC CLOUD-DIVE HOVER
  if (p.mode === 'title') {
    const hover = Math.sin(t * 2.0);
    rig.body.position.y = hover * 0.35;
    rig.body.rotation.x = -0.18;
    rig.body.rotation.z = Math.sin(t * 0.9) * 0.1;
    rig.torso.rotation.x = -0.06;
    rig.torso.rotation.y = Math.sin(t * 0.7) * 0.08;
    rig.head.rotation.y = Math.sin(t * 0.9) * 0.18;

    // Asymmetric anime/Armored Core floating legs
    rig.leftLeg.hip.rotation.set(0.45 + hover * 0.06, 0, -0.08);
    rig.leftLeg.knee.rotation.x = -0.88 - hover * 0.05;
    rig.leftLeg.ankle.rotation.x = -0.35;

    rig.rightLeg.hip.rotation.set(-0.22 + hover * 0.04, 0, 0.08);
    rig.rightLeg.knee.rotation.x = -0.36;
    rig.rightLeg.ankle.rotation.x = -0.4;

    rig.rightArm.shoulder.rotation.set(0.58, 0, 0.12);
    rig.rightArm.elbow.rotation.x = 0.65;
    rig.leftArm.shoulder.rotation.set(-0.2, 0, -0.22);
    rig.leftArm.elbow.rotation.x = 0.5;

    rig.leftWingPivot.rotation.y = -0.15 + Math.sin(t * 2.2) * 0.08;
    rig.rightWingPivot.rotation.y = 0.15 - Math.sin(t * 2.2) * 0.08;

    for (const flame of rig.thrusterFlames) {
      const pulse = 1.15 + Math.sin(t * 28) * 0.3;
      flame.visible = true;
      flame.scale.set(1.0, pulse * 1.45, 1.0);
    }
    for (const fFlame of rig.footThrusterFlames) {
      const pulse = 0.85 + Math.sin(t * 30) * 0.18;
      fFlame.visible = true;
      fFlame.scale.set(0.85, pulse, 0.85);
    }
    return;
  }

  // 2.5 CINEMATIC OVERDRIVE BURST CUTSCENE POSE (3-Stage Genshin Impact / Wuthering Waves Choreography!)
  const cutRatio = p.overdriveCutinRatio ?? 0;
  if (cutRatio > 0) {
    const style = p.coreStyle ?? 0;
    const pulse = Math.sin(t * 42) * 0.05;
    const isStage1 = cutRatio < 0.32;
    const isStage2 = cutRatio >= 0.32 && cutRatio < 0.68;

    if (isStage1) {
      // STAGE 1 (0..0.32): Dramatic Close-Up Awakening — Arms cross over reactor, head snaps up!
      const k1 = easeInOutQuad(cutRatio / 0.32);
      rig.body.position.y = lerp(rig.body.position.y, 0.25 + k1 * 0.35 + pulse * 0.5, s * 1.6);
      rig.body.rotation.x = lerp(rig.body.rotation.x, -0.12 + k1 * 0.18, s * 1.6);
      rig.body.rotation.y = lerp(rig.body.rotation.y, 0, s * 1.8);
      rig.body.rotation.z = lerp(rig.body.rotation.z, 0.08 * (1 - k1), s * 1.6);

      rig.torso.rotation.x = lerp(rig.torso.rotation.x, -0.18 + k1 * 0.26, s * 1.8);
      rig.torso.rotation.y = lerp(rig.torso.rotation.y, 0, s * 1.8);
      // Head looks down briefly then snaps sharply up toward the close-up camera!
      rig.head.rotation.x = lerp(rig.head.rotation.x, k1 < 0.45 ? 0.35 : -0.18, s * 2.2);
      rig.head.rotation.y = lerp(rig.head.rotation.y, 0, s * 2.0);

      // Arms crossed tightly over reactor core gathering plasma charge
      rig.rightArm.shoulder.rotation.set(lerp(rig.rightArm.shoulder.rotation.x, 0.92, s * 1.8), lerp(rig.rightArm.shoulder.rotation.y, 0.62, s * 1.8), lerp(rig.rightArm.shoulder.rotation.z, -0.35, s * 1.8));
      rig.rightArm.elbow.rotation.x = lerp(rig.rightArm.elbow.rotation.x, 1.38, s * 1.8);
      rig.leftArm.shoulder.rotation.set(lerp(rig.leftArm.shoulder.rotation.x, 0.92, s * 1.8), lerp(rig.leftArm.shoulder.rotation.y, -0.62, s * 1.8), lerp(rig.leftArm.shoulder.rotation.z, 0.35, s * 1.8));
      rig.leftArm.elbow.rotation.x = lerp(rig.leftArm.elbow.rotation.x, 1.38, s * 1.8);

      rig.leftLeg.hip.rotation.set(lerp(rig.leftLeg.hip.rotation.x, 0.45, s * 1.4), 0, lerp(rig.leftLeg.hip.rotation.z, -0.12, s));
      rig.leftLeg.knee.rotation.x = lerp(rig.leftLeg.knee.rotation.x, -0.78, s * 1.4);
      rig.leftLeg.ankle.rotation.x = lerp(rig.leftLeg.ankle.rotation.x, -0.35, s);
      rig.rightLeg.hip.rotation.set(lerp(rig.rightLeg.hip.rotation.x, -0.15, s * 1.4), 0, lerp(rig.rightLeg.hip.rotation.z, 0.14, s));
      rig.rightLeg.knee.rotation.x = lerp(rig.rightLeg.knee.rotation.x, -0.32, s * 1.4);
      rig.rightLeg.ankle.rotation.x = lerp(rig.rightLeg.ankle.rotation.x, -0.4, s);

      rig.leftWingPivot.rotation.y = lerp(rig.leftWingPivot.rotation.y, 0.42 + pulse, s * 1.8);
      rig.rightWingPivot.rotation.y = lerp(rig.rightWingPivot.rotation.y, -0.42 - pulse, s * 1.8);
    } else if (isStage2) {
      // STAGE 2 (0.32..0.68): Resonance Ascension — Wings flare MAX wide, arms throw open unleashing halo sigils!
      const k2 = easeOutCubic((cutRatio - 0.32) / 0.36);
      rig.body.position.y = lerp(rig.body.position.y, 0.72 + k2 * 0.45 + pulse, s * 1.6);
      rig.body.rotation.x = lerp(rig.body.rotation.x, 0.24 + k2 * 0.14, s * 1.6);
      rig.body.rotation.y = lerp(rig.body.rotation.y, 0, s * 1.8);
      rig.body.rotation.z = lerp(rig.body.rotation.z, Math.sin(k2 * Math.PI) * 0.08, s * 1.6);

      rig.torso.rotation.x = lerp(rig.torso.rotation.x, 0.34, s * 1.8);
      rig.torso.rotation.y = lerp(rig.torso.rotation.y, 0, s * 1.8);
      rig.head.rotation.x = lerp(rig.head.rotation.x, -0.26, s * 1.8);
      rig.head.rotation.y = lerp(rig.head.rotation.y, 0, s * 1.8);

      // Heroic ascending legs (front knee tucked high, rear leg stretched down like a seraph!)
      rig.leftLeg.hip.rotation.set(lerp(rig.leftLeg.hip.rotation.x, 0.88, s * 1.6), 0, lerp(rig.leftLeg.hip.rotation.z, -0.22, s));
      rig.leftLeg.knee.rotation.x = lerp(rig.leftLeg.knee.rotation.x, -1.32, s * 1.6);
      rig.leftLeg.ankle.rotation.x = lerp(rig.leftLeg.ankle.rotation.x, -0.55, s);
      rig.rightLeg.hip.rotation.set(lerp(rig.rightLeg.hip.rotation.x, -0.36, s * 1.6), 0, lerp(rig.rightLeg.hip.rotation.z, 0.22, s));
      rig.rightLeg.knee.rotation.x = lerp(rig.rightLeg.knee.rotation.x, -0.24, s * 1.6);
      rig.rightLeg.ankle.rotation.x = lerp(rig.rightLeg.ankle.rotation.x, -0.68, s);

      // Core-distinct charging gesture
      const armSpread = style === 2 ? 1.28 : 0.95;
      rig.rightArm.shoulder.rotation.set(lerp(rig.rightArm.shoulder.rotation.x, style === 2 ? 1.35 : 0.55, s * 1.8), lerp(rig.rightArm.shoulder.rotation.y, -0.58 * k2, s * 1.8), lerp(rig.rightArm.shoulder.rotation.z, armSpread, s * 1.8));
      rig.rightArm.elbow.rotation.x = lerp(rig.rightArm.elbow.rotation.x, 0.55, s * 1.8);
      rig.leftArm.shoulder.rotation.set(lerp(rig.leftArm.shoulder.rotation.x, style === 2 ? 1.35 : 0.55, s * 1.8), lerp(rig.leftArm.shoulder.rotation.y, 0.58 * k2, s * 1.8), lerp(rig.leftArm.shoulder.rotation.z, -armSpread, s * 1.8));
      rig.leftArm.elbow.rotation.x = lerp(rig.leftArm.elbow.rotation.x, 0.55, s * 1.8);

      rig.leftWingPivot.rotation.y = lerp(rig.leftWingPivot.rotation.y, -0.92, s * 1.8);
      rig.rightWingPivot.rotation.y = lerp(rig.rightWingPivot.rotation.y, 0.92, s * 1.8);
    } else {
      // STAGE 3 (0.68..1.00): CATACLYSMIC RELEASE! Slam both arms forward firing hyper-beams / supernova!
      const k3 = easeOutCubic((cutRatio - 0.68) / 0.32);
      const kick = Math.sin(k3 * Math.PI) * 0.14;
      rig.body.position.y = lerp(rig.body.position.y, -0.18 + kick, s * 2.2);
      rig.body.rotation.x = lerp(rig.body.rotation.x, -0.32 + kick, s * 2.2);
      rig.body.rotation.y = lerp(rig.body.rotation.y, 0, s * 2.2);
      rig.body.rotation.z = lerp(rig.body.rotation.z, 0, s * 2.2);

      rig.torso.rotation.x = lerp(rig.torso.rotation.x, -0.26, s * 2.2);
      rig.torso.rotation.y = lerp(rig.torso.rotation.y, 0, s * 2.2);
      rig.head.rotation.x = lerp(rig.head.rotation.x, 0.12, s * 2.0);
      rig.head.rotation.y = lerp(rig.head.rotation.y, 0, s * 2.0);

      rig.leftLeg.hip.rotation.set(lerp(rig.leftLeg.hip.rotation.x, 0.72, s * 1.8), 0, lerp(rig.leftLeg.hip.rotation.z, -0.24, s));
      rig.leftLeg.knee.rotation.x = lerp(rig.leftLeg.knee.rotation.x, -1.08, s * 1.8);
      rig.leftLeg.ankle.rotation.x = lerp(rig.leftLeg.ankle.rotation.x, -0.48, s);
      rig.rightLeg.hip.rotation.set(lerp(rig.rightLeg.hip.rotation.x, -0.42, s * 1.8), 0, lerp(rig.rightLeg.hip.rotation.z, 0.24, s));
      rig.rightLeg.knee.rotation.x = lerp(rig.rightLeg.knee.rotation.x, -0.36, s * 1.8);
      rig.rightLeg.ankle.rotation.x = lerp(rig.rightLeg.ankle.rotation.x, -0.58, s);

      rig.rightArm.shoulder.rotation.set(lerp(rig.rightArm.shoulder.rotation.x, 1.56, s * 2.8), lerp(rig.rightArm.shoulder.rotation.y, 0.18, s * 2.8), lerp(rig.rightArm.shoulder.rotation.z, 0.14, s * 2.8));
      rig.rightArm.elbow.rotation.x = lerp(rig.rightArm.elbow.rotation.x, 0.12, s * 2.8);
      rig.leftArm.shoulder.rotation.set(lerp(rig.leftArm.shoulder.rotation.x, 1.56, s * 2.8), lerp(rig.leftArm.shoulder.rotation.y, -0.18, s * 2.8), lerp(rig.leftArm.shoulder.rotation.z, -0.14, s * 2.8));
      rig.leftArm.elbow.rotation.x = lerp(rig.leftArm.elbow.rotation.x, 0.12, s * 2.8);

      rig.leftWingPivot.rotation.y = lerp(rig.leftWingPivot.rotation.y, -0.96, s * 2.4);
      rig.rightWingPivot.rotation.y = lerp(rig.rightWingPivot.rotation.y, 0.96, s * 2.4);
    }

    rig.meleeBlade.visible = !isStage1;
    const flameBoost = isStage1 ? 1.8 : isStage2 ? 2.8 : 3.8;
    for (const flame of rig.thrusterFlames) {
      flame.visible = true;
      flame.scale.set(1.45, flameBoost + Math.sin(t * 46) * 0.4, 1.45);
    }
    for (const fFlame of rig.footThrusterFlames) {
      fFlame.visible = true;
      fFlame.scale.set(1.25, flameBoost * 0.85 + Math.cos(t * 42) * 0.3, 1.25);
    }
    return;
  }

  // Smoothly reset spin rotation & blade scale after acrobatic melee combos
  if (p.meleeTimer <= 0) {
    rig.body.rotation.y = lerp(rig.body.rotation.y, 0, s * 1.6);
    rig.meleeBlade.scale.set(1, 1, 1);
  }

  // 3. ACTIVE COMBAT: BOOST KICK / ASSAULT BOOST / LANDING / GROUND HOVER-SKATE / WALK / CLIMB / DIVE / JET
  const horizInput = Math.hypot(p.moveLocalX, p.moveLocalZ);
  const landCrouch = Math.max(0, Math.min(1, p.landingRatio ?? 0));
  const vy = p.velY ?? 0;
  const yawBank = Math.max(-0.34, Math.min(0.34, (p.yawRate ?? 0) * 0.24));
  const legStyle = p.legStyle ?? 0;
  const brake = Math.max(0, Math.min(1, p.brakingRatio ?? 0));
  const torsoTwist = Math.max(-1.15, Math.min(1.15, p.torsoTwistRad ?? 0));
  const slopePitch = p.grounded ? Math.max(-0.36, Math.min(0.36, p.slopePitch ?? 0)) : 0;
  const slopeRoll = p.grounded ? Math.max(-0.36, Math.min(0.36, p.slopeRoll ?? 0)) : 0;
  const isBoostKicking = (p.boostKickRatio ?? 0) > 0.01;
  const isAssaultBoosting = Boolean(p.assaultBoosting) && !isBoostKicking;
  const isGroundSkating = p.grounded && Boolean(p.groundSkating) && !isBoostKicking;
  const isBoostingOrDash = p.boosting || p.quickBoosting || isAssaultBoosting;
  const pullupProg = p.pullupRatio ?? 0;
  const pullupPower = Math.max(0.35, p.pullupIntensity ?? 0.7);
  const isPullingUp = !p.grounded && !isBoostKicking && !isAssaultBoosting && pullupProg > 0.001 && pullupProg < 0.995;
  const isClimbing = !p.grounded && !isPullingUp && !isBoostingOrDash && !isBoostKicking && (p.moveLocalY > 0.08 || vy > 10);
  const isFalling = !isPullingUp && !isBoostKicking && (Boolean(p.falling) || (!p.grounded && !isBoostingOrDash && !p.ecoThrusting && vy < -4.5));
  const isFastDive = isFalling && p.moveLocalY < -0.1;
  const isWalking = p.grounded && !isGroundSkating && !isBoostingOrDash && !isBoostKicking && horizInput > 0.08 && landCrouch < 0.35;

  if (isBoostKicking) {
    // ARMORED CORE VI FLYING THRUST BOOST KICK! (Right foot rockets straight forward blazing!)
    const kickP = p.boostKickRatio ?? 0.5;
    const snap = Math.sin(Math.min(1, kickP) * Math.PI);
    rig.body.position.y = lerp(rig.body.position.y, 0.25, s * 2.2);
    rig.body.rotation.x = lerp(rig.body.rotation.x, 0.26 * snap, s * 2.2);
    rig.body.rotation.z = lerp(rig.body.rotation.z, -0.18, s * 2.0);
    rig.torso.rotation.x = lerp(rig.torso.rotation.x, 0.16, s * 2.2);
    rig.torso.rotation.y = lerp(rig.torso.rotation.y, 0.32, s * 2.2);

    rig.rightLeg.hip.rotation.set(lerp(rig.rightLeg.hip.rotation.x, 1.48, s * 2.6), 0, lerp(rig.rightLeg.hip.rotation.z, 0.08, s * 2.0));
    rig.rightLeg.knee.rotation.x = lerp(rig.rightLeg.knee.rotation.x, -0.12, s * 2.6);
    rig.rightLeg.ankle.rotation.x = lerp(rig.rightLeg.ankle.rotation.x, -0.35, s * 2.6);

    rig.leftLeg.hip.rotation.set(lerp(rig.leftLeg.hip.rotation.x, -0.58, s * 2.2), 0, lerp(rig.leftLeg.hip.rotation.z, -0.22, s * 2.0));
    rig.leftLeg.knee.rotation.x = lerp(rig.leftLeg.knee.rotation.x, -1.28, s * 2.2);
    rig.leftLeg.ankle.rotation.x = lerp(rig.leftLeg.ankle.rotation.x, -0.45, s * 2.0);

    rig.leftWingPivot.rotation.y = lerp(rig.leftWingPivot.rotation.y, -0.88, s * 2.4);
    rig.rightWingPivot.rotation.y = lerp(rig.rightWingPivot.rotation.y, 0.88, s * 2.4);
  } else if (isAssaultBoosting) {
    // ARMORED CORE VI / MECHA BREAK SUPERSONIC HORIZONTAL ASSAULT BOOST!
    const bank = -p.moveLocalX * 0.62 + yawBank * 1.1;
    rig.body.position.y = lerp(rig.body.position.y, Math.sin(t * 22) * 0.05, s * 1.4);
    rig.body.rotation.x = lerp(rig.body.rotation.x, -1.16 + p.pitchRad * 0.48, s * 1.3);
    rig.body.rotation.z = lerp(rig.body.rotation.z, bank, s * 1.6);
    rig.torso.rotation.x = lerp(rig.torso.rotation.x, -0.16, s * 1.6);
    rig.torso.rotation.y = lerp(rig.torso.rotation.y, -p.moveLocalX * 0.22, s * 1.6);

    // Sleek straight-back fighter-fuselage legs
    rig.leftLeg.hip.rotation.set(lerp(rig.leftLeg.hip.rotation.x, -0.18, s * 1.6), 0, lerp(rig.leftLeg.hip.rotation.z, -0.08, s));
    rig.leftLeg.knee.rotation.x = lerp(rig.leftLeg.knee.rotation.x, -0.14, s * 1.6);
    rig.leftLeg.ankle.rotation.x = lerp(rig.leftLeg.ankle.rotation.x, -0.92, s * 1.6);

    rig.rightLeg.hip.rotation.set(lerp(rig.rightLeg.hip.rotation.x, -0.26, s * 1.6), 0, lerp(rig.rightLeg.hip.rotation.z, 0.08, s));
    rig.rightLeg.knee.rotation.x = lerp(rig.rightLeg.knee.rotation.x, -0.18, s * 1.6);
    rig.rightLeg.ankle.rotation.x = lerp(rig.rightLeg.ankle.rotation.x, -0.92, s * 1.6);

    rig.leftWingPivot.rotation.y = lerp(rig.leftWingPivot.rotation.y, 0.62 - p.moveLocalX * 0.14, s * 1.6);
    rig.rightWingPivot.rotation.y = lerp(rig.rightWingPivot.rotation.y, -0.62 - p.moveLocalX * 0.14, s * 1.6);
  } else if (landCrouch > 0.05 && p.grounded) {
    // 3-Point Superhero Heavy / Meteor Landing Crouch!
    const heavyMult = p.heavyLanding ? 1.28 : 1.0;
    rig.body.position.y = lerp(rig.body.position.y, -0.95 * landCrouch * heavyMult, s * 1.7);
    rig.body.rotation.x = lerp(rig.body.rotation.x, -0.34 * landCrouch * heavyMult + slopePitch * 0.7, s * 1.6);
    rig.body.rotation.z = lerp(rig.body.rotation.z, 0.08 * landCrouch + slopeRoll * 0.7, s);
    rig.torso.rotation.x = lerp(rig.torso.rotation.x, -0.32 * landCrouch * heavyMult, s * 1.6);
    rig.torso.rotation.y = lerp(rig.torso.rotation.y, 0.26 * landCrouch + torsoTwist * 0.45, s);

    rig.leftLeg.hip.rotation.set(lerp(rig.leftLeg.hip.rotation.x, 0.94 * landCrouch, s * 1.6), 0, lerp(rig.leftLeg.hip.rotation.z, -0.24, s));
    rig.leftLeg.knee.rotation.x = lerp(rig.leftLeg.knee.rotation.x, -1.45 * landCrouch - 0.14, s * 1.6);
    rig.leftLeg.ankle.rotation.x = lerp(rig.leftLeg.ankle.rotation.x, 0.58 * landCrouch, s * 1.6);

    rig.rightLeg.hip.rotation.set(lerp(rig.rightLeg.hip.rotation.x, 0.48 * landCrouch, s * 1.6), 0, lerp(rig.rightLeg.hip.rotation.z, 0.28, s));
    rig.rightLeg.knee.rotation.x = lerp(rig.rightLeg.knee.rotation.x, -1.16 * landCrouch - 0.14, s * 1.6);
    rig.rightLeg.ankle.rotation.x = lerp(rig.rightLeg.ankle.rotation.x, 0.5 * landCrouch, s * 1.6);

    rig.leftWingPivot.rotation.y = lerp(rig.leftWingPivot.rotation.y, -0.56, s);
    rig.rightWingPivot.rotation.y = lerp(rig.rightWingPivot.rotation.y, 0.56, s);
  } else if (isGroundSkating) {
    // ARMORED CORE HIGH-SPEED GROUND HOVER-SKATE! (Low crouched glide + counter-thrust skid-brake!)
    const skateBob = Math.sin(t * 16) * 0.05;
    const revCrouch = legStyle === 1 ? -0.22 : 0;
    const wideStance = legStyle === 2 ? 0.12 : 0;
    const skateBank = -p.moveLocalX * 0.34 + yawBank * 0.7 + slopeRoll * 0.75;
    rig.body.position.y = lerp(rig.body.position.y, -0.46 + revCrouch + skateBob, s * 1.4);
    rig.body.rotation.x = lerp(rig.body.rotation.x, -0.34 - Math.max(0, p.moveLocalZ) * 0.14 + brake * 0.42 + slopePitch * 0.75, s * 1.3);
    rig.body.rotation.z = lerp(rig.body.rotation.z, skateBank, s * 1.4);
    rig.torso.rotation.x = lerp(rig.torso.rotation.x, -0.22 + brake * 0.2, s * 1.3);
    rig.torso.rotation.y = lerp(rig.torso.rotation.y, torsoTwist - p.moveLocalX * 0.14, s * 1.5);

    rig.leftLeg.hip.rotation.set(lerp(rig.leftLeg.hip.rotation.x, 0.62 + brake * 0.28, s * 1.4), 0, lerp(rig.leftLeg.hip.rotation.z, -0.2 - wideStance, s));
    rig.leftLeg.knee.rotation.x = lerp(rig.leftLeg.knee.rotation.x, -1.04 - (legStyle === 1 ? 0.18 : 0), s * 1.4);
    rig.leftLeg.ankle.rotation.x = lerp(rig.leftLeg.ankle.rotation.x, 0.42, s * 1.4);

    rig.rightLeg.hip.rotation.set(lerp(rig.rightLeg.hip.rotation.x, -0.32 + brake * 0.55, s * 1.4), 0, lerp(rig.rightLeg.hip.rotation.z, 0.22 + wideStance, s));
    rig.rightLeg.knee.rotation.x = lerp(rig.rightLeg.knee.rotation.x, -0.64, s * 1.4);
    rig.rightLeg.ankle.rotation.x = lerp(rig.rightLeg.ankle.rotation.x, 0.28, s * 1.4);

    const wingFlare = brake > 0.2 ? -0.82 : 0.42;
    rig.leftWingPivot.rotation.y = lerp(rig.leftWingPivot.rotation.y, wingFlare - p.moveLocalX * 0.14, s * 1.4);
    rig.rightWingPivot.rotation.y = lerp(rig.rightWingPivot.rotation.y, -wingFlare - p.moveLocalX * 0.14, s * 1.4);
  } else if (isWalking) {
    // Dynamic bipedal mecha stride — distinct per leg class (Bipedal / Reverse-Joint / Heavy Fortress) + Independent Torso Twist!
    const strideRate = legStyle === 1 ? 10.2 : legStyle === 2 ? 6.4 : 8.0;
    const strideAmp = legStyle === 1 ? 0.84 : legStyle === 2 ? 0.58 : 0.72;
    const crouchBias = legStyle === 1 ? -0.28 : legStyle === 2 ? -0.08 : 0;
    const stanceW = legStyle === 2 ? 0.16 : 0.06;
    rig.animPhase += dt * (strideRate + p.speedRatio * 5.0);
    const ph = rig.animPhase;
    const sinL = Math.sin(ph);
    const sinR = Math.sin(ph + Math.PI);
    const liftL = Math.max(0, Math.cos(ph));
    const liftR = Math.max(0, Math.cos(ph + Math.PI));

    rig.body.position.y = lerp(rig.body.position.y, Math.abs(Math.sin(ph)) * (legStyle === 2 ? 0.24 : 0.36) + crouchBias, s);
    rig.body.rotation.x = lerp(rig.body.rotation.x, -p.moveLocalZ * 0.18 + brake * 0.38 + slopePitch * 0.8, s);
    rig.body.rotation.z = lerp(rig.body.rotation.z, -p.moveLocalX * 0.2 + Math.sin(ph) * 0.05 + yawBank * 0.35 + slopeRoll * 0.8, s);

    // Lower body follows velocity legYaw while upper torso twists independently toward aim target!
    rig.torso.rotation.y = lerp(rig.torso.rotation.y, torsoTwist - sinL * 0.14, s * 1.6);
    rig.torso.rotation.x = lerp(rig.torso.rotation.x, -0.1 + brake * 0.16, s);

    rig.leftLeg.hip.rotation.x = lerp(rig.leftLeg.hip.rotation.x, sinL * strideAmp, s);
    rig.leftLeg.hip.rotation.z = lerp(rig.leftLeg.hip.rotation.z, -stanceW, s);
    rig.leftLeg.knee.rotation.x = lerp(rig.leftLeg.knee.rotation.x, -0.16 - liftL * 0.92 - (legStyle === 1 ? 0.22 : 0), s);
    rig.leftLeg.ankle.rotation.x = lerp(rig.leftLeg.ankle.rotation.x, -sinL * 0.28 + liftL * 0.38, s);

    rig.rightLeg.hip.rotation.x = lerp(rig.rightLeg.hip.rotation.x, sinR * strideAmp, s);
    rig.rightLeg.hip.rotation.z = lerp(rig.rightLeg.hip.rotation.z, stanceW, s);
    rig.rightLeg.knee.rotation.x = lerp(rig.rightLeg.knee.rotation.x, -0.16 - liftR * 0.92 - (legStyle === 1 ? 0.22 : 0), s);
    rig.rightLeg.ankle.rotation.x = lerp(rig.rightLeg.ankle.rotation.x, -sinR * 0.28 + liftR * 0.38, s);

    rig.leftWingPivot.rotation.y = lerp(rig.leftWingPivot.rotation.y, 0.22 + sinL * 0.06, s);
    rig.rightWingPivot.rotation.y = lerp(rig.rightWingPivot.rotation.y, -0.22 - sinL * 0.06, s);
  } else if (isPullingUp) {
    // FIGHTER-JET HIGH-G PULL-UP RECOVERY ARC (Weighty aerodynamic curve — zero claw-machine snap!)
    // Stage 1 (0..0.52): Pulls nose smoothly up from dive through a high-G Cobra flare while swinging feet forward to fire sole retro-thrusters!
    // Stage 2 (0.52..1.0): Levels out smoothly from the flare into sleek forward jet-flight!
    const bank = -p.moveLocalX * 0.45 + yawBank;
    if (pullupProg < 0.52) {
      const k = easeInOutQuad(pullupProg / 0.52);
      const targetPitch = lerp(-1.25 * pullupPower, 0.28 * pullupPower, k);
      rig.body.position.y = lerp(rig.body.position.y, -0.35 * (1 - k), s * 0.6);
      rig.body.rotation.x = lerp(rig.body.rotation.x, targetPitch, s * 0.42);
      rig.body.rotation.z = lerp(rig.body.rotation.z, bank, s * 0.75);
      rig.torso.rotation.x = lerp(rig.torso.rotation.x, 0.26 * k, s * 0.65);
      rig.torso.rotation.y = lerp(rig.torso.rotation.y, -p.moveLocalX * 0.2, s);

      // Swing legs forward beneath mech so foot sole thrusters blast directly into the fall vector!
      rig.leftLeg.hip.rotation.set(lerp(rig.leftLeg.hip.rotation.x, 0.74, s * 0.75), 0, lerp(rig.leftLeg.hip.rotation.z, -0.18, s));
      rig.leftLeg.knee.rotation.x = lerp(rig.leftLeg.knee.rotation.x, -0.42, s * 0.75);
      rig.leftLeg.ankle.rotation.x = lerp(rig.leftLeg.ankle.rotation.x, -0.22, s * 0.75);

      rig.rightLeg.hip.rotation.set(lerp(rig.rightLeg.hip.rotation.x, 0.52, s * 0.75), 0, lerp(rig.rightLeg.hip.rotation.z, 0.18, s));
      rig.rightLeg.knee.rotation.x = lerp(rig.rightLeg.knee.rotation.x, -0.34, s * 0.75);
      rig.rightLeg.ankle.rotation.x = lerp(rig.rightLeg.ankle.rotation.x, -0.18, s * 0.75);

      // Wings flare wide open as aerodynamic airbrake / high-G lift flaps
      rig.leftWingPivot.rotation.y = lerp(rig.leftWingPivot.rotation.y, -0.78, s * 0.9);
      rig.rightWingPivot.rotation.y = lerp(rig.rightWingPivot.rotation.y, 0.78, s * 0.9);
    } else {
      const k = easeOutCubic((pullupProg - 0.52) / 0.48);
      const targetPitch = lerp(0.28 * pullupPower, -0.44 + p.pitchRad * 0.35, k);
      rig.body.position.y = lerp(rig.body.position.y, 0.08 * Math.sin(k * Math.PI), s * 0.7);
      rig.body.rotation.x = lerp(rig.body.rotation.x, targetPitch, s * 0.58);
      rig.body.rotation.z = lerp(rig.body.rotation.z, bank, s * 0.85);
      rig.torso.rotation.x = lerp(rig.torso.rotation.x, lerp(0.22, -0.18, k), s * 0.75);
      rig.torso.rotation.y = lerp(rig.torso.rotation.y, -p.moveLocalX * 0.24, s);

      rig.leftLeg.hip.rotation.set(lerp(rig.leftLeg.hip.rotation.x, lerp(0.62, -0.26, k), s * 0.8), 0, lerp(rig.leftLeg.hip.rotation.z, -0.14, s));
      rig.leftLeg.knee.rotation.x = lerp(rig.leftLeg.knee.rotation.x, lerp(-0.42, -0.48, k), s * 0.8);
      rig.leftLeg.ankle.rotation.x = lerp(rig.leftLeg.ankle.rotation.x, -0.68, s * 0.8);

      rig.rightLeg.hip.rotation.set(lerp(rig.rightLeg.hip.rotation.x, lerp(0.42, -0.42, k), s * 0.8), 0, lerp(rig.rightLeg.hip.rotation.z, 0.14, s));
      rig.rightLeg.knee.rotation.x = lerp(rig.rightLeg.knee.rotation.x, lerp(-0.34, -0.38, k), s * 0.8);
      rig.rightLeg.ankle.rotation.x = lerp(rig.rightLeg.ankle.rotation.x, -0.72, s * 0.8);

      rig.leftWingPivot.rotation.y = lerp(rig.leftWingPivot.rotation.y, lerp(-0.72, -0.36, k), s * 0.85);
      rig.rightWingPivot.rotation.y = lerp(rig.rightWingPivot.rotation.y, lerp(0.72, 0.36, k), s * 0.85);
    }
  } else if (isClimbing) {
    // DYNAMIC JET-FIGHTER ASCENT (Leaning forward into the climb arc — NOT stiff vertical crane lift!)
    const isAb = Boolean(p.afterburnerClimb);
    const climbSurge = Math.min(1, Math.max(0.25, vy / 38));
    const climbLean = isAb ? -0.36 - climbSurge * 0.14 : -0.16 - climbSurge * 0.08;
    rig.body.position.y = lerp(rig.body.position.y, Math.sin(t * 9) * 0.08, s * 0.8);
    rig.body.rotation.x = lerp(rig.body.rotation.x, climbLean - p.moveLocalZ * 0.18, s * 0.72);
    rig.body.rotation.z = lerp(rig.body.rotation.z, -p.moveLocalX * 0.38, s * 0.85);
    rig.torso.rotation.x = lerp(rig.torso.rotation.x, isAb ? 0.22 : 0.1, s * 0.8);
    rig.torso.rotation.y = lerp(rig.torso.rotation.y, -p.moveLocalX * 0.18, s);

    // Dynamic anime jet-ascent legs: front knee driven up, trailing leg stretched sleekly into the jetwash
    rig.leftLeg.hip.rotation.set(lerp(rig.leftLeg.hip.rotation.x, isAb ? 0.72 : 0.48, s * 0.85), 0, lerp(rig.leftLeg.hip.rotation.z, -0.14, s));
    rig.leftLeg.knee.rotation.x = lerp(rig.leftLeg.knee.rotation.x, isAb ? -1.02 : -0.76, s * 0.85);
    rig.leftLeg.ankle.rotation.x = lerp(rig.leftLeg.ankle.rotation.x, -0.52, s);

    rig.rightLeg.hip.rotation.set(lerp(rig.rightLeg.hip.rotation.x, isAb ? -0.34 : -0.18, s * 0.85), 0, lerp(rig.rightLeg.hip.rotation.z, 0.12, s));
    rig.rightLeg.knee.rotation.x = lerp(rig.rightLeg.knee.rotation.x, isAb ? -0.18 : -0.26, s * 0.85);
    rig.rightLeg.ankle.rotation.x = lerp(rig.rightLeg.ankle.rotation.x, -0.68, s);

    // Swept-back fighter delta wings during AB climb
    const wingSweep = isAb ? 0.48 : 0.14;
    rig.leftWingPivot.rotation.y = lerp(rig.leftWingPivot.rotation.y, wingSweep, s * 0.85);
    rig.rightWingPivot.rotation.y = lerp(rig.rightWingPivot.rotation.y, -wingSweep, s * 0.85);
  } else if (isFalling) {
    // SLEEK FIGHTER-JET AERODYNAMIC DIVE (Streamlined straight trailing legs — NO frog-leg dangle!)
    const diveFactor = Math.min(1, Math.max(0, (-vy - 4) / 36));
    const windFlutter = Math.sin(t * 16) * 0.035 * diveFactor;
    const targetDivePitch = isFastDive
      ? -1.62
      : -0.28 - easeInOutQuad(diveFactor) * 0.88;

    rig.body.position.y = lerp(rig.body.position.y, 0, s * 0.7);
    rig.body.rotation.x = lerp(rig.body.rotation.x, targetDivePitch, s * 0.48);
    rig.body.rotation.z = lerp(rig.body.rotation.z, -p.moveLocalX * 0.44 + windFlutter, s * 0.8);
    rig.torso.rotation.x = lerp(rig.torso.rotation.x, -0.16 * diveFactor, s * 0.7);
    rig.torso.rotation.y = lerp(rig.torso.rotation.y, -p.moveLocalX * 0.22, s);

    // Streamlined legs trailing sleekly behind the dive (no upward frog bend!)
    const kneeStream = isFastDive ? -0.12 : -0.22 - diveFactor * 0.1;
    rig.leftLeg.hip.rotation.set(lerp(rig.leftLeg.hip.rotation.x, -0.14 + windFlutter, s * 0.8), 0, lerp(rig.leftLeg.hip.rotation.z, -0.1, s));
    rig.leftLeg.knee.rotation.x = lerp(rig.leftLeg.knee.rotation.x, kneeStream, s * 0.8);
    rig.leftLeg.ankle.rotation.x = lerp(rig.leftLeg.ankle.rotation.x, -0.85, s * 0.8);

    rig.rightLeg.hip.rotation.set(lerp(rig.rightLeg.hip.rotation.x, -0.28 - windFlutter, s * 0.8), 0, lerp(rig.rightLeg.hip.rotation.z, 0.1, s));
    rig.rightLeg.knee.rotation.x = lerp(rig.rightLeg.knee.rotation.x, kneeStream * 0.7, s * 0.8);
    rig.rightLeg.ankle.rotation.x = lerp(rig.rightLeg.ankle.rotation.x, -0.85, s * 0.8);

    // Swept tight fighter-jet delta chevron wings
    rig.leftWingPivot.rotation.y = lerp(rig.leftWingPivot.rotation.y, 0.68 + windFlutter, s * 0.85);
    rig.rightWingPivot.rotation.y = lerp(rig.rightWingPivot.rotation.y, -0.68 - windFlutter, s * 0.85);
  } else if (isBoostingOrDash || p.speedRatio > 0.62) {
    // SNAPPY BOOST RECOVERY FLIP -> HIGH-SPEED TURBO JET-FIGHTER FLIGHT!
    const bank = -p.moveLocalX * (p.quickBoosting ? 0.62 : 0.44) + yawBank;
    const leanFwd = p.quickBoosting ? -0.68 : -0.52 - Math.max(0, p.moveLocalZ) * 0.18;

    rig.body.position.y = lerp(rig.body.position.y, Math.sin(t * 14) * 0.06, s);
    // Smooth jet-fighter aerodynamic pitch transition
    rig.body.rotation.x = lerp(rig.body.rotation.x, leanFwd + p.pitchRad * 0.42, s * 0.95);
    rig.body.rotation.z = lerp(rig.body.rotation.z, bank, s * 1.4);
    rig.torso.rotation.x = lerp(rig.torso.rotation.x, -0.2, s * 1.4);
    rig.torso.rotation.y = lerp(rig.torso.rotation.y, -p.moveLocalX * 0.26, s * 1.4);

    // Dynamic asymmetric jet-trail legs (one tucked, one streaming straight back)
    const strafeBendL = p.moveLocalX < -0.1 ? 0.58 : -0.48;
    const strafeBendR = p.moveLocalX > 0.1 ? 0.58 : -0.62;

    rig.leftLeg.hip.rotation.x = lerp(rig.leftLeg.hip.rotation.x, strafeBendL, s * 1.3);
    rig.leftLeg.hip.rotation.z = lerp(rig.leftLeg.hip.rotation.z, -0.14 - p.moveLocalX * 0.12, s);
    rig.leftLeg.knee.rotation.x = lerp(rig.leftLeg.knee.rotation.x, p.quickBoosting ? -1.08 : -0.65, s * 1.3);
    rig.leftLeg.ankle.rotation.x = lerp(rig.leftLeg.ankle.rotation.x, -0.72, s);

    rig.rightLeg.hip.rotation.x = lerp(rig.rightLeg.hip.rotation.x, strafeBendR, s * 1.3);
    rig.rightLeg.hip.rotation.z = lerp(rig.rightLeg.hip.rotation.z, 0.14 - p.moveLocalX * 0.12, s);
    rig.rightLeg.knee.rotation.x = lerp(rig.rightLeg.knee.rotation.x, p.quickBoosting ? -0.55 : -0.88, s * 1.3);
    rig.rightLeg.ankle.rotation.x = lerp(rig.rightLeg.ankle.rotation.x, -0.72, s);

    // Wings flare wide with subtle asymmetric banking aileron motion
    const flare = p.quickBoosting ? -0.54 : -0.34;
    rig.leftWingPivot.rotation.y = lerp(rig.leftWingPivot.rotation.y, flare - p.moveLocalX * 0.16, s * 1.4);
    rig.rightWingPivot.rotation.y = lerp(rig.rightWingPivot.rotation.y, -flare - p.moveLocalX * 0.16, s * 1.4);
  } else {
    // Expressive Grounded Idle OR Alive Aerial Hover Posture
    const breath = Math.sin(t * 2.4);
    const bob = p.grounded ? breath * 0.05 : Math.sin(t * 3.2) * 0.22;
    rig.body.position.y = lerp(rig.body.position.y, bob, s);
    rig.body.rotation.x = lerp(rig.body.rotation.x, -p.moveLocalZ * 0.26 + p.pitchRad * 0.28, s);
    rig.body.rotation.z = lerp(rig.body.rotation.z, -p.moveLocalX * 0.32 + (p.grounded ? 0 : Math.sin(t * 1.5) * 0.05), s);
    rig.torso.rotation.x = lerp(rig.torso.rotation.x, -0.05 + breath * 0.03, s);
    rig.torso.rotation.y = lerp(rig.torso.rotation.y, -p.moveLocalX * 0.16 + Math.sin(t * 0.9) * 0.06, s);

    if (p.grounded) {
      rig.leftLeg.hip.rotation.set(lerp(rig.leftLeg.hip.rotation.x, 0.1, s), 0, lerp(rig.leftLeg.hip.rotation.z, -0.1, s));
      rig.leftLeg.knee.rotation.x = lerp(rig.leftLeg.knee.rotation.x, -0.22, s);
      rig.leftLeg.ankle.rotation.x = lerp(rig.leftLeg.ankle.rotation.x, 0.12, s);

      rig.rightLeg.hip.rotation.set(lerp(rig.rightLeg.hip.rotation.x, -0.08, s), 0, lerp(rig.rightLeg.hip.rotation.z, 0.1, s));
      rig.rightLeg.knee.rotation.x = lerp(rig.rightLeg.knee.rotation.x, -0.16, s);
      rig.rightLeg.ankle.rotation.x = lerp(rig.rightLeg.ankle.rotation.x, 0.14, s);
    } else {
      const hoverSwing = Math.sin(t * 2.6) * 0.1;
      rig.leftLeg.hip.rotation.set(lerp(rig.leftLeg.hip.rotation.x, 0.52 + hoverSwing, s), 0, lerp(rig.leftLeg.hip.rotation.z, -0.1, s));
      rig.leftLeg.knee.rotation.x = lerp(rig.leftLeg.knee.rotation.x, -0.94 - hoverSwing, s);
      rig.leftLeg.ankle.rotation.x = lerp(rig.leftLeg.ankle.rotation.x, -0.45, s);

      rig.rightLeg.hip.rotation.set(lerp(rig.rightLeg.hip.rotation.x, -0.22 - hoverSwing * 0.6, s), 0, lerp(rig.rightLeg.hip.rotation.z, 0.1, s));
      rig.rightLeg.knee.rotation.x = lerp(rig.rightLeg.knee.rotation.x, -0.36, s);
      rig.rightLeg.ankle.rotation.x = lerp(rig.rightLeg.ankle.rotation.x, -0.48, s);
    }

    rig.leftWingPivot.rotation.y = lerp(rig.leftWingPivot.rotation.y, 0.08 + breath * 0.05, s);
    rig.rightWingPivot.rotation.y = lerp(rig.rightWingPivot.rotation.y, -0.08 - breath * 0.05, s);
  }

  // Head tracks aim & looks down toward ground/target during head-first dive!
  const targetHeadPitch = isFalling ? 0.68 : p.pitchRad * 0.38;
  rig.head.rotation.x = lerp(rig.head.rotation.x, targetHeadPitch, s);
  rig.head.rotation.y = lerp(rig.head.rotation.y, -p.moveLocalX * 0.22 + (p.grounded && !isWalking ? Math.sin(t * 1.1) * 0.14 : 0), s);

  // Right Arm: Aim primary weapon OR sweep sleekly back alongside torso during dive!
  if (isFalling && p.recoil < 0.05) {
    rig.rightArm.shoulder.rotation.x = lerp(rig.rightArm.shoulder.rotation.x, -0.82, s * 0.75);
    rig.rightArm.shoulder.rotation.z = lerp(rig.rightArm.shoulder.rotation.z, isFastDive ? 0.16 : 0.28, s * 0.75);
    rig.rightArm.elbow.rotation.x = lerp(rig.rightArm.elbow.rotation.x, 0.22, s * 0.75);
  } else {
    const aimPitch = 0.72 + p.pitchRad * 0.65 - p.recoil * 0.44;
    const walkSwingR = isWalking ? Math.sin(rig.animPhase + Math.PI) * 0.16 : 0;
    const fallArmZ = landCrouch > 0.2 ? 0.42 : isBoostingOrDash ? 0.24 : 0.14;
    rig.rightArm.shoulder.rotation.x = lerp(rig.rightArm.shoulder.rotation.x, aimPitch + walkSwingR, s * 1.5);
    rig.rightArm.shoulder.rotation.z = lerp(rig.rightArm.shoulder.rotation.z, fallArmZ, s);
    rig.rightArm.elbow.rotation.x = lerp(rig.rightArm.elbow.rotation.x, 0.62 + p.recoil * 0.56, s * 1.7);
  }

  // Left Arm & Full-Body Starward / GVG Acrobatic 3-Hit Melee Choreography!
  rig.meleeBlade.visible = p.meleeTimer > 0;
  if (p.meleeTimer > 0) {
    const dur = Math.max(0.22, p.meleeDuration ?? 0.34);
    const rawProg = Math.max(0, Math.min(1, 1 - p.meleeTimer / dur));
    const step = p.meleeComboStep ?? 0;

    // Oversized glowing anime beam blade scale during active slash!
    const bladePulse = 0.85 + Math.sin(rawProg * Math.PI) * 0.45;
    if (step === 2) {
      rig.meleeBlade.scale.set(2.0, 2.0, 2.9 * bladePulse);
    } else {
      rig.meleeBlade.scale.set(1.5, 1.5, 2.25 * bladePulse);
    }

    // Snappy GVG timing: tight wind-up (0..0.15) -> hyper-fast strike (0.15..0.62) -> stylish pose hold (0.62..1)
    const swing =
      rawProg < 0.15
        ? -0.22 * easeInOutQuad(rawProg / 0.15)
        : rawProg < 0.62
          ? -0.22 + 1.22 * easeOutCubic((rawProg - 0.15) / 0.47)
          : 1.0;

    if (step === 0) {
      // HIT 1 (Starward / GVG Dash-In Diagonal Cross Cleave):
      // Deep forward lean + banking roll + trailing jet-legs + full-torso whip slash!
      rig.body.rotation.x = -0.46;
      rig.body.rotation.y = -0.35 + swing * 0.65;
      rig.body.rotation.z = -0.38 + swing * 0.68;
      rig.torso.rotation.x = -0.22;
      rig.torso.rotation.y = -1.15 + swing * 2.35;
      rig.head.rotation.y = 0.45 - swing * 0.6;

      rig.leftArm.shoulder.rotation.x = 1.55 - swing * 0.65;
      rig.leftArm.shoulder.rotation.y = -1.4 + swing * 2.9;
      rig.leftArm.shoulder.rotation.z = -0.92 + swing * 0.62;
      rig.leftArm.elbow.rotation.x = 0.12 + Math.sin(Math.max(0, swing) * Math.PI) * 0.35;

      // Right arm flung back for dramatic anime silhouette
      rig.rightArm.shoulder.rotation.x = -0.68 - swing * 0.35;
      rig.rightArm.shoulder.rotation.z = 0.68;
      rig.rightArm.elbow.rotation.x = 0.42;

      // Asymmetric flying kick/dash-in legs
      rig.leftLeg.hip.rotation.set(0.82, 0, -0.18);
      rig.leftLeg.knee.rotation.x = -1.25;
      rig.rightLeg.hip.rotation.set(-0.62, 0, 0.22);
      rig.rightLeg.knee.rotation.x = -0.25;

      rig.leftWingPivot.rotation.y = -0.68;
      rig.rightWingPivot.rotation.y = 0.68;
    } else if (step === 1) {
      // HIT 2 (Starward Aerial Somersault Rising Slash!):
      // Full 360-degree vertical somersault flip carving an upward wheel of beam light!
      const flipAngle = -easeOutCubic(rawProg) * Math.PI * 2;
      rig.body.rotation.x = flipAngle;
      rig.body.rotation.y = 0.25;
      rig.body.rotation.z = 0.22 * Math.sin(rawProg * Math.PI);
      rig.torso.rotation.x = 0.28;
      rig.torso.rotation.y = -0.35;

      // Blade held straight overhead/forward forming a vertical buzzsaw arc during flip
      rig.leftArm.shoulder.rotation.x = 2.45;
      rig.leftArm.shoulder.rotation.y = -0.15;
      rig.leftArm.shoulder.rotation.z = -0.28;
      rig.leftArm.elbow.rotation.x = 0.12;

      rig.rightArm.shoulder.rotation.x = -0.45;
      rig.rightArm.shoulder.rotation.z = 0.78;
      rig.rightArm.elbow.rotation.x = 0.65;

      // Tightly tucked somersault knees
      rig.leftLeg.hip.rotation.set(1.15, 0, -0.16);
      rig.leftLeg.knee.rotation.x = -1.55;
      rig.rightLeg.hip.rotation.set(0.95, 0, 0.16);
      rig.rightLeg.knee.rotation.x = -1.45;

      rig.leftWingPivot.rotation.y = -0.82;
      rig.rightWingPivot.rotation.y = 0.82;
    } else {
      // HIT 3 (Starward 720° Hyper-Cyclone Finisher!):
      // Blazing double-rotation aerial spin slamming enemy away with massive energy rings!
      const spinAngle = easeOutCubic(rawProg) * Math.PI * 4;
      rig.body.rotation.y = spinAngle;
      rig.body.rotation.x = -0.44;
      rig.body.rotation.z = 0.32 * Math.sin(rawProg * Math.PI);
      rig.torso.rotation.x = -0.26;
      rig.torso.rotation.y = 0.55;

      rig.leftArm.shoulder.rotation.x = 1.48;
      rig.leftArm.shoulder.rotation.y = -0.4;
      rig.leftArm.shoulder.rotation.z = -1.25;
      rig.leftArm.elbow.rotation.x = 0.1;

      rig.rightArm.shoulder.rotation.x = 0.52;
      rig.rightArm.shoulder.rotation.z = 1.15;
      rig.rightArm.elbow.rotation.x = 0.2;

      rig.leftLeg.hip.rotation.set(0.98, 0, -0.2);
      rig.leftLeg.knee.rotation.x = -1.35;
      rig.rightLeg.hip.rotation.set(-0.48, 0, 0.24);
      rig.rightLeg.knee.rotation.x = -0.45;

      rig.leftWingPivot.rotation.y = -0.92;
      rig.rightWingPivot.rotation.y = 0.92;
    }

    // Roar thrusters at max during melee choreography
    for (const flame of rig.thrusterFlames) {
      flame.visible = true;
      flame.scale.set(1.4, 3.1 + Math.sin(t * 45) * 0.35, 1.4);
    }
  } else if (isFalling) {
    // Aerodynamic swept-back skydiver arm tucked cleanly along hull!
    rig.leftArm.shoulder.rotation.x = lerp(rig.leftArm.shoulder.rotation.x, -0.88, s * 0.75);
    rig.leftArm.shoulder.rotation.y = lerp(rig.leftArm.shoulder.rotation.y, 0.15, s * 0.75);
    rig.leftArm.shoulder.rotation.z = lerp(rig.leftArm.shoulder.rotation.z, isFastDive ? -0.16 : -0.28, s * 0.75);
    rig.leftArm.elbow.rotation.x = lerp(rig.leftArm.elbow.rotation.x, 0.22, s * 0.75);
  } else if (landCrouch > 0.15 && p.grounded) {
    // 3-Point Superhero landing: left arm reaches down to brace against deck!
    rig.leftArm.shoulder.rotation.x = lerp(rig.leftArm.shoulder.rotation.x, 0.95, s * 1.6);
    rig.leftArm.shoulder.rotation.y = lerp(rig.leftArm.shoulder.rotation.y, 0.2, s);
    rig.leftArm.shoulder.rotation.z = lerp(rig.leftArm.shoulder.rotation.z, -0.42, s * 1.6);
    rig.leftArm.elbow.rotation.x = lerp(rig.leftArm.elbow.rotation.x, 0.22, s * 1.6);
  } else {
    const walkSwingL = isWalking ? Math.sin(rig.animPhase) * 0.52 : 0;
    const boostArmL = isBoostingOrDash ? -0.78 : isClimbing ? -0.52 : 0.22;
    rig.leftArm.shoulder.rotation.x = lerp(rig.leftArm.shoulder.rotation.x, boostArmL + walkSwingL, s);
    rig.leftArm.shoulder.rotation.y = lerp(rig.leftArm.shoulder.rotation.y, 0, s);
    rig.leftArm.shoulder.rotation.z = lerp(rig.leftArm.shoulder.rotation.z, isBoostingOrDash ? -0.48 : isClimbing ? -0.36 : -0.18, s);
    rig.leftArm.elbow.rotation.x = lerp(rig.leftArm.elbow.rotation.x, isBoostingOrDash ? 0.34 : isWalking ? 0.62 : 0.48, s);
  }

  // Roaring Multi-Layer Turbo Afterburner Plumes (Backpack + Foot Sole/Calf Verniers!)
  const abClimb = Boolean(p.afterburnerClimb);
  const ecoHover = Boolean(p.ecoThrusting);
  const activeThrust = p.quickBoosting || p.boosting || abClimb || ecoHover || isPullingUp || isGroundSkating || isAssaultBoosting || isBoostKicking;
  const flicker = Math.sin(t * 58) * 0.24 + Math.cos(t * 92) * 0.12;

  const flameScale = isBoostKicking || isAssaultBoosting
    ? 3.55 + flicker * 1.4
    : p.quickBoosting
      ? 3.25 + flicker * 1.4
      : p.boosting || abClimb || isGroundSkating
        ? 2.35 + flicker
        : isPullingUp
          ? 1.95 + flicker * 0.9
          : ecoHover
            ? 0.92 + flicker * 0.32
            : isFalling || p.grounded
              ? 0.04
              : 0.58 + flicker * 0.22;

  const flameW = isBoostKicking || isAssaultBoosting || p.quickBoosting
    ? 1.48 + flicker * 0.25
    : p.boosting || abClimb || isGroundSkating
      ? 1.2 + flicker * 0.18
      : isPullingUp
        ? 1.12 + flicker * 0.15
        : ecoHover
          ? 0.78
          : 0.42;

  for (const flame of rig.thrusterFlames) {
    flame.visible = flameScale > 0.08;
    flame.scale.set(flameW, Math.max(0.05, flameScale), flameW);
  }

  const footScale = isBoostKicking
    ? 3.6 + flicker * 1.2
    : isAssaultBoosting
      ? 3.1 + flicker * 1.0
      : isPullingUp
        ? (pullupProg < 0.55 ? 2.65 : 1.75) + flicker * 1.1
        : abClimb || p.quickBoosting
          ? 2.25 + flicker * 0.95
          : p.boosting || isGroundSkating
            ? 1.72 + flicker * 0.65
            : ecoHover
              ? 1.05 + Math.min(0.45, Math.max(0, p.moveLocalY) * 0.7) + flicker * 0.3
              : isFalling || p.grounded
                ? 0.02
                : 0.52 + flicker * 0.18;

  const footW = isBoostKicking || isAssaultBoosting || isPullingUp || abClimb || p.quickBoosting
    ? 1.32 + flicker * 0.2
    : p.boosting || isGroundSkating
      ? 1.06 + flicker * 0.14
      : activeThrust
        ? 0.85
        : 0.46;

  for (const fFlame of rig.footThrusterFlames) {
    fFlame.visible = footScale > 0.08;
    fFlame.scale.set(footW, Math.max(0.04, footScale), footW);
  }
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
    g.add(box(1.8, 1.5, 2.8, sMat, -4.2, 1.4, -0.6));
    g.add(box(1.8, 1.5, 2.8, sMat, 4.2, 1.4, -0.6));
    g.add(box(1.6, 1.4, 0.6, eMat, -2.0, 0, 6.4));
    g.add(box(1.6, 1.4, 0.6, eMat, 2.0, 0, 6.4));
  } else if (type === 'turret') {
    g.add(box(6.0, 4.2, 6.0, fMat, 0, 0, 0));
    g.add(box(4.4, 2.6, 4.4, pMat, 0, 3.0, 0));
    g.add(box(1.1, 1.1, 5.2, sMat, -1.3, 3.2, -3.5));
    g.add(box(1.1, 1.1, 5.2, sMat, 1.3, 3.2, -3.5));
    g.add(box(2.2, 1.0, 0.5, eMat, 0, 3.2, -2.25));
  } else if (type === 'boss_archon') {
    g.add(box(5.6, 6.4, 4.2, pMat, 0, 0, 0));
    g.add(box(3.4, 2.4, 3.0, sMat, 0, 4.4, -0.4));
    g.add(box(2.4, 0.8, 0.6, eMat, 0, 4.5, -1.95));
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
      g.add(box(2.6, 5.2, 2.8, fMat, side * 4.4, -0.6, -1.2));
      g.add(box(1.4, 1.6, 6.2, sMat, side * 4.4, -2.0, -4.6));
      g.add(box(0.8, 0.8, 1.2, eMat, side * 4.4, -2.0, -7.8));
    }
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
 * Builds the colossal friendly Sky-Carrier base "AEGIS-7" for Open World Free Roam!
 * Players can land and walk directly on its illuminated flight deck to repair & dock.
 */
export function buildAegisCarrierBase(): THREE.Group {
  const g = new THREE.Group();
  const deckMat = makeMat(getArmorPixelTexture('#2e3c4c', '#ff9d2e'));
  const hullMat = makeMat(getArmorPixelTexture('#8b9db0', '#2b5269'));
  const frameMat = makeMat(getFramePixelTexture('#1c2530'));
  const cyanMat = makeGlowMat('#3ef0d0');
  const amberMat = makeGlowMat('#ff9d2e');

  // Wide walkable flat flight deck (surface at local y = 0)
  g.add(box(42, 4, 86, deckMat, 0, -2, 0));
  // Armored lower hull & keel
  g.add(box(34, 12, 74, hullMat, 0, -10, 2));
  g.add(box(20, 6, 56, frameMat, 0, -19, 4));

  // Runway guiding strips on deck
  g.add(box(1.4, 0.3, 68, amberMat, -16, 0.15, 0));
  g.add(box(1.4, 0.3, 68, amberMat, 16, 0.15, 0));
  g.add(box(14, 0.3, 14, cyanMat, 0, 0.15, 0)); // center repair/hangar pad

  // Starboard command bridge island
  g.add(box(10, 16, 22, hullMat, 18, 8, 12));
  g.add(box(7, 3, 12, cyanMat, 16, 13, 8));
  g.add(box(1.6, 12, 1.6, frameMat, 18, 22, 14));
  g.add(box(2.4, 2.4, 2.4, amberMat, 18, 28, 14));

  // Huge rear anti-grav turbines
  for (const sx of [-13, 13]) {
    g.add(box(9, 8, 14, frameMat, sx, -8, 42));
    g.add(box(6.5, 5.5, 1.5, cyanMat, sx, -8, 49.5));
  }

  return g;
}

/**
 * Builds a floating glowing pixel Relay Beacon / Sector Outpost Tower.
 */
export function buildRelayBeacon(captured = false): THREE.Group {
  const g = new THREE.Group();
  const frameMat = makeMat(getFramePixelTexture('#2c3847'));
  const trimMat = makeMat(getArmorPixelTexture(captured ? '#3ef0d0' : '#ff9d2e', '#ffffff'));
  const glowColor = captured ? '#3ef0d0' : '#ff4757';
  const glowMat = makeGlowMat(glowColor);

  g.add(box(3.2, 9.5, 3.2, frameMat, 0, 0, 0));
  g.add(box(6.4, 1.4, 6.4, trimMat, 0, 2.6, 0));
  g.add(box(6.4, 1.4, 6.4, trimMat, 0, -2.2, 0));
  const core = box(2.6, 2.6, 2.6, glowMat, 0, 6.2, 0);
  core.name = 'beacon_core';
  g.add(core);

  const beam = new THREE.Mesh(
    new THREE.BoxGeometry(0.8, 72, 0.8),
    new THREE.MeshBasicMaterial({ color: glowColor, transparent: true, opacity: 0.42 })
  );
  beam.name = 'beacon_beam';
  beam.position.set(0, 42, 0);
  g.add(beam);
  return g;
}

/**
 * Builds a glowing golden pixel Salvage Crate for Open World exploration.
 */
export function buildSalvageCrate(): THREE.Group {
  const g = new THREE.Group();
  const crateMat = makeMat(getArmorPixelTexture('#e3b341', '#ffffff'));
  const trimMat = makeMat(getFramePixelTexture('#2a241b'));
  const glowMat = makeGlowMat('#ffd23f');

  g.add(box(3.2, 3.2, 3.2, crateMat, 0, 0, 0));
  g.add(box(3.6, 0.7, 3.6, trimMat, 0, 0, 0));
  g.add(box(0.7, 3.6, 3.6, trimMat, 0, 0, 0));
  g.add(box(1.4, 1.4, 3.4, glowMat, 0, 0, 0));

  // Vertical golden loot pillar so players can spot crates from afar
  const beam = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 38, 0.45),
    new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.35 })
  );
  beam.position.set(0, 20, 0);
  g.add(beam);
  return g;
}

/**
 * Builds a crisp 16x16 NearestFilter pixel circular ground shadow plane for precise landing/depth reads.
 */
export function buildPixelShadowMesh(): THREE.Mesh {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 16;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 16, 16);
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const d = Math.hypot(x - 7.5, y - 7.5);
      if (d <= 4.5) {
        ctx.fillStyle = 'rgba(4, 8, 14, 0.72)';
        ctx.fillRect(x, y, 1, 1);
      } else if (d <= 6.8) {
        ctx.fillStyle = 'rgba(4, 8, 14, 0.36)';
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;

  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    opacity: 0.72,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 7.6), mat);
  mesh.rotation.x = -Math.PI * 0.5;
  return mesh;
}

/**
 * Builds an autonomous pixel orbit Funnel / Bit Drone mesh.
 */
export function buildFunnelDroneMesh(energyHex: string): THREE.Group {
  const g = new THREE.Group();
  const hullMat = makeMat(getArmorPixelTexture('#2d3a4b', '#8fa6bd'));
  const glowMat = makeGlowMat(energyHex);

  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.85, 0), glowMat);
  const finL = box(0.32, 0.45, 2.2, hullMat, -0.82, 0, -0.15);
  const finR = box(0.32, 0.45, 2.2, hullMat, 0.82, 0, -0.15);
  const cap = box(1.2, 0.35, 1.4, hullMat, 0, 0.52, 0);
  g.add(core, finL, finR, cap);
  return g;
}
