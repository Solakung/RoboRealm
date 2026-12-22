import * as THREE from 'three';
import {
  CameraMode,
  CombatResult,
  ComputedMechStats,
  EnemyArchetype,
  MechLoadout,
  MissionDefinition,
  PixelQuality,
  RadioMessage,
  RivalProfile,
} from '../types';
import { computeMechStats, getPartById } from '../data/catalog';
import { RIVAL_PROFILES } from '../data/missions';
import {
  buildEnemyMesh,
  buildEscortCarrier,
  buildRelayBeacon,
  buildValkyrieMech,
  loadoutToStyleSpec,
  MechRig,
} from './mechBuilder';
import { buildHangarStage, buildPixelWorld, PixelWorld } from './worldBuilder';
import { createPixelParticleTexture } from './pixelTextures';
import { HudSnapshot, HudTargetInfo, PixelHudRenderer } from './pixelHud';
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
  hp: number;
  maxHp: number;
  radius: number;
  fireCooldown: number;
  missileCooldown: number;
  dashCooldown: number;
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

interface BeaconEntity {
  id: string;
  mesh: THREE.Group;
  pos: THREE.Vector3;
  scanned: boolean;
  progress: number;
}

export interface EngineCallbacks {
  onRadio: (msg: RadioMessage) => void;
  onCombatEnd: (result: CombatResult) => void;
  onPauseToggle: () => void;
  onObjectiveUpdate: (text: string) => void;
}

