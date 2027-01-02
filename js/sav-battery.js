// Only use observations provided by this controller. Host power APIs describe the PC.
export function readBatteryHistory(view) {
  if (!view || view.byteLength < 62) return null;
  const word = i => view.getUint16(i, true) === 0xffff ? null : view.getUint16(i, true);
  const byte = i => view.getUint8(i) === 0xff ? null : view.getUint8(i);
  return { charges:word(41), full:word(60), voltage:byte(57), temperature:byte(58), pmic:byte(59) };
}

const format = new Intl.NumberFormat('fr-FR', {maximumFractionDigits:2, useGrouping:false});
const number = n => format.format(n);
const errorFields = { voltage:'tension', temperature:'température', pmic:'circuit de charge' };

export function assessPower({ status, history, millivolts, ps3, family } = {}) {
  const valid = !status?.is_error && Number.isFinite(status?.charge_level)
    && status.charge_level >= 0 && status.charge_level <= 100;
  const level = valid ? status.charge_level : null;
  const charge = status?.is_error ? 'État inconnu' : valid
    ? level + ' %' + (status.is_charging ? ' en charge' : '') : ps3 || 'Non relevée';
  const details = [];
  // Exclude missing/placeholder readings from single-cell DualSense reports.
  // This is a display check, never a wear or pass/fail threshold.
  if (Number.isFinite(millivolts) && millivolts >= 1000 && millivolts <= 5000)
    details.push('Dernière tension ' + number(millivolts / 1000) + ' V');
  if (history?.charges != null) details.push('Charges ' + history.charges);
  if (history?.full != null) details.push('Charges complètes ' + history.full);
  const errors = Object.keys(errorFields).filter(k => history?.[k] > 0)
    .map(k => errorFields[k] + ' (' + history[k] + ')');
  const complete = Object.keys(errorFields).every(k => history?.[k] != null);
  let finding = 'Usure indéterminée';
  let note = 'La charge instantanée ne mesure pas l’usure. Comparez les capacités ou les durées ci-dessous.';
  if (!valid && !ps3) {
    note = family === 'Xbox' ? 'Le navigateur ne transmet pas la batterie Xbox. Pour un pack rechargeable, utilisez une mesure externe.'
      : 'Aucun niveau exploitable. Utilisez une mesure externe ou laissez le contrôle non testé.';
  }
  if (complete) {
    finding = 'Aucune erreur de charge enregistrée';
    note = 'Les compteurs concernent la manette et peuvent inclure une ancienne batterie. Ils ne mesurent pas la capacité restante.';
  }
  if (errors.length) {
    finding = 'Historique de charge à vérifier';
    note = 'Un événement passé ne prouve pas une panne actuelle. Vérifiez la charge et l’autonomie.';
    details.push('Erreurs · ' + errors.join(', '));
  }
  if (status?.is_error) {
    finding = 'État de charge à vérifier';
    note = 'Le signal de charge est inhabituel. Vérifiez la connexion et répétez le test avant de conclure.';
  }
  return { charge, level, details, finding, note, warning:!!status?.is_error || !!errors.length };
}

// These are two different comparisons. A runtime ratio is not a capacity measurement.
export function compareBattery(mode, measured, reference) {
  if (mode === 'auto' || mode === 'none') return null;
  const capacity = mode === 'capacity';
  const unit = capacity ? 'mAh' : 'min';
  const parse = s => /^\d{1,6}([.,]\d{1,2})?$/.test(s.trim()) ? Number(s.trim().replace(',','.')) : NaN;
  const actual = parse(measured);
  const original = parse(reference);
  if (!Number.isFinite(actual) || !(original > 0))
    return { error:'Renseignez les deux valeurs en ' + unit + ' avec une référence supérieure à zéro.' };
  const pair = number(actual) + ' / ' + number(original) + ' ' + unit;
  if (capacity && actual > original) {
    return { error:'La capacité mesurée dépasse la capacité nominale. Vérifiez les valeurs et les unités avant de conclure.' };
  }
  const ratio = actual * 100 / original;
  const label = capacity ? 'Capacité conservée' : 'Autonomie relative';
  const percent = number(Math.round(ratio * 10) / 10) + ' %';
  return { label, percent, pair, ratio,
    description:capacity ? 'Estimation à partir des capacités saisies. Usure estimée à ' + number(Math.round((100-ratio)*10)/10) + ' %.'
      : 'Comparaison de durée uniquement. Les réglages, les vibrations et l’usage influencent le résultat.' };
}

