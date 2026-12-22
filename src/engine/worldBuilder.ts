import * as THREE from 'three';
import { SkyTheme } from '../types';
import { createCloudSeaTexture, createSkyDomeTexture, createStructureTexture } from './pixelTextures';

export interface PixelWorld {
  group: THREE.Group;
  cloudLayerMain: THREE.Mesh;
  cloudLayerHigh: THREE.Mesh;
  orbitalRing: THREE.Mesh;
  colliders: Array<{ x: number; z: number; radius: number; topY: number }>;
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
 * colossal distant Orbital Ring, and dithered pixel sky dome.
 */
export function buildPixelWorld(scene: THREE.Scene, theme: SkyTheme, isArena = false): PixelWorld {
  const group = new THREE.Group();
  scene.add(group);

  // Fog blends distant towers smoothly into the horizon
  scene.fog = new THREE.Fog(FOG_COLORS[theme], 240, 880);
  scene.background = new THREE.Color(FOG_COLORS[theme]);

  // Lighting
  const lc = LIGHT_CONFIG[theme];
  const hemi = new THREE.HemisphereLight(lc.hemiSky, lc.hemiGround, 0.95);
  group.add(hemi);

  const dir = new THREE.DirectionalLight(lc.sun, lc.sunInt);
  dir.position.set(160, 240, -140);
  group.add(dir);

  // Dithered Pixel Sky Dome (follows player)
  const skyTex = createSkyDomeTexture(theme);
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(950, 16, 12),
    new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false })
  );
  group.add(skyDome);

  // Colossal Orbital Ring arching across the upper sky
  const ringMat = new THREE.MeshBasicMaterial({
    color: theme === 'crimson' ? 0xff7f50 : theme === 'orbit' ? 0x6ce8ff : 0xc8d9e8,
    fog: false,
  });
  const orbitalRing = new THREE.Mesh(new THREE.TorusGeometry(620, 7.5, 6, 48), ringMat);
  orbitalRing.position.set(0, 110, -280);
  orbitalRing.rotation.set(Math.PI * 0.36, 0.25, 0.15);
  group.add(orbitalRing);

  // Cloud Sea Base Deck (y = -18)
  const cloudTex = createCloudSeaTexture(theme);
  const cloudLayerMain = new THREE.Mesh(
    new THREE.PlaneGeometry(2400, 2400),
    new THREE.MeshBasicMaterial({ map: cloudTex })
  );
  cloudLayerMain.rotation.x = -Math.PI * 0.5;
  cloudLayerMain.position.y = -18;
  group.add(cloudLayerMain);

  // High wispy pixel cloud bank (y = 290)
  const cloudHighTex = createCloudSeaTexture(theme);
  const cloudLayerHigh = new THREE.Mesh(
    new THREE.PlaneGeometry(2400, 2400),
    new THREE.MeshBasicMaterial({ map: cloudHighTex, transparent: true, opacity: 0.3, side: THREE.DoubleSide })
  );
  cloudLayerHigh.rotation.x = Math.PI * 0.5;
  cloudLayerHigh.position.y = 310;
  group.add(cloudLayerHigh);

  // Stratum Megastructure Spires rising out of the Cloud Sea
  const accent = theme === 'crimson' ? '#ff5e4d' : theme === 'orbit' ? '#3ef0d0' : '#ff9d2e';
  const spireTex = createStructureTexture(accent);
  const spireMat = new THREE.MeshLambertMaterial({ map: spireTex });
  const capMat = new THREE.MeshLambertMaterial({ color: 0x3b4959 });
  const beaconMat = new THREE.MeshBasicMaterial({ color: accent });

  const colliders: Array<{ x: number; z: number; radius: number; topY: number }> = [];

  if (isArena) {
    // Sky Colosseum: 8 symmetrical megastructure pylons forming a dramatic combat ring
    const pylonCount = 8;
    const ringRadius = 210;
    for (let i = 0; i < pylonCount; i++) {
      const a = (i / pylonCount) * Math.PI * 2;
      const px = Math.cos(a) * ringRadius;
      const pz = Math.sin(a) * ringRadius;
      const h = 155 + (i % 2) * 45;
      const w = 22;

      const tower = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), spireMat);
      tower.position.set(px, -20 + h * 0.5, pz);
      group.add(tower);

      const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 6, 5, w + 6), capMat);
      cap.position.set(px, -20 + h + 2.5, pz);
      group.add(cap);

      const light = new THREE.Mesh(new THREE.BoxGeometry(4, 10, 4), beaconMat);
      light.position.set(px, -20 + h + 9, pz);
      group.add(light);

      colliders.push({ x: px, z: pz, radius: w * 0.65, topY: -20 + h + 6 });
    }
  } else {
    // Open Cloudline Megastructures: deterministic scattered sky-spires, floating decks, and arches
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
      const tower = new THREE.Mesh(new THREE.BoxGeometry(s.w, s.h, s.w), spireMat);
      tower.position.set(s.x, -20 + s.h * 0.5, s.z);
      group.add(tower);

      const deck = new THREE.Mesh(new THREE.BoxGeometry(s.w + 10, 6, s.w + 10), capMat);
      deck.position.set(s.x, -20 + s.h + 3, s.z);
      group.add(deck);

      const mast = new THREE.Mesh(new THREE.BoxGeometry(3, 18, 3), beaconMat);
      mast.position.set(s.x, -20 + s.h + 15, s.z);
      group.add(mast);

      colliders.push({ x: s.x, z: s.z, radius: s.w * 0.62, topY: -20 + s.h + 6 });
    }

    // Floating pixel sky-bridge connecting two northern spires
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(330, 7, 16), capMat);
    bridge.position.set(5, 86, -165);
    group.add(bridge);
  }

  // Pixel Hangar floor/lighting is separate, this is pure flight world
  const update = (dt: number, playerPos: THREE.Vector3) => {
    skyDome.position.copy(playerPos);
    cloudTex.offset.x += dt * 0.015;
    cloudTex.offset.y += dt * 0.008;
    cloudHighTex.offset.x -= dt * 0.01;
    orbitalRing.rotation.z += dt * 0.012;
  };

  return { group, cloudLayerMain, cloudLayerHigh, orbitalRing, colliders, update };
}

/**
 * Builds the illuminated 3D pixel-art Hangar Bay backdrop for Mech Customization & Title turntable.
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

  // Rotating Turntable Platform
  const platform = new THREE.Group();
  group.add(platform);

  const pad = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 5.8, 0.8, 12), floorMat);
  pad.position.y = -4.7;
  platform.add(pad);

  const padRing = new THREE.Mesh(new THREE.TorusGeometry(5.1, 0.12, 4, 16), trimMat);
  padRing.rotation.x = Math.PI * 0.5;
  padRing.position.y = -4.28;
  platform.add(padRing);

  // Outer Hangar Floor & Back Bay Walls
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), floorMat);
  floor.rotation.x = -Math.PI * 0.5;
  floor.position.y = -5.1;
  group.add(floor);

  const backWall = new THREE.Mesh(new THREE.BoxGeometry(36, 22, 2), wallMat);
  backWall.position.set(0, 5.5, -14);
  group.add(backWall);

  // Side gantry pillars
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
