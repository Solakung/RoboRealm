import * as THREE from 'three';
import { SkyTheme } from '../types';
import {
  createCloudSeaTexture,
  createSkyDomeTexture,
  createStructureTexture,
  createTerrainPixelTexture,
} from './pixelTextures';
import { buildAegisCarrierBase } from './mechBuilder';

export interface WalkableDeck {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  topY: number;
}

export interface BoostGate {
  id: string;
  pos: THREE.Vector3;
  dir: THREE.Vector3;
  mesh: THREE.Group;
  cooldown: number;
}

export interface PixelWorld {
  group: THREE.Group;
  cloudLayerMain: THREE.Mesh;
  cloudLayerHigh: THREE.Mesh;
  orbitalRing: THREE.Mesh;
  colliders: Array<{ x: number; z: number; radius: number; topY: number }>;
  walkableDecks: WalkableDeck[];
  boostGates: BoostGate[];
  worldRadius: number;
  /** Returns exact terrain height at (x, z) or null if over open cloud sea */
  getTerrainHeight: (x: number, z: number) => number | null;
  /** Returns normalized surface normal vector at (x, z) for AAA slope-aligned mech footing */
  getTerrainNormal: (x: number, z: number) => THREE.Vector3;
  /** Returns normalized Open World time-of-day (0..1: day -> dusk -> night) */
  getTimeOfDay?: () => number;
  /** Temporarily darkens sky & fog during Genshin/WuWa Ultimate Cutscene! */
  setCinematicEclipse: (amount: number, tintHex?: string) => void;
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
 * Deterministic multi-island sculpted height function for the 3D Open World Archipelago.
 * Returns null where the ocean of clouds opens up, or a smooth terraced ground elevation (y = 8..96).
 */
function sampleOpenWorldTerrain(x: number, z: number): number | null {
  // 5 Major Floating Continents & Islands (smooth radial Gaussian plateaus + terraced ridges!)
  const islands: Array<{ cx: number; cz: number; r: number; h: number; ridge: number }> = [
    // 1. Central Emerald Plateau (right beside Aegis-7 Sky Carrier!)
    { cx: -115, cz: 35, r: 145, h: 48, ridge: 10 },
    // 2. NW Sky-Spire Terrace Island
    { cx: -395, cz: -335, r: 220, h: 58, ridge: 14 },
    // 3. NE Sunken Arsenal Canyon Mesa
    { cx: 415, cz: -360, r: 215, h: 62, ridge: 16 },
    // 4. SW Tempest Archipelago Peaks
    { cx: -415, cz: 350, r: 210, h: 56, ridge: 18 },
    // 5. SE Orbital Citadel Basalt Plateau
    { cx: 420, cz: 380, r: 235, h: 66, ridge: 15 },
    // Connecting Mid-Sea Stepping Islands for epic ground-skating & jump chains!
    { cx: 0, cz: -310, r: 105, h: 38, ridge: 8 },
    { cx: 0, cz: 330, r: 110, h: 40, ridge: 9 },
    { cx: 240, cz: 45, r: 100, h: 44, ridge: 10 },
    { cx: -255, cz: -35, r: 105, h: 42, ridge: 8 },
  ];

  let maxH = -999;
  for (const isl of islands) {
    const dx = x - isl.cx;
    const dz = z - isl.cz;
    const d = Math.hypot(dx, dz);
    if (d > isl.r * 1.15) continue;
    const norm = Math.max(0, 1 - (d / isl.r) ** 2);
    // Flat-topped plateau profile with stepped hillside slopes
    const plateau = Math.pow(norm, 0.55) * isl.h;
    const undulation =
      (Math.sin(x * 0.022 + z * 0.015) * 0.55 + Math.cos(z * 0.028 - x * 0.012) * 0.45) * isl.ridge * norm;
    // Gentle voxel-like terracing for authentic 3D pixel landscape feel while staying smooth to walk!
    const rawH = plateau + undulation;
    const terraced = Math.floor(rawH / 4.5) * 4.5 + ((rawH % 4.5) * 0.65);
    if (terraced > maxH) maxH = terraced;
  }

  if (maxH < 4) return null;
  return maxH;
}

function sampleOpenWorldTerrainNormal(x: number, z: number): THREE.Vector3 {
  const step = 2.5;
  const hc = sampleOpenWorldTerrain(x, z);
  if (hc === null) return new THREE.Vector3(0, 1, 0);
  const hL = sampleOpenWorldTerrain(x - step, z) ?? hc;
  const hR = sampleOpenWorldTerrain(x + step, z) ?? hc;
  const hD = sampleOpenWorldTerrain(x, z - step) ?? hc;
  const hU = sampleOpenWorldTerrain(x, z + step) ?? hc;
  return new THREE.Vector3(hL - hR, step * 2.0, hD - hU).normalize();
}

function buildVoxelTree(x: number, y: number, z: number, scale = 1, tint = 0x3b7a4a): THREE.Group {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.BoxGeometry(2.2 * scale, 7 * scale, 2.2 * scale),
    new THREE.MeshLambertMaterial({ color: 0x5c3d28 })
  );
  trunk.position.y = 3.5 * scale;
  g.add(trunk);

