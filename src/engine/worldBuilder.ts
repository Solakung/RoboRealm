import * as THREE from 'three';
import { SkyTheme } from '../types';
import { createCloudSeaTexture, createSkyDomeTexture, createStructureTexture } from './pixelTextures';
import { buildAegisCarrierBase } from './mechBuilder';

export interface WalkableDeck {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  topY: number;
}

export interface PixelWorld {
  group: THREE.Group;
  cloudLayerMain: THREE.Mesh;
  cloudLayerHigh: THREE.Mesh;
  orbitalRing: THREE.Mesh;
  colliders: Array<{ x: number; z: number; radius: number; topY: number }>;
  walkableDecks: WalkableDeck[];
  worldRadius: number;
  update: (dt: number, playerPos: THREE.Vector3) => void;
}

const FOG_COLORS: Record<SkyTheme, number> = {
  dawn: 0xc98b63,
  storm: 0x3b5266,
  crimson: 0x8f3a3e,
  orbit: 0x182e4d,
  colosseum: 0x628ca8,
};

const LIGHT_CONFIG: Record<SkyTheme, { hemiSky: number; hemiGround: number; sun: number; sunInt: number }> = {
  dawn: { hemiSky: 0xffe4b8, hemiGround: 0x3b4d63, sun: 0xffc37a, sunInt: 1.35 },
  storm: { hemiSky: 0x9cb8cc, hemiGround: 0x1e2c3a, sun: 0xc4ddf0, sunInt: 1.0 },
  crimson: { hemiSky: 0xffa07a, hemiGround: 0x2e1724, sun: 0xff7b47, sunInt: 1.3 },
  orbit: { hemiSky: 0x7cb8f0, hemiGround: 0x101c30, sun: 0xbce6ff, sunInt: 1.25 },
  colosseum: { hemiSky: 0xd9f0ff, hemiGround: 0x30485e, sun: 0xffffff, sunInt: 1.3 },
};

/**
 * Builds the 3D pixel-art Cloud Sea, floating Stratum megastructure spires,
 * colossal distant Orbital Ring, walkable decks, and dithered pixel sky dome.
 */
