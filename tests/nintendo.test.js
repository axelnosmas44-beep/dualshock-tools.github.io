import test from 'node:test';
import assert from 'node:assert/strict';
import { profile, readCalibration, unpack } from '../js/nintendo-protocol.js';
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
