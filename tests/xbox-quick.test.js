import { test } from 'node:test';
import assert from 'node:assert/strict';
import { playTriggers, supportsImpulse } from '../js/xbox-peripherals.js';
import { newRun, reportData } from '../js/xbox-analysis.js';
import { applyQuickResults, freshPresses, observeButton, ready } from '../js/xbox-quick-test.js';

function press(keys, i, start, peak = 1, end = 0) {
  observeButton(keys[i], i, true, peak, start);
  observeButton(keys[i], i, true, peak, start + 40);
  observeButton(keys[i], i, false, end, start + 80);
}

test('complete all 16 controls with single clicks and three regular presses', () => {
  const keys = freshPresses();
  assert.equal(keys.length, 16);
  keys.forEach((key, i) => {
    const target = [8, 9, 10, 11].includes(i) ? 1 : 3;
    for (let n = 0; n < target; n++) {
      assert.equal(ready(keys), false);
      press(keys, i, n * 180);
    }
    assert.equal(key.count, target);
  });
  assert.equal(ready(keys), true);
  observeButton(keys[0], 0, true, 1, 650);
  assert.equal(ready(keys), false);
  observeButton(keys[0], 0, false, 0, 900);
  assert.equal(ready(keys), true);
});

test('triggers require full travel and release for every repetition', () => {
  const keys = freshPresses();
  for (const i of [6, 7]) {
    press(keys, i, 0, .94);
    press(keys, i, 200, 1, .06);
    assert.equal(keys[i].count, 0);
    press(keys, i, 400, .95, .05);
    assert.equal(keys[i].count, 1);
  }
});

test('rapid contacts prevent automatic success until a fresh test', () => {
  const keys = freshPresses();
  keys.forEach((k,i) => [0, 200, 400].forEach(t => press(keys, i, t)));
  assert.ok(ready(keys));
  press(keys, 3, 490);
  assert.ok(keys[3].rapid);
  assert.equal(ready(keys), false);
  assert.equal(freshPresses()[3].rapid, false);
});

test('report only names confirmed faults and leaves incomplete groups unknown', () => {
  const keys = freshPresses();
  press(keys, 8, 0);
  press(keys, 9, 200);
  const state = { started:true, keys, faults:{ buttons:[5], sticks:[1] },
    outcomes:{ usb:'pass', buttons:'fail', sticks:'fail', haptic:'skip', headphone:'pass' } };
  const data = applyQuickResults(reportData(newRun()), state);
  assert.deepEqual(data.failedKeys, ['RB']);
  assert.deepEqual(data.results, { usb:true, headphone:true, haptic:null, buttons:null, dpad:null,
    impulse:null, lights:null, microphone:null, shoulders:false, system:true, clicks:null, lt:null, rt:null, left:null, right:false });
});

test('skipping clears live estimates and never reports a failure', () => {
  const data = reportData(newRun());
  data.results.buttons = data.results.haptic = true;
  data.results.right = false;
  assert.equal(applyQuickResults(data, { started:false }), data);
  const state = { started:true, keys:freshPresses(), faults:{buttons:[2], sticks:[1]},
    outcomes:{ buttons:'skip', sticks:'skip', haptic:'skip' } };
  const skipped = applyQuickResults(data, state);
  assert.deepEqual(skipped.failedKeys, []);
  assert.ok(Object.values(skipped.results).every(r => r === null));
  assert.equal(data.results.buttons, true);
});

test('only drive the advertised trigger motors and stop after cancellation or preemption', async () => {
  const calls = [];
  const actuator = { effects:['dual-rumble'], async playEffect(type, settings) {
    calls.push([type, settings.leftTrigger, settings.rightTrigger]);
    return 'complete';
  } };
  const pad = { vibrationActuator:actuator };
  assert.equal(supportsImpulse(pad), false);
  assert.equal(await playTriggers(pad, () => true), false);
  assert.deepEqual(calls, []);
  actuator.effects.push('trigger-rumble');
  assert.equal(await playTriggers(pad, () => true), true);
  assert.deepEqual(calls, [['trigger-rumble',.7,0],['trigger-rumble',0,.7]]);
  assert.equal(await playTriggers(pad, () => calls.length < 3), false);
  assert.equal(calls.length, 3);
  actuator.playEffect = async () => 'preempted';
  assert.equal(await playTriggers(pad, () => true), false);
  actuator.playEffect = async () => { throw new Error('device lost'); };
  assert.equal(await playTriggers(pad, () => true), false);
});

test('headset mic, light and impulse triggers remain separate from the grip motors', () => {
  const state = { started:true, keys:freshPresses(), faults:{buttons:[],sticks:[]},
    outcomes:{ haptic:'pass', impulse:'fail', lights:'pass', headphone:'skip', microphone:'fail' } };
  const {results} = applyQuickResults(reportData(newRun()), state);
  assert.equal(results.haptic, true);
  assert.equal(results.impulse, false);
  assert.equal(results.lights, true);
  assert.equal(results.headphone, null);
  assert.equal(results.microphone, false);
});
