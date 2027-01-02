import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ps3Compatible, ps3Names, decodePs3, ps3FromDriver, Ps3Usb } from '../js/ps3.js';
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

test('Windows SIXAXIS state with and without a leading zero and with a DataView offset',()=>{
  for (const prefix of [0,1]) {
    const data = new DataView(new ArrayBuffer(72),5,64);
    data.setUint8(prefix,0x3f);
    data.setUint8(prefix+3,64);
    data.setUint8(prefix+6,255);
    data.setUint8(prefix+18,100);
    const pad = decodePs3(0,data);
    assert.deepEqual(ps3Names.filter((_,i)=>pad.buttons[i].pressed),['Croix']);
    assert.equal(pad.axes[0],1);
    assert.equal(pad.buttons[6].value,100/255);
    data.setUint8(prefix,0x42);
    assert.equal(decodePs3(0,data),null);
    data.setUint8(prefix,0x3f);
    assert.equal(decodePs3(0,new DataView(data.buffer,5,prefix+48)),null);
  }
  assert.equal(decodePs3(0,new DataView(new ArrayBuffer(64))),null);
});

test('native Sony driver has its own button order; standard XInput is unchanged',()=>{
  const pad = {connected:true,id:'PLAYSTATION(R)3 Controller',mapping:'',index:0,
    axes:[0,0,.25,-.6],buttons:Array.from({length:17},(_,index)=>({index}))};
  const mapped = ps3FromDriver(pad);
  assert.deepEqual(mapped.buttons.map(b=>b.index),[14,13,15,12,10,11,8,9,0,3,1,2,4,6,7,5,16]);
  assert.deepEqual(mapped.axes,pad.axes);
  assert.equal(ps3FromDriver({...pad,id:'Generic USB Gamepad'}),null);
  assert.equal(ps3FromDriver({...pad,buttons:pad.buttons.slice(0,16)}),null);
  const xinput = {...pad,mapping:'standard',id:'Xbox 360 Controller (XInput)'};
  assert.equal(ps3FromDriver(xinput),xinput);
});

test('two USB events in one frame both arrive; idle direct USB stays open',()=>{
  const reader = new Ps3Usb();
  reader.device = {opened:true,removeEventListener(){},async close(){this.opened=false;}};
  const data = new DataView(new ArrayBuffer(48));
  const events = [];
  reader.onState = pad=>events.push(pad.buttons[0].pressed);
  const event = {target:reader.device,reportId:1,data};
  data.setUint8(2,64);
  reader.onReport(event);
  data.setUint8(2,0);
  reader.onReport(event);
  reader.last = performance.now()-3000;
  assert.ok(reader.read());
  reader.close();
  reader.onReport(event);
  assert.equal(reader.read(),null);
  assert.deepEqual(events,[true,false]);
});

test('SIXAXIS feature reader never overwrites newer USB input or a closed session',async()=>{
  for (const close of [true,false]) {
    const reader = new Ps3Usb();
    let complete;
    reader.device={opened:true,removeEventListener(){},async close(){this.opened=false;},
      receiveFeatureReport:()=>new Promise(resolve=>{complete=resolve;})};
    const pending = reader.pollSixaxis(reader.device);
    if (close) reader.close();
    else reader.accept(1,new DataView(new ArrayBuffer(48)),'USB direct');
    const data = new DataView(new ArrayBuffer(64));
    data.setUint8(0,63);
    data.setUint8(3,64);
    complete(data);
    await pending;
    if (close) assert.equal(reader.state,null);
    else assert.equal(reader.state.buttons[0].pressed,false);
  }
});

test('silent PS3 wakes with volatile F4 requests and starts reporting',async t=>{
  const saved=Object.getOwnPropertyDescriptor(globalThis,'navigator');
  const device=new EventTarget(), sent=[];
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{hid:{requestDevice:async()=>[device]}}});
  t.after(()=>{if(saved) Object.defineProperty(globalThis,'navigator',saved);else delete globalThis.navigator;});
  device.open=async()=>{device.opened=true;};
  device.close=async()=>{device.opened=false;};
  device.receiveFeatureReport=async()=>{};
  device.sendFeatureReport=async(id,b)=>{
    sent.push([id,...b]);
    if (b[1]===2) device.dispatchEvent(Object.assign(new Event('inputreport'),{reportId:1,data:new DataView(new ArrayBuffer(48))}));
  };
  const reader=new Ps3Usb();
  assert.equal(await reader.open(),true);
  assert.deepEqual(sent,[[244,66,3],[244,66,2]]);
  assert.ok(reader.read());
  reader.close();
});
