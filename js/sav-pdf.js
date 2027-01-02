// Use the self-contained ES build so Rollup does not need a CommonJS plugin.
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib/dist/pdf-lib.esm.min.js';
import savenayLogo from '../assets/easycash-savenay.png';

const ink = rgb(.08, .14, .21);
const muted = rgb(.28, .34, .41);
const red = rgb(.77, .09, .16);
const green = rgb(.02, .38, .28);
const pale = rgb(.94, .96, .97);
const rule = rgb(.82, .85, .89);
const width = 519;
const height = 842;
const margin = 38;

export async function createSavPdf(data) {
  const doc = await PDFDocument.create();
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const allowed = new Set(regular.getCharacterSet());
  // Standard PDF fonts cover French, but unsupported characters must not abort export.
  function clean(value) {
    return Array.from(String(value || '—').normalize('NFC').replace(/\s/g, ' '),
      c => allowed.has(c.codePointAt(0)) ? c : '?').join('');
  }
  let page;
  function text(value, x, top, size = 10, font = regular, color = ink, max = width, right = false) {
    const str = clean(value);
    const fitted = Math.min(size, max * size / font.widthOfTextAtSize(str, size));
    page.drawText(str, {
      x: right ? x - font.widthOfTextAtSize(str, fitted) : x,
      y: height - top, size: fitted, font, color
    });
  }
  function box(x, top, w, h = 1, color = rule) {
    page.drawRectangle({ x, y: height - top - h, width: w, height: h, color });
  }
  function field(label, value, x, top, w) {
    text(label, x, top, 8, bold, muted, w);
    text(value, x, top + 18, 11, bold, ink, w);
  }
  function section(n, title, top) {
    text(n, margin, top, 10, bold, red);
    text(title, 62, top, 13, bold);
  }
  function wrap(value, font = regular, size = 10, max = width - 8) {
    const lines = [];
    for (const paragraph of (value || 'Non renseigné').split('\n')) {
      if (!paragraph.trim()) {
        lines.push('');
        continue;
      }
      let line = '';
      for (const word of clean(paragraph).trim().split(/ +/)) {
        const candidate = line ? line + ' ' + word : word;
        if (font.widthOfTextAtSize(candidate, size) <= max) {
          line = candidate;
        } else {
          if (line) lines.push(line);
          line = '';
          for (const char of word) {
            if (font.widthOfTextAtSize(line + char, size) > max) {
              lines.push(line);
              line = '';
            }
            line += char;
          }
        }
      }
      lines.push(line);
    }
    return lines;
  }
  const date = data.date.toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });
  doc.setTitle('Rapport SAV • Manette');
  const isSavenay = data.store?.toLowerCase().replace(/\s+/g, '') === 'easycashsavenay';
  const logo = isSavenay ? await doc.embedPng(savenayLogo) : null;
  function drawProduct({ digits, bars, modules }) {
    // Reserve blank space on both sides, including for the longest Code 128.
    const center = 471;
    // 0.96 pt gives long codes two pixels per module even at 150 dpi.
    const unit = modules <= 117 ? 1.25 : 0.96;
    const start = center - modules * unit / 2;
    const black = rgb(0, 0, 0);
    for (const [offset, span] of bars) {
      box(start + offset * unit, 22, span * unit, 38, black);
    }
    const labelWidth = bold.widthOfTextAtSize(digits, 10);
    text(digits, center - labelWidth / 2, 73, 10, bold, black);
  }
  function addPage() {
    page = doc.addPage([595, height]);
    if (logo) {
      const size = logo.scaleToFit(168, 75);
      page.drawImage(logo, { x: 25, y: height - 48 - size.height / 2, ...size });
    } else {
      text(data.store || 'Service après-vente', margin, 54, 12, bold, red, 143);
    }
    if (data.product) {
      text('Rapport SAV  /  Manette', 199, 46, 16, bold, ink, 174);
      text('Édité le ' + date, 199, 64, 10, regular, muted, 174);
      drawProduct(data.product);
    } else {
      text('Rapport SAV  /  Manette', 201, 56, 19, bold, ink, 226);
      text('ÉDITÉ LE', 557, 42, 8, bold, muted, 118, true);
      text(date, 557, 59, 11, bold, ink, 118, true);
    }
    box(margin, 88, width);
    box(margin, 793, width);
    text('Dossier  ' + (data.reference || 'non renseigné'), margin, 811, 9, bold, ink, 300);
  }
  addPage();
  field('N° DE DOSSIER', data.reference, 38, 111, 180);
  field('VENDEUR', data.agent, 236, 111, 157);
  field('MODE DE SAISIE', data.diagnostic ? 'Diagnostic ' + data.diagnostic.family : data.connected ? 'Manette USB' : 'Sans connexion', 415, 111, 142);
  field('MODÈLE', data.model, 38, 154, 180);
  field('N° DE SÉRIE', data.serial, 236, 154, 157);
  field('CHARGE BATTERIE', data.battery, 415, 154, 142);

  const extra = [];
  function paragraph(title, value, top, limit) {
    const lines = wrap(value);
    if (lines.length > limit) {
      extra.push([title, lines.splice(limit - 1)]);
      lines.push('Suite en annexe');
    }
    lines.forEach((line, i) => {
      if (line) text(line, margin, top + i * 14, 10, regular, value ? ink : muted);
    });
  }
  const count = status => data.rows.filter(row => row[1] === status).length;
  const failures = data.failures.length;
  const tested = count('Conforme') + failures;
  const message = failures ? data.failures.join('  •  ') : tested
    ? 'Aucun défaut relevé sur les fonctions testées.' : 'Aucun contrôle réalisé.';
  const lines = wrap(message, bold, 11, width - 28);
  const summaryHeight = 32 + 14 * lines.length;
  const accent = failures ? red : muted;
  box(margin, 186, width, summaryHeight, failures ? rgb(1, .94, .94) : pale);
  box(margin, 186, 3, summaryHeight, accent);
  text(failures ? 'FONCTIONS EN DÉFAUT' : 'BILAN DES CONTRÔLES', 51, 202, 9, bold, accent);
  lines.forEach((line, i) => text(line, 51, 219 + i * 14, 11, bold, ink, width - 28));

  const issueTop = 207 + summaryHeight;
  section('01', 'Panne signalée', issueTop);
  paragraph('Panne signalée', data.issue, issueTop + 18, Math.floor((334 - issueTop) / 14));
  section('02', 'Contrôles en magasin', 348);
  text(tested + (tested === 1 ? ' réalisé' : ' réalisés') + '   /   ' + failures + ' en défaut', 557, 348, 10, bold,
    failures ? red : muted, 245, true);
  const rowHeight = Math.min(22, 132 / Math.ceil(data.rows.length / 2));
  data.rows.forEach(([name, status], i) => {
    const top = 359 + Math.floor(i / 2) * rowHeight;
    const x = margin + (i % 2) * 266;
    if (i % 4 < 2) box(x, top, 253, rowHeight, pale);
    text(name, x + 7, top + rowHeight / 2 + 3.5, 10, regular, ink, 140);
    const color = status === 'Défaut' ? red : status === 'Conforme' ? green : muted;
    text(status, x + 246, top + rowHeight / 2 + 3.5, 9, bold, color, 91, true);
  });
  box(margin, 492, width);
  if (data.diagnostic) {
    data.diagnostic.measures.forEach((line, i) => text(line, margin, 510 + i * 15, 10, i ? regular : bold, ink, width));
  } else {
    text('Position des sticks', margin, 510, 10, bold);
    text(data.positions || 'Non relevée', 557, 510, 10, bold, ink, 365, true);
    text('Relevé instantané des axes. Cette mesure seule ne permet pas de confirmer une dérive.', margin, 525, 9, regular, muted);
  }
  section('03', 'Décision du magasin', 550);
  box(margin, 563, width, 50, pale);
  field('CONCLUSION', data.decision, 49, 581, 240);
  field('SUITE À DONNER', data.action, 312, 581, 230);
  const evaluation = data.evaluation;
  const powerLines = evaluation ? [evaluation.summary, evaluation.detail].filter(Boolean) : [];
  if (powerLines.length) {
    text('Batterie', margin, 632, 10, bold);
    text(powerLines[0], margin + 62, 632, 10, regular, ink, width - 62);
    if (powerLines[1]) {
      const wrapped = wrap(powerLines[1], regular, 9, width);
      powerLines.splice(1,1,...wrapped);
      wrapped.forEach((line,i) => text(line, margin, 646 + i * 14, 9, regular, muted, width));
    }
  }
  const offset = powerLines.length * 14 + (powerLines.length ? 6 : 0);
  text('Observations et interventions', margin, 635 + offset, 11, bold);
  paragraph('Observations et interventions', data.notes, 655 + offset, Math.max(2,7 - powerLines.length));
  text('Visa du vendeur', margin, 771, 9, bold, muted);
  box(120, 772, 151);
  text('Date de suivi', 320, 771, 9, bold, muted);
  box(391, 772, 166);

  // Keep the summary printable on one sheet, carrying long entries over in full.
  let top = 800;
  for (const [title, lines] of extra) {
    while (lines.length) {
      if (top > 724) {
        addPage();
        top = 120;
      }
      text(title + ' (suite)', margin, top, 13, bold);
      top += 22;
      while (lines.length && top < 778) {
        const line = lines.shift();
        if (line) text(line, margin, top);
        top += 14;
      }
      top += 20;
    }
  }
  doc.getPages().forEach((current, i) => {
    page = current;
    text('SAV    /    ' + (i + 1) + ' sur ' + doc.getPageCount(), 557, 811, 9, bold, muted, 150, true);
  });
  return doc.save();
}
