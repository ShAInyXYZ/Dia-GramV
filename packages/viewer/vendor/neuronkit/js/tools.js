// NeuronKit Tools (opt-in) — Property inspector, curve and gradient editors, a timeline editor and a docking layout.
//
//   <link rel="stylesheet" href="neuronkit/css/tools.css">
//   <script type="module">
//     import { init } from "./neuronkit/js/neuronkit.js";
//     import "./neuronkit/js/tools.js";
//     init();
//   </script>
import { register, helpers, enhance } from "./neuronkit.js";
import * as format from "./format.js";

const { make, svg, emit, once, json, disabled, remPx, arrowIndex, drag, place, watch } = helpers;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const numberOr = (v, d) => (v != null && v !== "" && Number.isFinite(Number(v)) ? Number(v) : d);
// A .nk-scrub built in code (the kit enhances it like one written by hand).
function scrubField(label, value, { min, max, step } = {}) {
  const box = make("label", "nk-scrub"), input = make("input");
  if (min != null) box.dataset.min = min;
  if (max != null) box.dataset.max = max;
  if (step != null) box.dataset.step = step;
  input.value = value;
  box.append(make("span", "nk-scrub-label", label), input);
  return box;
}
// A scrub with nothing to show says so, and can't be touched.
function scrubShow(box, value, off = false) {
  const input = box.querySelector("input");
  input.disabled = value == null || off;
  if (value == null) input.value = format.UNKNOWN;
  else box.nkSet(value);
}

/* ---- Colour field: <button class="nk-colour-field" data-value="#c8742a">
   prints a lens and the hex, and opens a compact .nk-colour in a popover.
   Each opening starts a fresh picker, so "was" is the colour it opened on.
   Emits nk:change { value }; el.nkSet(hex). The hex is user data. ---- */
function enhanceColourField(btn) {
  if (!once(btn, "nkColourField")) return;
  btn.type = "button";
  const lens = make("span", "nk-colour-field-lens"), hex = make("span", "nk-colour-field-hex");
  btn.replaceChildren(lens, hex);
  btn.setAttribute("aria-haspopup", "dialog");
  btn.setAttribute("aria-expanded", "false");
  const pop = make("div", "nk-popover nk-colour-field-pop");
  pop.popover = "auto";
  btn.after(pop);
  // The picker is tall: where it can't fit under the field it stands beside it,
  // moved up just enough to stay on the screen.
  const position = () => {
    place(pop, btn);
    const r = pop.getBoundingClientRect(), a = btn.getBoundingClientRect();
    if (r.bottom <= innerHeight - 8 && r.top >= 8) return;
    pop.style.top = `${Math.max(8, innerHeight - r.height - 8)}px`;
    if (a.right + r.width + 14 < innerWidth) pop.style.left = `${a.right + 6}px`;
    else if (a.left - r.width - 14 > 0) pop.style.left = `${a.left - r.width - 6}px`;
  };
  const again = (e) => { if (!pop.contains(e.target)) position(); };
  pop.addEventListener("toggle", (e) => {
    const open = e.newState === "open";
    btn.setAttribute("aria-expanded", String(open));
    if (open) position();
    for (const t of ["scroll", "resize"]) (open ? addEventListener : removeEventListener)(t, again, { capture: true, passive: true });
  });
  const paint = (v) => {
    btn.dataset.value = String(v).toLowerCase();
    lens.style.setProperty("--c", btn.dataset.value);
    hex.textContent = btn.dataset.value;
    btn.setAttribute("aria-label", `Colour ${btn.dataset.value}`);
  };
  paint(btn.dataset.value ?? "#808080");
  // Light dismiss closes the popover before the click arrives: a click that
  // pressed while it was open means "close", not "open again".
  let wasOpen = false;
  btn.addEventListener("pointerdown", () => { wasOpen = pop.matches(":popover-open"); });
  btn.addEventListener("click", () => {
    if (pop.matches(":popover-open")) pop.hidePopover();
    else if (!wasOpen) {
      const picker = make("div", "nk-colour is-compact");
      picker.dataset.value = picker.dataset.was = btn.dataset.value;
      pop.replaceChildren(picker);
      enhance(pop);
      pop.showPopover();
    }
    wasOpen = false;
  });
  pop.addEventListener("nk:change", (e) => { e.stopPropagation(); paint(e.detail.value); emit(btn, "nk:change", { value: btn.dataset.value }); });
  pop.addEventListener("change", (e) => e.stopPropagation());
  btn.nkSet = (v) => { paint(v); pop.querySelector(".nk-colour")?.nkSet?.(v); };
}

/* ---- Vector field: <div class="nk-vec" data-value="[0,1.2,0]" data-step="0.1">
   2 to 4 compact scrubs in a row, one per value, lettered from data-axes
   (default XYZW); data-min, data-max. Emits nk:change { value: [..] };
   el.nkSet([..]); el.nkValue() reads it. ---- */
function enhanceVec(box) {
  if (!once(box, "nkVec")) return;
  const d = box.dataset, axes = [...(d.axes ?? "XYZW")], start = json(d.value, []);
  const n = clamp(start.length || 3, 2, 4);
  const fields = Array.from({ length: n }, (_, i) => scrubField(axes[i] ?? "", start[i] ?? 0, { min: d.min, max: d.max, step: d.step ?? "0.01" }));
  box.setAttribute("role", "group");
  box.style.setProperty("--n", n);
  box.replaceChildren(...fields);
  enhance(box);
  box.nkValue = () => fields.map((f) => Number(f.querySelector("input").value));
  box.nkSet = (v) => { if (Array.isArray(v)) v.forEach((x, i) => fields[i]?.nkSet(x)); };
  box.addEventListener("nk:change", (e) => {
    if (e.target === box) return;
    e.stopPropagation();
    emit(box, "nk:change", { value: box.nkValue() });
  });
}

/* ---- Property inspector: .nk-inspector > details.nk-inspector-group > summary
   + .nk-prop[data-prop][data-default] > .nk-prop-label + a kit control
   (.nk-scrub, select.nk-select, .nk-switch, input, .nk-vec, .nk-colour-field).
   A value away from data-default lights a lamp beside the label; pressing the
   lamp resets it. Emits nk:change { prop, value } from the root; the controls'
   own events stop there. el.nkSet({ prop: value }) sets from code, el.nkValues()
   reads everything. ---- */
const propControl = (row) => row.querySelector(".nk-vec, .nk-scrub, select, .nk-switch, .nk-colour-field, input, textarea");
function propRead(row) {
  const c = propControl(row);
  if (!c) return undefined;
  if (c.matches(".nk-vec")) return c.nkValue();
  if (c.matches(".nk-scrub")) return Number(c.querySelector("input").value);
  if (c.matches(".nk-switch")) return c.getAttribute("aria-checked") === "true";
  if (c.matches(".nk-colour-field")) return c.dataset.value;
  if (c.type === "checkbox") return c.checked;
  return c.type === "number" ? Number(c.value) : c.value;
}
function propWrite(row, v) {
  const c = propControl(row);
  if (!c) return;
  if (c.matches(".nk-switch")) c.setAttribute("aria-checked", String(!!v));
  else if (c.nkSet) c.nkSet(v);
  else if (c.type === "checkbox") c.checked = !!v;
  else c.value = v;
}
function propDefault(row) {
  const raw = row.dataset.default, now = propRead(row);
  if (raw == null) return undefined;
  if (Array.isArray(now)) return json(raw, []);
  return typeof now === "number" ? Number(raw) : typeof now === "boolean" ? raw === "true" : raw;
}
function propSync(row) {
  const lamp = row.querySelector(".nk-prop-reset");
  if (lamp) lamp.hidden = String(propRead(row)).toLowerCase() === String(propDefault(row)).toLowerCase();
}
function enhanceProp(row) {
  if (!once(row, "nkProp")) return;
  const label = row.querySelector(".nk-prop-label"), name = label?.textContent.trim() ?? row.dataset.prop;
  const c = propControl(row);
  if (c?.matches(".nk-scrub")) c.querySelector("input").setAttribute("aria-label", name);
  else if (c?.matches(".nk-vec")) { c.setAttribute("aria-label", name); c.querySelectorAll(".nk-scrub input").forEach((i) => i.setAttribute("aria-label", `${name} ${i.getAttribute("aria-label")}`)); }
  else if (c?.matches("select")) { c.setAttribute("aria-label", name); c.nkSet?.(c.value); }
  else if (c && !c.matches(".nk-colour-field") && !c.hasAttribute("aria-label")) c.setAttribute("aria-label", name);
  if (row.dataset.default == null || !label) return;
  const lamp = make("button", "nk-prop-reset");
  lamp.type = "button";
  lamp.setAttribute("aria-label", `Reset ${name} to ${row.dataset.default}`);
  lamp.dataset.tooltip = `Changed — press to reset to ${row.dataset.default}`;
  label.append(lamp);
  lamp.addEventListener("click", () => {
    propWrite(row, propDefault(row));
    propSync(row);
    emit(row, "nk:prop", {});
  });
  propSync(row);
}
function enhanceInspector(root) {
  if (!once(root, "nkInspector")) return;
  const rowOf = (prop) => [...root.querySelectorAll(".nk-prop")].find((r) => r.dataset.prop === prop);
  const report = (row) => { propSync(row); emit(root, "nk:change", { prop: row.dataset.prop, value: propRead(row) }); };
  root.addEventListener("nk:change", (e) => {
    if (e.target === root) return;
    const row = e.target.closest?.(".nk-prop");
    if (!row) return;
    e.stopPropagation();
    report(row);
  });
  root.addEventListener("nk:prop", (e) => { e.stopPropagation(); report(e.target); });
  // native controls speak in change events; a scrub has already said nk:change
  root.addEventListener("change", (e) => {
    const row = e.target.closest?.(".nk-prop");
    if (row && !e.target.closest(".nk-scrub, .nk-vec, .nk-colour-field-pop")) report(row);
  });
  root.nkSet = (map) => { for (const [prop, v] of Object.entries(map ?? {})) { const row = rowOf(prop); if (row) { propWrite(row, v); propSync(row); } } };
  root.nkValues = () => Object.fromEntries([...root.querySelectorAll(".nk-prop[data-prop]")].map((r) => [r.dataset.prop, propRead(r)]));
}

