// Sony DualShock 3 / SIXAXIS USB. Only streaming activation and reads, no pairing or calibration writes.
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
  if (!pad?.connected || pad.axes.length < 4 || pad.buttons.length < 16) return false;
  // Some Windows HID drivers expose the 17 Sony controls in native bit order.
  if (pad.mapping === '') return pad.buttons.length >= 17 && ps3Id.test(pad.id);
  return pad.mapping === 'standard' && (ps3Id.test(pad.id) ||
    !/dualsense|dualshock\s*4|playstation|054c|nintendo/i.test(pad.id));
}

export function ps3FromDriver(pad) {
  if (!ps3Compatible(pad)) return null;
  if (pad.mapping === 'standard') return pad;
  return { id:pad.id, index:pad.index, connected:true, axes:pad.axes.slice(0,4),
    buttons:bits.map(i=>pad.buttons[i]), vibrationActuator:pad.vibrationActuator, native:true };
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
  if (!data || data.byteLength < 48) return null;
  if (reportId === 0) {
    // Windows SIXAXIS/SXS feature 00 may keep or strip the leading zero.
    // Accept only a known state header, never arbitrary feature data.
    const start = data.getUint8(0) === 0 ? 1 : 0;
    if (data.byteLength < start+49 || ![0x3f,1].includes(data.getUint8(start))) return null;
    data = new DataView(data.buffer,data.byteOffset+start+1,48);
  } else if (reportId !== 1) return null;
  if (data.getUint8(0) === 0xff) return null;
  const byte = i => data.getUint8(i);
  const buttons = bits.map((bit, i) => {
    const pressed = !!(byte(1 + (bit >> 3)) & (1 << (bit % 8)));
    const value = i === 6 || i === 7 ? byte(11 + i) / 255 : Number(pressed);
    return { pressed, value };
  });
  const axes = [5,6,7,8].map(i => (byte(i) - 127.5) / 127.5);
  return { buttons, axes, charge:ps3Charge(byte(29)), id: 'PS3 · USB direct', index: -1, connected: true };
}

const wait = ms => new Promise(resolve=>setTimeout(resolve,ms));

export class Ps3Usb {
  device = null;
  state = null;
  last = 0;
  closed = false;
  received = false;
  source = '';
  onState = null;
  accept(reportId,data,source) {
    if (this.closed || !data) return false;
    this.received = true;
    const state = decodePs3(reportId,data);
    if (!state) return false;
    this.state = state;
    this.source = source;
    this.last = performance.now();
    this.onState?.(state);
    return true;
  }
  onReport = event => {
    if (event.target !== this.device) return;
    this.accept(event.reportId,event.data,'USB direct');
  };
  async pollSixaxis(device) {
    // One read at a time. Stop if native input starts or the session changes.
    while (this.device === device && device.opened && this.source !== 'USB direct') {
      try {
        const data = await device.receiveFeatureReport(0);
        if (this.device !== device || this.source === 'USB direct') return;
        if (!this.accept(0,data,'USB SIXAXIS')) return;
      } catch { return; }
      await wait(16);
    }
  }
  async open(onSelected) {
    const [device] = await navigator.hid.requestDevice({ filters: [{vendorId:0x054c,productId:0x0268}] });
    if (!device || this.closed) return false;
    this.device = device;
    onSelected?.();
    if (!device.opened) await device.open();
    if (this.closed) {
      if (device.opened) await device.close().catch(()=>{});
      return false;
    }
    device.addEventListener('inputreport',this.onReport);
    for (const id of [0xf2,0xf5]) {
      if (this.closed) return false;
      try { await Promise.race([device.receiveFeatureReport(id),wait(1200)]); }
      catch { /* Drivers may already be streaming or use feature 00. */ }
    }
    // Activation sequence adapted from lewy20041, DS3 Input & Report Inspector (MIT).
    // Only try it when native HID is silent. Both requests are volatile.
    if (!this.state && device.sendFeatureReport) {
      for (const mode of [3,2]) {
        if (this.closed) return false;
        try {
          await Promise.race([device.sendFeatureReport(0xf4,new Uint8Array([0x42,mode])),wait(600)]);
        } catch { /* Drivers may expose only the SIXAXIS poll instead. */ }
      }
    }
    if (!this.state) await wait(250);
    if (!this.state && !this.closed) void this.pollSixaxis(device);
    const until = performance.now()+3000;
    while (!this.closed && !this.state && performance.now()<until) await wait(50);
    if (this.closed) return false;
    if (!this.state) throw new Error(this.received ? 'format' : 'silent');
    return true;
  }
  read() {
    // Some devices report changes only. Idle time is not a disconnect.
    if (this.source === 'USB SIXAXIS' && performance.now()-this.last > 1500) return null;
    return this.device?.opened ? this.state : null;
  }
  close() {
    this.closed = true;
    this.onState = null;
    const device = this.device;
    this.device = this.state = null;
    if (!device) return;
    device.removeEventListener('inputreport',this.onReport);
    try { if (device.opened) device.close().catch(()=>{}); }
    catch { /* Device was already removed. */ }
  }
}

// Same-origin stream supplied only by the optional local Windows launcher.
export class Ps3Workshop extends Ps3Usb {
  controller = new AbortController();
  problem = '';
  async open(onSelected) {
    onSelected?.();
    const response = await fetch('./ds3',{method:'POST',headers:{'X-SAV-Device':'DS3'},
      signal:this.controller.signal,mode:'same-origin',redirect:'error',cache:'no-store'});
    if (!response.ok) {
      if (response.status===409) this.problem='La PS3 est déjà utilisée. Fermez l’autre session et réessayez.';
      throw new Error('local');
    }
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    this.device = {opened:true,removeEventListener(){},async close(){this.opened=false;}};
    const pump = async () => {
      try {
        while (!this.closed) {
          const {done,value} = await reader.read();
          if (done || this.closed) return;
          buffer += decoder.decode(value,{stream:true});
          let end;
          while ((end=buffer.indexOf('\n'))!==-1) {
            const item = JSON.parse(buffer.slice(0,end));
            buffer = buffer.slice(end+1);
            if (item.error) { this.problem=item.error; return; }
            if (!/^01[0-9a-f]{96}$/.test(item)) continue;
            const bytes = Uint8Array.from(item.slice(2).match(/../g),x=>parseInt(x,16));
            this.accept(1,new DataView(bytes.buffer),'Atelier WinUSB');
          }
          if (buffer.length>1024) return;
        }
      } catch { /* Interrupted stream. The next read signals disconnection. */ }
      finally { if (this.device) this.device.opened=false; }
    };
    void pump();
    while (!this.closed && this.device?.opened && !this.state) await wait(20);
    if (!this.state) throw new Error('local');
    return true;
  }
  close() {
    this.controller.abort();
    super.close();
  }
}
