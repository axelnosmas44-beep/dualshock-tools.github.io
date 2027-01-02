import {readCalibration} from './nintendo-protocol.js';

const view = data=>new DataView(Uint8Array.from(data).buffer);
const name = side=>side==='L'?'Stick gauche':'Stick droit';
const eq = (a,b)=>JSON.stringify(a)===JSON.stringify(b);
function dataFor(side,c) {
  const values = side==='L' ? [c.plus,c.center,c.minus] : [c.center,c.minus,c.plus];
  return [0xb2,0xa1,...values.flatMap(([x,y])=>[x&255,(x>>8)|((y&15)<<4),y>>4])];
}
export function steady(points) {
  if (points.length<40) throw new Error('Pas assez de mesures. Vérifiez la liaison et recommencez.');
  return [0,1].map(i=>{
    const v = points.map(p=>p[i]).sort((a,b)=>a-b);
    if (v.at(-1)-v[0]>80) throw new Error('Le centre est instable. Relâchez le stick et recommencez.');
    return v[Math.floor(v.length/2)];
  });
}
export function travel(points,center,ref,side) {
  const bins = new Set();
  for (const [x,y] of points) {
    const dx=x-center[0], dy=y-center[1];
    if (Math.hypot(dx,dy)>0.62*Math.min(...ref.minus,...ref.plus))
      bins.add(Math.floor((Math.atan2(dy,dx)+Math.PI)*18/Math.PI)%36);
  }
  if (points.length<80 || bins.size<34) throw new Error('Course incomplète. Faites deux tours lents en butée.');
  const c={center,minus:[],plus:[]};
  for (const i of [0,1]) {
    const v=points.map(p=>p[i]).sort((a,b)=>a-b);
    c.minus.push(center[i]-v[2]);
    c.plus.push(v.at(-3)-center[i]);
  }
  const bytes=dataFor(side,c);
  if (!eq(readCalibration(view(bytes),2,side),c) || !plausible(c,ref))
    throw new Error('Mesures trop éloignées des réglages d’usine. Vérifiez le stick avant de recommencer.');
  return bytes;
}
function plausible(c,ref) {
  return c && c.center.every((v,i)=>Math.abs(v-ref.center[i])<=350 &&
    ['minus','plus'].every(k=>c[k][i]>=.65*ref[k][i] && c[k][i]<=1.35*ref[k][i]));
}
export function decodeSlot(bytes,snapshot) {
  if (!Array.isArray(bytes) || bytes.length!==11 || !bytes.every(n=>Number.isInteger(n)&&n>=0&&n<=255))
    throw new Error('Format de sauvegarde invalide.');
  const factory=readCalibration(view(snapshot.factory),0,snapshot.side);
  if (bytes.every(b=>b===255) || bytes.every(b=>b===0)) return factory;
  const c=readCalibration(view(bytes),2,snapshot.side);
  if (bytes[0]!==0xb2 || bytes[1]!==0xa1 || !c) throw new Error('Réglage utilisateur illisible. Utilisez la console.');
  return c;
}
async function checksum(data) {
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(data)));
  return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
}
export async function makeFile(data) {
  return JSON.stringify({data,checksum:await checksum(data)},null,2);
}
export async function readFile(text,current,exact) {
  const {data,checksum:sum}=JSON.parse(text);
  if (!data || await checksum(data)!==sum || !eq({...current,user:data.user},data))
    throw new Error('Fichier modifié ou issu d’une autre manette ou d’un autre stick.');
  if (exact && !eq(current,data)) throw new Error('Rouvrez la sauvegarde du réglage actuel, puis réessayez.');
  decodeSlot(data.user,current);
  return data.user;
}

