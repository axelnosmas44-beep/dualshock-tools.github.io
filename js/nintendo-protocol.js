// Nintendo Bluetooth input formats. See SAV-NINTENDO.md for protocol references.
// Offsets below exclude the report ID, as delivered by WebHID / BLE.
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const buttons = {
  Y:0, X:1, B:2, A:3, R:6, ZR:7, '−':8, '+':9, RS:10, LS:11, Home:12, Capture:13, C:14,
  Bas:16, Haut:17, Droite:18, Gauche:19, L:22, ZL:23, GR:24, GL:25
};
export function profile(generation, side) {
  const second = generation === 2;
  const pro = side === 'P';
  const left = side !== 'R';
  const right = side !== 'L';
  const pid = (second ? {L:0x2067,R:0x2066,P:0x2069} : {L:0x2006,R:0x2007,P:0x2009})[side];
  const bits = Object.fromEntries(Object.entries(buttons).filter(([key,bit]) => {
    if (bit >= 24) return pro && second;
    if (key === 'C') return second && right;
    return bit >= 16 || ['−','LS','Capture'].includes(key) ? left : right;
  }));
  if (!pro) Object.assign(bits, left ? {SL:21,SR:20} : {SL:5,SR:4});
  const label = pro ? 'Manette Pro Switch' + (second ? ' 2' : '')
    : 'Joy-Con' + (second ? ' 2' : '') + (left ? ' gauche' : ' droit');
  return { generation, second, side, pid, bits, label, pro, left, right, mouse:second && !pro,
    sides:pro ? ['L','R'] : [side] };
}

function pair(v, i) {
  return [v.getUint8(i) | ((v.getUint8(i+1) & 15) << 8), (v.getUint8(i+1) >> 4) | (v.getUint8(i+2) << 4)];
}
export function readCalibration(view, i, side) {
  if (!view || i+9 > view.byteLength) return null;
  const values = [0,3,6].map(k => pair(view,i+k));
  const [center, minus, plus] = side === 'L' ? [values[1],values[2],values[0]] : values;
  if (center.some((c,j) => c < 1000 || c > 3100 || minus[j] < 400 || plus[j] < 400 ||
    c - minus[j] < 0 || c + plus[j] > 4095)) return null;
  return {center,minus,plus};
}
function axes(raw, calibration) {
  return raw.map((v,i) => {
    const delta = v - (calibration?.center[i] ?? 2048);
    const span = (delta < 0 ? calibration?.minus[i] : calibration?.plus[i]) ?? 1500;
    return (i ? -1 : 1) * delta / span;
  });
}
const triple = (v, i, scale) => [0,2,4].map(d => v.getInt16(i+d,true) * scale);
export function unpack(p, v, calibration = {}) {
  if (!v || v.byteLength < (p.second ? 16 : 12)) return null;
  const offset = p.second ? 4 : 2;
  const mask = v.getUint32(offset,true);
  const pressed = Object.keys(p.bits).filter(k => mask & (1 << p.bits[k]));
  const sticks = {}, positions = {};
  for (const side of p.sides) {
    const raw = pair(v,(p.second ? 10 : 5) + (side === 'R' ? 3 : 0));
    if (raw.some(x => x !== 0) && raw.some(x => x !== 4095)) {
      positions[side] = raw;
      sticks[side] = axes(raw,calibration[side]);
    }
  }
  const motion = p.second ? 48 : 12;
  const imu = v.byteLength >= motion+12 && Array.from({length:6},(_,i) => v.getInt16(motion+i*2,true)).some(n => n !== 0 && n !== -1)
    ? { accel:triple(v,motion,1/4096), gyro:triple(v,motion+6,2000/32768) } : null;
  const mouse = p.mouse && v.byteLength >= 24 ? [v.getUint16(16,true),v.getUint16(18,true)] : null;
  let charge = null, millivolts = null;
  if (p.second) {
    const mv = v.byteLength >= 33 ? v.getUint16(31,true) : 0;
    if (mv >= 1000 && mv <= 5000) millivolts = mv;
  } else {
    const level = v.getUint8(1) >> 4;
    if (level <= 9) charge = ['Vide','Très faible','Moyenne','Élevée','Pleine'][level >> 1] + (level & 1 ? ' · en charge' : '');
  }
  return { pressed, sticks, positions, imu, mouse, charge, millivolts };
}

