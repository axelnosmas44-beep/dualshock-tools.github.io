import { createBatteryPanel } from './sav-battery.js';
import { createSavPdf } from './sav-pdf.js';
import { encodeProduct, previewProduct } from './sav-barcode.js';

import { groups as standardGroups } from './xbox-analysis.js';

let groups = standardGroups;

let diagnostic = null;
const manualChecks = new Set();
const sonyChecks = {
  usb: 'Connecteur USB', buttons: 'Boutons', trackpad: 'Pavé tactile',
  imu: 'Capteurs de mouvement', adaptive: 'Gâchettes adaptatives',
  haptic: 'Vibrations', lights: 'Éclairage', speaker: 'Haut-parleur',
  headphone: 'Prise casque', microphone: 'Microphone',
  left: 'Stick gauche', right: 'Stick droit'
};
let checks = sonyChecks;
const statuses = ['Non testé', 'Conforme', 'Défaut', 'Non applicable'];
const el = id => document.getElementById('sav' + id);
const value = id => el(id).value.trim();
let device = null;
let importedRun;
let positions = '';
let power, focusPower = false;

const keyNames = {
  cross: 'Croix', circle: 'Rond', triangle: 'Triangle', square: 'Carré',
  l1: 'L1', r1: 'R1', l2: 'L2', r2: 'R2', l3: 'L3', r3: 'R3',
  up: 'Haut', down: 'Bas', left: 'Gauche', right: 'Droite',
  create: 'Create', options: 'Options', ps: 'PS', touchpad: 'Clic du pavé', mute: 'Sourdine'
};

function buildKeyPicker(importKeys = false) {
  const presses = diagnostic?.family === 'Xbox' ? null : diagnostic?.measured ? diagnostic.presses : device?.manager.quickTestPresses;
  const previous = diagnostic ? Array.from(el('Keys').querySelectorAll(':checked'), node => node.value) : [];
  const ds4 = device?.model === 'DS4';
  el('Keys').replaceChildren();
  el('PressHint').textContent = presses
    ? 'Le chiffre indique les appuis détectés pendant le test. Zéro peut aussi signifier que la touche n’a pas été essayée. Sélectionnez les défauts confirmés.'
    : 'Sélectionnez les touches en panne pour les nommer dans le PDF.';
  const options = diagnostic ? Object.entries(groups)
    .filter(([id, ids]) => ids.length > 1 && value(id) === 'Défaut')
    .flatMap(([, ids]) => ids.map(i => [String(i), diagnostic.names[i]])) : Object.entries(keyNames);
  for (const [key, name] of options) {
    if (ds4 && key === 'mute') continue;
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.autocomplete = 'off';
    input.id = 'savKey-' + key;
    input.className = 'btn-check';
    input.value = key === 'create' ? (ds4 ? 'Share' : device ? 'Create' : 'Share / Create') : name;
    const group = diagnostic && Object.keys(groups).find(id => groups[id].includes(Number(key)));
    const useGuided = importKeys && diagnostic?.failedKeys && !manualChecks.has(group);
    input.checked = (useGuided ? diagnostic.failedKeys : previous).includes(input.value);
    const label = document.createElement('label');
    label.htmlFor = input.id;
    label.className = 'btn btn-sm btn-outline-danger';
    label.textContent = input.value + (presses ? ' · ' + (presses[key] || 0) : '');
    el('Keys').append(input, label);
  }
}

// The preview and PDF use the same list, based on the latest operator choices.
function failures() {
  const keys = Array.from(el('Keys').querySelectorAll(':checked'), input => input.value);
  const failed = Object.entries(checks)
    .filter(([id]) => value(id) === 'Défaut')
    .map(([id, name]) => {
      const chosen = diagnostic ? keys.filter(k => groups[id]?.includes(diagnostic.names.indexOf(k))) : id === 'buttons' ? keys : [];
      return chosen.length ? (diagnostic ? 'Touches' : name) + ' (' + chosen.join(', ') + ')' : name;
    });
  if (value('PowerVerdict') === 'Défaut' && value('PowerMode') !== 'none') failed.push('Batterie');
  return failed;
}

function updateFailures() {
  const list = failures();
  el('Failures').hidden = !list.length;
  el('FailureList').textContent = list.join(' • ');
  el('ButtonDetails').hidden = diagnostic ? !el('Keys').childElementCount : value('buttons') !== 'Défaut';
}

function resetDraft() {
  power.reset();
  for (const id of ['Product', 'Case', 'Agent', 'Issue', 'Notes']) el(id).value = '';
  el('Format').selectedIndex = 0;
  updateProduct();
  el('Model').value = device?.name || '';
  el('Model').readOnly = !!device;
  el('Serial').value = device?.serial || '';
  el('Decision').selectedIndex = el('Action').selectedIndex = 0;
  el('Positions').textContent = positions = '';
  el('Error').textContent = '';
  importedRun = undefined;
  buildKeyPicker();
  for (const key of Object.keys(checks)) el(key).selectedIndex = 0;
  if (device?.model === 'DS4') {
    el('adaptive').selectedIndex = 3;
    el('microphone').selectedIndex = 3;
  }
}

