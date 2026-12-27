import * as THREE from 'three';
import {
  CameraMode,
  CombatResult,
  ComputedMechStats,
  EnemyArchetype,
  MechLoadout,
  MissionDefinition,
  OpenWorldProgress,
  PixelQuality,
  RadioMessage,
  RivalProfile,
} from '../types';
import { computeMechStats, getPartById } from '../data/catalog';
import { RIVAL_PROFILES } from '../data/missions';
import {
  animateMechRig,
  buildEnemyMesh,
  buildEscortCarrier,
  buildFunnelDroneMesh,
  buildPixelShadowMesh,
  buildRelayBeacon,
  buildSalvageCrate,
  buildValkyrieMech,
  loadoutToStyleSpec,
  MechRig,
} from './mechBuilder';
import { buildHangarStage, buildOpenWorld, buildPixelWorld, PixelWorld } from './worldBuilder';
import { createPixelParticleTexture } from './pixelTextures';
import {
  HudDamagePopup,
  HudOverdriveCutin,
  HudSnapshot,
  HudTargetInfo,
  PixelHudRenderer,
} from './pixelHud';
import { InputManager } from './inputManager';
import { audio } from './audio';

interface EnemyEntity {
  id: string;
  name: string;
  type: EnemyArchetype;
  mesh: THREE.Object3D;
  rig?: MechRig;
  rival?: RivalProfile;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  homePos: THREE.Vector3;
  leashRadius: number;
  bountyCredits?: number;
  openBossId?: string;
  hp: number;
  maxHp: number;
  stagger: number;
  maxStagger: number;
  staggeredTimer: number;
  radius: number;
  fireCooldown: number;
  missileCooldown: number;
  dashCooldown: number;
  telegraphTimer: number;
  strafeDir: number;
  lowHpSpoken: boolean;
  phase2Triggered: boolean;
  hitFlash: number;
}

interface ProjectileEntity {
  mesh: THREE.Object3D;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  fromPlayer: boolean;
  isMissile: boolean;
  damage: number;
  life: number;
  target?: EnemyEntity;
  targetPlayer?: boolean;
  smokeTimer: number;
  speed: number;
  turnRate: number;
}

interface ParticleEntity {
  sprite: THREE.Sprite;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
}

interface DamagePopupEntity {
  pos: THREE.Vector3;
  velY: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  big?: boolean;
}

interface BeaconEntity {
  id: string;
  label: string;
  mesh: THREE.Group;
  pos: THREE.Vector3;
  scanned: boolean;
  progress: number;
}

interface CrateEntity {
  id: string;
  mesh: THREE.Group;
  pos: THREE.Vector3;
  collected: boolean;
  credits: number;
}

export interface OpenWorldHudStatus {
  zoneName: string;
  nearBase: boolean;
  cratesCollected: number;
  cratesTotal: number;
  relaysCaptured: number;
  relaysTotal: number;
}

export interface OpenWorldMapData {
  worldRadius: number;
  zoneName: string;
  player: { x: number; y: number; z: number; yaw: number };
  customWaypoint?: { x: number; z: number } | null;
  relays: Array<{ id: string; label: string; x: number; y: number; z: number; captured: boolean }>;
  crates: Array<{ id: string; x: number; z: number; collected: boolean }>;
  boostGates: Array<{ x: number; z: number }>;
  enemies: Array<{ name: string; x: number; z: number; isBoss: boolean }>;
}

export interface EngineCallbacks {
  onRadio: (msg: RadioMessage) => void;
  onCombatEnd: (result: CombatResult) => void;
  onPauseToggle: () => void;
  onOpenWorldDock: () => void;
  onMapToggle?: () => void;
  onOpenWorldReward: (payload: {
    credits: number;
    crateId?: string;
    relayId?: string;
    bossId?: string;
  }) => void;
  onOpenWorldStatusChange: (status: OpenWorldHudStatus) => void;
  onPhotoModeChange?: (active: boolean) => void;
  onSquadChange?: (idx: number) => void;
  onAchievementUnlock?: (id: string) => void;
}

const OPEN_WORLD_CRATES: Array<{ id: string; x: number; y: number; z: number; credits: number }> = [
  { id: 'crate_nw_spire', x: -340, y: 168, z: -280, credits: 450 },
  { id: 'crate_nw_bridge', x: -410, y: 127, z: -335, credits: 400 },
  { id: 'crate_ne_wreck', x: 420, y: 112, z: -370, credits: 550 },
  { id: 'crate_sw_pylon', x: -490, y: 238, z: 410, credits: 500 },
  { id: 'crate_se_ring', x: 280, y: 158, z: 480, credits: 600 },
  { id: 'crate_north_gate', x: 0, y: 184, z: -560, credits: 500 },
];

const OPEN_WORLD_RELAYS: Array<{ id: string; label: string; x: number; y: number; z: number }> = [
  { id: 'relay_nw', label: 'RELAY-NW', x: -480, y: 208, z: -390 },
  { id: 'relay_ne', label: 'RELAY-NE', x: 500, y: 178, z: -420 },
  { id: 'relay_sw', label: 'RELAY-SW', x: -360, y: 212, z: 310 },
  { id: 'relay_se', label: 'RELAY-SE', x: 540, y: 168, z: 270 },
];

/**
 * Core 3D Low-Resolution Pixel-Art Mecha Engine.
 * Supports Title Showcase, Interactive Hangar Turntable, Story/Arena Missions,
 * AND Full 3D Pixel-Art Open World Exploration with Genshin/WuWa Ultimate Cutscenes,
 * Armored Core ACS Stagger & Ground Hover-Skating, and Overclock Perfect Dodge!
 */
export class RoboRealmEngine {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private hudRenderer: PixelHudRenderer;
  private input: InputManager;
  private callbacks: EngineCallbacks;

  private canvas: HTMLCanvasElement;
  private hudCanvas: HTMLCanvasElement;
  private pixelQuality: PixelQuality = 'retro';
  private pixelW = 384;
  private pixelH = 216;

  private mode: 'title' | 'hangar' | 'combat' | 'openworld' = 'title';
  private paused = false;
  private rafId = 0;
  private lastTime = 0;

  // Hangar / Title preview state
  private hangarStage: { group: THREE.Group; platform: THREE.Group } | null = null;
  private previewRig: MechRig | null = null;
  private previewYaw = 0.5;
  private previewAutoSpin = true;
  private currentLoadout: MechLoadout;

  // Combat / Open World State
  private world: PixelWorld | null = null;
  private activeMission: MissionDefinition | null = null;
  private playerRig: MechRig | null = null;
  private playerStats!: ComputedMechStats;
  private playerPos = new THREE.Vector3(0, 75, 0);
  private playerVel = new THREE.Vector3();
  private playerYaw = 0;
  private legYaw = 0;
  private prevPlayerYaw = 0;
  private playerYawRate = 0;
  private playerPitch = 0;
  private playerGrounded = false;
  private playerGroundSkating = false;
  private playerHeavyLanding = false;
  private playerFalling = false;
  private landingTimer = 0;
  private divePullupTimer = 0;
  private divePullupDuration = 0.65;
  private divePullupIntensity = 0;
  private camVertLag = 0;
  private cameraBobImpulse = 0;
  private brakingRatio = 0;
  private enRedlineTimer = 0;
  private assaultBoosting = false;
  private airForwardBoostTimer = 0;
  private boostKickTimer = 0;
  private boostKickDuration = 0.36;
  private prevThrusterZone: 'off' | 'eco' | 'ab' = 'off';
  private playerAp = 1500;
  private playerEn = 150;
  private cameraMode: CameraMode = 'tps';

  // Ground shadow, autonomous funnels & 3D pixel blade ribbon trail
  private groundShadow: THREE.Mesh | null = null;
  private funnels: Array<{ mesh: THREE.Group; phase: number; fireCd: number }> = [];
  private bladeRibbonMesh: THREE.Mesh | null = null;
  private bladeRibbonGeo: THREE.BufferGeometry | null = null;
  private bladeRibbonPts: Array<{ base: THREE.Vector3; tip: THREE.Vector3 }> = [];

  // Squad Tag-In (1/2/3)
  private squadLoadouts: MechLoadout[] = [];
  private activeSquadIndex = 0;
  private squadTagCooldown = 0;

  // Boost Gate Time-Trial Chain
  private gateChainCount = 0;
  private gateChainTimer = 0;

  // Photo Mode
  private photoMode = false;
  private photoOrbitYaw = 0.45;
  private photoOrbitPitch = 0.14;
  private photoOrbitDist = 11.5;
  private photoPose: 'idle' | 'flight' | 'ultimate' = 'idle';

  private primaryCooldown = 0;
  private missileCooldown = 0;
  private meleeCooldown = 0;
  private overdriveCooldown = 0;
  private meleeSlashTimer = 0;
  private meleeSlashDuration = 0.3;
  private meleeComboStep = 0;
  private meleeComboWindow = 0;
  private meleeFocusTarget: EnemyEntity | null = null;
  private hitstopTimer = 0;
  private slowMoTimer = 0;
  private overclockTimer = 0;
  private gateBoostTimer = 0;
  private bannerAlertTimer = 0;
  private bannerAlertText = '';
  private comboCount = 0;
  private comboTimer = 0;
  private combatStance: 'assault' | 'mobility' | 'aegis' = 'assault';
  private aegisPulseCooldown = 0;
  private customWaypoint: THREE.Vector3 | null = null;
  private worldEventTimer = 42;
  private cameraShakeTimer = 0;
  private cameraShakeAmp = 0;
  private overdriveCutinTimer = 0;
  private readonly overdriveCutinDuration = 2.15;
  private overdriveBeamFired = false;
  private overdrivePendingDir = new THREE.Vector3(0, 0, -1);
  private overdriveHaloGroup: THREE.Group | null = null;
  private quickBoostTimer = 0;
  private quickBoostDir = new THREE.Vector3();
  private invulnTimer = 0;
  private damageFlash = 0;
  private hitMarkerTimer = 0;
  private recoilBloom = 0;
  private afterimageTimer = 0;
  private turboTrailTimer = 0;

  // Cockpit interior animated pilot controls state
  private cockpitStickX = 0;
  private cockpitStickY = 0;
  private cockpitThrottle = 0;
  private cockpitStrafeX = 0;
  private cockpitFiring = false;
  private cockpitMissileHold = false;
  private cockpitMissileFlash = 0;
  private cockpitAltInput = 0;
  private cockpitBootTimer = 1;

  // Multi-lock & Hard-Lock targeting state
  private lockQueue: EnemyEntity[] = [];
  private lockAccum = 0;
  private lockedTarget: EnemyEntity | null = null;
  private lockSwitchCooldown = 0;

  // Entities
  private enemies: EnemyEntity[] = [];
  private projectiles: ProjectileEntity[] = [];
  private particles: ParticleEntity[] = [];
  private damagePopups: DamagePopupEntity[] = [];
  private beacons: BeaconEntity[] = [];
  private crates: CrateEntity[] = [];
  private escortMesh: THREE.Group | null = null;
  private escortPos = new THREE.Vector3(0, 82, 40);
  private escortHp = 0;
  private escortMaxHp = 0;

  // Open World tracking
  private openProgress: OpenWorldProgress = { collectedCrates: [], capturedRelays: [], defeatedBosses: [] };
  private currentZoneName = 'AEGIS-7 BASE';
  private nearBase = true;
  private patrolRespawnTimer = 0;

  // Mission progression
  private waveIndex = 0;
  private halfBeaconsTriggered = false;
  private missionTime = 0;
  private killCount = 0;
  private combatEnded = false;
  private nextEntityId = 1;

  // Shared pixel particle textures & geometries
  private texExplosion: THREE.CanvasTexture;
  private texSmoke: THREE.CanvasTexture;
  private texSpark: THREE.CanvasTexture;
  private texRing: THREE.CanvasTexture;
  private bulletGeo = new THREE.BoxGeometry(0.45, 0.45, 3.2);
  private heavyBulletGeo = new THREE.BoxGeometry(0.95, 0.95, 2.2);
  private missileGeo = new THREE.BoxGeometry(0.55, 0.55, 2.1);

