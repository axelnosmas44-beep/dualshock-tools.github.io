import { draw_stick_dial } from './stick-renderer.js';
import { names, reportData } from './xbox-analysis.js';

const el = id => document.getElementById('xb' + id);
const signed = (number, precision) => (number < 0 ? '' : '+') + number.toFixed(precision);

// Move the actual controls, including their values and handlers. Only one test
// session runs when switching between the page, the quick test and the report.
function mountControls(container) {
  const anchors = [];
  for (const slot of container.querySelectorAll('[data-control]')) {
    const control = el(slot.dataset.control);
    const anchor = document.createComment(control.id);
    control.before(anchor);
    slot.append(control);
    anchors.push([anchor, control]);
  }
  return () => {
    for (const [anchor, control] of anchors) anchor.replaceWith(control);
  };
}

export function createXboxDashboard() {
  const page = el('Dashboard');
  const quick = el('QuickModal');
  const home = ['offlinebar','missinghid','aboutdrift'].map(id => document.getElementById(id));
  const rows = names.map(name => {
    const row = el('RawButtons').insertRow();
    row.insertCell().textContent = name;
    return [row.insertCell(),row.insertCell(),row.insertCell()];
  });
  const canvas = el('Dials');
  const ctx = canvas.getContext('2d');
  let restorePage, restoreQuick, snapshot, previousMode;

  function draw() {
    if (!snapshot) return;
    const { sticks } = snapshot.run;
    const zoom = el('Zoom').checked;
    const circle = el('Circle').checked;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    sticks.forEach((s,i) => {
      // The Xbox range recorder starts at -π, the Sony renderer starts at 0.
      const half = s.bins.length / 2;
      const bins = circle ? s.bins.slice(half).concat(s.bins.slice(0, half)) : null;
      draw_stick_dial(ctx, i ? 220 : 80, 75, 60, s.x, s.y, {
        enable_zoom_center: zoom, circularity_data: bins,
        errorPercent: circle && s.error !== null ? s.error * 100 : null
      });
      const side = i ? 'R' : 'L';
      el(side + 'X').textContent = snapshot.selected ? signed(s.x, zoom ? 3 : 2) : '—';
      el(side + 'Y').textContent = snapshot.selected ? signed(s.y, zoom ? 3 : 2) : '—';
    });
  }
  function displayMode() {
    el('Help').textContent = el('Circle').checked ? 'Effectuez deux tours lents en butée avec chaque stick.'
      : el('Zoom').checked ? 'Le zoom agrandit les mouvements près du centre.'
      : 'Relâchez les sticks avant de mesurer la dérive.';
    draw();
  }
  function debug() {
    if (!snapshot || !el('Debug').classList.contains('active')) return;
    const { pad, run } = snapshot;
    el('RawAxes').textContent = ['LX','LY','RX','RY'].map((name,i) =>
      name + '  ' + (pad ? signed(pad.axes[i],4) : '—')).join('   /   ');
    run.buttons.forEach((button,i) => {
      const [value, peak, count] = rows[i];
      value.textContent = pad ? pad.buttons[i].value.toFixed(3) : '—';
      peak.textContent = button.peak.toFixed(3);
      count.textContent = button.presses;
      count.parentNode.classList.toggle('table-primary',button.down);
    });
  }
  function summary() {
    if (!snapshot || !restoreQuick) return;
    const { run, selected, lost } = snapshot;
    const { results, warnings } = reportData(run);
    const count = run.buttons.filter(b => b.presses > 0).length;
    const measured = Object.values(results).filter(r => r !== null).length;
    const hint = lost ? 'Manette déconnectée. Les derniers résultats sont conservés.'
      : selected ? count + ' / 16 commandes détectées. Les compteurs indiquent les appuis reçus.'
      : 'Branchez la manette et appuyez sur A. Sélectionnez-la sur la page principale si nécessaire.';
    if (el('QuickHint').textContent !== hint) el('QuickHint').textContent = hint;
    const status = [
      measured + ' / 10 contrôles renseignés.',
      ...warnings.map(text => text + '.'),
      run.vibration === false ? 'Défaut de vibration confirmé.' : '',
      'Vérifiez les résultats et précisez les défauts dans le rapport SAV.'
    ].filter(Boolean).join(' ');
    if (el('QuickSummary').textContent !== status) el('QuickSummary').textContent = status;
    el('QuickPdf').disabled = el('Report').disabled;
  }

  const update = (run, pad, selected, lost) => {
    snapshot = { run, pad, selected, lost };
    draw();
    debug();
    summary();
  };
  function connection(selected, lost) {
    el('Connection').textContent = !selected ? 'Diagnostic Xbox' : lost ? 'Déconnecté' : 'Connecté à';
    el('Device').textContent = selected?.id || '';
    el('Disconnect').textContent = selected && !lost ? 'Déconnecter' : 'Retour à l’accueil';
    if (snapshot) {
      snapshot.selected = selected;
      snapshot.lost = lost;
    }
    summary();
  }
  function setClass(id, value) {
    const node = el(id);
    const old = node.className;
    node.className = value;
    return () => { node.className = old; };
  }
  function reset() {
    el('Normal').checked = true;
    if (!el('ButtonsStep').classList.contains('show')) {
      bootstrap.Collapse.getOrCreateInstance(el('ButtonsStep'), {toggle:false}).show();
    }
    displayMode();
    connection(null,false);
    bootstrap.Tab.getOrCreateInstance(el('MainTab')).show();
  }
  function open() {
    const hidden = home.map(node => node.hidden);
    home.forEach(node => { node.hidden = true; });
    const restore = mountControls(page);
    const revert = [
      setClass('Rest','btn btn-primary w-100'),
      setClass('Report','btn btn-primary w-100'),
      setClass('Rumble','btn btn-primary w-100'),
      setClass('Feel','form-select'),
      setClass('Status','small text-body-secondary'),
      setClass('Retry','btn btn-outline-primary w-100'),
      setClass('New','btn btn-outline-secondary w-100')
    ];
    restorePage = () => {
      restore();
      revert.forEach(fn => fn());
      home.forEach((node,i) => { node.hidden = hidden[i]; });
    };
    page.hidden = false;
    window.scrollTo(0,0);
    el('MainTab').focus({preventScroll:true});
  }
  function close() {
    page.hidden = true;
    restorePage();
    snapshot = null;
    el('Open').focus();
  }
  el('Disconnect').onclick = () => el('Exit').click();
  page.querySelectorAll('[name="xbMode"]').forEach(node => node.onchange = displayMode);
  el('DebugTab').addEventListener('shown.bs.tab', debug);
  document.getElementById('colorModeSwitch')?.addEventListener('change', draw);
  quick.addEventListener('show.bs.modal', () => {
    restoreQuick = mountControls(quick);
    previousMode = document.querySelector('[name="xbMode"]:checked');
    if (el('StickStep').classList.contains('show')) el('Circle').checked = true;
    summary();
    displayMode();
  });
  el('StickStep').addEventListener('show.bs.collapse', () => {
    el('Circle').checked = true;
    displayMode();
  });
  quick.addEventListener('hidden.bs.modal', () => {
    restoreQuick();
    restoreQuick = null;
    previousMode.checked = true;
    displayMode();
  });
  el('QuickPdf').onclick = () => {
    quick.addEventListener('hidden.bs.modal', () => el('Report').click(), {once:true});
    bootstrap.Modal.getInstance(quick).hide();
  };
  return { open, close, reset, update, connection, summary };
}
