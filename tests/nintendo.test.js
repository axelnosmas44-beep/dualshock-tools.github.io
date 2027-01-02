import test from 'node:test';
import assert from 'node:assert/strict';
import { profile, readCalibration, unpack, createLink } from '../js/nintendo-protocol.js';
import { art } from '../js/nintendo-art.js';

const view = size => new DataView(new ArrayBuffer(size+6),3,size);
function pack(v,i,x,y) {
  v.setUint8(i,x);
  v.setUint8(i+1,(x>>8)|(y<<4));
  v.setUint8(i+2,y>>4);
}

for (const [generation,side,pid,count] of [
  [1,'L',0x2006,11],[1,'R',0x2007,11],[1,'P',0x2009,18],
  [2,'L',0x2067,11],[2,'R',0x2066,12],[2,'P',0x2069,21]
]) {
  const p = profile(generation,side);
  test(p.label + ' exposes only the intended controls and one shape per key',()=>{
    const svgKeys = [...art(p).matchAll(/data-key="([^"]+)"/g)].map(m=>m[1]);
    assert.equal(p.pid,pid);
    assert.equal(new Set(Object.values(p.bits)).size,count);
    assert.deepEqual(svgKeys.sort(),Object.keys(p.bits).sort());
    assert.equal('SL' in p.bits,side!=='P');
    assert.equal('SR' in p.bits,side!=='P');
    assert.equal('C' in p.bits,generation===2 && side!=='L');
    assert.equal('GL' in p.bits,generation===2 && side==='P');
    assert.equal(p.mouse,generation===2 && side!=='P');
    const v = view(p.second ? 63 : 48);
    v.setUint32(p.second ? 4 : 2,0xffffffff,true);
    assert.deepEqual(unpack(p,v).pressed.sort(),svgKeys);
  });
}

test('Switch reads only the selected rail, stick, motion and coarse charge',()=>{
  const v = view(48);
  v.setUint8(1,0x71);
  v.setUint8(2,0x18);
  v.setUint8(3,0x10);
  v.setUint8(4,0x20);
  pack(v,5,1298,3548);
  pack(v,8,3548,548);
  v.setInt16(16,-4096,true);
  v.setInt16(18,16384,true);
  const a = unpack(profile(1,'L'),v), b = unpack(profile(1,'R'),v);
  assert.deepEqual(a.pressed,['SL']);
  assert.deepEqual(b.pressed,['A','Home','SR']);
  assert.deepEqual(a.sticks,{L:[-.5,-1]});
  assert.deepEqual(b.sticks,{R:[1,1]});
  assert.equal(b.charge,'Élevée · en charge');
  assert.equal(a.millivolts,null);
  assert.equal(a.imu.accel[2],-1);
  assert.equal(b.imu.gyro[0],1000);
  assert.equal(a.mouse,null);
  v.setUint8(1,0xf0);
  assert.equal(unpack(profile(1,'P'),v).charge,null);
});

test('Switch 2 report 05 distinguishes Pro rear keys, mouse, IMU and voltage',()=>{
  const v = view(63);
  v.setUint32(4,0x03004020,true);
  v.setUint16(16,1234,true);
  v.setUint16(18,5432,true);
  v.setUint16(31,3890,true);
  v.setInt16(48,4096,true);
  v.setInt16(56,-8192,true);
  pack(v,13,548,1298);
  const a = unpack(profile(2,'P'),v), b = unpack(profile(2,'R'),v);
  assert.deepEqual(a.pressed,['C','GR','GL']);
  assert.deepEqual(b.pressed,['C','SL']);
  assert.deepEqual(b.sticks,{R:[-1,.5]});
  assert.equal(a.mouse,null);
  assert.deepEqual(b.mouse,[1234,5432]);
  assert.equal(b.imu.accel[0],1);
  assert.equal(a.imu.gyro[1],-500);
  assert.equal(b.charge,null);
  assert.equal(a.millivolts,3890);
  v.setUint16(31,0xffff,true);
  assert.equal(unpack(profile(2,'L'),v).millivolts,null);
});

test('Absent or short packets cannot produce invented measurements',()=>{
  for (const g of [1,2]) {
    const p = profile(g,'R');
    assert.equal(unpack(p,view(g===1?11:15)),null);
    const d = unpack(p,view(g===1?12:16));
    assert.deepEqual(d.sticks,{});
    assert.equal(d.imu,null);
    assert.equal(d.mouse,null);
    assert.equal(d.millivolts,null);
  }
});

