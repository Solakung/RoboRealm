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
  buildRelayBeacon,
  buildSalvageCrate,
  buildValkyrieMech,
  loadoutToStyleSpec,
  MechRig,
} from './mechBuilder';
import { buildHangarStage, buildOpenWorld, buildPixelWorld, PixelWorld } from './worldBuilder';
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
  homePos: THREE.Vector3;
  leashRadius: number;
  bountyCredits?: number;
  openBossId?: string;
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

export interface EngineCallbacks {
  onRadio: (msg: RadioMessage) => void;
  onCombatEnd: (result: CombatResult) => void;
  onPauseToggle: () => void;
  onOpenWorldDock: () => void;
  onOpenWorldReward: (payload: {
    credits: number;
    crateId?: string;
    relayId?: string;
    bossId?: string;
  }) => void;
  onOpenWorldStatusChange: (status: OpenWorldHudStatus) => void;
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
 * AND Semi-Open World Exploration with full articulated mech walk & flight animations.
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
  private playerPitch = 0;
  private playerGrounded = false;
  private playerFalling = false;
  private landingTimer = 0;
  private divePullupTimer = 0;
  private divePullupDuration = 0.65;
  private divePullupIntensity = 0;
  private camVertLag = 0;
  private prevThrusterZone: 'off' | 'eco' | 'ab' = 'off';
  private playerAp = 1500;
  private playerEn = 150;
  private cameraMode: CameraMode = 'tps';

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
  private cameraShakeTimer = 0;
  private cameraShakeAmp = 0;
  private overdriveCutinTimer = 0;
  private readonly overdriveCutinDuration = 0.85;
  private overdriveBeamFired = false;
  private overdrivePendingDir = new THREE.Vector3(0, 0, -1);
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
    this.enemies = [];
    this.projectiles = [];
    this.particles = [];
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
    this.cameraShakeTimer = 0;
    this.cameraShakeAmp = 0;
    this.overdriveCutinTimer = 0;
    this.overdriveBeamFired = false;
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
    this.playerPitch = -0.04;
    this.playerGrounded = grounded;
    this.primaryCooldown = 0;
    this.missileCooldown = 0;
    this.meleeCooldown = 0;
    this.meleeSlashTimer = 0;
    this.quickBoostTimer = 0;
    this.invulnTimer = 1.0;
    this.damageFlash = 0;
    this.hitMarkerTimer = 0;
    this.recoilBloom = 0;
    this.missionTime = 0;
    this.killCount = 0;
    this.combatEnded = false;

    this.playerRig = buildValkyrieMech(loadoutToStyleSpec(loadout));
    this.playerRig.root.position.copy(this.playerPos);
    this.scene.add(this.playerRig.root);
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
    // NW Sky-Spire Patrol
    this.spawnEnemy('drone', new THREE.Vector3(-340, 175, -260), undefined, 'SPIRE PATROL', 220, 140);
    this.spawnEnemy('drone', new THREE.Vector3(-370, 165, -310), undefined, 'SPIRE PATROL', 220, 140);
    this.spawnEnemy('interceptor', new THREE.Vector3(-450, 210, -370), undefined, 'SPIRE INTERCEPTOR', 240, 220);

    // NE Derelict Arsenal Guard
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

    if (this.paused) {
      audio.updateFlightAudio({ active: false, thrustLevel: 0, diveSpeed: 0, pullupActive: false });
      return;
    }

    if (inp.cameraTogglePressed) {
      this.toggleCameraMode();
    }

    if (this.mode === 'openworld' && inp.dockPressed && this.nearBase) {
      this.callbacks.onOpenWorldDock();
      return;
    }

