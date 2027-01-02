import { calibrationDialog } from './nintendo-calibration.js';
import { profile, createLink } from './nintendo-protocol.js';
import { art } from './nintendo-art.js';
import { Stick, restStats, pct } from './xbox-analysis.js';
import { draw_stick_dial } from './stick-renderer.js';
import { openPadReport, clearPadReport } from './sav-report.js';

const el = id => document.getElementById('ns' + id);
const steps = {
  buttons:['Touches','Appuyez puis relâchez chaque touche jusqu’au vert. Cliquez aussi sur les sticks.'],
  sticks:['Sticks','Faites deux tours lents en butée. Posez ensuite la manette et mesurez la dérive au repos.','Mesurer au repos · 3 s'],
  motion:['Mouvement','Inclinez la manette puis faites-la pivoter sur trois axes. Vérifiez la réaction des deux capteurs.'],
  mouse:['Souris','Posez la tranche du Joy-Con sur une surface mate et déplacez-le dans les deux sens.'],
  haptic:['Vibrations','Lancez le test et vérifiez que vous ressentez la vibration.','Faire vibrer'],
  lights:['Voyants','Vérifiez que les quatre voyants s’allument successivement, puis ensemble.','Tester les voyants']
};
const sideLabel = side => side === 'L' ? 'Stick gauche' : 'Stick droit';
const target = k => ['LS','RS','Home','Capture','+','−','C','GL','GR'].includes(k) ? 1 : 3;
const labels = {pass:'Réussi',fail:'Échec',skip:'Ignoré'};
const reportKey = key => key === '−' ? 'Moins' : key;
const format = a => a.map(n=>n.toFixed(2).replace('.',',')).join('   /   ');