  constructor(
    canvas: HTMLCanvasElement,
    hudCanvas: HTMLCanvasElement,
    initialLoadout: MechLoadout,
    callbacks: EngineCallbacks
  ) {
    this.canvas = canvas;
    this.hudCanvas = hudCanvas;
    this.currentLoadout = initialLoadout;
    this.squadLoadouts = [initialLoadout];
    this.callbacks = callbacks;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'high-performance',
      alpha: false,
      preserveDrawingBuffer: true,
    });
    this.renderer.setPixelRatio(1);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(64, 16 / 9, 0.5, 1450);
    this.hudRenderer = new PixelHudRenderer(hudCanvas);
    this.input = new InputManager(canvas);

    this.texExplosion = createPixelParticleTexture('explosion');
    this.texSmoke = createPixelParticleTexture('smoke');
    this.texSpark = createPixelParticleTexture('spark');
    this.texRing = createPixelParticleTexture('ring');

    this.resize();
    window.addEventListener('resize', () => this.resize());

    this.enterTitleMode(initialLoadout);
    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  public getInputManager(): InputManager {
    return this.input;
  }

  public isOpenWorldMode(): boolean {
    return this.mode === 'openworld';
  }

  public setPixelQuality(q: PixelQuality): void {
    this.pixelQuality = q;
    this.resize();
  }

  public setPaused(p: boolean): void {
    this.paused = p;
    if (this.mode === 'combat' || this.mode === 'openworld') {
      this.input.setActive(!p);
    }
  }

  public getCameraMode(): CameraMode {
    return this.cameraMode;
  }

  public toggleCameraMode(): CameraMode {
    this.cameraMode = this.cameraMode === 'tps' ? 'cockpit' : 'tps';
    if (this.cameraMode === 'cockpit') {
      this.cockpitBootTimer = 0;
      audio.playCockpitBoot();
    } else {
      audio.playUiClick(false);
    }
    return this.cameraMode;
  }

  public rotatePreview(deltaX: number): void {
    this.previewAutoSpin = false;
    this.previewYaw += deltaX * 0.012;
  }

  public resize(): void {
    const vw = Math.max(320, window.innerWidth);
    const vh = Math.max(240, window.innerHeight);
    const aspect = vw / vh;

    const targetShortEdge = this.pixelQuality === 'chunky' ? 176 : this.pixelQuality === 'crisp' ? 270 : 216;
    if (aspect >= 1) {
      this.pixelH = targetShortEdge;
      this.pixelW = Math.round(targetShortEdge * aspect);
    } else {
      this.pixelW = targetShortEdge;
      this.pixelH = Math.round(targetShortEdge / aspect);
    }

    this.renderer.setSize(this.pixelW, this.pixelH, false);
    this.hudRenderer.resize(this.pixelW, this.pixelH);
    this.camera.aspect = this.pixelW / this.pixelH;
    this.camera.updateProjectionMatrix();
  }

  private clearScene(): void {
    while (this.scene.children.length > 0) {
      this.scene.remove(this.scene.children[0]);
    }
    this.world = null;
    this.hangarStage = null;
    this.previewRig = null;
    this.playerRig = null;
    this.overdriveHaloGroup = null;
    this.enemies = [];
    this.projectiles = [];
    this.particles = [];
    this.damagePopups = [];
    this.beacons = [];
    this.crates = [];
    this.escortMesh = null;
    this.lockQueue = [];
    this.lockedTarget = null;
    this.lockSwitchCooldown = 0;
    this.meleeComboStep = 0;
    this.meleeComboWindow = 0;
    this.meleeFocusTarget = null;
    this.hitstopTimer = 0;
    this.slowMoTimer = 0;
    this.overclockTimer = 0;
    this.gateBoostTimer = 0;
    this.bannerAlertTimer = 0;
    this.bannerAlertText = '';
    this.comboCount = 0;
    this.comboTimer = 0;
    this.combatStance = 'assault';
    this.aegisPulseCooldown = 0;
    this.customWaypoint = null;
    this.worldEventTimer = 42;
    this.cameraShakeTimer = 0;
    this.cameraShakeAmp = 0;
    this.overdriveCutinTimer = 0;
    this.overdriveBeamFired = false;
    this.groundShadow = null;
    this.funnels = [];
    this.bladeRibbonMesh = null;
    this.bladeRibbonGeo = null;
    this.bladeRibbonPts = [];
    this.legYaw = 0;
    this.brakingRatio = 0;
    this.enRedlineTimer = 0;
    this.assaultBoosting = false;
    this.airForwardBoostTimer = 0;
    this.boostKickTimer = 0;
    this.cameraBobImpulse = 0;
    this.gateChainCount = 0;
    this.gateChainTimer = 0;
    this.squadTagCooldown = 0;
    if (this.photoMode) {
      this.photoMode = false;
      this.callbacks.onPhotoModeChange?.(false);
    }
  }

  private haptic(ms: number | number[]): void {
    try {
      navigator.vibrate?.(ms);
    } catch {
      // Ignore unsupported devices
    }
  }

  public setSquadLoadouts(list: MechLoadout[], activeIdx = 0): void {
    if (list.length > 0) {
      this.squadLoadouts = list.map((l) => ({
        ...l,
        colors: { ...l.colors },
        tune: { ...l.tune },
      }));
      this.activeSquadIndex = Math.max(0, Math.min(this.squadLoadouts.length - 1, activeIdx));
    }
  }

  public switchSquadSlot(idx: number): void {
    if (this.mode !== 'combat' && this.mode !== 'openworld') return;
    if (this.combatEnded || this.photoMode) return;
    if (idx < 0 || idx >= this.squadLoadouts.length) return;
    if (idx === this.activeSquadIndex || this.squadTagCooldown > 0) return;

    const apRatio = Math.max(0.1, this.playerAp / Math.max(1, this.playerStats.maxAp));
    this.activeSquadIndex = idx;
    const nextLoadout = this.squadLoadouts[idx];
    this.currentLoadout = nextLoadout;
    this.playerStats = computeMechStats(nextLoadout);
    this.playerAp = Math.min(this.playerStats.maxAp, Math.max(1, Math.round(this.playerStats.maxAp * apRatio)));
    this.playerEn = Math.min(this.playerStats.maxEn, this.playerEn + this.playerStats.maxEn * 0.3);
    this.enRedlineTimer = 0;
    this.squadTagCooldown = 4.0;
    this.invulnTimer = Math.max(this.invulnTimer, 0.75);

    if (this.playerRig) {
      this.scene.remove(this.playerRig.root);
    }
    this.playerRig = buildValkyrieMech(loadoutToStyleSpec(nextLoadout));
    this.playerRig.root.position.copy(this.playerPos);
    this.playerRig.root.rotation.y = this.legYaw;
    this.scene.add(this.playerRig.root);
    this.rebuildPlayerFunnels();
    this.initBladeRibbon();

    // Clear enemy bullets within 48m shockwave
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      if (!p.fromPlayer && p.pos.distanceTo(this.playerPos) <= 48) {
        this.spawnParticle('spark', p.pos.clone(), new THREE.Vector3(), 0.22, 1.8, 4.0, nextLoadout.colors.energy);
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }

    // Launch 3 tag-in homing missiles!
    const tgt = (this.lockedTarget && this.lockedTarget.hp > 0 ? this.lockedTarget : null) ?? this.findNearestLockableEnemy(420);
    const right = new THREE.Vector3(Math.cos(this.playerYaw), 0, -Math.sin(this.playerYaw));
    for (let m = 0; m < 3; m++) {
      const mMesh = new THREE.Mesh(this.missileGeo, new THREE.MeshBasicMaterial({ color: nextLoadout.colors.energy }));
      const orig = this.playerPos.clone().addScaledVector(right, (m - 1) * 2.8);
      mMesh.position.copy(orig);
      this.scene.add(mMesh);
      const launch = new THREE.Vector3((m - 1) * 0.55, 0.85, 0).normalize();
      this.projectiles.push({
        mesh: mMesh,
        pos: orig,
        vel: launch.multiplyScalar(130),
        fromPlayer: true,
        isMissile: true,
        damage: 78 * this.playerStats.missileDamageMult,
        life: 3.8,
        target: tgt ?? undefined,
        smokeTimer: 0,
        speed: 168,
        turnRate: 7.4,
      });
    }

    this.spawnParticle('ring', this.playerPos.clone(), new THREE.Vector3(), 0.48, 3.0, 26.0, nextLoadout.colors.energy);
    this.spawnParticle('ring', this.playerPos.clone(), new THREE.Vector3(), 0.36, 2.0, 18.0, '#ffd23f');
    audio.playEquipPart();
    audio.playQuickBoost();
    this.haptic([30, 20, 40]);
    this.bannerAlertText = `TAG-IN // U${idx + 1}`;
    this.bannerAlertTimer = 1.6;
    this.callbacks.onSquadChange?.(idx);
  }

  public isPhotoMode(): boolean {
    return this.photoMode;
  }

  public togglePhotoMode(): void {
    if (this.mode !== 'combat' && this.mode !== 'openworld') return;
    if (this.combatEnded) return;
    this.photoMode = !this.photoMode;
    if (this.photoMode) {
      this.photoOrbitYaw = this.playerYaw + 0.45;
      this.photoOrbitPitch = 0.14;
      this.photoOrbitDist = 11.5;
      this.photoPose = 'idle';
      if (document.pointerLockElement) document.exitPointerLock?.();
      if (this.playerRig) this.playerRig.root.visible = true;
      audio.playUiClick(true);
    } else {
      if (this.playerRig) this.playerRig.root.visible = this.cameraMode === 'tps';
      audio.playUiClick(false);
    }
    this.callbacks.onPhotoModeChange?.(this.photoMode);
  }

  public setPhotoPose(pose: 'idle' | 'flight' | 'ultimate'): void {
    this.photoPose = pose;
    audio.playUiClick(false);
  }

  public orbitPhotoCamera(dx: number, dy: number): void {
    this.photoOrbitYaw -= dx * 0.008;
    this.photoOrbitPitch = Math.max(-0.45, Math.min(0.85, this.photoOrbitPitch + dy * 0.006));
  }

  public capturePhotoDataUrl(): string {
    this.renderer.render(this.scene, this.camera);
    return this.canvas.toDataURL('image/png');
  }

  private rebuildPlayerFunnels(): void {
    for (const f of this.funnels) {
      this.scene.remove(f.mesh);
    }
    this.funnels = [];
    const hasExtra =
      this.currentLoadout.wings === 'wings_seraph' || this.currentLoadout.core === 'core_nova';
    const count = hasExtra ? 4 : 2;
    for (let i = 0; i < count; i++) {
      const mesh = buildFunnelDroneMesh(this.currentLoadout.colors.energy);
      mesh.position.copy(this.playerPos);
      this.scene.add(mesh);
      this.funnels.push({ mesh, phase: (i / count) * Math.PI * 2, fireCd: 0.7 + i * 0.35 });
    }
  }

  private updateFunnels(dt: number): void {
    if (this.funnels.length === 0) return;
    const tgt =
      (this.lockedTarget && this.lockedTarget.hp > 0 ? this.lockedTarget : null) ??
      this.findNearestLockableEnemy(280);
    const right = new THREE.Vector3(Math.cos(this.playerYaw), 0, -Math.sin(this.playerYaw));
    const back = new THREE.Vector3(Math.sin(this.playerYaw), 0, Math.cos(this.playerYaw));

    for (let i = 0; i < this.funnels.length; i++) {
      const f = this.funnels[i];
      f.phase += dt * 1.9;
      const side = Math.cos(f.phase) * 4.8;
      const elev = 2.6 + Math.sin(f.phase * 1.4) * 1.6;
      const depth = 2.2 + Math.sin(f.phase) * 1.8;
      const desired = this.playerPos
        .clone()
        .addScaledVector(right, side)
        .addScaledVector(back, depth)
        .add(new THREE.Vector3(0, elev, 0));
      f.mesh.position.lerp(desired, Math.min(1, 9.5 * dt));
      if (tgt) {
        f.mesh.lookAt(tgt.pos);
      } else {
        f.mesh.rotation.y = this.playerYaw;
      }

      f.fireCd -= dt;
      if (!this.combatEnded && tgt && tgt.hp > 0 && tgt.pos.distanceTo(this.playerPos) <= 280 && f.fireCd <= 0) {
        f.fireCd = 1.1;
        const dir = tgt.pos.clone().sub(f.mesh.position).normalize();
        const beam = new THREE.Mesh(
          new THREE.BoxGeometry(0.32, 0.32, 4.2),
          new THREE.MeshBasicMaterial({ color: this.currentLoadout.colors.energy })
        );
        beam.position.copy(f.mesh.position);
        beam.lookAt(tgt.pos);
        this.scene.add(beam);
        this.projectiles.push({
          mesh: beam,
          pos: f.mesh.position.clone(),
          vel: dir.multiplyScalar(225),
          fromPlayer: true,
          isMissile: false,
          damage: 24 * this.playerStats.primaryDamageMult,
          life: 1.5,
          smokeTimer: 0,
          speed: 225,
          turnRate: 0,
        });
      }
    }
  }

  private initBladeRibbon(): void {
    if (this.bladeRibbonMesh) {
      this.scene.remove(this.bladeRibbonMesh);
      this.bladeRibbonGeo?.dispose();
    }
    const segs = 7;
    const positions = new Float32Array(segs * 2 * 3);
    const indices: number[] = [];
    for (let i = 0; i < segs - 1; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setIndex(indices);
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(this.currentLoadout.colors.energy),
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.visible = false;
    this.scene.add(mesh);
    this.bladeRibbonGeo = geo;
    this.bladeRibbonMesh = mesh;
    this.bladeRibbonPts = [];
  }

  private updateBladeRibbon(active: boolean): void {
    if (!this.bladeRibbonMesh || !this.bladeRibbonGeo || !this.playerRig) return;
    if (!active) {
      if (this.bladeRibbonPts.length > 0) this.bladeRibbonPts.length = 0;
      this.bladeRibbonMesh.visible = false;
      return;
    }
    const blade = this.playerRig.meleeBlade;
    blade.updateWorldMatrix(true, false);
    const geom = blade.geometry as THREE.BoxGeometry;
    const halfD = (geom.parameters?.depth ?? 4.2) * 0.5;
    const base = new THREE.Vector3(0, 0, halfD).applyMatrix4(blade.matrixWorld);
    const tip = new THREE.Vector3(0, 0, -halfD).applyMatrix4(blade.matrixWorld);
    this.bladeRibbonPts.unshift({ base, tip });
    if (this.bladeRibbonPts.length > 7) this.bladeRibbonPts.pop();

    if (this.bladeRibbonPts.length < 2) {
      this.bladeRibbonMesh.visible = false;
      return;
    }
    const posAttr = this.bladeRibbonGeo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < 7; i++) {
      const sample = this.bladeRibbonPts[Math.min(i, this.bladeRibbonPts.length - 1)];
      posAttr.setXYZ(i * 2, sample.base.x, sample.base.y, sample.base.z);
      posAttr.setXYZ(i * 2 + 1, sample.tip.x, sample.tip.y, sample.tip.z);
    }
    posAttr.needsUpdate = true;
    const mat = this.bladeRibbonMesh.material as THREE.MeshBasicMaterial;
    mat.color.set(this.boostKickTimer > 0 ? '#ffd23f' : this.currentLoadout.colors.energy);
    this.bladeRibbonMesh.visible = true;
  }

  /**
   * Place a custom navigation PIN on the 3D Open World map.
   */
  public setCustomWaypoint(x: number, z: number): void {
    if (this.mode !== 'openworld') return;
    const y = (this.world?.getTerrainHeight(x, z) ?? 75) + 14;
    this.customWaypoint = new THREE.Vector3(x, y, z);
    audio.playLockBeep(2);
  }

  public clearCustomWaypoint(): void {
    this.customWaypoint = null;
  }

  /**
   * Instant Fast Travel inside Open World (to Aegis-7 Base or any captured Sector Relay!).
   */
  public teleportTo(x: number, y: number, z: number, zoneLabel?: string): void {
    if (this.mode !== 'openworld') return;
    this.playerPos.set(x, y, z);
    this.playerVel.set(0, 0, 0);
    this.playerGrounded = false;
    this.playerFalling = false;
    this.divePullupTimer = 0;
    this.invulnTimer = 1.6;
    this.playerEn = this.playerStats.maxEn;
    audio.playPickup();
    audio.playQuickBoost();
    this.spawnParticle('ring', this.playerPos.clone(), new THREE.Vector3(), 0.55, 3, 24, '#3ef0d0');
    this.spawnParticle('ring', this.playerPos.clone(), new THREE.Vector3(), 0.45, 2, 16, '#ffd23f');
    if (zoneLabel) {
      this.bannerAlertText = `WARP // ${zoneLabel}`;
      this.bannerAlertTimer = 1.8;
    }
  }

  /**
   * Live snapshot for the Pixel Tactical World Map modal (biomes, player, relays, crates, bosses, gates).
   */
  public getOpenWorldMapData(): OpenWorldMapData | null {
    if (this.mode !== 'openworld') return null;
    return {
      worldRadius: this.world?.worldRadius ?? 880,
      zoneName: this.currentZoneName,
      player: {
        x: this.playerPos.x,
        y: this.playerPos.y,
        z: this.playerPos.z,
        yaw: this.playerYaw,
      },
      customWaypoint: this.customWaypoint
        ? { x: this.customWaypoint.x, z: this.customWaypoint.z }
        : null,
      relays: this.beacons.map((b) => ({
        id: b.id,
        label: b.label,
        x: b.pos.x,
        y: b.pos.y,
        z: b.pos.z,
        captured: b.scanned,
      })),
      crates: this.crates.map((c) => ({
        id: c.id,
        x: c.pos.x,
        z: c.pos.z,
        collected: c.collected,
      })),
      boostGates: (this.world?.boostGates ?? []).map((g) => ({
        x: g.pos.x,
        z: g.pos.z,
      })),
      enemies: this.enemies.map((e) => ({
        name: e.name,
        x: e.pos.x,
        z: e.pos.z,
        isBoss: e.type === 'boss_archon' || e.type === 'rival',
      })),
    };
  }

  public enterTitleMode(loadout: MechLoadout): void {
    this.currentLoadout = loadout;
    this.mode = 'title';
    this.paused = false;
    this.input.setActive(false);
    this.hudRenderer.clear();
    this.clearScene();

    this.world = buildPixelWorld(this.scene, 'dawn', false);
    this.previewRig = buildValkyrieMech(loadoutToStyleSpec(loadout));
    this.previewRig.root.position.set(0, 72, 0);
    this.scene.add(this.previewRig.root);
    this.previewYaw = 0.55;
    this.previewAutoSpin = true;
    audio.setBgmMode('hangar');
  }

  public enterHangarMode(loadout: MechLoadout): void {
    this.currentLoadout = loadout;
    this.mode = 'hangar';
    this.paused = false;
    this.input.setActive(false);
    this.hudRenderer.clear();
    this.clearScene();

    this.hangarStage = buildHangarStage(this.scene);
    this.previewRig = buildValkyrieMech(loadoutToStyleSpec(loadout));
    this.previewRig.root.position.set(0, -0.35, 0);
    this.hangarStage.platform.add(this.previewRig.root);
    this.previewAutoSpin = true;
    audio.setBgmMode('hangar');
  }

  public updateHangarMech(loadout: MechLoadout): void {
    this.currentLoadout = loadout;
    if (this.mode === 'hangar' && this.hangarStage) {
      if (this.previewRig) this.hangarStage.platform.remove(this.previewRig.root);
      this.previewRig = buildValkyrieMech(loadoutToStyleSpec(loadout));
      this.previewRig.root.position.set(0, -0.35, 0);
      this.hangarStage.platform.add(this.previewRig.root);
    } else if (this.mode === 'title') {
      if (this.previewRig) this.scene.remove(this.previewRig.root);
      this.previewRig = buildValkyrieMech(loadoutToStyleSpec(loadout));
      this.previewRig.root.position.set(0, 72, 0);
      this.scene.add(this.previewRig.root);
    }
  }

  private resetPlayerCombatState(loadout: MechLoadout, spawnPos: THREE.Vector3, grounded = false): void {
    this.currentLoadout = loadout;
    this.playerStats = computeMechStats(loadout);
    this.playerAp = this.playerStats.maxAp;
    this.playerEn = this.playerStats.maxEn;
    this.playerPos.copy(spawnPos);
    this.playerVel.set(0, 0, 0);
    this.playerYaw = 0;
    this.legYaw = 0;
    this.prevPlayerYaw = 0;
    this.playerYawRate = 0;
    this.playerPitch = -0.04;
    this.playerGrounded = grounded;
    this.playerGroundSkating = false;
    this.playerHeavyLanding = false;
    this.brakingRatio = 0;
    this.enRedlineTimer = 0;
    this.assaultBoosting = false;
    this.airForwardBoostTimer = 0;
    this.boostKickTimer = 0;
    this.cameraBobImpulse = 0;
    this.squadTagCooldown = 0;
    this.gateChainCount = 0;
    this.gateChainTimer = 0;
    this.primaryCooldown = 0;
    this.missileCooldown = 0;
    this.meleeCooldown = 0;
    this.overdriveCooldown = 0;
    this.meleeSlashTimer = 0;
    this.quickBoostTimer = 0;
    this.invulnTimer = 1.0;
    this.damageFlash = 0;
    this.hitMarkerTimer = 0;
    this.recoilBloom = 0;
    this.overclockTimer = 0;
    this.gateBoostTimer = 0;
    this.bannerAlertTimer = 0;
    this.comboCount = 0;
    this.comboTimer = 0;
    this.combatStance = 'assault';
    this.aegisPulseCooldown = 0;
    this.customWaypoint = null;
    this.worldEventTimer = 42;
    this.missionTime = 0;
    this.killCount = 0;
    this.combatEnded = false;

    this.playerRig = buildValkyrieMech(loadoutToStyleSpec(loadout));
    this.playerRig.root.position.copy(this.playerPos);
    this.scene.add(this.playerRig.root);

    this.groundShadow = buildPixelShadowMesh();
    this.groundShadow.position.set(this.playerPos.x, this.playerPos.y - 3.9, this.playerPos.z);
    this.scene.add(this.groundShadow);

    this.rebuildPlayerFunnels();
    this.initBladeRibbon();
  }

  public startMission(mission: MissionDefinition, loadout: MechLoadout): void {
    this.activeMission = mission;
    this.mode = 'combat';
    this.paused = false;
    this.clearScene();

    this.world = buildPixelWorld(this.scene, mission.sky, mission.mode === 'arena');
    this.resetPlayerCombatState(loadout, new THREE.Vector3(0, 78, 95), false);
    this.waveIndex = 0;
    this.halfBeaconsTriggered = false;

    if (mission.objectiveType === 'recon' && mission.beaconCount) {
      const spots = [
        new THREE.Vector3(-120, 66, -80),
        new THREE.Vector3(125, 88, -110),
        new THREE.Vector3(-145, 92, 110),
        new THREE.Vector3(135, 72, 125),
      ];
      for (let i = 0; i < mission.beaconCount; i++) {
        const bMesh = buildRelayBeacon(false);
        const pos = spots[i % spots.length].clone();
        bMesh.position.copy(pos);
        this.scene.add(bMesh);
        this.beacons.push({ id: `beacon_${i}`, label: 'BEACON', mesh: bMesh, pos, scanned: false, progress: 0 });
      }
    }

    if (mission.objectiveType === 'escort' && mission.escortHp) {
      this.escortMesh = buildEscortCarrier();
      this.escortPos.set(0, 82, 45);
      this.escortMesh.position.copy(this.escortPos);
      this.scene.add(this.escortMesh);
      this.escortHp = mission.escortHp;
      this.escortMaxHp = mission.escortHp;
    }

    this.spawnWave(0);

    mission.introRadio.forEach((msg, idx) => {
      window.setTimeout(() => {
        if (this.mode === 'combat' && !this.combatEnded && this.activeMission?.id === mission.id) {
          this.callbacks.onRadio(msg);
        }
      }, 650 + idx * 5200);
    });

    this.input.setActive(true);
    audio.setBgmMode(mission.objectiveType === 'boss' || mission.mode === 'arena' ? 'boss' : 'combat');
  }

  /**
   * Launches the Semi-Open World "OPEN SECTOR" mode!
   * Spawns player standing on the walkable flight deck of AEGIS-7 Sky Carrier.
   */
  public startOpenWorld(loadout: MechLoadout, progress: OpenWorldProgress): void {
    this.activeMission = null;
    this.mode = 'openworld';
    this.paused = false;
    this.openProgress = {
      collectedCrates: [...progress.collectedCrates],
      capturedRelays: [...progress.capturedRelays],
      defeatedBosses: [...progress.defeatedBosses],
    };
    this.clearScene();

    this.world = buildOpenWorld(this.scene);
    // Start standing right on the walkable Aegis-7 carrier deck!
    this.resetPlayerCombatState(loadout, new THREE.Vector3(0, 72.35, 18), true);
    this.currentZoneName = 'AEGIS-7 BASE';
    this.nearBase = true;
    this.patrolRespawnTimer = 28;

    // Place 6 Salvage Crates
    for (const c of OPEN_WORLD_CRATES) {
      const collected = this.openProgress.collectedCrates.includes(c.id);
      const mesh = buildSalvageCrate();
      const pos = new THREE.Vector3(c.x, c.y, c.z);
      mesh.position.copy(pos);
      mesh.visible = !collected;
      this.scene.add(mesh);
      this.crates.push({ id: c.id, mesh, pos, collected, credits: c.credits });
    }

    // Place 4 Capturable Sector Relays
    for (const r of OPEN_WORLD_RELAYS) {
      const captured = this.openProgress.capturedRelays.includes(r.id);
      const mesh = buildRelayBeacon(captured);
      const pos = new THREE.Vector3(r.x, r.y, r.z);
      mesh.position.copy(pos);
      this.scene.add(mesh);
      this.beacons.push({ id: r.id, label: r.label, mesh, pos, scanned: captured, progress: captured ? 1 : 0 });
    }

    // Populate Sector Patrols, Roaming Ace & World Boss
    this.populateOpenWorldEnemies();
    this.emitOpenWorldStatus();

    window.setTimeout(() => {
      if (this.mode === 'openworld') {
        this.callbacks.onRadio({
          speaker: 'IRIS // AEGIS-7',
          portrait: 'iris',
          text: {
            th: 'ยินดีต้อนรับสู่ OPEN SECTOR เคสเทรล! คุณเดินบนดาดฟ้ายานแม่หรือกด Space/Shift บินสำรวจทั้ง 4 โซน เก็บกล่อง ยึดเสาเรดาร์ และล่าบอสได้อิสระเลย',
            en: 'Welcome to OPEN SECTOR, Kestrel! Walk the Aegis-7 flight deck or boost into the Cloud Sea to loot crates, capture relays, and hunt roaming bosses.',
          },
          duration: 6,
        });
      }
    }, 600);

    this.input.setActive(true);
    audio.setBgmMode('combat');
  }

  private populateOpenWorldEnemies(): void {
    // NW Sky-Spire Patrol & Biome Boss
    this.spawnEnemy('rival', new THREE.Vector3(-420, 200, -340), 'solaris', 'ACE: SKY VALKYRIE', 270, 1150, 'open_boss_solaris');
    this.spawnEnemy('drone', new THREE.Vector3(-340, 175, -260), undefined, 'SPIRE PATROL', 220, 140);
    this.spawnEnemy('drone', new THREE.Vector3(-370, 165, -310), undefined, 'SPIRE PATROL', 220, 140);
    this.spawnEnemy('interceptor', new THREE.Vector3(-450, 210, -370), undefined, 'SPIRE INTERCEPTOR', 240, 220);

    // NE Derelict Arsenal Guard & Biome Boss
    this.spawnEnemy('rival', new THREE.Vector3(440, 180, -380), 'redline', 'CRIMSON REAPER', 270, 1050, 'open_boss_redline');
    this.spawnEnemy('corvette', new THREE.Vector3(410, 145, -350), undefined, 'SALVAGE CORVETTE', 220, 420);
    this.spawnEnemy('turret', new THREE.Vector3(498, 175, -420), undefined, 'ARSENAL TURRET', 200, 320);
    this.spawnEnemy('drone', new THREE.Vector3(380, 130, -320), undefined, 'WRECK DRONE', 200, 140);

    // SW Tempest Pylons — Roaming Ace MIRAGE!
    this.spawnEnemy('rival', new THREE.Vector3(-410, 185, 340), 'mirage', 'ACE: MIRAGE', 270, 950, 'open_boss_mirage');
    this.spawnEnemy('interceptor', new THREE.Vector3(-340, 195, 300), undefined, 'STORM WING', 230, 220);

    // SE Orbital Elevator Spire — Colossal WORLD BOSS!
    this.spawnEnemy(
      'boss_archon',
      new THREE.Vector3(430, 195, 380),
      undefined,
      'WORLD BOSS: OMEGA ARCHON',
      300,
      2000,
      'open_boss_archon'
    );
    this.spawnEnemy('turret', new THREE.Vector3(540, 165, 270), undefined, 'ORBITAL GUARD', 220, 320);
  }

  private emitOpenWorldStatus(): void {
    this.callbacks.onOpenWorldStatusChange({
      zoneName: this.currentZoneName,
      nearBase: this.nearBase,
      cratesCollected: this.crates.filter((c) => c.collected).length,
      cratesTotal: this.crates.length,
      relaysCaptured: this.beacons.filter((b) => b.scanned).length,
      relaysTotal: this.beacons.length,
    });
  }

  private spawnWave(idx: number): void {
    if (!this.activeMission) return;
    const wave = this.activeMission.waves[idx];
    if (!wave) return;
    this.waveIndex = idx;

    if (wave.radio) {
      this.callbacks.onRadio(wave.radio);
    }

    for (const group of wave.spawns) {
      for (let i = 0; i < group.count; i++) {
        const angle = (i / Math.max(1, group.count)) * Math.PI * 1.4 - Math.PI * 0.7 + (Math.random() - 0.5) * 0.4;
        const spread = group.spread ?? 65;
        const x = Math.sin(angle) * spread + (Math.random() - 0.5) * 28;
        const z = this.playerPos.z - group.distance + (Math.random() - 0.5) * 40;
        const y = group.altitude + (Math.random() - 0.5) * 22;
        this.spawnEnemy(group.type, new THREE.Vector3(x, Math.max(22, y), z), group.rivalId, group.name);
      }
    }
  }

  private spawnEnemy(
    type: EnemyArchetype,
    pos: THREE.Vector3,
    rivalId?: string,
    customName?: string,
    leashRadius = 9999,
    bountyCredits?: number,
    openBossId?: string
  ): void {
    const id = `enemy_${this.nextEntityId++}`;
    let mesh: THREE.Object3D;
    let rig: MechRig | undefined;
    let rival: RivalProfile | undefined;
    let maxHp = 130;
    let radius = 4.2;
    let name = customName ?? type.toUpperCase();

    if (type === 'rival' && rivalId && RIVAL_PROFILES[rivalId]) {
      rival = RIVAL_PROFILES[rivalId];
      rig = buildValkyrieMech({
        ...rival.loadout,
        primaryStyle: 0,
        missileStyle: 1,
        meleeStyle: 0,
      });
      mesh = rig.root;
      maxHp = rival.ap;
      radius = 4.5;
      name = customName ?? rival.callsign;
    } else {
      mesh = buildEnemyMesh(type);
      if (type === 'drone') {
        maxHp = 115;
        radius = 3.8;
        name = customName ?? 'ARCHON DRONE';
      } else if (type === 'interceptor') {
        maxHp = 185;
        radius = 4.4;
        name = customName ?? 'INTERCEPTOR';
      } else if (type === 'corvette') {
        maxHp = 640;
        radius = 8.5;
        name = customName ?? 'MISSILE CORVETTE';
      } else if (type === 'turret') {
        maxHp = 520;
        radius = 6.5;
        name = customName ?? 'ORBITAL TURRET';
      } else if (type === 'boss_archon') {
        maxHp = 3200;
        radius = 11.5;
        name = customName ?? 'OMEGA ARCHON';
      }
    }

    mesh.position.copy(pos);
    this.scene.add(mesh);

    const maxStagger =
      type === 'boss_archon' ? 680 : type === 'rival' ? 360 : type === 'corvette' ? 320 : type === 'turret' ? 240 : 125;

    this.enemies.push({
      id,
      name,
      type,
      mesh,
      rig,
      rival,
      pos: pos.clone(),
      vel: new THREE.Vector3(),
      homePos: pos.clone(),
      leashRadius,
      bountyCredits,
      openBossId,
      hp: maxHp,
      maxHp,
      stagger: 0,
      maxStagger,
      staggeredTimer: 0,
      radius,
      fireCooldown: 1.0 + Math.random() * 1.4,
      missileCooldown: 3.0 + Math.random() * 2.5,
      dashCooldown: 2.2 + Math.random() * 2.0,
      telegraphTimer: 0,
      strafeDir: Math.random() > 0.5 ? 1 : -1,
      lowHpSpoken: false,
      phase2Triggered: false,
      hitFlash: 0,
    });
  }

  private loop = (now: number): void => {
    this.rafId = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    if (this.mode === 'title') {
      this.updateTitleScene(dt, now * 0.001);
    } else if (this.mode === 'hangar') {
      this.updateHangarScene(dt, now * 0.001);
    } else if (this.mode === 'combat' || this.mode === 'openworld') {
      this.updateActivePlay(dt);
    }

    this.renderer.render(this.scene, this.camera);
  };

  private updateTitleScene(dt: number, tSec: number): void {
    if (this.previewRig) {
      this.previewRig.root.position.y = 72 + Math.sin(tSec * 1.8) * 1.2;
      this.previewRig.root.rotation.y = Math.PI * 0.8 + Math.sin(tSec * 0.4) * 0.25;
      animateMechRig(
        this.previewRig,
        {
          mode: 'title',
          timeSec: tSec,
          grounded: false,
          speedRatio: 0.8,
          moveLocalX: 0,
          moveLocalZ: 0.7,
          moveLocalY: 0,
          pitchRad: 0,
          boosting: true,
          quickBoosting: false,
          recoil: 0,
          meleeTimer: 0,
        },
        dt
      );
    }
    this.world?.update(dt * 2.4, new THREE.Vector3(0, 72, 0));

    const camAngle = Math.sin(tSec * 0.22) * 0.45 + 0.35;
    this.camera.position.set(
      Math.sin(camAngle) * 13.5,
      75.5 + Math.cos(tSec * 0.5) * 1.2,
      Math.cos(camAngle) * 13.5
    );
    this.camera.lookAt(-2.5, 72.5, 0);
  }

  private updateHangarScene(dt: number, tSec: number): void {
    if (this.hangarStage && this.previewRig) {
      if (this.previewAutoSpin) {
        this.previewYaw += dt * 0.38;
      }
      this.hangarStage.platform.rotation.y = this.previewYaw;
      animateMechRig(
        this.previewRig,
        {
          mode: 'hangar',
          timeSec: tSec,
          grounded: true,
          speedRatio: 0,
          moveLocalX: 0,
          moveLocalZ: 0,
          moveLocalY: 0,
          pitchRad: 0,
          boosting: false,
          quickBoosting: false,
          recoil: 0,
          meleeTimer: 0,
        },
        dt
      );
    }
    const isWide = this.pixelW / this.pixelH > 1.25;
    this.camera.position.set(isWide ? -3.4 : 0, 1.3, isWide ? 11.4 : 13.0);
    this.camera.lookAt(isWide ? -2.2 : 0, 0.2, 0);
  }

  private updateActivePlay(dt: number): void {
    const inp = this.input.poll(dt);

    if (inp.pausePressed && !this.combatEnded) {
      this.callbacks.onPauseToggle();
      return;
    }

    if (this.mode === 'openworld' && inp.mapTogglePressed && !this.combatEnded) {
      this.callbacks.onMapToggle?.();
      return;
    }

    if (inp.photoModePressed && !this.combatEnded) {
      this.togglePhotoMode();
    }

    if (this.photoMode) {
      // Freeze world, orbit camera around hero mech & preview selected pose live!
      if (inp.lookDeltaX !== 0 || inp.lookDeltaY !== 0) {
        this.photoOrbitYaw -= inp.lookDeltaX * 1.4;
        this.photoOrbitPitch = Math.max(-0.45, Math.min(0.85, this.photoOrbitPitch + inp.lookDeltaY * 1.1));
      }
      if (this.playerRig) {
        this.playerRig.root.visible = true;
        this.playerRig.root.position.copy(this.playerPos);
        this.playerRig.root.rotation.set(0, this.playerYaw, 0);
        const legStyle = getPartById(this.currentLoadout.legs).style;
        const coreStyle = getPartById(this.currentLoadout.core).style;
        animateMechRig(
          this.playerRig,
          {
            mode: this.photoPose === 'idle' ? 'hangar' : 'combat',
            timeSec: performance.now() * 0.001,
            grounded: this.photoPose === 'idle',
            legStyle,
            coreStyle,
            speedRatio: this.photoPose === 'flight' ? 1.1 : 0,
            moveLocalX: 0,
            moveLocalZ: this.photoPose === 'flight' ? 1 : 0,
            moveLocalY: 0,
            pitchRad: this.photoPose === 'flight' ? -0.15 : 0,
            boosting: this.photoPose === 'flight',
            assaultBoosting: this.photoPose === 'flight',
            quickBoosting: false,
            recoil: 0,
            meleeTimer: 0,
            overdriveCutinRatio: this.photoPose === 'ultimate' ? 0.45 : 0,
          },
          dt
        );
      }
      const dist = this.photoOrbitDist;
      const cosP = Math.cos(this.photoOrbitPitch);
      this.camera.position.set(
        this.playerPos.x + Math.sin(this.photoOrbitYaw) * dist * cosP,
        this.playerPos.y + 1.4 + Math.sin(this.photoOrbitPitch) * dist,
        this.playerPos.z + Math.cos(this.photoOrbitYaw) * dist * cosP
      );
      this.camera.lookAt(this.playerPos.x, this.playerPos.y + 1.0, this.playerPos.z);
      this.camera.fov += (50 - this.camera.fov) * Math.min(1, 10 * dt);
      this.camera.updateProjectionMatrix();
      this.hudRenderer.clear();
      audio.updateFlightAudio({ active: false, thrustLevel: 0, diveSpeed: 0, pullupActive: false });
      return;
    }

    if (this.paused) {
      audio.updateFlightAudio({ active: false, thrustLevel: 0, diveSpeed: 0, pullupActive: false });
      return;
    }

    if (inp.squadSlotPressed >= 1 && inp.squadSlotPressed <= 3 && !this.combatEnded) {
      this.switchSquadSlot(inp.squadSlotPressed - 1);
    } else if (inp.squadCyclePressed && !this.combatEnded && this.squadLoadouts.length > 1) {
      this.switchSquadSlot((this.activeSquadIndex + 1) % this.squadLoadouts.length);
    }

    if (inp.cameraTogglePressed) {
      this.toggleCameraMode();
    }

    if (inp.modeSwitchPressed && !this.combatEnded) {
      this.combatStance =
        this.combatStance === 'assault'
          ? 'mobility'
          : this.combatStance === 'mobility'
            ? 'aegis'
            : 'assault';
      const stCol =
        this.combatStance === 'assault' ? '#ff5c6c' : this.combatStance === 'mobility' ? '#3ef0d0' : '#ffd23f';
      const stName =
        this.combatStance === 'assault' ? 'ASSAULT' : this.combatStance === 'mobility' ? 'MOBILITY' : 'AEGIS';
      this.bannerAlertText = `MODE // ${stName}`;
      this.bannerAlertTimer = 1.4;
      audio.playPickup();
      this.spawnParticle('ring', this.playerPos.clone(), new THREE.Vector3(), 0.42, 2.0, 14.0, stCol);
      if (this.combatStance === 'aegis' && this.aegisPulseCooldown <= 0) {
        this.playerAp = Math.min(this.playerStats.maxAp, this.playerAp + 120);
        this.aegisPulseCooldown = 8.0;
        this.spawnDamagePopup(this.playerPos.clone().add(new THREE.Vector3(0, 6.2, 0)), '+120 AP', '#3ef0d0', false);
      }
    }

    if (this.mode === 'openworld' && inp.dockPressed && this.nearBase) {
      this.callbacks.onOpenWorldDock();
      return;
    }

    // Cinematic Time Dilation: Hitstop -> Genshin/WuWa Overdrive Cutscene -> Overclock Dodge -> Finisher Slow-Mo
    const rawDt = dt;
    let timeScale = 1.0;
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - rawDt);
      timeScale = 0.04;
    } else if (this.overdriveCutinTimer > 0) {
      this.overdriveCutinTimer = Math.max(0, this.overdriveCutinTimer - rawDt);
      const cutProg = 1 - this.overdriveCutinTimer / this.overdriveCutinDuration;
      timeScale = cutProg < 0.68 ? 0.08 : 0.72;

      // Dynamic Genshin/WuWa Eclipse Sky Darkening during cutscene!
      const eclipseAmt = cutProg < 0.14 ? cutProg / 0.14 : cutProg < 0.76 ? 1.0 : Math.max(0, (1 - cutProg) / 0.24);
      this.world?.setCinematicEclipse(eclipseAmt * 0.82, this.currentLoadout.colors.energy);

      // Update 3D rotating pixel energy halo / sigil rings around mech!
      this.updateOverdriveHalo(rawDt, cutProg);

      if (!this.overdriveBeamFired && cutProg >= 0.68) {
        this.overdriveBeamFired = true;
        this.hitstopTimer = 0.06;
        this.releaseOverdriveVolley();
      }
      // Swirling resonance energy sparks converging onto mech core during charge stages
      if (cutProg < 0.68 && Math.random() < 0.72) {
        const energyCol = this.currentLoadout.colors.energy;
        const off = new THREE.Vector3((Math.random() - 0.5) * 18, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 18);
        this.spawnParticle('spark', this.playerPos.clone().add(off), off.clone().multiplyScalar(-2.8), 0.28, 1.8, 0.25, Math.random() < 0.35 ? '#ffd23f' : energyCol);
      }
      if (this.overdriveCutinTimer <= 0) {
        this.world?.setCinematicEclipse(0);
        this.disposeOverdriveHalo();
      }
    } else if (this.overclockTimer > 0) {
      this.overclockTimer = Math.max(0, this.overclockTimer - rawDt);
      timeScale = 0.26;
    } else if (this.slowMoTimer > 0) {
      this.slowMoTimer = Math.max(0, this.slowMoTimer - rawDt);
      timeScale = 0.28;
    }

    dt = rawDt * timeScale;
    this.cameraShakeTimer = Math.max(0, this.cameraShakeTimer - rawDt);
    this.cameraBobImpulse = Math.max(0, this.cameraBobImpulse - rawDt * 4.2);
    this.squadTagCooldown = Math.max(0, this.squadTagCooldown - rawDt);
    this.enRedlineTimer = Math.max(0, this.enRedlineTimer - rawDt);
    this.boostKickTimer = Math.max(0, this.boostKickTimer - dt);
    if (this.gateChainTimer > 0) {
      this.gateChainTimer = Math.max(0, this.gateChainTimer - rawDt);
      if (this.gateChainTimer <= 0) this.gateChainCount = 0;
    }
    this.meleeComboWindow = Math.max(0, this.meleeComboWindow - rawDt);
    this.gateBoostTimer = Math.max(0, this.gateBoostTimer - rawDt);
    this.bannerAlertTimer = Math.max(0, this.bannerAlertTimer - rawDt);
    this.aegisPulseCooldown = Math.max(0, this.aegisPulseCooldown - rawDt);
    if (this.comboTimer > 0) {
      this.comboTimer = Math.max(0, this.comboTimer - rawDt);
      if (this.comboTimer <= 0) this.comboCount = 0;
    }

    this.missionTime += dt;
    this.primaryCooldown = Math.max(0, this.primaryCooldown - dt);
    this.missileCooldown = Math.max(0, this.missileCooldown - dt);
    this.meleeCooldown = Math.max(0, this.meleeCooldown - rawDt);
    this.overdriveCooldown = Math.max(0, this.overdriveCooldown - dt);
    this.meleeSlashTimer = Math.max(0, this.meleeSlashTimer - dt);
    this.landingTimer = Math.max(0, this.landingTimer - dt);
    if (this.landingTimer <= 0) this.playerHeavyLanding = false;
    this.divePullupTimer = Math.max(0, this.divePullupTimer - dt);
    this.quickBoostTimer = Math.max(0, this.quickBoostTimer - dt);
    this.invulnTimer = Math.max(0, this.invulnTimer - rawDt);
    this.damageFlash = Math.max(0, this.damageFlash - rawDt * 2.6);
    this.hitMarkerTimer = Math.max(0, this.hitMarkerTimer - rawDt);
    this.recoilBloom = Math.max(0, this.recoilBloom - rawDt * 5.2);
    this.lockSwitchCooldown = Math.max(0, this.lockSwitchCooldown - rawDt);

    if (inp.lockTogglePressed && !this.combatEnded) {
      this.toggleTargetLock();
    }
    if (inp.lockSwitchDir !== 0 && this.lockedTarget && !this.combatEnded) {
      this.switchLockTarget(inp.lockSwitchDir);
    }

    // Validate active Hard-Lock target (auto-reacquire if defeated)
    if (this.lockedTarget && (this.lockedTarget.hp <= 0 || !this.enemies.includes(this.lockedTarget))) {
      this.lockedTarget = this.findNearestLockableEnemy(460);
    }

    // 1. Camera Look & Steering (Hard-Lock Auto-Track vs Free Look)
    this.prevPlayerYaw = this.playerYaw;
    if (this.lockedTarget) {
      const toTarget = this.lockedTarget.pos.clone().sub(this.playerPos);
      const dist = toTarget.length();
      if (dist > 560) {
        this.lockedTarget = null;
        this.playerYaw -= inp.lookDeltaX;
        this.playerPitch = Math.max(-1.15, Math.min(1.15, this.playerPitch - inp.lookDeltaY));
      } else {
        const desiredYaw = Math.atan2(-toTarget.x, -toTarget.z);
        const sinPitch = Math.max(-1, Math.min(1, toTarget.y / Math.max(0.001, dist)));
        const desiredPitch = Math.max(-1.12, Math.min(1.12, Math.asin(sinPitch)));

        let yawDiff = desiredYaw - this.playerYaw;
        while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
        while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;

        const trackSpeed = Math.min(1, 10.0 * dt);
        this.playerYaw += yawDiff * trackSpeed;
        this.playerPitch += (desiredPitch - this.playerPitch) * trackSpeed;

        // Flick camera left/right firmly while locked to switch targets
        if (this.lockSwitchCooldown <= 0 && Math.abs(inp.lookDeltaX) > 0.14) {
          this.switchLockTarget(inp.lookDeltaX > 0 ? 1 : -1);
          this.lockSwitchCooldown = 0.28;
        }
      }
    } else {
      this.playerYaw -= inp.lookDeltaX;
      this.playerPitch = Math.max(-1.15, Math.min(1.15, this.playerPitch - inp.lookDeltaY));
    }

    let rawYawDelta = this.playerYaw - this.prevPlayerYaw;
    while (rawYawDelta > Math.PI) rawYawDelta -= Math.PI * 2;
    while (rawYawDelta < -Math.PI) rawYawDelta += Math.PI * 2;
    const instantYawRate = rawYawDelta / Math.max(0.008, rawDt);
    this.playerYawRate += (instantYawRate - this.playerYawRate) * Math.min(1, 12 * rawDt);

    const forward = new THREE.Vector3(
      -Math.sin(this.playerYaw) * Math.cos(this.playerPitch),
      Math.sin(this.playerPitch),
      -Math.cos(this.playerYaw) * Math.cos(this.playerPitch)
    ).normalize();
    const flatForward = new THREE.Vector3(-Math.sin(this.playerYaw), 0, -Math.cos(this.playerYaw)).normalize();
    const right = new THREE.Vector3(Math.cos(this.playerYaw), 0, -Math.sin(this.playerYaw)).normalize();

    // 2. AAA Mecha Locomotion: Leg-Class Physics, EN Redline, Assault Boost, Skid-Brake, Terrain Slope & Torso Twist!
    const AFTERBURNER_GATE = 0.65;
    const legStyle = getPartById(this.currentLoadout.legs).style; // 0=Bipedal, 1=Reverse-Joint, 2=Heavy
    const wantsHoriz = Math.abs(inp.moveX) > 0.05 || Math.abs(inp.moveZ) > 0.05;
    const wantsMove = wantsHoriz || Math.abs(inp.moveY) > 0.05;

    const isRedlined = this.enRedlineTimer > 0;
    const enUsable = !isRedlined && this.playerEn > 4;

    // Assault Boost toggle (KeyZ / AB button / D-Pad Down) OR hold Shift+W airborne > 0.75s
    if (!this.playerGrounded && inp.boostHold && inp.moveZ > 0.65 && enUsable) {
      this.airForwardBoostTimer += rawDt;
      if (this.airForwardBoostTimer > 0.75 && !this.assaultBoosting) {
        this.assaultBoosting = true;
        audio.playThrusterIgnite(true);
        this.haptic(25);
        this.spawnParticle('ring', this.playerPos.clone(), new THREE.Vector3(), 0.34, 2.2, 11.0, '#ffd23f');
      }
    } else {
      this.airForwardBoostTimer = 0;
    }

    if (inp.assaultBoostPressed && !this.combatEnded) {
      if (this.assaultBoosting) {
        this.assaultBoosting = false;
        audio.playUiClick(false);
      } else if (enUsable) {
        this.assaultBoosting = true;
        this.playerGrounded = false;
        this.playerGroundSkating = false;
        this.bannerAlertText = 'ASSAULT BOOST';
        this.bannerAlertTimer = 0.9;
        audio.playThrusterIgnite(true);
        this.haptic(28);
        this.spawnParticle('ring', this.playerPos.clone(), new THREE.Vector3(), 0.36, 2.5, 13.0, '#ffd23f');
      } else {
        audio.playDamageAlert();
      }
    }

    if (this.assaultBoosting && (isRedlined || inp.moveZ < -0.25)) {
      this.assaultBoosting = false;
    }

    const isBoosting = (inp.boostHold || this.assaultBoosting) && enUsable;
    const ecoThrusting = inp.moveY > 0.08 && inp.moveY <= AFTERBURNER_GATE;
    const abClimbThrusting = inp.moveY > AFTERBURNER_GATE && !isRedlined && this.playerEn > 2;
    const jumpThrusting = ecoThrusting || abClimbThrusting;
    const groundSkating =
      this.playerGrounded && isBoosting && !this.assaultBoosting && !jumpThrusting && this.quickBoostTimer <= 0;
    this.playerGroundSkating = groundSkating;
    const afterburnerEngaged = isBoosting || abClimbThrusting || this.quickBoostTimer > 0 || this.assaultBoosting;
    const thrustersEngaged = afterburnerEngaged || ecoThrusting;

    const qbSpeedMult = legStyle === 1 ? 1.18 : 1.0;

    if (
      inp.quickBoostPressed &&
      !isRedlined &&
      this.playerEn >= this.playerStats.quickBoostCost &&
      this.quickBoostTimer <= 0.05
    ) {
      this.playerEn -= this.playerStats.quickBoostCost;
      this.quickBoostTimer = 0.24;
      this.invulnTimer = 0.36;
      this.playerGrounded = false;
      this.playerGroundSkating = false;
      this.assaultBoosting = false;
      this.quickBoostDir.set(0, 0, 0);
      this.quickBoostDir.addScaledVector(flatForward, inp.moveZ);
      this.quickBoostDir.addScaledVector(right, inp.moveX);
      this.quickBoostDir.y += inp.moveY * 0.65;
      if (this.quickBoostDir.lengthSq() < 0.04) {
        this.quickBoostDir.copy(forward);
      }
      this.quickBoostDir.normalize();
      audio.playQuickBoost();
      this.haptic(20);
      this.spawnParticle('ring', this.playerPos.clone(), new THREE.Vector3(), 0.28, 1.5, 6.8, this.currentLoadout.colors.energy);

      // WUTHERING WAVES / SILVER PALACE PERFECT DODGE ("OVERCLOCK DODGE!")
      if (this.overclockTimer <= 0) {
        const nearThreat = this.projectiles.some(
          (p) => !p.fromPlayer && p.pos.distanceTo(this.playerPos) < 24
        );
        if (nearThreat) {
          this.overclockTimer = 0.72;
          this.invulnTimer = 0.85;
          this.playerEn = Math.min(this.playerStats.maxEn, this.playerEn + this.playerStats.maxEn * 0.35);
          this.overdriveCooldown = Math.max(0, this.overdriveCooldown - 2.2);
          this.cameraShakeTimer = 0.2;
          this.cameraShakeAmp = 0.45;
          audio.playPickup();
          this.haptic([25, 20, 45]);
          this.callbacks.onAchievementUnlock?.('overclock_ace');
          this.spawnParticle('ring', this.playerPos.clone(), new THREE.Vector3(), 0.45, 2.2, 18.0, '#3ef0d0');
          this.spawnParticle('ring', this.playerPos.clone(), new THREE.Vector3(), 0.38, 1.8, 13.0, '#ffd23f');
        }
      }
    }

    if (inp.meleePressed && this.meleeCooldown <= 0 && !this.combatEnded) {
      if (this.assaultBoosting) {
        this.performBoostKick(forward);
      } else {
        this.performMeleeDash(forward);
      }
    }

    if (inp.overdrivePressed && this.overdriveCooldown <= 0 && !isRedlined && this.playerEn >= 30 && !this.combatEnded) {
      this.performOverdriveBurst(forward);
    }

    // Crisp Jump Impulse Takeoff (Reverse-Joint legs leap 1.4x higher!)
    if (this.playerGrounded && jumpThrusting) {
      this.playerGrounded = false;
      this.playerGroundSkating = false;
      this.landingTimer = 0;
      const jumpMult = legStyle === 1 ? 1.4 : legStyle === 2 ? 0.88 : 1.0;
      this.playerVel.y = Math.max(this.playerVel.y, (abClimbThrusting ? 34 : 24) * jumpMult);
      const footPos = this.playerPos.clone();
      footPos.y -= 3.8;
      this.haptic(16);
      this.spawnParticle('ring', footPos, new THREE.Vector3(0, -6, 0), 0.3, 1.8, 9.2, this.currentLoadout.colors.energy);
    }

    // Metallic Thruster Gate Ignition Sound (ECO servo-hiss vs AB! afterburner clack+boom!)
    const curThrusterZone: 'off' | 'eco' | 'ab' =
      isBoosting || abClimbThrusting || this.assaultBoosting ? 'ab' : ecoThrusting ? 'eco' : 'off';
    if (curThrusterZone !== this.prevThrusterZone) {
      if (curThrusterZone === 'ab') {
        audio.playThrusterIgnite(true);
      } else if (curThrusterZone === 'eco' && this.prevThrusterZone === 'off') {
        audio.playThrusterIgnite(false);
      }
      this.prevThrusterZone = curThrusterZone;
    }

    // Fighter-Jet High-G Dive Pull-Up Trigger (when engaging thrusters out of a fall!)
    if (this.playerFalling && thrustersEngaged && this.divePullupTimer <= 0 && this.playerVel.y < -10) {
      const diveSpeed = Math.min(82, Math.abs(this.playerVel.y));
      this.divePullupIntensity = Math.min(1, diveSpeed / 52);
      this.divePullupDuration = this.quickBoostTimer > 0 ? 0.42 : 0.58 + this.divePullupIntensity * 0.24;
      this.divePullupTimer = this.divePullupDuration;
      this.cameraShakeTimer = Math.max(this.cameraShakeTimer, 0.28);
      this.cameraShakeAmp = Math.max(this.cameraShakeAmp, 0.24 * this.divePullupIntensity);
      audio.playDivePullup(this.divePullupIntensity);

      const energyCol = this.currentLoadout.colors.energy;
      const footOrigin = this.playerPos.clone().add(new THREE.Vector3(0, -3.0, 0));
      this.spawnParticle('ring', footOrigin, new THREE.Vector3(0, -14, 0), 0.36, 2.2, 13.0, energyCol);
      this.spawnParticle('ring', this.playerPos.clone(), new THREE.Vector3(0, -8, 0), 0.26, 1.5, 8.8, '#ff9d2e');
    }

    // Continuous Turbo Afterburner, Ground Hover-Skate Dust/Sparks & Foot-Thruster Exhaust Trails!
    if (afterburnerEngaged || this.divePullupTimer > 0) {
      this.turboTrailTimer -= rawDt;
      if (this.turboTrailTimer <= 0) {
        this.turboTrailTimer = this.assaultBoosting || this.quickBoostTimer > 0 ? 0.025 : afterburnerEngaged ? 0.042 : 0.055;
        const energyCol = this.currentLoadout.colors.energy;
        const backDir = this.playerVel.lengthSq() > 4 ? this.playerVel.clone().normalize().negate() : forward.clone().negate();
        const exhaustOrigin = groundSkating
          ? this.playerPos.clone().add(new THREE.Vector3(0, -3.5, 0)).addScaledVector(backDir, 1.8)
          : this.divePullupTimer > 0
            ? this.playerPos.clone().add(new THREE.Vector3(0, -2.9, 0))
            : this.playerPos.clone().addScaledVector(backDir, 2.6);
        const jitter = new THREE.Vector3((Math.random() - 0.5) * 1.4, (Math.random() - 0.5) * 1.4, (Math.random() - 0.5) * 1.4);
        const exhaustVel = (this.divePullupTimer > 0 ? new THREE.Vector3(0, -34, 0) : backDir.clone().multiplyScalar(this.assaultBoosting || this.quickBoostTimer > 0 ? 58 : 34)).add(jitter.clone().multiplyScalar(8));
        this.spawnParticle(
          'spark',
          exhaustOrigin.clone().add(jitter),
          exhaustVel,
          this.assaultBoosting || this.quickBoostTimer > 0 ? 0.24 : 0.18,
          this.assaultBoosting || this.quickBoostTimer > 0 ? 2.5 : 1.75,
          0.3,
          this.assaultBoosting || Math.random() < 0.38 ? '#ffd23f' : energyCol
        );
        if (groundSkating) {
          this.spawnParticle('smoke', exhaustOrigin.clone(), new THREE.Vector3(backDir.x * 10, 4.5, backDir.z * 10), 0.32, 1.4, 4.2);
        }
        if ((afterburnerEngaged || this.divePullupTimer > 0) && Math.random() < 0.44) {
          this.spawnParticle(
            'ring',
            exhaustOrigin,
            backDir.clone().multiplyScalar(14),
            0.24,
            1.1,
            this.assaultBoosting || this.quickBoostTimer > 0 ? 6.8 : this.divePullupTimer > 0 ? 5.6 : 4.2,
            this.divePullupTimer > 0 ? '#dce4ed' : this.assaultBoosting || Math.random() < 0.4 ? '#ffd23f' : energyCol
          );
        }
      }
    }

    const prevVelY = this.playerVel.y;
    const prevGrounded = this.playerGrounded;
    const desiredVel = new THREE.Vector3();
    const moveDt = this.overclockTimer > 0 ? rawDt * 0.78 : dt;
    const mobSpeedMult = this.combatStance === 'mobility' ? 1.2 : 1.0;
    const mobRegenMult = this.combatStance === 'mobility' ? 1.35 : 1.0;
    const redlineRegenMult = isRedlined ? 0.55 : 1.0;
    let isCounterBraking = false;

    const prevQbActive = this.quickBoostTimer > 0;
    if (this.quickBoostTimer > 0) {
      desiredVel.copy(this.quickBoostDir).multiplyScalar(this.playerStats.quickBoostSpeed * mobSpeedMult * qbSpeedMult);
      this.playerVel.lerp(desiredVel, Math.min(1, 18 * moveDt));
      this.afterimageTimer -= rawDt;
      if (this.afterimageTimer <= 0) {
        this.afterimageTimer = 0.045;
        this.spawnParticle('spark', this.playerPos.clone(), new THREE.Vector3(), 0.22, 3.8, 0.5, this.currentLoadout.colors.energy);
      }
    } else if (this.assaultBoosting) {
      // AC6 / Mecha BREAK Supersonic Assault Boost Horizontal Cruise!
      this.playerEn = Math.max(0, this.playerEn - 19 * dt);
      const gateMult = this.gateBoostTimer > 0 ? 1.38 : 1.0;
      const abDir = forward.clone().addScaledVector(right, inp.moveX * 0.32).normalize();
      desiredVel.copy(abDir).multiplyScalar(this.playerStats.boostSpeed * 1.38 * mobSpeedMult * gateMult);
      this.playerVel.lerp(desiredVel, Math.min(1, 9.5 * moveDt));
    } else if (groundSkating) {
      // ARMORED CORE GROUND HOVER-SKATE (Heavy legs skate 1.22x faster!)
      this.playerEn = Math.max(0, this.playerEn - 11 * dt);
      const skateMult = legStyle === 2 ? 1.22 : 1.0;
      const skateDir = new THREE.Vector3();
      if (wantsHoriz) {
        skateDir.addScaledVector(flatForward, inp.moveZ).addScaledVector(right, inp.moveX);
        if (skateDir.lengthSq() > 0.001) skateDir.normalize();
      } else {
        skateDir.copy(flatForward);
      }
      desiredVel.copy(skateDir).multiplyScalar(this.playerStats.boostSpeed * 0.94 * mobSpeedMult * skateMult);
      const curHoriz = Math.hypot(this.playerVel.x, this.playerVel.z);
      if (curHoriz > 32 && skateDir.lengthSq() > 0.1) {
        const dot = (this.playerVel.x * skateDir.x + this.playerVel.z * skateDir.z) / curHoriz;
        if (dot < -0.25) isCounterBraking = true;
      }
      const skateLerp = isCounterBraking ? 14.5 : 8.5;
      this.playerVel.x += (desiredVel.x - this.playerVel.x) * Math.min(1, skateLerp * moveDt);
      this.playerVel.z += (desiredVel.z - this.playerVel.z) * Math.min(1, skateLerp * moveDt);
      this.playerVel.y = 0;
    } else if (this.playerGrounded) {
      // Ground Capacitor Dump: 2.2x rapid EN regen while grounded idle/walking!
      this.playerEn = Math.min(
        this.playerStats.maxEn,
        this.playerEn + this.playerStats.enRegen * 2.2 * mobRegenMult * redlineRegenMult * dt
      );
      if (wantsHoriz) {
        const walkDir = new THREE.Vector3()
          .addScaledVector(flatForward, inp.moveZ)
          .addScaledVector(right, inp.moveX);
        if (walkDir.lengthSq() > 0.001) walkDir.normalize();
        desiredVel.copy(walkDir).multiplyScalar(this.playerStats.cruiseSpeed * 0.58 * mobSpeedMult);
        const curHoriz = Math.hypot(this.playerVel.x, this.playerVel.z);
        if (curHoriz > 32) {
          const dot = (this.playerVel.x * walkDir.x + this.playerVel.z * walkDir.z) / curHoriz;
          if (dot < -0.25) isCounterBraking = true;
        }
      }
      this.playerVel.lerp(desiredVel, Math.min(1, (isCounterBraking ? 14.0 : 10.5) * moveDt));
    } else if (isBoosting || jumpThrusting) {
      // Active Thruster Flight (ECO Hover/Climb vs Afterburner Turbo vs High-G Pull-Up)
      if (isBoosting) {
        this.playerEn = Math.max(0, this.playerEn - 20 * dt);
      } else if (abClimbThrusting) {
        const abRatio = Math.min(1, (inp.moveY - AFTERBURNER_GATE) / (1 - AFTERBURNER_GATE));
        this.playerEn = Math.max(0, this.playerEn - (10 + abRatio * 9) * dt);
      } else if (ecoThrusting) {
        this.playerEn = Math.min(
          this.playerStats.maxEn,
          this.playerEn + this.playerStats.enRegen * 0.28 * mobRegenMult * redlineRegenMult * dt
        );
      }

      const gateMult = this.gateBoostTimer > 0 ? 1.38 : 1.0;
      const targetSpeed =
        (isBoosting
          ? this.playerStats.boostSpeed
          : abClimbThrusting
            ? this.playerStats.boostSpeed * 0.88
            : this.playerStats.cruiseSpeed) *
        gateMult *
        mobSpeedMult;

      if (wantsMove) {
        const moveVec = new THREE.Vector3();
        const climbForwardBias = !wantsHoriz && (abClimbThrusting || ecoThrusting) ? (abClimbThrusting ? 0.34 : 0.16) : 0;
        moveVec.addScaledVector(isBoosting ? forward : flatForward, inp.moveZ + climbForwardBias);
        moveVec.addScaledVector(right, inp.moveX);
        if (ecoThrusting && !isBoosting) {
          const ecoFrac = Math.min(1, (inp.moveY - 0.08) / (AFTERBURNER_GATE - 0.08));
          moveVec.y += ecoFrac * 0.62;
        } else {
          moveVec.y += inp.moveY * 1.08;
        }
        if (moveVec.lengthSq() > 0.001) moveVec.normalize();
        desiredVel.copy(moveVec).multiplyScalar(targetSpeed);
        const curHoriz = Math.hypot(this.playerVel.x, this.playerVel.z);
        const reqHoriz = Math.hypot(moveVec.x, moveVec.z);
        if (curHoriz > 32 && reqHoriz > 0.1) {
          const dot = (this.playerVel.x * moveVec.x + this.playerVel.z * moveVec.z) / (curHoriz * reqHoriz);
          if (dot < -0.25) isCounterBraking = true;
        }
      } else if (isBoosting) {
        desiredVel.copy(forward).multiplyScalar(targetSpeed);
      }

      if (this.divePullupTimer > 0) {
        const pullProg = 1 - this.divePullupTimer / Math.max(0.1, this.divePullupDuration);
        const horizBlend = Math.min(1, (4.2 + pullProg * 4.5) * moveDt);
        const vertArrestRate = isBoosting || abClimbThrusting ? 3.2 + pullProg * 5.8 : 2.2 + pullProg * 4.2;
        const slingshotBoost = (1 - pullProg) * this.divePullupIntensity * 38;
        desiredVel.addScaledVector(flatForward, slingshotBoost);

        this.playerVel.x += (desiredVel.x - this.playerVel.x) * horizBlend;
        this.playerVel.z += (desiredVel.z - this.playerVel.z) * horizBlend;
        this.playerVel.y += (desiredVel.y - this.playerVel.y) * Math.min(1, vertArrestRate * moveDt);
      } else {
        const airLerp = isCounterBraking ? 11.5 : ecoThrusting && !isBoosting ? 5.2 : 7.0;
        this.playerVel.lerp(desiredVel, Math.min(1, airLerp * moveDt));
      }
    } else {
      // THRUSTERS OFF -> REAL GRAVITY & FREE-FALL! (Capacitor Dump EN regen: 1.85x!)
      this.playerEn = Math.min(
        this.playerStats.maxEn,
        this.playerEn + this.playerStats.enRegen * 1.85 * mobRegenMult * redlineRegenMult * dt
      );

      const airMove = new THREE.Vector3();
      if (wantsHoriz) {
        airMove.addScaledVector(flatForward, inp.moveZ);
        airMove.addScaledVector(right, inp.moveX);
        if (airMove.lengthSq() > 0.001) airMove.normalize();
        airMove.multiplyScalar(this.playerStats.cruiseSpeed * 0.82);
      } else if (this.playerVel.y < -8) {
        const glideSpeed = inp.moveY < -0.1 ? 22 : 12;
        airMove.copy(flatForward).multiplyScalar(glideSpeed);
      }
      this.playerVel.x += (airMove.x - this.playerVel.x) * Math.min(1, 3.6 * moveDt);
      this.playerVel.z += (airMove.z - this.playerVel.z) * Math.min(1, 3.6 * moveDt);

      const gravity = inp.moveY < -0.1 ? 66 : 36;
      const terminalFall = inp.moveY < -0.1 ? -82 : -56;
      this.playerVel.y = Math.max(terminalFall, this.playerVel.y - gravity * moveDt);
    }

    // Carry 65% momentum when exiting a Quick-Boost (AC6 inertia drift feel!)
    if (prevQbActive && this.quickBoostTimer <= 0 && this.meleeSlashTimer <= 0 && this.boostKickTimer <= 0) {
      this.playerVel.multiplyScalar(0.65);
    }

    // Smooth counter-thrust Skid-Brake / Air-Brake visual & spark puff
    this.brakingRatio += ((isCounterBraking ? 1 : 0) - this.brakingRatio) * Math.min(1, 14 * rawDt);
    if (isCounterBraking && Math.random() < 0.45) {
      const footOrigin = this.playerPos.clone().add(new THREE.Vector3(0, -3.2, 0));
      this.spawnParticle('spark', footOrigin, this.playerVel.clone().multiplyScalar(0.25), 0.2, 1.8, 0.3, '#ff5c6c');
    }

    // Trigger EN Redline lockout if capacitor depleted to near-zero!
    if (this.playerEn <= 0.5 && this.enRedlineTimer <= 0) {
      this.enRedlineTimer = 1.35;
      this.assaultBoosting = false;
      this.bannerAlertText = 'EN REDLINE!';
      this.bannerAlertTimer = 1.2;
      audio.playDamageAlert();
      this.haptic(60);
    }

    this.playerPos.addScaledVector(this.playerVel, moveDt);

    // Unified Ground Collision: Sculpted 3D Floating Island Terrain + Walkable Decks/Carrier/Bridges!
    const footOffset = 4.15;
    let landedOnSurface = false;
    let shadowSurfaceY = 4;
    if (this.world) {
      let bestGroundTop: number | null = null;
      let highestBelow: number | null = null;

      for (const d of this.world.walkableDecks) {
        if (
          this.playerPos.x >= d.minX &&
          this.playerPos.x <= d.maxX &&
          this.playerPos.z >= d.minZ &&
          this.playerPos.z <= d.maxZ
        ) {
          if (d.topY <= this.playerPos.y && (highestBelow === null || d.topY > highestBelow)) {
            highestBelow = d.topY;
          }
          if (!jumpThrusting && this.quickBoostTimer <= 0 && (!isBoosting || groundSkating)) {
            const targetY = d.topY + footOffset;
            if (this.playerPos.y <= targetY + (prevGrounded ? 4.2 : 2.8) && this.playerPos.y >= d.topY - 3.6) {
              if (bestGroundTop === null || d.topY > bestGroundTop) {
                bestGroundTop = d.topY;
              }
            }
          }
        }
      }

      const terrainY = this.world.getTerrainHeight(this.playerPos.x, this.playerPos.z);
      if (terrainY !== null) {
        if (terrainY <= this.playerPos.y && (highestBelow === null || terrainY > highestBelow)) {
          highestBelow = terrainY;
        }
        if (!jumpThrusting && this.quickBoostTimer <= 0 && (!isBoosting || groundSkating)) {
          const targetY = terrainY + footOffset;
          const slopeSnap = prevGrounded ? 5.4 : 3.2;
          if (this.playerPos.y <= targetY + slopeSnap && this.playerPos.y >= terrainY - 8.5) {
            if (bestGroundTop === null || terrainY > bestGroundTop) {
              bestGroundTop = terrainY;
            }
          }
        }
      }

      if (highestBelow !== null) shadowSurfaceY = Math.max(4, highestBelow);

      if (bestGroundTop !== null) {
        const targetY = bestGroundTop + footOffset;
        if (prevGrounded && Math.abs(targetY - this.playerPos.y) < 5.5) {
          this.playerPos.y += (targetY - this.playerPos.y) * Math.min(1, 20 * rawDt);
        } else {
          this.playerPos.y = targetY;
        }
        this.playerVel.y = 0;
        landedOnSurface = true;
      }
    }

    // Soft Cloud Sea lower floor auto-cushion (prevents falling out of world!)
    const worldLimit = this.world?.worldRadius ?? 410;
    const maxAlt = this.mode === 'openworld' ? 350 : 265;
    let hitCloudFloor = false;
    if (this.playerPos.y <= 8) {
      this.playerPos.y = 8;
      if (this.playerVel.y < -12) hitCloudFloor = true;
      this.playerVel.y = Math.max(0, this.playerVel.y);
    } else if (this.playerPos.y > maxAlt) {
      this.playerPos.y = maxAlt;
      this.playerVel.y = Math.min(0, this.playerVel.y);
    }

    // Trigger Impact-Scaled Landing Crouch + Meteor Dust Shockwave + Heavy Leg Seismic Slam!
    if ((landedOnSurface && !prevGrounded && prevVelY < -9) || hitCloudFloor) {
      const isMeteorSlam = prevVelY < (legStyle === 2 ? -30 : -34);
      this.playerHeavyLanding = isMeteorSlam;
      this.landingTimer = isMeteorSlam ? 0.56 : prevVelY < -22 ? 0.4 : 0.26;
      audio.playLandingThud(prevVelY < -24);
      this.haptic(isMeteorSlam ? [40, 20, 55] : 18);
      if (isMeteorSlam) {
        this.cameraShakeTimer = Math.max(this.cameraShakeTimer, 0.28);
        this.cameraShakeAmp = Math.max(this.cameraShakeAmp, legStyle === 2 ? 0.95 : 0.65);
        // Heavy Fortress Legs seismic AoE shockwave on high-speed slam!
        if (legStyle === 2) {
          this.spawnParticle('ring', this.playerPos.clone().add(new THREE.Vector3(0, -3.5, 0)), new THREE.Vector3(), 0.55, 4.0, 28.0, '#ffd23f');
          for (let i = this.enemies.length - 1; i >= 0; i--) {
            const e = this.enemies[i];
            if (e.pos.distanceTo(this.playerPos) <= 24 + e.radius) {
              this.damageEnemy(e, 120, true, false, 2.0);
            }
          }
        }
      }
      const footPos = this.playerPos.clone();
      footPos.y -= 3.8;
      this.spawnParticle('ring', footPos, new THREE.Vector3(), 0.42, 2.8, isMeteorSlam ? 18.0 : 11.5, isMeteorSlam ? '#ffd23f' : '#dce4ed');
      for (let k = 0; k < (isMeteorSlam ? 6 : 3); k++) {
        this.spawnParticle(
          'smoke',
          footPos.clone(),
          new THREE.Vector3((Math.random() - 0.5) * (isMeteorSlam ? 28 : 18), isMeteorSlam ? 5 : 3, (Math.random() - 0.5) * (isMeteorSlam ? 28 : 18)),
          0.52,
          2.2,
          isMeteorSlam ? 8.5 : 5.5
        );
      }
    }

    if (landedOnSurface) this.divePullupTimer = 0;
    this.playerGrounded = landedOnSurface;
    if (!this.playerGrounded) this.playerGroundSkating = false;
    this.playerFalling = !this.playerGrounded && !thrustersEngaged && this.playerVel.y < -6.5;

    const horizDist = Math.hypot(this.playerPos.x, this.playerPos.z);
    if (horizDist > worldLimit) {
      const pull = worldLimit / horizDist;
      this.playerPos.x *= pull;
      this.playerPos.z *= pull;
    }

    // Push out of spire cylinder sides (below rooftop)
    if (this.world) {
      for (const c of this.world.colliders) {
        if (this.playerPos.y < c.topY - 1) {
          const dx = this.playerPos.x - c.x;
          const dz = this.playerPos.z - c.z;
          const d = Math.hypot(dx, dz);
          const minR = c.radius + 4;
          if (d < minR && d > 0.001) {
            this.playerPos.x = c.x + (dx / d) * minR;
            this.playerPos.z = c.z + (dz / d) * minR;
          }
        }
      }
    }

    // 3. Independent Lower-Body legYaw + Upper-Body Torso Twist + Terrain Slope Pitch/Roll!
    const inCutin = this.overdriveCutinTimer > 0;
    const cutProg = inCutin ? 1 - this.overdriveCutinTimer / this.overdriveCutinDuration : 0;
    const coreStyle = getPartById(this.currentLoadout.core).style;
    const wrapAngle = (a: number) => {
      let r = a;
      while (r > Math.PI) r -= Math.PI * 2;
      while (r < -Math.PI) r += Math.PI * 2;
      return r;
    };

    const horizSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
    if (inCutin || this.meleeSlashTimer > 0 || this.boostKickTimer > 0 || this.assaultBoosting) {
      this.legYaw = this.playerYaw;
    } else if (horizSpeed > 4) {
      const velYaw = Math.atan2(-this.playerVel.x, -this.playerVel.z);
      const diff = wrapAngle(velYaw - this.playerYaw);
      const targetLegYaw = Math.abs(diff) > 0.65 * Math.PI ? velYaw + Math.PI : velYaw;
      this.legYaw += wrapAngle(targetLegYaw - this.legYaw) * Math.min(1, 8.5 * rawDt);
    } else {
      this.legYaw += wrapAngle(this.playerYaw - this.legYaw) * Math.min(1, 4.5 * rawDt);
    }
    const torsoTwistRad = Math.max(-1.15, Math.min(1.15, wrapAngle(this.playerYaw - this.legYaw)));

    let slopePitch = 0;
    let slopeRoll = 0;
    if (this.playerGrounded && this.world) {
      const n = this.world.getTerrainNormal(this.playerPos.x, this.playerPos.z);
      const fwdX = -Math.sin(this.legYaw);
      const fwdZ = -Math.cos(this.legYaw);
      const rgtX = Math.cos(this.legYaw);
      const rgtZ = -Math.sin(this.legYaw);
      slopePitch = Math.max(-0.36, Math.min(0.36, -(n.x * fwdX + n.z * fwdZ) * 0.85));
      slopeRoll = Math.max(-0.32, Math.min(0.32, (n.x * rgtX + n.z * rgtZ) * 0.85));
    }

    // Update Crisp Pixel Ground Shadow under mech
    if (this.groundShadow) {
      const altAbove = Math.max(0, this.playerPos.y - footOffset - shadowSurfaceY);
      const sc = Math.max(0.4, 1.0 - altAbove / 140);
      this.groundShadow.position.set(this.playerPos.x, shadowSurfaceY + 0.22, this.playerPos.z);
      this.groundShadow.scale.setScalar(sc);
      const smat = this.groundShadow.material as THREE.MeshBasicMaterial;
      smat.opacity = Math.max(0.1, 0.56 * (1 - altAbove / 155));
      this.groundShadow.visible = altAbove < 145;
    }

    if (this.playerRig) {
      this.playerRig.root.position.copy(this.playerPos);
      this.playerRig.root.rotation.set(0, this.legYaw, 0);

      const prevStepIdx = Math.floor(this.playerRig.animPhase / Math.PI);
      const speedRatio = this.playerVel.length() / Math.max(1, this.playerStats.boostSpeed);
      animateMechRig(
        this.playerRig,
        {
          mode: 'combat',
          timeSec: this.missionTime,
          grounded: this.playerGrounded,
          groundSkating: this.playerGroundSkating,
          yawRate: this.playerYawRate,
          heavyLanding: this.playerHeavyLanding,
          coreStyle,
          legStyle,
          torsoTwistRad,
          slopePitch,
          slopeRoll,
          brakingRatio: this.brakingRatio,
          assaultBoosting: this.assaultBoosting,
          boostKickRatio:
            this.boostKickTimer > 0
              ? 1 - this.boostKickTimer / Math.max(0.1, this.boostKickDuration)
              : 0,
          falling: this.playerFalling,
          velY: this.playerVel.y,
          landingRatio: Math.min(1, this.landingTimer / 0.36),
          speedRatio,
          moveLocalX: inp.moveX,
          moveLocalZ: inp.moveZ,
          moveLocalY: inp.moveY,
          pitchRad: this.playerPitch,
          boosting: isBoosting,
          quickBoosting: this.quickBoostTimer > 0,
          ecoThrusting: ecoThrusting && !isBoosting,
          afterburnerClimb: abClimbThrusting,
          pullupRatio:
            this.divePullupTimer > 0
              ? 1 - this.divePullupTimer / Math.max(0.1, this.divePullupDuration)
              : 0,
          pullupIntensity: this.divePullupIntensity,
          recoil: this.recoilBloom,
          meleeTimer: this.meleeSlashTimer,
          meleeDuration: this.meleeSlashDuration,
          meleeComboStep: this.meleeComboStep,
          overdriveCutinRatio: cutProg,
        },
        inCutin ? rawDt : dt
      );
      if (this.playerGrounded && !this.playerGroundSkating && Math.floor(this.playerRig.animPhase / Math.PI) !== prevStepIdx) {
        audio.playFootstep(Math.floor(this.playerRig.animPhase / Math.PI));
        this.cameraBobImpulse = legStyle === 2 ? 0.52 : 0.25;
        this.haptic(legStyle === 2 ? 20 : 10);
        const stepPos = this.playerPos.clone().add(new THREE.Vector3(0, -3.7, 0));
        this.spawnParticle('smoke', stepPos, new THREE.Vector3((Math.random() - 0.5) * 6, 2.5, (Math.random() - 0.5) * 6), 0.32, 1.3, legStyle === 2 ? 4.8 : 3.0);
      }

      // Show full articulated mech during Overdrive Cutscene even if player was in Cockpit View!
      this.playerRig.root.visible = this.cameraMode === 'tps' || inCutin;
    }

    // Update 3D Pixel Blade Ribbon Trail & Orbiting Autonomous Funnel Drones
    this.updateBladeRibbon(this.meleeSlashTimer > 0 || this.boostKickTimer > 0);
    this.updateFunnels(dt);

    // Update Continuous Metallic Jet Turbine, Afterburner Rumble & Dive Wind Rush Audio
    const thrustAudioLevel =
      this.assaultBoosting
        ? 1.42
        : this.quickBoostTimer > 0
          ? 1.35
          : this.divePullupTimer > 0
            ? 1.18
            : isBoosting || abClimbThrusting
              ? 1.0
              : ecoThrusting
                ? 0.42 + Math.max(0, inp.moveY) * 0.25
                : !this.playerGrounded && !this.playerFalling
                  ? 0.16
                  : 0;
    const diveSpeedRatio = !this.playerGrounded && this.playerVel.y < -6 ? Math.min(1, Math.abs(this.playerVel.y) / 68) : 0;
    audio.updateFlightAudio({
      active: !this.combatEnded && (thrustAudioLevel > 0.05 || diveSpeedRatio > 0.08),
      thrustLevel: thrustAudioLevel,
      diveSpeed: diveSpeedRatio,
      pullupActive: this.divePullupTimer > 0,
    });

    // 4. Camera Placement (3-Stage Genshin/WuWa Ultimate Director Camera, Dynamic TPS Chase, & Cockpit View)
    const targetFov = inCutin
      ? cutProg < 0.32
        ? 38
        : cutProg < 0.68
          ? 48
          : 86
      : this.assaultBoosting
        ? 85
        : this.boostKickTimer > 0
          ? 80
          : this.gateBoostTimer > 0
            ? 82
            : this.meleeSlashTimer > 0
              ? 76
              : this.quickBoostTimer > 0
                ? 78
                : isBoosting
                  ? 71
                  : this.playerFalling
                    ? 67
                    : 64;
    this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, 11 * rawDt);
    this.camera.updateProjectionMatrix();

    const shakeMag =
      (this.cameraShakeTimer > 0 ? this.cameraShakeAmp * Math.min(1, this.cameraShakeTimer * 5) : 0) +
      (this.damageFlash > 0.1 ? 0.35 : 0);
    const shakeX = shakeMag > 0 ? (Math.random() - 0.5) * shakeMag : 0;
    const shakeY = shakeMag > 0 ? (Math.random() - 0.5) * shakeMag : 0;

    if (inCutin) {
      // 3-STAGE GENSHIN IMPACT / WUTHERING WAVES HERO DIRECTOR CAMERA!
      if (cutProg < 0.32) {
        // Stage 1: Dramatic low-front close-up snapping onto mech visor & chest core!
        const k1 = cutProg / 0.32;
        const angle = this.playerYaw + Math.PI + (k1 - 0.5) * 0.45;
        const dist = 7.4 - k1 * 1.4;
        const camPos = new THREE.Vector3(
          this.playerPos.x - Math.sin(angle) * dist + shakeX,
          this.playerPos.y + 1.0 + k1 * 0.7 + shakeY,
          this.playerPos.z - Math.cos(angle) * dist
        );
        this.camera.position.lerp(camPos, Math.min(1, 16 * rawDt));
        this.camera.lookAt(this.playerPos.x, this.playerPos.y + 1.9, this.playerPos.z);
        this.camera.rotation.z += -0.09;
      } else if (cutProg < 0.68) {
        // Stage 2: Heroic wide 3/4 ascension orbit framing flared wings + spinning 3D halo sigils!
        const k2 = (cutProg - 0.32) / 0.36;
        const angle = this.playerYaw + Math.PI + 0.25 + k2 * 1.45;
        const dist = 9.2 + k2 * 3.4;
        const camPos = new THREE.Vector3(
          this.playerPos.x - Math.sin(angle) * dist + shakeX,
          this.playerPos.y + 0.8 + k2 * 2.2 + shakeY,
          this.playerPos.z - Math.cos(angle) * dist
        );
        this.camera.position.lerp(camPos, Math.min(1, 12 * rawDt));
        this.camera.lookAt(this.playerPos.x, this.playerPos.y + 1.4, this.playerPos.z);
        this.camera.rotation.z += 0.11 * (1 - k2);
      } else {
        // Stage 3: Over-the-shoulder cataclysmic release camera tracking the hyper-beam blast!
        const k3 = (cutProg - 0.68) / 0.32;
        const camPos = this.playerPos
          .clone()
          .addScaledVector(forward, -(11.2 + k3 * 3.6))
          .addScaledVector(right, 3.4);
        camPos.y += 3.6 + shakeY;
        camPos.x += shakeX;
        this.camera.position.lerp(camPos, Math.min(1, 14 * rawDt));
        const blastFocus = this.playerPos.clone().addScaledVector(this.overdrivePendingDir, 120);
        this.camera.lookAt(blastFocus);
      }
    } else if (this.cameraMode === 'cockpit') {
      const landDip = Math.min(1, this.landingTimer / 0.34) * -0.75;
      const stepDip = -this.cameraBobImpulse * 0.42;
      this.camera.position.set(this.playerPos.x + shakeX, this.playerPos.y + 1.9 + landDip + stepDip + shakeY, this.playerPos.z);
      const lookTarget = this.camera.position.clone().addScaledVector(forward, 100);
      this.camera.lookAt(lookTarget);
      this.camera.rotation.z += -inp.moveX * 0.12;
    } else if (this.meleeSlashTimer > 0 || this.boostKickTimer > 0) {
      // Starward / GVG Dynamic Side-Angle Melee Camera (changes angle per combo hit!)
      const sideSign = this.boostKickTimer > 0 ? 1 : this.meleeComboStep === 1 ? -1 : 1;
      const sideDist = this.boostKickTimer > 0 ? 7.8 : this.meleeComboStep === 2 ? 7.2 : 6.4;
      const backDist = this.boostKickTimer > 0 ? 11.8 : this.meleeComboStep === 2 ? 11.4 : 9.4;
      const camHeight = this.boostKickTimer > 0 ? 2.2 : this.meleeComboStep === 1 ? 1.4 : this.meleeComboStep === 2 ? 4.8 : 2.6;

      const camPos = this.playerPos
        .clone()
        .addScaledVector(forward, -backDist)
        .addScaledVector(right, sideDist * sideSign);
      camPos.y += camHeight;
      camPos.x += shakeX;
      camPos.y += shakeY;
      this.camera.position.lerp(camPos, Math.min(1, 14 * rawDt));

      const focusPoint =
        this.meleeFocusTarget && this.meleeFocusTarget.hp > 0
          ? this.playerPos.clone().lerp(this.meleeFocusTarget.pos, 0.38)
          : this.playerPos.clone().addScaledVector(forward, 14);
      focusPoint.y += 1.2;
      this.camera.lookAt(focusPoint);
    } else {
      const targetVertLag = this.playerGrounded
        ? 0
        : Math.max(-3.8, Math.min(4.6, -this.playerVel.y * 0.082));
      this.camVertLag += (targetVertLag - this.camVertLag) * Math.min(1, 5.2 * rawDt);

      const speedPullBack =
        this.assaultBoosting ? 3.4 : this.gateBoostTimer > 0 ? 2.6 : this.divePullupTimer > 0 ? 1.8 : this.playerFalling ? 1.6 : abClimbThrusting ? 1.3 : 0;
      const camBack = (this.quickBoostTimer > 0 ? 15.8 : this.playerGrounded ? 12.2 : 13.6) + speedPullBack;
      const camPos = this.playerPos
        .clone()
        .addScaledVector(forward, -camBack)
        .addScaledVector(right, 2.2);
      camPos.y += (this.playerGrounded ? 3.4 : 4.1) + this.camVertLag - this.cameraBobImpulse * 0.25;
      camPos.x += shakeX;
      camPos.y += shakeY;
      this.camera.position.lerp(camPos, Math.min(1, 10.5 * rawDt));
      const aimFocus = this.playerPos.clone().addScaledVector(forward, 110);
      aimFocus.y += this.camVertLag * 0.35;
      this.camera.lookAt(aimFocus);
    }

    // 5. Weapons
    const autoFireActive =
      inp.autoFireEnabled &&
      ((this.lockedTarget !== null && this.lockedTarget.pos.distanceTo(this.playerPos) <= 440) ||
        this.findBestTargetInCone(0.24) !== null);
    const wantsFire = inp.firePrimary || autoFireActive;

    if (!this.combatEnded) {
      if (wantsFire && this.primaryCooldown <= 0) {
        this.firePrimaryWeapon(forward);
      }

      if (inp.missileHold && this.missileCooldown <= 0) {
        this.updateMultiLock(dt);
      }
      if (inp.missileReleased) {
        if (this.lockQueue.length > 0 && this.missileCooldown <= 0) {
          this.fireMissileBarrage();
          this.cockpitMissileFlash = 1.0;
        } else if (this.missileCooldown <= 0 && this.enemies.length > 0) {
          const nearest =
            (this.lockedTarget && this.lockedTarget.hp > 0 ? this.lockedTarget : null) ??
            this.findBestTargetInCone(0.42);
          if (nearest) {
            this.lockQueue = [nearest, nearest];
            this.fireMissileBarrage();
            this.cockpitMissileFlash = 1.0;
          }
        }
        this.lockQueue = [];
        this.lockAccum = 0;
      }
    }

    // Update smooth animated cockpit controls (flight stick, throttle lever, buttons, boot scan)
    const stickLerp = Math.min(1, dt * 14);
    const targetStickX = Math.max(-1, Math.min(1, inp.lookDeltaX * 14 + inp.moveX * 0.65));
    const targetStickY = Math.max(-1, Math.min(1, inp.lookDeltaY * 14 - inp.moveZ * 0.35));
    const targetThrottle = this.quickBoostTimer > 0 ? 1.45 : isBoosting ? 1.25 : inp.moveZ;
    this.cockpitStickX += (targetStickX - this.cockpitStickX) * stickLerp;
    this.cockpitStickY += (targetStickY - this.cockpitStickY) * stickLerp;
    this.cockpitThrottle += (targetThrottle - this.cockpitThrottle) * Math.min(1, dt * 11);
    this.cockpitStrafeX += (inp.moveX - this.cockpitStrafeX) * stickLerp;
    this.cockpitFiring = wantsFire && !this.combatEnded;
    this.cockpitMissileHold = inp.missileHold && !this.combatEnded;
    this.cockpitMissileFlash = Math.max(0, this.cockpitMissileFlash - dt * 3.5);
    this.cockpitAltInput = inp.moveY;
    this.cockpitBootTimer = Math.min(1, this.cockpitBootTimer + dt * 3.8);

    // 6. Update World, Mode Systems, Enemies, Projectiles, Particles
    this.world?.update(dt, this.playerPos);
    if (this.mode === 'openworld') {
      this.updateOpenWorldLoop(dt);
    } else {
      this.updateEscortAndBeacons(dt);
    }
    this.updateEnemies(dt);
    this.updateProjectiles(dt);
    this.updateParticles(dt);
    this.updateDamagePopups(rawDt);
    if (this.mode === 'combat') {
      this.checkMissionFlow();
    }

    // 7. Render Pixel HUD
    this.renderHud(forward, isBoosting);
  }

  private updateOpenWorldLoop(dt: number): void {
    // 1. Determine current 5-Biome Sector Zone & Aegis-7 Base Proximity
    const baseDist = Math.hypot(this.playerPos.x, this.playerPos.z);
    const wasNearBase = this.nearBase;
    const prevZone = this.currentZoneName;

    this.nearBase = baseDist < 85 && Math.abs(this.playerPos.y - 72) < 48;
    if (baseDist < 155) {
      this.currentZoneName = 'AEGIS-7 CITADEL';
    } else if (this.playerPos.x < 0 && this.playerPos.z < 0) {
      this.currentZoneName = 'EMERALD PLATEAU';
    } else if (this.playerPos.x >= 0 && this.playerPos.z < 0) {
      this.currentZoneName = 'CRIMSON CANYON';
    } else if (this.playerPos.x < 0 && this.playerPos.z >= 0) {
      this.currentZoneName = 'TEMPEST ARCHIPELAGO';
    } else {
      this.currentZoneName = 'ORBITAL CITADEL';
    }

    if (this.nearBase && this.playerAp < this.playerStats.maxAp) {
      this.playerAp = Math.min(this.playerStats.maxAp, this.playerAp + 140 * dt);
    }

    if (wasNearBase !== this.nearBase || prevZone !== this.currentZoneName) {
      this.emitOpenWorldStatus();
    }

    // 1.5 Supersonic Aerial Boost Gates (Fly through for Mach surge + 100% EN refill!)
    if (this.world?.boostGates) {
      for (const gate of this.world.boostGates) {
        if (gate.cooldown > 0) {
          gate.cooldown = Math.max(0, gate.cooldown - dt);
          continue;
        }
        if (gate.pos.distanceTo(this.playerPos) < 20) {
          gate.cooldown = 2.8;
          this.gateBoostTimer = 1.65;
          this.playerEn = this.playerStats.maxEn;
          this.enRedlineTimer = 0;
          this.gateChainCount = this.gateChainTimer > 0 ? this.gateChainCount + 1 : 1;
          this.gateChainTimer = 14.0;
          const gateCr = 150 * this.gateChainCount;
          this.callbacks.onOpenWorldReward({ credits: gateCr });
          this.bannerAlertText = `GATE CHAIN X${this.gateChainCount} (+${gateCr} CR)`;
          this.bannerAlertTimer = 1.8;
          if (this.gateChainCount >= 3) {
            this.callbacks.onAchievementUnlock?.('gate_racer');
          }
          const launchDir =
            this.playerVel.lengthSq() > 16
              ? this.playerVel.clone().normalize()
              : gate.dir.clone();
          this.playerVel.copy(launchDir).multiplyScalar(this.playerStats.boostSpeed * 1.48);
          this.playerGrounded = false;
          this.cameraShakeTimer = 0.22;
          this.cameraShakeAmp = 0.45;
          audio.playPickup();
          audio.playQuickBoost();
          this.haptic([20, 15, 30]);
          this.spawnParticle('ring', gate.pos.clone(), new THREE.Vector3(), 0.48, 4.0, 26.0, '#3ef0d0');
          this.spawnParticle('ring', gate.pos.clone(), new THREE.Vector3(), 0.38, 2.5, 18.0, '#ffd23f');
        }
      }
    }

    // 2. Salvage Crates Collection
    for (const c of this.crates) {
      if (c.collected) continue;
      c.mesh.rotation.y += dt * 1.8;
      if (c.pos.distanceTo(this.playerPos) < 20) {
        c.collected = true;
        c.mesh.visible = false;
        audio.playPickup();
        this.spawnParticle('ring', c.pos.clone(), new THREE.Vector3(), 0.45, 2, 16, '#ffd23f');
        this.callbacks.onOpenWorldReward({ credits: c.credits, crateId: c.id });
        this.emitOpenWorldStatus();
        this.callbacks.onRadio({
          speaker: 'VEX // HANGAR',
          portrait: 'vex',
          text: {
            th: `เก็บกล่องซัลเวจสำเร็จ! ได้รับโบนัส +${c.credits} CR เอาไปอัปเกรดชิ้นส่วนที่ยานแม่ได้เลย!`,
            en: `Salvage Crate secured! +${c.credits} CR transferred — bring it back to Aegis-7 for upgrades!`,
          },
          duration: 4.5,
        });
      }
    }

    // 3. Sector Relays Capture
    for (const b of this.beacons) {
      b.mesh.rotation.y += dt * 1.1;
      if (b.scanned) continue;
      if (b.pos.distanceTo(this.playerPos) < 34) {
        b.progress += dt * 0.9;
        if (b.progress >= 1) {
          b.scanned = true;
          // Rebuild beacon mesh in cyan captured state
          this.scene.remove(b.mesh);
          b.mesh = buildRelayBeacon(true);
          b.mesh.position.copy(b.pos);
          this.scene.add(b.mesh);

          audio.playPickup();
          this.spawnParticle('ring', b.pos.clone(), new THREE.Vector3(), 0.6, 3, 24, '#3ef0d0');
          this.callbacks.onOpenWorldReward({ credits: 650, relayId: b.id });
          this.emitOpenWorldStatus();
          this.callbacks.onRadio({
            speaker: 'IRIS // AEGIS-7',
            portrait: 'iris',
            text: {
              th: `ยึดเสาเรดาร์ ${b.label} สำเร็จ! เครือข่ายสเตรตัมออนไลน์แล้ว (+650 CR)`,
              en: `Sector relay ${b.label} captured! Stratum uplink restored (+650 CR).`,
            },
            duration: 4.8,
          });
        }
      }
    }

    // 3.5 Custom Map Waypoint Pin Arrival Check
    if (this.customWaypoint) {
      const wpDist = Math.hypot(
        this.playerPos.x - this.customWaypoint.x,
        this.playerPos.z - this.customWaypoint.z
      );
      if (wpDist < 28) {
        this.customWaypoint = null;
        audio.playPickup();
        this.bannerAlertText = 'WAYPOINT REACHED';
        this.bannerAlertTimer = 1.6;
      }
    }

    // 4. Dynamic Open World Events (Supply Drop / Archon Raid)
    if (!this.nearBase) {
      this.worldEventTimer -= dt;
      if (this.worldEventTimer <= 0) {
        this.worldEventTimer = 48;
        const limit = (this.world?.worldRadius ?? 880) * 0.78;
        const aheadX = Math.max(-limit, Math.min(limit, this.playerPos.x - Math.sin(this.playerYaw) * 180));
        const aheadZ = Math.max(-limit, Math.min(limit, this.playerPos.z - Math.cos(this.playerYaw) * 180));
        const groundY = this.world?.getTerrainHeight(aheadX, aheadZ) ?? 78;
        const spawnPos = new THREE.Vector3(aheadX, Math.max(92, groundY + 38), aheadZ);

        if (Math.random() < 0.5) {
          const id = `event_crate_${this.nextEntityId++}`;
          const mesh = buildSalvageCrate();
          mesh.position.copy(spawnPos);
          this.scene.add(mesh);
          this.crates.push({ id, mesh, pos: spawnPos, collected: false, credits: 350 });
          this.bannerAlertText = 'WORLD EVENT // SUPPLY DROP';
          this.bannerAlertTimer = 2.6;
          this.callbacks.onRadio({
            speaker: 'VEX // HANGAR',
            portrait: 'vex',
            text: {
              th: 'ตรวจพบกล่องซัพพลายพิเศษตกอยู่ด้านหน้า! บินไปเก็บรับ +350 CR ได้เลย!',
              en: 'Emergency supply drop detected ahead! Grab it for +350 CR.',
            },
            duration: 4.5,
          });
        } else {
          this.spawnEnemy('drone', spawnPos.clone(), undefined, 'ARCHON RAIDER', 240, 180);
          this.spawnEnemy('interceptor', spawnPos.clone().add(new THREE.Vector3(24, 14, -18)), undefined, 'RAID LEADER', 250, 260);
          this.bannerAlertText = 'WORLD EVENT // ARCHON RAID';
          this.bannerAlertTimer = 2.6;
          this.callbacks.onRadio({
            speaker: 'IRIS // AEGIS-7',
            portrait: 'iris',
            text: {
              th: 'เตือนภัย! หน่วยจู่โจม Archon บุกเข้ามาใกล้ตำแหน่งของคุณแล้ว!',
              en: 'Alert! An Archon raider squad just dropped in ahead of your position!',
            },
            duration: 4.5,
          });
        }
      }
    }

    // 5. Gentle patrol replenishment if world gets empty
    if (this.enemies.length < 4) {
      this.patrolRespawnTimer -= dt;
      if (this.patrolRespawnTimer <= 0) {
        this.patrolRespawnTimer = 32;
        const spots = [
          new THREE.Vector3(-340, 170, -280),
          new THREE.Vector3(380, 140, -340),
          new THREE.Vector3(-360, 185, 320),
        ];
        const spot = spots[Math.floor(Math.random() * spots.length)];
        if (spot.distanceTo(this.playerPos) > 160) {
          this.spawnEnemy('drone', spot.clone(), undefined, 'ARCHON PATROL', 220, 150);
          this.spawnEnemy('interceptor', spot.clone().add(new THREE.Vector3(24, 15, -20)), undefined, 'SKY HUNTER', 240, 240);
        }
      }
    }
  }

  private findNearestLockableEnemy(maxRange = 480): EnemyEntity | null {
    let best: EnemyEntity | null = null;
    let bestDist = maxRange;
    for (const e of this.enemies) {
      if (e.hp <= 0) continue;
      const d = e.pos.distanceTo(this.playerPos);
      if (d < bestDist) {
        bestDist = d;
        best = e;
      }
    }
    return best;
  }

  private toggleTargetLock(): void {
    if (this.lockedTarget) {
      this.lockedTarget = null;
      audio.playUiClick(false);
      return;
    }
    const candidate = this.findBestTargetInCone(0.85) ?? this.findNearestLockableEnemy(480);
    if (candidate) {
      this.lockedTarget = candidate;
      audio.playLockBeep(2);
    } else {
      audio.playUiClick(false);
    }
  }

  private switchLockTarget(dir: number): void {
    if (!this.lockedTarget || this.enemies.length <= 1) return;
    const tmp = new THREE.Vector3();
    const curProj = this.lockedTarget.pos.clone().project(this.camera);
    const curX = curProj.z < 1 ? curProj.x : 0;

    let best: EnemyEntity | null = null;
    let bestScore = Infinity;

    for (const e of this.enemies) {
      if (e === this.lockedTarget || e.hp <= 0) continue;
      const worldDist = e.pos.distanceTo(this.playerPos);
      if (worldDist > 520) continue;
      tmp.copy(e.pos).project(this.camera);
      const sx = tmp.z < 1 ? tmp.x : tmp.x >= 0 ? -2 : 2;
      const deltaX = sx - curX;
      if ((dir > 0 && deltaX > 0.02) || (dir < 0 && deltaX < -0.02)) {
        const score = Math.abs(deltaX) * 200 + worldDist * 0.25;
        if (score < bestScore) {
          bestScore = score;
          best = e;
        }
      }
    }

    // Wrap around to next closest enemy if none in requested direction
    if (!best) {
      for (const e of this.enemies) {
        if (e === this.lockedTarget || e.hp <= 0) continue;
        const d = e.pos.distanceTo(this.playerPos);
        if (d < 520 && d < bestScore) {
          bestScore = d;
          best = e;
        }
      }
    }

    if (best) {
      this.lockedTarget = best;
      audio.playLockBeep(3);
    }
  }

  private findBestTargetInCone(maxScreenRadius: number): EnemyEntity | null {
    let best: EnemyEntity | null = null;
    let bestScore = Infinity;
    const tmp = new THREE.Vector3();

    for (const e of this.enemies) {
      const worldDist = e.pos.distanceTo(this.playerPos);
      if (worldDist > 480) continue;
      tmp.copy(e.pos).project(this.camera);
      if (tmp.z > 1) continue;
      const distScreen = Math.hypot(tmp.x, tmp.y);
      if (distScreen <= maxScreenRadius) {
        const score = distScreen * 240 + worldDist * 0.25;
        if (score < bestScore) {
          bestScore = score;
          best = e;
        }
      }
    }
    return best;
  }

  private firePrimaryWeapon(forward: THREE.Vector3): void {
    const wpn = getPartById(this.currentLoadout.primary);
    const st = wpn.weaponStats!;
    this.primaryCooldown = 1 / st.fireRate;
    this.recoilBloom = Math.min(1, this.recoilBloom + (st.kind === 'shotgun' || st.kind === 'beam' ? 0.72 : 0.42));

    const origin = new THREE.Vector3();
    if (this.playerRig && this.cameraMode === 'tps') {
      this.playerRig.muzzlePoint.getWorldPosition(origin);
    } else {
      origin.copy(this.playerPos).addScaledVector(forward, 3.2);
      origin.y += 1.0;
    }

    const aimTarget =
      (this.lockedTarget && this.lockedTarget.hp > 0 ? this.lockedTarget : null) ??
      this.findBestTargetInCone(0.24);
    const baseDir = forward.clone();
    if (aimTarget) {
      const dist = aimTarget.pos.distanceTo(origin);
      const tFlight = dist / st.projectileSpeed;
      const leadPos = aimTarget.pos.clone().addScaledVector(aimTarget.vel, tFlight * 0.65);
      baseDir.copy(leadPos).sub(origin).normalize();
    }

    const pellets = st.burstCount ?? 1;
    const sp = st.spread ?? 0.01;
    const mat = new THREE.MeshBasicMaterial({ color: st.color ?? '#ffd24c' });
    const geo =
      st.kind === 'beam'
        ? new THREE.BoxGeometry(1.55, 1.55, 16.5)
        : st.kind === 'rail'
          ? new THREE.BoxGeometry(0.45, 0.45, 9.0)
          : st.kind === 'plasma' || st.kind === 'shotgun'
            ? this.heavyBulletGeo
            : this.bulletGeo;

    for (let p = 0; p < pellets; p++) {
      const dir = baseDir.clone();
      dir.x += (Math.random() - 0.5) * sp;
      dir.y += (Math.random() - 0.5) * sp;
      dir.z += (Math.random() - 0.5) * sp;
      dir.normalize();

      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(origin);
      mesh.lookAt(origin.clone().add(dir));
      this.scene.add(mesh);

      const stanceDmgMult = this.combatStance === 'assault' ? 1.22 : 1.0;
      this.projectiles.push({
        mesh,
        pos: origin.clone(),
        vel: dir.multiplyScalar(st.projectileSpeed),
        fromPlayer: true,
        isMissile: false,
        damage: st.damage * this.playerStats.primaryDamageMult * stanceDmgMult,
        life: (st.range ?? 400) / st.projectileSpeed,
        smokeTimer: 0,
        speed: st.projectileSpeed,
        turnRate: 0,
      });
    }

    if (st.kind === 'beam' || st.kind === 'shotgun') {
      this.spawnParticle('ring', origin.clone(), new THREE.Vector3(), 0.22, 1.2, st.kind === 'beam' ? 7.5 : 5.0, st.color);
    }

    const sfxKind =
      st.kind === 'gatling' || st.kind === 'plasma' || st.kind === 'rail' || st.kind === 'shotgun' || st.kind === 'beam'
        ? st.kind
        : 'rifle';
    audio.playShot(sfxKind);
  }

  private updateMultiLock(dt: number): void {
    this.lockQueue = this.lockQueue.filter((e) => e.hp > 0);
    if (this.lockQueue.length >= this.playerStats.maxLocks) return;

    this.lockAccum += dt;
    if (this.lockAccum < this.playerStats.lockInterval) return;

    const tmp = new THREE.Vector3();
    const candidates: Array<{ enemy: EnemyEntity; dist: number; count: number }> = [];
    for (const e of this.enemies) {
      if (e.pos.distanceTo(this.playerPos) > 460) continue;
      tmp.copy(e.pos).project(this.camera);
      if (tmp.z > 1) continue;
      const screenR = Math.hypot(tmp.x, tmp.y);
      if (screenR <= 0.44) {
        const already = this.lockQueue.filter((q) => q === e).length;
        candidates.push({ enemy: e, dist: screenR, count: already });
      }
    }

    if (candidates.length === 0) return;
    candidates.sort((a, b) => {
      const aLock = a.enemy === this.lockedTarget ? 0 : 1;
      const bLock = b.enemy === this.lockedTarget ? 0 : 1;
      return a.count - b.count || aLock - bLock || a.dist - b.dist;
    });
    this.lockQueue.push(candidates[0].enemy);
    this.lockAccum = 0;
    audio.playLockBeep(this.lockQueue.length);
  }

  private fireMissileBarrage(): void {
    const pod = getPartById(this.currentLoadout.missile);
    const st = pod.weaponStats!;
    this.missileCooldown = this.playerStats.missileReload;

    const pL = new THREE.Vector3();
    const pR = new THREE.Vector3();
    if (this.playerRig) {
      this.playerRig.missilePointL.getWorldPosition(pL);
      this.playerRig.missilePointR.getWorldPosition(pR);
    } else {
      pL.copy(this.playerPos);
      pR.copy(this.playerPos);
    }

    const targets = [...this.lockQueue];
    audio.playMissileLaunch(targets.length);

    targets.forEach((target, idx) => {
      const isLeft = idx % 2 === 0;
      const origin = (isLeft ? pL : pR).clone();
      const mat = new THREE.MeshBasicMaterial({ color: st.color ?? '#ff9d2e' });
      const mesh = new THREE.Mesh(this.missileGeo, mat);
      mesh.position.copy(origin);
      this.scene.add(mesh);

      const sideSign = isLeft ? -1 : 1;
      const spreadAngle = ((idx % 6) - 2.5) * 0.25;
      const rightVec = new THREE.Vector3(Math.cos(this.playerYaw), 0, -Math.sin(this.playerYaw));
      const launchDir = new THREE.Vector3(0, 0.72 + (idx % 3) * 0.22, 0)
        .addScaledVector(rightVec, sideSign * (0.65 + Math.abs(spreadAngle)))
        .normalize();

      this.projectiles.push({
        mesh,
        pos: origin,
        vel: launchDir.multiplyScalar(st.projectileSpeed * 0.75),
        fromPlayer: true,
        isMissile: true,
        damage: st.damage * this.playerStats.missileDamageMult,
        life: 4.5,
        target,
        smokeTimer: 0,
        speed: st.projectileSpeed,
        turnRate: 6.4,
      });
    });
  }

  /**
   * Armored Core VI Flying Thruster BOOST KICK (press Q/F during Assault Boost!).
   * Massive lunge, heavy knockback, 2.2x ACS stagger impact, and golden shockwave ring.
   */
  private performBoostKick(forward: THREE.Vector3): void {
    const legStyle = getPartById(this.currentLoadout.legs).style;
    const kickMult = legStyle === 1 ? 1.25 : 1.0;
    this.assaultBoosting = false;
    this.boostKickDuration = 0.36;
    this.boostKickTimer = 0.36;
    this.meleeCooldown = 0.75;
    this.invulnTimer = Math.max(this.invulnTimer, 0.44);
    this.playerGrounded = false;
    this.landingTimer = 0;

    const kickRange = 64 * kickMult;
    const tgt =
      (this.lockedTarget && this.lockedTarget.hp > 0 && this.lockedTarget.pos.distanceTo(this.playerPos) <= 135 * kickMult
        ? this.lockedTarget
        : null) ?? this.findBestTargetInCone(0.45);
    const kickDir = tgt ? tgt.pos.clone().sub(this.playerPos).normalize() : forward.clone();
    this.meleeFocusTarget = tgt;
    this.playerYaw = Math.atan2(-kickDir.x, -kickDir.z);
    this.legYaw = this.playerYaw;
    this.playerVel.copy(kickDir).multiplyScalar(195 * kickMult);
    this.quickBoostTimer = 0.22;
    this.quickBoostDir.copy(kickDir);

    audio.playQuickBoost();
    audio.playExplosion(false);
    this.haptic([35, 20, 50]);
    const impactPos = this.playerPos.clone().addScaledVector(kickDir, 7);
    this.spawnParticle('ring', impactPos, new THREE.Vector3(), 0.45, 3.2, 24.0, '#ffd23f');
    this.spawnParticle('ring', this.playerPos.clone(), new THREE.Vector3(), 0.32, 2.0, 14.0, '#ff9d2e');

    const stanceDmgMult = this.combatStance === 'assault' ? 1.22 : 1.0;
    let landed = false;
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.pos.distanceTo(this.playerPos) <= kickRange + e.radius) {
        e.vel.copy(kickDir).multiplyScalar(185);
        e.vel.y += 42;
        e.fireCooldown = Math.max(e.fireCooldown, 1.8);
        this.damageEnemy(e, 210 * this.playerStats.meleeDamageMult * stanceDmgMult, true, false, 2.2);
        landed = true;
      }
    }
    if (landed) {
      this.hitstopTimer = 0.07;
      this.cameraShakeTimer = 0.3;
      this.cameraShakeAmp = 1.05;
      this.haptic([45, 25, 65]);
      this.bannerAlertText = 'BOOST KICK!';
      this.bannerAlertTimer = 1.0;
      this.callbacks.onAchievementUnlock?.('assault_kicker');
    }
  }

  private performMeleeDash(forward: THREE.Vector3): void {
    const blade = getPartById(this.currentLoadout.melee);
    const st = blade.weaponStats!;

    // 3-Hit Anime Melee Combo Chain: Hit 1 (Cross) -> Hit 2 (Uppercut) -> Hit 3 (360° Spin Finisher!)
    const step = this.meleeComboWindow > 0 ? (this.meleeComboStep + 1) % 3 : 0;
    this.meleeComboStep = step;
    this.meleeComboWindow = step === 2 ? 0 : 1.35;

    const isFinisher = step === 2;
    this.meleeSlashDuration = isFinisher ? 0.48 : step === 1 ? 0.38 : 0.32;
    this.meleeSlashTimer = this.meleeSlashDuration;
    this.meleeCooldown = isFinisher ? st.fireRate : Math.min(0.28, st.fireRate * 0.42);
    this.invulnTimer = isFinisher ? 0.5 : 0.34;
    this.playerGrounded = false;
    this.landingTimer = 0;

    const maxLungeDist = st.kind === 'lance' ? 125 : st.kind === 'bunker' ? 85 : 108;
    let lungeTarget: EnemyEntity | null = null;
    if (
      this.lockedTarget &&
      this.lockedTarget.hp > 0 &&
      this.lockedTarget.pos.distanceTo(this.playerPos) <= maxLungeDist * 1.3
    ) {
      lungeTarget = this.lockedTarget;
    } else {
      let bestD = maxLungeDist;
      for (const e of this.enemies) {
        const d = e.pos.distanceTo(this.playerPos);
        if (d < bestD) {
          bestD = d;
          lungeTarget = e;
        }
      }
    }
    this.meleeFocusTarget = lungeTarget;

    const colTrail = this.currentLoadout.colors.energy;
    const lungeDir = lungeTarget ? lungeTarget.pos.clone().sub(this.playerPos).normalize() : forward.clone();

    // Starward Homing Snap + Ghost Afterimage Trail right into optimal blade distance!
    if (lungeTarget) {
      const distToTgt = lungeTarget.pos.distanceTo(this.playerPos);
      const stopDist = Math.max(9.5, lungeTarget.radius + 7.5);
      if (distToTgt > stopDist) {
        const startPos = this.playerPos.clone();
        const snapAdvance = Math.min(distToTgt - stopDist, 42);
        this.playerPos.addScaledVector(lungeDir, snapAdvance);
        // Spawn 4 glowing afterimage rings along the high-speed blink path!
        for (let g = 0; g < 4; g++) {
          const gp = startPos.clone().lerp(this.playerPos, g / 4);
          this.spawnParticle('ring', gp, new THREE.Vector3(), 0.24, 1.8, 7.5, colTrail);
        }
      }
      // Face target directly for razor-sharp anime strike alignment
      this.playerYaw = Math.atan2(-lungeDir.x, -lungeDir.z);
    }

    this.quickBoostTimer = isFinisher ? 0.26 : 0.16;
    this.quickBoostDir.copy(lungeDir);
    // Keep controlled close-range momentum when locked on target so mech stays glued during combo!
    const lungeSpeed = lungeTarget ? (isFinisher ? 78 : 56) : (st.kind === 'lance' ? 220 : 175);
    this.playerVel.copy(lungeDir).multiplyScalar(lungeSpeed);
    if (step === 1) {
      this.playerVel.y += 34;
    }

    if (st.kind === 'bunker' || isFinisher) {
      audio.playExplosion(true);
    }
    audio.playMeleeSlash();

    const slashPos = this.playerPos.clone().addScaledVector(lungeDir, 8);
    const col = st.color ?? '#3ef0d0';
    this.spawnParticle('ring', slashPos, new THREE.Vector3(), 0.32, 3.2, isFinisher ? 22.0 : st.kind === 'bunker' ? 19.0 : 15.0, col);
    if (isFinisher) {
      this.spawnParticle('ring', this.playerPos.clone(), new THREE.Vector3(), 0.42, 4.0, 26.0, '#ffd23f');
    }

    // Launch a glowing curved 3D Crescent Slash Arc matched to the combo step!
    if (st.kind !== 'bunker') {
      const arcRadius = st.kind === 'greatsword' ? 7.2 : isFinisher ? 8.2 : 5.4;
      const arcTube = st.kind === 'greatsword' ? 0.72 : 0.52;
      const arcAngle = isFinisher ? Math.PI * 1.45 : Math.PI * 0.9;
      const waveMesh = new THREE.Mesh(
        new THREE.TorusGeometry(arcRadius, arcTube, 6, 14, arcAngle),
        new THREE.MeshBasicMaterial({ color: isFinisher ? '#ffd23f' : col })
      );
      waveMesh.position.copy(slashPos);
      waveMesh.lookAt(slashPos.clone().add(lungeDir));
      // Tilt crescent arc to match Hit 1 (horizontal), Hit 2 (diagonal rising), Hit 3 (wide cyclone)
      if (step === 0) {
        waveMesh.rotateX(Math.PI * 0.5);
        waveMesh.rotateZ(-arcAngle * 0.5);
      } else if (step === 1) {
        waveMesh.rotateX(Math.PI * 0.25);
        waveMesh.rotateY(Math.PI * 0.35);
      } else {
        waveMesh.rotateX(Math.PI * 0.5);
      }
      this.scene.add(waveMesh);
      const stanceDmgMult = this.combatStance === 'assault' ? 1.22 : 1.0;
      this.projectiles.push({
        mesh: waveMesh,
        pos: slashPos.clone(),
        vel: lungeDir.clone().multiplyScalar(isFinisher ? 205 : 180),
        fromPlayer: true,
        isMissile: false,
        damage: st.damage * (isFinisher ? 0.85 : 0.55) * this.playerStats.meleeDamageMult * stanceDmgMult,
        life: isFinisher ? 0.52 : 0.42,
        smokeTimer: 0,
        speed: isFinisher ? 205 : 180,
        turnRate: 0,
      });
    } else {
      // Pile Bunker massive kinetic shock blast!
      this.spawnParticle('explosion', slashPos, new THREE.Vector3(), 0.4, 3.5, 16.0, '#ffd23f');
    }

    // BLADE DEFLECT / PARRY COUNTER: Reflect incoming enemy bullets & missiles back at 2.4x damage!
    let parriedCount = 0;
    const parryTarget =
      (this.lockedTarget && this.lockedTarget.hp > 0 ? this.lockedTarget : null) ??
      this.findNearestLockableEnemy(420);
    for (const p of this.projectiles) {
      if (p.fromPlayer) continue;
      if (p.pos.distanceTo(this.playerPos) <= 28) {
        p.fromPlayer = true;
        p.targetPlayer = false;
        p.damage *= 2.4;
        p.life = 2.2;
        p.speed *= 1.9;
        const reflectDir = parryTarget
          ? parryTarget.pos.clone().sub(p.pos).normalize()
          : p.vel.clone().negate().normalize();
        p.vel.copy(reflectDir).multiplyScalar(p.speed);
        if (p.isMissile && parryTarget) p.target = parryTarget;
        const m = p.mesh as THREE.Mesh;
        if (m.material && 'color' in m.material) {
          (m.material as THREE.MeshBasicMaterial).color.set('#ffd23f');
        }
        parriedCount++;
      }
    }
    if (parriedCount > 0) {
      this.hitstopTimer = Math.max(this.hitstopTimer, 0.055);
      this.playerEn = Math.min(this.playerStats.maxEn, this.playerEn + 22);
      this.overdriveCooldown = Math.max(0, this.overdriveCooldown - 1.5);
      audio.playPickup();
      this.haptic([30, 15, 45]);
      this.callbacks.onAchievementUnlock?.('first_parry');
      this.spawnParticle('ring', this.playerPos.clone(), new THREE.Vector3(), 0.42, 2.4, 18.0, '#ffd23f');
      this.spawnDamagePopup(
        this.playerPos.clone().add(new THREE.Vector3(0, 6.2, 0)),
        parriedCount > 1 ? `PARRY x${parriedCount}!` : 'PARRY!',
        '#ffd23f',
        true
      );
    }

    const stanceDmgMult = this.combatStance === 'assault' ? 1.22 : 1.0;
    const cleaveRange = (st.range ?? 54) * (isFinisher ? 1.0 : 0.78);
    const dmgMult = (isFinisher ? 1.5 : step === 1 ? 1.18 : 1.0) * stanceDmgMult;
    let landedHit = false;
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.pos.distanceTo(this.playerPos) <= cleaveRange + e.radius) {
        // Starward-style Stagger (Hit 1 & 2) & Explosive Blowback Launch (Hit 3 Finisher!)
        e.fireCooldown = Math.max(e.fireCooldown, isFinisher ? 1.6 : 1.05);
        if (isFinisher) {
          e.vel.copy(lungeDir).multiplyScalar(145);
          e.vel.y += 34;
          this.spawnParticle('ring', e.pos.clone(), new THREE.Vector3(), 0.45, 3.5, 24.0, '#ffd23f');
        } else if (step === 1) {
          e.vel.multiplyScalar(0.2);
          e.vel.y = 26;
        } else {
          e.vel.multiplyScalar(0.15);
        }
        this.damageEnemy(e, st.damage * dmgMult * this.playerStats.meleeDamageMult, true);
        landedHit = true;
      }
    }

    if (landedHit) {
      // Crisp Genshin/DMC Hitstop + Impact Camera Shake!
      this.hitstopTimer = isFinisher ? 0.065 : 0.042;
      this.cameraShakeTimer = isFinisher ? 0.28 : 0.16;
      this.cameraShakeAmp = isFinisher ? 0.85 : 0.45;
    }
  }

  /**
   * 4th Special Weapon [R]: GENSHIN / WUWA-STYLE CORE OVERDRIVE ULTIMATE CUTSCENE!
   * Triggers a 2.15s multi-stage anime burst cutscene with eclipse sky darkening, rotating 3D pixel
   * resonance halo rings, pixel cut-in banner, and a Core-specific Cataclysmic Ultimate Finisher!
   */
  private performOverdriveBurst(forward: THREE.Vector3): void {
    this.overdriveCooldown = 7.5;
    this.playerEn = Math.max(0, this.playerEn - 30);
    this.invulnTimer = 2.6;
    this.overdriveCutinTimer = this.overdriveCutinDuration;
    this.overdriveBeamFired = false;

    const aimTarget =
      (this.lockedTarget && this.lockedTarget.hp > 0 ? this.lockedTarget : null) ??
      this.findBestTargetInCone(0.36);
    this.overdrivePendingDir.copy(
      aimTarget ? aimTarget.pos.clone().sub(this.playerPos).normalize() : forward
    );
    // Face target smoothly for heroic framing
    this.playerYaw = Math.atan2(-this.overdrivePendingDir.x, -this.overdrivePendingDir.z);

    this.spawnOverdriveHalo();

    const energyCol = this.currentLoadout.colors.energy;
    audio.playLockBeep(4);
    audio.playThrusterIgnite(true);
    this.spawnParticle('ring', this.playerPos.clone(), new THREE.Vector3(), 0.55, 2.5, 26.0, energyCol);
    this.spawnParticle('ring', this.playerPos.clone(), new THREE.Vector3(), 0.65, 1.8, 18.0, '#ffd23f');
  }

  private spawnOverdriveHalo(): void {
    this.disposeOverdriveHalo();
    const energyCol = this.currentLoadout.colors.energy;
    const secondaryCol = this.currentLoadout.colors.secondary;
    const group = new THREE.Group();
    group.position.copy(this.playerPos);

    // Outer stepped low-poly pixel resonance ring
    const outerRing = new THREE.Mesh(
      new THREE.TorusGeometry(6.2, 0.24, 5, 12),
      new THREE.MeshBasicMaterial({ color: energyCol })
    );
    outerRing.name = 'outer';
    group.add(outerRing);

    // Counter-rotating golden geometric sigil ring
    const innerRing = new THREE.Mesh(
      new THREE.TorusGeometry(4.2, 0.18, 5, 8),
      new THREE.MeshBasicMaterial({ color: secondaryCol })
    );
    innerRing.rotation.x = Math.PI * 0.35;
    innerRing.name = 'inner';
    group.add(innerRing);

    // Orbiting pixel energy diamonds / runes
    const runeGeo = new THREE.OctahedronGeometry(0.55, 0);
    const runeMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const rune = new THREE.Mesh(runeGeo, runeMat);
      rune.position.set(Math.cos(ang) * 5.2, Math.sin(ang) * 5.2, 0);
      outerRing.add(rune);
    }

    // Core ground/vertical shock ring beneath mech
    const floorRing = new THREE.Mesh(
      new THREE.TorusGeometry(5.6, 0.2, 4, 14),
      new THREE.MeshBasicMaterial({ color: energyCol })
    );
    floorRing.rotation.x = Math.PI * 0.5;
    floorRing.position.y = -3.4;
    floorRing.name = 'floor';
    group.add(floorRing);

    this.scene.add(group);
    this.overdriveHaloGroup = group;
  }

  private updateOverdriveHalo(rawDt: number, cutProg: number): void {
    if (!this.overdriveHaloGroup) return;
    this.overdriveHaloGroup.position.copy(this.playerPos);
    this.overdriveHaloGroup.rotation.y = this.playerYaw;

    const outer = this.overdriveHaloGroup.getObjectByName('outer');
    const inner = this.overdriveHaloGroup.getObjectByName('inner');
    const floor = this.overdriveHaloGroup.getObjectByName('floor');

    const expand = cutProg < 0.32 ? 0.55 + (cutProg / 0.32) * 0.65 : cutProg < 0.68 ? 1.2 + ((cutProg - 0.32) / 0.36) * 0.45 : 1.65 + ((cutProg - 0.68) / 0.32) * 2.2;
    this.overdriveHaloGroup.scale.setScalar(expand);

    if (outer) outer.rotation.z += rawDt * 4.8;
    if (inner) {
      inner.rotation.z -= rawDt * 6.5;
      inner.rotation.y += rawDt * 3.2;
    }
    if (floor) floor.rotation.z += rawDt * 3.8;
  }

  private disposeOverdriveHalo(): void {
    if (!this.overdriveHaloGroup) return;
    this.scene.remove(this.overdriveHaloGroup);
    this.overdriveHaloGroup = null;
  }

  private getCoreUltimateMeta(): { title: string; subtitle: string; coreStyle: number } {
    const coreStyle = getPartById(this.currentLoadout.core).style;
    if (coreStyle === 1) {
      return { title: 'AEGIS CATACLYSM', subtitle: 'TITAN SIEGE // LIMIT BREAK', coreStyle };
    }
    if (coreStyle === 2) {
      return { title: 'SUPERNOVA COLLAPSE', subtitle: 'NOVA SINGULARITY // LIMIT BREAK', coreStyle };
    }
    return { title: 'SKYLINE JUDGMENT', subtitle: 'AEGIS OVERDRIVE // LIMIT BREAK', coreStyle };
  }

  private releaseOverdriveVolley(): void {
    this.recoilBloom = 1.0;
    this.cameraShakeTimer = 0.48;
    this.cameraShakeAmp = 1.25;

    const energyCol = this.currentLoadout.colors.energy;
    const secondaryCol = this.currentLoadout.colors.secondary;
    const coreStyle = getPartById(this.currentLoadout.core).style;
    audio.playOverdriveBeam();
    audio.playExplosion(true);
    this.spawnParticle('ring', this.playerPos.clone(), new THREE.Vector3(), 0.65, 4.5, 42.0, energyCol);
    this.spawnParticle('ring', this.playerPos.clone(), new THREE.Vector3(), 0.55, 3.0, 28.0, '#ffd23f');

    // Clear all nearby incoming enemy bullets & missiles with radial resonance shockwave!
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      if (!p.fromPlayer && p.pos.distanceTo(this.playerPos) < 95) {
        this.spawnParticle('spark', p.pos.clone(), new THREE.Vector3(), 0.25, 1.8, 4.5, energyCol);
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }

    const aimTarget =
      (this.lockedTarget && this.lockedTarget.hp > 0 ? this.lockedTarget : null) ??
      this.findBestTargetInCone(0.45);
    const baseDir = aimTarget
      ? aimTarget.pos.clone().sub(this.playerPos).normalize()
      : this.overdrivePendingDir.clone();
    this.overdrivePendingDir.copy(baseDir);
    const right = new THREE.Vector3(Math.cos(this.playerYaw), 0, -Math.sin(this.playerYaw));

    if (coreStyle === 1) {
      // === TITAN-CORE ULTIMATE: "AEGIS CATACLYSM" — Colossal Heavy Siege Cannon + 10 Homing Micro-Missiles! ===
      const origin = this.playerPos.clone().addScaledVector(baseDir, 5.5);
      const siegeMesh = new THREE.Mesh(
        new THREE.BoxGeometry(4.2, 4.2, 34),
        new THREE.MeshBasicMaterial({ color: '#ffd23f' })
      );
      siegeMesh.position.copy(origin);
      siegeMesh.lookAt(origin.clone().add(baseDir));
      this.scene.add(siegeMesh);
      this.projectiles.push({
        mesh: siegeMesh,
        pos: origin,
        vel: baseDir.clone().multiplyScalar(320),
        fromPlayer: true,
        isMissile: false,
        damage: 340 * this.playerStats.primaryDamageMult,
        life: 1.5,
        smokeTimer: 0,
        speed: 320,
        turnRate: 0,
      });

      // Unleash 10 golden homing siege missiles spreading outward!
      const liveEnemies = this.enemies.filter((e) => e.hp > 0);
      for (let m = 0; m < 10; m++) {
        const tgt = liveEnemies.length > 0 ? liveEnemies[m % liveEnemies.length] : undefined;
        const mOrig = this.playerPos.clone().addScaledVector(right, (m % 2 === 0 ? -1 : 1) * (2.5 + (m % 5) * 0.7));
        const mMesh = new THREE.Mesh(this.missileGeo, new THREE.MeshBasicMaterial({ color: secondaryCol }));
        mMesh.position.copy(mOrig);
        this.scene.add(mMesh);
        const launch = new THREE.Vector3((m % 2 === 0 ? -1 : 1) * 0.75, 0.8 + (m % 3) * 0.25, 0)
          .addScaledVector(baseDir, 0.5)
          .normalize();
        this.projectiles.push({
          mesh: mMesh,
          pos: mOrig,
          vel: launch.multiplyScalar(145),
          fromPlayer: true,
          isMissile: true,
          damage: 95 * this.playerStats.missileDamageMult,
          life: 4.5,
          target: tgt,
          smokeTimer: 0,
          speed: 175,
          turnRate: 7.5,
        });
      }
    } else if (coreStyle === 2) {
      // === NOVA-REACTOR ULTIMATE: "SUPERNOVA COLLAPSE" — Giant Core Singularity Beam + 130m Radial AoE Blast! ===
      const origin = this.playerPos.clone().addScaledVector(baseDir, 6);
      const novaMesh = new THREE.Mesh(
        new THREE.BoxGeometry(5.2, 5.2, 42),
        new THREE.MeshBasicMaterial({ color: energyCol })
      );
      novaMesh.position.copy(origin);
      novaMesh.lookAt(origin.clone().add(baseDir));
      this.scene.add(novaMesh);
      this.projectiles.push({
        mesh: novaMesh,
        pos: origin,
        vel: baseDir.clone().multiplyScalar(380),
        fromPlayer: true,
        isMissile: false,
        damage: 420 * this.playerStats.primaryDamageMult,
        life: 1.5,
        smokeTimer: 0,
        speed: 380,
        turnRate: 0,
      });

      // Massive radial Supernova AoE wave slamming all nearby enemies & breaking ACS!
      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const e = this.enemies[i];
        if (e.pos.distanceTo(this.playerPos) <= 135) {
          this.spawnParticle('explosion', e.pos.clone(), new THREE.Vector3(), 0.5, 4, 18, energyCol);
          this.damageEnemy(e, 240 * this.playerStats.primaryDamageMult, true, true);
        }
      }
    } else {
      // === AEGIS-LIGHT ULTIMATE: "SKYLINE JUDGMENT" — 5 Converging Starlight Hyper-Beams! ===
      for (const offset of [-2, -1, 0, 1, 2]) {
        const origin = this.playerPos
          .clone()
          .addScaledVector(right, offset * 2.4)
          .add(new THREE.Vector3(0, Math.abs(offset) === 1 ? 1.8 : 0, 0))
          .addScaledVector(baseDir, 4.8);
        const dir = baseDir.clone().addScaledVector(right, offset * 0.032).normalize();
        const isCenter = offset === 0;
        const beamMesh = new THREE.Mesh(
          new THREE.BoxGeometry(isCenter ? 3.2 : 1.9, isCenter ? 3.2 : 1.9, isCenter ? 34 : 26),
          new THREE.MeshBasicMaterial({ color: isCenter ? '#ffffff' : energyCol })
        );
        beamMesh.position.copy(origin);
        beamMesh.lookAt(origin.clone().add(dir));
        this.scene.add(beamMesh);

        this.projectiles.push({
          mesh: beamMesh,
          pos: origin,
          vel: dir.multiplyScalar(390),
          fromPlayer: true,
          isMissile: false,
          damage: (isCenter ? 220 : 125) * this.playerStats.primaryDamageMult,
          life: 1.45,
          smokeTimer: 0,
          speed: 390,
          turnRate: 0,
        });
      }
    }
  }

  private updateEscortAndBeacons(dt: number): void {
    if (this.beacons.length > 0) {
      let scannedCount = 0;
      for (const b of this.beacons) {
        b.mesh.rotation.y += dt * 1.4;
        if (b.scanned) {
          scannedCount++;
          continue;
        }
        const d = b.pos.distanceTo(this.playerPos);
        if (d < 30) {
          b.progress += dt * 1.25;
          if (b.progress >= 1) {
            b.scanned = true;
            scannedCount++;
            b.mesh.visible = false;
            audio.playUiClick(true);
            this.spawnParticle('ring', b.pos.clone(), new THREE.Vector3(), 0.45, 2, 16, '#3ef0d0');
          }
        }
      }
      if (!this.halfBeaconsTriggered && scannedCount >= Math.ceil(this.beacons.length / 2)) {
        this.halfBeaconsTriggered = true;
        const nextWave = this.activeMission?.waves.findIndex((w) => w.trigger === 'beacons_half') ?? -1;
        if (nextWave > this.waveIndex) {
          this.spawnWave(nextWave);
        }
      }
    }

    if (this.escortMesh && this.escortHp > 0) {
      this.escortPos.z -= dt * 4.5;
      this.escortPos.y = 82 + Math.sin(this.missionTime * 0.8) * 2.5;
      this.escortMesh.position.copy(this.escortPos);
      this.escortHp = Math.min(this.escortMaxHp, this.escortHp + 14 * dt);
    }
  }

  private updateEnemies(dt: number): void {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.hp <= 0) continue;

      // Armored Core ACS Overload Stagger Stunned State!
      if (e.staggeredTimer > 0) {
        e.staggeredTimer = Math.max(0, e.staggeredTimer - dt);
        e.vel.multiplyScalar(Math.max(0, 1 - 3.5 * dt));
        e.pos.addScaledVector(e.vel, dt);
        e.pos.y = Math.max(18, Math.min(285, e.pos.y));
        e.mesh.position.copy(e.pos);
        e.mesh.rotation.z = Math.sin(this.missionTime * 28) * 0.14;
        if (Math.random() < 0.25) {
          this.spawnParticle('spark', e.pos.clone(), new THREE.Vector3((Math.random() - 0.5) * 20, 8, (Math.random() - 0.5) * 20), 0.22, 1.5, 0.3, '#ffd23f');
        }
        if (e.staggeredTimer <= 0) {
          e.stagger = 0;
          e.mesh.rotation.z = 0;
        }
        continue;
      } else if (e.stagger > 0) {
        e.stagger = Math.max(0, e.stagger - e.maxStagger * 0.08 * dt);
      }

      const playerDist = e.pos.distanceTo(this.playerPos);
      // In Open World, enemies patrol their own sector until the player approaches within aggro range!
      const aggroRange = this.mode === 'openworld' ? (e.type === 'boss_archon' || e.type === 'rival' ? 320 : 250) : 9999;
      const engaged = playerDist <= aggroRange && !(this.mode === 'openworld' && this.nearBase);

      if (!engaged && this.mode === 'openworld') {
        if (e.type !== 'turret') {
          // Gentle patrol orbit around homePos
          const orbitAng = this.missionTime * 0.35 + i * 1.3;
          const desiredOrbit = new THREE.Vector3(
            e.homePos.x + Math.cos(orbitAng) * 45,
            e.homePos.y + Math.sin(orbitAng * 1.5) * 10,
            e.homePos.z + Math.sin(orbitAng) * 45
          );
          const toOrbit = desiredOrbit.sub(e.pos);
          e.vel.lerp(toOrbit.normalize().multiplyScalar(22), Math.min(1, 2.5 * dt));
          e.pos.addScaledVector(e.vel, dt);
          e.mesh.position.copy(e.pos);
          e.mesh.lookAt(e.pos.clone().add(e.vel));
          if (e.rig) {
            animateMechRig(
              e.rig,
              {
                mode: 'combat',
                timeSec: this.missionTime + i,
                grounded: false,
                speedRatio: 0.4,
                moveLocalX: 0.2,
                moveLocalZ: 0.5,
                moveLocalY: 0,
                pitchRad: 0,
                boosting: false,
                quickBoosting: false,
                recoil: 0,
                meleeTimer: 0,
              },
              dt
            );
          }
        }
        continue;
      }

      const targetPos =
        this.escortMesh && this.escortHp > 0 && Math.random() < 0.004 && e.type !== 'rival'
          ? this.escortPos
          : this.playerPos;
      const toTarget = targetPos.clone().sub(e.pos);
      const dist = Math.max(0.01, toTarget.length());
      const dirToTarget = toTarget.clone().divideScalar(dist);

      if (e.type === 'boss_archon' && !e.phase2Triggered && e.hp < e.maxHp * 0.5) {
        e.phase2Triggered = true;
        this.spawnParticle('ring', e.pos.clone(), new THREE.Vector3(), 0.65, 6, 36, '#ff2442');
        audio.playExplosion(true);
        this.callbacks.onRadio({
          speaker: 'OMEGA ARCHON',
          portrait: 'archon',
          text: {
            th: '[เข้าสู่เฟส 2 // โอเวอร์ไดรฟ์วงแหวนพลังงาน — ปล่อยห่ามิสไซล์เต็มพิกัด!]',
            en: '[PHASE 2 OVERDRIVE // UNLEASHING FULL PROTOCOL BARRAGE!]',
          },
          duration: 5,
        });
      }

      if (e.rival && !e.lowHpSpoken && e.hp < e.maxHp * 0.45) {
        e.lowHpSpoken = true;
        this.callbacks.onRadio({
          speaker: e.rival.callsign,
          portrait: e.rival.portrait,
          text: e.rival.lowHpQuote,
          duration: 4.5,
        });
      }

      if (e.type === 'turret') {
        e.mesh.lookAt(this.playerPos);
      } else {
        const right = new THREE.Vector3(-dirToTarget.z, 0, dirToTarget.x).normalize();
        const desired = new THREE.Vector3();
        let rivalQuickBoosting = false;

        if (e.type === 'drone') {
          desired.addScaledVector(dirToTarget, dist > 72 ? 36 : -14);
          desired.addScaledVector(right, e.strafeDir * 24);
          desired.y += Math.sin(this.missionTime * 2 + i) * 10;
        } else if (e.type === 'interceptor') {
          desired.addScaledVector(dirToTarget, dist > 85 ? 58 : -22);
          desired.addScaledVector(right, e.strafeDir * 38);
          desired.y += Math.cos(this.missionTime * 2.5 + i) * 14;
        } else if (e.type === 'corvette') {
          desired.addScaledVector(dirToTarget, dist > 145 ? 20 : -6);
          desired.addScaledVector(right, e.strafeDir * 14);
        } else if (e.type === 'rival' && e.rival) {
          e.dashCooldown -= dt;
          if (e.dashCooldown <= 0) {
            e.dashCooldown = 2.6 - e.rival.aggressiveness * 0.9;
            e.strafeDir = -e.strafeDir;
            e.vel.addScaledVector(right, e.strafeDir * e.rival.speed * 1.4);
            rivalQuickBoosting = true;
            this.spawnParticle('ring', e.pos.clone(), new THREE.Vector3(), 0.25, 1.5, 6.5, e.rival.loadout.colors.energy);
          }
          desired.addScaledVector(dirToTarget, dist > 95 ? e.rival.speed : dist < 50 ? -e.rival.speed * 0.7 : 10);
          desired.addScaledVector(right, e.strafeDir * e.rival.speed * 0.72);
          desired.y += (this.playerPos.y + 12 - e.pos.y) * 0.8;
        } else if (e.type === 'boss_archon') {
          const bossSpd = e.phase2Triggered ? 52 : 34;
          e.dashCooldown -= dt;
          if (e.dashCooldown <= 0) {
            e.dashCooldown = e.phase2Triggered ? 2.4 : 4.0;
            e.strafeDir = -e.strafeDir;
          }
          desired.addScaledVector(dirToTarget, dist > 135 ? bossSpd : dist < 75 ? -bossSpd * 0.6 : 0);
          desired.addScaledVector(right, e.strafeDir * bossSpd * 0.85);
          desired.y += (this.playerPos.y + 18 - e.pos.y) * 0.7;
        }

        // Keep Open World enemies loosely near their home sector
        if (this.mode === 'openworld' && e.pos.distanceTo(e.homePos) > e.leashRadius) {
          desired.add(e.homePos.clone().sub(e.pos).normalize().multiplyScalar(45));
        }

        e.vel.lerp(desired, Math.min(1, 3.5 * dt));
        e.pos.addScaledVector(e.vel, dt);
        e.pos.y = Math.max(18, Math.min(275, e.pos.y));
        e.mesh.position.copy(e.pos);
        e.mesh.lookAt(this.playerPos);

        // Animate Rival Ace's articulated limbs dynamically!
        if (e.rig) {
          animateMechRig(
            e.rig,
            {
              mode: 'combat',
              timeSec: this.missionTime + i,
              grounded: false,
              speedRatio: Math.min(1.2, e.vel.length() / 70),
              moveLocalX: e.strafeDir * 0.7,
              moveLocalZ: dist > 80 ? 0.8 : -0.3,
              moveLocalY: 0,
              pitchRad: 0,
              boosting: e.vel.length() > 48,
              quickBoosting: rivalQuickBoosting,
              recoil: e.fireCooldown > 0.55 ? 0.5 : 0,
              meleeTimer: 0,
            },
            dt
          );
        }
      }

      e.telegraphTimer = Math.max(0, e.telegraphTimer - dt);
      e.fireCooldown -= dt;
      if (e.fireCooldown <= 0 && dist < 340) {
        this.fireEnemyShot(e, dirToTarget);
      }

      if (e.type === 'corvette' || e.type === 'rival' || e.type === 'boss_archon') {
        e.missileCooldown -= dt;
        if (
          (e.type === 'boss_archon' || e.type === 'rival') &&
          e.missileCooldown <= 0.65 &&
          e.missileCooldown > 0 &&
          e.telegraphTimer <= 0 &&
          dist < 350
        ) {
          e.telegraphTimer = 0.65;
          audio.playLockBeep(1);
        }
        if (e.missileCooldown <= 0 && dist < 350) {
          this.fireEnemyMissiles(e);
        }
      }
    }
  }

  private fireEnemyShot(e: EnemyEntity, dir: THREE.Vector3): void {
    const isBoss = e.type === 'boss_archon';
    const isRival = e.type === 'rival';
    e.fireCooldown = isBoss
      ? e.phase2Triggered
        ? 0.55
        : 0.85
      : isRival
        ? 0.72
        : e.type === 'turret'
          ? 1.25
          : 1.75 + Math.random() * 0.7;

    const shotCount = isBoss ? (e.phase2Triggered ? 3 : 2) : 1;
    const speed = isBoss ? 128 : isRival ? 122 : 96;
    const dmg = isBoss ? 48 : isRival ? 32 : e.type === 'corvette' ? 38 : 22;

    for (let s = 0; s < shotCount; s++) {
      const d = dir.clone();
      if (shotCount > 1) {
        d.x += (s - (shotCount - 1) * 0.5) * 0.08;
        d.y += (Math.random() - 0.5) * 0.04;
        d.normalize();
      }
      const mat = new THREE.MeshBasicMaterial({ color: isBoss ? '#ff2442' : '#ff5e4d' });
      const mesh = new THREE.Mesh(this.heavyBulletGeo, mat);
      mesh.position.copy(e.pos);
      mesh.lookAt(e.pos.clone().add(d));
      this.scene.add(mesh);

      this.projectiles.push({
        mesh,
        pos: e.pos.clone(),
        vel: d.multiplyScalar(speed),
        fromPlayer: false,
        isMissile: false,
        damage: dmg,
        life: 3.8,
        smokeTimer: 0,
        speed,
        turnRate: 0,
      });
    }
  }

  private fireEnemyMissiles(e: EnemyEntity): void {
    const count =
      e.type === 'boss_archon'
        ? e.phase2Triggered
          ? 6
          : 4
        : e.rival
          ? Math.min(4, Math.ceil(e.rival.missileCount / 2))
          : 3;
    e.missileCooldown = e.type === 'boss_archon' ? (e.phase2Triggered ? 4.2 : 5.8) : 5.2 + Math.random() * 2.0;

    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: '#ff3b4e' });
      const mesh = new THREE.Mesh(this.missileGeo, mat);
      mesh.position.copy(e.pos);
      this.scene.add(mesh);

      const spread = new THREE.Vector3(
        (Math.random() - 0.5) * 1.4,
        0.75 + Math.random() * 0.5,
        (Math.random() - 0.5) * 1.4
      ).normalize();
      this.projectiles.push({
        mesh,
        pos: e.pos.clone(),
        vel: spread.multiplyScalar(78),
        fromPlayer: false,
        isMissile: true,
        damage: e.type === 'boss_archon' ? 42 : 30,
        life: 4.0,
        targetPlayer: true,
        smokeTimer: 0,
        speed: 96,
        turnRate: 2.3,
      });
    }
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
        continue;
      }

      if (p.isMissile) {
        let dest: THREE.Vector3 | null = null;
        if (p.fromPlayer && p.target && p.target.hp > 0) {
          dest = p.target.pos;
        } else if (!p.fromPlayer && p.targetPlayer) {
          dest = this.playerPos;
        }
        if (dest) {
          const desired = dest.clone().sub(p.pos).normalize().multiplyScalar(p.speed);
          p.vel.lerp(desired, Math.min(1, p.turnRate * dt));
          p.vel.setLength(p.speed);
        }

        p.smokeTimer -= dt;
        if (p.smokeTimer <= 0) {
          p.smokeTimer = 0.045;
          this.spawnParticle('smoke', p.pos.clone(), new THREE.Vector3(0, 1.5, 0), 0.34, 1.4, 3.2);
        }
      }

      p.pos.addScaledVector(p.vel, dt);
      p.mesh.position.copy(p.pos);
      p.mesh.lookAt(p.pos.clone().add(p.vel));

      let hit = false;
      if (p.fromPlayer) {
        for (let j = this.enemies.length - 1; j >= 0; j--) {
          const e = this.enemies[j];
          const hitR = e.radius + (p.isMissile ? 3.2 : 2.1);
          if (p.pos.distanceTo(e.pos) <= hitR) {
            this.damageEnemy(e, p.damage, p.isMissile);
            hit = true;
            break;
          }
        }
      } else {
        if (this.invulnTimer <= 0 && p.pos.distanceTo(this.playerPos) <= (p.isMissile ? 4.0 : 3.2)) {
          this.damagePlayer(p.damage);
          hit = true;
        } else if (this.escortMesh && this.escortHp > 0 && p.pos.distanceTo(this.escortPos) <= 13) {
          this.escortHp = Math.max(0, this.escortHp - p.damage * 0.75);
          this.spawnParticle('spark', p.pos.clone(), new THREE.Vector3(), 0.25, 2.5, 5.5);
          hit = true;
        }
      }

      if (hit) {
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }
  }

  private damageEnemy(
    e: EnemyEntity,
    amount: number,
    heavy: boolean,
    isUltimate = false,
    staggerMult = 1.0
  ): void {
    const wasStaggered = e.staggeredTimer > 0;
    const finalDmg = wasStaggered ? amount * 1.75 : amount;
    e.hp -= finalDmg;
    this.hitMarkerTimer = 0.14;
    this.comboCount++;
    this.comboTimer = 4.2;

    // Armored Core VI ACS Stagger buildup (melee, missiles, Boost Kick & ultimates deal heavy ACS strain!)
    if (!wasStaggered && e.hp > 0) {
      const staggerGain = (isUltimate ? amount * 1.1 : heavy ? amount * 0.85 : amount * 0.42) * staggerMult;
      e.stagger = Math.min(e.maxStagger, e.stagger + staggerGain);
      if (e.stagger >= e.maxStagger) {
        e.staggeredTimer = 3.8;
        this.hitstopTimer = Math.max(this.hitstopTimer, 0.055);
        this.cameraShakeTimer = Math.max(this.cameraShakeTimer, 0.24);
        this.cameraShakeAmp = Math.max(this.cameraShakeAmp, 0.72);
        audio.playExplosion(false);
        this.haptic([35, 15, 35]);
        this.callbacks.onAchievementUnlock?.('acs_breaker');
        this.spawnParticle('ring', e.pos.clone(), new THREE.Vector3(), 0.48, 3.0, 22.0, '#ffd23f');
        this.spawnDamagePopup(e.pos.clone().add(new THREE.Vector3(0, e.radius + 3.2, 0)), 'ACS BREAK!', '#ffd23f', true);
      }
    }

    // Floating Pixel Damage Number Popup
    const popupCol = isUltimate ? '#ff4cf0' : wasStaggered ? '#ffd23f' : heavy ? '#ff9d2e' : '#ffffff';
    const popupText = wasStaggered ? `${Math.round(finalDmg)}!` : `${Math.round(finalDmg)}`;
    this.spawnDamagePopup(
      e.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 4, e.radius * 0.7 + Math.random() * 2, (Math.random() - 0.5) * 4)),
      popupText,
      popupCol,
      wasStaggered || isUltimate
    );

    this.spawnParticle(heavy ? 'explosion' : 'spark', e.pos.clone(), new THREE.Vector3(), heavy ? 0.35 : 0.18, 2.5, heavy ? 8.5 : 4.2);

    if (e.hp <= 0) {
      this.killCount++;
      const isBig = e.type === 'boss_archon' || e.type === 'corvette' || e.type === 'rival';
      audio.playExplosion(isBig);
      if (isBig) this.haptic([55, 25, 75]);
      if (e.type === 'boss_archon' || e.type === 'rival') {
        this.callbacks.onAchievementUnlock?.('boss_slayer');
      }
      this.spawnParticle('explosion', e.pos.clone(), new THREE.Vector3(), 0.55, 4, isBig ? 24 : 13);
      this.spawnParticle('ring', e.pos.clone(), new THREE.Vector3(), 0.45, 3, isBig ? 26 : 12, '#ff9d2e');
      for (let k = 0; k < (isBig ? 6 : 3); k++) {
        const v = new THREE.Vector3((Math.random() - 0.5) * 35, (Math.random() - 0.5) * 35, (Math.random() - 0.5) * 35);
        this.spawnParticle('smoke', e.pos.clone(), v, 0.7, 2.5, 8);
      }

      if (this.mode === 'openworld' && e.bountyCredits) {
        this.callbacks.onOpenWorldReward({ credits: e.bountyCredits, bossId: e.openBossId });
        if (e.openBossId) {
          this.callbacks.onRadio({
            speaker: 'IRIS // AEGIS-7',
            portrait: 'iris',
            text: {
              th: `โค่นเป้าหมายระดับบอส ${e.name} สำเร็จ!! รับค่าหัว +${e.bountyCredits} CR!`,
              en: `High-value target ${e.name} eliminated!! +${e.bountyCredits} CR bounty awarded!`,
            },
            duration: 5.5,
          });
        }
      }

      this.scene.remove(e.mesh);
      const idx = this.enemies.indexOf(e);
      if (idx >= 0) this.enemies.splice(idx, 1);

      // Dramatic Finisher Slow-mo on Boss/Rival kills or final wave enemy takedown!
      if (isBig || (heavy && this.enemies.length === 0)) {
        this.slowMoTimer = isBig ? 0.55 : 0.36;
        this.cameraShakeTimer = 0.26;
        this.cameraShakeAmp = isBig ? 0.9 : 0.55;
      }
    } else {
      audio.playHit(heavy);
    }
  }

  private spawnDamagePopup(pos: THREE.Vector3, text: string, color: string, big = false): void {
    if (this.damagePopups.length > 24) this.damagePopups.shift();
    this.damagePopups.push({
      pos,
      velY: big ? 14 : 10,
      text,
      color,
      life: big ? 0.88 : 0.62,
      maxLife: big ? 0.88 : 0.62,
      big,
    });
  }

  private updateDamagePopups(dt: number): void {
    for (let i = this.damagePopups.length - 1; i >= 0; i--) {
      const p = this.damagePopups[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.damagePopups.splice(i, 1);
        continue;
      }
      p.pos.y += p.velY * dt;
      p.velY *= Math.max(0, 1 - 2.5 * dt);
    }
  }

  private damagePlayer(amount: number): void {
    const mitigated = this.combatStance === 'aegis' ? amount * 0.7 : amount;
    this.playerAp = Math.max(0, this.playerAp - mitigated);
    this.damageFlash = 1.0;
    audio.playDamageAlert();
    if (this.playerAp <= 0 && !this.combatEnded) {
      if (this.mode === 'openworld') {
        // Emergency extraction back to Aegis-7 carrier deck!
        this.playerAp = this.playerStats.maxAp;
        this.playerPos.set(0, 72.35, 18);
        this.playerVel.set(0, 0, 0);
        this.playerGrounded = true;
        this.invulnTimer = 2.5;
        this.callbacks.onRadio({
          speaker: 'IRIS // AEGIS-7',
          portrait: 'iris',
          text: {
            th: 'เกราะวิกฤต! ระบบดีดตัวฉุกเฉินดึงหุ่นกลับมาซ่อมที่ดาดฟ้ายานแม่ Aegis-7 แล้ว',
            en: 'Armor critical! Emergency recall extracted your frame back to Aegis-7 flight deck.',
          },
          duration: 5,
        });
      } else {
        this.finishCombat(false);
      }
    }
  }

  private checkMissionFlow(): void {
    if (!this.activeMission || this.combatEnded) return;

    if (this.escortMesh && this.escortHp <= 0) {
      this.finishCombat(false);
      return;
    }

    if (this.enemies.length === 0) {
      const nextWaveIdx = this.waveIndex + 1;
      const nextWave = this.activeMission.waves[nextWaveIdx];
      if (nextWave && nextWave.trigger === 'clear_prev') {
        this.spawnWave(nextWaveIdx);
        return;
      }

      const allBeaconsDone = this.beacons.every((b) => b.scanned);
      if (allBeaconsDone) {
        this.finishCombat(true);
      }
    }
  }

  private finishCombat(victory: boolean): void {
    if (!this.activeMission || this.combatEnded) return;
    this.combatEnded = true;
    this.input.setActive(false);

    if (victory) {
      this.callbacks.onRadio(this.activeMission.victoryRadio);
      audio.playUiClick(true);
    } else {
      audio.playExplosion(true);
    }

    const apPercent = Math.round((this.playerAp / Math.max(1, this.playerStats.maxAp)) * 100);
    let rank: CombatResult['rank'] = 'F';
    if (victory) {
      const timeBonus =
        this.missionTime <= this.activeMission.parTimeSec
          ? 2
          : this.missionTime <= this.activeMission.parTimeSec * 1.35
            ? 1
            : 0;
      const hpBonus = apPercent >= 70 ? 2 : apPercent >= 40 ? 1 : 0;
      const total = timeBonus + hpBonus;
      rank = total >= 4 ? 'S' : total >= 3 ? 'A' : total >= 2 ? 'B' : 'C';
    }

    const rankMult = rank === 'S' ? 1.35 : rank === 'A' ? 1.15 : rank === 'B' ? 1.0 : rank === 'C' ? 0.85 : 0.25;
    const creditsEarned = Math.round(this.activeMission.reward * rankMult);

    const res: CombatResult = {
      missionId: this.activeMission.id,
      victory,
      timeSec: this.missionTime,
      apPercent,
      kills: this.killCount,
      rank,
      creditsEarned,
    };

    window.setTimeout(() => {
      if (this.mode === 'combat') {
        this.callbacks.onCombatEnd(res);
      }
    }, victory ? 1800 : 1200);
  }

  private spawnParticle(
    kind: 'explosion' | 'smoke' | 'spark' | 'ring',
    pos: THREE.Vector3,
    vel: THREE.Vector3,
    life: number,
    startScale: number,
    endScale: number,
    tint?: string
  ): void {
    const tex =
      kind === 'explosion'
        ? this.texExplosion
        : kind === 'smoke'
          ? this.texSmoke
          : kind === 'ring'
            ? this.texRing
            : this.texSpark;
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      color: tint ? new THREE.Color(tint) : new THREE.Color(0xffffff),
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.copy(pos);
    sprite.scale.set(startScale, startScale, 1);
    this.scene.add(sprite);

    this.particles.push({ sprite, vel, life, maxLife: life, startScale, endScale });
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.scene.remove(pt.sprite);
        pt.sprite.material.dispose();
        this.particles.splice(i, 1);
        continue;
      }
      const prog = 1 - pt.life / pt.maxLife;
      const sc = pt.startScale + (pt.endScale - pt.startScale) * prog;
      pt.sprite.position.addScaledVector(pt.vel, dt);
      pt.sprite.scale.set(sc, sc, 1);
      pt.sprite.material.opacity = Math.max(0, 1 - prog);
    }
  }

  private renderHud(_forward: THREE.Vector3, isBoosting: boolean): void {
    const targets: HudTargetInfo[] = [];
    const proj = new THREE.Vector3();

    let bossName: string | undefined;
    let bossHpRatio: number | undefined;
    let bossStaggerRatio: number | undefined;
    let bossStaggered: boolean | undefined;
    const isOW = this.mode === 'openworld';

    for (const e of this.enemies) {
      const dist = e.pos.distanceTo(this.playerPos);
      if (isOW && dist > 620 && e.type !== 'boss_archon' && e.type !== 'rival') continue;
      proj.copy(e.pos).project(this.camera);
      const isBoss = e.type === 'boss_archon' || e.type === 'rival';
      if (isBoss && (!isOW || dist < 340)) {
        bossName = e.name;
        bossHpRatio = Math.max(0, e.hp / e.maxHp);
        bossStaggerRatio = Math.min(1, e.stagger / Math.max(1, e.maxStagger));
        bossStaggered = e.staggeredTimer > 0;
      }
      const locks = this.lockQueue.filter((q) => q === e).length;
      targets.push({
        id: e.id,
        label: e.name,
        screenX: proj.x * 0.5 + 0.5,
        screenY: -proj.y * 0.5 + 0.5,
        inFront: proj.z < 1,
        distance: dist,
        hpRatio: Math.max(0, e.hp / e.maxHp),
        staggerRatio: Math.min(1, e.stagger / Math.max(1, e.maxStagger)),
        staggered: e.staggeredTimer > 0,
        lockCount: locks,
        isHardLocked: e === this.lockedTarget,
        isTelegraphing: e.telegraphTimer > 0,
        isBoss,
        worldDx: e.pos.x - this.playerPos.x,
        worldDz: e.pos.z - this.playerPos.z,
      });
    }

    for (const b of this.beacons) {
      if (b.scanned) continue;
      proj.copy(b.pos).project(this.camera);
      targets.push({
        id: b.id,
        label: b.label,
        screenX: proj.x * 0.5 + 0.5,
        screenY: -proj.y * 0.5 + 0.5,
        inFront: proj.z < 1,
        distance: b.pos.distanceTo(this.playerPos),
        hpRatio: 1,
        lockCount: 0,
        isBoss: false,
        isBeacon: true,
        worldDx: b.pos.x - this.playerPos.x,
        worldDz: b.pos.z - this.playerPos.z,
      });
    }

    for (const c of this.crates) {
      if (c.collected) continue;
      const dist = c.pos.distanceTo(this.playerPos);
      if (dist > 450) continue;
      proj.copy(c.pos).project(this.camera);
      targets.push({
        id: c.id,
        label: 'CRATE',
        screenX: proj.x * 0.5 + 0.5,
        screenY: -proj.y * 0.5 + 0.5,
        inFront: proj.z < 1,
        distance: dist,
        hpRatio: 1,
        lockCount: 0,
        isBoss: false,
        isCrate: true,
        worldDx: c.pos.x - this.playerPos.x,
        worldDz: c.pos.z - this.playerPos.z,
      });
    }

    if (isOW && this.customWaypoint) {
      proj.copy(this.customWaypoint).project(this.camera);
      targets.push({
        id: 'custom_pin',
        label: 'PIN',
        screenX: proj.x * 0.5 + 0.5,
        screenY: -proj.y * 0.5 + 0.5,
        inFront: proj.z < 1,
        distance: this.customWaypoint.distanceTo(this.playerPos),
        hpRatio: 1,
        lockCount: 0,
        isBoss: false,
        isBeacon: true,
        worldDx: this.customWaypoint.x - this.playerPos.x,
        worldDz: this.customWaypoint.z - this.playerPos.z,
      });
    }

    if (isOW) {
      const basePos = new THREE.Vector3(0, 74, 0);
      const baseDist = basePos.distanceTo(this.playerPos);
      if (baseDist > 55) {
        proj.copy(basePos).project(this.camera);
        targets.push({
          id: 'aegis7_base',
          label: 'AEGIS-7',
          screenX: proj.x * 0.5 + 0.5,
          screenY: -proj.y * 0.5 + 0.5,
          inFront: proj.z < 1,
          distance: baseDist,
          hpRatio: 1,
          lockCount: 0,
          isBoss: false,
          isBase: true,
          worldDx: -this.playerPos.x,
          worldDz: -this.playerPos.z,
        });
      }
    }

    if (this.escortMesh && this.escortHp > 0) {
      proj.copy(this.escortPos).project(this.camera);
      targets.push({
        id: 'heron2',
        label: 'HERON-2',
        screenX: proj.x * 0.5 + 0.5,
        screenY: -proj.y * 0.5 + 0.5,
        inFront: proj.z < 1,
        distance: this.escortPos.distanceTo(this.playerPos),
        hpRatio: this.escortHp / Math.max(1, this.escortMaxHp),
        lockCount: 0,
        isBoss: false,
        isFriendly: true,
        worldDx: this.escortPos.x - this.playerPos.x,
        worldDz: this.escortPos.z - this.playerPos.z,
      });
    }

    // Project floating 3D pixel damage popups into 2D HUD space
    const hudPopups: HudDamagePopup[] = [];
    for (const dp of this.damagePopups) {
      proj.copy(dp.pos).project(this.camera);
      if (proj.z < 1) {
        hudPopups.push({
          screenX: proj.x * 0.5 + 0.5,
          screenY: -proj.y * 0.5 + 0.5,
          text: dp.text,
          color: dp.color,
          big: dp.big,
        });
      }
    }

    const bladePart = getPartById(this.currentLoadout.melee);
    const bladeCd = bladePart.weaponStats?.fireRate ?? 1.5;
    const corePart = getPartById(this.currentLoadout.core);
    const headPart = getPartById(this.currentLoadout.head);
    const walkingActive = this.playerGrounded && !this.playerGroundSkating && this.playerVel.length() > 4;
    const walkPhase = this.playerRig?.animPhase ?? 0;

    let overdriveCutin: HudOverdriveCutin | undefined;
    if (this.overdriveCutinTimer > 0) {
      const meta = this.getCoreUltimateMeta();
      overdriveCutin = {
        progress: 1 - this.overdriveCutinTimer / this.overdriveCutinDuration,
        title: meta.title,
        subtitle: meta.subtitle,
        coreStyle: meta.coreStyle,
        primaryColor: this.currentLoadout.colors.primary,
        secondaryColor: this.currentLoadout.colors.secondary,
        energyColor: this.currentLoadout.colors.energy,
      };
    }

    const legStyle = getPartById(this.currentLoadout.legs).style;
    const legClassTag = legStyle === 1 ? 'RJ' : legStyle === 2 ? 'HVY' : 'BIP';
    let timeOfDayLabel: string | undefined;
    if (isOW && this.world?.getTimeOfDay) {
      const tod = this.world.getTimeOfDay();
      timeOfDayLabel = tod < 0.42 ? 'DAY' : tod < 0.62 ? 'DUSK' : tod < 0.88 ? 'NIGHT' : 'DAWN';
    }

    const snap: HudSnapshot = {
      cameraMode: this.overdriveCutinTimer > 0 ? 'tps' : this.cameraMode,
      ap: this.playerAp,
      maxAp: this.playerStats.maxAp,
      en: this.playerEn,
      maxEn: this.playerStats.maxEn,
      speed: this.playerVel.length(),
      altitude: this.playerPos.y,
      headingRad: this.playerYaw,
      pitchRad: this.playerPitch,
      rollRad: 0,
      grounded: this.playerGrounded,
      groundSkating: this.playerGroundSkating,
      falling: this.playerFalling,
      boosting: isBoosting,
      quickBoosting: this.quickBoostTimer > 0,
      damageFlash: this.damageFlash,
      hitMarkerTimer: this.hitMarkerTimer,
      recoilBloom: this.recoilBloom,
      missileReadyRatio: 1 - Math.min(1, this.missileCooldown / Math.max(0.1, this.playerStats.missileReload)),
      meleeReadyRatio: 1 - Math.min(1, this.meleeCooldown / Math.max(0.1, bladeCd)),
      overdriveReadyRatio: 1 - Math.min(1, this.overdriveCooldown / 7.5),
      combatStance: this.combatStance,
      enRedline: this.enRedlineTimer > 0,
      assaultBoosting: this.assaultBoosting,
      braking: this.brakingRatio > 0.3,
      legClassTag,
      squadIndex: this.activeSquadIndex,
      gateChainCount: this.gateChainCount,
      gateChainTimerRatio: Math.min(1, this.gateChainTimer / 14.0),
      timeOfDayLabel,
      photoMode: this.photoMode,
      activeLockCount: this.lockQueue.length,
      maxLocks: this.playerStats.maxLocks,
      missileCharging: this.lockQueue.length > 0 || this.lockAccum > 0,
      hardLockedLabel: this.lockedTarget?.name,
      objectiveText: '',
      zoneName: isOW ? this.currentZoneName : undefined,
      radarRange: isOW ? 620 : 280,
      escortHpRatio: this.escortMesh ? this.escortHp / Math.max(1, this.escortMaxHp) : undefined,
      bossName,
      bossHpRatio,
      bossStaggerRatio,
      bossStaggered,
      comboCount: this.comboCount,
      comboTimerRatio: Math.min(1, this.comboTimer / 4.2),
      overclockRatio: Math.min(1, this.overclockTimer / 0.72),
      gateBoostRatio: Math.min(1, this.gateBoostTimer / 1.65),
      bannerAlert: this.bannerAlertTimer > 0 ? this.bannerAlertText : undefined,
      damagePopups: hudPopups,
      overdriveCutin,
      targets,
      timeSec: this.missionTime,
      kills: this.killCount,
      cockpit: {
        coreStyle: corePart.style,
        headStyle: headPart.style,
        coreName: corePart.name,
        headName: headPart.name,
        primaryColor: this.currentLoadout.colors.primary,
        secondaryColor: this.currentLoadout.colors.secondary,
        energyColor: this.currentLoadout.colors.energy,
        stickX: this.cockpitStickX,
        stickY: this.cockpitStickY,
        throttle: this.cockpitThrottle,
        strafeX: this.cockpitStrafeX,
        firingPrimary: this.cockpitFiring,
        missileHolding: this.cockpitMissileHold,
        missileFlash: this.cockpitMissileFlash,
        meleeActive: this.meleeSlashTimer > 0,
        altInput: this.cockpitAltInput,
        walkBobX: walkingActive ? Math.sin(walkPhase) : 0,
        walkBobY: walkingActive ? Math.abs(Math.cos(walkPhase)) : 0,
        bootProgress: this.cockpitBootTimer,
      },
    };

    this.hudRenderer.render(snap);
  }
}
