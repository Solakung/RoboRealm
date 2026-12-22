import { InputManager } from '../engine/inputManager';

/**
 * Multi-touch Pixel Virtual Joystick, Drag-Aim Surface, and Tactile Action Buttons
 * for smooth play on phones and tablets.
 */
export class TouchControlsUI {
  private container: HTMLElement;
  private input: InputManager;
  private stickTouchId: number | null = null;
  private lookTouchId: number | null = null;
  private lastLookX = 0;
  private lastLookY = 0;

  constructor(container: HTMLElement, input: InputManager) {
    this.container = container;
    this.input = input;
    this.render();
  }

  public setVisible(visible: boolean): void {
    this.container.classList.toggle('hidden', !visible);
  }

  private render(): void {
    this.container.innerHTML = `
      <div id="touch-look" class="touch-look-zone"></div>
      <div id="touch-stick" class="touch-stick-zone">
        <div id="touch-knob" class="touch-stick-knob"></div>
      </div>
      <div class="touch-alt-col">
        <button id="tbtn-up" class="touch-px-btn" style="width:52px;height:44px;">UP</button>
        <button id="tbtn-down" class="touch-px-btn" style="width:52px;height:44px;">DN</button>
        <button id="tbtn-over" class="touch-px-btn blade" style="width:52px;height:44px;border-color:#ff4cf0;">OVR</button>
      </div>
      <div class="touch-btn-pad">
        <button id="tbtn-dash" class="touch-px-btn">DASH</button>
        <button id="tbtn-boost" class="touch-px-btn">BOOST</button>
        <button id="tbtn-blade" class="touch-px-btn blade">BLADE</button>
        <button id="tbtn-cam" class="touch-px-btn">CAM</button>
        <button id="tbtn-fire" class="touch-px-btn fire">FIRE</button>
        <button id="tbtn-missile" class="touch-px-btn missile">MISSILE</button>
      </div>
    `;

    const stick = this.container.querySelector('#touch-stick') as HTMLElement;
    const knob = this.container.querySelector('#touch-knob') as HTMLElement;
    const lookZone = this.container.querySelector('#touch-look') as HTMLElement;

    const updateStick = (clientX: number, clientY: number) => {
      const rect = stick.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      const maxR = rect.width * 0.38;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxR) {
        dx = (dx / dist) * maxR;
        dy = (dy / dist) * maxR;
      }
      knob.style.transform = `translate(${Math.round(dx)}px, ${Math.round(dy)}px)`;
      this.input.setTouchStick(dx / maxR, -dy / maxR);
    };

    stick.addEventListener('touchstart', (e) => {
      e.preventDefault();
      if (this.stickTouchId === null && e.changedTouches.length > 0) {
        const touch = e.changedTouches[0];
        this.stickTouchId = touch.identifier;
        updateStick(touch.clientX, touch.clientY);
      }
    }, { passive: false });

    stick.addEventListener('touchmove', (e) => {
      e.preventDefault();
      for (let i = 0; i < e.changedTouches.length; i++) {
        const touch = e.changedTouches[i];
        if (touch.identifier === this.stickTouchId) {
          updateStick(touch.clientX, touch.clientY);
        }
      }
    }, { passive: false });

    const resetStick = (e: TouchEvent) => {
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === this.stickTouchId) {
          this.stickTouchId = null;
          knob.style.transform = 'translate(0px, 0px)';
          this.input.setTouchStick(0, 0);
        }
      }
    };
    stick.addEventListener('touchend', resetStick);
    stick.addEventListener('touchcancel', resetStick);

    // Right-side drag aim
    lookZone.addEventListener('touchstart', (e) => {
      e.preventDefault();
      if (this.lookTouchId === null && e.changedTouches.length > 0) {
        const touch = e.changedTouches[0];
        this.lookTouchId = touch.identifier;
        this.lastLookX = touch.clientX;
        this.lastLookY = touch.clientY;
      }
    }, { passive: false });

    lookZone.addEventListener('touchmove', (e) => {
      e.preventDefault();
      for (let i = 0; i < e.changedTouches.length; i++) {
        const touch = e.changedTouches[i];
        if (touch.identifier === this.lookTouchId) {
          this.input.addTouchLook(touch.clientX - this.lastLookX, touch.clientY - this.lastLookY);
          this.lastLookX = touch.clientX;
          this.lastLookY = touch.clientY;
        }
      }
    }, { passive: false });

    const endLook = (e: TouchEvent) => {
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === this.lookTouchId) {
          this.lookTouchId = null;
        }
      }
    };
    lookZone.addEventListener('touchend', endLook);
    lookZone.addEventListener('touchcancel', endLook);

    // Hold buttons
    const bindHold = (id: string, key: 'fire' | 'missile' | 'boost' | 'up' | 'down') => {
      const el = this.container.querySelector(`#${id}`) as HTMLElement;
      const down = (e: Event) => {
        e.preventDefault();
        el.classList.add('pressed');
        this.input.setTouchButton(key, true);
      };
      const up = (e: Event) => {
        e.preventDefault();
        el.classList.remove('pressed');
        this.input.setTouchButton(key, false);
      };
      el.addEventListener('touchstart', down, { passive: false });
      el.addEventListener('touchend', up, { passive: false });
      el.addEventListener('touchcancel', up, { passive: false });
      el.addEventListener('mousedown', down);
      el.addEventListener('mouseup', up);
      el.addEventListener('mouseleave', up);
    };

    bindHold('tbtn-fire', 'fire');
    bindHold('tbtn-missile', 'missile');
    bindHold('tbtn-boost', 'boost');
    bindHold('tbtn-up', 'up');
    bindHold('tbtn-down', 'down');

    // Tap action buttons
    const bindTap = (id: string, action: 'quickBoost' | 'melee' | 'overdrive' | 'camera') => {
      const el = this.container.querySelector(`#${id}`) as HTMLElement;
      const trigger = (e: Event) => {
        e.preventDefault();
        el.classList.add('pressed');
        this.input.triggerAction(action);
        window.setTimeout(() => el.classList.remove('pressed'), 120);
      };
      el.addEventListener('touchstart', trigger, { passive: false });
      el.addEventListener('mousedown', trigger);
    };

    bindTap('tbtn-dash', 'quickBoost');
    bindTap('tbtn-blade', 'melee');
    bindTap('tbtn-over', 'overdrive');
    bindTap('tbtn-cam', 'camera');
  }
}
