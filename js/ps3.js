// Sony DualShock 3 / SIXAXIS USB. Only feature reads, no pairing or calibration writes.
// Protocol reference: SDL src/joystick/hidapi/SDL_hidapi_ps3.c (native PS3 state).
export const ps3Names = ['Croix', 'Rond', 'Carré', 'Triangle', 'L1', 'R1', 'L2', 'R2',
  'Select', 'Start', 'L3', 'R3', 'Haut', 'Bas', 'Gauche', 'Droite', 'PS'];
export const ps3Checks = {
  buttons: 'Boutons de façade', dpad: 'Croix directionnelle', shoulders: 'Boutons L1 / R1',
  system: 'Select / Start', clicks: 'Clics L3 / R3', haptic: 'Vibrations', lt: 'Gâchette L2',
  rt: 'Gâchette R2', left: 'Stick gauche', right: 'Stick droit', usb: 'Connecteur USB', ps: 'Touche PS'
};
const ps3Id = /dualshock\s*3|sixaxis|playstation(?:\(r\))?\s*3|054c.*0268|\bps3\b/i;
export function ps3Compatible(pad) {
  // Emulation can expose a generic XInput name. The operator must select it explicitly.
  return pad?.connected && pad.mapping === 'standard' && pad.axes.length >= 4 &&
    pad.buttons.length >= 16 && (ps3Id.test(pad.id) || !/dualsense|dualshock\s*4|playstation|054c|nintendo/i.test(pad.id));
}

// HIDInputReportEvent.data starts immediately AFTER the report ID.
// Bit indices for the 17 controls, relative to the first button byte.
const bits = [14,13,15,12,10,11,8,9,0,3,1,2,4,6,7,5,16];
// Linux hid-sony.c, byte 30 including the report ID. During charging only
// the status is reported. Do not silently substitute a full battery.
export function ps3Charge(code) {
  if (code === 0xee) return 'En charge';
  if (code === 0xef) return 'Charge complète';
  return ['Vide','Très faible','Faible','Moyenne','Élevée','Pleine'][code] ?? null;
}

export function decodePs3(reportId, data) {
  if (reportId !== 1 || data.byteLength < 48 || data.getUint8(0) === 0xff) return null;
  const byte = i => data.getUint8(i);
  const buttons = bits.map((bit, i) => {
    const pressed = !!(byte(1 + (bit >> 3)) & (1 << (bit % 8)));
    const value = i === 6 || i === 7 ? byte(11 + i) / 255 : Number(pressed);
    return { pressed, value };
  });
  const axes = [5,6,7,8].map(i => (byte(i) - 127.5) / 127.5);
  return { buttons, axes, charge:ps3Charge(byte(29)), id: 'PS3 · USB direct', index: -1, connected: true };
}

export class Ps3Usb {
  device = null;
  state = null;
  last = 0;
  onReport = event => {
    if (event.target !== this.device) return;
    const state = decodePs3(event.reportId, event.data);
    if (!state) return;
    this.state = state;
    this.last = performance.now();
  };
  async open() {
    const [device] = await navigator.hid.requestDevice({ filters: [{vendorId: 0x054c, productId: 0x0268}] });
    if (!device) return false;
    this.device = device;
    if (!device.opened) await device.open();
    device.addEventListener('inputreport', this.onReport);
    // F2 activates USB reporting. Some devices already stream, or reject F5.
    for (const id of [0xf2, 0xf5]) {
      try {
        await Promise.race([
          device.receiveFeatureReport(id),
          new Promise(resolve => setTimeout(resolve, 1200))
        ]);
      } catch { /* Wait for actual input below. */ }
    }
    const until = performance.now() + 3000;
    while (!this.state && performance.now() < until) {
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    if (!this.state) throw new Error('No PS3 input');
    return true;
  }
  read() {
    return this.device?.opened && performance.now() - this.last < 1000 ? this.state : null;
  }
  close() {
    const device = this.device;
    this.device = this.state = null;
    if (!device) return;
    device.removeEventListener('inputreport', this.onReport);
    if (device.opened) device.close().catch(() => {});
  }
}