    // Cinematic Time Dilation: Hitstop freeze -> Overdrive Cut-in slow-mo -> Finisher slow-mo
    const rawDt = dt;
    let timeScale = 1.0;
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - rawDt);
      timeScale = 0.04;
    } else if (this.overdriveCutinTimer > 0) {
      this.overdriveCutinTimer = Math.max(0, this.overdriveCutinTimer - rawDt);
      const cutProg = 1 - this.overdriveCutinTimer / this.overdriveCutinDuration;
      timeScale = cutProg < 0.68 ? 0.14 : 0.72;
      if (!this.overdriveBeamFired && cutProg >= 0.68) {
        this.overdriveBeamFired = true;
        this.releaseOverdriveVolley();
      }
      // Ambient energy sparks gathering around mech during cut-in
      if (cutProg < 0.68 && Math.random() < 0.55) {
        const energyCol = this.currentLoadout.colors.energy;
        const off = new THREE.Vector3((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 14);
        this.spawnParticle('spark', this.playerPos.clone().add(off), off.clone().multiplyScalar(-2.4), 0.22, 1.4, 0.2, energyCol);
      }
    } else if (this.slowMoTimer > 0) {
      this.slowMoTimer = Math.max(0, this.slowMoTimer - rawDt);
      timeScale = 0.28;
    }

    dt = rawDt * timeScale;
    this.cameraShakeTimer = Math.max(0, this.cameraShakeTimer - rawDt);
    this.meleeComboWindow = Math.max(0, this.meleeComboWindow - rawDt);

    this.missionTime += dt;
    this.primaryCooldown = Math.max(0, this.primaryCooldown - dt);
    this.missileCooldown = Math.max(0, this.missileCooldown - dt);
    this.meleeCooldown = Math.max(0, this.meleeCooldown - rawDt);
    this.overdriveCooldown = Math.max(0, this.overdriveCooldown - dt);
    this.meleeSlashTimer = Math.max(0, this.meleeSlashTimer - dt);
    this.landingTimer = Math.max(0, this.landingTimer - dt);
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

    const forward = new THREE.Vector3(
      -Math.sin(this.playerYaw) * Math.cos(this.playerPitch),
      Math.sin(this.playerPitch),
      -Math.cos(this.playerYaw) * Math.cos(this.playerPitch)
    ).normalize();
    const flatForward = new THREE.Vector3(-Math.sin(this.playerYaw), 0, -Math.cos(this.playerYaw)).normalize();
    const right = new THREE.Vector3(Math.cos(this.playerYaw), 0, -Math.sin(this.playerYaw)).normalize();

    // 2. Walkable Deck, Gravity Free-Fall, Eco vs Afterburner Detent & Fighter-Jet Pull-Up Physics!
    const AFTERBURNER_GATE = 0.65;
    const wantsHoriz = Math.abs(inp.moveX) > 0.05 || Math.abs(inp.moveZ) > 0.05;
    const wantsMove = wantsHoriz || Math.abs(inp.moveY) > 0.05;
    const isBoosting = inp.boostHold && this.playerEn > 4;
    const ecoThrusting = inp.moveY > 0.08 && inp.moveY <= AFTERBURNER_GATE;
    const abClimbThrusting = inp.moveY > AFTERBURNER_GATE && this.playerEn > 2;
    const jumpThrusting = ecoThrusting || abClimbThrusting;
    const afterburnerEngaged = isBoosting || abClimbThrusting || this.quickBoostTimer > 0;
    const thrustersEngaged = afterburnerEngaged || ecoThrusting;

    if (inp.quickBoostPressed && this.playerEn >= this.playerStats.quickBoostCost && this.quickBoostTimer <= 0.05) {
      this.playerEn -= this.playerStats.quickBoostCost;
      this.quickBoostTimer = 0.24;
      this.invulnTimer = 0.34;
      this.playerGrounded = false;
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

    if (inp.meleePressed && this.meleeCooldown <= 0 && !this.combatEnded) {
      this.performMeleeDash(forward);
    }

    if (inp.overdrivePressed && this.overdriveCooldown <= 0 && this.playerEn >= 30 && !this.combatEnded) {
      this.performOverdriveBurst(forward);
    }

    // Take off cleanly if jumping/ascending or boosting while grounded
    if (this.playerGrounded && (jumpThrusting || isBoosting)) {
      this.playerGrounded = false;
      this.landingTimer = 0;
    }

    // Metallic Thruster Gate Ignition Sound (ECO servo-hiss vs AB! afterburner clack+boom!)
    const curThrusterZone: 'off' | 'eco' | 'ab' =
      isBoosting || abClimbThrusting ? 'ab' : ecoThrusting ? 'eco' : 'off';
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

      // Retro-fire shockwave from foot thrusters + high-G wingtip vapor ring!
      const energyCol = this.currentLoadout.colors.energy;
      const footOrigin = this.playerPos.clone().add(new THREE.Vector3(0, -3.0, 0));
      this.spawnParticle('ring', footOrigin, new THREE.Vector3(0, -14, 0), 0.36, 2.2, 13.0, energyCol);
      this.spawnParticle('ring', this.playerPos.clone(), new THREE.Vector3(0, -8, 0), 0.26, 1.5, 8.8, '#ff9d2e');
    }

    // Continuous Turbo Afterburner & Foot-Thruster Exhaust Trails!
    if (afterburnerEngaged || this.divePullupTimer > 0) {
      this.turboTrailTimer -= rawDt;
      if (this.turboTrailTimer <= 0) {
        this.turboTrailTimer = this.quickBoostTimer > 0 ? 0.025 : afterburnerEngaged ? 0.042 : 0.055;
        const energyCol = this.currentLoadout.colors.energy;
        const backDir = this.playerVel.lengthSq() > 4 ? this.playerVel.clone().normalize().negate() : forward.clone().negate();
        const exhaustOrigin = this.divePullupTimer > 0
          ? this.playerPos.clone().add(new THREE.Vector3(0, -2.9, 0))
          : this.playerPos.clone().addScaledVector(backDir, 2.6);
        const jitter = new THREE.Vector3((Math.random() - 0.5) * 1.4, (Math.random() - 0.5) * 1.4, (Math.random() - 0.5) * 1.4);
        const exhaustVel = (this.divePullupTimer > 0 ? new THREE.Vector3(0, -34, 0) : backDir.clone().multiplyScalar(this.quickBoostTimer > 0 ? 55 : 34)).add(jitter.clone().multiplyScalar(8));
        this.spawnParticle(
          'spark',
          exhaustOrigin.clone().add(jitter),
          exhaustVel,
          this.quickBoostTimer > 0 ? 0.24 : 0.18,
          this.quickBoostTimer > 0 ? 2.4 : 1.75,
          0.3,
          Math.random() < 0.38 ? '#ff9d2e' : energyCol
        );
        // Periodic supersonic turbo shock ring / high-G pull-up vapor cone
        if ((afterburnerEngaged || this.divePullupTimer > 0) && Math.random() < 0.44) {
          this.spawnParticle(
            'ring',
            exhaustOrigin,
            backDir.clone().multiplyScalar(14),
            0.24,
            1.1,
            this.quickBoostTimer > 0 ? 6.2 : this.divePullupTimer > 0 ? 5.6 : 4.2,
            this.divePullupTimer > 0 ? '#dce4ed' : Math.random() < 0.4 ? '#ffd23f' : energyCol
          );
        }
      }
    }

    const prevVelY = this.playerVel.y;
    const prevGrounded = this.playerGrounded;
    const desiredVel = new THREE.Vector3();

    if (this.quickBoostTimer > 0) {
      desiredVel.copy(this.quickBoostDir).multiplyScalar(this.playerStats.quickBoostSpeed);
      this.playerVel.lerp(desiredVel, Math.min(1, 18 * dt));
      this.afterimageTimer -= dt;
      if (this.afterimageTimer <= 0) {
        this.afterimageTimer = 0.045;
        this.spawnParticle('spark', this.playerPos.clone(), new THREE.Vector3(), 0.22, 3.8, 0.5, this.currentLoadout.colors.energy);
      }
    } else if (this.playerGrounded) {
      // Crisp bipedal walking on carrier decks, rooftops & sky-bridges!
      this.playerEn = Math.min(this.playerStats.maxEn, this.playerEn + this.playerStats.enRegen * 1.4 * dt);
      if (wantsHoriz) {
        const walkDir = new THREE.Vector3()
          .addScaledVector(flatForward, inp.moveZ)
          .addScaledVector(right, inp.moveX);
        if (walkDir.lengthSq() > 0.001) walkDir.normalize();
        desiredVel.copy(walkDir).multiplyScalar(this.playerStats.cruiseSpeed * 0.55);
      }
      this.playerVel.lerp(desiredVel, Math.min(1, 12 * dt));
    } else if (isBoosting || jumpThrusting) {
      // Active Thruster Flight:
      // - ECO Zone (0.08..0.65): 0 EN drain (+gentle regen), smooth hover & steady foot-thruster climb!
      // - Afterburner Zone (>0.65) or Boost Hold: Drains EN for high-thrust turbo flight!
      // - Fighter-Jet Pull-Up: Arrests downward momentum smoothly while converting dive speed into forward slingshot!
      if (isBoosting) {
        this.playerEn = Math.max(0, this.playerEn - 20 * dt);
      } else if (abClimbThrusting) {
        const abRatio = Math.min(1, (inp.moveY - AFTERBURNER_GATE) / (1 - AFTERBURNER_GATE));
        this.playerEn = Math.max(0, this.playerEn - (10 + abRatio * 9) * dt);
      } else if (ecoThrusting) {
        // Eco hover/climb burns ZERO energy and allows gentle capacitor recharge!
        this.playerEn = Math.min(this.playerStats.maxEn, this.playerEn + this.playerStats.enRegen * 0.28 * dt);
      }

      const targetSpeed = isBoosting
        ? this.playerStats.boostSpeed
        : abClimbThrusting
          ? this.playerStats.boostSpeed * 0.88
          : this.playerStats.cruiseSpeed;

      if (wantsMove) {
        const moveVec = new THREE.Vector3();
        // Add subtle aerodynamic forward climb arc when climbing without stick input so it flies like a jet (not an elevator!)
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
      } else if (isBoosting) {
        desiredVel.copy(forward).multiplyScalar(targetSpeed);
      }

      if (this.divePullupTimer > 0) {
        // FIGHTER-JET HIGH-G PULL-UP PHYSICS:
        // Don't snap vertical velocity instantly! Fight downward inertia with progressive lift + foot retro-thrust,
        // while converting downward dive kinetic energy into a forward horizontal speed slingshot!
        const pullProg = 1 - this.divePullupTimer / Math.max(0.1, this.divePullupDuration);
        const horizBlend = Math.min(1, (4.2 + pullProg * 4.5) * dt);
        const vertArrestRate = isBoosting || abClimbThrusting ? 3.2 + pullProg * 5.8 : 2.2 + pullProg * 4.2;

        // Dive-to-speed energy conversion (slingshot forward along nose direction during pull-up!)
        const slingshotBoost = (1 - pullProg) * this.divePullupIntensity * 38;
        desiredVel.addScaledVector(flatForward, slingshotBoost);

        this.playerVel.x += (desiredVel.x - this.playerVel.x) * horizBlend;
        this.playerVel.z += (desiredVel.z - this.playerVel.z) * horizBlend;
        this.playerVel.y += (desiredVel.y - this.playerVel.y) * Math.min(1, vertArrestRate * dt);
      } else {
        this.playerVel.lerp(desiredVel, Math.min(1, (ecoThrusting && !isBoosting ? 5.6 : 7.8) * dt));
      }
    } else {
      // THRUSTERS OFF -> REAL GRAVITY & FREE-FALL! (Rapid EN regeneration while falling!)
      this.playerEn = Math.min(this.playerStats.maxEn, this.playerEn + this.playerStats.enRegen * 1.15 * dt);

      // Aerodynamic forward glide while diving/falling (fighter-jet glide momentum instead of dead vertical drop!)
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
      this.playerVel.x += (airMove.x - this.playerVel.x) * Math.min(1, 3.6 * dt);
      this.playerVel.z += (airMove.z - this.playerVel.z) * Math.min(1, 3.6 * dt);

      // Smooth mecha gravity acceleration (stronger dive when pressing Ctrl/Down)
      const gravity = inp.moveY < -0.1 ? 66 : 36;
      const terminalFall = inp.moveY < -0.1 ? -82 : -56;
      this.playerVel.y = Math.max(terminalFall, this.playerVel.y - gravity * dt);
    }

    this.playerPos.addScaledVector(this.playerVel, dt);

    // Check Walkable Deck Landing (Aegis-7 Carrier Deck, Spire Rooftops, Sky-Bridges!)
    const footOffset = 4.15;
    let landedOnDeck = false;
    if (this.world && !isBoosting && !jumpThrusting && this.quickBoostTimer <= 0) {
      for (const d of this.world.walkableDecks) {
        if (
          this.playerPos.x >= d.minX &&
          this.playerPos.x <= d.maxX &&
          this.playerPos.z >= d.minZ &&
          this.playerPos.z <= d.maxZ
        ) {
          const targetY = d.topY + footOffset;
          if (this.playerPos.y <= targetY + 2.4 && this.playerPos.y >= d.topY - 3.5) {
            this.playerPos.y = targetY;
            this.playerVel.y = 0;
            landedOnDeck = true;
            break;
          }
        }
      }
    }

    // Soft Cloud Sea lower floor auto-cushion (prevents falling out of world!)
    const worldLimit = this.world?.worldRadius ?? 410;
    const maxAlt = this.mode === 'openworld' ? 320 : 265;
    let hitCloudFloor = false;
    if (this.playerPos.y <= 8) {
      this.playerPos.y = 8;
      if (this.playerVel.y < -12) hitCloudFloor = true;
      this.playerVel.y = Math.max(0, this.playerVel.y);
    } else if (this.playerPos.y > maxAlt) {
      this.playerPos.y = maxAlt;
      this.playerVel.y = Math.min(0, this.playerVel.y);
    }

    // Trigger crisp Landing Crouch + Dust Shockwave + Mechanical Thud on touchdown!
    if ((landedOnDeck && !prevGrounded && prevVelY < -9) || hitCloudFloor) {
      this.landingTimer = prevVelY < -26 ? 0.42 : 0.28;
      audio.playLandingThud(prevVelY < -26);
      const footPos = this.playerPos.clone();
      footPos.y -= 3.8;
      this.spawnParticle('ring', footPos, new THREE.Vector3(), 0.36, 2.5, 11.5, '#dce4ed');
      for (let k = 0; k < 3; k++) {
        this.spawnParticle(
          'smoke',
          footPos.clone(),
          new THREE.Vector3((Math.random() - 0.5) * 18, 3, (Math.random() - 0.5) * 18),
          0.45,
          2.0,
          5.5
        );
      }
    }

    if (landedOnDeck) this.divePullupTimer = 0;
    this.playerGrounded = landedOnDeck;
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

    // 3. Animate Articulated Player Mech Rig (Walk, Fall, Landing Crouch, Boost, Melee!)
    if (this.playerRig) {
      this.playerRig.root.position.copy(this.playerPos);
      this.playerRig.root.rotation.set(0, this.playerYaw, 0);

      const prevStepIdx = Math.floor(this.playerRig.animPhase / Math.PI);
      const speedRatio = this.playerVel.length() / Math.max(1, this.playerStats.boostSpeed);
      animateMechRig(
        this.playerRig,
        {
          mode: 'combat',
          timeSec: this.missionTime,
          grounded: this.playerGrounded,
          falling: this.playerFalling,
          velY: this.playerVel.y,
          landingRatio: Math.min(1, this.landingTimer / 0.34),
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
          overdriveCutinRatio:
            this.overdriveCutinTimer > 0
              ? 1 - this.overdriveCutinTimer / this.overdriveCutinDuration
              : 0,
        },
        this.overdriveCutinTimer > 0 ? rawDt : dt
      );
      if (this.playerGrounded && Math.floor(this.playerRig.animPhase / Math.PI) !== prevStepIdx) {
        audio.playFootstep(Math.floor(this.playerRig.animPhase / Math.PI));
      }

      this.playerRig.root.visible = this.cameraMode === 'tps';
    }

    // Update Continuous Metallic Jet Turbine, Afterburner Rumble & Dive Wind Rush Audio
    const thrustAudioLevel =
      this.quickBoostTimer > 0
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

    // 4. Camera Placement (Genshin Overdrive Cut-in Orbit, Dynamic TPS Chase, & Cockpit View + Shake)
    const inCutin = this.overdriveCutinTimer > 0;
    const cutProg = inCutin ? 1 - this.overdriveCutinTimer / this.overdriveCutinDuration : 0;
    const targetFov = inCutin
      ? cutProg < 0.68
        ? 46
        : 84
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

    if (inCutin && this.cameraMode === 'tps' && cutProg < 0.78) {
      // Dramatic front-3/4 cinematic hero orbit zooming in on the mech!
      const orbitAngle = this.playerYaw + Math.PI + (cutProg - 0.32) * 0.95;
      const orbitDist = cutProg < 0.68 ? 9.8 - cutProg * 2.2 : 11.5;
      const camX = this.playerPos.x - Math.sin(orbitAngle) * orbitDist + shakeX;
      const camZ = this.playerPos.z - Math.cos(orbitAngle) * orbitDist;
      const camY = this.playerPos.y + 1.6 + Math.sin(cutProg * Math.PI) * 0.9 + shakeY;
      this.camera.position.lerp(new THREE.Vector3(camX, camY, camZ), Math.min(1, 14 * rawDt));
      const heroFocus = this.playerPos.clone().add(new THREE.Vector3(0, 1.35, 0));
      this.camera.lookAt(heroFocus);
    } else if (this.cameraMode === 'cockpit') {
      const landDip = Math.min(1, this.landingTimer / 0.34) * -0.75;
      this.camera.position.set(this.playerPos.x + shakeX, this.playerPos.y + 1.9 + landDip + shakeY, this.playerPos.z);
      const lookTarget = this.camera.position.clone().addScaledVector(forward, 100);
      this.camera.lookAt(lookTarget);
      this.camera.rotation.z += -inp.moveX * 0.12;
    } else if (this.meleeSlashTimer > 0) {
      // Starward / GVG Dynamic Side-Angle Melee Camera (changes angle per combo hit!)
      const sideSign = this.meleeComboStep === 1 ? -1 : 1;
      const sideDist = this.meleeComboStep === 2 ? 7.2 : 6.4;
      const backDist = this.meleeComboStep === 2 ? 11.4 : 9.4;
      const camHeight = this.meleeComboStep === 1 ? 1.4 : this.meleeComboStep === 2 ? 4.8 : 2.6;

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
      // Dynamic Jet-Chase Camera Vertical Spring Lag (trails BELOW when rocketing up, ABOVE when diving down!)
      const targetVertLag = this.playerGrounded
        ? 0
        : Math.max(-3.8, Math.min(4.6, -this.playerVel.y * 0.082));
      this.camVertLag += (targetVertLag - this.camVertLag) * Math.min(1, 5.2 * rawDt);

      const speedPullBack = this.divePullupTimer > 0 ? 1.8 : this.playerFalling ? 1.6 : abClimbThrusting ? 1.3 : 0;
      const camBack = (this.quickBoostTimer > 0 ? 15.8 : this.playerGrounded ? 12.2 : 13.6) + speedPullBack;
      const camPos = this.playerPos
        .clone()
        .addScaledVector(forward, -camBack)
        .addScaledVector(right, 2.2);
      camPos.y += (this.playerGrounded ? 3.4 : 4.1) + this.camVertLag;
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
    if (this.mode === 'combat') {
      this.checkMissionFlow();
    }

    // 7. Render Pixel HUD
    this.renderHud(forward, isBoosting);
  }

  private updateOpenWorldLoop(dt: number): void {
    // 1. Determine current Sector Zone & Aegis-7 Base Proximity
    const baseDist = Math.hypot(this.playerPos.x, this.playerPos.z);
    const wasNearBase = this.nearBase;
    const prevZone = this.currentZoneName;

    this.nearBase = baseDist < 72 && Math.abs(this.playerPos.y - 72) < 42;
    if (baseDist < 125) {
      this.currentZoneName = 'AEGIS-7 BASE';
    } else if (this.playerPos.x < 0 && this.playerPos.z < 0) {
      this.currentZoneName = 'SKY-SPIRE DISTRICT';
    } else if (this.playerPos.x >= 0 && this.playerPos.z < 0) {
      this.currentZoneName = 'DERELICT ARSENAL';
    } else if (this.playerPos.x < 0 && this.playerPos.z >= 0) {
      this.currentZoneName = 'TEMPEST PYLONS';
    } else {
      this.currentZoneName = 'ORBITAL SPIRE';
    }

    if (this.nearBase && this.playerAp < this.playerStats.maxAp) {
      this.playerAp = Math.min(this.playerStats.maxAp, this.playerAp + 140 * dt);
    }

    if (wasNearBase !== this.nearBase || prevZone !== this.currentZoneName) {
      this.emitOpenWorldStatus();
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

    // 4. Gentle patrol replenishment if world gets empty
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

      this.projectiles.push({
        mesh,
        pos: origin.clone(),
        vel: dir.multiplyScalar(st.projectileSpeed),
        fromPlayer: true,
        isMissile: false,
        damage: st.damage * this.playerStats.primaryDamageMult,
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
      this.projectiles.push({
        mesh: waveMesh,
        pos: slashPos.clone(),
        vel: lungeDir.clone().multiplyScalar(isFinisher ? 205 : 180),
        fromPlayer: true,
        isMissile: false,
        damage: st.damage * (isFinisher ? 0.85 : 0.55) * this.playerStats.meleeDamageMult,
        life: isFinisher ? 0.52 : 0.42,
        smokeTimer: 0,
        speed: isFinisher ? 205 : 180,
        turnRate: 0,
      });
    } else {
      // Pile Bunker massive kinetic shock blast!
      this.spawnParticle('explosion', slashPos, new THREE.Vector3(), 0.4, 3.5, 16.0, '#ffd23f');
    }

    const cleaveRange = (st.range ?? 54) * (isFinisher ? 1.0 : 0.78);
    const dmgMult = isFinisher ? 1.5 : step === 1 ? 1.18 : 1.0;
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
   * 4th Special Weapon [R]: CORE OVERDRIVE BURST CUT-IN & MEGA-VOLLEY
   * Triggers a Genshin-style front-orbit cinematic cut-in, then unleashes a 3-beam Overdrive Mega-Volley!
   */
  private performOverdriveBurst(forward: THREE.Vector3): void {
    this.overdriveCooldown = 6.5;
    this.playerEn = Math.max(0, this.playerEn - 30);
    this.invulnTimer = 1.3;
    this.overdriveCutinTimer = this.overdriveCutinDuration;
    this.overdriveBeamFired = false;

    const aimTarget =
      (this.lockedTarget && this.lockedTarget.hp > 0 ? this.lockedTarget : null) ??
      this.findBestTargetInCone(0.32);
    this.overdrivePendingDir.copy(
      aimTarget ? aimTarget.pos.clone().sub(this.playerPos).normalize() : forward
    );

    const energyCol = this.currentLoadout.colors.energy;
    audio.playLockBeep(4);
    this.spawnParticle('ring', this.playerPos.clone(), new THREE.Vector3(), 0.45, 2.5, 22.0, energyCol);
    this.spawnParticle('ring', this.playerPos.clone(), new THREE.Vector3(), 0.55, 1.5, 14.0, '#ffd23f');
  }

  private releaseOverdriveVolley(): void {
    this.recoilBloom = 1.0;
    this.cameraShakeTimer = 0.32;
    this.cameraShakeAmp = 0.95;

    const energyCol = this.currentLoadout.colors.energy;
    audio.playOverdriveBeam();
    this.spawnParticle('ring', this.playerPos.clone(), new THREE.Vector3(), 0.55, 4.5, 32.0, energyCol);

    // Clear nearby incoming enemy bullets with radial shockwave
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      if (!p.fromPlayer && p.pos.distanceTo(this.playerPos) < 68) {
        this.spawnParticle('spark', p.pos.clone(), new THREE.Vector3(), 0.2, 1.5, 4.0, energyCol);
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }

    // Re-check locked target right at release moment for razor-sharp tracking
    const aimTarget =
      (this.lockedTarget && this.lockedTarget.hp > 0 ? this.lockedTarget : null) ??
      this.findBestTargetInCone(0.36);
    const baseDir = aimTarget
      ? aimTarget.pos.clone().sub(this.playerPos).normalize()
      : this.overdrivePendingDir.clone();
    const right = new THREE.Vector3(Math.cos(this.playerYaw), 0, -Math.sin(this.playerYaw));

    for (const offset of [-1, 0, 1]) {
      const origin = this.playerPos.clone().addScaledVector(right, offset * 2.6).addScaledVector(baseDir, 4.5);
      const dir = baseDir.clone().addScaledVector(right, offset * 0.045).normalize();
      const beamMesh = new THREE.Mesh(
        new THREE.BoxGeometry(2.3, 2.3, 24),
        new THREE.MeshBasicMaterial({ color: energyCol })
      );
      beamMesh.position.copy(origin);
      beamMesh.lookAt(origin.clone().add(dir));
      this.scene.add(beamMesh);

      this.projectiles.push({
        mesh: beamMesh,
        pos: origin,
        vel: dir.multiplyScalar(360),
        fromPlayer: true,
        isMissile: false,
        damage: 160 * this.playerStats.primaryDamageMult,
        life: 1.4,
        smokeTimer: 0,
        speed: 360,
        turnRate: 0,
      });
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

      e.fireCooldown -= dt;
      if (e.fireCooldown <= 0 && dist < 340) {
        this.fireEnemyShot(e, dirToTarget);
      }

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

  private damagePlayer(amount: number): void {
    this.playerAp = Math.max(0, this.playerAp - amount);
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
    const isOW = this.mode === 'openworld';

    for (const e of this.enemies) {
      const dist = e.pos.distanceTo(this.playerPos);
      if (isOW && dist > 620 && e.type !== 'boss_archon' && e.type !== 'rival') continue;
      proj.copy(e.pos).project(this.camera);
      const isBoss = e.type === 'boss_archon' || e.type === 'rival';
      if (isBoss && (!isOW || dist < 340)) {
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
        distance: dist,
        hpRatio: Math.max(0, e.hp / e.maxHp),
        lockCount: locks,
        isHardLocked: e === this.lockedTarget,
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

    const bladePart = getPartById(this.currentLoadout.melee);
    const bladeCd = bladePart.weaponStats?.fireRate ?? 1.5;
    const corePart = getPartById(this.currentLoadout.core);
    const headPart = getPartById(this.currentLoadout.head);
    const walkingActive = this.playerGrounded && this.playerVel.length() > 4;
    const walkPhase = this.playerRig?.animPhase ?? 0;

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
      rollRad: 0,
      grounded: this.playerGrounded,
      falling: this.playerFalling,
      boosting: isBoosting,
      quickBoosting: this.quickBoostTimer > 0,
      damageFlash: this.damageFlash,
      hitMarkerTimer: this.hitMarkerTimer,
      recoilBloom: this.recoilBloom,
      missileReadyRatio: 1 - Math.min(1, this.missileCooldown / Math.max(0.1, this.playerStats.missileReload)),
      meleeReadyRatio: 1 - Math.min(1, this.meleeCooldown / Math.max(0.1, bladeCd)),
      overdriveReadyRatio: 1 - Math.min(1, this.overdriveCooldown / 6.5),
      activeLockCount: this.lockQueue.length,
      maxLocks: this.playerStats.maxLocks,
      missileCharging: this.lockQueue.length > 0 || this.lockAccum > 0,
      hardLockedLabel: this.lockedTarget?.name,
      objectiveText: '',
      zoneName: isOW ? this.currentZoneName : undefined,
      radarRange: isOW ? 580 : 280,
      escortHpRatio: this.escortMesh ? this.escortHp / Math.max(1, this.escortMaxHp) : undefined,
      bossName,
      bossHpRatio,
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