export function calibrationDialog(onSuccess) {
  const el=id=>document.getElementById('nc'+id);
  const dialog=el('Dialog');
  let session;
  const message=(value,error=false)=>{
    el('Message').textContent=value;
    el('Message').classList.toggle('text-danger',error);
  };
  function close() {
    if (!session) return;
    clearTimeout(session.timer);
    session=null;
    dialog.close();
  }
  function stopClose(event) {
    if (!session?.writing) return;
    event.preventDefault();
    if (event.type==='beforeunload') event.returnValue='';
  }
  window.addEventListener('beforeunload',stopClose);
  dialog.addEventListener('cancel',e=>{stopClose(e); if (!e.defaultPrevented) close();});
  el('Cancel').onclick=()=>{if (!session?.writing) close();};
  function show(step) {
    for (const id of ['Choose','Save','Verify','Capture','Preview','Done','Console']) el(id).hidden=id!==step;
  }
  function open(p,link,ready) {
    session={p,link,ready,writing:false};
    el('Cancel').disabled=false;
    el('Cancel').textContent='Fermer';
    el('Title').textContent='Calibration · '+p.label;
    el('Side').replaceChildren(...p.sides.map(s=>new Option(name(s),s)));
    el('Side').disabled=!p.pro;
    el('Position').textContent='';
    el('Restore').value=el('Check').value='';
    el('Read').disabled=false;
    message('');
    show(p.second?'Console':'Choose');
    dialog.showModal();
  }
  el('Read').onclick=async()=>{
    const s=session;
    el('Read').disabled=true;
    try {
      if (!s.ready()) throw new Error('Rechargez la manette et vérifiez le Bluetooth. Charge minimale requise pour cet outil · moyenne.');
      s.side=el('Side').value;
      el('Side').disabled=true;
      message('Lecture de la manette…');
      const data=await s.link.snapshot(s.side);
      if (s!==session) return;
      s.backup=data;
      const old=decodeSlot(data.user,data);
      s.file=await makeFile(data);
      if (s!==session) return;
      el('Title').textContent=s.p.label+' · '+name(s.side);
      s.name='SAV-Switch-'+data.unit.slice(0,8)+'-'+s.side+'-'+Date.now()+'.json';
      message('Centre actuel X / Y · '+old.center.join(' / '));
      show('Save');
    } catch (e) {
      if (s!==session) return;
      message(e.message,true);
      el('Read').disabled=false;
      el('Side').disabled=!s.p.pro;
    }
  };
  function download() {
    const url=URL.createObjectURL(new Blob([session.file],{type:'application/json'}));
    const a=document.createElement('a');
    a.href=url;
    a.download=session.name;
    a.click();
    setTimeout(()=>URL.revokeObjectURL(url),20000);
    el('Filename').textContent=session.name;
    show('Verify');
  }
  el('Download').onclick=el('Again').onclick=download;
  function preview(s,bytes,restore) {
    const current=decodeSlot(s.backup.user,s.backup);
    const proposed=decodeSlot(bytes,s.backup);
    if (eq(bytes,s.backup.user)) throw new Error('Ces valeurs sont déjà présentes. Aucun changement nécessaire.');
    s.next=bytes;
    s.restore=restore;
    const desc=c=>'Centre '+c.center.join(' / ')+'  ·  Course − '+c.minus.join(' / ')+'  ·  Course + '+c.plus.join(' / ');
    el('Before').textContent=desc(current);
    el('After').textContent=desc(proposed);
    el('Apply').textContent=restore?'Restaurer sur la manette':'Enregistrer sur la manette';
    el('Apply').disabled=false;
    el('Restart').disabled=false;
    show('Preview');
    message(restore?'Restauration de la sauvegarde sélectionnée.':'Centre et course mesurés. Vérifiez les valeurs X / Y.');
  }
  for (const id of ['Check','Restore']) el(id).onchange=async e=>{
    const s=session, file=e.target.files[0];
    e.target.value='';
    if (!file) return;
    try {
      if (file.size>4096) throw new Error('Fichier trop volumineux.');
      const bytes=await readFile(await file.text(),s.backup,id==='Check');
      if (s!==session || s.writing || s.phase) return;
      if (id==='Restore') preview(s,bytes,true);
      else {
        s.verified=true;
        show('Capture');
        el('Start').disabled=false;
        el('Start').textContent='Mesurer le centre · 2 s';
        el('Restore').disabled=false;
        message('Sauvegarde vérifiée. Posez la manette et relâchez le stick.');
      }
    } catch(e) { if (s===session) message(e instanceof SyntaxError?'Sélectionnez un fichier JSON de cette application.':e.message,true); }
  };
  function resetCapture(s) {
    s.phase=null;
    el('Position').textContent='';
    s.next=null;
    s.center=null;
    show('Capture');
    el('Start').textContent='Mesurer le centre · 2 s';
    el('Start').disabled=el('Restore').disabled=false;
  }
  el('Restart').onclick=()=>{resetCapture(session);message('Relâchez le stick et recommencez.');};
  el('Start').onclick=()=>{
    const s=session;
    if (!s?.verified || !s.ready()) return message('Vérifiez la liaison et la charge.',true);
    if (s.phase==='turn') {
      try {
        const bytes=travel(s.points,s.center,readCalibration(view(s.backup.factory),0,s.side),s.side);
        s.phase=null;
        preview(s,bytes,false);
      } catch(e) {resetCapture(s);message(e.message,true);}
      return;
    }
    s.phase='center';
    s.points=[];
    el('Start').disabled=el('Restore').disabled=true;
    message('Ne touchez plus le stick pendant deux secondes…');
    s.timer=setTimeout(()=>{
      if (session!==s) return;
      try {
        s.center=steady(s.points);
        s.points=[];
        s.phase='turn';
        el('Start').textContent='Vérifier la course';
        el('Start').disabled=false;
        message('Faites deux tours lents en butée, relâchez le stick puis cliquez sur « Vérifier la course ».');
      } catch(e){resetCapture(s);message(e.message,true);}
    },2000);
  };
  el('Apply').onclick=async()=>{
    const s=session;
    if (!s?.verified || !s.next || s.writing || !s.ready()) return message('Vérifiez la charge et la connexion.',true);
    if (!confirm((s.restore?'Restaurer':'Enregistrer')+' le réglage permanent du '+name(s.side).toLowerCase()+' de cette manette ? Gardez la sauvegarde et ne déconnectez rien pendant l’écriture.')) return;
    s.writing=true;
    el('Cancel').disabled=el('Apply').disabled=el('Restart').disabled=true;
    message('Écriture et relecture… Ne débranchez pas la manette.');
    try {
      await s.link.storeStick(s.backup,s.next,()=>session===s && s.ready());
      if (session!==s) return;
      onSuccess(s.side,s.restore);
      message('Réglage enregistré et vérifié par relecture.');
      show('Done');
    } catch(e) {
      if (s===session) message(e.message+' Fermez cet écran avant de réessayer.',true);
    } finally {
      s.writing=false;
      if (s===session) el('Cancel').disabled=false;
    }
  };
  return {open,close,get active(){return !!session;},get writing(){return !!session?.writing;},sample(frame){
    const s=session;
    if (!s?.phase || !frame.positions?.[s.side]) return;
    if (s.points.length<5000) s.points.push(frame.positions[s.side]);
    if (s.phase==='turn' && s.points.length%8===0) el('Position').textContent='X / Y · '+frame.positions[s.side].join(' / ');
  }};
}