/* ---- Curve editor: <div class="nk-curve" data-points='[{"x":0,"y":0,"in":[-.1,0],
   "out":[.1,0],"mode":"smooth"}]' data-x-min data-x-max data-y-min data-y-max>.
   in/out are handle offsets from the key, in the curve's own units; left out,
   they are worked out from the neighbours. A key's mode (smooth · linear · step)
   shapes the segment leaving it. Drag a key or handle (Shift fine, Ctrl snaps to
   the grid, Alt breaks a smooth handle), double-click empty space adds a key.
   Focused: arrows nudge (Shift fine, Ctrl a grid step), PageUp/PageDown choose
   a key, Insert adds one after it, Delete removes it. data-mode="easing" locks
   the ends to 0,0 and 1,1. nk:change { value: points } on release;
   el.nkSet(points) doesn't emit; el.nkAt(x) evaluates (null with no keys);
   el.nkCursor(x) draws a marker (null clears it). ---- */
const MODES = [["smooth", "Smooth"], ["linear", "Linear"], ["step", "Step"]];
const gridStep = (span, n) => {
  const raw = span / Math.max(1, n), mag = 10 ** Math.floor(Math.log10(raw || 1)), f = raw / mag;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * mag;
};
const bezier = (a, b, c, d, t) => { const u = 1 - t; return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d; };
function enhanceCurve(el) {
  if (!once(el, "nkCurve")) return;
  const d = el.dataset, easing = d.mode === "easing";
  const X0 = numberOr(d.xMin, 0), X1 = numberOr(d.xMax, 1), Y0 = numberOr(d.yMin, easing ? -0.25 : 0), Y1 = numberOr(d.yMax, easing ? 1.25 : 1);
  const stepOf = (span) => Number((10 ** (Math.floor(Math.log10(span || 1)) - 3)).toFixed(6));
  const stepX = stepOf(X1 - X0), stepY = stepOf(Y1 - Y0);
  const fix = (v, step) => Number(v.toFixed((String(step).split(".")[1] || "").length));
  let pts = [], sel = null, gx = (X1 - X0) / 4, gy = (Y1 - Y0) / 4, cursor = null, seen = null, drawn = "";
  let box = { W: 0, H: 0, l: 0, r: 0, t: 0, b: 0 };

  const plot = svg("svg", { class: "nk-curve-plot", tabindex: disabled(el) ? -1 : 0, role: "application" });
  const grid = svg("g", { class: "nk-curve-grid" }), line = svg("path", { class: "nk-curve-line" });
  const arms = svg("g"), keys = svg("g"), mark = svg("line", { class: "nk-curve-cursor" });
  const empty = svg("text", { class: "nk-curve-empty", "text-anchor": "middle" });
  empty.textContent = "No keys";
  plot.append(grid, mark, line, arms, keys, empty);
  const modes = make("div", "nk-choice");
  modes.setAttribute("role", "radiogroup");
  modes.setAttribute("aria-label", "Key mode");
  for (const [v, label] of MODES) {
    const b = make("button", "nk-choice-btn", label);
    b.type = "button"; b.dataset.value = v; b.setAttribute("role", "radio"); b.setAttribute("aria-checked", "false");
    modes.append(b);
  }
  const fx = scrubField("X", 0, { min: X0, max: X1, step: stepX }), fy = scrubField("Y", 0, { min: Y0, max: Y1, step: stepY });
  const readout = make("div", "nk-curve-readout");
  readout.append(modes, fx, fy);
  el.replaceChildren(plot, readout);
  enhance(readout);

  const locked = (p) => easing && (p === pts[0] || p === pts.at(-1));
  const autoHandles = (p) => {
    const i = pts.indexOf(p), prev = pts[i - 1], next = pts[i + 1];
    const m = prev && next ? (next.y - prev.y) / (next.x - prev.x) : next ? (next.y - p.y) / (next.x - p.x) : prev ? (p.y - prev.y) / (p.x - prev.x) : 0;
    const a = prev ? (p.x - prev.x) / 3 : 0, b = next ? (next.x - p.x) / 3 : 0;
    p.in ??= [-a, -m * a];
    p.out ??= [b, m * b];
  };
  const load = (list) => {
    pts = (Array.isArray(list) ? list : []).filter((p) => Number.isFinite(p?.x) && Number.isFinite(p?.y))
      .map((p) => ({ x: p.x, y: p.y, mode: p.mode ?? "smooth", in: p.in ? [...p.in] : null, out: p.out ? [...p.out] : null }))
      .sort((a, b) => a.x - b.x);
    if (easing) {
      if (pts.length < 2) pts = [{ x: 0, y: 0, mode: "smooth", in: [0, 0], out: [0.42, 0] }, { x: 1, y: 1, mode: "smooth", in: [-0.42, 0], out: [0, 0] }];
      Object.assign(pts[0], { x: 0, y: 0 });
      Object.assign(pts.at(-1), { x: 1, y: 1 });
    }
    pts.forEach(autoHandles);
    sel = pts[0] ?? null;
  };
  const value = () => pts.map((p) => ({ x: fix(p.x, stepX), y: fix(p.y, stepY), in: [fix(p.in[0], stepX), fix(p.in[1], stepY)], out: [fix(p.out[0], stepX), fix(p.out[1], stepY)], mode: p.mode }));
  const change = () => emit(el, "nk:change", { value: value() });

  // A handle may not reach past the next key; the slope stays when it is cut short.
  const controls = (a, b) => {
    const w = b.x - a.x, ko = a.out[0] > w ? w / a.out[0] : 1, ki = -b.in[0] > w ? w / -b.in[0] : 1;
    return [a.x + a.out[0] * ko, a.y + a.out[1] * ko, b.x + b.in[0] * ki, b.y + b.in[1] * ki];
  };
  const at = (x) => {
    if (!pts.length) return null;
    if (x <= pts[0].x) return pts[0].y;
    if (x >= pts.at(-1).x) return pts.at(-1).y;
    const i = pts.findIndex((p) => p.x > x) - 1, a = pts[i], b = pts[i + 1];
    if (a.mode === "step") return a.y;
    if (a.mode === "linear") return a.y + ((x - a.x) / (b.x - a.x)) * (b.y - a.y);
    const [x1, y1, x2, y2] = controls(a, b);
    let lo = 0, hi = 1;
    for (let n = 0; n < 28; n++) { const t = (lo + hi) / 2; if (bezier(a.x, x1, x2, b.x, t) < x) lo = t; else hi = t; }
    return bezier(a.y, y1, y2, b.y, (lo + hi) / 2);
  };

  const sx = (x) => box.l + ((x - X0) / (X1 - X0)) * (box.W - box.l - box.r);
  const sy = (y) => box.H - box.b - ((y - Y0) / (Y1 - Y0)) * (box.H - box.t - box.b);
  const perX = () => (box.W - box.l - box.r) / (X1 - X0), perY = () => (box.H - box.t - box.b) / (Y1 - Y0);
  const drawGrid = () => {
    const rem = remPx();
    gx = gridStep(X1 - X0, Math.floor((box.W - box.l - box.r) / (4.5 * rem)));
    gy = gridStep(Y1 - Y0, Math.floor((box.H - box.t - box.b) / (2.5 * rem)));
    const nodes = [];
    const each = (a, b, g, fn) => { for (let i = Math.ceil(a / g - 1e-9); i * g <= b + g * 1e-9; i++) fn(Number((i * g).toFixed(6))); };
    const tick = (x, y, anchor, text) => { const t = svg("text", { class: "nk-curve-tick", x, y, "text-anchor": anchor }); t.textContent = format.num(text); nodes.push(t); };
    each(X0, X1, gx, (v) => { nodes.push(svg("line", { x1: sx(v), x2: sx(v), y1: box.t, y2: box.H - box.b })); tick(sx(v), box.H - 0.375 * rem, "middle", v); });
    each(Y0, Y1, gy, (v) => { nodes.push(svg("line", { x1: box.l, x2: box.W - box.r, y1: sy(v), y2: sy(v) })); tick(box.l - 0.375 * rem, sy(v) + 0.1875 * rem, "end", v); });
    grid.replaceChildren(...nodes);
  };
  const paint = () => {
    const rem = remPx(), k = 0.5 * rem;
    let path = "";
    pts.forEach((p, i) => {
      const next = pts[i + 1];
      if (!i) path += `M${box.l} ${sy(p.y)}L${sx(p.x)} ${sy(p.y)}`;
      if (!next) { path += `L${box.W - box.r} ${sy(p.y)}`; return; }
      if (p.mode === "step") path += `L${sx(next.x)} ${sy(p.y)}L${sx(next.x)} ${sy(next.y)}`;
      else if (p.mode === "linear") path += `L${sx(next.x)} ${sy(next.y)}`;
      else { const [x1, y1, x2, y2] = controls(p, next); path += `C${sx(x1)} ${sy(y1)} ${sx(x2)} ${sy(y2)} ${sx(next.x)} ${sy(next.y)}`; }
    });
    line.setAttribute("d", path);
    empty.setAttribute("x", (box.l + box.W - box.r) / 2);
    empty.setAttribute("y", (box.t + box.H - box.b) / 2);
    empty.style.display = pts.length ? "none" : "";
    const nodes = [];
    for (const [p, , off] of handlesOf(sel)) {
      nodes.push(svg("line", { class: "nk-curve-arm", x1: sx(p.x), y1: sy(p.y), x2: sx(off[0]), y2: sy(off[1]) }));
      nodes.push(svg("circle", { class: "nk-curve-handle", cx: sx(off[0]), cy: sy(off[1]), r: 0.25 * rem }));
    }
    arms.replaceChildren(...nodes);
    keys.replaceChildren(...pts.map((p) => svg("rect", { class: `nk-curve-key${p === sel ? " is-selected" : ""}${locked(p) ? " is-locked" : ""}`, x: sx(p.x) - k / 2, y: sy(p.y) - k / 2, width: k, height: k, rx: 1 })));
    if (cursor == null) mark.style.display = "none";
    else {
      mark.style.display = "";
      for (const [a, v] of [["x1", sx(cursor)], ["x2", sx(cursor)], ["y1", box.t], ["y2", box.H - box.b]]) mark.setAttribute(a, v);
    }
    // the readout says what the selected key is
    const i = pts.indexOf(sel);
    const frozen = disabled(el) || (sel && locked(sel));
    scrubShow(fx, sel ? fix(sel.x, stepX) : null, frozen);
    scrubShow(fy, sel ? fix(sel.y, stepY) : null, frozen);
    for (const b of modes.children) {
      const on = sel?.mode === b.dataset.value;
      b.setAttribute("aria-checked", String(on));
      b.tabIndex = on ? 0 : -1;
      b.disabled = !sel || disabled(el);
    }
    if (!sel && modes.firstChild) modes.firstChild.tabIndex = 0;
    plot.setAttribute("aria-label", sel ? `Curve, key ${i + 1} of ${pts.length}: x ${fix(sel.x, stepX)}, y ${fix(sel.y, stepY)}, ${sel.mode}` : "Curve, no keys");
  };
  // the selected key's live handles: [key, "in"|"out", absolute position]
  function handlesOf(p) {
    if (!p) return [];
    const i = pts.indexOf(p), prev = pts[i - 1], next = pts[i + 1], out = [];
    if (prev && prev.mode === "smooth") { const c = controls(prev, p); out.push([p, "in", [c[2], c[3]]]); }
    if (next && p.mode === "smooth") { const c = controls(p, next); out.push([p, "out", [c[0], c[1]]]); }
    return out;
  }
  const draw = () => {
    if (d.points !== seen) { seen = d.points; load(json(d.points, [])); drawn = ""; }
    const W = plot.clientWidth, H = plot.clientHeight;
    if (!W || !H) return;
    const rem = remPx();
    box = { W, H, l: 2.5 * rem, r: 0.75 * rem, t: 0.75 * rem, b: 1.375 * rem };
    plot.setAttribute("viewBox", `0 0 ${W} ${H}`);
    if (drawn !== `${W}x${H}`) { drawn = `${W}x${H}`; drawGrid(); }
    paint();
  };

  const moveKey = (p, x, y) => {
    if (locked(p)) return;
    const i = pts.indexOf(p), gap = stepX;
    p.x = fix(clamp(x, pts[i - 1] ? pts[i - 1].x + gap : X0, pts[i + 1] ? pts[i + 1].x - gap : X1), stepX);
    p.y = fix(clamp(y, Y0, Y1), stepY);
  };
  const moveHandle = (p, which, hx, hy, broken) => {
    const other = which === "out" ? "in" : "out";
    const rel = [which === "out" ? Math.max(0, hx - p.x) : Math.min(0, hx - p.x), hy - p.y];
    p[which] = rel;
    if (broken) return;
    const a = Math.hypot(rel[0] * perX(), rel[1] * perY()), l = Math.hypot(p[other][0] * perX(), p[other][1] * perY());
    if (a > 0) p[other] = [(-rel[0] / a) * l, (-rel[1] / a) * l];
  };
  const hit = (px, py) => {
    const r = 0.75 * remPx(), near = (x, y) => Math.hypot(sx(x) - px, sy(y) - py) <= r;
    for (const [p, which, off] of handlesOf(sel)) if (near(off[0], off[1])) return { p, which, x: off[0], y: off[1] };
    let best = null, dist = r;
    for (const p of pts) { const h = Math.hypot(sx(p.x) - px, sy(p.y) - py); if (h <= dist) { best = p; dist = h; } }
    return best && { p: best, x: best.x, y: best.y };
  };
  const local = (e) => { const r = plot.getBoundingClientRect(); return [e.clientX - r.left - plot.clientLeft, e.clientY - r.top - plot.clientTop]; };

  let op = null;
  drag(el, {
    handle: plot, cls: "is-dragging",
    start: (e) => {
      const h = hit(...local(e));
      if (!h) return false;
      if (!h.which) sel = h.p;
      paint();
      if (!h.which && locked(h.p)) return false;
      op = { ...h, lx: e.clientX, ly: e.clientY, moved: false };
    },
    move: (e) => {
      if (!op) return;
      const k = e.shiftKey ? 0.1 : 1;
      op.x += ((e.clientX - op.lx) / perX()) * k;
      op.y -= ((e.clientY - op.ly) / perY()) * k;
      op.lx = e.clientX; op.ly = e.clientY;
      const x = e.ctrlKey ? Math.round(op.x / gx) * gx : op.x, y = e.ctrlKey ? Math.round(op.y / gy) * gy : op.y;
      if (op.which) moveHandle(op.p, op.which, x, y, e.altKey); else moveKey(op.p, x, y);
      op.moved = true;
      paint();
    },
    end: () => { if (op?.moved) change(); op = null; },
  });
  plot.addEventListener("pointermove", (e) => { if (!op) plot.classList.toggle("is-over", !!hit(...local(e))); });

  const addAt = (x, y) => {
    x = fix(x, stepX);
    if (pts.some((p) => Math.abs(p.x - x) < stepX) || (easing && (x <= 0 || x >= 1))) return;
    const i = pts.findIndex((p) => p.x > x), p = { x, y: fix(clamp(y, Y0, Y1), stepY), mode: pts[i < 0 ? pts.length - 1 : Math.max(0, i - 1)]?.mode ?? "smooth", in: null, out: null };
    pts.splice(i < 0 ? pts.length : i, 0, p);
    autoHandles(p);
    sel = p;
    paint();
    change();
  };
  plot.addEventListener("dblclick", (e) => {
    if (disabled(el)) return;
    const [px, py] = local(e);
    if (hit(px, py) || px < box.l || px > box.W - box.r || py < box.t || py > box.H - box.b) return;
    let x = X0 + (px - box.l) / perX(), y = Y0 + (box.H - box.b - py) / perY();
    if (e.ctrlKey) { x = Math.round(x / gx) * gx; y = Math.round(y / gy) * gy; }
    addAt(x, y);
  });
  plot.addEventListener("keydown", (e) => {
    if (disabled(el)) return;
    const i = pts.indexOf(sel);
    if (e.key === "PageDown" || e.key === "PageUp") {
      const j = i + (e.key === "PageDown" ? 1 : -1);
      if (pts[j]) { sel = pts[j]; paint(); }
    } else if (e.key === "Delete" || e.key === "Backspace") {
      if (!sel || locked(sel)) return;
      pts.splice(i, 1);
      sel = pts[Math.min(i, pts.length - 1)] ?? null;
      paint();
      change();
    } else if (e.key === "Insert") {
      if (sel && pts[i + 1]) addAt((sel.x + pts[i + 1].x) / 2, at((sel.x + pts[i + 1].x) / 2));
      else addAt(sel ? Math.min(X1, sel.x + gx) : (X0 + X1) / 2, sel ? sel.y : (Y0 + Y1) / 2);
    } else if (e.key.startsWith("Arrow")) {
      if (!sel || locked(sel)) return;
      const k = e.ctrlKey ? 10 : e.shiftKey ? 0.1 : 1;
      const dx = { ArrowLeft: -1, ArrowRight: 1 }[e.key] ?? 0, dy = { ArrowDown: -1, ArrowUp: 1 }[e.key] ?? 0;
      moveKey(sel, sel.x + dx * (gx / 10) * k, sel.y + dy * (gy / 10) * k);
      paint();
      change();
    } else return;
    e.preventDefault();
  });

  // the readout edits the selected key; a scrub says nk:change when it is let go
  let dirty = false;
  readout.addEventListener("nk:change", (e) => {
    e.stopPropagation();
    if (e.target === modes) {
      if (!sel) return;
      sel.mode = e.detail.value;
      paint();
      change();
      return;
    }
    if (!sel) return;
    moveKey(sel, e.target === fx ? Number(e.detail.value) : sel.x, e.target === fy ? Number(e.detail.value) : sel.y);
    paint();
    if (e.target.classList.contains("is-scrubbing")) dirty = true; else change();
  });
  readout.addEventListener("change", (e) => e.stopPropagation());
  readout.addEventListener("pointerup", () => { if (dirty) { dirty = false; change(); } });

  el.nkAt = at;
  el.nkCursor = (x) => { cursor = x == null ? null : clamp(Number(x), X0, X1); paint(); };
  el.nkSet = (list) => { load(list); paint(); };
  draw();
  watch(el, draw, ["data-points"]);
}