export function initNintendo() {
  const page = el('Page');
  const home = ['offlinebar','missinghid','aboutdrift'].map(id=>document.getElementById(id));
  let restore, p, link, run, entries, keys, shapes, dials, current, busy, pending, dirty, last, timer, watchdog;
  let sampling, auto, effectsDone, lastDraw;
  const online = () => !!link && !pending && !!last && performance.now()-last < 2000;
  const cal = calibrationDialog((side,restorePrevious)=>{
    resetSticks();
    delete run.outcomes.sticks;
    delete run.failed.sticks;
    run.calibrated = link.calibration;
    run.adjusted ??= {};
    run.adjusted[side] = restorePrevious ? 'réglage restauré' : 'calibration enregistrée';
    select('sticks');
    status(sideLabel(side)+' · '+run.adjusted[side]+'. Refaites le test des sticks.');
  });
  el('Cal').onclick = ()=>{
    if (busy || pending || (!p.second && !online())) return;
    clearTimeout(auto);
    run.held.clear();
    cal.open(p,link,()=>online() && /^(Moyenne|Élevée|Pleine)/.test(run.frame?.charge || '') && !document.hidden);
  };
  function resetSticks() {
    run.sticks = Object.fromEntries(p.sides.map(s=>[s,new Stick()]));
  }
  function status(message,error=false) {
    el('Status').classList.toggle('text-danger',error);
    el('Status').textContent = message;
  }
  function stop() {
    cal.close();
    clearTimeout(auto);
    clearInterval(watchdog);
    clearTimeout(timer);
    sampling = null;
    const session = link;
    link = null;
    last = 0;
    busy = pending = false;
    session?.close();
  }
  function reset() {
    stop();
    clearPadReport();
    last = lastDraw = 0;
    dirty = false;
    p = profile(Number(el('Gen').value),el('Side').value);
    for (const option of el('Side').options) option.textContent = profile(p.generation,option.value).label;
    entries = Object.keys(steps).filter(id=>id !== 'mouse' || p.mouse);
    keys = Object.keys(p.bits);
    run = {counts:{}, outcomes:{}, failed:{}, held:new Set(), blocked:new Set(), frame:null};
    effectsDone = {};
    resetSticks();
    el('Hint').textContent = '';
    el('Model').textContent = p.label;
    el('Charge').textContent = 'Batterie non relevée';
    el('Art').innerHTML = art(p);
    shapes = Object.fromEntries([...el('Art').querySelectorAll('[data-key]')].map(n=>[n.dataset.key,n]));
    el('Dials').replaceChildren();
    dials = {};
    for (const side of p.sides) {
      const col = document.createElement('div');
      col.className = 'small';
      col.innerHTML = '<strong>' + sideLabel(side) + '</strong><canvas width="186" height="186"></canvas><div></div>';
      el('Dials').append(col);
      dials[side] = col;
    }
    el('Nav').replaceChildren();
    for (const id of entries) {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.step = id;
      b.onclick = () => select(id);
      el('Nav').append(b);
    }
    el('Guide').textContent = p.second
      ? 'Sur le PC, activez le Bluetooth. Maintenez SYNC jusqu’au défilement des voyants, puis cliquez sur Connecter et choisissez la manette dans le navigateur. Mode Switch 2 expérimental.'
      : 'Dans les paramètres Bluetooth du PC, ajoutez la manette en maintenant SYNC jusqu’au défilement des voyants. Revenez ici, cliquez sur Connecter et autorisez le périphérique.';
    status('Un dossier par manette. Choisissez le modèle avant la connexion.');
    select('buttons');
  }
  const changed = () => !dirty && !link || confirm('Quitter ce test et effacer le dossier en cours ? Téléchargez le PDF pour le conserver.');
  for (const name of ['Gen','Side']) el(name).onchange = () => {
    if (changed()) reset();
    else { el('Gen').value = p.generation; el('Side').value = p.side; }
  };
  el('Open').onclick = () => {
    restore = home.map(n=>n.hidden);
    home.forEach(n=>{n.hidden = true;});
    page.hidden = false;
    reset();
    window.scrollTo(0,0);
  };
  el('Exit').onclick = () => {
    if (!changed()) return;
    stop();
    clearPadReport();
    page.hidden = true;
    home.forEach((n,i)=>{n.hidden = restore[i];});
    el('Open').focus();
  };
  el('New').onclick = () => { if (changed()) reset(); };
  window.addEventListener('pagehide',() => {
    if (link) lose('Connexion fermée.');
  });
  function lose(message) {
    if (cal.writing) message = 'Écriture non vérifiée. Conservez la sauvegarde et vérifiez le stick sur console.';
    stop();
    const paused = !!run.frame;
    el('Fault').hidden = true;
    el('Hint').textContent = '';
    status(message + (paused ? ' Relevés conservés. Cliquez sur « Reconnecter » pour reprendre avec la même manette ou sur « Nouvelle manette » pour changer de dossier.' : ''),true);
    run.held.clear();
    run.blocked.clear();
    if (paused) run.frame = { ...run.frame, pressed:[], sticks:{}, imu:null, mouse:null };
    controls();
    paint();
  }
  el('Connect').onclick = async () => {
    if (link) return lose(pending ? 'Connexion annulée.' : 'Déconnectée.');
    if (dirty && !run.frame) {
      if (!confirm('Une fiche manuelle est ouverte. Effacer cette fiche avant de connecter la manette ?')) return;
      reset();
    }
    pending = true;
    status('Sélectionnez la manette dans le navigateur…');
    let selected;
    const session = createLink(p, frame => {
      if (link === session) {
        if (!last) {
          run.device = selected;
          run.calibrated = session.calibration;
        }
        observe(frame);
      }
    }, () => { if (link === session) lose('Connexion interrompue.'); }, device => {
      if (run.device && device !== run.device) {
        if (device.id && run.device.id && device.id !== run.device.id)
          throw new Error('Autre manette détectée. Cliquez sur « Nouvelle manette » pour la tester.');
        if (!confirm('Est-ce bien la même manette ? Confirmez pour reprendre ce dossier. Sinon, annulez et choisissez « Nouvelle manette ».'))
          throw new Error('Reprise annulée.');
      }
      status('Ouverture de la connexion…');
      timer = setTimeout(() => {
        if (link === session) lose('La manette ne répond pas. Vérifiez le Bluetooth.');
      },10000);
      selected = device;
    });
    link = session;
    controls();
    try {
      await session.open();
      if (session !== link) return session.close();
      clearTimeout(timer);
      pending = false;
      if (!last) status('Connexion ouverte. Appuyez sur une touche pour vérifier la réception.');
      const opened = performance.now();
      watchdog = setInterval(() => {
        if (link !== session) return;
        if (!last && performance.now()-opened > 7000) lose('Aucune donnée reçue. Vérifiez le modèle et la connexion Bluetooth, puis réessayez.');
        else if (last && !online() && !document.hidden) lose('Signal interrompu.');
      },500);
      controls();
    } catch (e) {
      if (link === session) lose(e.name === 'NotFoundError' ? 'Sélection annulée ou manette introuvable. Vérifiez le modèle et SYNC.'
        : 'Connexion impossible. ' + e.message);
    }
  };
  const keysDone = () => keys.every(k=>run.counts[k]>=target(k));
  function controls() {
    const live = online();
    const done = !current;
    const locked = busy || pending;
    const button = el('Connect');
    button.textContent = pending ? 'Annuler la connexion' : link ? 'Déconnecter' : run.frame ? 'Reconnecter' : 'Connecter';
    el('Cal').disabled = locked || !el('Fault').hidden || (!p.second && !live);
    el('Cal').textContent = p.second ? 'Calibrage sur console' : 'Calibrer les sticks';
    el('Power').disabled = el('Report').disabled = locked || !el('Fault').hidden;
    el('Gen').disabled = el('Side').disabled = !!link;
    el('Actions').hidden = done;
    el('Finish').hidden = !done;
    el('Finish').disabled = locked;
    el('Action').hidden = !steps[current]?.[2];
    el('Action').disabled = !live || locked || !el('Fault').hidden;
    const unavailable = ['haptic','lights'].includes(current) && !effectsDone[current];
    el('Pass').disabled = locked || !live || unavailable || !el('Fault').hidden ||
      (current === 'buttons' && !keysDone()) ||
      (current === 'motion' && !run.frame?.imu) || (current === 'mouse' && !run.mouseMoved) ||
      (current === 'sticks' && p.sides.some(s=>!run.sticks[s].rest || run.sticks[s].coverage < .9));
    el('Fail').disabled = !live || locked || unavailable;
    el('Retry').disabled = !live || locked;
    el('Skip').disabled = locked || !live;
    const completed = Object.keys(run.outcomes).length;
    el('Progress').textContent = completed + ' / ' + entries.length + ' étapes';
    for (const node of el('Nav').children) {
      const id = node.dataset.step;
      const result = run.outcomes[id];
      node.textContent = ({pass:'✓ ',fail:'✕ ',skip:'↷ '}[result] || '') + steps[id][0];
      node.title = labels[result] || 'Non testé';
      node.className = 'btn btn-sm btn-' + ({pass:'success',fail:'danger',skip:'secondary'}[result] || (current === id ? 'primary' : 'outline-secondary'));
      node.setAttribute('aria-current',current === id ? 'step' : 'false');
      node.disabled = locked;
    }
  }
  function select(id) {
    clearTimeout(auto);
    current = id;
    run.blocked = new Set(run.frame?.pressed || []);
    run.held.clear();
    el('Fault').hidden = true;
    el('Hint').textContent = '';
    el('Title').textContent = steps[id]?.[0] || 'Bilan du test';
    el('Help').textContent = steps[id]?.[1] || entries.map(k=>steps[k][0]+' · '+(labels[run.outcomes[k]] || 'Non testé')).join('\n');
    if (id === 'buttons') el('Help').textContent += p.pro ? (p.second ? ' GL et GR sont au dos.' : '') : ' Testez aussi SL et SR sur la tranche.';
    if (id && run.outcomes[id]) el('Help').textContent += ' Pour refaire le test, cliquez sur Recommencer.';
    el('Keys').hidden = id !== 'buttons';
    el('Dials').hidden = id !== 'sticks';
    el('Motion').hidden = !['motion','mouse'].includes(id);
    el('Action').textContent = steps[id]?.[2] || '';
    if (id === 'sticks') {
      const approx = p.sides.some(s=>!run.calibrated?.[s]);
      el('Hint').textContent = (approx ? 'Centre et course de référence estimés. ' : 'Étalonnage lu sur la manette. ') +
        'Couvrez au moins 90 % de chaque tour. Confirmez les écarts sur console.';
    }
    paint();
    controls();
  }
  function paint() {
    const frame = run.frame;
    const missing = [];
    for (const k of keys) {
      const n = run.counts[k] || 0;
      if (n < target(k)) missing.push(k);
      const node = shapes[k];
      const stage = run.failed.buttons?.includes(k) ? 'bad' : n >= target(k) ? 'ok' : n ? 'partial' : 'todo';
      if (node.dataset.state !== stage) node.dataset.state = stage;
      node.classList.toggle('pressed',!!frame?.pressed.includes(k));
    }
    el('Keys').textContent = !missing.length ? 'Toutes les touches ont répondu.' : missing.length <= 6 ?
      'À vérifier · ' + missing.join(', ') : 'Trois appuis courts par touche. Un seul pour les clics des sticks et les commandes système.';
    for (const side of p.sides) {
      const [x,y] = frame?.sticks[side] || [0,0];
      const cap = shapes[side+'S'];
      cap.setAttribute('transform','translate('+x*10+' '+y*10+')');
      if (current !== 'sticks') continue;
      const s = run.sticks[side];
      const ctx = dials[side].querySelector('canvas').getContext('2d');
      draw_stick_dial(ctx,93,93,66,x,y,{circularity_data:s.bins.slice(36).concat(s.bins.slice(0,36)),errorPercent:s.error === null ? null : s.error*100});
      dials[side].lastElementChild.textContent = 'Tour '+Math.round(s.coverage*100)+' % · Écart '+pct(s.error)+' · Dérive '+pct(s.rest?.drift);
    }
    if (!link && frame && ['motion','mouse'].includes(current)) {
      el('Motion').textContent = 'Mesure en pause. Reconnectez la manette pour continuer.';
      return;
    }
    if (current === 'motion') el('Motion').textContent = frame?.imu ?
      'Axes X / Y / Z\nGyroscope (°/s)\n'+format(frame.imu.gyro)+'\nAccélération (g)\n'+format(frame.imu.accel) : 'En attente des capteurs…';
    if (current === 'mouse') el('Motion').textContent = frame?.mouse ?
      'X  '+frame.mouse[0]+'     Y  '+frame.mouse[1]+(run.mouseMoved ? '\nDéplacement détecté' : '\nEn attente de mouvement…') : 'En attente du capteur…';
  }
  function observe(frame) {
    const time = performance.now();
    const first = !last;
    if (first) {
      run.blocked = new Set(frame.pressed);
      status('Connectée · ' + p.label);
      dirty = true;
    }
    last = time;
    const previous = run.frame;
    run.frame = frame;
    const charge = frame.charge || (frame.millivolts ? (frame.millivolts/1000).toFixed(2).replace('.',',')+' V' : 'Batterie non relevée');
    if (el('Charge').textContent !== charge) el('Charge').textContent = charge;
    if (cal.active) {
      cal.sample(frame);
      run.blocked = new Set(frame.pressed);
      run.held.clear();
      return;
    }
    if (document.getElementById('savModal').classList.contains('show')) return;
    if (current === 'buttons' && el('Fault').hidden && !run.outcomes.buttons) {
      let released = false;
      for (const k of keys) {
        if (frame.pressed.includes(k)) {
          if (!run.blocked.has(k)) run.held.add(k);
        } else {
          run.blocked.delete(k);
          if (run.held.delete(k)) {
            run.counts[k] = (run.counts[k] || 0) + 1;
            released = true;
          }
        }
      }
      if (released && keysDone()) {
        controls();
        clearTimeout(auto);
        auto = setTimeout(()=>{ if (current === 'buttons' && online() && el('Fault').hidden) decide('pass'); },450);
      }
    }
    if (current === 'sticks' && !run.outcomes.sticks) {
      for (const side of p.sides) {
        const xy = frame.sticks[side];
        if (!xy) continue;
        run.sticks[side].add(...xy);
        if (sampling) sampling[side].push(xy);
      }
    }
    if (current === 'mouse' && frame.mouse && previous?.mouse) {
      if (frame.mouse.some((v,i)=>v!==previous.mouse[i])) run.mouseMoved = true;
    }
    if (first || time-lastDraw > 40 || previous.pressed.join() !== frame.pressed.join()) {
      paint();
      lastDraw = time;
    }
    if (first || current === 'motion' || current === 'mouse' || current === 'sticks') {
      if (first || time-(run.checked || 0) > 250) { controls(); run.checked = time; }
    }
  }
  function decide(result, faults=[]) {
    if (!current || busy || !online()) return;
    const id = current;
    run.outcomes[id] = result;
    run.failed[id] = faults;
    select(entries.slice(entries.indexOf(id)+1).find(k=>!run.outcomes[k]) || entries.find(k=>!run.outcomes[k]) || null);
  }
  el('Pass').onclick = () => decide('pass');
  el('Skip').onclick = () => decide('skip');
  el('Fail').onclick = () => {
    clearTimeout(auto);
    const options = current === 'buttons' ? keys : current === 'sticks' ? p.sides.map(sideLabel)
      : current === 'motion' ? ['Gyroscope','Accéléromètre'] : [];
    if (!options.length) return decide('fail');
    el('Fault').hidden = false;
    el('Options').replaceChildren();
    for (const option of options) {
      const label = document.createElement('label');
      label.className = 'border rounded p-1 small';
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.value = option;
      box.checked = !!run.failed[current]?.includes(option);
      label.append(box,' '+option);
      el('Options').append(label);
    }
    el('Options').onchange = () => {el('Confirm').disabled = !el('Options').querySelector(':checked');};
    el('Options').onchange();
    el('Fault').scrollIntoView({block:'nearest'});
    controls();
  };
  el('Confirm').onclick = () => decide('fail',[...el('Options').querySelectorAll(':checked')].map(x=>x.value));
  el('Retry').onclick = () => {
    delete run.outcomes[current];
    delete run.failed[current];
    delete effectsDone[current];
    if (current === 'buttons') run.counts = {};
    if (current === 'mouse') run.mouseMoved = false;
    if (current === 'sticks') resetSticks();
    select(current);
  };
  el('Action').onclick = async () => {
    if (!online() || busy) return;
    busy = true;
    controls();
    const id = current;
    const session = link;
    if (id === 'sticks') {
      delete run.outcomes.sticks;
      delete run.failed.sticks;
      sampling = Object.fromEntries(p.sides.map(s=>[s,[]]));
      el('Hint').textContent = 'Mesure en cours… Ne touchez plus la manette pendant trois secondes.';
      timer = setTimeout(()=>{
        if (session !== link) return;
        for (const side of p.sides) run.sticks[side].rest = online() && !document.hidden ? restStats(sampling[side]) : null;
        sampling = null;
        busy = false;
        el('Hint').textContent = p.sides.some(s=>!run.sticks[s].rest) ? 'Signal insuffisant. Recommencez au repos.'
          : 'Mesure terminée. Vérifiez la dérive et la circularité avant de valider.' +
            (p.sides.some(s=>!link.calibration[s]) ? ' Références estimées.' : '');
        controls();
        paint();
      },3000);
      return;
    }
    el('Hint').textContent = 'Test en cours…';
    effectsDone[id] = false;
    timer = setTimeout(() => {
      if (session === link) lose('La commande est restée sans réponse.');
    },5000);

    try {
      await session.effect(id);
      if (session !== link) return;
      effectsDone[id] = true;
      el('Hint').textContent = 'Confirmez le résultat sur la manette.';
    } catch {
      if (session !== link) return;
      effectsDone[id] = false;
      el('Hint').textContent = 'Commande indisponible. Passez cette étape, aucun défaut déduit.';
    } finally {
      if (session === link) { clearTimeout(timer); busy = false; controls(); }
    }
  };
  function showReport(focusBattery) {
    clearTimeout(auto);
    dirty = true;
    const checks = {buttons:'Touches'};
    const results = {};
    function add(step,key,label) {
      checks[key] = label;
      const outcome = run.outcomes[step];
      results[key] = outcome === 'pass' ? true : outcome === 'fail' &&
        (!run.failed[step]?.length || run.failed[step].includes(label)) ? false : null;
    }
    results.buttons = run.outcomes.buttons === 'pass' ? true : run.outcomes.buttons === 'fail' ? false : null;
    for (const side of p.sides) add('sticks',side === 'L' ? 'left' : 'right',sideLabel(side));
    add('motion','gyro','Gyroscope');
    add('motion','accelerometer','Accéléromètre');
    if (p.mouse) add('mouse','Capteur de souris');
    add('haptic','haptic','Vibrations');
    add('lights','lights','Voyants');
    const measures = p.sides.filter(s=>run.adjusted?.[s] || run.sticks[s].rest || run.sticks[s].error !== null).map(s=>{
      const stick = run.sticks[s];
      return sideLabel(s)+' · Dérive '+pct(stick.rest?.drift)+' · Écart circulaire '+pct(stick.error)+
        (link?.calibration[s] || run.calibrated?.[s] ? '' : ' · Référence estimée') + (run.adjusted?.[s] ? ' · '+run.adjusted[s] : '');
    });
    openPadReport({family:'Nintendo',model:p.label,measured:!!run.frame,names:keys.map(reportKey),groups:{buttons:keys.map((_,i)=>i)},
      checks,results,failedKeys:(run.failed.buttons || []).map(reportKey),measures,warnings:[],focusBattery,
      readCharge:()=>run.frame?.charge,readVoltage:()=>run.frame?.millivolts,
      back:()=>{run.blocked = new Set(run.frame?.pressed || []);run.held.clear();},
      reset
    });
  }
  el('Report').onclick = el('Finish').onclick = () => showReport(false);
  el('Power').onclick = () => showReport(true);
}
