import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newRun, compatible, restStats, reportData } from '../js/xbox-analysis.js';

test('reject unsupported mappings, truncated reports and identifiable Sony pads', () => {
  const pad = {connected:true, id:'Xbox', mapping:'standard', axes:Array(4), buttons:Array(16)};
  assert.ok(compatible(pad));
  for (const change of [{connected:false}, {id:'DualSense'}, {mapping:''}, {axes:[0,0]}, {buttons:[]}]) {
    assert.ok(!compatible({...pad, ...change}));
  }
});

test('missing tests, short rest sample and partial circle remain unknown', () => {
  const run = newRun();
  assert.ok(Object.values(reportData(run).results).every(v => v === null));
  assert.equal(restStats([[0,0]]), null);
  const s = run.sticks[0];
  s.rest = restStats(Array(100).fill([0,0]));
  for (let i=0; i<100; i++) s.add(0,1);
  assert.equal(s.error, null);
  assert.equal(reportData(run).results.left, null);
});

test('full sweeps, rest offset, peak and repeatability', () => {
  const run = newRun();
  const [a,b] = run.sticks;
  for (let i=0; i<720; i++) {
    const t = i*Math.PI/360;
    a.add(Math.sin(t), Math.cos(t));
    b.add(.7*Math.sin(t), .7*Math.cos(t));
  }
  assert.equal(a.coverage, 1);
  assert.ok(a.error < 1e-8);
  assert.ok(Math.abs(b.error - .3) < 1e-8);
  a.rest = restStats(Array(40).fill([.03,.04]));
  assert.equal(a.rest.peak, .05);
  b.rest = restStats(Array(40).fill([0,0]));
  assert.equal(reportData(run).results.left,true);
  assert.equal(reportData(run).results.right,null);
  a.rest = restStats(Array(40).fill([.08,0]));
  assert.equal(reportData(run).results.left,null);
});

test('require release, full trigger travel and distinct presses, preserve vibration verdict', () => {
  const run = newRun();
  const press = (i,value,t) => run.buttons[i].add({pressed:value>.5, value}, i===6,t);
  for (let i=0; i<=6; i++) {
    press(i,i===6 ? .7 : 1,0);
    press(i,0,20);
  }
  assert.equal(reportData(run).results.buttons,true);
  assert.equal(reportData(run).results.lt,null);
  press(0,1,80); press(0,0,90);
  assert.equal(reportData(run).presses[0],2);
  assert.equal(reportData(run).results.buttons,null);
  press(6,1,200);
  assert.equal(reportData(run).results.lt,null);
  press(6,0,300);
  run.vibration = false;
  assert.equal(reportData(run).results.lt,true);
  assert.equal(reportData(run).results.haptic,false);
});