/* ---- Gradient editor: <div class="nk-gradient" data-stops='[{"pos":0,"color":"#000000","alpha":1}]'>.
   pos runs 0 to 1. Click the strip to add a stop at the colour already there;
   drag a stop to move it (Shift fine), drag it far off to remove it (two always
   stay). A focused stop: arrows move it, Delete removes it, Insert adds one
   after it. The selected stop's position, colour and alpha sit under the rail.
   nk:change { value: { stops, css } }; el.nkSet(stops) doesn't emit. The hex
   values are user data, not styling. ---- */
const rgbOf = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const toHex = (c) => `#${c.map((x) => Math.round(clamp(x, 0, 255)).toString(16).padStart(2, "0")).join("")}`;
function enhanceGradient(el) {
  if (!once(el, "nkGradient")) return;
  const strip = make("div", "nk-gradient-strip"), fill = make("i", "nk-gradient-fill"), rail = make("div", "nk-gradient-rail");
  strip.append(fill);
  const pos = scrubField("Position %", 0, { min: 0, max: 100, step: "0.1" }), alpha = scrubField("Alpha %", 100, { min: 0, max: 100, step: "1" });
  const field = make("button", "nk-colour-field");
  field.dataset.value = "#808080";
  const readout = make("div", "nk-gradient-readout");
  readout.append(pos, field, alpha);
  el.replaceChildren(strip, rail, readout);
  enhance(readout);
  rail.setAttribute("role", "group");
  rail.setAttribute("aria-label", "Gradient stops");

  let stops = [], sel = null, off = null, seen = null;
  const sorted = () => [...stops].sort((a, b) => a.pos - b.pos);
  const live = () => sorted().filter((s) => s !== off);
  const paintOf = (s) => {
    const [r, g, b] = rgbOf(s.color), p = `${Number((s.pos * 100).toFixed(1))}%`;
    return s.alpha >= 1 ? `${s.color} ${p}` : `rgb(${r} ${g} ${b} / ${Number(s.alpha.toFixed(3))}) ${p}`;
  };
  const css = () => { const l = live(); return l.length ? `linear-gradient(90deg, ${l.map(paintOf).join(", ")})` : "none"; };
  const value = () => ({ stops: sorted().map(({ pos: p, color, alpha: a }) => ({ pos: Number(p.toFixed(3)), color, alpha: a })), css: css() });
  const change = () => emit(el, "nk:change", { value: value() });
  // The colour the strip already shows: browsers blend premultiplied, so this does too.
  const colourAt = (p) => {
    const l = live();
    if (!l.length) return { color: "#808080", alpha: 1 };
    if (p <= l[0].pos) return { color: l[0].color, alpha: l[0].alpha };
    if (p >= l.at(-1).pos) return { color: l.at(-1).color, alpha: l.at(-1).alpha };
    const i = l.findIndex((s) => s.pos > p), a = l[i - 1], b = l[i], t = (p - a.pos) / (b.pos - a.pos || 1);
    const al = a.alpha + (b.alpha - a.alpha) * t, ca = rgbOf(a.color), cb = rgbOf(b.color);
    const c = ca.map((x, n) => (al > 0 ? (x * a.alpha * (1 - t) + cb[n] * b.alpha * t) / al : x + (cb[n] - x) * t));
    return { color: toHex(c), alpha: Number(al.toFixed(3)) };
  };
  const paint = () => {
    fill.style.background = css();
    for (const s of stops) {
      s.el.style.setProperty("--x", s.pos);
      s.el.style.setProperty("--c", s.color);
      s.el.classList.toggle("is-selected", s === sel);
      s.el.classList.toggle("is-off", s === off);
      s.el.setAttribute("aria-label", `Stop at ${Number((s.pos * 100).toFixed(1))}%, ${s.color}, alpha ${Math.round(s.alpha * 100)}%`);
    }
    scrubShow(pos, sel ? sel.pos * 100 : null, disabled(el));
    scrubShow(alpha, sel ? sel.alpha * 100 : null, disabled(el));
    field.disabled = !sel || disabled(el);
    if (sel) field.nkSet(sel.color); else field.querySelector(".nk-colour-field-hex").textContent = format.UNKNOWN;
  };
  const addStop = (s, focus) => {
    const b = make("button", "nk-gradient-stop");
    b.type = "button";
    b.disabled = disabled(el);
    s.el = b;
    stops.push(s);
    rail.append(b);
    let lx = 0, cur = 0, moved = false;
    drag(el, {
      handle: b, cls: "is-dragging",
      start: (e) => { sel = s; lx = e.clientX; cur = s.pos; moved = false; paint(); },
      move: (e) => {
        const r = rail.getBoundingClientRect();
        cur += ((e.clientX - lx) / r.width) * (e.shiftKey ? 0.1 : 1);
        lx = e.clientX;
        s.pos = clamp(cur, 0, 1);
        off = stops.length > 2 && Math.abs(e.clientY - (r.top + r.height / 2)) > 3.5 * remPx() ? s : null;
        moved = true;
        paint();
      },
      end: () => {
        if (off === s) removeStop(s);
        else if (moved) { order(); change(); }
      },
    });
    b.addEventListener("keydown", (e) => {
      if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); if (stops.length > 2) { const list = sorted(), i = list.indexOf(s); removeStop(s); (list[i + 1] ?? list[i - 1]).el.focus(); } }
      else if (e.key === "Insert") {
        e.preventDefault();
        const list = sorted(), i = list.indexOf(s), next = list[i + 1], p = next ? (s.pos + next.pos) / 2 : Math.min(1, s.pos + 0.05);
        const n = { pos: p, ...colourAt(p) };
        addStop(n, true);
        sel = n; order(); paint(); change();
      } else {
        const k = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key];
        if (!k) return;
        e.preventDefault();
        sel = s;
        s.pos = clamp(s.pos + k * (e.shiftKey ? 0.001 : e.ctrlKey ? 0.1 : 0.01), 0, 1);
        order(); paint(); change();
      }
    });
    if (focus) b.focus({ preventScroll: true });
  };
  // the rail's order is the tab order; moving keeps the focus where it was
  const order = () => {
    const f = document.activeElement;
    const list = sorted();
    if (list.some((s, i) => rail.children[i] !== s.el)) { rail.append(...list.map((s) => s.el)); if (f?.parentElement === rail) f.focus({ preventScroll: true }); }
  };
  const removeStop = (s) => {
    stops = stops.filter((x) => x !== s);
    s.el.remove();
    if (off === s) off = null;
    if (sel === s) sel = sorted()[0] ?? null;
    paint();
    change();
  };
  const load = (list) => {
    rail.replaceChildren();
    stops = [];
    for (const s of Array.isArray(list) ? list : []) addStop({ pos: clamp(Number(s.pos) || 0, 0, 1), color: String(s.color ?? "#808080").toLowerCase(), alpha: numberOr(s.alpha, 1) });
    sel = sorted()[0] ?? null;
    order();
    paint();
  };
  strip.addEventListener("click", (e) => {
    if (disabled(el)) return;
    const r = strip.getBoundingClientRect(), p = clamp((e.clientX - r.left) / r.width, 0, 1);
    const s = { pos: Number(p.toFixed(3)), ...colourAt(p) };
    addStop(s, true);
    sel = s;
    order(); paint(); change();
  });
  let dirty = false;
  readout.addEventListener("nk:change", (e) => {
    e.stopPropagation();
    if (!sel) return;
    if (e.target === pos) { sel.pos = clamp(e.detail.value / 100, 0, 1); order(); }
    else if (e.target === alpha) sel.alpha = clamp(e.detail.value / 100, 0, 1);
    else if (e.target === field) sel.color = e.detail.value;
    paint();
    if (e.target.classList.contains("is-scrubbing")) dirty = true; else change();
  });
  readout.addEventListener("change", (e) => e.stopPropagation());
  readout.addEventListener("pointerup", () => { if (dirty) { dirty = false; change(); } });
  el.nkSet = (v) => load(Array.isArray(v) ? v : v?.stops);
  const sync = () => { if (el.dataset.stops !== seen) { seen = el.dataset.stops; load(json(seen, [])); } };
  sync();
  watch(el, sync, ["data-stops"]);
}