export function buildPixelWorld(scene: THREE.Scene, theme: SkyTheme, isArena = false): PixelWorld {
  const group = new THREE.Group();
  scene.add(group);

  scene.fog = new THREE.Fog(FOG_COLORS[theme], 260, 960);
  scene.background = new THREE.Color(FOG_COLORS[theme]);

  const lc = LIGHT_CONFIG[theme];
  const hemi = new THREE.HemisphereLight(lc.hemiSky, lc.hemiGround, 0.95);
  group.add(hemi);

  const dir = new THREE.DirectionalLight(lc.sun, lc.sunInt);
  dir.position.set(160, 240, -140);
  group.add(dir);

  // Dithered Pixel Sky Dome (follows player)
  const skyTex = createSkyDomeTexture(theme);
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(1050, 20, 14),
    new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false })
  );
  group.add(skyDome);

  // Colossal Orbital Ring arching across the upper sky
  const ringMat = new THREE.MeshBasicMaterial({
    color: theme === 'crimson' ? 0xff7f50 : theme === 'orbit' ? 0x6ce8ff : 0xc8d9e8,
    fog: false,
  });
  const orbitalRing = new THREE.Mesh(new THREE.TorusGeometry(680, 8.5, 6, 48), ringMat);
  orbitalRing.position.set(0, 130, -280);
  orbitalRing.rotation.set(Math.PI * 0.36, 0.25, 0.15);
  group.add(orbitalRing);

  // Cloud Sea Base Deck (y = -18)
  const cloudTex = createCloudSeaTexture(theme);
  const cloudLayerMain = new THREE.Mesh(
    new THREE.PlaneGeometry(3200, 3200),
    new THREE.MeshBasicMaterial({ map: cloudTex })
  );
  cloudLayerMain.rotation.x = -Math.PI * 0.5;
  cloudLayerMain.position.y = -18;
  group.add(cloudLayerMain);

  // High wispy pixel cloud bank
  const cloudHighTex = createCloudSeaTexture(theme);
  const cloudLayerHigh = new THREE.Mesh(
    new THREE.PlaneGeometry(3200, 3200),
    new THREE.MeshBasicMaterial({ map: cloudHighTex, transparent: true, opacity: 0.28, side: THREE.DoubleSide })
  );
  cloudLayerHigh.rotation.x = Math.PI * 0.5;
  cloudLayerHigh.position.y = 325;
  group.add(cloudLayerHigh);

  const accent = theme === 'crimson' ? '#ff5e4d' : theme === 'orbit' ? '#3ef0d0' : '#ff9d2e';
  const spireTex = createStructureTexture(accent);
  const spireMat = new THREE.MeshLambertMaterial({ map: spireTex });
  const capMat = new THREE.MeshLambertMaterial({ color: 0x3b4959 });
  const beaconMat = new THREE.MeshBasicMaterial({ color: accent });

  const colliders: Array<{ x: number; z: number; radius: number; topY: number }> = [];
  const walkableDecks: WalkableDeck[] = [];

  if (isArena) {
    const pylonCount = 8;
    const ringRadius = 210;
    for (let i = 0; i < pylonCount; i++) {
      const a = (i / pylonCount) * Math.PI * 2;
      const px = Math.cos(a) * ringRadius;
      const pz = Math.sin(a) * ringRadius;
      const h = 155 + (i % 2) * 45;
      const w = 22;
      const topY = -20 + h + 5;

      const tower = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), spireMat);
      tower.position.set(px, -20 + h * 0.5, pz);
      group.add(tower);

      const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 6, 5, w + 6), capMat);
      cap.position.set(px, topY - 2.5, pz);
      group.add(cap);

      const light = new THREE.Mesh(new THREE.BoxGeometry(4, 10, 4), beaconMat);
      light.position.set(px, topY + 5, pz);
      group.add(light);

      colliders.push({ x: px, z: pz, radius: w * 0.65, topY: topY - 1 });
      walkableDecks.push({ minX: px - (w + 6) * 0.5, maxX: px + (w + 6) * 0.5, minZ: pz - (w + 6) * 0.5, maxZ: pz + (w + 6) * 0.5, topY });
    }
  } else {
    const spireDefs = [
      { x: -160, z: -180, w: 28, h: 170 },
      { x: 170, z: -150, w: 32, h: 195 },
      { x: -240, z: 60, w: 36, h: 140 },
      { x: 230, z: 120, w: 26, h: 185 },
      { x: 0, z: -320, w: 42, h: 245 },
      { x: -130, z: 240, w: 30, h: 160 },
      { x: 140, z: -330, w: 24, h: 150 },
      { x: -310, z: -260, w: 44, h: 220 },
      { x: 320, z: -240, w: 38, h: 210 },
      { x: 30, z: 270, w: 34, h: 175 },
      { x: -290, z: 260, w: 30, h: 165 },
      { x: 290, z: 250, w: 36, h: 200 },
    ];

    for (const s of spireDefs) {
      const topY = -20 + s.h + 6;
      const tower = new THREE.Mesh(new THREE.BoxGeometry(s.w, s.h, s.w), spireMat);
      tower.position.set(s.x, -20 + s.h * 0.5, s.z);
      group.add(tower);

      const deck = new THREE.Mesh(new THREE.BoxGeometry(s.w + 10, 6, s.w + 10), capMat);
      deck.position.set(s.x, topY - 3, s.z);
      group.add(deck);

      const mast = new THREE.Mesh(new THREE.BoxGeometry(3, 18, 3), beaconMat);
      mast.position.set(s.x, topY + 9, s.z);
      group.add(mast);

      colliders.push({ x: s.x, z: s.z, radius: s.w * 0.62, topY: topY - 1 });
      walkableDecks.push({
        minX: s.x - (s.w + 10) * 0.5,
        maxX: s.x + (s.w + 10) * 0.5,
        minZ: s.z - (s.w + 10) * 0.5,
        maxZ: s.z + (s.w + 10) * 0.5,
        topY,
      });
    }

    // Walkable floating pixel sky-bridge connecting northern spires
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(330, 7, 18), capMat);
    bridge.position.set(5, 86, -165);
    group.add(bridge);
    walkableDecks.push({ minX: -160, maxX: 170, minZ: -174, maxZ: -156, topY: 89.5 });
  }

  const update = (dt: number, playerPos: THREE.Vector3) => {
    skyDome.position.copy(playerPos);
    cloudTex.offset.x += dt * 0.015;
    cloudTex.offset.y += dt * 0.008;
    cloudHighTex.offset.x -= dt * 0.01;
    orbitalRing.rotation.z += dt * 0.012;
  };

  return {
    group,
    cloudLayerMain,
    cloudLayerHigh,
    orbitalRing,
    colliders,
    walkableDecks,
    worldRadius: isArena ? 235 : 410,
    update,
  };
}