  const leafMat = new THREE.MeshLambertMaterial({ color: tint });
  const leafHi = new THREE.MeshLambertMaterial({ color: 0x6ab565 });
  const c1 = new THREE.Mesh(new THREE.BoxGeometry(8 * scale, 4.5 * scale, 8 * scale), leafMat);
  c1.position.y = 8.2 * scale;
  const c2 = new THREE.Mesh(new THREE.BoxGeometry(5.6 * scale, 4 * scale, 5.6 * scale), leafHi);
  c2.position.y = 12 * scale;
  const c3 = new THREE.Mesh(new THREE.BoxGeometry(3.2 * scale, 3 * scale, 3.2 * scale), leafHi);
  c3.position.y = 14.8 * scale;
  g.add(c1, c2, c3);
  g.position.set(x, y, z);
  return g;
}

function buildCrystalCluster(x: number, y: number, z: number, colorHex: string): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: colorHex });
  for (let i = 0; i < 3; i++) {
    const h = 7 + i * 3.5;
    const shard = new THREE.Mesh(new THREE.BoxGeometry(2.2, h, 2.2), mat);
    shard.position.set((i - 1) * 2.2, h * 0.45, (i % 2) * 1.8);
    shard.rotation.z = (i - 1) * 0.22;
    shard.rotation.x = (i % 2 === 0 ? 1 : -1) * 0.14;
    g.add(shard);
  }
  g.position.set(x, y, z);
  return g;
}

function buildWindTurbine(x: number, y: number, z: number): { group: THREE.Group; rotor: THREE.Group } {
  const group = new THREE.Group();
  const poleMat = new THREE.MeshLambertMaterial({ color: 0xcbd5e1 });
  const bladeMat = new THREE.MeshLambertMaterial({ color: 0xff9d2e });

  const pole = new THREE.Mesh(new THREE.BoxGeometry(2.4, 34, 2.4), poleMat);
  pole.position.y = 17;
  group.add(pole);

  const hub = new THREE.Mesh(new THREE.BoxGeometry(4, 4, 6), poleMat);
  hub.position.set(0, 34, 0);
  group.add(hub);

  const rotor = new THREE.Group();
  rotor.position.set(0, 34, 3.6);
  for (let i = 0; i < 3; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(1.6, 15, 0.6), bladeMat);
    const holder = new THREE.Group();
    holder.rotation.z = (i / 3) * Math.PI * 2;
    b.position.y = 7.5;
    holder.add(b);
    rotor.add(holder);
  }
  group.add(rotor);
  group.position.set(x, y, z);
  return { group, rotor };
}

function buildBoostGateMesh(colorHex: string): THREE.Group {
  const g = new THREE.Group();
  const frameMat = new THREE.MeshLambertMaterial({ color: 0x263445 });
  const glowMat = new THREE.MeshBasicMaterial({ color: colorHex });
  const outer = new THREE.Mesh(new THREE.TorusGeometry(13.5, 1.3, 4, 12), frameMat);
  const inner = new THREE.Mesh(new THREE.TorusGeometry(11.6, 0.65, 4, 12), glowMat);
  g.add(outer, inner);
  // 4 glowing corner pylons
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.4, 3.2), glowMat);
    pylon.position.set(Math.cos(a) * 14.2, Math.sin(a) * 14.2, 0);
    g.add(pylon);
  }
  return g;
}

