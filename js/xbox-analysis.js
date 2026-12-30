// Adapted from Deadzone and Xbox ControllerBench (MIT, see CREDITS.md).
// Gamepad API standard mapping only. System buttons can be intercepted by Windows.
export const names = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Vue', 'Menu', 'LS', 'RS',
  'Haut', 'Bas', 'Gauche', 'Droite'];
export const groups = {
  buttons: [0,1,2,3], dpad: [12,13,14,15], shoulders: [4,5], system: [8,9],
  clicks: [10,11], lt: [6], rt: [7]
};
export const xboxChecks = {
  buttons: 'Boutons A, B, X, Y', dpad: 'Croix directionnelle', shoulders: 'Boutons LB / RB',
  system: 'Vue / Menu', clicks: 'Clics LS / RS', haptic: 'Vibrations', lt: 'Gâchette LT',
  rt: 'Gâchette RT', left: 'Stick gauche', right: 'Stick droit', usb: 'Connecteur USB', headphone: 'Prise casque',
  impulse: 'Vibrations LT / RT', lights: 'Voyant Xbox', microphone: 'Micro du casque', imu: 'Gyroscope'
};
export const pct = n => n == null ? '—' : (n * 100).toFixed(1).replace('.', ',') + ' %';
export const compatible = pad => pad?.connected && pad.mapping === 'standard' &&
  pad.axes.length >= 4 && pad.buttons.length >= 16 && !/dualshock|dualsense|playstation|054c|nintendo/i.test(pad.id);

export function restStats(samples) {
  if (samples.length < 30) return null;
  let sx = 0, sy = 0, peak = 0;
  for (const [x, y] of samples) {
    sx += x;
    sy += y;
    peak = Math.max(peak, Math.hypot(x, y));
  }
  return { drift: Math.hypot(sx, sy) / samples.length, peak };
}

export class Stick {
  bins = new Array(72).fill(0);
  filled = 0;
  rest = null;
  x = 0;
  y = 0;
  add(x, y) {
    this.x = x;
    this.y = y;
    const r = Math.hypot(x, y);
    if (r < .5) return;
    const i = Math.floor((Math.atan2(y, x) + Math.PI) * 36 / Math.PI) % 72;
    if (!this.bins[i]) this.filled++;
    this.bins[i] = Math.max(r, this.bins[i]);
  }
  get coverage() { return this.filled / 72; }
  get error() {
    if (this.coverage < .9) return null;
    return this.bins.reduce((sum, r) => sum + (r ? Math.abs(r - 1) : 0), 0) / this.filled;
  }
  // These are prompts to review, never a diagnosis or manufacturer's tolerances.
  get review() {
    return this.rest?.drift >= .06 || this.rest?.peak >= .1 ||
      this.error >= .2 || (this.error !== null && this.bins.some(r => r && r < .85));
  }
}

export class Button {
  down = false;
  presses = 0;
  peak = 0;
  last = null;
  released = false;
  rapid = false;
  add(button, trigger, time) {
    const down = trigger ? button.value > (this.down ? .05 : .15) : button.pressed;
    if (down && !this.down) {
      this.presses++;
      if (this.last !== null && time - this.last < 100) this.rapid = true;
      this.last = time;
    }
    this.peak = Math.max(this.peak, button.value);
    this.down = down;
    if (down) this.released = false;
    else if (this.presses) this.released = true;
  }
  valid(trigger) {
    return this.released && !this.rapid && (!trigger || this.peak >= .95);
  }
}

export function newRun(labels = names) {
  return { buttons: labels.map(() => new Button()), sticks: [new Stick(), new Stick()], vibration: null };
}

export function reportData(run, labels = names) {
  const { buttons, sticks, vibration } = run;
  const results = { haptic: vibration };
  for (const [key, ids] of Object.entries(groups)) {
    results[key] = ids.every(i => buttons[i].valid(i === 6 || i === 7)) ? true : null;
  }
  if (buttons[16]) results.ps = buttons[16].valid(false) ? true : null;
  const warnings = [];
  const rapid = labels.filter((_, i) => buttons[i].rapid);
  if (rapid.length) warnings.push('Appuis rapprochés à vérifier sur ' + rapid.join(', '));
  const held = labels.filter((_, i) => buttons[i].down);
  if (held.length) warnings.push('Commandes encore enfoncées au dernier relevé : ' + held.join(', '));
  sticks.forEach((s, i) => {
    results[i ? 'right' : 'left'] = s.rest && s.error !== null && !s.review ? true : null;
    if (s.review) warnings.push('Vérifier le stick ' + (i ? 'droit' : 'gauche'));
  });
  const pair = fn => sticks.map(fn).join(' / ');
  const triggers = buttons.slice(6, 8).map((b, i) => {
    if (b.peak > 0 && b.peak < .95) warnings.push('Course à vérifier sur ' + labels[6+i]);
    return pct(b.peak || null);
  });
  return {
    results, warnings, presses: buttons.map(b => b.presses),
    measures: [
      'Sticks G / D     Dérive moyenne   ' + pair(s => pct(s.rest?.drift)) + '      Pic au repos   ' + pair(s => pct(s.rest?.peak)),
      'Écart circulaire G / D   ' + pair(s => pct(s.error)) + '      Course max. ' + labels[6] + ' / ' + labels[7] + '   ' + triggers.join(' / ')
    ]
  };
}