/* ---- Timeline editor: <div class="nk-tracks" data-length="240" data-fps="24"
   data-frame="0" data-in data-out data-tracks='[{"id","name","group",
   "keys":[{"frame","kind"}],"clips":[{"start","end","name"}]}]'>.
   Drag the ruler to scrub, a key or clip to move the selection, a clip's edges
   to trim, empty space to box-select. Shift adds to the selection. Ctrl+wheel
   zooms round the pointer, the wheel scrolls. Focused: arrows nudge the
   selection a frame (or move the playhead when nothing is selected; Shift ten),
   comma and full stop step through the keys, Delete removes, I and O set the
   marks, + and − zoom, Ctrl+A selects all, Escape clears.
   nk:change { value, tracks, in, out } on release, nk:seek { frame } while
   scrubbing; el.nkSet(tracks) and el.nkSeek(frame) don't emit. Keys are plain
   elements moved by a custom property, handled by one listener, so zooming
   and dragging touch no layout for the ones that didn't move. ---- */
const pad2 = (n) => String(n).padStart(2, "0");
const timecode = (frame, fps) => {
  if (!Number.isFinite(frame) || !fps) return format.UNKNOWN;
  const whole = Math.ceil(fps), s = Math.floor(frame / fps);
  return `${pad2(Math.floor(s / 3600))}:${pad2(Math.floor(s / 60) % 60)}:${pad2(s % 60)}:${pad2(Math.round(frame - s * fps) % whole)}`;
};
function enhanceTracks(el) {
  if (!once(el, "nkTracks")) return;
  const d = el.dataset, fps = numberOr(d.fps, 24);
  let tracks = [], length = 0, frame = 0, inMark = numberOr(d.in, null), outMark = numberOr(d.out, null), seen = null;
  let ppf = 4, fitP = 1, fitted = true, placed = false, major = 0, rulerKey = "", rulerFrame = 0;
  const open = new Map(), sel = new Set(), meta = new Map(), groups = new Map();
  const maxP = () => 3 * remPx();

  const readout = make("div", "nk-tracks-readout");
  const printFrame = make("b", "nk-tracks-frame"), printTc = make("span", "nk-tracks-tc"), printRate = make("span", "nk-tracks-rate"), printSel = make("span", "nk-tracks-sel");
  printSel.setAttribute("aria-live", "polite");
  readout.append(printFrame, printTc, printRate, printSel);
  const view = make("div", "nk-tracks-view");
  view.tabIndex = disabled(el) ? -1 : 0;
  view.setAttribute("role", "group");
  view.setAttribute("aria-roledescription", "timeline editor");
  view.setAttribute("aria-label", el.getAttribute("aria-label") ?? "Timeline");
  const canvas = make("div", "nk-tracks-canvas"), head = make("div", "nk-tracks-row is-ruler");
  const corner = make("div", "nk-tracks-name is-corner"), ruler = make("div", "nk-tracks-ruler"), ticks = make("div"), flag = make("i", "nk-tracks-flag");
  head.append(corner, ruler);
  const markIn = make("i", "nk-tracks-mark is-in"), markOut = make("i", "nk-tracks-mark is-out");
  ruler.append(ticks, markIn, markOut, flag);
  const rows = make("div", "nk-tracks-rows"), none = make("p", "nk-tracks-empty", "No tracks");
  const shadeIn = make("i", "nk-tracks-shade is-in"), shadeOut = make("i", "nk-tracks-shade is-out"), line = make("i", "nk-tracks-playhead"), box = make("i", "nk-tracks-box");
  box.hidden = true;
  canvas.append(head, rows, none, shadeIn, shadeOut, line, box);
  view.append(canvas);
  el.replaceChildren(readout, view);

  const clean = () => json(JSON.stringify(tracks), []);
  const place = (item) => {
    const s = meta.get(item).el.style;
    if (meta.get(item).type === "key") s.setProperty("--f", item.frame);
    else { s.setProperty("--f", item.start); s.setProperty("--n", item.end - item.start); }
  };
  const summarise = () => {
    const list = [...sel], k = list.filter((i) => meta.get(i).type === "key"), c = list.filter((i) => meta.get(i).type === "clip");
    if (list.length === 1) printSel.textContent = k.length ? `Key ${k[0].frame}${k[0].kind ? ` · ${k[0].kind}` : ""}` : `${c[0].name ?? "Clip"} · ${c[0].start}–${c[0].end}`;
    else printSel.textContent = [k.length ? format.plural(k.length, "key") : "", c.length ? format.plural(c.length, "clip") : ""].filter(Boolean).join(" · ");
  };
  const mark = (item, on) => {
    if (on) sel.add(item); else sel.delete(item);
    meta.get(item).el.classList.toggle("is-selected", on);
  };
  const clearSel = () => { for (const i of [...sel]) mark(i, false); };

  const groupDots = (g) => {
    const frames = new Set(g.tracks.flatMap((t) => t.keys.map((k) => k.frame)));
    g.lane.replaceChildren(...[...frames].map((f) => { const i = make("i", "nk-tracks-dot"); i.style.setProperty("--f", f); return i; }));
    g.count.textContent = format.plural(frames.size, "key");
  };
  const addItem = (t, item, type) => {
    let node;
    if (type === "key") { node = make("i", "nk-tracks-key"); if (item.kind) node.dataset.kind = item.kind; }
    else {
      node = make("div", "nk-tracks-clip");
      if (item.name) node.dataset.tooltip = item.name;
      node.append(make("span", "", item.name ?? ""), make("b", "nk-tracks-edge is-start"), make("b", "nk-tracks-edge is-end"));
    }
    node.nkItem = item;
    meta.set(item, { el: node, track: t, type });
    place(item);
    return node;
  };
  const toggleGroup = (g, on) => {
    open.set(g.name, on);
    g.toggle.setAttribute("aria-expanded", String(on));
    for (const t of g.tracks) t.row.hidden = !on;
  };
  const rebuild = () => {
    sel.clear(); meta.clear(); groups.clear();
    const nodes = [];
    const trackRow = (t) => {
      const row = make("div", `nk-tracks-row${t.group ? " is-child" : ""}`), name = make("div", "nk-tracks-name", t.name ?? t.id ?? ""), lane = make("div", "nk-tracks-lane");
      lane.append(...t.clips.map((c) => addItem(t, c, "clip")), ...t.keys.map((k) => addItem(t, k, "key")));
      row.append(name, lane);
      Object.defineProperty(t, "row", { value: row, enumerable: false, writable: true, configurable: true });
      Object.defineProperty(t, "lane", { value: lane, enumerable: false, writable: true, configurable: true });
      return row;
    };
    for (const t of tracks) {
      if (!t.group) { nodes.push(trackRow(t)); continue; }
      let g = groups.get(t.group);
      if (!g) {
        const row = make("div", "nk-tracks-row is-group"), name = make("div", "nk-tracks-name"), toggle = make("button", "nk-tracks-toggle");
        toggle.type = "button";
        const count = make("span", "nk-tracks-count");
        toggle.append(make("span", "", t.group));
        name.append(toggle, count);
        const lane = make("div", "nk-tracks-lane");
        row.append(name, lane);
        g = { name: t.group, tracks: [], toggle, lane, count, at: nodes.length };
        groups.set(t.group, g);
        toggle.addEventListener("click", () => toggleGroup(g, toggle.getAttribute("aria-expanded") !== "true"));
        nodes.push(row);
        nodes.push([]);          // this group's children, kept together wherever they are declared
      }
      g.tracks.push(t);
      nodes[g.at + 1].push(trackRow(t));
    }
    rows.replaceChildren(...nodes.flat());
    none.hidden = tracks.length > 0;
    for (const g of groups.values()) { groupDots(g); toggleGroup(g, open.get(g.name) ?? true); }
    summarise();
  };
  const load = (list) => {
    tracks = (Array.isArray(list) ? list : []).map((t) => ({ ...t, keys: (t.keys ?? []).map((k) => ({ ...k })), clips: (t.clips ?? []).map((c) => ({ ...c })) }));
    const last = Math.max(0, ...tracks.flatMap((t) => [...t.keys.map((k) => k.frame), ...t.clips.map((c) => c.end)]));
    length = numberOr(d.length, last || Math.round(fps * 10));
    el.style.setProperty("--len", length);
    rebuild();
  };

  const padPx = () => 0.5 * remPx();
  const frameAt = (x) => (x - ruler.getBoundingClientRect().left - padPx()) / ppf;
  const renderRuler = () => {
    const rem = remPx(), want = 3.5 * rem;
    const steps = [1, 2, 5, 10, fps / 2, fps, fps * 2, fps * 5, fps * 10, fps * 30, fps * 60, fps * 300, fps * 600].filter(Number.isInteger).sort((a, b) => a - b);
    major = steps.find((s) => s * ppf >= want) ?? steps.at(-1);
    const minor = [5, 4, 2].map((n) => major / n).find((m) => Number.isInteger(m) && m * ppf >= 0.4375 * rem) ?? major;
    el.style.setProperty("--grid", `${major * ppf}px`);
    const left = view.scrollLeft - padPx(), w = view.clientWidth;
    const from = Math.max(0, Math.floor((left - w * 0.5) / ppf / major) * major), to = Math.min(length, Math.ceil((left + w * 1.5) / ppf / major) * major);
    const key = `${major}/${minor}/${from}/${to}`;
    if (key === rulerKey) return;
    rulerKey = key;
    const out = [];
    for (let f = from; f <= to; f += minor) {
      const big = f % major === 0, t = make("i", `nk-tracks-tick${big ? " is-major" : ""}`);
      t.style.setProperty("--f", f);
      out.push(t);
      if (big) { const l = make("span", `nk-tracks-tick-label${(length - f) * ppf < 2 * rem ? " is-end" : ""}`, String(f)); l.style.setProperty("--f", f); out.push(l); }
    }
    ticks.replaceChildren(...out);
  };
  const scheduleRuler = () => { rulerFrame ||= requestAnimationFrame(() => { rulerFrame = 0; renderRuler(); }); };
  const setPpf = (p) => {
    ppf = clamp(p, fitP, Math.max(fitP, maxP()));
    el.style.setProperty("--ppf", `${ppf}px`);
    renderRuler();
  };
  const paintMarks = () => {
    for (const [node, shade, v] of [[markIn, shadeIn, inMark], [markOut, shadeOut, outMark]]) {
      node.hidden = shade.hidden = v == null;
      if (v != null) { node.style.setProperty("--f", v); shade.style.setProperty("--f", v); }
    }
  };
  const setFrame = (f, announce) => {
    f = clamp(Math.round(f), 0, length);
    if (f === frame && printFrame.textContent) return;
    frame = f;
    d.frame = f;
    el.style.setProperty("--frame", f);
    printFrame.textContent = String(f);
    printTc.textContent = timecode(f, fps);
    if (announce) emit(el, "nk:seek", { frame: f });
  };
  const reveal = () => {
    const x = frame * ppf + padPx(), w = view.clientWidth - corner.offsetWidth;
    if (x < view.scrollLeft) view.scrollLeft = x - padPx();
    else if (x > view.scrollLeft + w) view.scrollLeft = x - w + padPx();
  };
  const layout = () => {
    const w = view.clientWidth;
    if (!w) return;
    if (d.tracks !== seen) { seen = d.tracks; load(json(seen, [])); }
    // a finger needs room: on touch the timeline stays wide enough to hit a key, and scrolls
    const floor = matchMedia("(pointer: coarse)").matches ? 0.25 * remPx() : 0.05;
    fitP = Math.max(floor, (w - corner.offsetWidth - 2 * padPx()) / (length || 1));
    setPpf(fitted ? fitP : ppf);
    if (!placed) { placed = true; reveal(); }    // the frame it opens on is in view
  };

  const commit = () => {
    for (const t of tracks) {
      const byFrame = new Map();
      for (const k of t.keys) {
        const had = byFrame.get(k.frame);
        if (had && sel.has(had)) { meta.get(k).el.remove(); meta.delete(k); continue; }   // a moved key lands on and replaces the one there
        if (had) { meta.get(had).el.remove(); meta.delete(had); }
        byFrame.set(k.frame, k);
      }
      t.keys = [...byFrame.values()].sort((a, b) => a.frame - b.frame);
      t.clips.sort((a, b) => a.start - b.start);
    }
    for (const g of groups.values()) groupDots(g);
    summarise();
    emit(el, "nk:change", { value: clean(), tracks: clean(), in: inMark, out: outMark });
  };
  // How far the selection may travel: the ends of the timeline, and the clips it doesn't carry.
  const travel = () => {
    let lo = -Infinity, hi = Infinity;
    for (const item of sel) {
      const m = meta.get(item);
      if (m.type === "key") { lo = Math.max(lo, -item.frame); hi = Math.min(hi, length - item.frame); continue; }
      lo = Math.max(lo, -item.start); hi = Math.min(hi, length - item.end);
      for (const other of m.track.clips) {
        if (sel.has(other)) continue;
        if (other.end <= item.start) lo = Math.max(lo, other.end - item.start);
        if (other.start >= item.end) hi = Math.min(hi, other.start - item.end);
      }
    }
    return [Math.min(lo, 0), Math.max(hi, 0)];
  };
  const edgeScroll = (e) => {
    const r = view.getBoundingClientRect(), m = remPx(), left = r.left + corner.offsetWidth;
    if (e.clientX < left + m) view.scrollLeft -= m;
    else if (e.clientX > r.left + view.clientWidth - m) view.scrollLeft += m;
  };
  const boxSelect = (e, op) => {
    const r = canvas.getBoundingClientRect();
    const x0 = Math.min(op.x, e.clientX - r.left), x1 = Math.max(op.x, e.clientX - r.left), y0 = Math.min(op.y, e.clientY - r.top), y1 = Math.max(op.y, e.clientY - r.top);
    box.hidden = false;
    Object.assign(box.style, { left: `${x0}px`, top: `${y0}px`, width: `${x1 - x0}px`, height: `${y1 - y0}px` });
    const f0 = frameAt(r.left + x0), f1 = frameAt(r.left + x1);
    for (const t of tracks) {
      const lr = t.lane.getBoundingClientRect(), inRow = !t.row.hidden && lr.bottom - r.top >= y0 && lr.top - r.top <= y1;
      for (const k of t.keys) { const on = op.base.has(k) || (inRow && k.frame >= f0 && k.frame <= f1); if (on !== sel.has(k)) mark(k, on); }
      for (const c of t.clips) { const on = op.base.has(c) || (inRow && c.end >= f0 && c.start <= f1); if (on !== sel.has(c)) mark(c, on); }
    }
    summarise();
  };

  let op = null;
  drag(el, {
    handle: view, cls: "is-dragging",
    start: (e) => {
      const r = view.getBoundingClientRect(), t = e.target;
      if (e.clientX - r.left > view.clientWidth || e.clientY - r.top > view.clientHeight) return false;   // the scrollbars
      if (t.closest("button") || (t.closest(".nk-tracks-name"))) return false;
      if (t.closest(".nk-tracks-ruler")) {
        const m = t.closest(".nk-tracks-mark");
        op = m ? { kind: "mark", which: m.classList.contains("is-in") ? "in" : "out", moved: false } : { kind: "seek" };
        if (!m) setFrame(frameAt(e.clientX), true);
        return;
      }
      const node = t.closest(".nk-tracks-key, .nk-tracks-clip");
      if (!node) {
        if (e.pointerType === "touch") return false;     // a finger on empty space scrolls
        const cr = canvas.getBoundingClientRect();
        op = { kind: "box", x: e.clientX - cr.left, y: e.clientY - cr.top, sx: e.clientX, sy: e.clientY, base: new Set(e.shiftKey ? sel : []), moved: false };
        return;
      }
      const item = node.nkItem, edge = t.closest(".nk-tracks-edge");
      if (edge) {
        if (!sel.has(item) || sel.size > 1) { clearSel(); mark(item, true); summarise(); }
        const clips = meta.get(item).track.clips;
        const lo = Math.max(0, ...clips.filter((c) => c !== item && c.end <= item.start).map((c) => c.end));
        const hi = Math.min(length, ...clips.filter((c) => c !== item && c.start >= item.end).map((c) => c.start));
        op = { kind: "trim", item, side: edge.classList.contains("is-start") ? "start" : "end", lo, hi, was: [item.start, item.end], f0: frameAt(e.clientX) };
        return;
      }
      let collapse = false;
      if (e.shiftKey) { mark(item, !sel.has(item)); }
      else if (!sel.has(item)) { clearSel(); mark(item, true); }
      else collapse = sel.size > 1;
      summarise();
      const [lo, hi] = travel();
      op = { kind: "move", item, f0: frameAt(e.clientX), lo, hi, by: 0, collapse, starts: new Map([...sel].map((i) => [i, meta.get(i).type === "key" ? i.frame : i.start])) };
    },
    move: (e) => {
      if (!op) return;
      edgeScroll(e);
      if (op.kind === "seek") setFrame(frameAt(e.clientX), true);
      else if (op.kind === "mark") {
        const f = clamp(Math.round(frameAt(e.clientX)), 0, length);
        if (op.which === "in") inMark = Math.min(f, outMark ?? length); else outMark = Math.max(f, inMark ?? 0);
        op.moved = true;
        paintMarks();
      } else if (op.kind === "box") {
        if (!op.moved && Math.hypot(e.clientX - op.sx, e.clientY - op.sy) < 3) return;
        op.moved = true;
        boxSelect(e, op);
      } else if (op.kind === "trim") {
        const by = Math.round(frameAt(e.clientX) - op.f0), c = op.item;
        if (op.side === "start") c.start = clamp(op.was[0] + by, op.lo, c.end - 1); else c.end = clamp(op.was[1] + by, c.start + 1, op.hi);
        place(c);
        summarise();
      } else if (op.kind === "move") {
        const by = clamp(Math.round(frameAt(e.clientX) - op.f0), op.lo, op.hi);
        if (by === op.by) return;
        op.by = by;
        for (const [item, s] of op.starts) {
          if (meta.get(item).type === "key") item.frame = s + by;
          else { const n = item.end - item.start; item.start = s + by; item.end = item.start + n; }
          place(item);
        }
        summarise();
      }
    },
    end: () => {
      const o = op;
      op = null;
      if (!o) return;
      box.hidden = true;
      if (o.kind === "box" && !o.moved && !o.base.size) { clearSel(); summarise(); }
      if (o.kind === "move" && !o.by && o.collapse) { clearSel(); mark(o.item, true); summarise(); }
      if (o.kind === "move" && o.by) commit();
      if (o.kind === "trim" && (o.item.start !== o.was[0] || o.item.end !== o.was[1])) commit();
      if (o.kind === "mark" && o.moved) commit();
    },
  });
  view.addEventListener("wheel", (e) => {
    if (!e.ctrlKey) return;
    e.preventDefault();
    const f = frameAt(e.clientX);
    setPpf(ppf * Math.exp(-e.deltaY * 0.002));
    fitted = ppf <= fitP;
    view.scrollLeft += (frameAt(e.clientX) - f) * -ppf;
  }, { passive: false });
  view.addEventListener("scroll", scheduleRuler, { passive: true });
  view.addEventListener("keydown", (e) => {
    if (disabled(el)) return;
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (step) {
      const by = step * (e.shiftKey ? 10 : 1);
      if (!sel.size) { setFrame(frame + by, true); reveal(); }
      else {
        const [lo, hi] = travel(), n = clamp(by, lo, hi);
        if (!n) { e.preventDefault(); return; }
        for (const item of sel) {
          if (meta.get(item).type === "key") item.frame += n; else { item.start += n; item.end += n; }
          place(item);
        }
        commit();
      }
    } else if (e.key === "Delete" || e.key === "Backspace") {
      if (!sel.size) return;
      for (const item of sel) {
        const m = meta.get(item);
        m.el.remove();
        if (m.type === "key") m.track.keys = m.track.keys.filter((k) => k !== item); else m.track.clips = m.track.clips.filter((c) => c !== item);
        meta.delete(item);
      }
      sel.clear();
      commit();
    } else if (e.key === "Escape") { clearSel(); summarise(); }
    else if (e.key === "Home" || e.key === "End") { setFrame(e.key === "Home" ? 0 : length, true); reveal(); }
    else if ((e.key === "," || e.key === ".") && !e.ctrlKey) {
      const all = tracks.filter((t) => !t.row.hidden).flatMap((t) => t.keys).sort((a, b) => a.frame - b.frame);
      const next = e.key === "." ? all.find((k) => k.frame > frame) : all.findLast((k) => k.frame < frame);
      if (next) { clearSel(); mark(next, true); summarise(); setFrame(next.frame, true); reveal(); }
    } else if (e.key === "a" && (e.ctrlKey || e.metaKey)) { for (const item of meta.keys()) mark(item, true); summarise(); }
    else if (e.key === "i" || e.key === "o") {
      if (e.key === "i") inMark = Math.min(frame, outMark ?? length); else outMark = Math.max(frame, inMark ?? 0);
      paintMarks();
      commit();
    } else if (e.key === "+" || e.key === "=" || e.key === "-") {
      setPpf(ppf * (e.key === "-" ? 0.8 : 1.25));
      fitted = ppf <= fitP;
      reveal();
    } else return;
    e.preventDefault();
  });

  printRate.textContent = format.unit(fps, "fps");
  el.nkSet = (list) => { load(list); rulerKey = ""; layout(); };
  el.nkSeek = (f) => { setFrame(Number(f), false); reveal(); };
  load(json(d.tracks, []));
  seen = d.tracks;
  el.style.setProperty("--ppf", `${ppf}px`);
  paintMarks();
  setFrame(numberOr(d.frame, 0), false);
  layout();
  watch(el, layout, ["data-tracks"]);
}