export function setSavDevice(manager, name, serial) {
  // The DS4 driver returns a Bluetooth address, not the printed serial.
  if (!device && !manager) return;
  const model = manager?.getModel();
  device = manager ? { manager, model, name, serial: model === 'DS4' ? '' : serial?.replace(/[\0\uFFFD]/g, '').trim() } : null;
  el('PowerOpen').disabled = el('Open').disabled = !device;
  resetDraft();
}

function batterySource() {
  const manager = device?.manager;
  return {
    status: manager?.lastRawInput ? manager.batteryStatus : null,
    history: manager?.currentController?.batteryHistory,
    millivolts: manager?.currentController?.batteryMillivolts ?? diagnostic?.readVoltage?.(),
    ps3: diagnostic?.readCharge?.(), family: diagnostic?.family
  };
}

export function clearPadReport() {
  if (!diagnostic) return;
  diagnostic = null;
  groups = standardGroups;
  checks = sonyChecks;
  manualChecks.clear();
  buildChecks();
  resetDraft();
}

export function openPadReport(data) {
  const previous = diagnostic;
  diagnostic = data;
  groups = data.groups || standardGroups;
  if (!previous) {
    checks = diagnostic.checks;
    buildChecks();
    resetDraft();
  }
  if (!previous || previous.model !== data.model) el('Model').value = data.model;
  for (const [key, result] of Object.entries(data.results)) {
    if (!manualChecks.has(key)) el(key).selectedIndex = result === true ? 1 : result === false ? 2 : 0;
  }
  if (data.family === 'Xbox') {
    const standard = data.model === 'Xbox Series X|S';
    el('imu').disabled = standard;
    if (standard || !manualChecks.has('imu')) el('imu').selectedIndex = standard ? 3 : 0;
  }
  if (data.sixaxis && !manualChecks.has('haptic')) el('haptic').selectedIndex = 3;
  buildKeyPicker(true);
  showReport(data.focusBattery);
}

function showReport(batteryFirst = false) {
  focusPower = batteryFirst === true;
  power.start();
  const results = device?.manager.quickTestResults;
  if (results && results !== importedRun) {
    for (const [key, result] of Object.entries(results)) {
      if (!Object.hasOwn(checks, key)) continue;
      el(key).selectedIndex = result === true ? 1 : result === false ? 2 : 0;
    }
    importedRun = results;
    buildKeyPicker();
  }
  updateFailures();
  el('Source').textContent = device ? 'Connexion USB · ' + device.name :
    'Saisie manuelle sans connexion. Téléchargez le rapport avant de connecter une manette.';
  el('Hint').textContent = (results ? 'Dernier test rapide importé. ' : '') +
    'Vérifiez les résultats et complétez les contrôles effectués en magasin.';
  el('Measure').hidden = !device || device.model === 'VR2';
  el('XboxSummary').hidden = !diagnostic?.measured;
  el('Back').hidden = !diagnostic;
  el('Title').textContent = 'Rapport SAV · ' + (diagnostic?.family || 'Manette');
  if (diagnostic) {
    el('Source').textContent = diagnostic.measured ? 'Relevés ' + diagnostic.family + ' · Vérifiez le modèle et renseignez le numéro de série.' : diagnostic.family + ' · Saisie manuelle sans connexion';
    el('XboxSummary').textContent = [...diagnostic.measures, ...diagnostic.warnings].join('\n');
    el('Hint').textContent = 'Confirmez les résultats proposés. Les contrôles incomplets ou à vérifier restent « Non testé ». Choisissez « Défaut » pour préciser les touches en panne.';
  }
  bootstrap.Modal.getOrCreateInstance(el('Modal')).show();
}

function capture() {
  const manager = device?.manager;
  if (!manager?.lastRawInput) {
    el('Positions').textContent = 'Aucune mesure reçue. Réessayez après connexion.';
    return;
  }
  const { left, right } = manager.button_states.sticks;
  const axis = n => Math.round(n * 100) + ' %';
  const pair = s => 'X ' + axis(s.x) + '   Y ' + axis(s.y);
  positions = 'Gauche   ' + pair(left) + '     /     Droit   ' + pair(right);
  el('Positions').textContent = positions;
}

