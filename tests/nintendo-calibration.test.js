import test from 'node:test';
import assert from 'node:assert/strict';
import { steady,travel,decodeSlot,makeFile,readFile } from '../js/nintendo-calibration.js';
import { createLink,profile } from '../js/nintendo-protocol.js';

const ref={center:[2048,2048],plus:[1500,1500],minus:[1500,1500]};
const blank=Array(11).fill(255);
const sweep=Array.from({length:360},(_,i)=>[2060+Math.round(1420*Math.cos(i*Math.PI/180)),2020+Math.round(1400*Math.sin(i*Math.PI/180))]);
const pair=n=>[n&255,(n>>8)|((n&15)<<4),n>>4];
const factory=[1500,2048,1500,2048,1500,1500].flatMap(pair);

test('reject a moving stick, sparse samples, partial or implausible travel',()=>{
  const stable=Array(50).fill([2060,2020]);
  assert.deepEqual(steady(stable),[2060,2020]);
  assert.throws(()=>steady(stable.slice(0,20)));
  assert.throws(()=>steady([...stable,[2230,2020]]));
  assert.throws(()=>travel(sweep.slice(0,155),[2060,2020],ref,'L'));
  assert.throws(()=>travel(sweep,[2060,2020],{...ref,center:[1500,2048]},'L'));
});

for (const side of ['L','R']) test('backup and restore only a verified '+side+' slot',async()=>{
  const data={version:1,side,unit:'a',pid:8201,factory:side==='L'?factory.slice(0,9):factory.slice(9),user:blank};
  const bytes=travel(sweep,[2060,2020],ref,side);
  assert.deepEqual(decodeSlot(bytes,data),{center:[2060,2020],plus:[1420,1400],minus:[1420,1400]});
  const file=await makeFile(data);
  assert.deepEqual(await readFile(file,data,true),blank);
  assert.deepEqual(await readFile(file,{...data,user:bytes},false),blank);
  await assert.rejects(readFile(file,{...data,user:bytes},true));
  await assert.rejects(readFile(file,{...data,unit:'b'},false));
  await assert.rejects(readFile(file.replace('255','253'),data,false));
  await assert.rejects(readFile(await makeFile({...data,user:[1]}),data,false));
});

test('Switch 1 Pro writes only the selected user slot with positive ACK and verified readback',async t=>{
  const p=profile(1,'P'), device=new EventTarget(), hid=new EventTarget();
  const slots=new Uint8Array(22).fill(255), writes=[];
  let mode='ok';
  device.open=async()=>{device.opened=true;};
  device.close=async()=>{device.opened=false;};
  device.productId=p.pid;
  device.vendorId=0x057e;
  hid.requestDevice=async()=>[device];
  const saved=Object.getOwnPropertyDescriptor(globalThis,'navigator');
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{hid}});
  t.after(()=>{if(saved) Object.defineProperty(globalThis,'navigator',saved);else delete globalThis.navigator;});
  device.sendReport=async(id,b)=>{
    const cmd=b[9];
    const v=new DataView(new ArrayBuffer(48));
    const addr=b[10]+b[11]*256,n=b[14];
    v.setUint8(12,cmd===16?144:128);
    v.setUint8(13,cmd);
    if (cmd===2) {
      v.setUint8(16,3);
      v.setUint8(18,42);
    } else if (cmd===16) {
      v.setUint32(14,addr,true);
      v.setUint8(18,n);
      new Uint8Array(v.buffer,19,n).set(addr>=0x8000?slots.slice(addr-0x8010,addr-0x8010+n):factory.slice(addr-0x603d,addr-0x603d+n));
    } else if (cmd===17) {
      writes.push([addr,n]);
      if(mode==='ok') slots.set(b.slice(15,15+n),addr-0x8010);
      if(mode==='protected') v.setUint8(14,1);
    } else return;
    device.dispatchEvent(Object.assign(new Event('inputreport'),{reportId:33,data:v}));
  };
  const link=createLink(p,()=>{},()=>{});
  await link.open();
  const old=await link.snapshot('R'), next=travel(sweep,[2060,2020],ref,'R');
  await assert.rejects(link.snapshot('X'));
  await assert.rejects(link.storeStick(old,next,()=>false));
  await assert.rejects(link.storeStick({...old,unit:'different'},next,()=>true));
  await assert.rejects(link.storeStick(old,[1],()=>true));
  assert.deepEqual(writes,[]);
  mode='protected';
  await assert.rejects(link.storeStick(old,next,()=>true),/non confirmée/);
  mode='ignore';
  await assert.rejects(link.storeStick(old,next,()=>true),/relecture/);
  mode='ok';
  await link.storeStick(old,next,()=>true);
  assert.deepEqual(writes,Array(3).fill([0x801b,11]));
  assert.deepEqual([...slots],[...blank,...next]);
  assert.deepEqual(link.calibration.R.center,[2060,2020]);
  await assert.rejects(link.storeStick(old,next,()=>true));
  link.close();
  await assert.rejects(link.snapshot('L'));
  await assert.rejects(createLink(profile(2,'P'),()=>{},()=>{}).snapshot('R'));
});