/* ---- Dock: <div class="nk-dock" data-layout='{"dir":"row","sizes":[1,3],
   "items":[{"tabs":["scene","assets"],"active":"scene"},{"tabs":["view"]}]}' data-persist="key">
   with <section data-dock-panel="scene" data-title="Scene"> children. dir is
   "row" or "col". Drag a tab: drop it on a group's edge to split, its middle
   or strip to stack. Splitters resize. Arrows walk a strip; Ctrl+Alt+arrow
   moves the tab to the next group (or splits off when there is only one).
   Under 45rem it shows one group with every tab; the tree underneath is kept.
   el.nkLayout() returns the tree, el.nkSet(tree) applies it without emitting;
   nk:change { value: tree } on every change. Panels are never re-created: they
   move with moveBefore, which keeps a canvas, an iframe, scroll and focus.
   Where moveBefore is missing a canvas still keeps its pixels, but an iframe
   reloads and inner scroll positions reset. Children's nk:change events bubble
   through the dock too: check e.target. ---- */
let dockId = 0;
const NARROW_REM = 45;
const put = (parent, child) => {
  if (parent.moveBefore && child.isConnected && parent.isConnected) parent.moveBefore(child, null);
  else parent.append(child);
};
function enhanceDock(el) {
  if (!once(el, "nkDock")) return;
  const uid = ++dockId, panels = new Map();
  for (const p of el.querySelectorAll(":scope > [data-dock-panel]")) {
    panels.set(p.dataset.dockPanel, p);
    p.classList.add("nk-dock-panel");
    p.id ||= `nk-dock-${uid}-${p.dataset.dockPanel}`;
    p.setAttribute("role", "tabpanel");
    p.tabIndex = 0;
  }
  const storeKey = el.dataset.persist ? `nk-dock:${el.dataset.persist}` : null;
  const titleOf = (id) => panels.get(id)?.dataset.title ?? id;
  const isLeaf = (n) => Array.isArray(n?.tabs);
  const leaves = (n) => (isLeaf(n) ? [n] : n?.items?.flatMap(leaves) ?? []);
  let tree = null, flat = false, flatTab = null, op = null, seen = null;

  // Keep only known panels, once each; drop empty groups; a split of one is its
  // child; a split inside a split of the same direction joins it.
  const tidy = (n, used) => {
    if (isLeaf(n)) {
      const tabs = n.tabs.filter((t) => panels.has(t) && !used.has(t) && used.add(t));
      return tabs.length ? { tabs, active: tabs.includes(n.active) ? n.active : tabs[0] } : null;
    }
    const dir = n?.dir === "row" ? "row" : "col", items = [], sizes = [];
    (n?.items ?? []).forEach((c, i) => {
      const t = tidy(c, used), s = Number(n.sizes?.[i]) > 0 ? Number(n.sizes[i]) : 1;
      if (!t) return;
      if (!isLeaf(t) && t.dir === dir) {
        const sum = t.sizes.reduce((a, b) => a + b, 0);
        t.items.forEach((x, j) => { items.push(x); sizes.push((t.sizes[j] / sum) * s); });
      } else { items.push(t); sizes.push(s); }
    });
    if (!items.length) return null;
    return items.length === 1 ? items[0] : { dir, sizes, items };
  };
  const normal = (n) => {
    const used = new Set();
    let t = n ? tidy(n, used) : null;
    const rest = [...panels.keys()].filter((id) => !used.has(id));
    if (rest.length) {
      const first = t && leaves(t)[0];
      if (first) first.tabs.push(...rest);
      else t = { tabs: rest, active: rest[0] };
    }
    return t;
  };
  const save = () => { if (storeKey) try { localStorage.setItem(storeKey, JSON.stringify(tree)); } catch {} };
  const changed = () => { save(); emit(el, "nk:change", { value: el.nkLayout() }); };
  const parentOf = (n, target) => {
    if (isLeaf(n)) return null;
    for (const c of n.items) { if (c === target) return n; const p = parentOf(c, target); if (p) return p; }
    return null;
  };
  const leafOf = (id) => leaves(tree).find((l) => l.tabs.includes(id));
  const transfer = (id, target, zone, index) => {
    const from = leafOf(id);
    if (zone !== "center" && from === target && from.tabs.length === 1) return false;
    if (zone === "center" && from === target && (index == null || index === from.tabs.indexOf(id))) return false;
    const at = from.tabs.indexOf(id);
    from.tabs.splice(at, 1);
    if (from.active === id) from.active = from.tabs[Math.min(at, from.tabs.length - 1)];
    if (zone === "center") {
      const slot = index == null ? target.tabs.length : from === target && index > at ? index - 1 : index;
      target.tabs.splice(slot, 0, id);
      target.active = id;
    } else {
      const fresh = { tabs: [id], active: id }, dir = zone === "left" || zone === "right" ? "row" : "col", before = zone === "left" || zone === "top";
      const parent = parentOf(tree, target);
      const pair = () => ({ dir, sizes: [1, 1], items: before ? [fresh, target] : [target, fresh] });
      if (!parent) tree = pair();
      else if (parent.dir === dir) {
        const i = parent.items.indexOf(target), half = parent.sizes[i] / 2;
        parent.sizes[i] = half;
        parent.items.splice(before ? i : i + 1, 0, fresh);
        parent.sizes.splice(before ? i : i + 1, 0, half);
      } else parent.items[parent.items.indexOf(target)] = pair();
    }
    tree = normal(tree);
    return true;
  };

  let rootEl = null;
  const groupEls = new Map();
  const build = (node, parent, size) => {
    if (isLeaf(node)) {
      const g = make("div", "nk-dock-group"), strip = make("div", "nk-tabs-list nk-dock-strip"), body = make("div", "nk-dock-body");
      g.style.flex = `${size} 1 0`;
      strip.setAttribute("role", "tablist");
      g.append(strip, body);
      parent.append(g);
      groupEls.set(g, node);
      for (const id of node.tabs) {
        const on = id === node.active, tab = make("button", "nk-tab", titleOf(id)), p = panels.get(id);
        tab.type = "button";
        tab.id = `nk-dock-${uid}-tab-${id}`;
        tab.dataset.tab = id;
        tab.setAttribute("role", "tab");
        tab.setAttribute("aria-selected", String(on));
        tab.setAttribute("aria-controls", p.id);
        tab.tabIndex = on ? 0 : -1;
        strip.append(tab);
        p.setAttribute("aria-labelledby", tab.id);
        put(body, p);
        p.hidden = !on;
      }
      return g;
    }
    const split = make("div", "nk-dock-split");
    split.dataset.dir = node.dir;
    split.style.flex = `${size} 1 0`;
    parent.append(split);
    const parts = [];
    node.items.forEach((c, i) => {
      if (i) {
        const bar = make("div", "nk-dock-splitter");
        split.append(bar);
        parts.push(bar);
      }
      parts.push(build(c, split, node.sizes[i]));
    });
    parts.forEach((bar, k) => { if (k % 2) wireSplitter(bar, node, (k - 1) / 2, parts[k - 1], parts[k + 1]); });
    return split;
  };
  const render = () => {
    const had = el.contains(document.activeElement) ? document.activeElement : null;
    groupEls.clear();
    const fresh = make("div", "nk-dock-root"), old = rootEl;
    el.append(fresh);
    if (tree) build(flat ? { tabs: [...panels.keys()], active: flatActive() } : tree, fresh, 1);
    else fresh.append(make("p", "nk-dock-empty", "No panels"));
    old?.remove();
    rootEl = fresh;
    if (had && had.isConnected && document.activeElement !== had) had.focus({ preventScroll: true });
  };
  const flatActive = () => (panels.has(flatTab) ? flatTab : leaves(tree)[0]?.active);
  function wireSplitter(bar, node, i, a, b) {
    const row = node.dir === "row";
    bar.tabIndex = 0;
    bar.setAttribute("role", "separator");
    bar.setAttribute("aria-orientation", row ? "vertical" : "horizontal");
    bar.setAttribute("aria-label", "Resize panels");
    const size = (n) => (row ? n.getBoundingClientRect().width : n.getBoundingClientRect().height);
    const apply = (px, pa, pb, sum) => {
      const min = Math.min(6 * remPx(), (pa + pb) / 2), x = clamp(px, min, pa + pb - min), total = pa + pb;
      node.sizes[i] = Number(((x / total) * sum).toFixed(4));
      node.sizes[i + 1] = Number((sum - node.sizes[i]).toFixed(4));
      a.style.flex = `${node.sizes[i]} 1 0`;
      b.style.flex = `${node.sizes[i + 1]} 1 0`;
      bar.setAttribute("aria-valuenow", String(Math.round((x / total) * 100)));
    };
    let s = null;
    drag(bar, {
      cls: "is-dragging",
      start: () => { s = { a: size(a), b: size(b), sum: node.sizes[i] + node.sizes[i + 1] }; },
      move: (e, dx, dy) => { s.moved = true; apply(s.a + (row ? dx : dy), s.a, s.b, s.sum); },
      end: () => { if (s?.moved) changed(); s = null; },
    });
    bar.addEventListener("keydown", (e) => {
      const k = (row ? { ArrowLeft: -1, ArrowRight: 1 } : { ArrowUp: -1, ArrowDown: 1 })[e.key];
      if (!k) return;
      e.preventDefault();
      apply(size(a) + k * remPx(), size(a), size(b), node.sizes[i] + node.sizes[i + 1]);
      changed();
    });
  }

  // Choosing a tab keeps the strip it is in: nothing else has to move.
  const activate = (tab, focus) => {
    const id = tab.dataset.tab, strip = tab.parentElement;
    for (const t of strip.children) {
      const on = t === tab;
      t.setAttribute("aria-selected", String(on));
      t.tabIndex = on ? 0 : -1;
      panels.get(t.dataset.tab).hidden = !on;
    }
    if (focus) tab.focus();
    if (flat) flatTab = id;
    leafOf(id).active = id;
    changed();
  };
  el.addEventListener("click", (e) => {
    const tab = e.target.closest?.(".nk-dock-strip .nk-tab");
    if (tab && tab.closest(".nk-dock") === el && tab.getAttribute("aria-selected") !== "true") activate(tab);
  });
  el.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && op) { cancelLift(); return; }
    const tab = e.target.closest?.(".nk-dock-strip .nk-tab");
    if (!tab || tab.closest(".nk-dock") !== el) return;
    const strip = tab.parentElement, tabs = [...strip.children];
    if (e.ctrlKey && e.altKey && e.key.startsWith("Arrow")) {
      e.preventDefault();
      if (flat) return;
      const id = tab.dataset.tab, all = leaves(tree), from = leafOf(id), i = all.indexOf(from);
      const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : -1;
      const did = all.length > 1
        ? transfer(id, all[(i + step + all.length) % all.length], "center")
        : transfer(id, from, { ArrowRight: "right", ArrowLeft: "left", ArrowUp: "top", ArrowDown: "bottom" }[e.key]);
      if (!did) return;
      render();
      el.querySelector(`.nk-tab[data-tab="${CSS.escape(id)}"]`)?.focus();
      changed();
      return;
    }
    const j = arrowIndex(e, tabs.indexOf(tab), tabs.length, { axis: "x" });
    if (j == null) return;
    e.preventDefault();
    activate(tabs[j], true);
  });

  // Lifting a tab: a raised plate follows the pointer, and the group under it
  // shows where the panel would land.
  const hitZone = (x, y) => {
    for (const [g, leaf] of groupEls) {
      const r = g.getBoundingClientRect();
      if (x < r.left || x > r.right || y < r.top || y > r.bottom) continue;
      const strip = g.querySelector(".nk-dock-strip"), sr = strip.getBoundingClientRect();
      if (y <= sr.bottom) {
        const tabs = [...strip.children], index = tabs.findIndex((t) => { const b = t.getBoundingClientRect(); return x < b.left + b.width / 2; });
        return { g, leaf, zone: "center", index: index < 0 ? tabs.length : index, strip: true };
      }
      const fx = (x - r.left) / r.width, fy = (y - sr.bottom) / (r.bottom - sr.bottom), edge = 0.25;
      const dist = [["left", fx], ["right", 1 - fx], ["top", fy], ["bottom", 1 - fy]].sort((a, b) => a[1] - b[1])[0];
      return { g, leaf, zone: dist[1] < edge ? dist[0] : "center" };
    }
    return null;
  };
  const cancelLift = () => {
    if (!op) return;
    op.ghost?.remove();
    op.target?.remove();
    op.tab.classList.remove("is-lifted");
    el.classList.remove("is-lifting");
    op.dead = true;
  };
  drag(el, {
    handle: el, threshold: 4, cls: "is-dragging",
    start: (e) => {
      const tab = e.target.closest?.(".nk-dock-strip .nk-tab");
      if (!tab || tab.closest(".nk-dock") !== el || flat) return false;
      op = { tab, id: tab.dataset.tab };
    },
    move: (e) => {
      if (!op || op.dead) return;
      const r = el.getBoundingClientRect();
      if (!op.ghost) {
        op.ghost = make("div", "nk-dock-ghost", titleOf(op.id));
        op.target = make("div", "nk-dock-target");
        op.target.hidden = true;
        const guide = make("div", "nk-dock-guide");
        for (const z of ["top", "left", "center", "right", "bottom"]) { const i = make("i"); i.dataset.at = z; guide.append(i); }
        op.target.append(make("i", "nk-dock-zone"), guide);
        el.append(op.target, op.ghost);
        op.tab.classList.add("is-lifted");
        el.classList.add("is-lifting");
      }
      op.ghost.style.transform = `translate(${e.clientX - r.left + 8}px, ${e.clientY - r.top + 8}px)`;
      const hit = hitZone(e.clientX, e.clientY);
      op.hit = hit;
      op.target.hidden = !hit;
      if (hit) {
        const g = hit.g.getBoundingClientRect(), sb = hit.g.querySelector(".nk-dock-strip").getBoundingClientRect().bottom;
        Object.assign(op.target.style, { left: `${g.left - r.left}px`, top: `${sb - r.top}px`, width: `${g.width}px`, height: `${g.bottom - sb}px` });
        op.target.dataset.zone = hit.zone;
        op.target.classList.toggle("is-strip", !!hit.strip);
      }
    },
    end: () => {
      const o = op, dead = o?.dead;
      if (!o) return;
      cancelLift();
      op = null;
      // pointer capture sends a plain click to the dock, not the tab: choose it here
      if (!o.ghost) { if (o.tab.getAttribute("aria-selected") !== "true") activate(o.tab); return; }
      if (!dead && o.hit && transfer(o.id, o.hit.leaf, o.hit.zone, o.hit.index)) { render(); changed(); }
    },
  });
  const checkWidth = () => {
    const w = el.clientWidth;
    if (el.dataset.layout !== seen) apply(json(el.dataset.layout, null));
    if (!w) return;
    const narrow = w < NARROW_REM * remPx();
    if (narrow !== flat) { flat = narrow; el.classList.toggle("is-flat", flat); render(); }
  };
  const load = () => {
    if (storeKey) { try { const t = json(localStorage.getItem(storeKey), null); if (t) return t; } catch {} }
    return json(el.dataset.layout, null);
  };
  const apply = (t) => { seen = el.dataset.layout; tree = normal(t); render(); };
  el.nkLayout = () => json(JSON.stringify(tree), null);
  el.nkSet = (t) => { tree = normal(t); render(); save(); };
  flat = el.clientWidth > 0 && el.clientWidth < NARROW_REM * remPx();
  el.classList.toggle("is-flat", flat);
  apply(load());
  watch(el, checkWidth, ["data-layout"]);
}

register(".nk-colour-field", enhanceColourField);
register(".nk-vec", enhanceVec);
register(".nk-prop", enhanceProp);
register(".nk-inspector", enhanceInspector);
register(".nk-curve", enhanceCurve);
register(".nk-gradient", enhanceGradient);
register(".nk-tracks", enhanceTracks);
register(".nk-dock", enhanceDock);