const el = id => document.getElementById('savPower' + id);

export function createBatteryPanel(source, onVerdict) {
  let timer, lastReading;
  const inputs = ['Measured','Reference'];
  const clearValues = () => inputs.forEach(id => { el(id).value = ''; });
  function render() {
    const mode = el('Mode').value;
    const none = mode === 'none';
    const capacity = mode === 'capacity';
    const data = assessPower(source());
    lastReading = JSON.stringify(data);
    const comparison = compareBattery(mode,el('Measured').value,el('Reference').value);
    const charge = none ? 'Non applicable' : data.charge;
    const finding = none ? 'Sans batterie rechargeable' : data.finding;
    const details = none ? '' : data.details.join('   ·   ');
    el('Panel').classList.toggle('power-alert',!none && data.warning);
    el('Charge').textContent = charge;
    el('Finding').textContent = finding;
    el('Details').hidden = !details;
    el('Details').textContent = details;
    el('Note').textContent = none ? 'Le contrôle de la batterie est exclu du bilan.' : data.note;
    el('Inputs').hidden = !comparison;
    el('ActualLabel').textContent = capacity ? 'Capacité mesurée (mAh)' : 'Durée observée (min)';
    el('RefLabel').textContent = capacity ? 'Capacité nominale (mAh)' : 'Durée de référence (min)';
    el('Guide').textContent = capacity
      ? 'Utilisez la capacité utile d’une décharge complète mesurée avec un testeur et la valeur d’origine du même pack. La consommation sur le câble USB ne convient pas.'
      : 'Comparez deux décharges complètes avec le même modèle, les mêmes réglages et le même usage.';
    el('Result').textContent = comparison?.error || (comparison
      ? comparison.label + ' · ' + comparison.percent : '');
    el('Result').classList.toggle('text-danger',!!comparison?.error);
    el('Description').textContent = comparison?.description || '';
    el('Bar').hidden = !comparison || !!comparison.error;
    el('Bar').max = Math.max(100,comparison?.ratio || 0);
    el('Bar').value = comparison?.ratio || 0;
    if (none) el('Verdict').value = 'Non applicable';
    el('Verdict').disabled = none;
    const verdict = none ? 'Non applicable' : el('Verdict').value;
    const summary = comparison && !comparison.error
      ? comparison.label + ' ' + comparison.percent + '  ·  ' + comparison.pair + ' (saisie magasin)'
      : none ? finding : 'Usure indéterminée';
    el('Summary').textContent = comparison && !comparison.error ? comparison.label + ' · ' + comparison.percent : finding;
    return { charge, verdict, summary, error:comparison?.error,
      detail:[!none && (data.warning || finding !== 'Usure indéterminée') ? finding : '', details].filter(Boolean).join('   ·   ') };
  }
  el('Mode').onchange = () => {
    clearValues();
    el('Verdict').selectedIndex = 0;
    render();
    onVerdict();
  };
  for (const id of inputs) el(id).oninput = render;
  el('Verdict').onchange = onVerdict;
  const stop = () => clearInterval(timer);
  function reveal() {
    el('Panel').open = true;
    el('Toggle').focus({preventScroll:true});
    el('Panel').scrollIntoView({block:'start'});
  }
  return {
    render, reveal, stop,
    start() {
      stop();
      render();
      timer = setInterval(() => {
        if (JSON.stringify(assessPower(source())) !== lastReading) render();
      },1000);
    },
    reset() {
      stop();
      el('Panel').open = false;
      el('Mode').selectedIndex = el('Verdict').selectedIndex = 0;
      clearValues();
      render();
    }
  };
}
