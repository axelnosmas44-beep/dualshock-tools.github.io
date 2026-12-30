import { createSavPdf } from './sav-pdf.js';

const checks = {
  usb: 'Connecteur USB', buttons: 'Boutons', trackpad: 'Pavé tactile',
  imu: 'Capteurs de mouvement', adaptive: 'Gâchettes adaptatives',
  haptic: 'Vibrations', lights: 'Éclairage', speaker: 'Haut-parleur',
  headphone: 'Prise casque', microphone: 'Microphone',
  left: 'Stick gauche', right: 'Stick droit'
};
const statuses = ['Non testé', 'Conforme', 'Défaut', 'Non applicable'];
const el = id => document.getElementById('sav' + id);
const value = id => el(id).value.trim();
let device = null;
let importedRun;
let positions = '';

function resetDraft() {
  for (const id of ['Case', 'Agent', 'Issue', 'Notes']) el(id).value = '';
  el('Model').value = device?.name || '';
  el('Model').readOnly = !!device;
  el('Serial').value = device?.serial || '';
  el('Decision').selectedIndex = el('Action').selectedIndex = 0;
  el('Positions').textContent = positions = '';
  el('Error').textContent = '';
  importedRun = undefined;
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
  el('Open').disabled = !device;
  resetDraft();
}

function battery() {
  const manager = device?.manager;
  if (!manager?.lastRawInput) return 'Non relevée';
  const { charge_level, is_error, is_charging } = manager.batteryStatus;
  if (is_error || !Number.isFinite(charge_level)) return 'Indisponible';
  return charge_level + ' %' + (is_charging ? ' en charge' : '');
}

function showReport() {
  const results = device?.manager.quickTestResults;
  if (results && results !== importedRun) {
    for (const [key, result] of Object.entries(results)) {
      if (!Object.hasOwn(checks, key)) continue;
      el(key).selectedIndex = result === true ? 1 : result === false ? 2 : 0;
    }
    importedRun = results;
  }
  el('Source').textContent = device ? 'Connexion USB · Batterie ' + battery() :
    'Saisie manuelle sans connexion. Téléchargez le rapport avant de connecter une manette.';
  el('Hint').textContent = (results ? 'Dernier test rapide importé. ' : '') +
    'Vérifiez les résultats et complétez les contrôles effectués en magasin.';
  el('Measure').hidden = !device || device.model === 'VR2';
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

async function download() {
  el('Download').disabled = true;
  el('Error').textContent = '';
  try {
    const date = new Date();
    const reference = value('Case');
    const pdf = await createSavPdf({
      date, reference, store: value('Store'), agent: value('Agent'),
      model: value('Model'), serial: value('Serial'), battery: battery(),
      connected: !!device, positions, issue: value('Issue'), notes: value('Notes'),
      decision: value('Decision'), action: value('Action'),
      rows: Object.entries(checks).map(([key, title]) => [title, value(key)])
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

export function initSavReport() {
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
  el('Modal').addEventListener('show.bs.modal', () => {
    el('Modal').querySelector('.modal-body').scrollTop = 0;
  });
  el('Manual').onclick = el('Open').onclick = showReport;
  el('Read').onclick = capture;
  el('Download').onclick = download;
  el('Clear').onclick = () => {
    if (!confirm('Effacer ce dossier et les résultats du test rapide ?')) return;
    if (device) device.manager.quickTestResults = undefined;
    resetDraft();
    showReport();
  };
}