/**
 * Builds the 3D pixel-art Mission/Arena Cloud Sea world.
 */
export function buildPixelWorld(scene: THREE.Scene, theme: SkyTheme, isArena = false): PixelWorld {
  const group = new THREE.Group();
  scene.add(group);

  const baseFogColor = new THREE.Color(FOG_COLORS[theme]);
  const fog = new THREE.Fog(baseFogColor.getHex(), 260, 960);
  scene.fog = fog;
  scene.background = baseFogColor.clone();

  const lc = LIGHT_CONFIG[theme];
  const hemi = new THREE.HemisphereLight(lc.hemiSky, lc.hemiGround, 0.95);
  group.add(hemi);

  const dir = new THREE.DirectionalLight(lc.sun, lc.sunInt);
  dir.position.set(160, 240, -140);
  group.add(dir);

  const skyTex = createSkyDomeTexture(theme);
  const skyDomeMat = new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(1050, 20, 14), skyDomeMat);
  group.add(skyDome);

  const ringMat = new THREE.MeshBasicMaterial({
    color: theme === 'crimson' ? 0xff7f50 : theme === 'orbit' ? 0x6ce8ff : 0xc8d9e8,
    fog: false,
  });
  const orbitalRing = new THREE.Mesh(new THREE.TorusGeometry(680, 8.5, 6, 48), ringMat);
  orbitalRing.position.set(0, 130, -280);
  orbitalRing.rotation.set(Math.PI * 0.36, 0.25, 0.15);
  group.add(orbitalRing);

  const cloudTex = createCloudSeaTexture(theme);
  const cloudLayerMain = new THREE.Mesh(
    new THREE.PlaneGeometry(3200, 3200),
    new THREE.MeshBasicMaterial({ map: cloudTex })
  );
  cloudLayerMain.rotation.x = -Math.PI * 0.5;
  cloudLayerMain.position.y = -18;
  group.add(cloudLayerMain);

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
  const capMat = new THREE.MeshLambertMaterial({ map: createTerrainPixelTexture('plaza', 2) });
  const beaconMat = new THREE.MeshBasicMaterial({ color: accent });

  const colliders: Array<{ x: number; z: number; radius: number; topY: number }> = [];
  const walkableDecks: WalkableDeck[] = [];
  const boostGates: BoostGate[] = [];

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

    const bridge = new THREE.Mesh(new THREE.BoxGeometry(330, 7, 18), capMat);
    bridge.position.set(5, 86, -165);
    group.add(bridge);
    walkableDecks.push({ minX: -160, maxX: 170, minZ: -174, maxZ: -156, topY: 89.5 });
  }

  let eclipseAmount = 0;
  const eclipseColor = new THREE.Color(0x090e1c);
  const setCinematicEclipse = (amount: number, tintHex?: string) => {
    eclipseAmount = Math.max(0, Math.min(1, amount));
    if (tintHex) eclipseColor.set(tintHex).multiplyScalar(0.18);
    else eclipseColor.setHex(0x090e1c);
    const cur = baseFogColor.clone().lerp(eclipseColor, eclipseAmount * 0.88);
    fog.color.copy(cur);
    (scene.background as THREE.Color).copy(cur);
    skyDomeMat.color.setHex(0xffffff).lerp(new THREE.Color(0x1b2438), eclipseAmount * 0.82);
    dir.intensity = lc.sunInt * (1 - eclipseAmount * 0.55);
  };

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
    boostGates,
    worldRadius: isArena ? 235 : 410,
    getTerrainHeight: () => null,
    getTerrainNormal: () => new THREE.Vector3(0, 1, 0),
    setCinematicEclipse,
    update,
  };
}

/**
 * Builds the GRAND 3D PIXEL-ART OPEN WORLD ARCHIPELAGO ("OPEN SECTOR"):
 * - True sculpted heightfield floating islands with biome-tinted pixel terrain (walkable & skateable!)
 * - 5 Distinct Biomes with dynamic fog/sun atmosphere interpolation
 * - Walkable AEGIS-7 Sky Carrier, Voxel Pine Groves, Spinning Wind Turbines, Crystal Outcrops,
 *   Sky-Traffic Shuttles, and 6 Supersonic Aerial Boost Gates!
 */
