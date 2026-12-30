const el = id => document.getElementById('xb' + id);

export function supportsImpulse(pad) {
  const actuator = pad?.vibrationActuator;
  return !!(actuator?.playEffect && actuator.effects?.includes('trigger-rumble'));
}

export async function playTriggers(pad, active) {
  if (!supportsImpulse(pad)) return false;
  try {
    for (const [leftTrigger, rightTrigger] of [[.7, 0], [0, .7]]) {
      if (!active()) return false;
      const result = await pad.vibrationActuator.playEffect('trigger-rumble', {
        duration:500, startDelay:0, strongMagnitude:0, weakMagnitude:0, leftTrigger, rightTrigger
      });
      if (result !== 'complete') return false;
    }
    return active();
  } catch {
    return false;
  }
}

// Audio uses the system devices. Never infer that a sound reached the controller.
// Only request microphone permission on an explicit click, never on step entry.
export function createHeadsetTests() {
  let context, stream, timer, frame, epoch = 0;
  const toneHint = el('ToneHint').textContent;
  const micHint = el('MicHint').textContent;
  function stop() {
    epoch++;
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    stream?.getTracks().forEach(track => track.stop());
    stream = null;
    context?.close().catch(() => {});
    context = null;
    el('Mic').disabled = el('Tone').disabled = false;
    el('Level').value = 0;
    el('ToneHint').textContent = toneHint;
    el('MicHint').textContent = micHint;
  }

  el('Tone').onclick = async () => {
    stop();
    const ticket = epoch;
    el('Tone').disabled = true;
    try {
      context = new AudioContext();
      await context.resume();
      if (epoch !== ticket) return;
      const start = context.currentTime;
      for (const [offset,pan] of [[0,-1],[.8,1]]) {
        const osc = context.createOscillator();
        const channel = context.createStereoPanner();
        const level = context.createGain();
        channel.pan.value = pan;
        osc.frequency.value = 500;
        level.gain.setValueAtTime(0,start + offset);
        level.gain.linearRampToValueAtTime(.055,start + offset + .03);
        level.gain.linearRampToValueAtTime(0,start + offset + .55);
        osc.connect(level).connect(channel).connect(context.destination);
        osc.start(start + offset);
        osc.stop(start + offset + .56);
      }
      el('ToneHint').textContent = 'Gauche…';
      timer = setTimeout(() => {
        el('ToneHint').textContent = 'Droite…';
        timer = setTimeout(() => {
          stop();
          el('ToneHint').textContent = 'Avez-vous entendu le son dans chaque écouteur du casque relié à la manette ?';
        },750);
      },800);
    } catch {
      if (epoch !== ticket) return;
      stop();
      el('ToneHint').textContent = 'Lecture indisponible. Vérifiez la sortie Windows ou passez cette étape.';
    }
  };

  el('Mic').onclick = async () => {
    stop();
    const ticket = epoch;
    el('Mic').disabled = true;
    el('MicHint').textContent = 'En attente de l’autorisation du navigateur…';
    try {
      context = new AudioContext();
      await context.resume();
      if (epoch !== ticket) return;
      const input = await navigator.mediaDevices.getUserMedia({ audio:true, video:false });
      if (ticket !== epoch) {
        input.getTracks().forEach(track => track.stop());
        return;
      }
      stream = input;
      const label = input.getAudioTracks()[0]?.label || 'Entrée par défaut du PC';
      el('MicHint').textContent = label + ' · Parlez dans le micro du casque.';
      const analyser = context.createAnalyser();
      analyser.fftSize = 1024;
      context.createMediaStreamSource(input).connect(analyser);
      const samples = new Float32Array(analyser.fftSize);
      function tick() {
        analyser.getFloatTimeDomainData(samples);
        const rms = Math.sqrt(samples.reduce((sum,v) => sum + v*v,0) / samples.length);
        el('Level').value = Math.min(1, rms * 6);
        frame = requestAnimationFrame(tick);
      }
      tick();
      timer = setTimeout(() => {
        stop();
        el('MicHint').textContent = label + ' · Test terminé. Ne validez que si le niveau du micro du casque réagissait.';
      },8000);
    } catch {
      if (ticket !== epoch) return;
      stop();
      el('MicHint').textContent = 'Micro indisponible ou autorisation refusée. Passez cette étape si nécessaire.';
    }
  };
  window.addEventListener('pagehide',stop);
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  el('QuickModal').addEventListener('hide.bs.modal',stop);
  return stop;
}