function updateProduct() {
  const digits = value('Product');
  const format = value('Format');
  const product = encodeProduct(digits, format);
  const invalid = !!digits && !product;
  const hint = el('ProductHint');
  hint.className = 'small ' + (invalid ? 'text-danger' : product ? 'text-success' : 'text-body-secondary');
  hint.textContent = !digits ? 'Sans référence, le PDF sera créé sans code-barres.'
    : product ? 'Référence à imprimer  ·  ' + digits
    : format === 'ITF' ? 'Scannez les 12 chiffres de l’étiquette ou choisissez Code 128.'
    : 'La référence doit contenir de 1 à 24 chiffres.';
  el('Product').setAttribute('aria-invalid', String(invalid));
  el('Product').classList.toggle('is-invalid', invalid);
  previewProduct(el('Preview'), product);
  return product;
}

function focusProduct() {
  el('Product').focus();
  el('Product').select();
}

async function download() {
  const product = updateProduct();
  if (value('Product') && !product) {
    focusProduct();
    return;
  }
  const evaluation = power.render();
  if (evaluation.error) {
    power.reveal();
    el('Error').textContent = evaluation.error;
    return;
  }
  const rows = Object.entries(checks).map(([key,title]) => [title,value(key)]);
  if (evaluation.verdict !== 'Non testé') rows.push(['Batterie', evaluation.verdict]);
  el('Download').disabled = true;
  el('Error').textContent = '';
  try {
    const date = new Date();
    const reference = value('Case');
    const pdf = await createSavPdf({
      date, reference, product, store: value('Store'), agent: value('Agent'),
      model: value('Model'), serial: value('Serial'), battery: evaluation.charge, evaluation,
      diagnostic: diagnostic?.measured ? { family: diagnostic.family, measures: diagnostic.measures } : null, connected: !!device, positions, issue: value('Issue'), notes: value('Notes'),
      decision: value('Decision'), action: value('Action'),
      failures: failures(),
      rows
    });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([pdf], { type: 'application/pdf' }));
    const slug = reference.replace(/[^A-Za-z0-9_-]+/g, '-').slice(0, 32);
    link.download = 'SAV_' + (slug || 'manette') + '_' + date.toLocaleDateString('sv-SE') + '.pdf';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  } catch (error) {
    console.error('SAV PDF', error);
    el('Error').textContent = 'Échec de la création du PDF. Vérifiez les champs et réessayez.';
  } finally {
    el('Download').disabled = false;
  }
}

function buildChecks() {
  el('Checks').replaceChildren();
  for (const [key, title] of Object.entries(checks)) {
    const label = document.createElement('label');
    label.className = 'col-md-6 d-flex justify-content-between align-items-center gap-1 small';
    label.textContent = title;
    const select = document.createElement('select');
    select.className = 'form-select form-select-sm w-50';
    select.id = 'sav' + key;
    for (const status of statuses) select.add(new Option(status, status));
    label.append(select);
    el('Checks').append(label);
  }
}

export function initSavReport() {
  power = createBatteryPanel(batterySource, updateFailures);
  el('PowerPanel').oninput = () => { el('Error').textContent = ''; };
  el('PowerOpen').onclick = () => showReport(true);
  buildChecks();
  buildKeyPicker();
  el('Checks').onchange = event => {
    if (diagnostic) manualChecks.add(event.target.id.slice(3));
    if (diagnostic || event.target === el('buttons')) buildKeyPicker();
    updateFailures();
  };
  el('Keys').onchange = event => {
    if (diagnostic) {
      const group = Object.keys(groups).find(id => groups[id].includes(Number(event.target.value)));
      if (group) manualChecks.add(group);
    }
    updateFailures();
  };
  el('Product').oninput = el('Format').onchange = updateProduct;
  el('Product').onkeydown = event => {
    // A keyboard scanner often sends Enter after the digits.
    if (event.key === 'Enter') {
      event.preventDefault();
      updateProduct();
      el('Product').select();
    }
  };
  el('Modal').addEventListener('shown.bs.modal', () => {
    updateProduct();
    if (focusPower) power.reveal();
    else focusProduct();
  });
  el('Modal').addEventListener('show.bs.modal', () => {
    el('Modal').querySelector('.modal-body').scrollTop = 0;
  });
  el('Modal').addEventListener('hidden.bs.modal', () => {
    power.stop();
    if (diagnostic) diagnostic.back();
  });
  el('Manual').onclick = el('Open').onclick = () => showReport();
  el('Read').onclick = capture;
  el('Download').onclick = download;
  el('Clear').onclick = () => {
    if (!confirm('Effacer ce dossier et les résultats du test rapide ?')) return;
    if (diagnostic) {
      const { reset, back } = diagnostic;
      reset();
      el('Modal').addEventListener('hidden.bs.modal', back, { once: true });
      bootstrap.Modal.getInstance(el('Modal')).hide();
      return;
    }
    if (device) {
      device.manager.quickTestResults = undefined;
      device.manager.quickTestPresses = null;
    }
    resetDraft();
    showReport();
    focusProduct();
  };
}
