import { createXboxDashboard } from './xbox-dashboard.js';
import { ps3Checks, ps3Names, ps3FromDriver, Ps3Usb, Ps3Workshop } from './ps3.js';
import { compatible, xboxChecks, names as xboxNames, newRun, restStats, pct, reportData } from './xbox-analysis.js';
import { openPadReport, clearPadReport } from './sav-report.js';

const el = id => document.getElementById('xb' + id);
const artIds = ['a','b','x','y','l1','r1','l2-impulse','r2-impulse','view','menu','l3','r3',
  'dpad-up-arm','dpad-down-arm','dpad-left-arm','dpad-right-arm'];
const restLabel = 'Mesurer la dérive au repos · 3 s';
const percent = v => Math.round(v * 100) + ' %';

function graph(canvas, stick) {
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 300, 300);
  ctx.save();
  ctx.translate(150, 150);
  ctx.strokeStyle = '#9bafaf';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 102, 0, Math.PI * 2);
  ctx.fillStyle = '#eaf3f1';
  ctx.fill();
  ctx.moveTo(-145, 0); ctx.lineTo(145, 0);
  ctx.moveTo(0, -145); ctx.lineTo(0, 145);
  ctx.stroke();
  ctx.lineWidth = 7;
  ctx.strokeStyle = '#079763';
  stick.bins.forEach((r, i) => {
    if (!r) return;
    ctx.beginPath();
    ctx.arc(0, 0, 102 * r, i * Math.PI / 36 - Math.PI, (i + 1) * Math.PI / 36 - Math.PI);
    ctx.stroke();
  });
  ctx.fillStyle = '#1261c2';
  ctx.beginPath();
  ctx.arc(stick.x * 102, stick.y * 102, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function initPadTests() {
  const dashboard = createXboxDashboard(() => { rendered = null; });
  const modal = bootstrap.Modal.getOrCreateInstance(el('Modal'));
  const xboxModels = Array.from(el('Model').options, o => o.value);
  const sixaxis = () => ps3 && el('Model').value === 'PS3 · SIXAXIS';
  let ps3, family, names, keys, shapes, usb, connecting;
  function art(id) { return document.getElementById((ps3 ? 'p3-' : 'xb-') + id); }
  function open(isPs3) {
    ps3 = isPs3;
    family = ps3 ? 'PS3' : 'Xbox';
    names = ps3 ? ps3Names : xboxNames;
    el('Keys').replaceChildren();
    keys = ps3 ? names.map(() => el('Keys').appendChild(document.createElement('span'))) : [];
    shapes = (ps3 ? [...artIds, 'ps'] : artIds).map(art);
    el('Ps3').hidden = el('Ps3Art').hidden = !ps3;
    el('XboxArt').hidden = ps3;
    el('Title').textContent = 'Diagnostic ' + family;
    el('Legend').textContent = ps3 ? 'L3 et R3 = clics des sticks. La touche PS peut être interceptée par Windows.'
      : 'Les touches s’allument à chaque appui. Cliquez sur les sticks pour tester LS et RS.';
    el('Guide').textContent = 'Testez chaque touche. Pressez ' + names[6] + ' et ' + names[7] + ' à fond puis relâchez.';
    const models = ps3 ? ['PS3 · DualShock 3', 'PS3 · SIXAXIS', 'PS3 · Compatible'] : xboxModels;
    el('Model').replaceChildren(...models.map(label => new Option(label)));
    for (const i of [0,1]) el('Bar' + i).setAttribute('aria-label', names[6+i]);
    if (!ps3) dashboard.open();
    reset();
    if (ps3) modal.show();
    else startPolling();
  }
  let run, selected, lost, sampling, frame, lastTime, choices, active, rendered;
  let hasReport = false;
  const workshop = location.hostname === '127.0.0.1' && !!document.querySelector('meta[name="sav-winusb"]');
  el('Workshop').hidden = !workshop;
  let ps3Signal = false, hintTimer;
  function showDriverHelp(message) {
    el('UsbHint').textContent = message;
    el('Ps3Help').open = true;
  }
  function waitForButton() {
    clearTimeout(hintTimer);
    const method = usb ? usb.source : 'Pilote du PC';
    el('UsbHint').textContent = method + ' · Appuyez sur Croix ou Rond pour vérifier les touches.';
    hintTimer = setTimeout(() => {
      if (!ps3Signal && !lost && selected && ps3) {
        showDriverHelp('Aucun appui reçu. Appuyez sur PS puis sur Croix, ou changez de méthode.');
      }
    },6000);
  }
  function recordButtons(pad,time) {
    let changed = false;
    run.buttons.forEach((b,i) => {
      if (!pad.buttons[i]) return;
      const before = b.down;
      b.add(pad.buttons[i],i === 6 || i === 7,time);
      if (before !== b.down) changed = true;
    });
    if (ps3 && changed) {
      rendered = null;
      if (!ps3Signal) {
        ps3Signal = true;
        clearTimeout(hintTimer);
        el('Ps3Help').open = false;
        el('UsbHint').textContent = (usb ? usb.source : 'Pilote du PC') + ' · Appui reçu. Vérifiez chaque touche sur le dessin.';
        updateStatus();
      }
    }
  }
  function pads() {
    try {
      const list = Array.from(navigator.getGamepads());
      return ps3 ? list.map(ps3FromDriver).filter(Boolean) : list.filter(compatible);
    } catch {
      return null;
    }
  }
  function current() {
    if (!selected || lost) return null;
    if (usb) return usb.read();
    return pads()?.find(p => p.index === selected.index && p.id === selected.id);
  }
  function stopRest(message = '') {
    sampling = null;
    el('RestHint').textContent = message;
    el('Rest').textContent = restLabel;
    el('Rest').disabled = lost || !selected;
    el('Power').disabled = el('Report').disabled = false;
    if (!ps3) dashboard.summary();
  }
  function disconnect() {
    lost = true;
    clearTimeout(hintTimer);
    el('Driver').hidden = true;
    if (!ps3) dashboard.connection(selected, lost);
    usb?.close();
    el('Workshop').disabled = true;
    el('Usb').disabled = true;
    el('UsbHint').textContent = '';
    el('Retry').disabled = true;
    stopRest('Relevés conservés. Pour recommencer, cliquez sur « Nouvelle manette ».');
    el('Status').textContent = 'Déconnectée · résultats figés';
    el('Rumble').disabled = true;
    el('Pad').disabled = true;
  }
  function reset() {
    clearTimeout(hintTimer);
    ps3Signal = false;
    el('Driver').hidden = true;
    el('Ps3Help').open = false;
    run = newRun(names);
    usb?.close();
    usb = null;
    choices = selected = rendered = null;
    el('Workshop').disabled = false;
    el('Usb').disabled = !navigator.hid?.requestDevice;
    el('UsbHint').textContent = el('Usb').disabled ? 'USB direct indisponible. Essayez Chrome ou Edge sur PC.'
      : 'Branchez le câble mini-USB de données et appuyez sur PS. Si un pilote est installé, choisissez la manette dans la liste.';
    el('Retry').disabled = true;
    lost = hasReport = false;
    if (!ps3) dashboard.reset();
    clearPadReport();
    el('Pad').replaceChildren();
    el('Pad').disabled = false;
    el('Feel').selectedIndex = el('Model').selectedIndex = 0;
    el('Rumble').disabled = el('Feel').disabled = true;
    el('RumbleHint').textContent = 'La disponibilité dépend du navigateur et de la connexion.';
    stopRest();
    render();
  }
  function restart() {
    if ((selected || hasReport) && !confirm('Effacer les mesures et le dossier en cours ?')) return;
    reset();
  }
  function updateStatus() {
    if (ps3) {
      el('Status').textContent = ps3Signal ? 'Touches actives' : 'Détectée · en attente d’un appui';
      return;
    }
    el('Status').textContent = el('Model').selectedIndex > 0
      ? el('Model').value : 'Connectée · vérifiez le modèle';
  }
  function pick(pad) {
    selected = { id: pad.id, index: pad.index };
    if (!ps3) {
      dashboard.connection(selected, lost);
      dashboard.guided.connected(pad);
    }
    if (usb) {
      el('Pad').replaceChildren(new Option(pad.id, '-1'));
      el('Pad').disabled = true;
    }
    el('Usb').disabled = !ps3 || !!usb || !navigator.hid?.requestDevice;
    el('Workshop').disabled = !!usb;
    el('Driver').hidden = !usb;
    if (ps3 && !ps3Signal) waitForButton();
    el('Pad').value = String(pad.index);
    updateStatus();
    el('Retry').disabled = el('Rest').disabled = false;
    if (sixaxis()) {
      el('Rumble').disabled = el('Feel').disabled = true;
      el('RumbleHint').textContent = 'SIXAXIS sans moteurs de vibration.';
      return;
    }
    const available = !!pad.vibrationActuator?.playEffect;
    el('Rumble').disabled = !available;
    el('RumbleHint').textContent = available ? 'Lancez le test, puis indiquez le résultat.'
      : 'Test indisponible sur cette connexion. Laissez « Non testé ».';
  }
  function discover() {
    if (usb) return;
    const list = pads();
    const signature = JSON.stringify(list?.map(p => [p.index, p.id]) ?? 'unsupported');
    if (signature === choices) return;
    choices = signature;
    const dropdown = el('Pad');
    dropdown.replaceChildren(new Option('Sélectionnez une manette ' + family, ''));
    for (const p of list || []) {
      const label = ps3 ? p.id : p.id.replace(/\s*\([^)]*standard gamepad[^)]*\)$/i, '');
      const option = new Option((p.index + 1) + ' · ' + (label || p.id), String(p.index));
      option.title = p.id;
      dropdown.add(option);
    }
    dropdown.disabled = !list?.length;
    el('Status').textContent = !list ? 'Accès indisponible. Essayez Chrome ou Edge sur PC.'
      : list.length ? 'Choisissez la manette à tester.'
      : ps3 ? 'Aucune manette dans la liste du pilote.' : 'Branchez la Xbox en USB et appuyez sur A.';
    if (selected) {
      dropdown.value = String(selected.index);
      updateStatus();
      return;
    }
    if (ps3 && !hasReport && list?.length === 1 && list[0].native) pick(list[0]);
    if (!ps3 && !hasReport && list?.length === 1 && /xbox|xinput|x-box/i.test(list[0].id)) pick(list[0]);
  }
  function render(pad) {
    const { sticks, buttons } = run;
    if (!ps3) art('guide').classList.toggle('active-key', !!pad?.buttons[16]?.pressed);
    if (ps3) el('Count').textContent = buttons.filter(b => b.presses).length + ' / ' + names.length + ' détectés';
    buttons.forEach((b, i) => {
      if (ps3) keys[i].textContent = names[i] + ' · ' + b.presses;
      if (ps3) keys[i].classList.toggle('rapid', b.rapid);
      for (const node of (ps3 ? [keys[i], shapes[i]] : [shapes[i]])) {
        node.classList.toggle('active-key', b.down);
        node.classList.toggle('seen', !!b.presses);
      }
    });
    const rapid = names.filter((_, i) => buttons[i].rapid);
    el('Rapid').textContent = rapid.length ? 'Appuis à moins de 100 ms sur ' + rapid.join(', ') + '. Réessayez lentement.' : '';
    sticks.forEach((s, i) => {
      const t = i ? 'RT' : 'LT';
      const v = pad?.buttons[6+i].value || 0;
      el(t).textContent = names[6+i] + '  ' + percent(v) + '  ·  max ' + percent(buttons[6+i].peak);
      el('Bar' + i).value = v;
      art(i ? 'r3cap' : 'l3cap').setAttribute('transform', 'translate(' + 33*s.x + ' ' + 33*s.y + ')');
      if (ps3) graph(el('Graph' + i), s);
      el('Stats' + i).textContent = 'Tour  ' + percent(s.coverage) + '  ·  Écart  ' + pct(s.error) +
        '\nDérive  ' + pct(s.rest?.drift) + '  ·  Pic  ' + pct(s.rest?.peak) + (s.review ? '\nÀ vérifier' : '');
      el('Stats' + i).classList.toggle('xb-warn', s.review);
    });
    if (!ps3) dashboard.update(run, pad, selected, lost, shapes);
  }
  function sample(time) {
    if (time - lastTime > 250 || document.hidden) {
      stopRest('Mesure interrompue. Gardez cette fenêtre active et réessayez.');
      return;
    }
    run.sticks.forEach((s, i) => sampling.samples[i].push([s.x, s.y]));
    const remaining = sampling.end - time;
    el('Rest').textContent = 'Ne touchez plus les sticks · ' + Math.max(0, Math.ceil(remaining / 1000)) + ' s';
    if (remaining > 0) return;
    const stats = sampling.samples.map(restStats);
    if (stats.some(s => !s)) return stopRest('Trop peu de mesures. Réessayez.');
    run.sticks.forEach((s, i) => { s.rest = stats[i]; });
    stopRest(run.sticks.some(s => s.review)
      ? 'Écart à vérifier. Répétez la mesure avant de conclure à un défaut.'
      : 'Repos mesuré. Vérifiez aussi que chaque tour atteint au moins 90 %.');
    rendered = null;
  }
  function poll(time) {
    if (!active) return;
    frame = requestAnimationFrame(poll);
    if (lost || connecting) return;
    discover();
    if (!selected) return;
    const pad = current();
    if (!pad) return disconnect();
    if (sampling && usb && performance.now() - usb.last > 200) stopRest('Signal interrompu. Relancez la mesure.');
    recordButtons(pad,time);
    run.sticks.forEach((s, i) => s.add(pad.axes[2*i], pad.axes[2*i+1]));
    if (sampling) sample(time);
    if (!ps3) dashboard.guided.sample(time, pad);
    lastTime = time;
    const state = pad.axes.slice(0,4).join() + '/' + pad.buttons.slice(0,17).map(b => b.value + Number(b.pressed)).join();
    if (state !== rendered) {
      render(pad);
      rendered = state;
    }
  }
  el('Model').onchange = () => {
    const pad = current();
    if (!pad) return;
    if (!ps3) return updateStatus();
    el('Feel').selectedIndex = 0;
    el('Feel').disabled = true;
    run.vibration = null;
    pick(pad);
  };
  function changeMethod() {
    if ((hasReport || ps3Signal || sampling || run.sticks.some(s=>s.filled || s.rest)) &&
        !confirm('Changer de méthode et effacer les mesures et la fiche en cours ?')) return false;
    const model = el('Model').value;
    reset();
    el('Model').value = model;
    return true;
  }
  el('Driver').onclick = () => {
    if (!ps3 || connecting || !changeMethod()) return;
    discover();
    if (!selected) {
      el('UsbHint').textContent = 'Appuyez sur Croix, puis choisissez la manette dans la liste. Elle peut apparaître sous Xbox ou XInput.';
      if (!el('Pad').disabled) el('Pad').focus();
      else el('Ps3Help').open = true;
    }
  };
  function finishUsb() {
    connecting = null;
    el('Usb').textContent = 'Connexion USB directe';
    for (const id of ['Exit','New','Power','Report']) el(id).disabled = false;
    if (!usb) {
      choices = null;
      el('Workshop').disabled = false;
      el('Usb').disabled = !navigator.hid?.requestDevice;
    }
  }
  function cancelUsb() {
    if (!connecting) return;
    connecting.close();
    finishUsb();
    el('UsbHint').textContent = 'Connexion annulée. Vous pouvez réessayer.';
  }
  el('Usb').onclick = () => connectUsb(false);
  el('Workshop').onclick = () => { if (workshop) connectUsb(true); };
  async function connectUsb(local) {
    if (connecting) return cancelUsb();
    if (!ps3 || usb || lost || ((selected || hasReport) && !changeMethod())) return;
    const reader = local ? new Ps3Workshop() : new Ps3Usb();
    el('Workshop').disabled = true;
    el('Usb').disabled = false;
    // A user can press a key while the feature requests are still pending.
    const early = [];
    reader.onState = pad => {
      if (early.length >= 256) early.shift();
      early.push([pad,performance.now()]);
    };
    connecting = reader;
    el('Ps3Help').open = false;
    for (const id of ['Pad','New','Power','Report']) el(id).disabled = true;
    el('Usb').textContent = 'Annuler la connexion';
    el('UsbHint').textContent = 'Sélectionnez PLAYSTATION(R)3 Controller dans la fenêtre du navigateur.';
    let timer;
    try {
      const opened = await reader.open(() => {
        el('UsbHint').textContent = 'Manette sélectionnée. Appuyez sur PS puis sur Croix.';
        el('Status').textContent = 'Recherche du signal USB…';
        timer = setTimeout(() => {
          if (connecting !== reader) return;
          cancelUsb();
          showDriverHelp('La manette ne répond pas en USB. Essayez la liste du pilote ci-dessous.');
        },9000);
      });
      if (connecting !== reader) return;
      if (!opened) {
        el('UsbHint').textContent = 'Sélection annulée. Vous pouvez réessayer.';
        return;
      }
      usb = reader;
      // Preserve short taps even when press and release arrive in one video frame.
      reader.onState = pad => {
        if (active && usb === reader && !lost) recordButtons(pad,performance.now());
      };
      pick(reader.state);
      for (const [pad,time] of early) recordButtons(pad,time);
    } catch (error) {
      if (connecting !== reader) return;
      const reason = error.message === 'format' ? 'Format USB non reconnu.'
        : error.message === 'silent' ? 'Manette détectée, aucun signal USB reçu.'
        : 'Accès USB impossible. Fermez les autres logiciels de manette.';
      showDriverHelp(local ? reader.problem || 'Vérifiez le lanceur Windows et WinUSB sur la PS3.'
        : reason + ' Essayez la liste du pilote ci-dessous.');
    } finally {
      clearTimeout(timer);
      if (connecting === reader) {
        if (!usb) reader.close();
        finishUsb();
      }
    }
  }
  el('Pad').onchange = () => {
    const pad = pads()?.find(p => String(p.index) === el('Pad').value);
    if (!pad || ((hasReport || selected) &&
        !confirm('Changer de manette et effacer le dossier en cours ?'))) {
      el('Pad').value = selected ? String(selected.index) : '';
      return;
    }
    const model = el('Model').value;
    const initial = !selected && !hasReport;
    reset();
    if (initial) el('Model').value = model;
    pick(pad);
  };
  el('Rest').onclick = () => {
    if (!current()) return;
    sampling = { end: performance.now() + 3000, samples: [[], []] };
    el('Rest').disabled = el('Power').disabled = el('Report').disabled = true;
    el('RestHint').textContent = 'Mesure en cours…';
    if (!ps3) dashboard.summary();
  };
  el('Rumble').onclick = async () => {
    const actuator = current()?.vibrationActuator;
    if (!actuator?.playEffect) return;
    const attempt = run;
    el('Rumble').disabled = true;
    el('Feel').disabled = true;
    el('Feel').selectedIndex = 0;
    run.vibration = null;
    if (!ps3) dashboard.guided.vibration(null);
    el('RumbleHint').textContent = 'Test en cours…';
    try {
      const effects = ps3 ? [[.8,.8,700]] : [[.85,0,500],[0,.85,500]];
      for (const [strongMagnitude,weakMagnitude,duration] of effects) {
        const status = await actuator.playEffect('dual-rumble', {
          duration, strongMagnitude, weakMagnitude, startDelay: 0
        });
        if (run !== attempt || lost || sixaxis()) return;
        if (status !== 'complete') throw new Error('incomplete');
      }
      el('Feel').disabled = false;
      el('RumbleHint').textContent = 'Avez-vous ressenti les vibrations ? Choisissez le résultat.';
    } catch {
      if (run === attempt) el('RumbleHint').textContent = 'Commande indisponible ou interrompue. Aucun défaut déduit.';
    } finally {
      if (run === attempt && !lost && !sixaxis()) el('Rumble').disabled = false;
      if (!ps3) dashboard.summary();
    }
  };
  el('Feel').onchange = () => {
    run.vibration = [null, true, false][el('Feel').selectedIndex];
    if (!ps3) dashboard.guided.vibration(run.vibration);
    el('RumbleHint').textContent = run.vibration === null ? 'Résultat non renseigné.' : 'Résultat enregistré pour le rapport.';
  };
  el('Retry').onclick = () => {
    const pad = current();
    if (!pad || !confirm('Recommencer les mesures ? Les champs saisis manuellement seront conservés.')) return;
    run = newRun(names);
    ps3Signal = false;
    if (!ps3) dashboard.guided.reset();
    rendered = null;
    stopRest();
    el('Feel').selectedIndex = 0;
    el('Feel').disabled = true;
    pick(pad);
    render(pad);
  };
  el('New').onclick = restart;
  el('Exit').onclick = () => {
    cancelUsb();
    if ((selected || hasReport) && !confirm('Quitter le diagnostic et effacer ce dossier ?')) return;
    if (ps3) modal.hide();
    else stopPolling();
    reset();
    if (!ps3) dashboard.close();
  };
  function startPolling() {
    if (active) return;
    active = true;
    rendered = null;
    frame = requestAnimationFrame(poll);
  }
  function stopPolling() {
    active = false;
    cancelAnimationFrame(frame);
  }
  el('Modal').addEventListener('shown.bs.modal', startPolling);
  el('Modal').addEventListener('hide.bs.modal', stopPolling);
  window.addEventListener('gamepaddisconnected', e => {
    if (selected && e.gamepad.index === selected.index) disconnect();
  });
  navigator.hid?.addEventListener('disconnect', event => {
    if (connecting && connecting.device === event.device) cancelUsb();
    if (usb && !lost && usb.device === event.device) disconnect();
  });
  el('Open').onclick = () => open(false);
  document.getElementById('ps3Open').onclick = () => open(true);
  el('Power').onclick = () => showReport(true);
  el('Report').onclick = () => showReport(false);
  function showReport(focusBattery) {
    hasReport = true;
    if (ps3) modal.hide();
    else stopPolling();
    const data = reportData(run, names);
    openPadReport({
      ...(ps3 ? data : dashboard.guided.report(data)), family, names, checks: ps3 ? ps3Checks : xboxChecks, sixaxis: sixaxis(),
      model: el('Model').value, measured: !!selected, focusBattery,
      readCharge: () => !lost && usb?.read()?.charge,
      back: () => ps3 ? modal.show() : startPolling(), reset
    });
  }
}