/**
 * Core 3D Low-Resolution Pixel-Art Mecha Engine.
 * Handles both live 3D Pixel Hangar Preview and High-Speed Aerial Combat.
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

  private mode: 'title' | 'hangar' | 'combat' = 'title';
  private paused = false;
  private rafId = 0;
  private lastTime = 0;

  // Hangar / Title preview state
  private hangarStage: { group: THREE.Group; platform: THREE.Group } | null = null;
  private previewRig: MechRig | null = null;
  private previewYaw = 0.5;
  private previewAutoSpin = true;
  private currentLoadout: MechLoadout;

  // Combat World & Player State
  private world: PixelWorld | null = null;
  private activeMission: MissionDefinition | null = null;
  private playerRig: MechRig | null = null;
  private playerStats!: ComputedMechStats;
  private playerPos = new THREE.Vector3(0, 75, 0);
  private playerVel = new THREE.Vector3();
  private playerYaw = 0;
  private playerPitch = 0;
  private visualRoll = 0;
  private playerAp = 1500;
  private playerEn = 150;
  private cameraMode: CameraMode = 'tps';

  private primaryCooldown = 0;
  private missileCooldown = 0;
  private meleeCooldown = 0;
  private meleeSlashTimer = 0;
  private quickBoostTimer = 0;
  private quickBoostDir = new THREE.Vector3();
  private invulnTimer = 0;
  private damageFlash = 0;
  private hitMarkerTimer = 0;
  private recoilBloom = 0;
  private afterimageTimer = 0;

  // Multi-lock state
  private lockQueue: EnemyEntity[] = [];
  private lockAccum = 0;

  // Mission progression
  private enemies: EnemyEntity[] = [];
  private projectiles: ProjectileEntity[] = [];
  private particles: ParticleEntity[] = [];
  private beacons: BeaconEntity[] = [];
  private escortMesh: THREE.Group | null = null;
  private escortPos = new THREE.Vector3(0, 82, 40);
  private escortHp = 0;
  private escortMaxHp = 0;

  private waveIndex = 0;
  private halfBeaconsTriggered = false;
  private missionTime = 0;
  private killCount = 0;
  private combatEnded = false;
  private nextEntityId = 1;

  // Shared pixel particle materials & geometries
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
    this.callbacks = callbacks;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.setPixelRatio(1);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(64, 16 / 9, 0.5, 1300);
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

  public setPixelQuality(q: PixelQuality): void {
    this.pixelQuality = q;
    this.resize();
  }

  public setPaused(p: boolean): void {
    this.paused = p;
    if (this.mode === 'combat') {
      this.input.setActive(!p);
    }
  }

  public getCameraMode(): CameraMode {
    return this.cameraMode;
  }

  public toggleCameraMode(): CameraMode {
    this.cameraMode = this.cameraMode === 'tps' ? 'cockpit' : 'tps';
    audio.playUiClick(false);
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

    // Strictly enforce crisp low-res pixel grid for 100% pixel art & mobile 60fps
    const targetShortEdge = this.pixelQuality === 'chunky' ? 176 : this.pixelQuality === 'crisp' ? 270 : 216;
    if (aspect >= 1) {
      this.pixelH = targetShortEdge;
      this.pixelW = Math.round(targetShortEdge * aspect);
    } else {
      // Portrait mobile screen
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
    this.enemies = [];
    this.projectiles = [];
    this.particles = [];
    this.beacons = [];
    this.escortMesh = null;
    this.lockQueue = [];
  }

  /**
   * Title screen: live flying pixel Valkyrie hovering dramatically above the Cloud Sea!
   */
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

  /**
   * Hangar turntable mode: interactive rotatable 3D pixel mech inside the Hangar Bay.
   */
  public enterHangarMode(loadout: MechLoadout): void {
    this.currentLoadout = loadout;
    this.mode = 'hangar';
    this.paused = false;
    this.input.setActive(false);
    this.hudRenderer.clear();
    this.clearScene();

    this.hangarStage = buildHangarStage(this.scene);
    this.previewRig = buildValkyrieMech(loadoutToStyleSpec(loadout));
    this.previewRig.root.position.set(0, -0.5, 0);
    this.hangarStage.platform.add(this.previewRig.root);
    this.previewAutoSpin = true;
    audio.setBgmMode('hangar');
  }

  public updateHangarMech(loadout: MechLoadout): void {
    this.currentLoadout = loadout;
    if (this.mode === 'hangar' && this.hangarStage) {
      if (this.previewRig) this.hangarStage.platform.remove(this.previewRig.root);
      this.previewRig = buildValkyrieMech(loadoutToStyleSpec(loadout));
      this.previewRig.root.position.set(0, -0.5, 0);
      this.hangarStage.platform.add(this.previewRig.root);
    } else if (this.mode === 'title') {
      if (this.previewRig) this.scene.remove(this.previewRig.root);
      this.previewRig = buildValkyrieMech(loadoutToStyleSpec(loadout));
      this.previewRig.root.position.set(0, 72, 0);
      this.scene.add(this.previewRig.root);
    }
  }

  /**
   * Launches an active Campaign or Arena 1v1 combat sortie.
   */
  public startMission(mission: MissionDefinition, loadout: MechLoadout): void {
    this.currentLoadout = loadout;
    this.activeMission = mission;
    this.mode = 'combat';
    this.paused = false;
    this.combatEnded = false;
    this.clearScene();

    this.playerStats = computeMechStats(loadout);
    this.playerAp = this.playerStats.maxAp;
    this.playerEn = this.playerStats.maxEn;
    this.playerPos.set(0, 78, 95);
    this.playerVel.set(0, 0, 0);
    this.playerYaw = 0;
    this.playerPitch = -0.05;
    this.visualRoll = 0;
    this.primaryCooldown = 0;
    this.missileCooldown = 0;
    this.meleeCooldown = 0;
    this.meleeSlashTimer = 0;
    this.quickBoostTimer = 0;
    this.invulnTimer = 1.0;
    this.damageFlash = 0;
    this.hitMarkerTimer = 0;
    this.recoilBloom = 0;
    this.waveIndex = 0;
    this.halfBeaconsTriggered = false;
    this.missionTime = 0;
    this.killCount = 0;

    // Build 3D Pixel World
    this.world = buildPixelWorld(this.scene, mission.sky, mission.mode === 'arena');

    // Build Player Valkyrie-Frame
    this.playerRig = buildValkyrieMech(loadoutToStyleSpec(loadout));
    this.playerRig.root.position.copy(this.playerPos);
    this.scene.add(this.playerRig.root);

    // Optional Recon Beacons
    if (mission.objectiveType === 'recon' && mission.beaconCount) {
      const spots = [
        new THREE.Vector3(-120, 66, -80),
        new THREE.Vector3(125, 88, -110),
        new THREE.Vector3(-145, 92, 110),
        new THREE.Vector3(135, 72, 125),
      ];
      for (let i = 0; i < mission.beaconCount; i++) {
        const bMesh = buildRelayBeacon();
        const pos = spots[i % spots.length].clone();
        bMesh.position.copy(pos);
        this.scene.add(bMesh);
        this.beacons.push({ id: `beacon_${i}`, mesh: bMesh, pos, scanned: false, progress: 0 });
      }
    }

    // Optional Friendly Escort Carrier HERON-2
    if (mission.objectiveType === 'escort' && mission.escortHp) {
      this.escortMesh = buildEscortCarrier();
      this.escortPos.set(0, 82, 45);
      this.escortMesh.position.copy(this.escortPos);
      this.scene.add(this.escortMesh);
      this.escortHp = mission.escortHp;
      this.escortMaxHp = mission.escortHp;
    }

    // Spawn initial wave
    this.spawnWave(0);

    // Queue intro radio dialogue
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

  private spawnEnemy(type: EnemyArchetype, pos: THREE.Vector3, rivalId?: string, customName?: string): void {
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
      name = rival.callsign;
    } else {
      mesh = buildEnemyMesh(type);
      if (type === 'drone') {
        maxHp = 115;
        radius = 3.8;
        name = 'ARCHON DRONE';
      } else if (type === 'interceptor') {
        maxHp = 185;
        radius = 4.4;
        name = 'INTERCEPTOR';
      } else if (type === 'corvette') {
        maxHp = 640;
        radius = 8.5;
        name = 'MISSILE CORVETTE';
      } else if (type === 'turret') {
        maxHp = 520;
        radius = 6.5;
        name = 'ORBITAL TURRET';
      } else if (type === 'boss_archon') {
        maxHp = 3200;
        radius = 11.5;
        name = customName ?? 'OMEGA ARCHON';
      }
    }

    mesh.position.copy(pos);
    this.scene.add(mesh);

    this.enemies.push({
      id,
      name,
      type,
      mesh,
      rig,
      rival,
      pos: pos.clone(),
      vel: new THREE.Vector3(),
      hp: maxHp,
      maxHp,
      radius,
      fireCooldown: 1.0 + Math.random() * 1.4,
      missileCooldown: 3.0 + Math.random() * 2.5,
      dashCooldown: 2.2 + Math.random() * 2.0,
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
    } else if (this.mode === 'combat') {
      this.updateCombat(dt);
    }

    this.renderer.render(this.scene, this.camera);
  };

  private updateTitleScene(dt: number, tSec: number): void {
    if (this.previewRig) {
      this.previewRig.root.position.y = 72 + Math.sin(tSec * 1.8) * 1.6;
      this.previewRig.root.rotation.y = Math.PI * 0.8 + Math.sin(tSec * 0.4) * 0.25;
      this.previewRig.body.rotation.x = -0.18;
      this.previewRig.body.rotation.z = Math.sin(tSec * 0.9) * 0.1;
      for (const flame of this.previewRig.thrusterFlames) {
        const pulse = 1.1 + Math.sin(tSec * 28) * 0.3;
        flame.scale.set(1, pulse * 1.4, 1);
      }
    }
    this.world?.update(dt * 2.4, new THREE.Vector3(0, 72, 0));

    // Dramatic sweeping camera around the hovering Valkyrie
    const camAngle = Math.sin(tSec * 0.22) * 0.45 + 0.35;
    this.camera.position.set(Math.sin(camAngle) * 13.5, 75.5 + Math.cos(tSec * 0.5) * 1.2, Math.cos(camAngle) * 13.5);
    this.camera.lookAt(-2.5, 72.5, 0);
  }

  private updateHangarScene(dt: number, tSec: number): void {
    if (this.hangarStage && this.previewRig) {
      if (this.previewAutoSpin) {
        this.previewYaw += dt * 0.38;
      }
      this.hangarStage.platform.rotation.y = this.previewYaw;
      this.previewRig.root.position.y = -0.5 + Math.sin(tSec * 2.1) * 0.14;
      for (const flame of this.previewRig.thrusterFlames) {
        flame.scale.set(0.6, 0.5 + Math.sin(tSec * 20) * 0.15, 0.6);
      }
    }
    // Offset camera slightly left on desktop so mech stands cleanly beside the Hangar panel
    const isWide = this.pixelW / this.pixelH > 1.25;
    this.camera.position.set(isWide ? -3.4 : 0, 1.3, isWide ? 11.2 : 12.8);
    this.camera.lookAt(isWide ? -2.2 : 0, 0.2, 0);
  }

  private updateCombat(dt: number): void {
    const inp = this.input.poll(dt);

    if (inp.pausePressed && !this.combatEnded) {
      this.callbacks.onPauseToggle();
      return;
    }

    if (this.paused) return;

    if (inp.cameraTogglePressed) {
      this.toggleCameraMode();
    }

    this.missionTime += dt;
    this.primaryCooldown = Math.max(0, this.primaryCooldown - dt);
    this.missileCooldown = Math.max(0, this.missileCooldown - dt);
    this.meleeCooldown = Math.max(0, this.meleeCooldown - dt);
    this.meleeSlashTimer = Math.max(0, this.meleeSlashTimer - dt);
    this.quickBoostTimer = Math.max(0, this.quickBoostTimer - dt);
    this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    this.damageFlash = Math.max(0, this.damageFlash - dt * 2.6);
    this.hitMarkerTimer = Math.max(0, this.hitMarkerTimer - dt);
    this.recoilBloom = Math.max(0, this.recoilBloom - dt * 5.0);

    // 1. Camera Look & Steering
    this.playerYaw -= inp.lookDeltaX;
    this.playerPitch = Math.max(-1.15, Math.min(1.15, this.playerPitch - inp.lookDeltaY));

    const forward = new THREE.Vector3(
      -Math.sin(this.playerYaw) * Math.cos(this.playerPitch),
      Math.sin(this.playerPitch),
      -Math.cos(this.playerYaw) * Math.cos(this.playerPitch)
    ).normalize();
    const flatForward = new THREE.Vector3(-Math.sin(this.playerYaw), 0, -Math.cos(this.playerYaw)).normalize();
    const right = new THREE.Vector3(Math.cos(this.playerYaw), 0, -Math.sin(this.playerYaw)).normalize();

    // 2. High-Speed Flight, Boost & Quick-Boost Dodge
    const wantsMove = Math.abs(inp.moveX) > 0.05 || Math.abs(inp.moveZ) > 0.05 || Math.abs(inp.moveY) > 0.05;
    const isBoosting = inp.boostHold && this.playerEn > 4 && (wantsMove || true);

    if (inp.quickBoostPressed && this.playerEn >= this.playerStats.quickBoostCost && this.quickBoostTimer <= 0.05) {
      this.playerEn -= this.playerStats.quickBoostCost;
      this.quickBoostTimer = 0.24;
      this.invulnTimer = 0.34;
      this.quickBoostDir.set(0, 0, 0);
      this.quickBoostDir.addScaledVector(flatForward, inp.moveZ);
      this.quickBoostDir.addScaledVector(right, inp.moveX);
      this.quickBoostDir.y += inp.moveY * 0.65;
      if (this.quickBoostDir.lengthSq() < 0.04) {
        this.quickBoostDir.copy(forward);
      }
      this.quickBoostDir.normalize();
      audio.playQuickBoost();
      this.spawnParticle('ring', this.playerPos.clone(), new THREE.Vector3(), 0.28, 1.5, 6.8, this.currentLoadout.colors.energy);
    }

    // Melee Dash Slash (homing lunge!)
    if (inp.meleePressed && this.meleeCooldown <= 0 && !this.combatEnded) {
      this.performMeleeDash(forward);
    }

    let desiredVel = new THREE.Vector3();
    if (this.quickBoostTimer > 0) {
      desiredVel.copy(this.quickBoostDir).multiplyScalar(this.playerStats.quickBoostSpeed);
      this.afterimageTimer -= dt;
      if (this.afterimageTimer <= 0) {
        this.afterimageTimer = 0.045;
        this.spawnParticle('spark', this.playerPos.clone(), new THREE.Vector3(), 0.22, 3.8, 0.5, this.currentLoadout.colors.energy);
      }
    } else {
      const targetSpeed = isBoosting ? this.playerStats.boostSpeed : this.playerStats.cruiseSpeed;
      if (isBoosting) {
        this.playerEn = Math.max(0, this.playerEn - 22 * dt);
        if (!wantsMove) {
          // Pure forward boost when holding Shift with no WASD
          desiredVel.copy(forward).multiplyScalar(targetSpeed);
        }
      } else {
        this.playerEn = Math.min(this.playerStats.maxEn, this.playerEn + this.playerStats.enRegen * dt);
      }

      if (wantsMove) {
        const moveVec = new THREE.Vector3();
        moveVec.addScaledVector(forward, inp.moveZ);
        moveVec.addScaledVector(right, inp.moveX);
        moveVec.y += inp.moveY * 0.9;
        if (moveVec.lengthSq() > 0.001) moveVec.normalize();
        desiredVel.copy(moveVec).multiplyScalar(targetSpeed);
      }
    }

    const accel = this.quickBoostTimer > 0 ? 18 : 7.5;
    this.playerVel.lerp(desiredVel, Math.min(1, accel * dt));
    this.playerPos.addScaledVector(this.playerVel, dt);

    // Soft altitude & arena boundaries
    const arenaLimit = this.activeMission?.mode === 'arena' ? 235 : 410;
    this.playerPos.y = Math.max(8, Math.min(265, this.playerPos.y));
    const horizDist = Math.hypot(this.playerPos.x, this.playerPos.z);
    if (horizDist > arenaLimit) {
      const pull = arenaLimit / horizDist;
      this.playerPos.x *= pull;
      this.playerPos.z *= pull;
    }

    // Simple cylinder push-out from megastructure spires
    if (this.world) {
      for (const c of this.world.colliders) {
        if (this.playerPos.y < c.topY) {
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

    // Update Player Mech Rig pose & thruster animations
    if (this.playerRig) {
      this.playerRig.root.position.copy(this.playerPos);
      this.playerRig.root.rotation.set(0, this.playerYaw, 0);

      const targetRoll = -inp.moveX * 0.32;
      this.visualRoll += (targetRoll - this.visualRoll) * Math.min(1, 9 * dt);
      this.playerRig.body.rotation.z = this.visualRoll;
      this.playerRig.body.rotation.x = this.playerPitch * 0.45 - (isBoosting ? 0.22 : 0.04);

      const flameScale = this.quickBoostTimer > 0 ? 2.8 : isBoosting ? 1.85 : 0.75 + Math.sin(this.missionTime * 25) * 0.15;
      for (const flame of this.playerRig.thrusterFlames) {
        flame.scale.set(isBoosting ? 1.2 : 0.9, flameScale, isBoosting ? 1.2 : 0.9);
      }

      // Melee blade visual slash sweep
      this.playerRig.meleeBlade.visible = this.meleeSlashTimer > 0;
      if (this.meleeSlashTimer > 0) {
        const p = 1 - this.meleeSlashTimer / 0.28;
        this.playerRig.leftArm.rotation.x = -1.6 + p * 2.4;
        this.playerRig.leftArm.rotation.y = -0.8 + p * 1.6;
      } else {
        this.playerRig.leftArm.rotation.set(0, 0, 0);
      }

      // Hide player mesh in Cockpit View so canopy doesn't clip
      this.playerRig.root.visible = this.cameraMode === 'tps';
    }

    // 3. Camera Placement (TPS Dynamic Chase vs Cockpit View)
    const targetFov = this.quickBoostTimer > 0 ? 78 : isBoosting ? 71 : 64;
    this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, 8 * dt);
    this.camera.updateProjectionMatrix();

    if (this.cameraMode === 'cockpit') {
      const shake = this.damageFlash > 0.1 ? (Math.random() - 0.5) * 0.45 : 0;
      this.camera.position.set(
        this.playerPos.x + shake,
        this.playerPos.y + 1.9 + shake,
        this.playerPos.z
      );
      const lookTarget = this.camera.position.clone().addScaledVector(forward, 100);
      this.camera.lookAt(lookTarget);
      this.camera.rotation.z += this.visualRoll * 0.35;
    } else {
      // TPS chase camera slightly offset up & right like Armored Core / Omega Phenex
      const camBack = this.quickBoostTimer > 0 ? 15.8 : 13.5;
      const camPos = this.playerPos
        .clone()
        .addScaledVector(forward, -camBack)
        .addScaledVector(right, 2.2);
      camPos.y += 4.3;
      this.camera.position.lerp(camPos, Math.min(1, 16 * dt));
      const aimFocus = this.playerPos.clone().addScaledVector(forward, 110);
      this.camera.lookAt(aimFocus);
    }

    // 4. Weapons: Primary Auto-Assist Fire & Multi-Lock Missile Barrage
    if (!this.combatEnded) {
      if (inp.firePrimary && this.primaryCooldown <= 0) {
        this.firePrimaryWeapon(forward);
      }

      // Multi-lock sweep while holding missile key/button
      if (inp.missileHold && this.missileCooldown <= 0) {
        this.updateMultiLock(dt);
      }
      if (inp.missileReleased) {
        if (this.lockQueue.length > 0 && this.missileCooldown <= 0) {
          this.fireMissileBarrage();
        } else if (this.missileCooldown <= 0 && this.enemies.length > 0) {
          // Quick-tap convenience: lock nearest front target & launch 2 missiles immediately!
          const nearest = this.findBestTargetInCone(0.42);
          if (nearest) {
            this.lockQueue = [nearest, nearest];
            this.fireMissileBarrage();
          }
        }
        this.lockQueue = [];
        this.lockAccum = 0;
      }
    }

    // 5. Update World, Escort, Beacons, Enemies, Projectiles, Particles
    this.world?.update(dt, this.playerPos);
    this.updateEscortAndBeacons(dt);
    this.updateEnemies(dt);
    this.updateProjectiles(dt);
    this.updateParticles(dt);
    this.checkMissionFlow();

    // 6. Render Crisp 2D Pixel HUD
    this.renderHud(forward, isBoosting);
  }

  private findBestTargetInCone(maxScreenRadius: number): EnemyEntity | null {
    let best: EnemyEntity | null = null;
    let bestScore = Infinity;
    const tmp = new THREE.Vector3();

    for (const e of this.enemies) {
      tmp.copy(e.pos).project(this.camera);
      if (tmp.z > 1) continue; // behind camera
      const distScreen = Math.hypot(tmp.x, tmp.y);
      if (distScreen <= maxScreenRadius) {
        const worldDist = e.pos.distanceTo(this.playerPos);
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
    this.recoilBloom = Math.min(1, this.recoilBloom + 0.35);

    const origin = new THREE.Vector3();
    if (this.playerRig && this.cameraMode === 'tps') {
      this.playerRig.muzzlePoint.getWorldPosition(origin);
    } else {
      origin.copy(this.playerPos).addScaledVector(forward, 3.2);
      origin.y += 1.0;
    }

    // Generous smart aim-lead toward target inside reticle cone (makes high-speed PC & Mobile feel crisp!)
    const aimTarget = this.findBestTargetInCone(0.24);
    let dir = forward.clone();
    if (aimTarget) {
      const dist = aimTarget.pos.distanceTo(origin);
      const tFlight = dist / st.projectileSpeed;
      const leadPos = aimTarget.pos.clone().addScaledVector(aimTarget.vel, tFlight * 0.65);
      dir.copy(leadPos).sub(origin).normalize();
    }

    // Apply tiny weapon spread
    const sp = st.spread ?? 0.01;
    dir.x += (Math.random() - 0.5) * sp;
    dir.y += (Math.random() - 0.5) * sp;
    dir.z += (Math.random() - 0.5) * sp;
    dir.normalize();

    const mat = new THREE.MeshBasicMaterial({ color: st.color ?? '#ffd24c' });
    const geo = st.kind === 'rail' ? new THREE.BoxGeometry(0.45, 0.45, 9.0) : st.kind === 'plasma' ? this.heavyBulletGeo : this.bulletGeo;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(origin);
    mesh.lookAt(origin.clone().add(dir));
    this.scene.add(mesh);

    this.projectiles.push({
      mesh,
      pos: origin,
      vel: dir.multiplyScalar(st.projectileSpeed),
      fromPlayer: true,
      isMissile: false,
      damage: st.damage * this.playerStats.primaryDamageMult,
      life: (st.range ?? 400) / st.projectileSpeed,
      smokeTimer: 0,
      speed: st.projectileSpeed,
      turnRate: 0,
    });

    audio.playShot(st.kind === 'gatling' || st.kind === 'plasma' || st.kind === 'rail' ? st.kind : 'rifle');
  }

  private updateMultiLock(dt: number): void {
    // Purge dead enemies from lock queue
    this.lockQueue = this.lockQueue.filter((e) => e.hp > 0);
    if (this.lockQueue.length >= this.playerStats.maxLocks) return;

    this.lockAccum += dt;
    if (this.lockAccum < this.playerStats.lockInterval) return;

    const tmp = new THREE.Vector3();
    const candidates: Array<{ enemy: EnemyEntity; dist: number; count: number }> = [];
    for (const e of this.enemies) {
      tmp.copy(e.pos).project(this.camera);
      if (tmp.z > 1) continue;
      const screenR = Math.hypot(tmp.x, tmp.y);
      if (screenR <= 0.44) {
        const already = this.lockQueue.filter((q) => q === e).length;
        candidates.push({ enemy: e, dist: screenR, count: already });
      }
    }

    if (candidates.length === 0) return;
    // Spread locks across multiple targets first, then stack onto remaining targets (classic Itano Circus feel!)
    candidates.sort((a, b) => a.count - b.count || a.dist - b.dist);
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

      // Dramatic outward & upward arcing launch vector (Itano Circus!)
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

  private performMeleeDash(forward: THREE.Vector3): void {
    const blade = getPartById(this.currentLoadout.melee);
    const st = blade.weaponStats!;
    this.meleeCooldown = st.fireRate;
    this.meleeSlashTimer = 0.28;
    this.invulnTimer = 0.3;

    // Homing lunge toward nearest enemy within 85m in front
    let lungeTarget: EnemyEntity | null = null;
    let bestD = 88;
    for (const e of this.enemies) {
      const d = e.pos.distanceTo(this.playerPos);
      if (d < bestD) {
        bestD = d;
        lungeTarget = e;
      }
    }

    const lungeDir = lungeTarget ? lungeTarget.pos.clone().sub(this.playerPos).normalize() : forward.clone();
    this.quickBoostTimer = 0.22;
    this.quickBoostDir.copy(lungeDir);
    this.playerVel.copy(lungeDir).multiplyScalar(195);

    audio.playMeleeSlash();
    const slashPos = this.playerPos.clone().addScaledVector(lungeDir, 8);
    this.spawnParticle('ring', slashPos, new THREE.Vector3(), 0.28, 3.0, 14.0, st.color ?? '#3ef0d0');

    // Immediate cleave damage check around lunge path
    const cleaveRange = (st.range ?? 52) * 0.65;
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.pos.distanceTo(this.playerPos) <= cleaveRange + e.radius) {
        this.damageEnemy(e, st.damage * this.playerStats.meleeDamageMult, true);
      }
    }
  }

  private updateEscortAndBeacons(dt: number): void {
    // Recon Beacons scanning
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

    // Escort Carrier HERON-2 slow cruise + generous auto-repair (low-stress escort design!)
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

      const targetPos =
        this.escortMesh && this.escortHp > 0 && Math.random() < 0.004 && e.type !== 'rival'
          ? this.escortPos
          : this.playerPos;
      const toTarget = targetPos.clone().sub(e.pos);
      const dist = Math.max(0.01, toTarget.length());
      const dirToTarget = toTarget.clone().divideScalar(dist);

      // Boss Phase 2 Overdrive check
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

      // Rival low-HP radio quote
      if (e.rival && !e.lowHpSpoken && e.hp < e.maxHp * 0.45) {
        e.lowHpSpoken = true;
        this.callbacks.onRadio({
          speaker: e.rival.callsign,
          portrait: e.rival.portrait,
          text: e.rival.lowHpQuote,
          duration: 4.5,
        });
      }

      // AI Movement by archetype
      if (e.type === 'turret') {
        e.mesh.lookAt(this.playerPos);
      } else {
        const right = new THREE.Vector3(-dirToTarget.z, 0, dirToTarget.x).normalize();
        const desired = new THREE.Vector3();

        if (e.type === 'drone') {
          const idealDist = 72;
          desired.addScaledVector(dirToTarget, dist > idealDist ? 36 : -14);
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

        e.vel.lerp(desired, Math.min(1, 3.5 * dt));
        e.pos.addScaledVector(e.vel, dt);
        e.pos.y = Math.max(18, Math.min(240, e.pos.y));
        e.mesh.position.copy(e.pos);
        e.mesh.lookAt(this.playerPos);
      }

      // Enemy Firing (Bright, well-telegraphed, dodgeable projectiles like Omega Phenex!)
      e.fireCooldown -= dt;
      if (e.fireCooldown <= 0 && dist < 340) {
        this.fireEnemyShot(e, dirToTarget);
      }

      // Enemy Missile Barrages (Corvette / Rival / Boss)
      if (e.type === 'corvette' || e.type === 'rival' || e.type === 'boss_archon') {
        e.missileCooldown -= dt;
        if (e.missileCooldown <= 0 && dist < 350) {
          this.fireEnemyMissiles(e);
        }
      }
    }
  }

  private fireEnemyShot(e: EnemyEntity, dir: THREE.Vector3): void {
    const isBoss = e.type === 'boss_archon';
    const isRival = e.type === 'rival';
    e.fireCooldown = isBoss ? (e.phase2Triggered ? 0.55 : 0.85) : isRival ? 0.72 : e.type === 'turret' ? 1.25 : 1.75 + Math.random() * 0.7;

    const shotCount = isBoss ? (e.phase2Triggered ? 3 : 2) : 1;
    const speed = isBoss ? 128 : isRival ? 122 : 96; // Intentionally readable & dodgeable!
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
    const count = e.type === 'boss_archon' ? (e.phase2Triggered ? 6 : 4) : e.rival ? Math.min(4, Math.ceil(e.rival.missileCount / 2)) : 3;
    e.missileCooldown = e.type === 'boss_archon' ? (e.phase2Triggered ? 4.2 : 5.8) : 5.2 + Math.random() * 2.0;

    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: '#ff3b4e' });
      const mesh = new THREE.Mesh(this.missileGeo, mat);
      mesh.position.copy(e.pos);
      this.scene.add(mesh);

      const spread = new THREE.Vector3((Math.random() - 0.5) * 1.4, 0.75 + Math.random() * 0.5, (Math.random() - 0.5) * 1.4).normalize();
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
        turnRate: 2.3, // Dodgeable with Quick-Boost!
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

      // Homing curve for missiles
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

        // Pixel smoke plume trail!
        p.smokeTimer -= dt;
        if (p.smokeTimer <= 0) {
          p.smokeTimer = 0.045;
          this.spawnParticle('smoke', p.pos.clone(), new THREE.Vector3(0, 1.5, 0), 0.34, 1.4, 3.2);
        }
      }

      p.pos.addScaledVector(p.vel, dt);
      p.mesh.position.copy(p.pos);
      p.mesh.lookAt(p.pos.clone().add(p.vel));

      // Hit Detection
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
        // Check hit on player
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

  private damageEnemy(e: EnemyEntity, amount: number, heavy: boolean): void {
    e.hp -= amount;
    this.hitMarkerTimer = 0.14;
    this.spawnParticle(heavy ? 'explosion' : 'spark', e.pos.clone(), new THREE.Vector3(), heavy ? 0.35 : 0.18, 2.5, heavy ? 8.5 : 4.2);

    if (e.hp <= 0) {
      this.killCount++;
      const isBig = e.type === 'boss_archon' || e.type === 'corvette' || e.type === 'rival';
      audio.playExplosion(isBig);
      this.spawnParticle('explosion', e.pos.clone(), new THREE.Vector3(), 0.55, 4, isBig ? 24 : 13);
      this.spawnParticle('ring', e.pos.clone(), new THREE.Vector3(), 0.45, 3, isBig ? 26 : 12, '#ff9d2e');
      for (let k = 0; k < (isBig ? 6 : 3); k++) {
        const v = new THREE.Vector3((Math.random() - 0.5) * 35, (Math.random() - 0.5) * 35, (Math.random() - 0.5) * 35);
        this.spawnParticle('smoke', e.pos.clone(), v, 0.7, 2.5, 8);
      }
      this.scene.remove(e.mesh);
      const idx = this.enemies.indexOf(e);
      if (idx >= 0) this.enemies.splice(idx, 1);
    } else {
      audio.playHit(heavy);
    }
  }

  private damagePlayer(amount: number): void {
    this.playerAp = Math.max(0, this.playerAp - amount);
    this.damageFlash = 1.0;
    audio.playDamageAlert();
    if (this.playerAp <= 0 && !this.combatEnded) {
      this.finishCombat(false);
    }
  }

  private checkMissionFlow(): void {
    if (!this.activeMission || this.combatEnded) return;

    // Escort failure check
    if (this.escortMesh && this.escortHp <= 0) {
      this.finishCombat(false);
      return;
    }

    // Trigger next wave when current wave cleared
    if (this.enemies.length === 0) {
      const nextWaveIdx = this.waveIndex + 1;
      const nextWave = this.activeMission.waves[nextWaveIdx];
      if (nextWave && nextWave.trigger === 'clear_prev') {
        this.spawnWave(nextWaveIdx);
        return;
      }

      // Victory condition check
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
      const timeBonus = this.missionTime <= this.activeMission.parTimeSec ? 2 : this.missionTime <= this.activeMission.parTimeSec * 1.35 ? 1 : 0;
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

    for (const e of this.enemies) {
      proj.copy(e.pos).project(this.camera);
      const isBoss = e.type === 'boss_archon' || e.type === 'rival';
      if (isBoss) {
        bossName = e.name;
        bossHpRatio = Math.max(0, e.hp / e.maxHp);
      }
      const locks = this.lockQueue.filter((q) => q === e).length;
      targets.push({
        id: e.id,
        label: e.name,
        screenX: proj.x * 0.5 + 0.5,
        screenY: -proj.y * 0.5 + 0.5,
        inFront: proj.z < 1,
        distance: e.pos.distanceTo(this.playerPos),
        hpRatio: Math.max(0, e.hp / e.maxHp),
        lockCount: locks,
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
        label: 'BEACON',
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

    const bladePart = getPartById(this.currentLoadout.melee);
    const bladeCd = bladePart.weaponStats?.fireRate ?? 1.5;

    const snap: HudSnapshot = {
      cameraMode: this.cameraMode,
      ap: this.playerAp,
      maxAp: this.playerStats.maxAp,
      en: this.playerEn,
      maxEn: this.playerStats.maxEn,
      speed: this.playerVel.length(),
      altitude: this.playerPos.y,
      headingRad: this.playerYaw,
      pitchRad: this.playerPitch,
      rollRad: this.visualRoll,
      boosting: isBoosting,
      quickBoosting: this.quickBoostTimer > 0,
      damageFlash: this.damageFlash,
      hitMarkerTimer: this.hitMarkerTimer,
      recoilBloom: this.recoilBloom,
      missileReadyRatio: 1 - Math.min(1, this.missileCooldown / Math.max(0.1, this.playerStats.missileReload)),
      meleeReadyRatio: 1 - Math.min(1, this.meleeCooldown / Math.max(0.1, bladeCd)),
      activeLockCount: this.lockQueue.length,
      maxLocks: this.playerStats.maxLocks,
      missileCharging: this.lockQueue.length > 0 || this.lockAccum > 0,
      objectiveText: '',
      escortHpRatio: this.escortMesh ? this.escortHp / Math.max(1, this.escortMaxHp) : undefined,
      bossName,
      bossHpRatio,
      targets,
      timeSec: this.missionTime,
      kills: this.killCount,
    };

    this.hudRenderer.render(snap);
  }
}
