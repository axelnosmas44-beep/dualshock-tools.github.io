import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readBatteryHistory, assessPower, compareBattery } from '../js/sav-battery.js';
import { decodePs3 } from '../js/ps3.js';

test('a full battery or a low charge alone does not measure health', () => {
  for (const charge_level of [0,5,75,100]) {
    const data = assessPower({status:{charge_level,is_charging:true}});
    assert.equal(data.finding, 'Usure indéterminée');
    assert.equal(data.warning, false);
    assert.equal(data.charge, charge_level + ' % en charge');
  }
  assert.equal(assessPower({family:'Xbox'}).charge,'Non relevée');
  for (const millivolts of [1,0,65535,null]) assert.deepEqual(assessPower({millivolts}).details, []);
  assert.equal(assessPower({status:{charge_level:100,is_error:true}}).warning,true);
});

test('DS5 & Edge history, including a nonzero data view offset', () => {
  const view = new DataView(new ArrayBuffer(70),1);
  view.setUint16(41,527,true);
  view.setUint16(60,301,true);
  view.setUint8(58,2);
  const history = readBatteryHistory(view);
  assert.deepEqual(history,{charges:527,full:301,voltage:0,temperature:2,pmic:0});
  const data = assessPower({history,millivolts:3850});
  assert.equal(data.warning,true);
  assert.match(data.details.join(' '),/3,85 V.*527.*301.*température \(2\)/);
  assert.equal(assessPower({history:{...history,temperature:0}}).warning,false);
});

test('absent and unwritten telemetry never become evidence of good health', () => {
  const bytes = new Uint8Array(64).fill(255);
  const history = readBatteryHistory(new DataView(bytes.buffer));
  assert.equal(readBatteryHistory(new DataView(bytes.buffer,4)),null);
  assert.ok(Object.values(history).every(v=>v === null));
  assert.equal(assessPower({history}).finding,'Usure indéterminée');
});

test('PS3 direct USB only reports status while charging', () => {
  const view = new DataView(new ArrayBuffer(48));
  for (const [code,label] of [[0xee,'En charge'],[0xef,'Charge complète'],[3,'Moyenne'],[0xff,null]]) {
    view.setUint8(29,code);
    assert.equal(decodePs3(1,view).charge,label);
  }
});

test('separate capacity and runtime, including French decimals', () => {
  const measured = compareBattery('capacity','1200','1500');
  assert.equal(measured.percent,'80 %');
  assert.match(measured.description,/20 %/);
  const runtime = compareBattery('runtime','112,5','150');
  assert.equal(runtime.percent,'75 %');
  assert.equal(runtime.label,'Autonomie relative');
  assert.equal(compareBattery('none','',''),null);
  assert.equal(compareBattery('auto','',''),null);
});

test('reject incomplete or inconsistent values and avoid division by zero', () => {
  for (const [actual,reference] of [['1',''],['','100'],['90','0'],['-2','50'],['2e4','20000'],['110','100'],['NaN','40']]) {
    assert.ok(compareBattery('capacity',actual,reference).error);
  }
  assert.equal(compareBattery('runtime','125','100').percent,'125 %');
});