const serviceId = 'ab7de9be-89fe-49ad-828f-118f09df7fd0';
const commandId = '649d4ac9-8eb7-4e6c-af44-1ea54fe5f005';
const inputId = 'ab7de9be-89fe-49ad-828f-118f09df7fd2';
const neutral = [0,1,64,64];
const pulse = [0,0x71,0x40,0x5c];
// A late open or close must never close a newer session using the same handle.
const owners = new WeakMap();
const closing = new WeakMap();
export function createLink(p, onFrame, onLoss, onSelected = () => {}) {
  let device, characteristic, command, seq = 0, closed = false, started = false, pending;
  const calibration = {};
  const guard = () => {
    if (closed) throw new Error('Connexion fermée.');
  };
  function receive(view) {
    if (!closed && started) {
      const frame = unpack(p,view,calibration);
      if (frame) onFrame(frame);
    }
  }
  function hidInput(event) {
    const v = event.data;
    if (event.reportId === 0x30) receive(v);
    if (event.reportId !== 0x21 || !pending || v.byteLength<14 ||
        v.getUint8(13)!==pending.id) return;
    if (!(v.getUint8(12)&128)) return pending.resolve(null);
    if (pending.id === 0x10) {
      if (v.byteLength < 19+pending.size || v.getUint32(14,true)!==pending.address ||
          v.getUint8(18)!==pending.size) return;
      pending.resolve(new DataView(v.buffer,v.byteOffset+19,pending.size));
    } else if (pending.id === 2 && v.byteLength>=26) {
      pending.resolve(new DataView(v.buffer,v.byteOffset+14,12));
    } else if (pending.id===0x11 && v.byteLength>=15 && v.getUint8(12)===0x80) {
      pending.resolve(v.getUint8(14)===0);
    }
  }
  function bleInput(event) { receive(event.target.value); }
  function lost(event) {
    if (closed || (event.device || event.target) !== device) return;
    close();
    onLoss();
  }
  function release() {
    if (!device || owners.get(device) !== close) return;
    owners.delete(device);
    // Removing a device can invalidate the native handle before cleanup runs.
    try {
      if (p.second) {
        if (device.gatt?.connected) device.gatt.disconnect();
      } else if (device.opened) {
        const done = Promise.resolve(device.close()).catch(() => {});
        closing.set(device,done);
        done.then(() => { if (closing.get(device) === done) closing.delete(device); });
      }
    } catch { /* The browser has already dropped the device. */ }
  }
  function close() {
    if (closed) return;
    closed = true;
    pending?.resolve(null);
    if (!device) return;
    if (p.second) {
      characteristic?.removeEventListener('characteristicvaluechanged',bleInput);
      device.removeEventListener('gattserverdisconnected',lost);
    } else {
      navigator.hid.removeEventListener('disconnect',lost);
      device.removeEventListener('inputreport',hidInput);
    }
    release();
  }
  async function claim() {
    guard();
    onSelected(device);
    owners.set(device,close);
    if (p.second) device.addEventListener('gattserverdisconnected',lost);
    else navigator.hid.addEventListener('disconnect',lost);
    const previous = closing.get(device);
    if (previous) await previous;
    guard();
  }
  function checkOpened() {
    // The operator may have cancelled while the native connection was opening.
    if (closed && !owners.has(device)) {
      owners.set(device,close);
      release();
    }
    guard();
  }
  function hidCommand(id,...payload) {
    guard();
    const data = new Uint8Array(48);
    data.set([seq++ & 15,...neutral,...neutral,id,...payload]);
    return device.sendReport(1,data);
  }
  async function request(id,payload,address,size,timeout=1400) {
    guard();
    if (p.second || pending) throw new Error('Canal de calibration indisponible.');
    let resolve, timer;
    const result = new Promise(done=>{resolve=done;});
    pending = {id,address,size,resolve};
    try {
      timer = setTimeout(()=>resolve(null),timeout);
      hidCommand(id,...payload).catch(()=>resolve(null));
      return await result;
    } finally { clearTimeout(timer); pending=null; }
  }
  async function readBlock(address,size,timeout=400) {
    return request(0x10,[address&255,address>>8,0,0,size],address,size,timeout);
  }
  async function snapshot(side) {
    guard();
    if (!started || p.second || !p.sides.includes(side) || device.vendorId!==0x057e || device.productId!==p.pid)
      throw new Error('Seules les manettes Switch de première génération identifiées sont compatibles.');
    const info = await request(2,[]);
    if (!info || info.getUint8(2)!==({L:1,R:2,P:3})[p.side])
      throw new Error('Impossible de confirmer le modèle. Vérifiez la connexion.');
    const identity = [...new Uint8Array(info.buffer,info.byteOffset+4,6)];
    if (identity.every(b=>b===0) || identity.every(b=>b===255))
      throw new Error('Identifiant de manette absent.');
    const factory = await readBlock(side==='L'?0x603d:0x6046,9,1300);
    const user = await readBlock(side==='L'?0x8010:0x801b,11,1300);
    if (!user || !readCalibration(factory,0,side))
      throw new Error('Lecture des réglages impossible. Aucune écriture.');
    const bytes = v=>Array.from(new Uint8Array(v.buffer,v.byteOffset,v.byteLength));
    const hash = await crypto.subtle.digest('SHA-256',new Uint8Array(identity));
    guard();
    return {version:1,pid:p.pid,side,unit:Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join(''),
      factory:bytes(factory),user:bytes(user)};
  }
  async function storeStick(backup,next,canWrite) {
    const {side} = backup;
    const now = await snapshot(side);
    if (JSON.stringify(now)!==JSON.stringify(backup)) throw new Error('Réglage ou manette modifié. Recommencez la sauvegarde.');
    const valid = Array.isArray(next) && next.length===11 && next.every(x=>Number.isInteger(x)&&x>=0&&x<=255);
    const custom = valid && next[0]===0xb2 && next[1]===0xa1 && readCalibration(new DataView(Uint8Array.from(next).buffer),2,side);
    if (!valid || (!custom && !next.every(x=>x===255) && !next.every(x=>x===0)))
      throw new Error('Données de calibration invalides.');
    if (next.every((v,i)=>now.user[i]===v)) throw new Error('Réglage déjà présent. Aucune écriture effectuée.');
    if (!canWrite()) throw new Error('Connexion ou charge insuffisante.');
    // One 11-byte user slot only. Never erase a sector or write factory data.
    const ok = await request(0x11,[side==='L'?0x10:0x1b,0x80,0,0,11,...next]);
    if (ok!==true) throw new Error('Écriture non confirmée. Gardez le fichier et vérifiez sur console avant tout autre essai.');
    await wait(100);
    const check = await readBlock(side==='L'?0x8010:0x801b,11,1400);
    if (!check || !next.every((v,i)=>check.getUint8(i)===v))
      throw new Error('Échec de la relecture. Conservez la sauvegarde et vérifiez sur console.');
    calibration[side] = custom || readCalibration(new DataView(Uint8Array.from(now.factory).buffer),0,side);
  }
  function bleCommand(id,sub,...payload) {
    guard();
    return command.writeValueWithoutResponse(new Uint8Array([id,0x91,1,sub,0,payload.length,0,0,...payload]));
  }
  async function open() {
    if (!p.second) {
      if (!navigator.hid?.requestDevice) throw new Error('WebHID indisponible. Utilisez Chrome ou Edge sur PC.');
      [device] = await navigator.hid.requestDevice({filters:[{vendorId:0x057e,productId:p.pid}]});
      if (!device) throw new Error('Sélection annulée.');
      await claim();
      guard();
      if (!device.opened) await device.open();
      checkOpened();
      device.addEventListener('inputreport',hidInput);
      await hidCommand(3,0x30);
      const user = await readBlock(0x8010,22);
      const factory = await readBlock(0x603d,18);
      for (const side of p.sides) {
        const i = side === 'L' ? 0 : 11;
        const custom = user?.getUint16(i,true) === 0xa1b2 && readCalibration(user,i+2,side);
        calibration[side] = custom || readCalibration(factory,side === 'L' ? 0 : 9);
      }
      await hidCommand(0x40,1).catch(() => {});
      await hidCommand(0x48,1).catch(() => {});
      guard();
      started = true;
      return;
    }
    if (!navigator.bluetooth?.requestDevice) throw new Error('Web Bluetooth indisponible. Utilisez Chrome ou Edge sur PC avec Bluetooth LE.');
    const manufacturerData = [{companyIdentifier:0x0553,
      dataPrefix:new Uint8Array([0,0,0,0,0,p.pid & 255,p.pid >> 8]),
      mask:new Uint8Array([0,0,0,0,0,255,255])}];
    device = await navigator.bluetooth.requestDevice({filters:[{manufacturerData}],optionalServices:[serviceId]});
    await claim();
    guard();
    const server = await device.gatt.connect();
    checkOpened();
    const service = await server.getPrimaryService(serviceId);
    guard();
    command = await service.getCharacteristic(commandId);
    guard();
    characteristic = await service.getCharacteristic(inputId);
    guard();
    const flags = p.mouse ? 0x37 : 0x27;
    await bleCommand(12,2,flags,0,0,0);
    await bleCommand(12,4,flags,0,0,0);
    guard();
    characteristic.addEventListener('characteristicvaluechanged',bleInput);
    started = true;
    await characteristic.startNotifications();
    guard();
  }
  async function effect(key) {
    guard();
    if (key === 'lights') {
      const show = mask => p.second ? bleCommand(9,7,mask,0,0,0,0,0,0,0) : hidCommand(0x30,mask);
      for (const mask of [1,2,4,8,15]) { await show(mask); await wait(260); }
      await show(1);
    } else if (p.second) {
      await bleCommand(10,2,3,0,0,0);
    } else {
      const buzz = bytes => {
        guard();
        const data = new Uint8Array(48);
        data.set([seq++ & 15,...bytes,...bytes]);
        return device.sendReport(0x10,data);
      };
      try {
        for (let i=0;i<5;i++) { await buzz(pulse); await wait(75); }
      } finally { if (!closed) await buzz(neutral); }
    }
  }
  return {open,close,effect,calibration,snapshot,storeStick};
}