/**
 * Builds the expansive Semi-Open World "OPEN SECTOR" across 5 interconnected Cloud Sea zones:
 * - Central Hub: AEGIS-7 Sky Carrier (walkable flight deck + repair/dock field)
 * - NW: Sky-Spire District (megastructure towers & walkable sky-bridges)
 * - NE: Derelict Arsenal (tilted ruined sky-cruiser & salvage debris)
 * - SW: Tempest Pylons (tall cyan storm energy towers)
 * - SE: Orbital Elevator Spire (colossal mega-pillar domain of World Boss)
 */
export function buildOpenWorld(scene: THREE.Scene): PixelWorld {
  const group = new THREE.Group();
  scene.add(group);

  scene.fog = new THREE.Fog(0x887670, 320, 1150);
  scene.background = new THREE.Color(0x887670);

  const hemi = new THREE.HemisphereLight(0xffe7c2, 0x2c3c4f, 0.98);
  group.add(hemi);

  const dir = new THREE.DirectionalLight(0xffcb85, 1.35);
  dir.position.set(220, 320, -180);
  group.add(dir);

  // Sky dome & colossal Orbital Ring
  const skyTex = createSkyDomeTexture('dawn');
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(1200, 20, 14),
    new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false })
  );
  group.add(skyDome);

  const orbitalRing = new THREE.Mesh(
    new THREE.TorusGeometry(820, 11, 6, 48),
    new THREE.MeshBasicMaterial({ color: 0xd9e8f5, fog: false })
  );
  orbitalRing.position.set(220, 160, -200);
  orbitalRing.rotation.set(Math.PI * 0.34, 0.3, 0.14);
  group.add(orbitalRing);

  // Expansive Cloud Sea
  const cloudTex = createCloudSeaTexture('dawn');
  cloudTex.repeat.set(28, 28);
  const cloudLayerMain = new THREE.Mesh(
    new THREE.PlaneGeometry(4200, 4200),
    new THREE.MeshBasicMaterial({ map: cloudTex })
  );
  cloudLayerMain.rotation.x = -Math.PI * 0.5;
  cloudLayerMain.position.y = -18;
  group.add(cloudLayerMain);

  const cloudHighTex = createCloudSeaTexture('colosseum');
  cloudHighTex.repeat.set(24, 24);
  const cloudLayerHigh = new THREE.Mesh(
    new THREE.PlaneGeometry(4200, 4200),
    new THREE.MeshBasicMaterial({ map: cloudHighTex, transparent: true, opacity: 0.25, side: THREE.DoubleSide })
  );
  cloudLayerHigh.rotation.x = Math.PI * 0.5;
  cloudLayerHigh.position.y = 355;
  group.add(cloudLayerHigh);

  const colliders: Array<{ x: number; z: number; radius: number; topY: number }> = [];
  const walkableDecks: WalkableDeck[] = [];

  // --- 1. CENTRAL BASE: AEGIS-7 SKY CARRIER (0, 68, 0) ---
  const aegis = buildAegisCarrierBase();
  aegis.position.set(0, 68, 0);
  group.add(aegis);
  walkableDecks.push({ minX: -21, maxX: 21, minZ: -43, maxZ: 43, topY: 68.2 });

  const matAmberTower = new THREE.MeshLambertMaterial({ map: createStructureTexture('#ff9d2e') });
  const matCyanTower = new THREE.MeshLambertMaterial({ map: createStructureTexture('#3ef0d0') });
  const matCrimsonTower = new THREE.MeshLambertMaterial({ map: createStructureTexture('#ff4757') });
  const matDeck = new THREE.MeshLambertMaterial({ color: 0x394859 });
  const matRuin = new THREE.MeshLambertMaterial({ color: 0x454e59 });
  const glowAmber = new THREE.MeshBasicMaterial({ color: 0xff9d2e });
  const glowCyan = new THREE.MeshBasicMaterial({ color: 0x3ef0d0 });
  const glowCrimson = new THREE.MeshBasicMaterial({ color: 0xff3b4e });

  const addSpire = (x: number, z: number, w: number, h: number, mat: THREE.Material, lightMat: THREE.Material) => {
    const topY = -20 + h + 6;
    const tower = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), mat);
    tower.position.set(x, -20 + h * 0.5, z);
    group.add(tower);

    const deck = new THREE.Mesh(new THREE.BoxGeometry(w + 12, 6, w + 12), matDeck);
    deck.position.set(x, topY - 3, z);
    group.add(deck);

    const mast = new THREE.Mesh(new THREE.BoxGeometry(3.2, 16, 3.2), lightMat);
    mast.position.set(x, topY + 8, z);
    group.add(mast);

    colliders.push({ x, z, radius: w * 0.62, topY: topY - 1 });
    walkableDecks.push({
      minX: x - (w + 12) * 0.5,
      maxX: x + (w + 12) * 0.5,
      minZ: z - (w + 12) * 0.5,
      maxZ: z + (w + 12) * 0.5,
      topY,
    });
  };

  // --- 2. NORTH-WEST: SKY-SPIRE DISTRICT ---
  addSpire(-340, -280, 36, 175, matAmberTower, glowAmber);
  addSpire(-480, -390, 44, 215, matAmberTower, glowAmber);
  addSpire(-250, -450, 32, 160, matAmberTower, glowAmber);
  addSpire(-520, -200, 38, 150, matAmberTower, glowAmber);
  // Walkable Sky-Bridge between NW towers
  const nwBridge = new THREE.Mesh(new THREE.BoxGeometry(220, 7, 22), matDeck);
  nwBridge.position.set(-410, 118, -335);
  nwBridge.rotation.y = 0.55;
  group.add(nwBridge);

  // --- 3. NORTH-EAST: DERELICT ARSENAL (Ruined Sky-Cruiser & Floating Platforms) ---
  addSpire(360, -320, 42, 145, matRuin, glowAmber);
  addSpire(500, -420, 34, 185, matRuin, glowAmber);
  // Giant tilted derelict hull landmark
  const wreck = new THREE.Mesh(new THREE.BoxGeometry(46, 22, 150), matRuin);
  wreck.position.set(420, 92, -370);
  wreck.rotation.set(0.18, -0.5, 0.24);
  group.add(wreck);
  const wreckGlow = new THREE.Mesh(new THREE.BoxGeometry(12, 8, 24), glowAmber);
  wreckGlow.position.set(420, 102, -370);
  group.add(wreckGlow);

  // --- 4. SOUTH-WEST: TEMPEST PYLONS (Tall Cyan Energy Spires) ---
  addSpire(-360, 310, 28, 220, matCyanTower, glowCyan);
  addSpire(-490, 410, 30, 245, matCyanTower, glowCyan);
  addSpire(-260, 440, 26, 190, matCyanTower, glowCyan);
  addSpire(-530, 220, 28, 185, matCyanTower, glowCyan);
  // Connecting horizontal energy conduit beam
  const conduit = new THREE.Mesh(new THREE.BoxGeometry(210, 4, 4), glowCyan);
  conduit.position.set(-425, 165, 360);
  conduit.rotation.y = -0.65;
  group.add(conduit);

  // --- 5. SOUTH-EAST: ORBITAL ELEVATOR SPIRE (Domain of OMEGA ARCHON World Boss!) ---
  addSpire(420, 380, 68, 360, matCrimsonTower, glowCrimson);
  // Massive orbital collar rings around the colossal spire
  for (const ry of [125, 210]) {
    const collar = new THREE.Mesh(new THREE.TorusGeometry(62, 6, 4, 12), matDeck);
    collar.rotation.x = Math.PI * 0.5;
    collar.position.set(420, ry, 380);
    group.add(collar);
  }
  addSpire(280, 480, 32, 165, matCrimsonTower, glowCrimson);
  addSpire(540, 270, 34, 175, matCrimsonTower, glowCrimson);

  // Outer perimeter marker spires
  addSpire(0, -560, 34, 190, matAmberTower, glowAmber);
  addSpire(0, 560, 34, 190, matCyanTower, glowCyan);
  addSpire(-620, 0, 34, 180, matCyanTower, glowCyan);
  addSpire(620, 0, 34, 180, matAmberTower, glowAmber);

  const update = (dt: number, playerPos: THREE.Vector3) => {
    skyDome.position.copy(playerPos);
    cloudTex.offset.x += dt * 0.014;
    cloudTex.offset.y += dt * 0.007;
    cloudHighTex.offset.x -= dt * 0.009;
    orbitalRing.rotation.z += dt * 0.008;
  };

  return {
    group,
    cloudLayerMain,
    cloudLayerHigh,
    orbitalRing,
    colliders,
    walkableDecks,
    worldRadius: 780,
    update,
  };
}

