import { groups, names } from './xbox-analysis.js';

const el = id => document.getElementById('xb' + id);
const steps = {
  usb: ['Connecteur USB', 'fa-plug'],
  buttons: ['Boutons et gâchettes', 'fa-gamepad'],
  sticks: ['Sticks', 'fa-crosshairs'],
  haptic: ['Vibrations', 'fa-mobile-alt'],
  headphone: ['Prise casque', 'fa-headphones']
};
const labels = {pass:'Réussi', fail:'Échec', skip:'Ignoré', pending:'Non testé'};
const badges = {pass:'success', fail:'danger', skip:'secondary', pending:'secondary'};
const actions = ['fail','skip','pass','previous']; // A B X Y
const required = i => i >= 8 && i <= 11 ? 1 : 3;

export function freshPresses() {
  return names.map(() => ({count:0, since:null, peak:0, last:null, rapid:false}));
}

// Only count a full press/release cycle while this step is active. Navigation
// presses, contacts already held on entry and incomplete trigger travel do not count.
export function observeButton(key, i, down, value, now) {
  if (down) {
    if (key.since === null) {
      key.rapid ||= key.last !== null && now - key.last < 100;
      key.last = key.since = now;
      key.peak = 0;
    }
    key.peak = Math.max(value, key.peak);
  } else if (key.since !== null) {
    if ((i !== 6 && i !== 7) || (key.peak >= .95 && value <= .05)) key.count++;
    key.since = null;
  }
}
export function ready(keys) {
  return keys.every((k,i) => k.count >= required(i) && !k.rapid && k.since === null);
}

// Decisions made in the guided test take priority over live page estimates.
// A failed group never implies failure of every member of that group.
export function applyQuickResults(data, state) {
  if (!state.started) return data;
  const { outcomes, faults, keys } = state;
  const result = id => outcomes[id] === 'pass' ? true : outcomes[id] === 'fail' ? false : null;
  const results = {usb:result('usb'), headphone:result('headphone'), haptic:result('haptic')};
  const failedKeys = outcomes.buttons === 'fail' ? faults.buttons : [];
  for (const [group, ids] of Object.entries(groups)) {
    const bad = ids.some(i => failedKeys.includes(i));
    const done = ids.every(i => keys[i].count >= required(i) && !keys[i].rapid && keys[i].since === null);
    results[group] = bad ? false : outcomes.buttons === 'pass' || (outcomes.buttons === 'fail' && done) ? true : null;
  }
  for (const [i, side] of ['left','right'].entries()) {
    results[side] = outcomes.sticks === 'fail'
      ? faults.sticks.includes(i) ? false : data.results[side] : result('sticks');
  }
  return {...data, results, presses:keys.map(k => k.count), failedKeys:failedKeys.map(i => names[i]),
    warnings: data.warnings.filter(w => !/^(Appuis rapprochés|Commandes encore)/.test(w))};
}