test('Stick calibration uses distinct layouts and rejects erased or implausible blocks',()=>{
  const v = view(18);
  pack(v,0,1450,1550);
  pack(v,3,2000,2100);
  pack(v,6,1300,1400);
  pack(v,9,2000,2100);
  pack(v,12,1300,1400);
  pack(v,15,1450,1550);
  const left = readCalibration(v,0,'L');
  assert.deepEqual(left,{center:[2000,2100],minus:[1300,1400],plus:[1450,1550]});
  assert.deepEqual(readCalibration(v,9,'R'),left);
  const frame = view(48);
  pack(frame,5,700,3650);
  assert.deepEqual(unpack(profile(1,'L'),frame,{L:left}).sticks.L,[-1,-1]);
  assert.equal(readCalibration(view(9),0,'L'),null);
  assert.equal(readCalibration(v,10,'R'),null);
  pack(v,9,4095,4095);
  assert.equal(readCalibration(v,9,'R'),null);
});

// Replace only the browser APIs for the duration of a test.
function browser(t, api) {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis,'navigator');
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:api});
  t.after(() => {
    if (descriptor) Object.defineProperty(globalThis,'navigator',descriptor);
    else delete globalThis.navigator;
  });
}
function hidDisconnect(hid,device) {
  hid.dispatchEvent(Object.assign(new Event('disconnect'),{device}));
}
test('WebHID loss during setup releases listeners once even when close fails',async t=>{
  const hid = new EventTarget(), device = new EventTarget();
  browser(t,{hid});
  hid.requestDevice = async () => [device];
  let losses = 0, closes = 0;
  device.open = async () => { device.opened = true; };
  device.close = () => { closes++; throw new Error('Already disconnected'); };
  device.sendReport = async () => {
    hidDisconnect(hid,{});
    assert.equal(losses,0);
    hidDisconnect(hid,device);
  };
  const session = createLink(profile(1,'L'),()=>assert.fail(),()=>losses++);
  await assert.rejects(session.open(),/fermée/);
  session.close();
  hidDisconnect(hid,device);
  assert.equal(losses,1);
  assert.equal(closes,1);
});

test('Switch 2 loss detaches stale frames and allows immediate reuse',async t=>{
  const device = new EventTarget(), rx = new EventTarget();
  browser(t,{bluetooth:{requestDevice:async()=>device}});
  let disconnects = 0, frames = 0, losses = 0;
  rx.startNotifications = async () => {};
  rx.value = view(63);
  const service = {getCharacteristic:async id=>id.startsWith('ab7d') ? rx : {writeValueWithoutResponse:async()=>{}}};
  device.gatt = {
    connect: async () => {
      device.gatt.connected = true;
      return { getPrimaryService:async()=>service };
    },
    disconnect: () => {
      disconnects++;
      device.gatt.connected = false;
      device.dispatchEvent(new Event('gattserverdisconnected'));
      throw new Error('Already disconnected');
    }
  };
  const connect = () => createLink(profile(2,'R'),()=>frames++,()=>losses++);
  const first = connect();
  await first.open();
  const send = () => rx.dispatchEvent(new Event('characteristicvaluechanged'));
  send();
  device.dispatchEvent(new Event('gattserverdisconnected'));
  send();
  assert.equal(losses,1);
  assert.equal(frames,1);
  const next = connect();
  await next.open();
  first.close();
  send();
  assert.equal(frames,2);
  assert.equal(disconnects,1);
  next.close();
  next.close();
  assert.equal(disconnects,2);
  assert.equal(losses,1);
});

test('Late completion of an abandoned HID open cannot close its replacement',async t=>{
  const hid = new EventTarget(), device = new EventTarget();
  browser(t,{hid});
  hid.requestDevice = async () => [device];
  let complete, signal, closes = 0;
  const opening = new Promise(resolve=>{signal=resolve;});
  device.open = () => new Promise(resolve=>{complete=resolve;signal();});
  device.close = async () => { closes++; device.opened=false; };
  device.sendReport = async (_,bytes) => {
    if (bytes[9]===0x10) throw new Error('Calibration unavailable');
  };
  const connect = () => createLink(profile(1,'L'),()=>{},()=>assert.fail());
  const first = connect();
  const result = first.open();
  await opening;
  first.close();
  device.open = async () => { device.opened=true; };
  const next = connect();
  await next.open();
  complete();
  await assert.rejects(result,/fermée/);
  assert.equal(closes,0);
  assert.equal(device.opened,true);
  next.close();
  assert.equal(closes,1);
});