/**
 * Builds the illuminated 3D pixel-art Hangar Bay backdrop for Mech Customization.
 */
export function buildHangarStage(scene: THREE.Scene): { group: THREE.Group; platform: THREE.Group } {
  const group = new THREE.Group();
  scene.add(group);
  scene.background = new THREE.Color(0x0c131c);
  scene.fog = new THREE.Fog(0x0c131c, 18, 52);

  const hemi = new THREE.HemisphereLight(0xd9ecff, 0x1b2633, 1.0);
  group.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xffd7a8, 1.4);
  keyLight.position.set(9, 14, 10);
  group.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x3ef0d0, 0.9);
  rimLight.position.set(-10, 8, -9);
  group.add(rimLight);

  const wallTex = createStructureTexture('#ff9d2e');
  const wallMat = new THREE.MeshLambertMaterial({ map: wallTex });
  const floorMat = new THREE.MeshLambertMaterial({ color: 0x1b2430 });
  const trimMat = new THREE.MeshBasicMaterial({ color: 0xff9d2e });
  const cyanMat = new THREE.MeshBasicMaterial({ color: 0x3ef0d0 });

  const platform = new THREE.Group();
  group.add(platform);

  const pad = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 5.8, 0.8, 12), floorMat);
  pad.position.y = -4.6;
  platform.add(pad);

  const padRing = new THREE.Mesh(new THREE.TorusGeometry(5.1, 0.12, 4, 16), trimMat);
  padRing.rotation.x = Math.PI * 0.5;
  padRing.position.y = -4.18;
  platform.add(padRing);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), floorMat);
  floor.rotation.x = -Math.PI * 0.5;
  floor.position.y = -5.0;
  group.add(floor);

  const backWall = new THREE.Mesh(new THREE.BoxGeometry(36, 22, 2), wallMat);
  backWall.position.set(0, 5.5, -14);
  group.add(backWall);

  for (const sx of [-11, 11]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(2.4, 22, 3.2), wallMat);
    pillar.position.set(sx, 5.5, -7);
    group.add(pillar);

    const lightBar = new THREE.Mesh(new THREE.BoxGeometry(0.4, 14, 0.4), cyanMat);
    lightBar.position.set(sx * 0.86, 4.5, -5.5);
    group.add(lightBar);
  }

  return { group, platform };
}
