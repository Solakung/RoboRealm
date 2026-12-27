import { loadSaveData } from './storage';
import { RoboRealmEngine } from './engine/combatEngine';
import { TouchControlsUI } from './ui/touchControls';
import { AppUIController } from './ui/appUI';
import { audio } from './engine/audio';

const gameCanvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const hudCanvas = document.getElementById('hud-canvas') as HTMLCanvasElement;
const uiLayer = document.getElementById('ui-layer') as HTMLElement;
const touchLayer = document.getElementById('touch-layer') as HTMLElement;

const save = loadSaveData();

let uiController: AppUIController;

const engine = new RoboRealmEngine(gameCanvas, hudCanvas, save.loadout, {
  onRadio: (msg) => uiController?.showRadio(msg),
  onCombatEnd: (res) => uiController?.handleCombatEnd(res),
  onPauseToggle: () => uiController?.togglePause(),
  onOpenWorldDock: () => uiController?.handleOpenWorldDock(),
  onMapToggle: () => uiController?.toggleWorldMap(),
  onOpenWorldReward: (payload) => uiController?.handleOpenWorldReward(payload),
  onOpenWorldStatusChange: (status) => uiController?.handleOpenWorldStatus(status),
});

const touchUI = new TouchControlsUI(touchLayer, engine.getInputManager());
uiController = new AppUIController(uiLayer, engine, touchUI, save);

// Unlock Web Audio & optionally engage Pointer Lock on viewport click during gameplay
gameCanvas.addEventListener('click', () => {
  audio.unlock();
  if (!('ontouchstart' in window)) {
    engine.getInputManager().requestPointerLock();
  }
});

window.addEventListener(
  'pointerdown',
  () => {
    audio.unlock();
  },
  { once: true }
);