export function buildOpenWorld(scene: THREE.Scene): PixelWorld {
  const group = new THREE.Group();
  scene.add(group);

  const curFogColor = new THREE.Color(0x8fa1ad);
  const fog = new THREE.Fog(curFogColor.getHex(), 340, 1280);
  scene.fog = fog;
  scene.background = curFogColor.clone();

  const hemi = new THREE.HemisphereLight(0xffe7c2, 0x2c3c4f, 1.0);
  group.add(hemi);

  const dir = new THREE.DirectionalLight(0xffd28f, 1.4);
  dir.position.set(240, 360, -180);
  group.add(dir);

  // Sky dome & colossal Orbital Ring
  const skyTex = createSkyDomeTexture('dawn');
  const skyDomeMat = new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(1350, 20, 14), skyDomeMat);
  group.add(skyDome);

  const orbitalRing = new THREE.Mesh(
    new THREE.TorusGeometry(880, 12, 6, 48),
    new THREE.MeshBasicMaterial({ color: 0xe3f0fa, fog: false })
  );
  orbitalRing.position.set(220, 180, -200);
  orbitalRing.rotation.set(Math.PI * 0.34, 0.3, 0.14);
  group.add(orbitalRing);

  // Expansive Cloud Sea
  const cloudTex = createCloudSeaTexture('dawn');
  cloudTex.repeat.set(32, 32);
  const cloudLayerMain = new THREE.Mesh(
    new THREE.PlaneGeometry(4600, 4600),
    new THREE.MeshBasicMaterial({ map: cloudTex })
  );
  cloudLayerMain.rotation.x = -Math.PI * 0.5;
  cloudLayerMain.position.y = -18;
  group.add(cloudLayerMain);

  const cloudHighTex = createCloudSeaTexture('colosseum');
  cloudHighTex.repeat.set(26, 26);
  const cloudLayerHigh = new THREE.Mesh(
    new THREE.PlaneGeometry(4600, 4600),
    new THREE.MeshBasicMaterial({ map: cloudHighTex, transparent: true, opacity: 0.24, side: THREE.DoubleSide })
  );
  cloudLayerHigh.rotation.x = Math.PI * 0.5;
  cloudLayerHigh.position.y = 370;
  group.add(cloudLayerHigh);

  // --- SCULPTED 3D PIXEL HEIGHTFIELD ARCHIPELAGO MESH ---
  const segs = 112;
  const span = 1760;
  const terrainGeo = new THREE.PlaneGeometry(span, span, segs, segs);
  terrainGeo.rotateX(-Math.PI * 0.5);
  const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(posAttr.count * 3);
  const tmpCol = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    const h = sampleOpenWorldTerrain(vx, vz);
    const finalY = h !== null ? h : -28; // Submerge sea gaps cleanly under cloud sea
    posAttr.setY(i, finalY);

    // Biome-specific vertex tinting blended over crisp pixel rock/grass texture!
    if (h === null || h < 12) {
      tmpCol.setHex(0x4b5866); // Cliff base rock
    } else if (vx > 110 && vz < -80) {
      // NE Sunken Arsenal Canyon (warm mesa amber/terracotta)
      tmpCol.setHex(h > 44 ? 0xd98a5b : 0x9e593d);
    } else if (vx < -110 && vz > 90) {
      // SW Tempest Archipelago (stormy slate blue & mineral cyan)
      tmpCol.setHex(h > 40 ? 0x52748c : 0x314659);
    } else if (vx > 110 && vz > 100) {
      // SE Orbital Citadel (dark volcanic basalt + crimson ore ridges)
      tmpCol.setHex(h > 46 ? 0x585c6b : 0x353945);
    } else if (vx < -130 && vz < -110) {
      // NW Sky-Spire Terrace (industrial highland olive/slate)
      tmpCol.setHex(h > 42 ? 0x6f966a : 0x4b6352);
    } else {
      // Central Emerald Plateau & Stepping Islands (lush bright pixel grass!)
      tmpCol.setHex(h > 30 ? 0x6eb86e : 0x4c8a56);
    }

    colors[i * 3] = tmpCol.r;
    colors[i * 3 + 1] = tmpCol.g;
    colors[i * 3 + 2] = tmpCol.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMat = new THREE.MeshLambertMaterial({
    map: createTerrainPixelTexture('grass', 38),
    vertexColors: true,
    flatShading: true, // Crisp faceted low-poly pixel terrain cliffs!
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  group.add(terrainMesh);

  const colliders: Array<{ x: number; z: number; radius: number; topY: number }> = [];
  const walkableDecks: WalkableDeck[] = [];
  const boostGates: BoostGate[] = [];
  const turbines: THREE.Group[] = [];
  const trafficShuttles: Array<{ mesh: THREE.Mesh; center: THREE.Vector3; radius: number; speed: number; y: number; phase: number }> = [];

  // --- 1. CENTRAL BASE: AEGIS-7 SKY CARRIER (0, 68, 0) + EMERALD PLATEAU PROPS ---
  const aegis = buildAegisCarrierBase();
  aegis.position.set(0, 68, 0);
  group.add(aegis);
  walkableDecks.push({ minX: -21, maxX: 21, minZ: -43, maxZ: 43, topY: 68.2 });

  // Populate Emerald Plateau & stepping islands with Voxel Pine Groves & Spinning Wind Turbines!
  const treeSpots = [
    [-95, 10], [-135, 55], [-160, 15], [-85, 75], [-145, -15], [-110, 90],
    [-245, -25], [-270, -55], [225, 35], [260, 65], [-20, -295], [25, -325],
    [-35, 320], [30, 350], [-320, -250], [-420, -260],
  ];
  for (const [tx, tz] of treeSpots) {
    const ty = sampleOpenWorldTerrain(tx, tz);
    if (ty !== null && ty > 14) {
      group.add(buildVoxelTree(tx, ty - 1, tz, 0.9 + ((Math.abs(tx) % 5) * 0.14)));
    }
  }

  const turbineSpots = [
    [-125, 42], [-255, -35], [240, 45], [0, -310],
  ];
  for (const [wx, wz] of turbineSpots) {
    const wy = sampleOpenWorldTerrain(wx, wz);
    if (wy !== null) {
      const tb = buildWindTurbine(wx, wy - 1, wz);
      group.add(tb.group);
      turbines.push(tb.rotor);
    }
  }

  // Glowing Crystal Outcrops in Tempest Archipelago & Orbital Citadel
  const crystalSpots: Array<[number, number, string]> = [
    [-385, 355, '#3ef0d0'], [-455, 320, '#7cf7ff'], [-340, 410, '#3ef0d0'],
    [350, 390, '#ff3b4e'], [470, 430, '#ff9d2e'], [410, 310, '#ff3b4e'],
  ];
  for (const [cx, cz, col] of crystalSpots) {
    const cy = sampleOpenWorldTerrain(cx, cz);
    if (cy !== null) {
      group.add(buildCrystalCluster(cx, cy - 1, cz, col));
    }
  }

  const matAmberTower = new THREE.MeshLambertMaterial({ map: createStructureTexture('#ff9d2e') });
  const matCyanTower = new THREE.MeshLambertMaterial({ map: createStructureTexture('#3ef0d0') });
  const matCrimsonTower = new THREE.MeshLambertMaterial({ map: createStructureTexture('#ff4757') });
  const matDeck = new THREE.MeshLambertMaterial({ map: createTerrainPixelTexture('plaza', 3) });
  const matRuin = new THREE.MeshLambertMaterial({ map: createTerrainPixelTexture('canyon', 3) });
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

  // --- 2. NORTH-WEST: SKY-SPIRE METROPOLIS ---
  addSpire(-340, -280, 36, 175, matAmberTower, glowAmber);
  addSpire(-480, -390, 44, 215, matAmberTower, glowAmber);
  addSpire(-250, -450, 32, 160, matAmberTower, glowAmber);
  addSpire(-520, -200, 38, 150, matAmberTower, glowAmber);
  const nwBridge = new THREE.Mesh(new THREE.BoxGeometry(220, 7, 22), matDeck);
  nwBridge.position.set(-410, 118, -335);
  nwBridge.rotation.y = 0.55;
  group.add(nwBridge);

  // --- 3. NORTH-EAST: SUNKEN ARSENAL CANYON ---
  addSpire(360, -320, 42, 145, matRuin, glowAmber);
  addSpire(500, -420, 34, 185, matRuin, glowAmber);
  const wreck = new THREE.Mesh(new THREE.BoxGeometry(46, 22, 150), matRuin);
  wreck.position.set(420, 92, -370);
  wreck.rotation.set(0.18, -0.5, 0.24);
  group.add(wreck);
  const wreckGlow = new THREE.Mesh(new THREE.BoxGeometry(12, 8, 24), glowAmber);
  wreckGlow.position.set(420, 102, -370);
  group.add(wreckGlow);

  // --- 4. SOUTH-WEST: TEMPEST ARCHIPELAGO ---
  addSpire(-360, 310, 28, 220, matCyanTower, glowCyan);
  addSpire(-490, 410, 30, 245, matCyanTower, glowCyan);
  addSpire(-260, 440, 26, 190, matCyanTower, glowCyan);
  addSpire(-530, 220, 28, 185, matCyanTower, glowCyan);
  const conduit = new THREE.Mesh(new THREE.BoxGeometry(210, 4, 4), glowCyan);
  conduit.position.set(-425, 165, 360);
  conduit.rotation.y = -0.65;
  group.add(conduit);

  // --- 5. SOUTH-EAST: ORBITAL ELEVATOR CITADEL (WORLD BOSS DOMAIN) ---
  addSpire(420, 380, 68, 360, matCrimsonTower, glowCrimson);
  for (const ry of [125, 210, 290]) {
    const collar = new THREE.Mesh(new THREE.TorusGeometry(64, 6, 4, 14), matDeck);
    collar.rotation.x = Math.PI * 0.5;
    collar.position.set(420, ry, 380);
    group.add(collar);
  }
  addSpire(280, 480, 32, 165, matCrimsonTower, glowCrimson);
  addSpire(540, 270, 34, 175, matCrimsonTower, glowCrimson);

  // Outer Perimeter Watchtowers
  addSpire(0, -560, 34, 190, matAmberTower, glowAmber);
  addSpire(0, 560, 34, 190, matCyanTower, glowCyan);
  addSpire(-620, 0, 34, 180, matCyanTower, glowCyan);
  addSpire(620, 0, 34, 180, matAmberTower, glowAmber);

  // --- 6. SUPERSONIC AERIAL BOOST GATES (Connects all 5 zones!) ---
  const gateDefs: Array<{ id: string; pos: [number, number, number]; target: [number, number, number]; color: string }> = [
    { id: 'gate_nw', pos: [-165, 118, -145], target: [-340, 140, -280], color: '#ff9d2e' },
    { id: 'gate_ne', pos: [175, 112, -165], target: [360, 130, -320], color: '#ffd23f' },
    { id: 'gate_sw', pos: [-185, 128, 165], target: [-360, 155, 310], color: '#3ef0d0' },
    { id: 'gate_se', pos: [195, 136, 185], target: [420, 170, 380], color: '#ff3b4e' },
    { id: 'gate_north_ring', pos: [0, 148, -365], target: [360, 148, -320], color: '#3ef0d0' },
    { id: 'gate_south_ring', pos: [0, 154, 365], target: [420, 170, 380], color: '#ffd23f' },
  ];
  for (const gd of gateDefs) {
    const pos = new THREE.Vector3(...gd.pos);
    const dirVec = new THREE.Vector3(...gd.target).sub(pos).normalize();
    const mesh = buildBoostGateMesh(gd.color);
    mesh.position.copy(pos);
    mesh.lookAt(pos.clone().add(dirVec));
    group.add(mesh);
    boostGates.push({ id: gd.id, pos, dir: dirVec, mesh, cooldown: 0 });
  }

  // --- 7. DISTANT LIVING SKY-TRAFFIC SHUTTLES ---
  const shuttleMat = new THREE.MeshBasicMaterial({ color: 0xffe4a8 });
  for (let i = 0; i < 6; i++) {
    const shuttle = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.5, 8.5), shuttleMat);
    group.add(shuttle);
    trafficShuttles.push({
      mesh: shuttle,
      center: new THREE.Vector3(i % 2 === 0 ? -360 : 0, 0, i % 2 === 0 ? -320 : 0),
      radius: 170 + i * 55,
      speed: (i % 2 === 0 ? 1 : -1) * (0.14 + i * 0.025),
      y: 120 + (i % 3) * 42,
      phase: i * 1.2,
    });
  }

  // Pixel Starfield (fades in smoothly during dusk/night!)
  const starCount = 140;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.random() * Math.PI * 0.42;
    const r = 1180;
    starPos[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
    starPos[i * 3 + 1] = Math.cos(phi) * r;
    starPos[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({
    color: 0xe6f4ff,
    size: 2.2,
    sizeAttenuation: false,
    transparent: true,
    opacity: 0,
    fog: false,
  });
  const starField = new THREE.Points(starGeo, starMat);
  group.add(starField);

  // Tempest Archipelago Pixel Rain (only visible inside storm zone x<-60 && z>60!)
  const rainCount = 120;
  const rainOffsets = new Float32Array(rainCount * 3);
  for (let i = 0; i < rainCount; i++) {
    rainOffsets[i * 3] = (Math.random() - 0.5) * 140;
    rainOffsets[i * 3 + 1] = (Math.random() - 0.5) * 90;
    rainOffsets[i * 3 + 2] = (Math.random() - 0.5) * 140;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainOffsets, 3));
  const rainMat = new THREE.PointsMaterial({
    color: 0xaef4ff,
    size: 2.0,
    sizeAttenuation: false,
    transparent: true,
    opacity: 0.72,
    fog: false,
  });
  const rainPoints = new THREE.Points(rainGeo, rainMat);
  rainPoints.visible = false;
  group.add(rainPoints);

  // Dynamic Biome Atmosphere + Day/Sunset/Night Cycle + Cinematic Eclipse Support
  let eclipseAmount = 0;
  const eclipseColor = new THREE.Color(0x090e1c);
  const desiredFog = new THREE.Color(0x8fa1ad);
  const desiredSun = new THREE.Color(0xffd28f);
  const duskTint = new THREE.Color(0xe07b55);
  const nightTint = new THREE.Color(0x16243b);
  let timeOfDay = 0.18; // Start in crisp bright morning daylight!
  let lightningTimer = 5.5;
  let lightningFlash = 0;

  const setCinematicEclipse = (amount: number, tintHex?: string) => {
    eclipseAmount = Math.max(0, Math.min(1, amount));
    if (tintHex) eclipseColor.set(tintHex).multiplyScalar(0.16);
    else eclipseColor.setHex(0x090e1c);
  };

  let simTime = 0;
  const update = (dt: number, playerPos: THREE.Vector3) => {
    simTime += dt;
    timeOfDay = (timeOfDay + dt / 180) % 1; // 3-minute full Day -> Sunset -> Night cycle!
    skyDome.position.copy(playerPos);
    starField.position.copy(playerPos);
    cloudTex.offset.x += dt * 0.014;
    cloudTex.offset.y += dt * 0.007;
    cloudHighTex.offset.x -= dt * 0.009;
    orbitalRing.rotation.z += dt * 0.008;

    // Spin wind turbines, boost gates, and living sky-traffic shuttles!
    for (const r of turbines) r.rotation.z -= dt * 1.4;
    for (const g of boostGates) {
      g.mesh.rotation.z += dt * 0.85;
      if (g.cooldown > 0) g.cooldown = Math.max(0, g.cooldown - dt);
    }
    for (const st of trafficShuttles) {
      const a = simTime * st.speed + st.phase;
      const nx = st.center.x + Math.cos(a) * st.radius;
      const nz = st.center.z + Math.sin(a) * st.radius;
      const nextX = st.center.x + Math.cos(a + 0.05 * Math.sign(st.speed)) * st.radius;
      const nextZ = st.center.z + Math.sin(a + 0.05 * Math.sign(st.speed)) * st.radius;
      st.mesh.position.set(nx, st.y, nz);
      st.mesh.lookAt(nextX, st.y, nextZ);
    }

    // Tempest Archipelago Pixel Rain & occasional lightning flash!
    const inTempest = playerPos.x < -60 && playerPos.z > 60;
    rainPoints.visible = inTempest;
    if (inTempest) {
      rainPoints.position.copy(playerPos);
      const rAttr = rainGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < rainCount; i++) {
        let ry = rAttr.getY(i) - dt * 125;
        if (ry < -45) ry += 90;
        rAttr.setY(i, ry);
      }
      rAttr.needsUpdate = true;

      lightningTimer -= dt;
      if (lightningTimer <= 0) {
        lightningTimer = 4.5 + Math.random() * 6;
        lightningFlash = 1.0;
      }
    }
    lightningFlash = Math.max(0, lightningFlash - dt * 5.2);

    // Dynamic Biome Atmosphere Shifting (smooth fog & sun blend!)
    const baseDist = Math.hypot(playerPos.x, playerPos.z);
    if (baseDist < 170) {
      desiredFog.setHex(0x9ea8b0);
      desiredSun.setHex(0xffd99c);
    } else if (playerPos.x < 0 && playerPos.z < 0) {
      desiredFog.setHex(0xb88b68); // NW Golden Sky-Spire
      desiredSun.setHex(0xffc982);
    } else if (playerPos.x >= 0 && playerPos.z < 0) {
      desiredFog.setHex(0x9e5948); // NE Sunset Canyon
      desiredSun.setHex(0xff9f68);
    } else if (playerPos.x < 0 && playerPos.z >= 0) {
      desiredFog.setHex(0x3a5469); // SW Storm Tempest
      desiredSun.setHex(0xa8d6f0);
    } else {
      desiredFog.setHex(0x283652); // SE Deep Orbital Twilight
      desiredSun.setHex(0x9ec8ff);
    }

    // Apply Day / Sunset (0.45..0.65) / Night (0.65..1.0) cycle modulation!
    let duskAmt = 0;
    let nightAmt = 0;
    if (timeOfDay >= 0.45 && timeOfDay < 0.65) {
      duskAmt = Math.sin(((timeOfDay - 0.45) / 0.2) * Math.PI);
      nightAmt = Math.max(0, (timeOfDay - 0.55) / 0.1) * 0.65;
    } else if (timeOfDay >= 0.65) {
      nightAmt = timeOfDay > 0.9 ? ((1 - timeOfDay) / 0.1) * 0.85 : 0.85;
    }

    desiredFog.lerp(duskTint, duskAmt * 0.55).lerp(nightTint, nightAmt * 0.78);
    desiredSun.lerp(duskTint, duskAmt * 0.4).lerp(new THREE.Color(0x6b92d6), nightAmt * 0.7);
    starMat.opacity = Math.max(0, Math.min(0.95, (nightAmt - 0.15) * 1.15 + eclipseAmount * 0.7));

    curFogColor.lerp(desiredFog, Math.min(1, dt * 1.6));
    dir.color.lerp(desiredSun, Math.min(1, dt * 1.6));

    const finalFog = curFogColor.clone().lerp(eclipseColor, eclipseAmount * 0.9);
    if (lightningFlash > 0.1) {
      finalFog.lerp(new THREE.Color(0xdcf6ff), lightningFlash * 0.35);
    }
    fog.color.copy(finalFog);
    (scene.background as THREE.Color).copy(finalFog);
    const skyTint = new THREE.Color(0xffffff)
      .lerp(new THREE.Color(0xffb584), duskAmt * 0.35)
      .lerp(new THREE.Color(0x1b2b4a), nightAmt * 0.78)
      .lerp(new THREE.Color(0x161f33), eclipseAmount * 0.85);
    skyDomeMat.color.copy(skyTint);
    hemi.intensity = (1.0 - nightAmt * 0.38) * (1 - eclipseAmount * 0.45);
    dir.intensity = (1.4 - nightAmt * 0.45 + lightningFlash * 2.1) * (1 - eclipseAmount * 0.55);
  };

  return {
    group,
    cloudLayerMain,
    cloudLayerHigh,
    orbitalRing,
    colliders,
    walkableDecks,
    boostGates,
    worldRadius: 880,
    getTerrainHeight: sampleOpenWorldTerrain,
    getTerrainNormal: sampleOpenWorldTerrainNormal,
    getTimeOfDay: () => timeOfDay,
    setCinematicEclipse,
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
