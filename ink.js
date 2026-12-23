/* Folio - ink: vector sketch canvas, sketch editor, handwriting pad */
(function () {
'use strict';
const F = window.F;

F.InkCanvas = class {
  constructor(o) {
    this.w = o.w || 1200; this.h = o.h || 800; this.bg = o.bg || 'transparent';
    this.strokes = o.strokes ? JSON.parse(JSON.stringify(o.strokes)) : [];
    this.tool = 'pen'; this.color = o.color || '#111111'; this.width = o.width || 4;
    this.ops = []; this.redo = []; this.penSeen = false; this.cur = null; this.onChange = o.onChange || (() => { });
    this.onStrokeEnd = o.onStrokeEnd || (() => { }); this.erR = 14;
    this.canvas = F.h('canvas', { class: 'inkc' });
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(this.w * this.dpr); this.canvas.height = Math.round(this.h * this.dpr);
    this.g = this.canvas.getContext('2d');
    const c = this.canvas;
    c.addEventListener('pointerdown', (e) => this.down(e)); c.addEventListener('pointermove', (e) => this.move(e));
    c.addEventListener('pointerup', (e) => this.up(e)); c.addEventListener('pointercancel', (e) => this.up(e));
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    this.render();
  }
  pos(e) { const r = this.canvas.getBoundingClientRect(); return [(e.clientX - r.left) * this.w / r.width, (e.clientY - r.top) * this.h / r.height, e.pointerType === 'pen' ? (e.pressure || 0.5) : 0.5, Math.round(e.timeStamp)]; }
  bgFill(g, w, h, bg) { if (bg && bg !== 'transparent') { g.fillStyle = bg; g.fillRect(0, 0, w, h); } }
  down(e) {
    if (e.pointerType === 'pen') this.penSeen = true;
    if (e.pointerType === 'touch' && this.penSeen) return; if (e.button > 0 && e.pointerType === 'mouse') return;
    e.preventDefault(); this.canvas.setPointerCapture(e.pointerId); this.pid = e.pointerId;
    const tool = (e.buttons & 32) ? 'eraser' : this.tool; const p = this.pos(e);
    this.erasing = tool === 'eraser';
    if (this.erasing) { this.eraseDel = []; this.eraseAt(p); return; }
    const k = { pen: 'p', marker: 'h', line: 'l', rect: 'r', ell: 'e' }[tool] || 'p';
    this.cur = { k, c: this.color, w: tool === 'marker' ? this.width * 3.2 : this.width, pts: [p] };
    if (k === 'l' || k === 'r' || k === 'e') this.cur.pts.push(p.slice());
    this.draw();
  }
  move(e) {
    if (this.pid !== e.pointerId) return;
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    for (const ev of (evs.length ? evs : [e])) {
      const p = this.pos(ev);
      if (this.erasing) this.eraseAt(p);
      else if (this.cur) { if (this.cur.k === 'l' || this.cur.k === 'r' || this.cur.k === 'e') this.cur.pts[1] = p; else this.cur.pts.push(p); }
    }
    if (this.cur) this.draw();
  }
  up(e) {
    if (this.pid !== e.pointerId) return; this.pid = null;
    if (this.erasing) { this.erasing = false; if (this.eraseDel && this.eraseDel.length) { this.ops.push({ t: 'del', list: this.eraseDel }); this.redo = []; this.onChange(); } this.eraseDel = null; return; }
    if (this.cur) {
      const s = this.cur; this.cur = null;
      if (s.pts.length === 1) s.pts.push(s.pts[0].slice());
      this.strokes.push(s); this.ops.push({ t: 'add', s }); this.redo = []; this.render(); this.onChange(); this.onStrokeEnd(s);
    }
  }
  eraseAt(p) {
    const r = this.erR, hit = [];
    this.strokes.forEach((s, i) => { if (this.hits(s, p, r + s.w / 2)) hit.push(i); });
    if (hit.length) { for (let j = hit.length - 1; j >= 0; j--) { const i = hit[j]; this.eraseDel.push({ i, s: this.strokes[i] }); this.strokes.splice(i, 1); } this.render(); }
  }
  hits(s, p, r) {
    const near = (x, y) => (x - p[0]) * (x - p[0]) + (y - p[1]) * (y - p[1]) <= r * r;
    if (s.k === 'p' || s.k === 'h') return s.pts.some((q) => near(q[0], q[1]));
    const a = s.pts[0], b = s.pts[1]; const samp = [];
    if (s.k === 'l') for (let t = 0; t <= 1; t += 0.05) samp.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    else if (s.k === 'r') for (let t = 0; t <= 1; t += 0.05) { samp.push([a[0] + (b[0] - a[0]) * t, a[1]], [a[0] + (b[0] - a[0]) * t, b[1]], [a[0], a[1] + (b[1] - a[1]) * t], [b[0], a[1] + (b[1] - a[1]) * t]); }
    else { const cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2, rx = Math.abs(b[0] - a[0]) / 2, ry = Math.abs(b[1] - a[1]) / 2; for (let t = 0; t < 6.3; t += 0.15) samp.push([cx + rx * Math.cos(t), cy + ry * Math.sin(t)]); }
    return samp.some((q) => near(q[0], q[1]));
  }
  undo() {
    const o = this.ops.pop(); if (!o) return;
    if (o.t === 'add') { const i = this.strokes.lastIndexOf(o.s); if (i >= 0) this.strokes.splice(i, 1); } else { o.list.slice().sort((a, b) => a.i - b.i).forEach((d) => this.strokes.splice(Math.min(d.i, this.strokes.length), 0, d.s)); }
    this.redo.push(o); this.render(); this.onChange();
  }
  redoOp() {
    const o = this.redo.pop(); if (!o) return;
    if (o.t === 'add') this.strokes.push(o.s); else o.list.forEach((d) => { const i = this.strokes.indexOf(d.s); if (i >= 0) this.strokes.splice(i, 1); });
    this.ops.push(o); this.render(); this.onChange();
  }
  clear() { if (!this.strokes.length) return; this.ops.push({ t: 'del', list: this.strokes.map((s, i) => ({ i, s })) }); this.strokes = []; this.redo = []; this.render(); this.onChange(); }
  strokePath(g, s, k) {
    g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = s.c; g.fillStyle = s.c;
    if (s.k === 'l') { g.lineWidth = s.w * k; g.beginPath(); g.moveTo(s.pts[0][0] * k, s.pts[0][1] * k); g.lineTo(s.pts[1][0] * k, s.pts[1][1] * k); g.stroke(); return; }
    if (s.k === 'r') { g.lineWidth = s.w * k; g.strokeRect(s.pts[0][0] * k, s.pts[0][1] * k, (s.pts[1][0] - s.pts[0][0]) * k, (s.pts[1][1] - s.pts[0][1]) * k); return; }
    if (s.k === 'e') { const a = s.pts[0], b = s.pts[1]; g.lineWidth = s.w * k; g.beginPath(); g.ellipse((a[0] + b[0]) / 2 * k, (a[1] + b[1]) / 2 * k, Math.abs(b[0] - a[0]) / 2 * k + 0.01, Math.abs(b[1] - a[1]) / 2 * k + 0.01, 0, 0, 6.2832); g.stroke(); return; }
    const p = s.pts;
    if (s.k === 'h') { g.globalAlpha = 0.38; g.lineWidth = s.w * k; g.beginPath(); g.moveTo(p[0][0] * k, p[0][1] * k); for (let i = 1; i < p.length; i++) g.lineTo(p[i][0] * k, p[i][1] * k); g.stroke(); g.globalAlpha = 1; return; }
    if (p.length < 3) { g.beginPath(); g.arc(p[0][0] * k, p[0][1] * k, Math.max(0.5, s.w * (0.4 + p[0][2]) / 2 * k), 0, 6.2832); g.fill(); return; }
    for (let i = 1; i < p.length; i++) {
      const a = p[i - 1], b = p[i]; g.lineWidth = Math.max(0.6, s.w * (0.35 + 0.9 * ((a[2] + b[2]) / 2)) * k);
      g.beginPath(); g.moveTo(a[0] * k, a[1] * k);
      if (i < p.length - 1) { const c = p[i + 1]; g.quadraticCurveTo(b[0] * k, b[1] * k, (b[0] + c[0]) / 2 * k, (b[1] + c[1]) / 2 * k); } else g.lineTo(b[0] * k, b[1] * k);
      g.stroke();
    }
  }
  render() {
    const g = this.g; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.bgFill(g, this.canvas.width, this.canvas.height, this.bg);
    this.strokes.forEach((s) => { g.save(); this.strokePath(g, s, this.dpr); g.restore(); });
    if (this.cur) { g.save(); this.strokePath(g, this.cur, this.dpr); g.restore(); }
  }
  draw() { this.render(); }
  bbox() {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    this.strokes.forEach((s) => s.pts.forEach((p) => { x0 = Math.min(x0, p[0] - s.w); y0 = Math.min(y0, p[1] - s.w); x1 = Math.max(x1, p[0] + s.w); y1 = Math.max(y1, p[1] + s.w); }));
    if (x0 > x1) return null; return { x0: Math.max(0, x0), y0: Math.max(0, y0), x1: Math.min(this.w, x1), y1: Math.min(this.h, y1) };
  }
  /* export to PNG blob; opts: {scale, crop, bg} */
  async toBlob(o = {}) {
    const k = o.scale || 2; let bb = { x0: 0, y0: 0, x1: this.w, y1: this.h };
    if (o.crop) { const b = this.bbox(); if (b) { const pad = 10; bb = { x0: Math.max(0, b.x0 - pad), y0: Math.max(0, b.y0 - pad), x1: Math.min(this.w, b.x1 + pad), y1: Math.min(this.h, b.y1 + pad) }; } }
    const cw = Math.max(1, Math.round((bb.x1 - bb.x0) * k)), ch = Math.max(1, Math.round((bb.y1 - bb.y0) * k));
    const c = document.createElement('canvas'); c.width = cw; c.height = ch; const g = c.getContext('2d');
    this.bgFill(g, cw, ch, o.bg === undefined ? this.bg : o.bg);
    g.translate(-bb.x0 * k, -bb.y0 * k); this.strokes.forEach((s) => { g.save(); this.strokePath(g, s, k); g.restore(); });
    return { blob: await new Promise((r) => c.toBlob(r, 'image/png')), w: cw, h: ch };
  }
};

/* ---------------- sketch editor (full-screen) ---------------- */
F.sketch = function (o = {}) {
  return new Promise((resolve) => {
    const ratios = { wide: [1200, 800, 'Wide 3:2'], square: [1000, 1000, 'Square'], tall: [800, 1200, 'Tall 2:3'], strip: [1400, 420, 'Strip'], page: [1000, 1250, 'Page-like'] };
    let key = o.ratio || 'wide'; let bgKey = o.bg || 'transparent'; let crop = o.crop !== undefined ? o.crop : true;
    const BG = { transparent: 'transparent', white: '#ffffff', paper: '#fbf7ec', dark: '#222226' };
    let ink = new F.InkCanvas({ w: o.w || ratios[key][0], h: o.h || ratios[key][1], bg: BG[bgKey], strokes: o.strokes, color: '#111111', width: 4 });
    const root = F.h('div', { class: 'sk' });
    const stage = F.h('div', { class: 'skstage' });
    const status = F.h('span', { class: 'sksub' });
    const tools = [['pen', 'Pen'], ['marker', 'Marker'], ['eraser', 'Eraser'], ['line', 'Line'], ['rect', 'Box'], ['ell', 'Oval']];
    const toolBtns = {};
    const swatches = F.h('div', { class: 'sw' });
    const setTool = (t) => { ink.tool = t; Object.keys(toolBtns).forEach((k) => toolBtns[k].classList.toggle('on', k === t)); };
    const setColor = (c) => { ink.color = c; F.$$('.s', swatches).forEach((s) => s.classList.toggle('on', s.dataset.c === c)); if (ink.tool === 'eraser') setTool('pen'); };
    ['#111111', '#7a1f1f', '#c0392b', '#e67e22', '#d4a017', '#27ae60', '#16a085', '#2980b9', '#1f4f8f', '#8e44ad', '#8d6e63', '#ffffff'].forEach((c) => swatches.appendChild(F.h('button', { class: 's', 'data-c': c, style: 'background:' + c, onclick: () => setColor(c) })));
    const colInp = F.h('input', { type: 'color', value: '#111111', class: 'colin', oninput: (e) => setColor(e.target.value) });
    const wInp = F.h('input', { type: 'range', min: 1, max: 40, value: 4, oninput: (e) => { ink.width = +e.target.value; } });
    const fit = () => {
      const r = stage.getBoundingClientRect(); const k = Math.min((r.width - 24) / ink.w, (r.height - 24) / ink.h);
      ink.canvas.style.width = Math.max(100, ink.w * k) + 'px'; ink.canvas.style.height = Math.max(60, ink.h * k) + 'px';
    };
    const mount = () => { stage.innerHTML = ''; stage.appendChild(ink.canvas); ink.canvas.classList.toggle('chk', bgKey === 'transparent'); fit(); };
    const bar = F.h('div', { class: 'skbar' },
      F.h('button', { class: 'btn', onclick: () => finish(null) }, 'Cancel'),
      F.h('b', { class: 'sktitle', text: o.title || 'Drawing' }),
      F.h('span', { class: 'grow' }),
      F.h('button', { class: 'ibtn', title: 'Undo', html: F.ic('undo'), onclick: () => ink.undo() }),
      F.h('button', { class: 'ibtn', title: 'Redo', html: F.ic('redo'), onclick: () => ink.redoOp() }),
      F.h('button', { class: 'btn', onclick: () => ink.clear() }, 'Clear'),
      F.h('button', { class: 'btn pri', onclick: () => done() }, o.okLabel || 'Insert'));
    const tb = F.h('div', { class: 'sktools' });
    tools.forEach(([k, n]) => { toolBtns[k] = F.h('button', { class: 'tbtn', onclick: () => setTool(k) }, n); tb.appendChild(toolBtns[k]); });
    tb.append(F.h('span', { class: 'vsep' }), swatches, colInp, F.h('span', { class: 'lbl', text: 'Size' }), wInp, F.h('span', { class: 'vsep' }));
    if (!o.noCanvasOpts) {
      const rs = F.h('select', { class: 'inp sm', onchange: (e) => { const r = ratios[e.target.value]; const keep = ink.strokes; ink = new F.InkCanvas({ w: r[0], h: r[1], bg: BG[bgKey], strokes: keep, color: ink.color, width: ink.width }); key = e.target.value; mount(); } }, Object.keys(ratios).map((k) => F.h('option', { value: k, selected: k === key ? true : null, text: ratios[k][2] })));
      const bs = F.h('select', { class: 'inp sm', onchange: (e) => { bgKey = e.target.value; ink.bg = BG[bgKey]; ink.render(); ink.canvas.classList.toggle('chk', bgKey === 'transparent'); } }, Object.keys(BG).map((k) => F.h('option', { value: k, selected: k === bgKey ? true : null, text: 'Background: ' + k })));
      const cr = F.h('label', { class: 'chk2' }, F.h('input', { type: 'checkbox', checked: crop ? true : null, onchange: (e) => { crop = e.target.checked; } }), ' Crop to drawing');
      tb.append(rs, bs, cr);
    }
    root.append(bar, tb, stage); document.body.appendChild(root);
    setTool('pen'); setColor('#111111'); mount(); new ResizeObserver(fit).observe(stage);
    const keyh = (e) => { if (e.key === 'Escape') finish(null); if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); e.shiftKey ? ink.redoOp() : ink.undo(); } };
    document.addEventListener('keydown', keyh);
    function finish(v) { document.removeEventListener('keydown', keyh); root.remove(); resolve(v); }
    async function done() {
      if (!ink.strokes.length) { F.toast('Nothing drawn yet'); return; }
      const res = await ink.toBlob({ scale: 2, crop, bg: BG[bgKey] });
      finish({ blob: res.blob, w: res.w, h: res.h, strokes: ink.strokes, cw: ink.w, ch: ink.h, bg: bgKey, crop });
    }
  });
};

