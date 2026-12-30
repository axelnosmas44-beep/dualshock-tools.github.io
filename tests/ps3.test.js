import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ps3Compatible, ps3Names, decodePs3 } from '../js/ps3.js';
import { newRun, reportData } from '../js/xbox-analysis.js';

test('native Sony USB layout, including DataView offset, triggers and axes', () => {
  const view = new DataView(new ArrayBuffer(55), 4, 48);
  for (const [pos, value] of [[5,0],[6,255],[7,127],[8,128],[17,255],[18,87]]) view.setUint8(pos, value);
  for (const [byte, mask, name] of [
    [1,1,'Select'],[1,2,'L3'],[1,4,'R3'],[1,8,'Start'],[1,16,'Haut'],[1,32,'Droite'],[1,64,'Bas'],[1,128,'Gauche'],
    [2,1,'L2'],[2,2,'R2'],[2,4,'L1'],[2,8,'R1'],[2,16,'Triangle'],[2,32,'Rond'],[2,64,'Croix'],[2,128,'Carré'],[3,1,'PS']
  ]) {
    view.setUint8(byte,mask);
    const {buttons,axes} = decodePs3(1,view);
    assert.deepEqual(ps3Names.filter((_,i) => buttons[i].pressed),[name]);
    assert.deepEqual(axes,[-1,1,-1/255,1/255]);
    assert.equal(buttons[6].value,1);
    assert.equal(buttons[7].value,87/255);
    view.setUint8(byte,0);
  }
  assert.equal(decodePs3(2,view),null);
  assert.equal(decodePs3(1,new DataView(new ArrayBuffer(38))),null);
  view.setUint8(0,255);
  assert.equal(decodePs3(1,view),null);
});

test('standard gamepad and driver remapping, reject unsuitable layouts', () => {
  const pad = {connected:true, mapping:'standard', axes:Array(4), buttons:Array(16)};
  for (const id of ['PLAYSTATION(R)3 Controller','Xbox 360 Controller (XInput)','054c:0268']) {
    assert.ok(ps3Compatible({...pad,id}));
    assert.ok(!ps3Compatible({...pad,id,mapping:''}));
  }
  for (const id of ['DualSense', 'DualShock 4','054c:09cc','Nintendo']) assert.ok(!ps3Compatible({...pad,id}));
  assert.ok(!ps3Compatible(null));
});

test('PS is optional, PS3 names are used and an incomplete press is not a defect', () => {
  const run = newRun(ps3Names);
  const read = () => reportData(run,ps3Names);
  assert.equal(read().results.ps,null);
  for (const i of [6,16]) {
    run.buttons[i].add({pressed:true,value:.55},i===6,100);
    run.buttons[i].add({pressed:false,value:0},i===6,200);
  }
  assert.equal(read().results.ps,true);
  assert.equal(read().results.lt,null);
  assert.ok(read().warnings.join().includes('L2'));
  assert.ok(read().measures.join().includes('L2 / R2'));
});