export function createQuickTest(refresh) {
  const panel = el('QuickModal');
  const ids = Object.keys(steps);
  const items = Object.fromEntries(ids.map(id => [id, panel.querySelector('[data-id="' + id + '"]')]));
  const targets = names.map(() => el('Targets').appendChild(document.createElement('span')));
  let state, current, running = false, snapshot, shapes, blocked, previous, guard;
  let choosing = false;
  function reset() {
    state = { started:false, keys:freshPresses(), outcomes:{}, faults:{buttons:[],sticks:[]} };
    current = 'usb';
    choosing = false;
  }
  reset();

  function setup(id) {
    const item = items[id];
    const [title,icon] = steps[id];
    const section = item.firstElementChild;
    const body = section.firstElementChild;
    const header = document.createElement('h2');
    header.className = 'accordion-header';
    header.innerHTML = '<button type="button" class="accordion-button collapsed" aria-expanded="false" aria-controls="' +
      section.id + '"><i class="fas ' + icon + ' test-icon-' + id + '"></i><span class="flex-grow-1">' +
      title + '</span><span class="badge"></span></button>';
    header.firstElementChild.onclick = () => select(current === id ? null : id);
    item.prepend(header);
    if (id === 'buttons' || id === 'sticks') {
      const field = document.createElement('fieldset');
      field.className = 'border border-danger rounded p-2 mt-2';
      field.hidden = true;
      field.innerHTML = '<legend class="fs-6">Sélectionnez les commandes en défaut</legend>';
      const options = id === 'buttons' ? names : ['Stick gauche','Stick droit'];
      options.forEach((name,i) => {
        const input = document.createElement('input');
        input.className = 'btn-check';
        input.type = 'checkbox';
        input.id = 'xbFault-' + id + '-' + i;
        input.value = i;
        const label = document.createElement('label');
        label.htmlFor = input.id;
        label.className = 'btn btn-sm btn-outline-danger me-1 mb-1';
        label.textContent = name;
        field.append(input,label);
      });
      const confirm = document.createElement('button');
      confirm.type = 'button';
      confirm.className = 'btn btn-sm btn-danger mt-1 d-block';
      confirm.textContent = 'Confirmer le défaut';
      confirm.onclick = () => {
        state.faults[id] = [...field.querySelectorAll('input:checked')].map(n => Number(n.value));
        decide('fail', true);
      };
      field.onchange = () => { confirm.disabled = !field.querySelector('input:checked'); };
      field.append(confirm);
      body.append(field);
    }
    const bar = document.createElement('div');
    bar.className = 'd-flex flex-wrap gap-2 mt-2';
    for (const [action, label, style, glyph] of [
      ['pass','Réussi','success','check'],['fail','Échec','danger','times'],
      ['skip','Passer','outline-secondary','forward'],['retry','Recommencer','outline-primary','redo']
    ]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'btn btn-sm btn-' + style;
      button.dataset.action = action;
      button.innerHTML = '<i class="fas fa-' + glyph + ' me-1"></i>' + label;
      button.onclick = () => decide(action);
      bar.append(button);
    }
    body.append(bar);
  }
  ids.forEach(setup);

  function sync() {
    if (!running) return;
    const live = snapshot?.selected && !snapshot.lost;
    const busy = el('Report').disabled;
    el('QuickPdf').disabled = busy || choosing;
    const counts = {pass:0,fail:0,skip:0,pending:0};
    for (const id of ids) {
      const item = items[id];
      const status = state.outcomes[id] || 'pending';
      counts[status]++;
      const badge = item.querySelector('.badge');
      if (item.dataset.state !== status) {
        item.dataset.state = status;
        badge.className = 'badge text-bg-' + badges[status];
        badge.textContent = labels[status];
      }
      const unavailable = id === 'haptic' && el('Feel').disabled;
      item.querySelector('[data-action="pass"]').disabled = busy || !live || unavailable;
      item.querySelector('[data-action="fail"]').disabled = busy || !snapshot?.selected || unavailable;
      item.querySelector('[data-action="retry"]').disabled = busy || !live;
      item.querySelector('[data-action="skip"]').disabled = busy;
    }
    el('QuickSummary').textContent = counts.pass + (counts.pass === 1 ? ' réussi · ' : ' réussis · ') + counts.fail + ' en échec · ' +
      counts.skip + (counts.skip === 1 ? ' ignoré · ' : ' ignorés · ') + counts.pending + ' à faire';
    ['pass','fail','skip'].forEach((key,i) => {
      el('QuickBar').children[i].style.width = counts[key] * 100 / ids.length + '%';
    });
    el('Resume').hidden = !counts.skip;
    el('Instruction').textContent = snapshot?.lost ? 'Manette déconnectée. Les relevés sont conservés.'
      : !live ? 'Branchez la manette et appuyez sur A. Sélectionnez-la sur la page principale si nécessaire.'
      : !current ? 'Parcours terminé ou en pause. Ouvrez une étape pour la revoir.'
      : current === 'buttons' ? 'Sur cette étape, maintenez une touche 0,7 s pour utiliser un raccourci.'
      : 'Utilisez les boutons à l’écran ou les raccourcis de la manette.';
  }
  function paint() {
    let checked = 0;
    const alerts = [];
    state.keys.forEach((k,i) => {
      const done = k.count >= required(i) && !k.rapid;
      if (done) checked++;
      if (k.rapid) alerts.push(names[i]);
      const phase = done ? 'done' : String(Math.min(2,k.count));
      const text = names[i] + ' ' + k.count + '/' + required(i);
      if (targets[i].textContent !== text) targets[i].textContent = text;
      targets[i].classList.toggle('active-key',snapshot.run.buttons[i].down);
      targets[i].classList.toggle('rapid',k.rapid);
      if (targets[i].dataset.stage !== phase) targets[i].dataset.stage = phase;
      if (shapes[i].dataset.stage !== phase) shapes[i].dataset.stage = phase;
    });
    el('Progress').textContent = checked + ' / ' + names.length + ' validées';
    el('ButtonHint').textContent = alerts.length ? 'Appuis rapprochés sur ' + alerts.join(', ') + '. Recommencez lentement.' : '';
  }
  function select(id, replay = false) {
    current = id;
    choosing = false;
    previous = snapshot.run.buttons.map(b => b.down);
    blocked = [...previous];
    guard = performance.now() + 350;
    state.keys.forEach(k => { k.since = null; });
    for (const [key,item] of Object.entries(items)) {
      const open = key === id;
      const title = item.querySelector('.accordion-button');
      title.setAttribute('aria-expanded', String(open));
      title.classList.toggle('collapsed',!open);
      item.querySelector('.accordion-collapse').hidden = !open;
      const field = item.querySelector('fieldset');
      if (field) field.hidden = true;
    }
    if (id === 'buttons') paint();
    if (id === 'sticks') {
      el('Circle').click();
    }
    if (id === 'haptic' && (replay || !state.outcomes.haptic) && !el('Rumble').disabled) el('Rumble').click();
    sync();
    const viewport = panel.querySelector('.modal-body');
    viewport.scrollTop = 0;
    if (id && items[id].getBoundingClientRect().bottom > viewport.getBoundingClientRect().bottom) {
      viewport.scrollTop = items[id].getBoundingClientRect().top - viewport.getBoundingClientRect().top - 8;
    }
  }
  function decide(action, confirmed = false) {
    if (!running || !current || el('Report').disabled) return;
    const id = current;
    const index = ids.indexOf(id);
    if (action === 'previous') {
      if (index > 0) select(ids[index - 1]);
      return;
    }
    if (items[id].querySelector('[data-action="' + action + '"]').disabled) return;
    if (action === 'retry') {
      delete state.outcomes[id];
      if (id === 'buttons') state.keys = freshPresses();
      if (id === 'sticks') {
        for (const s of snapshot.run.sticks) {
          s.rest = null;
          s.bins.fill(0);
          s.filled = 0;
        }
        el('RestHint').textContent = '';
        refresh();
      }
      if (id in state.faults) state.faults[id] = [];
      select(id,true);
      return;
    }
    if (action === 'fail' && !confirmed && id in state.faults) {
      choosing = true;
      sync();
      const field = items[id].querySelector('fieldset');
      field.hidden = false;
      field.querySelectorAll('input').forEach(n => { n.checked = state.faults[id].includes(Number(n.value)); });
      field.onchange();
      field.scrollIntoView({block:'nearest'});
      return;
    }
    state.started = true;
    state.outcomes[id] = action;
    if (id === 'haptic') {
      el('Feel').selectedIndex = action === 'skip' ? 0 : action === 'pass' ? 1 : 2;
      el('Feel').onchange();
    }
    select(ids.slice(index+1).find(next => !state.outcomes[next]) ||
      ids.find(next => !state.outcomes[next]) || null);
  }
  el('Resume').onclick = () => {
    for (const key of ids) if (state.outcomes[key] === 'skip') delete state.outcomes[key];
    select(ids.find(id => !state.outcomes[id]));
  };
  function sample(time, pad) {
    if (!running || !current || choosing || !panel.classList.contains('show') || snapshot.lost) return;
    const buttons = snapshot.run.buttons;
    let changed = false;
    let action;
    for (let i=0;i<names.length;i++) {
      const down = buttons[i].down;
      const edge = previous[i] !== down;
      previous[i] = down;
      if (blocked[i]) {
        if (!down) blocked[i] = false;
        continue;
      }
      if (current === 'buttons') {
        const key = state.keys[i];
        observeButton(key, i, down, pad.buttons[i].value, time);
        if (down && i < 4 && time - key.since >= 700) action = actions[i];
        changed ||= edge;
      } else if (edge && down && i < 4 && performance.now() > guard) action = actions[i];
    }
    if (action) return decide(action);
    if (changed) {
      paint();
      if (ready(state.keys) && !state.outcomes.buttons) decide('pass');
    }
  }
  return {
    reset, sample, sync,
    connected(pad) {
      // Ignore the key that wakes the gamepad while the modal is open.
      if (running) blocked = pad.buttons.map(b => b.pressed || b.value > .15);
    },
    vibration(result) {
      if (result === null) {
        if (state.outcomes.haptic !== 'skip') delete state.outcomes.haptic;
      } else {
        state.outcomes.haptic = result ? 'pass' : 'fail';
      }
      sync();
    },
    update(value) { snapshot = value; },
    open(value, nodes) {
      snapshot = value;
      shapes = nodes;
      running = true;
      select(ids.find(id => !state.outcomes[id]) || null);
    },
    close() {
      running = false;
      shapes.forEach(n => n.removeAttribute('data-stage'));
    },
    report: data => applyQuickResults(data,state)
  };
}