/* ---------------- handwriting pad ---------------- */
F.canRecognize = () => !!(navigator.createHandwritingRecognizer);
F.recognize = async function (strokes, lang) {
  if (!navigator.createHandwritingRecognizer) throw new Error('unsupported');
  const r = await navigator.createHandwritingRecognizer({ languages: [lang || 'en'] });
  const d = r.startDrawing({ recognitionType: 'text', inputType: 'touch', textContext: '', alternatives: 1 });
  let t0 = null;
  strokes.forEach((s) => { const hs = new window.HandwritingStroke(); s.pts.forEach((p) => { if (t0 == null) t0 = p[3]; hs.addPoint({ x: p[0], y: p[1], t: p[3] - t0 }); }); d.addStroke(hs); });
  const pred = await d.getPrediction(); d.clear(); r.finish();
  return pred && pred[0] ? pred[0].text : '';
};
F.handPad = function (o) {
  if (F.$('.pad')) return;
  let timer = null; const auto = { on: true };
  const status = F.h('span', { class: 'padst' });
  const ink = new F.InkCanvas({ w: 1600, h: 380, bg: '#fffdf6', color: '#111111', width: 4, onStrokeEnd: () => { if (auto.on && F.canRecognize()) { clearTimeout(timer); timer = setTimeout(convert, 1500); } } });
  ink.canvas.classList.add('padc');
  const close = () => { clearTimeout(timer); sheet.remove(); document.body.classList.remove('padopen'); if (o.onClose) o.onClose(); };
  const note = F.h('div', { class: 'padnote' });
  const supported = F.canRecognize();
  note.innerHTML = supported ? 'Write with the pen; after a short pause the text is typed into the page.' : 'This browser cannot turn handwriting into text on its own, so <b>Use as drawing</b> inserts the ink as a picture. For real text conversion, tap the page and write with your device’s own handwriting input (Samsung S Pen / Windows pen panel / iPad Scribble).';
  async function convert() {
    clearTimeout(timer); if (!ink.strokes.length) return;
    if (!supported) { F.modal({ title: 'Handwriting to text', body: '<p class="msg">This browser has no built-in handwriting recognizer. Two options:</p><p class="msg"><b>1.</b> Tap into the page and write with your pen: Samsung tablets (S Pen), Windows pen panel and iPad Scribble convert handwriting into typed text in any text field.</p><p class="msg"><b>2.</b> Press “Use as drawing” to insert your handwriting as a picture.</p>', buttons: [{ label: 'OK', primary: true }] }); return; }
    status.textContent = 'Recognizing…';
    try {
      const txt = (await F.recognize(ink.strokes, o.lang)).trim();
      if (txt) { o.onText(txt); ink.strokes = []; ink.ops = []; ink.render(); status.textContent = 'Inserted'; } else status.textContent = 'Could not read that';
    } catch (e) { status.textContent = 'Recognition failed (' + (e.message || e) + ')'; }
  }
  async function asDrawing() {
    if (!ink.strokes.length) return; const res = await ink.toBlob({ scale: 1.5, crop: true, bg: 'transparent' });
    o.onInk(res); ink.strokes = []; ink.ops = []; ink.render(); status.textContent = 'Inserted as drawing';
  }
  const sheet = F.h('div', { class: 'pad' },
    F.h('div', { class: 'padhd' }, F.h('b', { text: 'Handwriting' }), status, F.h('span', { class: 'grow' }),
      F.h('label', { class: 'chk2' + (supported ? '' : ' dis') }, F.h('input', { type: 'checkbox', checked: true, disabled: supported ? null : true, onchange: (e) => { auto.on = e.target.checked; } }), ' Auto'),
      F.h('button', { class: 'ibtn', html: F.ic('undo'), onclick: () => ink.undo() }), F.h('button', { class: 'btn', onclick: () => ink.clear() }, 'Clear'),
      F.h('button', { class: 'btn pri', onclick: convert }, 'Convert to text'), F.h('button', { class: 'btn', onclick: asDrawing }, 'Use as drawing'), F.h('button', { class: 'ibtn', html: F.ic('x'), onclick: close })),
    note, F.h('div', { class: 'padbody' }, ink.canvas));
  document.body.appendChild(sheet); document.body.classList.add('padopen');
  return { close };
};
})();
