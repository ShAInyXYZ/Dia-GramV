// NeuronKit — the few behaviours CSS cannot do, in plain JavaScript.
//
//   <script type="module">
//     import { init } from "./js/neuronkit.js";
//     init();            // enhances everything under document, and anything added later
//   </script>
//
// Every behaviour is opt-in by class name, keeps native semantics, and
// announces changes as bubbling DOM events (nk:change, nk:confirm), so any
// framework — or none — can listen. Nothing here styles; the CSS does.
//
// Value controls (select, knob, wheel, angle, scrub, combobox, colour) also
// take a value from code: el.nkSet(value) moves them without an nk:change.
// enhance(node) enhances one subtree without the page-wide observer (for
// framework components that mount and unmount their own nodes).

import { unit as fmtUnit, clock as fmtClock, num as fmtNum, percent as fmtPercent, fraction as fmtFraction, plural, bytes, UNKNOWN } from "./format.js";

import { headsTo } from "./menu-aim.js";
import { tabWheelScroll } from "./tab-scroll.js";
export { tabWheelScroll };

const HOVER_SWITCH_MS = 180; // a tab switches after this much hover (no click needed)
const ARM_MS = 4000;         // a two-step action stays armed this long
const TOAST_MS = 5000;
const COPIED_MS = 1500;       // a copy button says so this long
const LONG_PRESS_MS = 500;   // a finger held this long reads a tooltip or opens a context menu

const make = (tag, className, text) => {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text != null) el.textContent = text;
  return el;
};
const svg = (tag, attrs = {}) => {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
};
const emit = (el, name, detail) => el.dispatchEvent(new CustomEvent(name, { bubbles: true, detail }));
const emitCancelable = (el, name, detail) => el.dispatchEvent(new CustomEvent(name, { bubbles: true, cancelable: true, detail }));
const once = (el, key) => (el.dataset[key] ? false : (el.dataset[key] = "1"));
const json = (text, fallback) => { try { return JSON.parse(text); } catch { return fallback; } };
const disabled = (el) => el.disabled === true || el.getAttribute("aria-disabled") === "true";
const isRtl = (el) => getComputedStyle(el).direction === "rtl";
// The kit writes its sizes in rem, and a custom property reads back as written.
const remPx = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
const cssPx = (el, name) => {
  const v = getComputedStyle(el).getPropertyValue(name).trim(), n = parseFloat(v);
  return !Number.isFinite(n) ? 0 : v.endsWith("rem") ? n * remPx() : n;
};
const pathIcon = (d, cls) => { const s = svg("svg", { viewBox: "0 0 16 16", class: cls, "aria-hidden": "true" }); s.append(svg("path", { d })); return s; };

// Arrow keys over a row or column of n items: the index to move to from i,
// or null when the key isn't one of ours. Home/End jump; RTL flips the row.
function arrowIndex(e, i, n, { axis = "both", rtl = false, loop = true } = {}) {
  if (!n) return null;
  const x = axis !== "y", y = axis !== "x";
  const fwd = (x && e.key === (rtl ? "ArrowLeft" : "ArrowRight")) || (y && e.key === "ArrowDown");
  const back = (x && e.key === (rtl ? "ArrowRight" : "ArrowLeft")) || (y && e.key === "ArrowUp");
  let j = e.key === "Home" ? 0 : e.key === "End" ? n - 1 : fwd ? i + 1 : back ? i - 1 : null;
  if (j == null) return null;
  if (i < 0 && (fwd || back)) j = fwd ? 0 : n - 1;
  return loop ? (j + n) % n : Math.max(0, Math.min(n - 1, j));
}

// Pointer drag with capture — the one implementation every turning, sliding
// and scrubbing control shares. start(e) may return false to refuse; move
// gets the travel since the press; with a threshold, nothing moves until the
// pointer has travelled that far, and the click that ends such a drag is
// swallowed (so dragging a knob doesn't also open its menu).
function drag(el, { start, move, end, threshold = 0, cls = "is-turning", handle = el }) {
  let s = null;
  const swallow = (e) => { e.stopImmediatePropagation(); e.preventDefault(); };
  handle.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || disabled(el) || start?.(e) === false) return;
    s = { x: e.clientX, y: e.clientY, id: e.pointerId, live: !threshold };
    handle.setPointerCapture(e.pointerId);
    if (s.live) el.classList.add(cls);
  });
  handle.addEventListener("pointermove", (e) => {
    if (!s || e.pointerId !== s.id) return;
    const dx = e.clientX - s.x, dy = e.clientY - s.y;
    if (!s.live) { if (Math.hypot(dx, dy) < threshold) return; s.live = true; el.classList.add(cls); }
    move(e, dx, dy);
  });
  const stop = (e) => {
    if (!s || e.pointerId !== s.id) return;
    const moved = s.live && threshold > 0;
    s = null;
    el.classList.remove(cls);
    end?.(e, moved);
    if (moved) { handle.addEventListener("click", swallow, { capture: true, once: true }); setTimeout(() => handle.removeEventListener("click", swallow, true)); }
  };
  handle.addEventListener("pointerup", stop);
  handle.addEventListener("pointercancel", stop);
  handle.addEventListener("lostpointercapture", stop);
}

// Every open anchored popover follows its anchor through scrolls and
// resizes — one listener of each for the whole page, however many menus.
const anchored = new Map();
let following = false;
function follow(pop, anchor) {
  pop.addEventListener("toggle", (e) => {
    if (e.newState === "open") { anchored.set(pop, anchor); requestAnimationFrame(() => place(pop, anchor)); }
    else anchored.delete(pop);
  });
  if (following) return;
  following = true;
  const again = (e) => {
    for (const [p, a] of anchored) {
      if (!a.isConnected) anchored.delete(p);
      else if (!(e?.target instanceof Node && p.contains(e.target))) place(p, a);   // scrolling inside the menu itself moves nothing
    }
  };
  addEventListener("resize", again);
  document.addEventListener("scroll", again, { capture: true, passive: true });
}

// Place a popover beside its anchor, flipping above when there is no room.
function place(panel, anchor, preferTop = false) {
  const r = anchor.getBoundingClientRect();
  const below = innerHeight - r.bottom - 16, above = r.top - 16;
  const need = Math.min(panel.scrollHeight, 180);
  const top = preferTop ? above >= need : below < need && above > below;
  panel.style.setProperty("--nk-available-height", `${Math.max(40, Math.min(320, top ? above : below))}px`);
  panel.style.setProperty("--nk-anchor-width", `${r.width}px`);
  const b = panel.getBoundingClientRect();
  const left = isRtl(anchor) ? r.right - b.width : r.left;
  panel.style.left = `${Math.max(8, Math.min(left, innerWidth - b.width - 8))}px`;
  panel.style.top = `${Math.max(8, top ? r.top - b.height - 6 : r.bottom + 6)}px`;
}

/* ---- Select: a native <select class="nk-select"> becomes the kit's menu.
   The <select> stays the source of truth (forms, value, change events). ---- */
const CHEVRON = "M4 6l4 4 4-4";
const CHECK = "M3.5 8.5l3 3 6-7";
let selectId = 0;
// Auto popovers light-dismiss before click. A second press on their trigger
// should finish closing them, not reopen them during the same gesture.
function wirePopup(trigger, menu, open, close) {
  let wasOpen = false;
  trigger.addEventListener("pointerdown", () => { wasOpen = menu.matches(":popover-open"); });
  trigger.addEventListener("pointercancel", () => { wasOpen = false; });
  trigger.addEventListener("click", (e) => {
    const dismiss = (e.detail > 0 && wasOpen) || menu.matches(":popover-open");
    wasOpen = false;
    if (disabled(trigger) || trigger.hidden) return;
    if (dismiss) close();
    else open();
  });
}
// What both selects share: the trigger, the menu and its name, the labels moved
// over; wire(open, close) connects the trigger once those exist.
function selectShell(select) {
  if (!select.id) select.id = `nk-select-${++selectId}`;
  const trigger = make("button", "nk-sel-trigger");
  trigger.type = "button";
  trigger.id = `${select.id}-trigger`;
  trigger.setAttribute("aria-haspopup", "listbox");
  trigger.setAttribute("aria-expanded", "false");
  const menu = make("div", "nk-sel-menu");
  menu.id = `${select.id}-menu`;
  menu.popover = "auto";
  menu.setAttribute("role", "listbox");
  const labels = [...select.labels];
  const labelName = labels.map((label) => {
    const copy = label.cloneNode(true);
    copy.querySelectorAll("select").forEach((el) => el.remove());
    return copy.textContent.trim();
  }).join(" ");
  const name = () => {
    const referenced = (select.getAttribute("aria-labelledby") || "").split(/\s+/)
      .map((id) => document.getElementById(id)?.textContent.trim()).filter(Boolean).join(" ");
    return referenced || select.getAttribute("aria-label") || labelName || "Choose an option";
  };
  trigger.setAttribute("aria-controls", menu.id);
  labels.forEach((label) => { label.htmlFor = trigger.id; });
  select.classList.add("nk-select-source");
  select.tabIndex = -1;
  select.setAttribute("aria-hidden", "true");
  select.after(trigger, menu);
  const wire = (open, close) => {
    wirePopup(trigger, menu, open, close);
    trigger.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); open(e.key === "ArrowUp"); }
    });
    menu.addEventListener("toggle", (e) => {
      const on = e.newState === "open";
      trigger.setAttribute("aria-expanded", String(on));
      trigger.dataset.state = on ? "open" : "closed";
    });
  };
  return { trigger, menu, name, wire };
}
// A select's options as menu items, optgroups as labelled groups; each(item, option)
// finishes one.
function selectItems(select, target, idBase, each) {
  let groupId = 0;
  const append = (source, target, groupDisabled = false) => {
    for (const option of source.children) {
      if (option.tagName === "OPTGROUP") {
        const group = make("div", "nk-sel-group");
        const heading = make("div", "nk-sel-group-label", option.label);
        heading.id = `${idBase}-group-${++groupId}`;
        group.setAttribute("role", "group");
        group.setAttribute("aria-labelledby", heading.id);
        if (groupDisabled || option.disabled) group.setAttribute("aria-disabled", "true");
        group.append(heading);
        append(option, group, groupDisabled || option.disabled);
        target.append(group);
        continue;
      }
      if (option.tagName !== "OPTION") continue;
      const item = make("button", "nk-sel-item");
      item.type = "button";
      item.tabIndex = -1;
      item.setAttribute("role", "option");
      item.dataset.value = option.value;
      item.disabled = groupDisabled || option.disabled;
      if (item.disabled) item.setAttribute("aria-disabled", "true");
      const label = make("span", "nk-sel-item-label", option.label);
      if (option.dataset.desc) {
        // <option data-desc="..."> adds a second line under the label
        item.classList.add("is-two-line");
        const text = make("span", "nk-sel-item-text");
        text.append(label, make("span", "nk-sel-item-desc", option.dataset.desc));
        item.append(text, pathIcon(CHECK, "nk-sel-check"));
      } else item.append(label, pathIcon(CHECK, "nk-sel-check"));
      each(item, option);
      target.append(item);
    }
  };
  append(select, target);
}
function enhanceSelect(select) {
  if (!once(select, "nkSelect")) return;
  const { trigger, menu, name, wire } = selectShell(select);

  let query = "", queryTimer;
  const options = new Map(); // rendered option → native option; values need not be unique
  const enabledItems = () => [...options.keys()].filter((item) => !item.disabled);
  const isOpen = () => menu.matches(":popover-open");
  const close = (focus = false) => { if (isOpen()) menu.hidePopover(); if (focus) trigger.focus(); };
  const sync = () => {
    trigger.disabled = select.disabled;
    const option = select.selectedOptions[0];
    const value = make("span", "nk-sel-value", option?.label ?? select.dataset.placeholder ?? "Choose…");
    if (!option) value.classList.add("is-placeholder");
    trigger.replaceChildren(value, pathIcon(CHEVRON, "nk-sel-chev"));
    menu.setAttribute("aria-label", name());
    trigger.setAttribute("aria-label", `${name()}: ${value.textContent}`);
    for (const [item, option] of options) {
      const on = option.selected;
      item.setAttribute("aria-selected", String(on));
      item.toggleAttribute("data-selected", on);
    }
    if (select.disabled) close();
  };
  const render = () => {
    menu.replaceChildren();
    options.clear();
    selectItems(select, menu, menu.id, (item, option) => {
      options.set(item, option);
      item.addEventListener("focus", () => item.setAttribute("data-highlighted", ""));
      item.addEventListener("blur", () => item.removeAttribute("data-highlighted"));
      item.addEventListener("pointerenter", () => item.focus({ preventScroll: true }));
      item.addEventListener("click", () => {
        select.selectedIndex = option.index;
        select.dispatchEvent(new Event("input", { bubbles: true }));
        select.dispatchEvent(new Event("change", { bubbles: true }));
        close(true);
      });
    });
  };
  const open = (last = false) => {
    if (select.disabled) return;
    query = "";
    render();
    sync();
    menu.showPopover();
    place(menu, trigger);
    const enabled = enabledItems();
    (last ? enabled.at(-1) : enabled.find((item) => options.get(item).selected) || enabled[0])?.focus({ preventScroll: true });
  };
  wire(open, () => close());
  menu.addEventListener("keydown", (e) => {
    const items = enabledItems();
    const i = items.indexOf(document.activeElement);
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(true); }
    else if (e.key === "Tab") close(true);
    else if (arrowIndex(e, i, items.length, { axis: "y" }) != null) {
      e.preventDefault();
      items[arrowIndex(e, i, items.length, { axis: "y" })]?.focus();
    } else if (e.key.length === 1 && e.key !== " " && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      clearTimeout(queryTimer);
      query += e.key.toLowerCase();
      items.find((el) => el.textContent.toLowerCase().startsWith(query))?.focus();
      queryTimer = setTimeout(() => (query = ""), 600);
    }
  });
  select.addEventListener("change", sync);
  select.nkSet = (v) => { select.value = String(v); sync(); };   // set from code without a change event
  // options changed while the menu is open: rebuild it, keeping the focused one
  new MutationObserver(() => {
    if (!isOpen()) { sync(); return; }
    const focused = options.get(document.activeElement);
    render();
    sync();
    if (focused && isOpen()) {
      const enabled = enabledItems();
      (enabled.find((item) => options.get(item) === focused)
        || enabled.find((item) => options.get(item).value === focused.value)
        || enabled.find((item) => options.get(item).selected)
        || enabled[0] || trigger).focus({ preventScroll: true });
    }
  }).observe(select, { attributes: true, childList: true, subtree: true, characterData: true });
  follow(menu, trigger);
  sync();
}

/* ---- Multi-select: <select class="nk-select" multiple data-placeholder="Any rig">.
   The native select stays the source of truth. The trigger prints two names then
   "+3"; the menu stays open while choosing, each item has a checkbox, a filter field
   appears over 8 options and a Clear row sits at the foot. nk:change carries an
   array of values; nkSet takes one. ---- */
const MULTI_FILTER_OVER = 8;
function enhanceMultiSelect(select) {
  if (!once(select, "nkSelect")) return;
  const { trigger, menu, name, wire } = selectShell(select);
  menu.classList.add("is-multi");
  menu.removeAttribute("role");
  const list = make("div", "nk-sel-list");
  list.setAttribute("role", "listbox");
  list.setAttribute("aria-multiselectable", "true");
  const filter = make("input");
  filter.type = "search";
  filter.placeholder = "Filter";
  filter.setAttribute("aria-label", "Filter options");
  const filterBox = make("label", "nk-input is-small nk-sel-filter");
  filterBox.append(icon("search"), filter);
  const none = make("div", "nk-sel-none");
  const clearCount = make("span", "nk-sel-clear-count");
  const clear = make("button", "nk-sel-item nk-sel-clear");
  clear.type = "button";
  clear.tabIndex = -1;
  clear.append(make("span", "nk-sel-item-label", "Clear"), clearCount);
  menu.append(filterBox, list, none, clear);

  const options = new Map();
  const isOpen = () => menu.matches(":popover-open");
  const close = (focus = false) => { if (isOpen()) menu.hidePopover(); if (focus) trigger.focus(); };
  const values = () => [...select.selectedOptions].map((o) => o.value);
  const announce = () => {
    select.dispatchEvent(new Event("input", { bubbles: true }));
    select.dispatchEvent(new Event("change", { bubbles: true }));
    emit(select, "nk:change", { value: values() });
  };
  const sync = () => {
    trigger.disabled = select.disabled;
    const chosen = [...select.selectedOptions].map((o) => o.label), more = chosen.length - 2;
    const value = make("span", "nk-sel-value", chosen.slice(0, 2).join(", ") || (select.dataset.placeholder ?? "Choose…"));
    if (!chosen.length) value.classList.add("is-placeholder");
    trigger.replaceChildren(value);
    if (more > 0) trigger.append(make("span", "nk-sel-more", `+${more}`));
    trigger.append(pathIcon(CHEVRON, "nk-sel-chev"));
    list.setAttribute("aria-label", name());
    trigger.setAttribute("aria-label", `${name()}: ${chosen.join(", ") || "none"}`);
    for (const [item, option] of options) {
      item.setAttribute("aria-selected", String(option.selected));
      item.toggleAttribute("data-selected", option.selected);
    }
    clear.disabled = !chosen.length;
    clearCount.textContent = fmtFraction(chosen.length, select.options.length);
    if (select.disabled) close();
  };
  const visibleItems = () => [...options.keys()].filter((item) => !item.hidden && !item.disabled);
  const applyFilter = () => {
    const q = filter.value.trim().toLowerCase();
    for (const item of options.keys()) item.hidden = !!q && !item.textContent.toLowerCase().includes(q);
    for (const group of list.querySelectorAll(".nk-sel-group")) group.hidden = !group.querySelector(".nk-sel-item:not([hidden])");
    none.textContent = q && !visibleItems().length ? `Nothing matches “${filter.value.trim()}”` : "";
    none.hidden = !none.textContent;
    if (isOpen()) place(menu, trigger);
  };
  const render = () => {
    options.clear();
    list.replaceChildren();
    selectItems(select, list, menu.id, (item, option) => {
      options.set(item, option);
      const box = make("span", "nk-sel-box");
      box.append(item.querySelector(".nk-sel-check"));
      item.prepend(box);
      item.addEventListener("focus", () => item.setAttribute("data-highlighted", ""));
      item.addEventListener("blur", () => item.removeAttribute("data-highlighted"));
      item.addEventListener("click", () => { option.selected = !option.selected; announce(); });
    });
    filterBox.hidden = select.options.length <= MULTI_FILTER_OVER;
    applyFilter();
  };
  const open = (last = false) => {
    if (select.disabled) return;
    filter.value = "";
    render();
    sync();
    menu.showPopover();
    place(menu, trigger);
    const items = visibleItems();
    (filterBox.hidden ? (last ? items.at(-1) : items.find((i) => options.get(i).selected) || items[0]) : filter)?.focus({ preventScroll: true });
  };
  wire(open, () => close());
  clear.addEventListener("click", () => {
    for (const o of select.options) o.selected = false;
    announce();
    (filterBox.hidden ? visibleItems()[0] : filter)?.focus();
  });
  filter.addEventListener("input", applyFilter);
  let query = "", queryTimer;
  menu.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); return close(true); }
    if (e.key === "Tab") return close(true);
    const rows = [...visibleItems(), ...(clear.disabled ? [] : [clear])];
    if (e.target === filter) {
      if (e.key === "ArrowDown") { e.preventDefault(); rows[0]?.focus(); }
      else if (e.key === "Enter") { e.preventDefault(); visibleItems()[0]?.click(); }
      return;
    }
    const i = rows.indexOf(e.target), j = arrowIndex(e, i, rows.length, { axis: "y", loop: filterBox.hidden });
    if (j != null) {
      e.preventDefault();
      if (e.key === "ArrowUp" && i === 0 && !filterBox.hidden) filter.focus(); else rows[j]?.focus();
    } else if (e.key.length === 1 && e.key !== " " && !e.ctrlKey && !e.metaKey) {
      if (!filterBox.hidden) return filter.focus();   // the keystroke lands in the filter
      e.preventDefault();
      clearTimeout(queryTimer);
      query += e.key.toLowerCase();
      rows.find((el) => el.textContent.toLowerCase().startsWith(query))?.focus();
      queryTimer = setTimeout(() => (query = ""), 600);
    }
  });
  select.addEventListener("change", sync);
  select.nkSet = (v) => {
    const on = new Set((Array.isArray(v) ? v : v == null ? [] : [v]).map(String));
    for (const o of select.options) o.selected = on.has(o.value);
    sync();
  };
  new MutationObserver(() => {
    if (!isOpen()) return sync();
    const at = options.get(document.activeElement);
    render();
    sync();
    if (at) [...options].find(([, o]) => o === at)?.[0].focus({ preventScroll: true });
  }).observe(select, { attributes: true, childList: true, subtree: true, characterData: true });
  follow(menu, trigger);
  sync();
}

/* ---- Tooltip: any [data-tooltip] (or [title], migrated) gets the shared
   popover after 400 ms of hover, 100 ms on keyboard focus. It is a small
   machined face with one fact on it:
     data-tooltip="Mode — drag to switch, click for the menu"
                    └ label ┘   └ hint, in dim ink ┘     (split at " — " or a newline)
     data-tooltip-key="Ctrl K"       the shortcut, as keycaps
     data-tooltip-side="right"       top (default) · bottom · left · right; it flips when
                                     there is no room, and data-side (a dial's) counts too
   A path or an id (starts with / ~ or a drive, or has no spaces) is set in mono and
   breaks anywhere, so a long one wraps inside the tip instead of running off the screen.
   On a wide target (a list row) it stands over the pointer, not the middle of the row. ---- */
const TIP_GAP = 8, TIP_EDGE = 8;
const OPPOSITE = { top: "bottom", bottom: "top", left: "right", right: "left" };
const looksLikeValue = (t) => /^(~|\/|[A-Za-z]:[\\/])/.test(t) || (!/\s/.test(t) && /[\/\\_.:-]/.test(t) && t.length > 18);
function tipSide(el) {
  const side = el.dataset.tooltipSide || el.dataset.side;
  return OPPOSITE[side] ? side : "top";
}
function fillTip(tip, el) {
  const raw = el.dataset.tooltip;
  const cut = raw.search(/\n| — /);
  const label = cut < 0 ? raw : raw.slice(0, cut);
  const hint = cut < 0 ? "" : raw.slice(cut).replace(/^\n| — /, "").trim();
  const text = make("span", "nk-tooltip-text");
  const main = make("span", "nk-tooltip-label", label.trim());
  if (looksLikeValue(label.trim())) main.classList.add("is-mono");
  text.append(main);
  if (hint) text.append(make("span", "nk-tooltip-hint", hint));
  tip.replaceChildren(text);
  const keys = (el.dataset.tooltipKey || "").split(/\s+|\+/).filter(Boolean);
  if (keys.length) {
    const group = make("span", "nk-tooltip-keys");
    for (const k of keys) group.append(make("kbd", "nk-kbd", k));
    tip.append(group);
  }
}
function placeTip(tip, el, pointerX) {
  const r = el.getBoundingClientRect(), b = tip.getBoundingClientRect();
  const room = { top: r.top, bottom: innerHeight - r.bottom, left: r.left, right: innerWidth - r.right };
  const need = { top: b.height, bottom: b.height, left: b.width, right: b.width };
  let side = tipSide(el);
  if (room[side] < need[side] + TIP_GAP + TIP_EDGE && room[OPPOSITE[side]] > room[side]) side = OPPOSITE[side];
  const clamp = (v, size, max) => Math.max(TIP_EDGE, Math.min(v, max - size - TIP_EDGE));
  let x, y;
  if (side === "top" || side === "bottom") {
    // over the pointer on a target wider than the tip could sensibly point at
    const centre = r.width > 240 && pointerX != null ? Math.max(r.left, Math.min(pointerX, r.right)) : r.left + r.width / 2;
    x = centre - b.width / 2;
    y = side === "top" ? r.top - b.height - TIP_GAP : r.bottom + TIP_GAP;
  } else {
    y = r.top + r.height / 2 - b.height / 2;
    x = side === "left" ? r.left - b.width - TIP_GAP : r.right + TIP_GAP;
  }
  tip.dataset.side = side;
  tip.style.left = `${Math.round(clamp(x, b.width, innerWidth))}px`;
  tip.style.top = `${Math.round(clamp(y, b.height, innerHeight))}px`;
  return r;
}
function installTooltips() {
  if (document.getElementById("nk-tooltip")) return;
  const tip = make("div", "nk-tooltip");
  tip.id = "nk-tooltip";
  tip.setAttribute("role", "tooltip");
  tip.popover = "manual";
  document.body.append(tip);
  let target = null, pending = null, anchor, timer, pointerX = null;
  const describe = (el, on) => {
    const ids = new Set((el.getAttribute("aria-describedby") || "").split(" ").filter(Boolean));
    on ? ids.add(tip.id) : ids.delete(tip.id);
    ids.size ? el.setAttribute("aria-describedby", [...ids].join(" ")) : el.removeAttribute("aria-describedby");
  };
  const hide = () => {
    clearTimeout(timer);
    tipChanges.disconnect();
    tipSize.disconnect();
    if (tip.matches(":popover-open")) tip.hidePopover();
    if (target) describe(target, false);
    target = pending = null;
  };
  const visible = el => el?.isConnected && el.dataset.tooltip && !el.matches(":disabled") && el.getClientRects().length;
  // A trigger can leave the layout without receiving pointerout or blur.
  const tipSize = new ResizeObserver(() => {
    if (!visible(target)) return hide();
    anchor = placeTip(tip, target, pointerX);
  });
  // A keyboard toggle can keep focus as its action changes (Mute → Unmute).
  const tipChanges = new MutationObserver(() => {
    if (!visible(target)) return hide();
    fillTip(tip, target);
    anchor = placeTip(tip, target, pointerX);
  });
  const show = (el, delay, x = null) => {
    hide();
    if (!el?.dataset.tooltip || el.matches(":disabled")) return;
    pending = el;
    anchor = el.getBoundingClientRect();
    pointerX = x;
    timer = setTimeout(() => {
      pending = null;
      if (!visible(el) || !tip.isConnected) return;
      target = el;
      tipSize.observe(el);
      tipChanges.observe(el, { attributes: true, attributeFilter: ["data-tooltip", "data-tooltip-key", "data-tooltip-side", "disabled", "hidden"] });
      fillTip(tip, el);
      describe(el, true);
      tip.showPopover();
      anchor = placeTip(tip, el, pointerX);
    }, delay);
  };
  document.addEventListener("pointerover", (e) => {
    if (e.pointerType !== "mouse") return;
    const el = e.target.closest("[data-tooltip]");
    if (el && !el.contains(e.relatedTarget)) show(el, 400, e.clientX);
  });
  document.addEventListener("pointerout", (e) => {
    if (e.pointerType !== "mouse") return;   // a lifted finger leaves too; its tooltip stays until the next touch
    const el = e.target.closest("[data-tooltip]");
    if (el && !el.contains(e.relatedTarget)) hide();
  });
  // A finger has no hover: a long press reads the tooltip, and that press
  // then does nothing else. A tap focuses without one popping up after it.
  let press = null, lastTouch = 0;
  document.addEventListener("pointerdown", (e) => {
    clearTimeout(press?.timer);
    press = null;
    if (e.pointerType === "mouse") return;
    lastTouch = Date.now();
    const el = e.target.closest("[data-tooltip]");
    if (!el || el.closest("[data-context-menu]")) return;   // a context menu owns the long press there
    press = { x: e.clientX, y: e.clientY, shown: false };
    press.timer = setTimeout(() => { press.shown = true; show(el, 0, press.x); }, LONG_PRESS_MS);
  });
  document.addEventListener("pointermove", (e) => {
    if (press && !press.shown && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 8) { clearTimeout(press.timer); press = null; }
  });
  for (const type of ["pointerup", "pointercancel"]) document.addEventListener(type, () => { if (press && !press.shown) { clearTimeout(press.timer); press = null; } });
  document.addEventListener("click", (e) => { if (press?.shown) { e.preventDefault(); e.stopPropagation(); press = null; } }, true);
  document.addEventListener("contextmenu", (e) => { if (press) e.preventDefault(); }, true);
  document.addEventListener("focusin", (e) => { if (Date.now() - lastTouch > 800) show(e.target.closest?.("[data-tooltip]"), 100); });
  document.addEventListener("focusout", hide);
  document.addEventListener("nk:tip", (e) => show(e.target, 0));   // a part changed its tooltip and it should be read now
  document.addEventListener("pointerdown", hide, true);
  document.addEventListener("keydown", (e) => e.key === "Escape" && hide(), true);
  // Scroll anchoring or a different pane can scroll without moving the trigger.
  document.addEventListener("scroll", () => {
    const el = target || pending;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.left !== anchor.left || rect.top !== anchor.top) hide();
  }, true);
}
function migrateTitles(root) {
  for (const el of [root, ...root.querySelectorAll("[title]")]) {
    // an iframe's title is its accessible name, not a tip: moving it would show the name over the page inside it
    if (el.hasAttribute?.("title") && !el.closest("svg") && el.tagName !== "IFRAME") {
      el.dataset.tooltip = el.getAttribute("title");
      el.removeAttribute("title");
    }
  }
}

/* ---- Two-step action: <button class="nk-pill-button" data-confirm="stop?">.
   The first click arms it (label becomes the confirm text), a second click
   within 4 s fires nk:confirm. The pill's width never changes: both labels
   share one grid cell. ---- */
function enhancePill(btn) {
  if (!once(btn, "nkPill")) return;
  const label = btn.textContent.trim();
  const confirm = btn.dataset.confirm;
  btn.replaceChildren(make("span", "nk-pill-button-text shown", label));
  if (confirm) btn.append(make("span", "nk-pill-button-text", confirm));
  if (btn.dataset.danger != null) btn.classList.add("is-danger");
  let timer;
  const [rest, armed] = btn.children;
  const disarm = () => { clearTimeout(timer); btn.classList.remove("is-armed"); rest.classList.add("shown"); armed?.classList.remove("shown"); };
  btn.addEventListener("click", () => {
    if (!confirm) return emit(btn, "nk:confirm", { action: btn.dataset.action ?? label });
    if (btn.classList.contains("is-armed")) { disarm(); return emit(btn, "nk:confirm", { action: btn.dataset.action ?? label }); }
    btn.classList.add("is-armed");
    rest.classList.remove("shown");
    armed.classList.add("shown");
    timer = setTimeout(disarm, ARM_MS);
  });
}

/* One tab stop per bank. Re-evaluate availability on every move so a
   disabled option never becomes the destination of an arrow press. */
function bankKeys(bank, keys, state, pick, axis) {
  const available = () => keys.filter(key => !disabled(key) && !key.hidden);
  const syncEntry = () => {
    const live = available();
    const entry = live.find(key => key.getAttribute(state) === "true") ?? live[0];
    for (const key of keys) key.tabIndex = key === entry ? 0 : -1;
  };
  syncEntry();
  new MutationObserver(syncEntry).observe(bank, {
    attributes: true, subtree: true, attributeFilter: ["disabled", "aria-disabled", "hidden"],
  });
  bank.addEventListener("keydown", (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented) return;
    const items = available(), i = items.indexOf(e.target);
    if (i < 0) return;
    const direction = axis ?? (bank.getAttribute("aria-orientation") === "vertical" ? "y" : "x");
    const j = arrowIndex(e, i, items.length, { axis: direction, rtl: isRtl(bank) });
    if (j == null) return;
    e.preventDefault();
    items[j].focus();
    pick(items[j]);
  });
}

/* ---- Segmented tabs: hover a tab for 180 ms or click it. A tab with
   aria-controls shows its panel and hides its siblings'. ---- */
function enhanceSegmented(bank) {
  if (!once(bank, "nkSeg")) return;
  const tabs = [...bank.querySelectorAll(".nk-segmented-btn")];
  let timer;
  const pick = (tab) => {
    clearTimeout(timer);
    // A click can follow a completed hover on the same tab.
    if (disabled(tab) || tab.hidden || tab.getAttribute("aria-selected") === "true") return;
    for (const t of tabs) {
      const on = t === tab;
      t.tabIndex = on ? 0 : -1;
      t.setAttribute("aria-selected", String(on));
      const panel = t.getAttribute("aria-controls") && document.getElementById(t.getAttribute("aria-controls"));
      if (panel) panel.hidden = !on;
    }
    emit(bank, "nk:change", { value: tab.dataset.value ?? tab.textContent.trim() });
  };
  bankKeys(bank, tabs, "aria-selected", pick, "x");
  for (const tab of tabs) {
    tab.addEventListener("click", () => pick(tab));
    tab.addEventListener("pointerenter", (e) => {
      clearTimeout(timer);
      if (e.pointerType === "mouse" && !e.buttons) timer = setTimeout(() => pick(tab), HOVER_SWITCH_MS);
    });
    tab.addEventListener("pointerleave", () => clearTimeout(timer));
  }
}

/* ---- Choice (radio bank) and Switch. ---- */
function enhanceChoice(group) {
  if (!once(group, "nkChoice")) return;
  const btns = [...group.querySelectorAll(".nk-choice-btn")];
  const pick = (btn) => {
    if (disabled(btn) || btn.hidden || btn.getAttribute("aria-checked") === "true") return;
    for (const b of btns) { const on = b === btn; b.setAttribute("aria-checked", String(on)); b.tabIndex = on ? 0 : -1; }
    emit(group, "nk:change", { value: btn.dataset.value ?? btn.textContent.trim() });
  };
  bankKeys(group, btns, "aria-checked", pick, "both");
  for (const btn of btns) btn.addEventListener("click", () => pick(btn));
}
function enhanceSwitch(sw) {
  if (!once(sw, "nkSwitch")) return;
  sw.addEventListener("click", (e) => {
    if (disabled(sw)) { e.preventDefault(); return; }
    const on = sw.getAttribute("aria-checked") !== "true";
    sw.setAttribute("aria-checked", String(on));
    emit(sw, "nk:change", { value: on });
  });
}

/* The check-all input summarizes the enabled options in this fieldset.
   The individual checkboxes keep their native names, values and form behavior. */
function enhanceCheckGroup(group) {
  const master = group.querySelector('input[type="checkbox"][data-check-all]');
  if (!master || !once(group, "nkCheckGroup")) return;
  const options = () => [...group.querySelectorAll('input[type="checkbox"]:not([data-check-all], :disabled)')]
    .filter(c => c.closest(".nk-checkbox-group") === group);
  const sync = (items = options()) => {
    const values = items.filter(c => c.checked).map(c => c.value);
    const n = values.length, total = items.length;
    if (master.disabled !== (total === 0)) master.disabled = total === 0;
    master.checked = total > 0 && n === total;
    master.indeterminate = n > 0 && n < total;
    const count = group.querySelector("[data-check-count]");
    const text = `${n} / ${total}`;
    if (count && count.textContent !== text) count.textContent = text;
    return values;
  };
  group.addEventListener("change", (e) => {
    const items = options();
    if (e.target === master) {
      if (master.matches(":disabled")) return;
      for (const c of items) c.checked = master.checked;
    } else if (!items.includes(e.target)) return;
    emit(group, "nk:change", { value: sync(items) });
  });
  group.nkSet = (values) => {
    const items = options();
    const selected = new Set(Array.isArray(values) ? values.map(String) : []);
    for (const c of items) c.checked = selected.has(c.value);
    sync(items);
  };
  group.nkRefresh = () => sync();
  sync();
  new MutationObserver(group.nkRefresh).observe(group, {
    childList: true, subtree: true, attributes: true, attributeFilter: ["disabled", "checked"],
  });
}

/* ---- Readings: the value a component draws is also the number it prints.
   Leave the printed reading empty and the kit fills it from the value, and
   keeps it in step on every change; write your own words in it and they
   are left alone. Returns true when the text changed. ---- */
function reading(el, text, tone) {
  if (!el || !(el.dataset.nkAuto || !el.textContent.trim())) return false;
  const changed = el.textContent !== text;
  el.textContent = text;
  el.dataset.nkAuto = "1";
  if (tone) el.dataset.tone = tone; else delete el.dataset.tone;
  return changed;
}

/* ---- Segmented level meter: <div class="nk-seg" data-frac="0.62" data-tone="warn">.
   3px segments on a 5px pitch, drawn as crisp integer rects, as many as fit. ---- */
const SEG = 3, PITCH = 5, SEG_H = 10;
// data-value of data-max (+ data-unit) is an amount; data-frac a fraction
function segValue(el) {
  const max = Number(el.dataset.max), amount = Number(el.dataset.value);
  const isAmount = el.dataset.max != null && max > 0 && el.dataset.value != null && Number.isFinite(amount);
  return { isAmount, amount, max, frac: Math.min(1, Math.max(0, isAmount ? amount / max : Number(el.dataset.frac) || 0)) };
}
// a meter's or a limit's number is its value: printed, not typed (even
// before the meter has a size, e.g. in a hidden tab)
function segReading(el) {
  const { isAmount, amount, max, frac } = segValue(el);
  const host = el.closest(".nk-meter, .nk-limit");
  const printed = host && [...host.children].find((c) => c.matches(".nk-meter-value, .nk-limit-pct"));
  if (reading(printed, isAmount ? `${fmtNum(amount)}/${fmtNum(max)}${el.dataset.unit ?? ""}` : fmtPercent(frac), el.dataset.tone)) { const scope = el.closest(".nk-panel-body, .nk-page"); if (scope) alignMeters(scope); }
}
function drawSeg(el) {
  const { frac } = segValue(el);
  const width = Math.floor(el.clientWidth);
  const count = Math.max(0, Math.floor((width + PITCH - SEG) / PITCH));
  const lit = Math.round(frac * count);
  const drawn = Math.max(0, count * PITCH - (PITCH - SEG));
  el.setAttribute("role", "meter");
  el.setAttribute("aria-valuemin", "0");
  el.setAttribute("aria-valuemax", "100");
  el.setAttribute("aria-valuenow", String(Math.round(frac * 100)));
  const s = svg("svg", { width: drawn, height: SEG_H, viewBox: `0 0 ${drawn} ${SEG_H}`, "shape-rendering": "crispEdges", "aria-hidden": "true" });
  for (let i = 0; i < count; i++) s.append(svg("rect", { x: i * PITCH, y: 0, width: SEG, height: SEG_H, class: i < lit ? "on" : "" }));
  el.replaceChildren(s);
  segReading(el);
}

/* Use the same bounded number for the fill, the label and assistive tech.
   Do not turn a missing or blank reading into an apparent zero. */
function progressValue(el) {
  const raw = el.dataset.value, number = Number(raw), limit = Number(el.dataset.max);
  const max = Number.isFinite(limit) && limit > 0 ? limit : 100;
  const ok = !!raw?.trim() && Number.isFinite(number);
  const value = ok ? Math.min(max, Math.max(0, number)) : 0;
  el.setAttribute("role", "progressbar");
  el.setAttribute("aria-valuemin", "0");
  el.setAttribute("aria-valuemax", String(max));
  if (ok) el.setAttribute("aria-valuenow", String(value));
  else {
    el.removeAttribute("aria-valuenow");
    el.removeAttribute("aria-valuetext");
  }
  return { ok, value, fraction: value / max };
}
/* A bar driven solely by the CSS --v variable needs no enhancement. */
function syncProgress(el) {
  const { ok, fraction } = progressValue(el);
  el.classList.toggle("is-indeterminate", !ok);
  if (!ok) { el.style.removeProperty("--v"); return; }
  el.style.setProperty("--v", (fraction * 100).toFixed(2));
  el.setAttribute("aria-valuetext", fmtPercent(fraction));
}
/* ---- Busy dial: .nk-dial data-progress="42" (0–100) draws the arc and
   prints the slot's readout; data-progress="none" still spins. ---- */
function syncDial(el) {
  const p = Number(el.dataset.progress);
  if (el.dataset.progress == null || !Number.isFinite(p)) return;
  el.style.setProperty("--progress", String(p));
  reading(el.closest(".nk-slot")?.querySelector(".nk-readout"), fmtPercent(p / 100));
}
/* ---- Stages: an <li data-progress=".62"> fills its rail and prints the
   percentage at the end of its sub-line (after any words you wrote). ---- */
const stageReadings = new WeakMap();
function syncStages(list) {
  for (const li of list.children) {
    const raw = li.dataset.progress, value = Number(raw);
    const previous = stageReadings.get(li);
    if (!raw?.trim() || !Number.isFinite(value)) {
      if (previous) {
        previous.pct.remove();
        if (previous.wrapper && !previous.wrapper.hasChildNodes()) previous.wrapper.remove();
        li.style.setProperty("--progress", previous.style);
        stageReadings.delete(li);
      }
      continue;
    }
    const style = previous?.style ?? li.style.getPropertyValue("--progress");
    const p = Math.min(1, Math.max(0, value));
    li.style.setProperty("--progress", String(p));
    let sub = [...li.children].find((c) => c.localName === "span");
    const created = !sub;
    if (!sub) { sub = make("span"); li.append(sub); }
    let pct = sub.querySelector(".nk-stages-pct");
    if (!pct) { pct = make("span", "nk-stages-pct"); sub.append(pct); }
    stageReadings.set(li, { style, pct, wrapper: created ? sub : previous?.wrapper });
    pct.textContent = fmtPercent(p);
    pct.toggleAttribute("data-sep", [...sub.childNodes].some((n) => n !== pct && n.textContent.trim()));
  }
}

/* ---- Donut: data-segments='[{"label":"GPU","value":61},…]' data-amount-unit="EUR"
   data-unit="EUR / MO". A monochrome ramp, largest first; the centre is the
   total unless data-center is given. ---- */
const RAMP = ["var(--text)", "var(--muted)", "var(--dim)", "var(--faint)", "var(--line2)"];
function drawDonut(el) {
  const R = 51, C = 2 * Math.PI * R, GAP = 1.5;
  const parts = json(el.dataset.segments, [])
    .filter((s) => s.value > 0)
    .sort((a, b) => b.value - a.value)
    .map((s, i) => ({ ...s, colour: RAMP[Math.min(i, RAMP.length - 1)] }));
  // one source of truth: the values size the arcs, print the amounts
  // (data-amount-unit, via format.js) and, unless data-center says
  // otherwise, the total in the middle. "display" is only a text override.
  const sum = parts.reduce((acc, p) => acc + p.value, 0), total = sum || 1;
  const amountUnit = el.dataset.amountUnit ?? "";
  const chart = make("div", "nk-donut-chart");
  const s = svg("svg", { viewBox: "0 0 112 112", "aria-hidden": "true" });
  let offset = 0;
  for (const p of parts) {
    const length = (p.value / total) * C;
    s.append(svg("circle", { cx: 56, cy: 56, r: R, stroke: p.colour, "stroke-dasharray": `${Math.max(length - GAP, 0.5)} ${C}`, "stroke-dashoffset": -offset }));
    offset += length;
  }
  const center = make("div", "nk-donut-center");
  center.append(make("span", "nk-donut-value", el.dataset.center ?? (parts.length ? fmtNum(sum) : fmtNum(null))));
  if (el.dataset.unit) center.append(make("span", "nk-donut-unit", el.dataset.unit));
  chart.append(s, center);
  const legend = make("div", "nk-donut-legend");
  parts.forEach((p, i) => {
    const row = make("div", `nk-donut-row${i > 1 ? " is-minor" : ""}`);
    const swatch = make("span", "nk-donut-swatch");
    swatch.style.background = p.colour;
    row.append(swatch, make("span", "nk-donut-label", p.label), make("span", "nk-donut-amt", p.display ?? fmtUnit(p.value, amountUnit)));
    legend.append(row);
  });
  el.replaceChildren(chart, legend);
}

/* ---- Bars: data-values="[1.2,0.8,null,…]" (null = not measured),
   data-highlight="14" (the current slot), data-unit="kWh". Bars fill the
   column; 24 values get an hour axis. ---- */
function drawBars(el) {
  const values = json(el.dataset.values, []);
  const GAP = 2, H = 40;
  const width = el.clientWidth;
  if (!width) return;
  const slots = Math.max(24, values.length);
  const now = el.dataset.highlight != null ? Number(el.dataset.highlight) : values.length - 1;
  const bar = Math.max(1, Math.floor((width - (slots - 1) * GAP) / slots));
  const drawn = slots * bar + (slots - 1) * GAP;
  const peak = Math.max(...values.map((v) => v ?? 0), 1);
  const s = svg("svg", { width: drawn, height: H, viewBox: `0 0 ${drawn} ${H}`, "shape-rendering": "crispEdges", role: "img", "aria-label": `${values.length} readings${el.dataset.unit ? ` in ${el.dataset.unit}` : ""}` });
  for (let i = 0; i < slots; i++) {
    const x = i * (bar + GAP), v = values[i];
    if (i > now || v == null) s.append(svg("rect", { class: "future", x, y: H - 1, width: bar, height: 1 }));
    else { const h = Math.max(2, Math.round((v / peak) * H)); s.append(svg("rect", { class: i === now ? "now" : "", x, y: H - h, width: bar, height: h })); }
  }
  const nodes = [s];
  if (slots === 24) {
    const axis = make("div", "nk-bars-axis");
    axis.style.width = `${drawn}px`;
    for (const hour of [0, 6, 12, 18]) { const t = make("span", "", String(hour).padStart(2, "0")); t.style.left = `${hour * (bar + GAP)}px`; axis.append(t); }
    axis.append(make("span", "end", "24"));
    nodes.push(axis);
  }
  el.replaceChildren(...nodes);
}

/* ---- Every meter on a page shares one label column (and every limit its
   own), so bars start on the same x even across sections. ---- */
function alignMeters(scope) {
  const range = document.createRange();
  const widest = (sel) => Math.ceil(Math.max(0, ...[...scope.querySelectorAll(sel)].map((n) => { range.selectNodeContents(n); return range.getBoundingClientRect().width; })));
  const label = widest(".nk-meter-label");
  scope.style.setProperty("--meter-cols", label ? `min(${label}px, 45%) minmax(0, 1fr) ${widest(".nk-meter-value")}px` : "");
  const limit = widest(".nk-limit-label");
  scope.style.setProperty("--limit-cols", limit ? `min(${limit}px, 40%) minmax(0, 1fr) ${widest(".nk-limit-pct")}px ${widest(".nk-limit-resets")}px` : "");
}

/* ---- Chips: a label that would clip spans one more column. ---- */
function fitChips(grid) {
  const cols = Number(getComputedStyle(grid).getPropertyValue("--cols")) || 3;
  for (const chip of grid.querySelectorAll(".nk-chip")) {
    const label = chip.querySelector(".nk-chip-label");
    let span = 1;
    chip.style.gridColumn = "";
    while (label && label.scrollWidth > label.clientWidth + 1 && span < cols) chip.style.gridColumn = `span ${++span}`;
  }
}


/* ---- Level (a recording meter): level(el, [0..1, …]) sets each
   bar's height. data-bars sets how many bars there are (default 36).
   data-demo animates a synthetic signal for catalogues — never a microphone. ---- */
export function level(el, values) {
  const bars = el.children;
  for (let i = 0; i < bars.length; i++) {
    const v = values[Math.floor((i / bars.length) * values.length)] ?? 0;
    bars[i].style.setProperty("--v", String(Math.max(0.08, Math.min(1, v))));
  }
}
function enhanceLevel(el) {
  if (!once(el, "nkLevel")) return;
  const n = Number(el.dataset.bars) || 36;
  el.setAttribute("role", "img");
  if (!el.hasAttribute("aria-label")) el.setAttribute("aria-label", "Input level");
  el.replaceChildren(...Array.from({ length: n }, () => make("i")));
  if (el.dataset.demo == null || matchMedia("(prefers-reduced-motion: reduce)").matches) return level(el, Array(n).fill(0.12));
  let t = 0;
  const step = () => {
    if (!el.isConnected) return;
    t += 0.09;
    const env = 0.35 + 0.65 * Math.abs(Math.sin(t * 0.7));
    level(el, Array.from({ length: n }, (_, i) => env * (0.25 + 0.75 * Math.abs(Math.sin(i * 0.45 + t * 2.1) * Math.cos(i * 0.13 - t)))));
    setTimeout(step, 80);
  };
  step();
}

/* ---- Carousel: a native rail of cards, with an optional counter and
   previous/next controls. Compact strips stop when the last card fits. ---- */
function enhanceCarousel(box) {
  const rail = box.querySelector(".nk-carousel-rail");
  if (!rail || !once(box, "nkCarousel")) return;
  const compact = box.classList.contains("is-compact");
  // A card can have actions and counters of its own.
  const control = selector => [...box.querySelectorAll(selector)].find(el => !rail.contains(el));
  const count = control("[data-count]"), prev = control("[data-prev]"), next = control("[data-next]");
  let stops = [], current = 0, frame = 0, atStart = true;
  const sync = () => {
    const rects = [...rail.children].map(c => c.getBoundingClientRect()).filter(r => r.width);
    const side = isRtl(rail) ? "right" : "left";
    const view = rail.getBoundingClientRect();
    const offset = Math.abs(rail.scrollLeft);
    atStart = offset < 1;
    // Each distinct snap is one step, even with mixed widths and a partial last page.
    stops = rects.map(r => Math.abs(r[side] - rects[0][side]));
    const max = rail.scrollWidth - rail.clientWidth;
    const overflow = rects.length > 1 && (!compact || max > 1);
    if (compact) {
      stops = stops.filter(x => x < max - 1);
      if (overflow) stops.push(max);
      box.classList.toggle("is-overflowing", overflow);
      prev?.setAttribute("aria-disabled", String(atStart));
      next?.setAttribute("aria-disabled", String(offset >= max - 1));
    } else {
      // The looping form needs room to align even the final card at the start.
      const tail = overflow ? view.width - rects.at(-1).width - parseFloat(getComputedStyle(rail).columnGap) : 0;
      rail.classList.toggle("is-looping", tail > 0);
      rail.style.setProperty("--nk-carousel-tail", Math.max(0, tail) + "px");
    }
    if (rail.tabIndex !== (overflow ? 0 : -1)) rail.tabIndex = overflow ? 0 : -1;
    current = 0;
    stops.forEach((x, i) => {
      if (Math.abs(x - offset) < Math.abs(stops[current] - offset)) current = i;
    });
    if (count) {
      const shown = [];
      if (compact) rects.forEach((r, i) => {
        if (r.left >= view.left - 1 && r.right <= view.right + 1) shown.push(i + 1);
      });
      const first = shown[0] ?? (rects.length ? current + 1 : 0);
      const range = shown.length > 1 ? fmtNum(first) + "–" + fmtNum(shown.at(-1)) : fmtNum(first);
      const reading = range + " / " + fmtNum(rects.length);
      if (count.textContent !== reading) count.textContent = reading;
    }
  };
  const go = i => {
    if (!stops.length) return;
    current = compact ? Math.max(0, Math.min(i, stops.length - 1)) : (i + stops.length) % stops.length;
    const left = stops[current] * (isRtl(rail) ? -1 : 1);
    rail.scrollTo({ left, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  };
  prev?.addEventListener("click", () => { if (!disabled(prev)) go(current - 1); });
  next?.addEventListener("click", () => { if (!disabled(next)) go(current + 1); });
  rail.addEventListener("keydown", e => {
    if (e.target !== rail || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    const i = arrowIndex(e, current, stops.length, { axis: "x", rtl: isRtl(rail), loop: !compact });
    if (i != null) { e.preventDefault(); go(i); }
  });
  // Disable snapping for wheel ticks and mixed-axis pans. Touch and purely
  // horizontal gestures still use the native snap list.
  rail.addEventListener("wheel", e => {
    if (!e.defaultPrevented && !e.ctrlKey && !e.metaKey) rail.classList.toggle("is-panning", !!e.deltaY);
  }, { passive: true });
  rail.addEventListener("pointerdown", e => {
    if (e.pointerType === "touch") rail.classList.remove("is-panning");
  });
  tabWheelScroll(rail, { contain: true });
  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(() => { frame = 0; sync(); });
  };
  rail.addEventListener("scroll", schedule, { passive: true });
  const sizes = new ResizeObserver(schedule);
  const observeCards = () => {
    sizes.disconnect();
    sizes.observe(rail);
    for (const card of rail.children) sizes.observe(card);
    schedule();
  };
  new MutationObserver(records => {
    if (records.some(r => r.target === rail)) observeCards();
    else if (records.some(r => r.attributeName === "hidden" && r.target.parentNode === rail)) schedule();
    else return;
    // Keep the leading edge in view when WebKit re-snaps a changed RTL row.
    if (atStart && isRtl(rail)) {
      rail.classList.add("is-panning");
      rail.scrollLeft = 0;
    }
  }).observe(rail, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] });
  observeCards();
  sync();
}

/* ---- Dot matrix (an LED readout): <span class="nk-matrix" data-text="42.7">.
   5×7 glyphs for digits, A–Z, and . : - % / ---- */
const GLYPHS = {
  "0": "01110100011001110101110011000101110", "1": "00100011000010000100001000010001110", "2": "01110100010000100010001000100011111",
  "3": "01110100010000100110000011000101110", "4": "00010001100101010010111110001000010", "5": "11111100001111000001000011000101110",
  "6": "00110010001000011110100011000101110", "7": "11111000010001000100010000100001000", "8": "01110100011000101110100011000101110",
  "9": "01110100011000101111000010001001100", ".": "00000000000000000000000000110001100", ":": "00000011000110000000011000110000000",
  "-": "00000000000000011111000000000000000", "+": "00000001000010011111001000010000000", "%": "11001110010001000100010001001110011", "/": "00001000010001000100010001000010000",
  " ": "00000000000000000000000000000000000",
  A: "01110100011000111111100011000110001", B: "11110100011000111110100011000111110", C: "01110100011000010000100001000101110",
  D: "11110100011000110001100011000111110", E: "11111100001000011110100001000011111", F: "11111100001000011110100001000010000",
  G: "01110100011000010111100011000101111", H: "10001100011000111111100011000110001", I: "01110001000010000100001000010001110",
  K: "10001100101010011000101001001010001", L: "10000100001000010000100001000011111", M: "10001110111010110101100011000110001",
  N: "10001110011010110011100011000110001", O: "01110100011000110001100011000101110", P: "11110100011000111110100001000010000",
  R: "11110100011000111110101001001010001", S: "01111100001000001110000010000111110", T: "11111001000010000100001000010000100",
  U: "10001100011000110001100011000101110", V: "10001100011000110001100010101000100", W: "10001100011000110101101011010101010",
  X: "10001100010101000100010101000110001", Y: "10001100010101000100001000010000100", Z: "11111000010001000100010001000011111",
};
function drawMatrix(el) {
  const text = (el.dataset.text ?? el.textContent).toUpperCase();
  const r = Number(el.dataset.dot) || 2.2, gap = Number(el.dataset.gap) || 2, step = r * 2 + gap;
  let x = 0;
  const dots = [];
  for (const ch of text) {
    const g = GLYPHS[ch] ?? GLYPHS[" "];
    const narrow = ch === "." || ch === ":";
    const cols = narrow ? 2 : 5, skip = narrow ? 2 : 0;
    for (let row = 0; row < 7; row++) for (let c = 0; c < cols; c++) dots.push({ x: x + c * step + r, y: row * step + r, on: g[row * 5 + c + skip] === "1" });
    x += cols * step + step * 0.6;
  }
  const w = Math.max(0, x - step * 0.6 - gap), h = 7 * step - gap;
  const s = svg("svg", { width: w, height: h, viewBox: `0 0 ${w} ${h}`, role: "img", "aria-label": text });
  for (const d of dots) s.append(svg("circle", { cx: d.x, cy: d.y, r, class: d.on ? "on" : "" }));
  el.replaceChildren(s);
}


/* ---- Dialog: <button data-dialog="id"> opens <dialog id class="nk-dialog">
   modally; [data-dialog-close] closes it; a click on the backdrop closes it.
   The dialog's returnValue carries the value of the button that closed it. ---- */
function enhanceDialogTrigger(btn) {
  if (!once(btn, "nkDialog")) return;
  btn.addEventListener("click", () => {
    if (disabled(btn)) return;
    const dialog = document.getElementById(btn.dataset.dialog);
    if (!dialog?.showModal || dialog.open) return;
    dialog.returnValue = "";
    dialog.showModal();
  });
}
function dismissDialog(d) {
  if (d.requestClose) d.requestClose("");
  else if (d.dispatchEvent(new Event("cancel", { cancelable: true }))) d.close("");
}
// Only the handle owns the pull gesture. Touching a form field or scrolling
// the body of a long sheet must never dismiss it.
function enhanceSheetGrip(grip) {
  const d = grip.parentElement;
  if (!d?.matches("dialog.nk-drawer") || !once(grip, "nkSheetGrip")) return;
  let distance = 0, limit = 0;
  const reset = () => {
    distance = 0;
    d.style.removeProperty("--nk-sheet-y");
  };
  d.addEventListener("close", reset);
  grip.addEventListener("click", (e) => {
    e.preventDefault();
    if (d.open && !disabled(grip)) dismissDialog(d);
  });
  drag(d, {
    handle: grip, threshold: 6, cls: "is-pulling",
    start(e) {
      if (!d.open || !e.isPrimary || disabled(grip)) return false;
      limit = Math.min(96, Math.max(32, d.offsetHeight / 4));
      distance = 0;
    },
    move(e, dx, dy) {
      distance = Math.max(0, dy);
      d.style.setProperty("--nk-sheet-y", distance + "px");
    },
    end(e, moved) {
      const dismiss = moved && e.type === "pointerup" && distance >= limit;
      reset();
      if (dismiss && d.open && !disabled(grip)) dismissDialog(d);
    }
  });
}
function enhanceDialog(d) {
  if (!once(d, "nkDialogSelf")) return;
  // Escape can leave the result from a previous opening intact.
  d.addEventListener("cancel", () => { if (d.open) d.returnValue = ""; });
  d.addEventListener("click", (e) => {
    if (!d.open || e.target.closest("dialog") !== d) return;
    const close = e.target.closest("[data-dialog-close]");
    if (close) {
      e.preventDefault();
      if (!disabled(close)) d.close(close.value || close.dataset.dialogClose || "");
      return;
    }
    const r = d.getBoundingClientRect();
    if (e.target === d && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) dismissDialog(d);
  });
  d.addEventListener("close", () => emit(d, "nk:change", { value: d.returnValue }));
}

/* ---- Menu and popover: <button data-menu="id"> / data-popover="id"
   anchors a [popover] .nk-menu / .nk-popover beside it. data-hover on the
   trigger opens a popover on hover (reading needs no click). Menu items
   emit nk:confirm with their data-action. ---- */
function anchorTo(pop, trigger, anchor = trigger) {
  follow(pop, anchor);
  pop.addEventListener("toggle", (e) => trigger.setAttribute("aria-expanded", String(e.newState === "open")));
}
// Up/Down/Home/End over a menu's items; true when the key was handled.
function menuKeys(menu, e) {
  const items = [...menu.querySelectorAll(".nk-menu-item:not(:disabled, [hidden])")];
  const j = arrowIndex(e, items.indexOf(document.activeElement), items.length, { axis: "y" });
  if (j == null) return false;
  e.preventDefault();
  items[j].focus();
  return true;
}
/* ---- Picker: a button showing one choice, backed by a labelled radio menu.
   .nk-modelpicker is the original quiet form, with data-models as its options. ---- */
const PICKER_FILTER_OVER = 6;
let pickerId = 0;
function enhancePicker(btn) {
  if (!once(btn, "nkPicker")) return;
  const model = btn.classList.contains("nk-modelpicker");
  const part = (key) => "nk-picker-" + key + (model ? " nk-modelpicker-" + key : "");
  const options = () => json(model ? btn.dataset.models : btn.dataset.options, []);
  btn.classList.add("nk-button", "nk-picker");
  if (model) btn.classList.add("is-sm", "is-quiet");
  btn.type = "button";
  btn.setAttribute("aria-haspopup", "menu");
  btn.setAttribute("aria-expanded", "false");
  const name = make("span", part("name"));
  const face = make("span", part("face"));   // the current choice's icon, when it has one
  face.setAttribute("aria-hidden", "true");
  face.hidden = true;
  btn.replaceChildren(face, name, icon("chevron-down"));

  const menu = make("div", "nk-menu " + part("menu")), list = make("div", part("list"));
  menu.popover = "auto";
  list.id = `nk-picker-list-${++pickerId}`;
  list.tabIndex = -1;
  list.setAttribute("role", "menu");
  btn.setAttribute("aria-controls", list.id);
  const field = make("label", "nk-input is-small"), filter = make("input");
  filter.type = "text";
  filter.autocomplete = "off";
  field.append(filter);
  menu.append(field, list);
  btn.after(menu);

  const render = () => {
    const all = options();
    field.hidden = all.length <= PICKER_FILTER_OVER;
    const q = field.hidden ? "" : filter.value.trim().toLowerCase();
    const focused = list.contains(document.activeElement) ? document.activeElement.dataset.value : null;
    list.replaceChildren();
    let group, parent = list;
    for (const o of all) {
      if (q && ![o.name, o.desc, o.meta, o.group].join(" ").toLowerCase().includes(q)) continue;
      if (o.group !== group) {
        group = o.group;
        parent = list;
        if (group) {
          parent = make("div");
          parent.setAttribute("role", "group");
          parent.setAttribute("aria-label", group);
          const title = make("div", "nk-menu-label", group);
          title.setAttribute("aria-hidden", "true");
          parent.append(title);
          list.append(parent);
        }
      }
      const checked = String(o.id) === btn.dataset.value;
      const item = make("button", o.desc ? "nk-menu-item is-two-line" : "nk-menu-item");
      item.type = "button";
      item.disabled = !!o.disabled;
      item.dataset.value = o.id;
      item.setAttribute("role", "menuitemradio");
      item.setAttribute("aria-checked", String(checked));
      const text = make("span", "nk-menu-item-text");
      text.append(make("span", "nk-menu-item-label", o.name));
      if (o.desc) text.append(make("span", "nk-menu-item-desc", o.desc));
      if (o.icon) item.append(icon(o.icon));
      item.append(text);
      if (o.meta) item.append(make("span", part("meta"), o.meta));
      const check = make("span", "nk-menu-item-check");
      if (checked) check.append(icon("check"));
      item.append(check);
      parent.append(item);
    }
    if (!list.childElementCount) {
      const empty = make("div", "nk-menu-foot", all.length ? "No matches" : model ? "No models" : "No choices");
      empty.setAttribute("role", "status");
      list.append(empty);
    }
    if (focused != null) {
      const item = [...list.querySelectorAll(".nk-menu-item:not(:disabled)")].find(i => i.dataset.value === focused);
      (item ?? (field.hidden ? list : filter)).focus({ preventScroll: true });
    }
  };
  let tip, toned = false;
  const sync = () => {
    const label = btn.dataset.label || (model ? "Model" : "Choice");
    const chosen = options().find(o => String(o.id) === btn.dataset.value);
    const shown = String(chosen?.name ?? UNKNOWN);
    // An icon can stand for the choice: the choice's own, else the picker's
    // (data-icon). .is-icon shows only that; the name then moves to the tooltip.
    const glyph = chosen?.icon || btn.dataset.icon || "";
    if (face.dataset.icon !== glyph) {
      face.dataset.icon = glyph;
      face.replaceChildren(...(glyph ? [icon(glyph)] : []));
      face.hidden = !glyph;
    }
    const only = !!glyph && btn.classList.contains("is-icon");
    name.hidden = only;
    // A choice may carry a tone (a risky permission): the icon takes it.
    if (chosen?.tone) { btn.dataset.tone = chosen.tone; toned = true; }
    else if (toned) { delete btn.dataset.tone; toned = false; }
    if (!model && !btn.title && btn.dataset.tooltip === tip) {
      tip = only ? `${label} — ${shown}` : chosen?.desc ? `${label} — ${chosen.desc}` : label;
      btn.dataset.tooltip = tip;
    }
    name.textContent = String(chosen?.face ?? shown);   // a shorter text for the button, when the choice gives one
    btn.setAttribute("aria-label", shown.startsWith(label + ":") ? shown : `${label}: ${shown}`);
    list.setAttribute("aria-label", label);
    filter.placeholder = model ? "Filter models" : "Filter choices";
    filter.setAttribute("aria-label", model ? filter.placeholder : `Filter ${label}`);
    if (menu.matches(":popover-open")) {
      if (disabled(btn)) return menu.hidePopover();
      render();
      place(menu, btn);
    }
  };
  const open = (last = false) => {
    if (disabled(btn)) return;
    filter.value = "";
    render();
    menu.showPopover();
    place(menu, btn);
    const items = [...list.querySelectorAll(".nk-menu-item:not(:disabled)")];
    const current = items.find(i => i.getAttribute("aria-checked") === "true");
    const target = !field.hidden ? filter : last ? items.at(-1) : current ?? items[0];
    (target ?? list).focus({ preventScroll: true });
    list.scrollTop = 0;
    (field.hidden ? target : current)?.scrollIntoView({ block: "nearest" });
  };
  const close = () => { menu.hidePopover(); btn.focus({ preventScroll: true }); };
  anchorTo(menu, btn);
  wirePopup(btn, menu, open, close);
  btn.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      open(e.key === "ArrowUp");
    }
  });
  menu.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); return; }
    if (e.key === "Tab") { close(); return; }
    if (e.target === filter) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") menuKeys(list, e);
      if (e.key === "Enter" && !e.isComposing) {
        e.preventDefault();
        list.querySelector(".nk-menu-item:not(:disabled)")?.click();
      }
      return;
    }
    if (!menuKeys(list, e) && !field.hidden && e.key.length === 1 && e.key !== " " && !e.ctrlKey && !e.metaKey) filter.focus();
  });
  filter.addEventListener("input", () => { render(); place(menu, btn); });
  menu.addEventListener("click", (e) => {
    const item = e.target.closest(".nk-menu-item");
    if (!item || item.disabled || disabled(btn)) return;
    close();
    btn.nkSet(item.dataset.value);
    emit(btn, "nk:change", { value: item.dataset.value });
  });
  btn.nkSet = (v) => {
    if (v == null) delete btn.dataset.value;
    else btn.dataset.value = v;
    sync();
  };
  sync();
  watch(btn, sync, ["data-value", "data-label", "data-icon", "class", model ? "data-models" : "data-options", "disabled"]);
}

function enhanceMenuTrigger(btn) {
  if (!once(btn, "nkMenu")) return;
  const menu = document.getElementById(btn.dataset.menu);
  if (!menu) return;
  menu.popover ||= "auto";
  menu.setAttribute("role", "menu");
  btn.setAttribute("aria-haspopup", "menu");
  btn.setAttribute("aria-expanded", "false");
  const anchor = btn.closest(".nk-split-button") || btn;
  anchorTo(menu, btn, anchor);
  btn.setAttribute("aria-controls", menu.id);
  wirePopup(btn, menu, () => {
    menu.showPopover();
    place(menu, anchor);
    menu.querySelector(".nk-menu-item:not(:disabled, [hidden])")?.focus({ preventScroll: true });
  }, () => menu.hidePopover());
  menu.addEventListener("keydown", (e) => {
    if (!e.target.closest(".nk-theme") && menuKeys(menu, e)) return;
    if (e.key === "Escape" || e.key === "Tab") {
      if (e.key === "Escape") e.preventDefault();
      menu.hidePopover();
      btn.focus();
    }
  });
  menu.addEventListener("click", (e) => {
    const item = e.target.closest(".nk-menu-item");
    if (!item || disabled(item) || item.hidden) return;
    emit(item, "nk:confirm", { action: item.dataset.action ?? item.textContent.trim() });
    menu.hidePopover();
    btn.focus();
  });
  for (const item of menu.querySelectorAll(".nk-menu-item")) item.setAttribute("role", "menuitem");
}
function enhancePopoverTrigger(btn) {
  if (!once(btn, "nkPopover")) return;
  const pop = document.getElementById(btn.dataset.popover);
  if (!pop) return;
  pop.popover ||= "auto";
  anchorTo(pop, btn);
  btn.addEventListener("click", () => pop.togglePopover());
  if (btn.dataset.hover != null) {
    let t;
    const open = () => { clearTimeout(t); t = setTimeout(() => !pop.matches(":popover-open") && pop.showPopover(), HOVER_SWITCH_MS); };
    const close = () => { clearTimeout(t); t = setTimeout(() => pop.matches(":popover-open") && pop.hidePopover(), 280); };
    btn.addEventListener("pointerenter", open);
    btn.addEventListener("pointerleave", close);
    pop.addEventListener("pointerenter", () => clearTimeout(t));
    pop.addEventListener("pointerleave", close);
  }
}

/* ---- Notice: a [data-notice-detail] button reveals the detail block. ---- */
function enhanceNotice(n) {
  if (!once(n, "nkNotice")) return;
  const btn = n.querySelector("[data-notice-detail]"), detail = n.querySelector(".nk-notice-detail");
  if (!btn || !detail) return;
  btn.setAttribute("aria-expanded", String(!detail.hidden));
  btn.addEventListener("click", () => { detail.hidden = !detail.hidden; btn.setAttribute("aria-expanded", String(!detail.hidden)); });
}

/* ---- Slider: keeps --v (the filled share) and a sibling <output> in step. ---- */
function enhanceSlider(input) {
  if (!once(input, "nkSlider")) return;
  const out = input.parentElement?.querySelector("output");
  const sync = () => {
    const min = Number(input.min || 0), max = Number(input.max || 100);
    input.style.setProperty("--v", String(((Number(input.value) - min) / (max - min || 1)) * 100));
    if (out) out.textContent = input.dataset.unit ? `${input.value}${input.dataset.unit}` : input.value;
  };
  input.addEventListener("input", sync);
  input.nkRefresh = sync;
  sync();
}

/* ---- Stepper: − and + around a number input, honouring min, max, step. ---- */
function enhanceStepper(box) {
  if (!once(box, "nkStepper")) return;
  const input = box.querySelector("input");
  const [dec, inc] = box.querySelectorAll("button");
  if (!input || !dec || !inc) return;
  const locked = () => disabled(box) || disabled(input) || input.readOnly || input.type !== "number" || input.step.toLowerCase() === "any";
  const bound = () => {
    if (locked()) { dec.disabled = inc.disabled = true; return; }
    // Let the browser resolve the step base and fractional grid without
    // editing the live input (max 4, min 1, step 2 stops at 3).
    const probe = input.cloneNode();
    probe.stepDown();
    dec.disabled = probe.value === input.value;
    probe.value = input.value;
    probe.stepUp();
    inc.disabled = probe.value === input.value;
  };
  const bump = d => {
    if (locked() || disabled(d > 0 ? inc : dec)) return;
    const before = input.value;
    if (d > 0) input.stepUp(); else input.stepDown();
    if (before === input.value) { bound(); return; }
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  };
  dec.type = inc.type = "button";
  dec.addEventListener("click", () => bump(-1));
  inc.addEventListener("click", () => bump(1));
  input.addEventListener("input", bound);
  box.nkRefresh = bound;
  const limits = new MutationObserver(bound);
  limits.observe(input, { attributeFilter: ["value", "min", "max", "step", "disabled", "readonly", "aria-disabled"] });
  limits.observe(box, { attributeFilter: ["aria-disabled"] });
  bound();
}

/* ---- List search: an input[data-filter="listId"] hides non-matching items. ---- */
function enhanceFilter(input) {
  if (!once(input, "nkFilter")) return;
  const list = document.getElementById(input.dataset.filter);
  if (!list) return;
  const filtered = new WeakSet();
  const sync = () => {
    const empty = list.querySelector(".nk-list-empty");
    const q = input.value.trim().toLowerCase();
    let shown = 0;
    for (const item of list.querySelectorAll(".nk-list-item")) {
      if (item.hidden && !filtered.has(item)) continue;
      const hit = item.textContent.toLowerCase().includes(q);
      if (hit) { filtered.delete(item); shown++; }
      else filtered.add(item);
      item.hidden = !hit;
    }
    if (empty) empty.hidden = shown > 0;
  };
  input.addEventListener("input", sync);
  input.nkRefresh = sync;
  new MutationObserver(sync).observe(list, { childList: true, subtree: true, characterData: true });
  sync();
}

/* ---- Composer: expands from a pill, or stays a card with .is-card.
   Enter sends (nk:confirm with the text), Shift+Enter breaks a line. ---- */
function enhanceComposer(box) {
  if (!once(box, "nkComposer")) return;
  const ta = box.querySelector("textarea"), send = box.querySelector(".nk-send");
  if (!ta) return;
  const locked = () => disabled(box) || disabled(ta) || ta.readOnly;
  if (send) send.type = "button";
  let width;
  const fit = () => {
    // Measure from the native rows. The CSS max-height caps the field,
    // including after a paste. Only the expanding pill changes layout.
    const top = ta.scrollTop;
    ta.style.height = "auto";
    if (!box.classList.contains("is-card")) {
      const cs = getComputedStyle(ta), line = parseFloat(cs.lineHeight) || 21;
      const oneLine = line + parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
      box.classList.toggle("is-multiline", ta.value.includes("\n") || (ta.value !== "" && ta.scrollHeight > oneLine + line / 2));
    }
    width = box.clientWidth;
    ta.style.height = `${ta.scrollHeight}px`;
    ta.scrollTop = top;
    if (send) send.disabled = locked() || !ta.value.trim();
  };
  const submit = () => {
    const draft = ta.value, text = draft.trim();
    if (!text || locked() || (send && disabled(send))) return;
    if (!emitCancelable(box, "nk:confirm", { action: "send", text })) return;
    if (ta.value === draft) ta.value = "";
    fit();
  };
  const changes = new MutationObserver(fit);
  changes.observe(ta, { attributeFilter: ["disabled", "readonly", "aria-disabled"] });
  changes.observe(box, { attributeFilter: ["aria-disabled"] });
  watch(box, () => { if (box.clientWidth !== width) fit(); });
  box.nkRefresh = fit;
  ta.addEventListener("input", fit);
  ta.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); submit(); } });
  send?.addEventListener("click", submit);
  fit();
}

/* ---- Copy to the clipboard, for code blocks and .nk-copy. Outside https there is
   no clipboard API, so it falls back to the old command on an unseen field.
   True when it worked. ---- */
let copySequence = 0;
export async function copyText(text) {
  const request = ++copySequence;
  try { await navigator.clipboard.writeText(text); return true; } catch {}
  // A late rejection cannot start a second write over a more recent copy.
  if (request !== copySequence) return false;
  const back = document.activeElement, area = make("textarea", "nk-sr-only");
  area.value = text;
  document.body.append(area);
  area.select();
  let ok = false;
  try { ok = document.execCommand("copy"); } catch {}
  area.remove();
  back?.focus?.({ preventScroll: true });
  return ok;
}

/* ---- Code block: a [data-copy] button copies the block's text. ---- */
function enhanceCode(block) {
  if (!once(block, "nkCode")) return;
  const btn = block.querySelector("[data-copy]"), pre = block.querySelector("pre");
  const label = btn?.textContent;
  let latest = 0, timer;
  btn?.addEventListener("click", async () => {
    if (disabled(btn) || !pre) return;
    const request = ++latest;
    const ok = await copyText(pre.textContent);
    if (request !== latest) return;
    clearTimeout(timer);
    btn.textContent = ok ? "Copied" : "Select to copy";
    timer = setTimeout(() => (btn.textContent = label), 1400);
  });
}

/* ---- Swatches: .nk-swatches of label.nk-swatch (native radio + lens), an
   optional .nk-swatch-hex and .nk-swatch-add. nk:change carries the hex.
   .is-labeled prints each key's name and hex; the + key opens a compact
   colour picker and adds or updates one custom swatch. ---- */
function enhanceSwatches(box) {
  if (!once(box, "nkSwatches")) return;
  const hex = box.querySelector(".nk-swatch-hex"), add = box.querySelector(".nk-swatch-add");
  const labeled = box.classList.contains("is-labeled");
  const label = (sw) => {
    if (!labeled) return;
    const input = sw.querySelector("input");
    let name = sw.querySelector(".nk-swatch-name"), code = sw.querySelector(".nk-swatch-code");
    if (!name) { name = make("b", "nk-swatch-name"); code = make("small", "nk-swatch-code"); sw.append(name, code); }
    name.textContent = input.getAttribute("aria-label") || input.value;
    code.textContent = input.value;
  };
  box.querySelectorAll(".nk-swatch").forEach(label);
  const choose = (value) => {
    const v = value.toLowerCase();
    box.querySelectorAll("input[type=radio]").forEach((r) => (r.checked = r.value.toLowerCase() === v));
    if (hex) hex.value = v;
    emit(box, "nk:change", { value: v });
  };
  // one custom swatch, added before the + key and updated afterwards
  const custom = (value) => {
    let sw = box.querySelector(".nk-swatch.is-custom");
    if (!sw) {
      const first = box.querySelector("input[type=radio]");
      sw = make("label", "nk-swatch is-custom");
      const r = make("input"); r.type = "radio"; r.name = first?.name || "nk-swatch"; r.setAttribute("aria-label", "Custom");
      sw.append(r, make("span"));
      const anchor = add ?? hex;
      if (anchor) anchor.before(sw); else box.append(sw);
    }
    const v = value.toLowerCase();
    sw.style.setProperty("--c", v);
    sw.querySelector("input").value = v;
    label(sw);
    choose(v);
  };
  box.addEventListener("change", (e) => {
    if (e.target.type === "radio") { if (hex) hex.value = e.target.value; emit(box, "nk:change", { value: e.target.value }); }
  });
  hex?.addEventListener("change", () => {
    if (!/^#[0-9a-f]{6}$/i.test(hex.value)) return;
    const known = [...box.querySelectorAll(".nk-swatch:not(.is-custom) input")].some((r) => r.value.toLowerCase() === hex.value.toLowerCase());
    if (add && !known) custom(hex.value); else choose(hex.value);
  });
  if (add) {
    add.type = "button";
    if (!add.hasAttribute("aria-label")) add.setAttribute("aria-label", "Custom colour");
    const pop = make("div", "nk-popover nk-swatch-pop");
    pop.popover = "auto";
    pop.id = `nk-swatch-pop-${Math.random().toString(36).slice(2, 8)}`;
    const current = box.querySelector("input:checked")?.value ?? "#e54866";
    const picker = make("div", "nk-colour is-compact");
    picker.dataset.value = current;
    pop.append(picker);
    box.append(pop);
    add.setAttribute("aria-haspopup", "dialog");
    anchorTo(pop, add);
    add.addEventListener("click", () => {
      if (!pop.matches(":popover-open")) picker.nkSet?.(box.querySelector("input:checked")?.value ?? current);
      pop.togglePopover();
    });
    // the picker's own changes stop here; the swatches speak for it
    pop.addEventListener("nk:change", (e) => { e.stopPropagation(); if (e.target === picker) custom(e.detail.value); });
    enhance(pop);
  }
}


/* ---- Icons: the sprite's address, set once with init({ icons }). ---- */
let SPRITE = "icons/icons.svg";
export function icon(name, cls = "nk-icon") {
  const s = svg("svg", { class: cls, "aria-hidden": "true" });
  const u = svg("use", {});
  u.setAttribute("href", `${SPRITE}#${name}`);
  s.append(u);
  return s;
}

/* ---- Knob: <button class="nk-knob" data-options='[{"value","label","color","icon"}]'
   data-value="…" aria-label="Mode">. Drag up/down (26px a detent), scroll or
   arrow keys to turn; a click without a drag passes through (to its menu). ---- */
function enhanceKnob(knob) {
  if (!once(knob, "nkKnob")) return;
  const opts = json(knob.dataset.options, null);
  const cap = make("span", "nk-knob-cap");
  if (!opts) {
    if (knob.dataset.icon) cap.append(icon(knob.dataset.icon, "nk-knob-glyph"));
    knob.replaceChildren(cap);
    const count = make("span", "nk-knob-count");
    const sync = () => {
      const n = Number(knob.dataset.count) || 0;
      count.textContent = String(n);
      count.hidden = n === 0;
      const name = knob.getAttribute("aria-label")?.split(" (")[0] || "Attach";
      knob.setAttribute("aria-label", n ? `${name} (${n} attached)` : name);
    };
    knob.append(count);
    new MutationObserver(sync).observe(knob, { attributes: true, attributeFilter: ["data-count"] });
    sync();
    return;
  }
  // Keep the lamps apart on small knobs with many choices.
  const n = opts.length, spread = n > 1 ? Math.min(270, Math.max(80, 24 * (n - 1))) : 0;
  const angle = (i) => (n > 1 ? -spread / 2 + (spread * i) / (n - 1) : 0);
  const detents = opts.map((o, i) => { const d = make("span", "nk-knob-detent"); d.style.setProperty("--a", `${angle(i)}deg`); d.style.setProperty("--c", o.color || "var(--muted)"); return d; });
  const glyph = make("span", "");
  cap.append(glyph);
  knob.replaceChildren(...detents, cap);
  let index = Math.max(0, opts.findIndex((o) => o.value === knob.dataset.value));
  const set = (i, announce = true) => {
    i = Math.max(0, Math.min(n - 1, i));
    const prev = index;
    const changed = i !== index;
    index = i;
    const o = opts[i];
    knob.dataset.value = o.value;
    knob.style.setProperty("--turn", `${angle(i)}deg`);
    knob.style.setProperty("--c", o.color || "var(--muted)");
    detents.forEach((d, j) => d.classList.toggle("is-on", j === i));
    glyph.replaceChildren(o.icon ? icon(o.icon, "nk-knob-glyph") : "");
    if (changed) {   // replay the detent spring in the direction of the turn
      knob.classList.remove("is-turn-up", "is-turn-down");
      void knob.offsetWidth;
      knob.classList.add(i > prev ? "is-turn-up" : "is-turn-down");
    }
    const name = knob.getAttribute("aria-label")?.split(":")[0] || "Choice";
    knob.setAttribute("aria-label", `${name}: ${o.label}`);
    knob.setAttribute("aria-valuetext", o.label);
    if (changed && announce) emit(knob, "nk:change", { value: o.value });
  };
  knob.setAttribute("role", knob.dataset.menu ? "button" : "slider");
  set(index, false);
  let startI = 0;
  drag(knob, { threshold: 5, start: () => { startI = index; }, move: (e, dx, dy) => set(startI + Math.round(-dy / 26)) });
  knob.addEventListener("wheel", (e) => { e.preventDefault(); set(index + (e.deltaY < 0 ? 1 : -1)); }, { passive: false });
  knob.addEventListener("keydown", (e) => {
    const d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key];
    if (d) { e.preventDefault(); set(index + d); }
  });
  // without a menu, a click steps to the next detent, round to the first
  // (a drag's closing click is swallowed by drag(), so turning doesn't also step)
  if (!knob.dataset.menu) knob.addEventListener("click", () => set((index + 1) % n));
  knob.nkSet = (v) => { const i = opts.findIndex((o) => o.value === v); if (i >= 0) set(i, false); };
}


/* ---- Continuous knob: <button class="nk-knob" data-min="0" data-max="100"
   data-value="64" data-step="1" data-default="50" data-unit="%" data-icon
   data-bipolar data-show-value data-color> — a ring of lamps over 270°. A
   sibling <output> in the same .nk-knob-unit shows the formatted value. ---- */
function enhanceRangeKnob(knob) {
  if (!once(knob, "nkRange")) return;
  knob.classList.add("is-range");
  const bipolar = knob.dataset.bipolar != null;
  const m = valueModel(knob, { min: 0, max: 100, step: 1 });
  const { min, max, step, unit } = m;
  const def = Number(knob.dataset.default ?? (bipolar ? (min + max) / 2 : min));
  const count = Number(knob.dataset.segments) || (cssPx(knob, "--knob-size") < 2.75 * remPx() ? 15 : 25);
  if (knob.dataset.color) knob.style.setProperty("--c", knob.dataset.color);
  const segs = Array.from({ length: count }, (_, i) => { const s = make("span", "nk-knob-seg"); s.style.setProperty("--a", `${-135 + (270 * i) / (count - 1) + 180}deg`); return s; });
  const cap = make("span", "nk-knob-cap");
  const text = make("span", "nk-knob-text");
  if (knob.dataset.icon) cap.append(icon(knob.dataset.icon, "nk-knob-glyph"));
  else if (knob.dataset.showValue != null) cap.append(text);
  knob.replaceChildren(...segs, cap);
  const out = knob.closest(".nk-knob-unit")?.querySelector("output");
  const fmt = (v) => (bipolar && v > 0 ? "+" : "") + m.fmt(v);
  let value = Number(knob.dataset.value ?? def);
  knob.setAttribute("role", "slider");
  knob.setAttribute("aria-valuemin", String(min));
  knob.setAttribute("aria-valuemax", String(max));
  const set = (v, announce = true) => {
    v = m.fit(v);
    const changed = v !== value;
    value = v;
    knob.dataset.value = String(v);
    const f = (v - min) / (max - min || 1);
    const mid = (count - 1) / 2, at = f * (count - 1);
    segs.forEach((s, i) => s.classList.toggle("is-on", bipolar ? (at >= mid ? i >= mid && i <= at + 0.001 : i <= mid && i >= at - 0.001) : i <= at + 0.001 && f > 0));
    text.textContent = fmt(v).replace(unit, "").trim();   // the cap shows the number; the unit lives in the reading
    if (out) out.textContent = fmt(v);
    knob.setAttribute("aria-valuenow", String(v));
    knob.setAttribute("aria-valuetext", fmt(v));
    if (changed && announce) emit(knob, "nk:change", { value: v });
  };
  set(value, false);
  knob.nkSet = (v) => set(Number(v), false);
  const span = m.span;
  let base = null;   // re-anchored when Shift changes, so going fine never jumps
  drag(knob, {
    start: () => { base = { d: 0, v: value, fine: false }; },
    move: (e, dx, dy) => {
      if (e.shiftKey !== base.fine) base = { d: dy, v: value, fine: e.shiftKey };
      set(base.v + ((base.d - dy) / (base.fine ? 600 : 150)) * span);
    },
  });
  knob.addEventListener("dblclick", () => set(def));
  knob.addEventListener("wheel", (e) => { e.preventDefault(); set(value + (e.deltaY < 0 ? 1 : -1) * (e.shiftKey ? step : Math.max(step, span / 40))); }, { passive: false });
  knob.addEventListener("keydown", (e) => {
    const d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key];
    if (d) { e.preventDefault(); set(value + d * (e.shiftKey ? step : Math.max(step, span / 20))); }
    if (e.key === "Home") set(min);
    if (e.key === "End") set(max);
  });
}

/* ---- Data table: <th data-sort> headers sort (numbers numerically, by the
   cell's data-value when present); input[data-table="id"] filters rows; a
   [data-count] element shows how many are visible. ---- */
function enhanceDataTable(table) {
  if (!once(table, "nkTable")) return;
  const body = table.tBodies[0];
  const heads = [...table.querySelectorAll("th[data-sort]")];
  const count = document.querySelector(`[data-count-for="${table.id}"]`);
  const recount = () => { if (count) { const all = body.rows.length, shown = [...body.rows].filter((r) => !r.hidden).length; count.textContent = shown === all ? `${all} rows` : `${shown} of ${all}`; } };
  heads.forEach((th) => {
    const col = [...th.parentElement.children].indexOf(th);
    const btn = make("button", "", th.textContent.trim());
    btn.type = "button";
    th.replaceChildren(btn);
    btn.addEventListener("click", () => {
      const dir = th.getAttribute("aria-sort") === "ascending" ? "descending" : "ascending";
      heads.forEach((h) => h.removeAttribute("aria-sort"));
      th.setAttribute("aria-sort", dir);
      const key = (r) => { const c = r.cells[col]; const v = c.dataset.value ?? c.textContent.trim(); const num = parseFloat(v.replace(/[^0-9.\-]/g, "")); return th.dataset.sort === "number" && !isNaN(num) ? num : v.toLowerCase(); };
      const rows = [...body.rows].sort((a, b) => { const x = key(a), y = key(b); return (x > y ? 1 : x < y ? -1 : 0) * (dir === "ascending" ? 1 : -1); });
      body.append(...rows);
      emit(table, "nk:change", { sort: th.textContent.trim(), dir });
    });
  });
  const filter = document.querySelector(`input[data-table="${table.id}"]`);
  filter?.addEventListener("input", () => {
    const q = filter.value.trim().toLowerCase();
    for (const r of body.rows) r.hidden = !r.textContent.toLowerCase().includes(q);
    recount();
  });
  recount();
}

/* ---- Drop zone: <label class="nk-drop"><input type="file" multiple>…</label>
   followed by a .nk-files list. Lists what was chosen or dropped; each row
   can be removed. Emits nk:change with the current File list. ---- */
const fmtSize = (b) => bytes(b);
function enhanceDrop(zone) {
  if (!once(zone, "nkDrop")) return;
  const input = zone.querySelector("input[type=file]");
  const list = zone.parentElement.querySelector(".nk-files");
  let files = [];
  const render = () => {
    if (!list) return;
    list.replaceChildren(...files.map((f, i) => {
      const row = make("div", "nk-file");
      row.append(icon("file", "nk-icon is-sm"), make("span", "", f.name), make("small", "", fmtSize(f.size)));
      const rm = make("button", "nk-icon-button is-ghost");
      rm.type = "button";
      rm.setAttribute("aria-label", `Remove ${f.name}`);
      rm.append(icon("x"));
      rm.addEventListener("click", () => { files.splice(i, 1); render(); emit(zone, "nk:change", { files }); });
      row.append(rm);
      return row;
    }));
  };
  const add = (list) => { files = files.concat([...list]); render(); emit(zone, "nk:change", { files }); };
  input?.addEventListener("change", () => { add(input.files); input.value = ""; });
  ["dragenter", "dragover"].forEach((t) => zone.addEventListener(t, (e) => { e.preventDefault(); zone.classList.add("is-over"); }));
  ["dragleave", "drop"].forEach((t) => zone.addEventListener(t, (e) => { e.preventDefault(); zone.classList.remove("is-over"); }));
  zone.addEventListener("drop", (e) => add(e.dataTransfer.files));
}

/* ---- Split pane: drag the .nk-divider, or focus it and use the arrows.
   Keeps each pane at least data-min (px, default 120). ---- */
function enhanceSplit(box) {
  if (!once(box, "nkSplit")) return;
  const div = box.querySelector(".nk-divider");
  if (!div) return;
  const vertical = box.classList.contains("is-vertical");
  const min = Number(box.dataset.min) || 120;
  div.tabIndex = 0;
  div.setAttribute("role", "separator");
  div.setAttribute("aria-orientation", vertical ? "horizontal" : "vertical");
  const setPx = (px) => {
    const size = vertical ? box.clientHeight : box.clientWidth;
    px = Math.max(min, Math.min(size - min, px));
    box.style.setProperty("--split", `${px}px`);
    div.setAttribute("aria-valuenow", String(Math.round((px / size) * 100)));
  };
  const current = () => (vertical ? box.firstElementChild.getBoundingClientRect().height : box.firstElementChild.getBoundingClientRect().width);
  drag(div, { cls: "is-dragging", move: (e) => { const r = box.getBoundingClientRect(); setPx(vertical ? e.clientY - r.top : e.clientX - r.left); } });
  div.addEventListener("keydown", (e) => {
    const d = { ArrowLeft: -16, ArrowUp: -16, ArrowRight: 16, ArrowDown: 16 }[e.key];
    if (d) { e.preventDefault(); setPx(current() + d); }
  });
}

/* ---- Toast: NK.toast("ledger-api is unhealthy", "crit"). One plain
   sentence, newest nearest the corner, at most 3, 5 s, then a 160 ms fade.
   toast("Deleted hero shot v4", "info", { action: "Undo", onAction }) adds a quiet
   button: hover or focus pauses the dismissal, pressing it calls onAction and
   removes the toast. It never takes the focus. ---- */
export function toast(text, tone = "info", { host = document.body, ms = TOAST_MS, action, onAction } = {}) {
  let stack = host.querySelector(":scope > .nk-toast-stack");
  if (!stack) { stack = make("div", "nk-toast-stack"); host.append(stack); }
  const t = make("div", "nk-toast");
  t.setAttribute("role", "status");
  const led = make("span", "nk-led");
  led.dataset.tone = tone;
  t.append(led, make("span", "nk-toast-text", text));
  stack.prepend(t);
  while (stack.children.length > 3) {
    const oldest = [...stack.children].reverse().find(item => !item.hasAttribute("data-paused"));
    if (!oldest) break;
    oldest.remove();
  }
  const leave = () => {
    t.inert = true;
    t.classList.add("is-leaving");
    setTimeout(() => t.remove(), 160);
  };
  let timer = setTimeout(leave, ms);
  if (action) {
    let left = ms, since = Date.now(), over = false, focused = false, back = null;
    const pause = () => {
      t.toggleAttribute("data-paused", true);
      if (timer) { clearTimeout(timer); timer = 0; left -= Date.now() - since; }
    };
    const resume = () => {
      if (timer || over || focused || !t.isConnected) return;
      t.removeAttribute("data-paused");
      since = Date.now();
      timer = setTimeout(leave, Math.max(left, 0));
    };
    const b = make("button", "nk-button is-quiet is-sm nk-toast-action", action);
    b.type = "button";
    b.addEventListener("click", () => {
      if (!t.isConnected || t.inert) return;
      const restore = focused && back;
      clearTimeout(timer);
      t.remove();
      restore?.focus?.({ preventScroll: true });
      onAction?.();
    }, { once: true });
    t.append(b);
    t.addEventListener("pointerenter", () => { over = true; pause(); });
    t.addEventListener("pointerleave", () => { over = false; resume(); });
    t.addEventListener("focusin", (e) => { focused = true; back = e.relatedTarget; pause(); });
    t.addEventListener("focusout", () => { focused = false; resume(); });
  }
  return t;
}

/* ---- Scroll area: .nk-scroll marks which edges still have content past
   them (data-more-start / data-more-end); the CSS fades those edges. ---- */
// Revealing the arrow buttons changes the width of the observed tab list.
// Batch measurements outside resize delivery so this doesn't trigger a loop.
const pendingScroll = new Set();
const scrollSizes = new ResizeObserver((entries) => {
  for (const { target } of entries) {
    const box = target.closest(".nk-scroll");
    if (!box || pendingScroll.has(box)) continue;
    pendingScroll.add(box);
    requestAnimationFrame(() => {
      pendingScroll.delete(box);
      if (box.isConnected) syncScroll(box);
    });
  }
});
function syncScroll(box) {
  if (!box) return;
  const x = box.classList.contains("is-x");
  const pos = x ? Math.abs(box.scrollLeft) : box.scrollTop;
  const max = x ? box.scrollWidth - box.clientWidth : box.scrollHeight - box.clientHeight;
  box.toggleAttribute("data-more-start", pos > 1);
  box.toggleAttribute("data-more-end", pos < max - 1);
  if (x && box.classList.contains("nk-doctabs-list")) {
    box.style.setProperty("--overflow-start", `${Math.max(0, pos)}px`);
    box.style.setProperty("--overflow-end", `${Math.max(0, max - pos)}px`);
  }
  if (box.nextElementSibling?.classList.contains("nk-doctabs-arrows")) {
    const keys = box.nextElementSibling;
    // Measure against the space available with both buttons removed.
    // Otherwise the buttons themselves can keep an almost-full row overflowing.
    keys.hidden = max <= keys.offsetWidth + 1;
    keys.firstElementChild.setAttribute("aria-disabled", String(pos <= 1));
    keys.lastElementChild.setAttribute("aria-disabled", String(pos >= max - 1));
  }
}
function enhanceScroll(box) {
  if (!once(box, "nkScroll")) return;
  box.addEventListener("scroll", () => syncScroll(box), { passive: true });
  scrollSizes.observe(box);
  for (const child of box.children) scrollSizes.observe(child);
  if (!box.hasAttribute("tabindex")) box.tabIndex = 0;   // a scroll region must be reachable by keyboard
  syncScroll(box);
}

/* A value control's shared plumbing: clamp, snap, wrap, format. */
function valueModel(el, { min = 0, max = 100, step = 1 } = {}) {
  const d = el.dataset;
  const m = { min: Number(d.min ?? min), max: Number(d.max ?? max), step: Number(d.step ?? step), unit: d.unit ?? "", wrap: d.wrap != null };
  m.span = m.max - m.min || 1;
  m.decimals = (String(m.step).split(".")[1] || "").length;
  m.def = Number(d.default ?? m.min);
  m.fit = (v) => {
    if (m.wrap) v = ((((v - m.min) % (m.span + m.step)) + (m.span + m.step)) % (m.span + m.step)) + m.min;
    v = Math.round((v - m.min) / m.step) * m.step + m.min;
    return Number(Math.min(m.max, Math.max(m.min, v)).toFixed(m.decimals));
  };
  m.fmt = (v) => `${v.toFixed(m.decimals)}${m.unit}`;
  return m;
}
function sliderAria(el, m, label) {
  el.setAttribute("role", "slider");
  if (!el.hasAttribute("tabindex")) el.tabIndex = 0;
  el.setAttribute("aria-valuemin", String(m.min));
  el.setAttribute("aria-valuemax", String(m.max));
  if (label && !el.hasAttribute("aria-label")) el.setAttribute("aria-label", label);
}

/* ---- Thumbwheel: <span class="nk-wheel" data-min data-max data-step
   data-value data-unit data-wrap>. Drag along it (Shift fine), scroll,
   arrows, Home/End; double-click returns to data-default. A full sweep of
   the range is 240px of drag, and the ridges travel exactly with it. ---- */
const WHEEL_SWEEP = 240;
function enhanceWheel(el) {
  if (!once(el, "nkWheel")) return;
  // without data-step: whole numbers over a wide range, hundredths over a narrow one
  const span = Number(el.dataset.max ?? 1) - Number(el.dataset.min ?? 0);
  const m = valueModel(el, { max: 1, step: Math.abs(span) >= 20 ? 1 : 0.01 });
  const vertical = el.classList.contains("is-vertical") || el.closest(".nk-wheel-unit.is-vertical") != null;
  if (vertical) el.setAttribute("aria-orientation", "vertical");
  sliderAria(el, m);
  const out = el.closest(".nk-wheel-unit")?.querySelector("output");
  let value = NaN;
  const set = (v, announce = true) => {
    v = m.fit(v);
    if (v === value) return;
    value = v;
    el.dataset.value = String(v);
    const px = ((v - m.min) / m.span) * WHEEL_SWEEP;
    el.style.setProperty("--pos", `${vertical ? -px : px}px`);
    el.dataset.at = m.wrap ? "" : v <= m.min ? "min" : v >= m.max ? "max" : "";
    el.setAttribute("aria-valuenow", String(v));
    el.setAttribute("aria-valuetext", m.fmt(v));
    if (out) out.textContent = m.fmt(v);
    if (announce) emit(el, "nk:change", { value: v });
  };
  set(Number(el.dataset.value ?? m.def), false);
  el.nkSet = (v) => set(Number(v), false);
  let base = null;   // re-anchored when Shift changes, so going fine never jumps
  drag(el, {
    start: (e) => { e.preventDefault(); el.focus({ preventScroll: true }); base = { d: 0, v: value, fine: 1 }; },
    move: (e, dx, dy) => {
      const d = vertical ? -dy : dx, fine = e.shiftKey ? 0.1 : 1;
      if (fine !== base.fine) base = { d, v: value, fine };
      set(base.v + ((d - base.d) * m.span / WHEEL_SWEEP) * fine);
    },
  });
  el.addEventListener("dblclick", () => !disabled(el) && set(m.def));
  el.addEventListener("wheel", (e) => { if (disabled(el)) return; e.preventDefault(); const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : -e.deltaY; set(value + Math.sign(d) * m.step * (e.shiftKey ? 1 : 5)); }, { passive: false });
  el.addEventListener("keydown", (e) => {
    if (disabled(el)) return;
    const d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 10, PageDown: -10 }[e.key];
    if (d) { e.preventDefault(); set(value + d * m.step * (e.shiftKey ? 1 : 5)); }
    if (e.key === "Home") { e.preventDefault(); set(m.min); }
    if (e.key === "End") { e.preventDefault(); set(m.max); }
  });
}

/* ---- Angle dial: <span class="nk-angle" data-value="120">. 0° is up,
   clockwise. Drag to point it (Shift snaps to 15°), scroll for 1°,
   arrows for 15° (Shift 1°); double-click returns to data-default. ---- */
function enhanceAngle(el) {
  if (!once(el, "nkAngle")) return;
  const def = Number(el.dataset.default ?? 0);
  sliderAria(el, { min: 0, max: 359 }, "Angle");
  const notches = Array.from({ length: 8 }, (_, i) => { const n = make("span", `nk-angle-notch${i ? "" : " is-zero"}`); n.style.setProperty("--n", `${i * 45}deg`); return n; });
  el.replaceChildren(...notches, make("span", "nk-angle-cap"));
  const out = el.closest(".nk-angle-unit")?.querySelector("output");
  let value = NaN;
  const set = (v, announce = true) => {
    v = ((Math.round(v) % 360) + 360) % 360;
    if (v === value) return;
    value = v;
    el.dataset.value = String(v);
    el.style.setProperty("--a", `${v}deg`);
    el.setAttribute("aria-valuenow", String(v));
    el.setAttribute("aria-valuetext", `${v}°`);
    if (out) out.textContent = `${v}°`;
    if (announce) emit(el, "nk:change", { value: v });
  };
  set(Number(el.dataset.value ?? def), false);
  el.nkSet = (v) => set(Number(v), false);
  const point = (e) => {
    const r = el.getBoundingClientRect();
    let a = (Math.atan2(e.clientX - (r.left + r.width / 2), (r.top + r.height / 2) - e.clientY) * 180) / Math.PI;
    if (e.shiftKey) a = Math.round(a / 15) * 15;
    set(a);
  };
  drag(el, { start: (e) => { e.preventDefault(); el.focus({ preventScroll: true }); point(e); }, move: point });
  el.addEventListener("dblclick", () => !disabled(el) && set(def));
  el.addEventListener("wheel", (e) => { if (disabled(el)) return; e.preventDefault(); set(value + (e.deltaY < 0 ? 1 : -1) * (e.shiftKey ? 15 : 1)); }, { passive: false });
  el.addEventListener("keydown", (e) => {
    if (disabled(el)) return;
    const d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key];
    if (d) { e.preventDefault(); set(e.shiftKey ? value + d : Math.round(value / 15) * 15 + d * 15); }
    if (e.key === "Home") { e.preventDefault(); set(0); }
  });
}

/* ---- Scale: <div class="nk-scale" data-ticks="11" data-labels='["0","5","10"]'
   data-for="sliderId">. Ends and centre are majors (and every data-major-th
   tick); with data-for, ticks up to the slider's value light. ---- */
function enhanceScale(el) {
  if (!once(el, "nkScale")) return;
  const n = Math.max(2, Number(el.dataset.ticks) || 11);
  const every = Number(el.dataset.major) || 0;
  const labels = json(el.dataset.labels, []);
  const ticks = Array.from({ length: n }, (_, i) => {
    const major = i === 0 || i === n - 1 || (n % 2 && i === (n - 1) / 2) || (every && i % every === 0);
    const t = make("span", `nk-scale-tick${major ? " is-major" : ""}`);
    t.style.setProperty("--x", `${(i / (n - 1)) * 100}%`);
    return t;
  });
  const marks = labels.map((text, i) => { const l = make("span", "nk-scale-label", text); l.style.setProperty("--x", `${labels.length > 1 ? (i / (labels.length - 1)) * 100 : 50}%`); return l; });
  el.replaceChildren(...ticks, ...marks);
  el.setAttribute("aria-hidden", "true");
  const input = el.dataset.for && document.getElementById(el.dataset.for);
  if (!input) return;
  const sync = () => {
    const f = (Number(input.value) - Number(input.min || 0)) / ((Number(input.max || 100) - Number(input.min || 0)) || 1);
    ticks.forEach((t, i) => t.classList.toggle("is-on", i / (n - 1) <= f + 1e-6));
    marks.forEach((l, i) => l.classList.toggle("is-on", Math.abs((labels.length > 1 ? i / (labels.length - 1) : 0.5) - f) < 1e-6));
  };
  input.addEventListener("input", sync);
  sync();
}

/* ---- Knob frame: notches around a range knob over its 270° sweep, with
   end labels (data-from / data-to). Notches up to the value light. ---- */
function enhanceKnobFrame(frame) {
  if (!once(frame, "nkKnobFrame")) return;
  const knob = frame.querySelector(".nk-knob");
  const n = Math.max(2, Number(frame.dataset.ticks) || 11);
  const size = knob && getComputedStyle(knob).getPropertyValue("--knob-size").trim();
  if (size) frame.style.setProperty("--knob-size", size);
  const notches = Array.from({ length: n }, (_, i) => {
    const s = make("span", `nk-knob-notch${i === 0 || i === n - 1 || (n % 2 && i === (n - 1) / 2) ? " is-major" : ""}`);
    s.style.setProperty("--a", `${-135 + (270 * i) / (n - 1)}deg`);
    s.setAttribute("aria-hidden", "true");
    return s;
  });
  frame.prepend(...notches);
  for (const [key, cls] of [["from", "is-from"], ["to", "is-to"]]) if (frame.dataset[key] != null) frame.append(make("span", `nk-knob-end ${cls}`, frame.dataset[key]));
  if (!knob) return;
  const sync = () => {
    const min = Number(knob.dataset.min ?? 0), max = Number(knob.dataset.max ?? 100);
    const f = (Number(knob.dataset.value ?? min) - min) / ((max - min) || 1);
    notches.forEach((s, i) => s.classList.toggle("is-on", i / (n - 1) <= f + 1e-6));
  };
  knob.addEventListener("nk:change", sync);
  requestAnimationFrame(sync);
}

/* ---- Scrub field: <label class="nk-scrub" data-min data-max data-step>
   <span class="nk-scrub-label">…</span><input value="…"></label>. Drag the
   label sideways (Shift ×0.1, Ctrl ×10), or type; arrows step. A finite
   range sweeps in 200px. ---- */
function enhanceScrub(box) {
  if (!once(box, "nkScrub")) return;
  const input = box.querySelector("input");
  const label = box.querySelector(".nk-scrub-label");
  if (!input || !label) return;
  const d = box.dataset;
  const m = valueModel(box, { min: d.min != null ? 0 : -Infinity, max: d.max != null ? 100 : Infinity, step: 0.01 });
  const finite = Number.isFinite(m.min) && Number.isFinite(m.max);
  input.inputMode = "decimal";
  input.setAttribute("role", "spinbutton");
  if (finite) { input.setAttribute("aria-valuemin", String(m.min)); input.setAttribute("aria-valuemax", String(m.max)); }
  if (!input.hasAttribute("aria-label")) input.setAttribute("aria-label", label.textContent.trim());
  let value = NaN;
  const set = (v, announce = true) => {
    if (!Number.isFinite(v)) v = value;
    v = Number(Math.min(m.max, Math.max(m.min, Math.round(v / m.step) * m.step)).toFixed(m.decimals));
    const changed = v !== value;
    value = v;
    input.value = v.toFixed(m.decimals);
    input.setAttribute("aria-valuenow", String(v));
    if (finite) box.style.setProperty("--f", String((v - m.min) / m.span));
    if (changed && announce) { emit(box, "nk:change", { value: v }); input.dispatchEvent(new Event("change", { bubbles: true })); }
  };
  set(Number(input.value), false);
  box.nkSet = (v) => set(Number(v), false);
  let base = null;
  // A drag must not also focus the field (the <label> would): drag() swallows
  // the click that ends it; a plain click still focuses.
  drag(box, {
    handle: label, threshold: 3, cls: "is-scrubbing",
    start: (e) => { if (input.disabled) return false; e.preventDefault(); base = { d: 0, v: value, k: 1 }; },
    move: (e, dx) => {
      document.body.classList.add("nk-scrubbing");
      const k = e.shiftKey ? 0.1 : e.ctrlKey ? 10 : 1;
      if (k !== base.k) base = { d: dx, v: value, k };
      set(base.v + (dx - base.d) * (finite ? m.span / 200 : m.step) * k);
    },
    end: () => document.body.classList.remove("nk-scrubbing"),
  });
  input.addEventListener("change", (e) => { if (e.isTrusted) set(Number(input.value)); });
  input.addEventListener("keydown", (e) => {
    const k = { ArrowUp: 1, ArrowDown: -1 }[e.key];
    if (k) { e.preventDefault(); set(value + k * m.step * (e.shiftKey ? 0.1 : e.ctrlKey ? 10 : 1)); }
    if (e.key === "Enter") { set(Number(input.value)); input.select(); }
    if (e.key === "Escape") { input.value = value.toFixed(m.decimals); input.blur(); }
  });
}

/* ---- Tabs: .nk-tabs with role="tab" buttons (aria-controls → panel).
   Click or arrows select (Home/End jump); panels follow. ---- */
function enhanceTabs(box) {
  if (!once(box, "nkTabs")) return;
  const list = box.querySelector(".nk-tabs-list");
  if (!list) return;
  list.setAttribute("role", "tablist");
  const tabs = [...list.querySelectorAll(".nk-tab")];
  if (!tabs.length) return;
  const available = t => !disabled(t) && !t.hidden;
  const choose = (tab, announce = true) => {
    if (announce && (!available(tab) || tab.getAttribute("aria-selected") === "true")) return;
    for (const t of tabs) {
      const on = t === tab;
      t.setAttribute("role", "tab");
      t.setAttribute("aria-selected", String(on));
      t.tabIndex = on ? 0 : -1;
      const panel = t.getAttribute("aria-controls") && document.getElementById(t.getAttribute("aria-controls"));
      if (panel) { panel.setAttribute("role", "tabpanel"); panel.hidden = !on; panel.tabIndex = 0; if (t.id) panel.setAttribute("aria-labelledby", t.id); }
    }
    if (announce) emit(box, "nk:change", { value: tab.dataset.value ?? tab.getAttribute("aria-controls") ?? tabs.indexOf(tab) });
  };
  choose(tabs.find(t => !t.hidden && t.getAttribute("aria-selected") === "true") ?? tabs.find(available), false);
  bankKeys(list, tabs, "aria-selected", choose);
  for (const tab of tabs) tab.addEventListener("click", () => choose(tab));
  box.nkSet = (v) => { const t = tabs.find((t) => (t.dataset.value ?? t.getAttribute("aria-controls")) === v); if (t) choose(t, false); };
}

/* ---- Combobox: <label class="nk-input nk-combobox"><input list="id"></label>
   with a <datalist id>. Shows matching options in the kit's menu. ---- */
let comboId = 0;
function enhanceCombobox(box) {
  if (!once(box, "nkCombo")) return;
  const input = box.querySelector("input[list]");
  const source = input && document.getElementById(input.getAttribute("list"));
  if (!source) return;
  input.removeAttribute("list");          // the kit's menu replaces the browser's own
  input.autocomplete = "off";
  const id = `nk-combo-${++comboId}`;
  const menu = make("div", "nk-sel-menu");
  menu.id = `${id}-menu`;
  menu.popover = "manual";
  menu.setAttribute("role", "listbox");
  box.after(menu);   // in the tree beside its field (the top layer shows it anyway), so it leaves with it
  follow(menu, box);
  input.setAttribute("role", "combobox");
  input.setAttribute("aria-autocomplete", "list");
  input.setAttribute("aria-controls", menu.id);
  input.setAttribute("aria-expanded", "false");
  const strict = box.dataset.strict != null;
  const locked = () => input.readOnly || disabled(input) || disabled(box);
  let last = input.value, active = -1, items = [];
  const options = () => [...source.options].filter(o => !o.matches(":disabled")).map((o) => ({ value: o.value, label: o.label && o.label !== o.value ? o.label : "" }));
  const highlight = (i) => {
    active = i;
    items.forEach((el, j) => el.toggleAttribute("data-highlighted", j === i));
    if (items[i]) {
      input.setAttribute("aria-activedescendant", items[i].id);
      if (menu.matches(":popover-open")) items[i].scrollIntoView({ block: "nearest" });
    }
    else input.removeAttribute("aria-activedescendant");
  };
  const mark = (text, q) => {
    const span = make("span", "nk-sel-item-label");
    const at = q ? text.toLowerCase().indexOf(q) : -1;
    if (at < 0) span.textContent = text;
    else span.append(text.slice(0, at), make("mark", "", text.slice(at, at + q.length)), text.slice(at + q.length));
    return span;
  };
  const render = () => {
    const q = input.value.trim().toLowerCase();
    const found = options().filter((o) => !q || o.value.toLowerCase().includes(q) || o.label.toLowerCase().includes(q));
    items = found.map((o, i) => {
      const item = make("div", "nk-sel-item");
      item.id = `${id}-o${i}`;
      item.setAttribute("role", "option");
      item.dataset.value = o.value;
      item.setAttribute("aria-selected", String(o.value === input.value));
      if (o.value === input.value) item.setAttribute("data-selected", "");
      if (o.label) { item.classList.add("is-two-line"); const t = make("span", "nk-sel-item-text"); t.append(mark(o.value, q), make("span", "nk-sel-item-desc", o.label)); item.append(t); }
      else item.append(mark(o.value, q));
      item.append(pathIcon(CHECK, "nk-sel-check"));
      return item;
    });
    menu.replaceChildren(...(items.length ? items : [make("div", "nk-sel-empty", strict ? "Nothing matches" : "No match — Enter keeps what you typed")]));
    // Enter should preserve an exact match even after an earlier substring hit.
    const exact = found.findIndex(o => o.value === input.value);
    highlight(exact >= 0 ? exact : items.length && q ? 0 : -1);
  };
  const open = () => {
    if (locked()) return close();
    render();
    if (!menu.matches(":popover-open")) menu.showPopover();
    box.dataset.state = "open";
    input.setAttribute("aria-expanded", "true");
    place(menu, box);
    items[active]?.scrollIntoView({ block: "nearest" });
  };
  const close = () => {
    if (menu.matches(":popover-open")) menu.hidePopover();
    box.dataset.state = "closed";
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
  };
  const commit = (v) => {
    if (locked()) return close();
    const known = options().some((o) => o.value === v);
    if (strict && !known) v = last;
    input.value = v;
    if (v !== last) { last = v; input.dispatchEvent(new Event("change", { bubbles: true })); emit(input, "nk:change", { value: v }); }
    close();
  };
  box.nkSet = (v) => {
    input.value = last = String(v ?? "");
    if (menu.matches(":popover-open")) open();
  };
  box.nkRefresh = () => { last = input.value; close(); };
  input.addEventListener("focus", open);
  input.addEventListener("input", open);
  input.addEventListener("blur", () => commit(input.value));
  input.addEventListener("keydown", (e) => {
    if (e.isComposing || locked()) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!menu.matches(":popover-open")) {
        open();
        if (active >= 0) return;   // preserve a match, otherwise honor the opening arrow
      }
      if (items.length) {
        const from = active < 0 && e.key === "ArrowUp" ? 0 : active;
        highlight((from + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length);
      }
    } else if (e.key === "Enter") {
      if (menu.matches(":popover-open")) { e.preventDefault(); commit(items[active]?.dataset.value ?? input.value); }
    } else if (e.key === "Escape") {
      if (menu.matches(":popover-open")) { e.preventDefault(); close(); }
    }
  });
  menu.addEventListener("pointerdown", (e) => e.preventDefault());   // keep focus in the field
  menu.addEventListener("click", (e) => { const item = e.target.closest(".nk-sel-item"); if (item) commit(item.dataset.value); });
  menu.addEventListener("pointermove", (e) => { const item = e.target.closest(".nk-sel-item"); if (item) highlight(items.indexOf(item)); });
}

/* ---- Command palette: dialog.nk-command, opened by [data-command="id"]
   or Ctrl/⌘ + data-hotkey. Filters as you type; Enter runs. ---- */
function enhanceCommand(d) {
  if (!once(d, "nkCommand")) return;
  const input = d.querySelector(".nk-command-search input");
  const list = d.querySelector(".nk-command-list");
  if (!input || !list) return;
  const all = () => [...list.querySelectorAll(".nk-command-item")];
  for (const item of all()) { item.tabIndex = -1; item.dataset.text ??= item.querySelector("span")?.textContent.trim() ?? item.textContent.trim(); }
  input.setAttribute("role", "combobox");
  input.setAttribute("aria-expanded", "true");
  list.setAttribute("role", "listbox");
  const empty = make("div", "nk-command-empty", "No command matches");
  empty.hidden = true;
  list.append(empty);
  let active = null;
  const highlight = (item) => {
    active = item;
    for (const el of all()) el.toggleAttribute("data-highlighted", el === item);
    item?.scrollIntoView({ block: "nearest" });
  };
  const visible = () => all().filter((el) => !el.hidden);
  const filter = () => {
    const q = input.value.trim().toLowerCase();
    for (const item of all()) {
      const text = item.dataset.text, at = q ? text.toLowerCase().indexOf(q) : -1;
      item.hidden = q !== "" && at < 0 && !(item.dataset.keywords ?? "").toLowerCase().includes(q);
      const span = item.querySelector("span");
      if (span) { span.textContent = ""; if (at < 0) span.textContent = text; else span.append(text.slice(0, at), make("mark", "", text.slice(at, at + q.length)), text.slice(at + q.length)); }
    }
    // a group heading hides when nothing under it is left
    let group = null, any = false;
    for (const el of list.children) {
      if (el.classList.contains("nk-command-group")) { if (group) group.hidden = !any; group = el; any = false; }
      else if (el.classList.contains("nk-command-item") && !el.hidden) any = true;
    }
    if (group) group.hidden = !any;
    empty.hidden = visible().length > 0;
    highlight(visible()[0] ?? null);
  };
  const run = (item) => { if (!item) return; d.close(); emit(item, "nk:confirm", { action: item.dataset.action ?? item.dataset.text }); };
  d.addEventListener("toggle", (e) => { if (e.newState === "open") { input.value = ""; filter(); input.focus(); } });
  input.addEventListener("input", filter);
  input.addEventListener("keydown", (e) => {
    const v = visible(), i = v.indexOf(active);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (v.length) highlight(v[(i + (e.key === "ArrowDown" ? 1 : -1) + v.length) % v.length]); }
    if (e.key === "Enter") { e.preventDefault(); run(active); }
  });
  list.addEventListener("pointermove", (e) => { const item = e.target.closest(".nk-command-item"); if (item && item !== active) highlight(item); });
  list.addEventListener("click", (e) => run(e.target.closest(".nk-command-item")));
  d.addEventListener("click", (e) => { if (e.target === d) d.close(); });   // the backdrop
  if (d.dataset.hotkey) {
    const key = d.dataset.hotkey.toLowerCase();
    document.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === key) { e.preventDefault(); d.open ? d.close() : d.showModal(); }
    });
  }
}
function enhanceCommandTrigger(btn) {
  if (!once(btn, "nkCommandBtn")) return;
  btn.addEventListener("click", () => document.getElementById(btn.dataset.command)?.showModal());
}

/* ---- Context menu: [data-context-menu="id"] opens that .nk-menu at the
   pointer on right-click or a long press (or the menu key / Shift+F10,
   beside the element).
   Items emit nk:confirm with data-action and the element in detail.target. ---- */
function enhanceContextMenu(area) {
  if (!once(area, "nkContext")) return;
  const menu = document.getElementById(area.dataset.contextMenu);
  if (!menu) return;
  // Manual, not auto: on Linux and macOS the menu opens on mouse-down, and
  // the browser's light dismiss would close it again on the mouse-up.
  menu.popover = "manual";
  menu.setAttribute("role", "menu");
  for (const item of menu.querySelectorAll(".nk-menu-item")) item.setAttribute("role", "menuitem");
  const open = (cx, cy) => {
    if (disabled(area) || !area.isConnected || !menu.isConnected) return;
    menu.nkTarget = area;
    if (!menu.matches(":popover-open")) { menu.nkReturn = document.activeElement; menu.showPopover(); }   // re-aiming an open menu keeps where focus came from
    const r = area.getBoundingClientRect(), b = menu.getBoundingClientRect();
    menu.nkOrigin = r;
    const x = cx || r.left + 12, y = cy || r.top + 12;   // keyboard-opened menus have no pointer
    menu.style.left = `${Math.max(8, Math.min(x, innerWidth - b.width - 8))}px`;
    menu.style.top = `${Math.max(8, Math.min(y, innerHeight - b.height - 8))}px`;
    menu.querySelector(".nk-menu-item:not(:disabled, [hidden])")?.focus({ preventScroll: true });
  };
  area.addEventListener("contextmenu", (e) => { e.preventDefault(); open(e.clientX, e.clientY); });
  area.addEventListener("keydown", (e) => {
    if (e.key !== "ContextMenu" && !(e.shiftKey && e.key === "F10")) return;
    e.preventDefault();
    open();
  });
  // A finger has no right button: a long press opens the menu (iOS never
  // sends contextmenu for one), and the lift that ends it is not a tap.
  let press = null;
  area.addEventListener("pointerdown", (e) => {
    clearTimeout(press?.timer);
    press = null;
    if (e.pointerType === "mouse" || !e.isPrimary || disabled(area)) return;
    press = { id: e.pointerId, x: e.clientX, y: e.clientY, opened: false };
    press.timer = setTimeout(() => { press.opened = true; open(press.x, press.y); }, LONG_PRESS_MS);
  });
  const cancel = () => { clearTimeout(press?.timer); press = null; };
  area.addEventListener("pointermove", (e) => {
    if (press?.id === e.pointerId && !press.opened && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 8) cancel();
  });
  for (const type of ["pointerup", "pointercancel"]) area.addEventListener(type, (e) => {
    if (press?.id === e.pointerId && (!press.opened || e.type === "pointercancel")) cancel();
  });
  area.addEventListener("click", (e) => { if (press?.opened) { e.preventDefault(); e.stopPropagation(); } press = null; }, true);
  if (!once(menu, "nkContextMenu")) return;
  const close = () => { if (menu.matches(":popover-open")) menu.hidePopover(); };
  const outside = (e) => {
    if (menu.contains(e.target)) return;
    menu.nkReturn = null;
    close();
  };
  const moved = () => {
    // Focusing a row can queue a scroll event before its menu opens.
    const r = menu.nkTarget?.getBoundingClientRect();
    if (!r || r.left !== menu.nkOrigin.left || r.top !== menu.nkOrigin.top) close();
  };
  menu.addEventListener("toggle", (e) => {
    const open = e.newState === "open";
    for (const [t, type, fn, opt] of [[document, "pointerdown", outside, true], [window, "blur", close], [window, "resize", close], [document, "scroll", moved, true]]) (open ? t.addEventListener : t.removeEventListener).call(t, type, fn, opt);
    if (!open) menu.nkReturn?.focus?.({ preventScroll: true });
  });
  menu.addEventListener("keydown", (e) => { if (!menuKeys(menu, e) && (e.key === "Escape" || e.key === "Tab")) { e.preventDefault(); close(); } });
  menu.addEventListener("click", (e) => {
    const item = e.target.closest(".nk-menu-item");
    if (!item || disabled(item) || item.hidden || !menu.matches(":popover-open")) return;
    emit(item, "nk:confirm", { action: item.dataset.action ?? item.textContent.trim(), target: menu.nkTarget });
    close();
  });
}

/* ---- Dynamic buttons: data-icon adds that icon (it slides in on hover), with
   a motion that suits it unless data-motion says otherwise. A danger button
   without an icon gets the bin. ---- */
const ICON_MOTION = { trash: "shake", refresh: "spin", settings: "spin", "arrow-right": "nudge", "arrow-up": "lift", send: "nudge", external: "nudge", play: "nudge", plus: "pop", check: "pop", copy: "pop", download: "drop", upload: "lift" };
function enhanceButton(btn) {
  if (!once(btn, "nkButton")) return;
  const name = btn.dataset.icon || (btn.classList.contains("is-danger") ? "trash" : "");
  if (!name || btn.querySelector(":scope > .nk-button-icon")) return;
  const glyph = icon(name, "nk-button-icon");
  if (btn.dataset.iconSide === "end") btn.append(glyph);
  else btn.prepend(glyph);
  if (!btn.dataset.motion) btn.dataset.motion = ICON_MOTION[name] ?? "pop";
}

/* ---- Input group: the clear button empties its field and hands focus back. ---- */
function enhanceInputClear(btn) {
  if (!once(btn, "nkClear")) return;
  btn.type = "button";
  // An empty hint enables :placeholder-shown even after a direct value assignment.
  const field = btn.closest(".nk-input")?.querySelector("input");
  if (field && !field.hasAttribute("placeholder")) field.placeholder = "";
  btn.addEventListener("click", () => {
    const input = btn.closest(".nk-input")?.querySelector("input");
    if (!input || input.matches(":disabled") || input.readOnly || !input.value) return;
    input.value = "";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.focus();
  });
}

/* ---- Toolbar: one Tab stop, arrows move between its controls. ---- */
function enhanceToolbar(bar) {
  if (!once(bar, "nkToolbar")) return;
  bar.setAttribute("role", "toolbar");
  const controls = () => [...bar.querySelectorAll("button, [role='slider'], input, select")].filter((el) => !el.disabled && el.closest(".nk-toolbar") === bar && !el.closest("[popover]"));
  const rove = (to) => controls().forEach((el) => { el.tabIndex = el === to ? 0 : -1; });
  rove(controls()[0]);
  bar.addEventListener("focusin", (e) => { if (controls().includes(e.target)) rove(e.target); });
  bar.addEventListener("keydown", (e) => {
    // controls that use the arrows themselves keep them
    if (e.target.matches("input, select, [role='slider'], .nk-segmented-btn, .nk-choice *")) return;
    const list = controls(), i = list.indexOf(e.target);
    const j = i < 0 ? null : arrowIndex(e, i, list.length, { axis: "x", rtl: isRtl(bar) });
    if (j == null) return;
    e.preventDefault();
    list[j].focus();
  });
}

/* ---- Colour maths: HSV ⇄ hex (and RGB, below). ---- */
const hsvToHex = (h, s, v) => {
  const f = (n) => { const k = (n + h / 60) % 6; return Math.round(255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1)))); };
  return `#${[f(5), f(3), f(1)].map((x) => x.toString(16).padStart(2, "0")).join("")}`;
};
const hexToHsv = (hex) => {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  let x = m[1]; if (x.length === 3) x = [...x].map((c) => c + c).join("");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
  const h = d === 0 ? 0 : max === r ? 60 * (((g - b) / d) % 6) : max === g ? 60 * ((b - r) / d + 2) : 60 * ((r - g) / d + 4);
  return { h: (h + 360) % 360, s: max ? d / max : 0, v: max };
};
/* ---- Colour picker: <div class="nk-colour" data-value="#e54866">, with
   data-was (the "was" lens, default the first value) and data-mode="rgb".
   Hue is a dial of lamps, saturation/brightness a window in its cap; the
   readings (was/now, hex, HSB | RGB, scrubs) sit beside it, or under it with
   .is-compact. Only the hex leaves, as nk:change; el.nkSet(hex) moves it. ---- */
const LAMPS = 48;
const hexToRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const rgbToHex = (r, g, b) => `#${[r, g, b].map((x) => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, "0")).join("")}`;
function enhanceColour(box) {
  if (!once(box, "nkColour")) return;
  let c = hexToHsv(box.dataset.value ?? "#e54866") ?? { h: 348, s: 0.69, v: 0.9 };
  const initial = { ...c };
  // A grey value has no hue. Keep the last meaningful angle for the
  // next saturation edit, regardless of which input produced the grey.
  const readHex = (value) => {
    const n = hexToHsv(String(value));
    if (n && !n.s) n.h = c.h;
    return n;
  };
  let was = hexToHsv(box.dataset.was ?? "") ? box.dataset.was.toLowerCase() : hsvToHex(c.h, c.s, c.v);
  let mode = box.dataset.mode === "rgb" ? "rgb" : "hsb";

  // the dial: a bezel of lamps, the hue thumb, the cap with its window
  const dial = make("div", "nk-colour-dial"), cap = make("div", "nk-colour-cap");
  const area = make("div", "nk-colour-area"), at = make("span", "nk-colour-thumb"), rt = make("span", "nk-colour-ring-thumb");
  const lamps = Array.from({ length: LAMPS }, (_, i) => {
    const l = make("i", "nk-colour-lamp");
    l.style.setProperty("--a", `${(i * 360) / LAMPS}deg`); l.style.setProperty("--lh", String((i * 360) / LAMPS));
    return l;
  });
  area.append(at); cap.append(area); dial.append(...lamps, rt, cap);
  // Keep the two controls separate in the accessibility tree.
  rt.tabIndex = area.tabIndex = 0;
  rt.setAttribute("role", "slider"); rt.setAttribute("aria-label", "Hue"); rt.setAttribute("aria-valuemin", "0"); rt.setAttribute("aria-valuemax", "359");
  area.setAttribute("role", "slider"); area.setAttribute("aria-label", "Saturation and brightness");
  area.setAttribute("aria-valuemin", "0"); area.setAttribute("aria-valuemax", "100");

  // the readings
  const readings = make("div", "nk-colour-readings");
  const lensBox = make("div", "nk-colour-lenses"), wasLens = make("button", "nk-colour-lens"), nowLens = make("span", "nk-colour-lens");
  wasLens.type = "button"; wasLens.append(make("span", "", "WAS")); nowLens.append(make("span", "", "NOW"));
  nowLens.setAttribute("role", "img");
  lensBox.append(wasLens, nowLens);
  const row = make("div", "nk-colour-row"), field = make("label", "nk-input is-small"), hex = make("input");
  hex.spellcheck = false; hex.setAttribute("aria-label", "Hex colour"); hex.maxLength = 7;
  field.append(hex); row.append(field);
  if ("EyeDropper" in window) {
    const drop = make("button", "nk-icon-button");
    drop.type = "button"; drop.setAttribute("aria-label", "Pick a colour from the screen"); drop.dataset.tooltip = "Pick from the screen";
    drop.append(icon("pipette"));
    drop.addEventListener("click", async () => { try { const r = await new window.EyeDropper().open(); const n = readHex(r.sRGBHex); if (n) { c = n; paint(); } } catch {} });
    row.append(drop);
  }
  const modes = make("div", "nk-choice");
  modes.setAttribute("role", "radiogroup"); modes.setAttribute("aria-label", "Channels");
  for (const [v, label] of [["hsb", "HSB"], ["rgb", "RGB"]]) {
    const b = make("button", "nk-choice-btn", label);
    b.type = "button"; b.setAttribute("role", "radio"); b.dataset.value = v;
    b.setAttribute("aria-checked", String(v === mode)); b.tabIndex = v === mode ? 0 : -1;
    modes.append(b);
  }
  const scrubSet = (name, chans) => {
    const set = make("div", "nk-colour-scrubs");
    set.dataset.mode = name;
    const fields = chans.map(([key, label, max]) => {
      const s = make("label", "nk-scrub");
      s.dataset.min = "0"; s.dataset.max = String(max); s.dataset.step = "1"; s.dataset.chan = key;
      const input = make("input"), track = make("i", "nk-colour-track");
      s.append(make("span", "nk-scrub-label", label), input, track);
      set.append(s);
      return s;
    });
    return { set, fields };
  };
  const hsb = scrubSet("hsb", [["h", "Hue", 359], ["s", "Saturation", 100], ["b", "Brightness", 100]]);
  const rgb = scrubSet("rgb", [["r", "Red", 255], ["g", "Green", 255], ["bl", "Blue", 255]]);
  readings.append(lensBox, row, modes, hsb.set, rgb.set);
  box.replaceChildren(dial, readings);
  enhance(readings);   // the choice and the scrubs are kit parts too

  const clamp01 = (x) => Math.max(0, Math.min(1, x));
  const showMode = () => { hsb.set.hidden = mode !== "hsb"; rgb.set.hidden = mode !== "rgb"; };
  const paint = (announce = true, typed = false) => {
    const value = hsvToHex(c.h, c.s, c.v), pure = `hsl(${c.h.toFixed(1)} 100% 50%)`;
    const changed = value !== box.dataset.value;
    box.dataset.value = value;
    // the ring: the lamps nearest the hue light, the thumb rides to it
    const at_ = (c.h / 360) * LAMPS;
    lamps.forEach((l, i) => { const d = Math.min(Math.abs(i - at_), LAMPS - Math.abs(i - at_)); l.style.setProperty("--lit", Math.max(0, 1 - d / 3.2).toFixed(3)); });
    dial.style.setProperty("--hue-a", `${c.h}deg`);
    rt.style.setProperty("--c", pure);
    area.style.setProperty("--h", c.h.toFixed(1));
    at.style.setProperty("--x", c.s); at.style.setProperty("--y", 1 - c.v); at.style.setProperty("--c", value);
    nowLens.style.setProperty("--c", value); nowLens.setAttribute("aria-label", `Now ${value}`);
    wasLens.style.setProperty("--c", was); wasLens.setAttribute("aria-label", `Go back to ${was}`);
    if (!typed) hex.value = value;
    // the readings, and what each channel does at this colour
    const [r, g, b] = hexToRgb(value);
    const H = Math.round(c.h) % 360, S = Math.round(c.s * 100), B = Math.round(c.v * 100);
    hsb.fields[0].nkSet?.(H); hsb.fields[1].nkSet?.(S); hsb.fields[2].nkSet?.(B);
    rgb.fields[0].nkSet?.(r); rgb.fields[1].nkSet?.(g); rgb.fields[2].nkSet?.(b);
    const track = (f, bg) => f.style.setProperty("--track-c", bg);
    track(hsb.fields[0], `linear-gradient(90deg, ${[0, 60, 120, 180, 240, 300, 360].map((x) => `hsl(${x} 90% 55%)`).join(", ")})`);
    track(hsb.fields[1], `linear-gradient(90deg, ${hsvToHex(c.h, 0, c.v)}, ${hsvToHex(c.h, 1, c.v)})`);
    track(hsb.fields[2], `linear-gradient(90deg, #000, ${hsvToHex(c.h, c.s, 1)})`);
    track(rgb.fields[0], `linear-gradient(90deg, ${rgbToHex(0, g, b)}, ${rgbToHex(255, g, b)})`);
    track(rgb.fields[1], `linear-gradient(90deg, ${rgbToHex(r, 0, b)}, ${rgbToHex(r, 255, b)})`);
    track(rgb.fields[2], `linear-gradient(90deg, ${rgbToHex(r, g, 0)}, ${rgbToHex(r, g, 255)})`);
    rt.setAttribute("aria-valuenow", String(H)); rt.setAttribute("aria-valuetext", `hue ${H}°`);
    area.setAttribute("aria-valuenow", String(S));
    area.setAttribute("aria-valuetext", `saturation ${S}%, brightness ${B}%`);
    if (announce && changed) emit(box, "nk:change", { value });
  };

  // the ring: drag it (not the cap), scroll it, or arrows when focused
  const hueAt = (e) => { const r = dial.getBoundingClientRect(); return (Math.atan2(e.clientX - (r.left + r.width / 2), -(e.clientY - (r.top + r.height / 2))) * 180 / Math.PI + 360) % 360; };
  drag(dial, {
    start: (e) => {
      if (e.target.closest(".nk-colour-cap")) return false;
      rt.focus({ preventScroll: true }); c.h = hueAt(e); paint();
    },
    move: (e) => { c.h = hueAt(e); paint(); },
  });
  dial.addEventListener("wheel", (e) => { e.preventDefault(); c.h = (c.h + Math.sign(e.deltaY || e.deltaX) * (e.shiftKey ? 15 : 2) + 360) % 360; paint(); }, { passive: false });
  rt.addEventListener("keydown", (e) => {
    if (e.key === "Home" || e.key === "End") {
      e.preventDefault(); c.h = e.key === "Home" ? 0 : 359; paint(); return;
    }
    const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 30, PageDown: -30 }[e.key];
    if (d == null) return;
    e.preventDefault(); c.h = (c.h + d * (e.shiftKey && Math.abs(d) === 1 ? 15 : 1) + 360) % 360; paint();
  });
  // the window
  drag(area, {
    cls: "is-dragging",
    start: (e) => { area.focus({ preventScroll: true }); pickSV(e); },
    move: (e) => pickSV(e),
  });
  const pickSV = (e) => { const r = area.getBoundingClientRect(); c.s = clamp01((e.clientX - r.left) / r.width); c.v = 1 - clamp01((e.clientY - r.top) / r.height); paint(); };
  area.addEventListener("keydown", (e) => {
    if (e.key === "Home" || e.key === "End") {
      e.preventDefault(); c.s = e.key === "Home" ? 0 : 1; paint(); return;
    }
    const k = e.shiftKey ? 0.1 : 0.01;
    const d = { ArrowLeft: [-k, 0], ArrowRight: [k, 0], ArrowUp: [0, k], ArrowDown: [0, -k] }[e.key];
    if (d) { e.preventDefault(); e.stopPropagation(); c.s = clamp01(c.s + d[0]); c.v = clamp01(c.v + d[1]); paint(); }
  });
  // the readings speak to the colour; their own events stop here
  wasLens.addEventListener("click", () => { const n = readHex(was); if (n) { c = n; paint(); } });
  hex.addEventListener("input", () => { const n = readHex(hex.value); if (n && hex.value.trim().replace("#", "").length === 6) { c = n; paint(true, true); } });
  hex.addEventListener("change", () => { c = readHex(hex.value) ?? c; paint(); });
  readings.addEventListener("nk:change", (e) => {
    e.stopPropagation();
    if (e.target === modes) { mode = e.detail.value; box.dataset.mode = mode; showMode(); return; }
    const chan = e.target.dataset?.chan, v = Number(e.detail.value);
    if (!chan || !Number.isFinite(v)) return;
    if (chan === "h") c.h = v; else if (chan === "s") c.s = v / 100; else if (chan === "b") c.v = v / 100;
    else {
      const [r, g, b] = hexToRgb(hsvToHex(c.h, c.s, c.v));
      c = readHex(rgbToHex(chan === "r" ? v : r, chan === "g" ? v : g, chan === "bl" ? v : b)) ?? c;
    }
    paint();
  });
  box.nkSet = (v) => { const n = readHex(v); if (n) { c = n; paint(false); } };
  box.nkRefresh = () => { c = { ...initial }; paint(false); };
  showMode();
  paint(false);
}

/* ---- Calendar: .nk-calendar data-value="2026-09-27" (or data-mode="range"
   with data-from / data-to), data-min / data-max, data-week-start (0 = Sunday,
   default 1). Values are ISO dates; nk:change carries { value } or
   { from, to }. ---- */
const iso = (d) => `${String(d.getFullYear()).padStart(4, "0")}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
// Keep calendar days local across daylight saving changes and years 1–99.
function localDay(year, month, day) {
  const d = new Date(0);
  d.setFullYear(year, month, day);
  d.setHours(0, 0, 0, 0);
  return d;
}
function parseIso(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s ?? "");
  if (!m || +m[1] === 0) return null;
  const d = localDay(+m[1], +m[2] - 1, +m[3]);
  return iso(d) === s ? d : null;
}
const addDays = (d, n) => localDay(d.getFullYear(), d.getMonth(), d.getDate() + n);
function addMonths(d, n) {
  const y = d.getFullYear(), m = d.getMonth() + n;
  const last = localDay(y, m + 1, 0).getDate();
  return localDay(y, m, Math.min(d.getDate(), last));
}
function enhanceCalendar(cal) {
  if (!once(cal, "nkCalendar")) return;
  const range = cal.dataset.mode === "range";
  const weekStart = /^[0-6]$/.test(cal.dataset.weekStart) ? Number(cal.dataset.weekStart) : 1;
  const min = parseIso(cal.dataset.min) ?? localDay(1, 0, 1);
  const max = parseIso(cal.dataset.max) ?? localDay(9999, 11, 31);
  const limit = d => d < min ? min : d > max ? max : d;
  const locale = cal.dataset.locale || document.documentElement.lang || undefined;
  let value = parseIso(cal.dataset.value), from = parseIso(cal.dataset.from), to = parseIso(cal.dataset.to);
  let focus = limit(value ?? from ?? addDays(new Date(), 0));
  let view = localDay(focus.getFullYear(), focus.getMonth(), 1);
  const head = make("div", "nk-cal-head"), title = make("span", "nk-cal-title");
  title.setAttribute("aria-live", "polite");
  const prev = make("button", "nk-cal-nav"), next = make("button", "nk-cal-nav is-next");
  prev.type = next.type = "button";
  prev.setAttribute("aria-label", "Previous month"); next.setAttribute("aria-label", "Next month");
  const controls = make("div", "nk-cal-controls");
  controls.append(prev, next);
  head.append(title, controls);
  const grid = make("div", "nk-cal-grid");
  grid.setAttribute("role", "grid");
  if (range) grid.setAttribute("aria-multiselectable", "true");
  cal.replaceChildren(head, grid);
  const shortDay = new Intl.DateTimeFormat(locale, { weekday: "narrow" });
  const weekday = new Intl.DateTimeFormat(locale, { weekday: "long" });
  const fullDate = new Intl.DateTimeFormat(locale, { dateStyle: "full" });
  const month = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" });
  const out = (d) => d < min || d > max;
  const same = (a, b) => a && b && a.getTime() === b.getTime();
  const row = () => {
    const r = make("div", "nk-cal-week");
    r.setAttribute("role", "row");
    return r;
  };
  const headers = row();
  for (let i = 0; i < 7; i++) {
    const date = new Date(2024, 0, 7 + ((i + weekStart) % 7));
    const c = make("span", "nk-cal-wd", shortDay.format(date));
    c.setAttribute("role", "columnheader");
    c.setAttribute("aria-label", weekday.format(date));
    headers.append(c);
  }
  grid.append(headers);
  const render = () => {
    if (title.textContent !== month.format(view)) {
      title.replaceChildren(...month.formatToParts(view).map((part) => part.type === "year" ? make("span", "nk-cal-year", part.value) : document.createTextNode(part.value)));
      grid.setAttribute("aria-label", title.textContent);
    }
    prev.setAttribute("aria-disabled", String(addDays(view, -1) < min));
    next.setAttribute("aria-disabled", String(addMonths(view, 1) > max));
    const first = addDays(view, -((view.getDay() - weekStart + 7) % 7));
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const weeks = Array.from({ length: 6 }, row);
    for (let i = 0; i < 42; i++) {
      const d = addDays(first, i), b = make("button", "nk-cal-day", String(d.getDate()));
      b.type = "button";
      b.dataset.date = iso(d);
      b.tabIndex = same(d, focus) ? 0 : -1;
      b.disabled = !!out(d);
      b.setAttribute("aria-label", fullDate.format(d));
      if (d.getMonth() !== view.getMonth()) b.classList.add("is-other");
      if (same(d, today)) { b.classList.add("is-today"); b.setAttribute("aria-current", "date"); }
      const chosen = range ? same(d, from) || same(d, to) : same(d, value);
      const inside = range && from && to && d > from && d < to;
      const cell = make("div");
      cell.setAttribute("role", "gridcell");
      cell.setAttribute("aria-selected", String(!!(chosen || inside)));
      if (inside) b.classList.add("is-in");
      cell.append(b);
      weeks[Math.floor(i / 7)].append(cell);
    }
    grid.replaceChildren(headers, ...weeks);
  };
  const moveTo = (d, keepFocus = true) => {
    focus = limit(d);
    view = localDay(focus.getFullYear(), focus.getMonth(), 1);
    render();
    if (keepFocus) grid.querySelector('.nk-cal-day[tabindex="0"]:enabled')?.focus();
  };
  const choose = (d) => {
    if (!d || out(d)) return;
    if (range) {
      if (!from || to || d < from) { from = d; to = null; } else to = d;
      cal.dataset.from = from ? iso(from) : ""; cal.dataset.to = to ? iso(to) : "";
      moveTo(d);
      if (to) emit(cal, "nk:change", { from: iso(from), to: iso(to) });
    } else {
      value = d; cal.dataset.value = iso(d); moveTo(d);
      emit(cal, "nk:change", { value: iso(d) });
    }
  };
  prev.addEventListener("click", () => { if (!disabled(prev)) moveTo(addMonths(focus, -1), false); });
  next.addEventListener("click", () => { if (!disabled(next)) moveTo(addMonths(focus, 1), false); });
  grid.addEventListener("focusin", (e) => {
    const day = e.target.closest(".nk-cal-day:enabled");
    if (!day || day.tabIndex === 0) return;
    for (const other of grid.querySelectorAll('[tabindex="0"]')) other.tabIndex = -1;
    day.tabIndex = 0;
    focus = parseIso(day.dataset.date);
  });
  grid.addEventListener("click", (e) => { const b = e.target.closest(".nk-cal-day"); if (b && !b.disabled) choose(parseIso(b.dataset.date)); });
  grid.addEventListener("keydown", (e) => {
    const rtl = isRtl(cal);
    const d = { ArrowLeft: rtl ? 1 : -1, ArrowRight: rtl ? -1 : 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    let t = null;
    if (d) t = addDays(focus, d);
    else if (e.key === "PageUp" || e.key === "PageDown") t = addMonths(focus, (e.key === "PageUp" ? -1 : 1) * (e.shiftKey ? 12 : 1));
    else if (e.key === "Home") t = addDays(focus, -((focus.getDay() - weekStart + 7) % 7));
    else if (e.key === "End") t = addDays(focus, 6 - ((focus.getDay() - weekStart + 7) % 7));
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); return choose(focus); }
    if (t) { e.preventDefault(); moveTo(t); }
  });
  cal.nkSet = (v) => {
    if (range) {
      from = parseIso(v?.from); to = parseIso(v?.to);
      cal.dataset.from = from ? iso(from) : ""; cal.dataset.to = to ? iso(to) : "";
    } else {
      value = parseIso(v);
      cal.dataset.value = value ? iso(value) : "";
    }
    moveTo((range ? from : value) ?? focus, grid.contains(document.activeElement));
  };
  render();
}

/* ---- Date picker: <label class="nk-input nk-datepicker"><input value="2026-09-27"></label>.
   A calendar button opens a calendar under the field; the field stays
   typeable (ISO). With data-range the field reads "2026-11-01 → 2026-11-07" and the
   calendar picks a range; the value is { from, to }, in nk:change's detail.value
   and for nkSet. ---- */
const parseDateRange = (s) => {
  const [a, b, more] = (s ?? "").match(/\d{4}-\d{2}-\d{2}/g) ?? [];
  if (!parseIso(a) || !parseIso(b) || more) return null;
  return a <= b ? { from: a, to: b } : { from: b, to: a };
};
const printDateRange = (v) => (v?.from && v?.to ? `${v.from} → ${v.to}` : "");
function dateCorrection(text, range) {
  for (const [date, year, month] of text.matchAll(/(\d{4})-(\d{2})-\d{2}/g)) {
    if (parseIso(date)) continue;
    if (+month < 1 || +month > 12) return "Choose a month from 01 to 12.";
    if (+year) return `Choose a day from 1 to ${localDay(+year, +month, 0).getDate()} for ${year}-${month}.`;
  }
  return range ? "Enter two valid dates in YYYY-MM-DD → YYYY-MM-DD format." : "Enter a valid date in YYYY-MM-DD format.";
}
let dateErrorId = 0;
function enhanceDatepicker(box) {
  if (!once(box, "nkDatepicker")) return;
  const input = box.querySelector("input");
  if (!input) return;
  const range = box.dataset.range != null;
  const min = parseIso(box.dataset.min), max = parseIso(box.dataset.max);
  let error;
  const report = (message) => {
    if (!message && !error) return;
    if (!error) {
      error = make("p", "nk-field-error");
      error.id = `nk-date-error-${++dateErrorId}`;
      error.setAttribute("aria-live", "polite");
      pop.after(error);
    }
    box.classList.toggle("has-error", !!message);
    error.hidden = !message;
    error.textContent = message;
    const ids = new Set((input.getAttribute("aria-describedby") || "").split(/\s+/).filter(Boolean));
    if (message) {
      ids.add(error.id);
      input.setAttribute("aria-invalid", "true");
    } else {
      ids.delete(error.id);
      input.removeAttribute("aria-invalid");
    }
    if (ids.size) input.setAttribute("aria-describedby", [...ids].join(" "));
    else input.removeAttribute("aria-describedby");
  };
  const read = () => {
    const text = input.value.trim();
    const value = range ? (text ? parseDateRange(text) : { from: null, to: null }) : text;
    if (!text) return { value };
    if (range ? !value : !parseIso(text)) return { message: dateCorrection(text, range) };
    if (min && (range ? value.from : value) < iso(min)) return { message: `Choose a date on or after ${iso(min)}.` };
    if (max && (range ? value.to : value) > iso(max)) return { message: `Choose a date on or before ${iso(max)}.` };
    return { value };
  };
  input.placeholder ||= range ? "YYYY-MM-DD → YYYY-MM-DD" : "YYYY-MM-DD";
  input.autocomplete = "off";
  const btn = make("button", "nk-datepicker-btn");
  btn.type = "button";
  btn.setAttribute("aria-label", range ? "Choose dates" : "Choose a date");
  btn.setAttribute("aria-haspopup", "dialog");
  btn.innerHTML = '<svg viewBox="0 0 24 24"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M8 3v4M16 3v4M4 10h16"/></svg>';
  box.append(btn);
  const pop = make("div", "nk-datepicker-pop");
  pop.popover = "auto";
  const cal = make("div", "nk-calendar");
  for (const k of ["min", "max", "weekStart", "locale"]) if (box.dataset[k]) cal.dataset[k] = box.dataset[k];
  if (range) {
    const v = parseDateRange(input.value);
    cal.dataset.mode = "range";
    if (v) { cal.dataset.from = v.from; cal.dataset.to = v.to; input.value = printDateRange(v); }
  } else cal.dataset.value = input.value;
  pop.append(cal);
  box.after(pop);
  anchorTo(pop, box);
  enhanceCalendar(cal);
  // the value both ways: a date string, or with data-range { from, to }
  const announce = (v) => emit(box, "nk:change", { value: v });
  btn.addEventListener("click", () => {
    if (input.matches(":disabled") || input.readOnly) return;
    if (pop.matches(":popover-open")) return pop.hidePopover();
    cal.nkSet(range ? parseDateRange(input.value) ?? {} : input.value);
    pop.showPopover();
    (cal.querySelector('.nk-cal-day[tabindex="0"]'))?.focus();
  });
  cal.addEventListener("nk:change", (e) => {
    e.stopPropagation();
    const v = range ? { from: e.detail.from, to: e.detail.to } : e.detail.value;
    report("");
    input.value = range ? printDateRange(v) : v;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    announce(v);
    pop.hidePopover();
    input.focus();
  });
  pop.addEventListener("keydown", (e) => { if (e.key === "Escape") { pop.hidePopover(); btn.focus(); } });
  input.addEventListener("input", () => {
    if (error && !error.hidden && !read().message) report("");
  });
  input.addEventListener("change", (e) => {
    if (!e.isTrusted) return;
    const { message, value } = read();
    report(message || "");
    if (message) return;
    input.value = range ? printDateRange(value) : value;
    announce(value);
  });
  box.nkRefresh = () => report(read().message || "");
  box.nkSet = (v) => { input.value = range ? printDateRange(v) : v ?? ""; box.nkRefresh(); };
}

/* ---- Range slider: .nk-range with two input[type=range]. Keeps them from
   crossing, paints the travel between, fills a sibling <output>. ---- */
function enhanceRange(box) {
  if (!once(box, "nkRange")) return;
  const [lo, hi] = box.querySelectorAll("input[type=range]");
  if (!lo || !hi) return;
  const out = box.parentElement?.querySelector("output");
  const unit = box.dataset.unit ?? "";
  let low, high;
  const sync = (moved) => {
    const min = Number(lo.min || 0), max = Number(lo.max || 100), span = max - min || 1;
    if (Number(lo.value) > Number(hi.value)) { if (moved === lo) lo.value = hi.value; else hi.value = lo.value; }
    box.style.setProperty("--lo", String(((lo.value - min) / span) * 100));
    box.style.setProperty("--hi", String(((hi.value - min) / span) * 100));
    // the upper thumb sits on top unless both are at the top end
    hi.style.zIndex = Number(hi.value) >= max && Number(lo.value) >= max ? "0" : "1";
    if (out) out.textContent = `${lo.value}–${hi.value}${unit}`;
    const changed = low !== lo.value || high !== hi.value;
    low = lo.value;
    high = hi.value;
    if (moved && changed) emit(box, "nk:change", { value: [Number(low), Number(high)] });
  };
  for (const input of [lo, hi]) {
    input.addEventListener("input", () => sync(input));
  }
  box.nkRefresh = () => sync();
  box.nkSet = (v) => { if (Array.isArray(v)) { lo.value = v[0]; hi.value = v[1]; sync(); } };
  sync();
}

/* ---- One-time code: .nk-otp data-length="6" (data-group="3" puts a
   separator every 3). Emits nk:change as it fills, nk:confirm when full. ---- */
function enhanceOtp(box) {
  if (!once(box, "nkOtp")) return;
  const n = Number(box.dataset.length) || 6, group = Number(box.dataset.group) || (n === 6 ? 3 : 0);
  const name = box.getAttribute("aria-label") || "Code";
  box.setAttribute("role", "group");
  const cells = Array.from({ length: n }, (_, i) => {
    const c = make("input");
    c.inputMode = box.dataset.alpha != null ? "text" : "numeric";
    // no maxLength: autofill drops the whole code into the first cell, and fill() spreads it
    c.autocomplete = i ? "off" : "one-time-code";
    c.setAttribute("aria-label", `${name}, character ${i + 1} of ${n}`);
    return c;
  });
  const parts = [];
  cells.forEach((c, i) => { if (group && i && i % group === 0) { const s = make("span", "nk-otp-sep"); s.setAttribute("aria-hidden", "true"); parts.push(s); } parts.push(c); });
  box.replaceChildren(...parts);
  const ok = (ch) => (box.dataset.alpha != null ? /^[0-9a-z]$/i.test(ch) : /^\d$/.test(ch));
  let previous = cells.map(() => "");
  const report = (notify = true) => {
    const next = cells.map(c => c.value);
    if (notify && next.every((ch, i) => ch === previous[i])) return;
    previous = next;
    const v = next.join("");
    box.dataset.value = v;
    box.classList.remove("has-error");
    if (!notify) return;
    emit(box, "nk:change", { value: v });
    if (v.length === n) emit(box, "nk:confirm", { action: v });
  };
  const fill = (from, text) => {
    const chars = [...text].filter(ok).slice(0, n);
    if (!chars.length) { cells[from].value = previous[from]; return; }
    if (chars.length === n) from = 0;
    chars.length = Math.min(chars.length, n - from);
    chars.forEach((ch, k) => { cells[from + k].value = ch; });
    cells[Math.min(n - 1, from + chars.length)].focus();
    report();
  };
  cells.forEach((c, i) => {
    c.addEventListener("input", e => {
      if (e.isComposing) return;
      if (!c.value) { report(); return; }
      fill(i, e.data?.length === 1 ? e.data : c.value);
    });
    c.addEventListener("paste", (e) => { e.preventDefault(); fill(i, e.clipboardData.getData("text")); });
    c.addEventListener("focus", () => c.select());
    c.addEventListener("keydown", (e) => {
      if (e.key === "Backspace" && !c.value && i) { e.preventDefault(); cells[i - 1].value = ""; cells[i - 1].focus(); report(); }
      const j = arrowIndex(e, i, n, { axis: "x", rtl: isRtl(box), loop: false });
      if (j != null && e.key !== "Home" && e.key !== "End") { e.preventDefault(); cells[j].focus(); }
    });
  });
  box.nkRefresh = () => report(false);
  box.nkSet = (v) => {
    const chars = [...String(v ?? "")].filter(ok);
    cells.forEach((c, i) => { c.value = chars[i] ?? ""; });
    report(false);
  };
}

/* ---- Password reveal: a .nk-input-reveal button in an .nk-input shows and
   hides the password beside it. ---- */
function enhanceReveal(btn) {
  if (!once(btn, "nkReveal")) return;
  const input = btn.closest(".nk-input")?.querySelector("input");
  if (!input) return;
  btn.type = "button";
  btn.setAttribute("aria-pressed", String(input.type === "text"));
  btn.setAttribute("aria-label", btn.getAttribute("aria-label") || "Show password");
  if (!btn.firstElementChild) btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><path class="nk-reveal-slash" d="M4 4l16 16"/></svg>';
  btn.addEventListener("click", () => {
    if (input.matches(":disabled")) return;
    const show = input.type === "password";
    input.type = show ? "text" : "password";
    btn.setAttribute("aria-pressed", String(show));
    input.focus();
  });
}

/* ---- Tag input: .nk-taginput with an <input>; data-value='["a","b"]',
   data-name for a hidden form field. ---- */
function enhanceTagInput(box) {
  if (!once(box, "nkTags")) return;
  const input = box.querySelector("input:not([type=hidden])");
  if (!input) return;
  let tags = json(box.dataset.value, []);
  const hidden = box.dataset.name ? Object.assign(make("input"), { type: "hidden", name: box.dataset.name }) : null;
  if (hidden) box.append(hidden);
  box.setAttribute("role", "group");
  const render = (announce = true) => {
    box.querySelectorAll(".nk-taginput-tag").forEach((t) => t.remove());
    for (const [i, t] of tags.entries()) {
      const chip = make("span", "nk-taginput-tag", t);
      const x = make("button");
      x.type = "button";
      x.tabIndex = -1;
      x.setAttribute("aria-label", `Remove ${t}`);
      x.addEventListener("click", () => { tags.splice(i, 1); render(); input.focus(); });
      chip.append(x);
      input.before(chip);
    }
    box.dataset.value = JSON.stringify(tags);
    if (hidden) hidden.value = tags.join(",");
    if (announce) emit(box, "nk:change", { value: [...tags] });
  };
  const add = (text) => {
    const t = text.trim();
    if (!t || tags.includes(t)) return false;
    tags.push(t);
    render();
    return true;
  };
  input.addEventListener("keydown", (e) => {
    const last = box.querySelector(".nk-taginput-tag:last-of-type");
    if ((e.key === "Enter" || e.key === ",") && input.value.trim()) { e.preventDefault(); if (add(input.value)) input.value = ""; }
    else if (e.key === "Backspace" && !input.value && tags.length) {
      // the first Backspace arms the last tag, the second removes it
      if (last?.classList.contains("is-armed")) { tags.pop(); render(); }
      else last?.classList.add("is-armed");
    } else last?.classList.remove("is-armed");
  });
  input.addEventListener("paste", (e) => {
    const text = e.clipboardData.getData("text");
    if (!/[,\n]/.test(text)) return;
    e.preventDefault();
    text.split(/[,\n]/).forEach(add);
  });
  input.addEventListener("blur", () => { if (input.value.trim() && add(input.value)) input.value = ""; });
  box.addEventListener("click", (e) => { if (e.target === box) input.focus(); });
  box.nkSet = (v) => { tags = Array.isArray(v) ? [...v] : []; render(false); };
  render(false);
}

/* ---- Menubar: .nk-menubar of [data-menu] items (menus are ordinary
   .nk-menu popovers). Once one is open, hovering a neighbour switches;
   Left/Right walk the bar, in and out of the menus. ---- */
function enhanceMenubar(bar) {
  if (!once(bar, "nkMenubar")) return;
  bar.setAttribute("role", "menubar");
  const items = [...bar.querySelectorAll("[data-menu]")];
  const menuOf = (item) => document.getElementById(item.dataset.menu);
  const openOne = () => items.find((it) => menuOf(it)?.matches(":popover-open"));
  // An aria-disabled item can take focus. A native disabled button cannot.
  const focusable = () => items.filter(it => it.isConnected && !it.matches(":disabled, [hidden]"));
  const setEntry = (target) => {
    for (const it of items) it.tabIndex = it === target ? 0 : -1;
  };
  const refresh = () => {
    const live = focusable();
    setEntry(live.find(it => it.tabIndex === 0) ?? live[0]);
  };
  refresh();
  new MutationObserver(refresh).observe(bar, {
    attributes: true, subtree: true, attributeFilter: ["disabled", "hidden"],
  });
  const neighbour = (it, e) => {
    const live = focusable();
    const j = arrowIndex(e, live.indexOf(it), live.length, { axis: "x", rtl: isRtl(bar) });
    return live[j];
  };
  // Protect diagonal travel into the open menu without blocking clicks.
  // Refresh the origin on each move. Only a pause over a neighbour waits.
  let previous, pending;
  const cancel = () => { clearTimeout(pending); previous = null; };
  for (const name of ["pointerleave", "pointercancel", "keydown"]) {
    bar.addEventListener(name, cancel);
  }
  bar.addEventListener("pointerdown", (e) => {
    cancel();
    if (e.pointerType === "mouse") previous = { x: e.clientX, y: e.clientY };
  });
  bar.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse" || e.buttons) return;
    clearTimeout(pending);
    const from = previous;
    previous = { x: e.clientX, y: e.clientY };
    const next = e.target.closest("[data-menu]");
    if (!items.includes(next) || disabled(next)) return;
    const current = openOne();
    if (!current || current === next) return;
    const menu = menuOf(current);
    const switchTo = () => {
      if (!next.isConnected || next.hidden || disabled(next) || !menu.matches(":popover-open")) return;
      menu.hidePopover();
      next.click();
    };
    if (headsTo(from, previous, menu.getBoundingClientRect())) pending = setTimeout(switchTo, 50);
    else switchTo();
  });
  items.forEach((it) => {
    it.setAttribute("role", "menuitem");
    it.addEventListener("focus", () => setEntry(it));
    it.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown") { e.preventDefault(); if (!menuOf(it)?.matches(":popover-open")) it.click(); return; }
      const next = neighbour(it, e);
      if (next) { e.preventDefault(); next.focus(); }
    });
    // inside an open menu, Left/Right close it and open the neighbour's
    menuOf(it)?.addEventListener("keydown", (e) => {
      // Popovers can be siblings of the bar, outside its keydown path.
      cancel();
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      e.preventDefault();
      const next = neighbour(it, e);
      if (!next || next === it) return;
      menuOf(it).hidePopover();
      next.focus();
      if (!disabled(next)) next.click();
    });
  });
}

/* ---- Sparkline: .nk-spark data-values="[…]" (null = a gap). ---- */
function drawSpark(el) {
  const values = json(el.dataset.values, []);
  const nums = values.filter((v) => typeof v === "number");
  if (nums.length < 2) { el.replaceChildren(); return; }
  const w = 100, h = 30, pad = 2;
  const lo = Math.min(...nums), hi = Math.max(...nums), span = hi - lo || 1;
  const x = (i) => (i / (values.length - 1)) * w;
  const y = (v) => h - pad - ((v - lo) / span) * (h - pad * 2);
  // one path per unbroken run, so a gap (null) stays a gap
  const runs = [];
  values.forEach((v, i) => { if (typeof v !== "number") runs.push(null); else if (runs.at(-1)) runs.at(-1).push([x(i), y(v)]); else runs.push([[x(i), y(v)]]); });
  const lines = runs.filter(Boolean);
  const s = svg("svg", { viewBox: `0 0 ${w} ${h}`, preserveAspectRatio: "none", "aria-hidden": "true" });
  for (const run of lines) {
    const d = run.map(([px, py], k) => `${k ? "L" : "M"}${px.toFixed(2)} ${py.toFixed(2)}`).join("");
    if (run.length > 1) s.append(svg("path", { class: "nk-spark-area", d: `${d}L${run.at(-1)[0].toFixed(2)} ${h}L${run[0][0].toFixed(2)} ${h}Z` }));
    s.append(svg("path", { class: "nk-spark-line", d }));
  }
  const end = lines.at(-1).at(-1);
  // the end dot is drawn in its own un-stretched layer so it stays round
  const dot = make("span", "nk-spark-end");
  dot.style.setProperty("--x", `${(end[0] / w) * 100}%`);
  dot.style.setProperty("--y", `${(end[1] / h) * 100}%`);
  el.replaceChildren(s, dot);
  // in a row, the value beside the trend is its last reading (unknown stays unknown)
  const row = el.closest(".nk-row");
  if (row) reading(row.querySelector(".nk-row-value"), fmtUnit(values.at(-1), el.dataset.unit ?? ""), el.dataset.tone);
  if (!el.hasAttribute("aria-label") && !el.hasAttribute("role")) { el.setAttribute("role", "img"); el.setAttribute("aria-label", `trend ${nums[0]} to ${nums.at(-1)}, low ${lo}, high ${hi}`); }
}

/* ---- Banner: a .nk-banner-close hides its banner (nk:change "dismissed"). ---- */
function enhanceBanner(banner) {
  if (!once(banner, "nkBanner")) return;
  banner.querySelector(".nk-banner-close")?.addEventListener("click", () => { banner.hidden = true; emit(banner, "nk:change", { value: "dismissed" }); });
}

/* ---- Sortable: .nk-sortable of .nk-sortable-item rows with a
   .nk-sortable-grip button. Drag the grip, or Space to lift, arrows to
   move, Space to drop, Escape to put back. nk:change { value: [data-value…] }. ---- */
function enhanceSortable(list) {
  if (!once(list, "nkSortable")) return;
  const rows = () => [...list.children].filter((el) => el.classList.contains("nk-sortable-item"));
  const order = () => rows().map((r) => r.dataset.value ?? r.textContent.trim());
  const live = make("span", "nk-sr-only");
  live.setAttribute("aria-live", "assertive");
  list.after(live);
  const say = (row, verb) => { const all = rows(); live.textContent = `${row.textContent.trim()}, ${verb}, position ${all.indexOf(row) + 1} of ${all.length}`; };
  // Move neighbours around the grip. Detaching the active row can trigger
  // blur or lostpointercapture and drop it in the middle of a move.
  const placeRow = (all, row, index) => {
    const from = all.indexOf(row);
    for (let i = from + 1; i <= index && i < all.length; i++) list.insertBefore(all[i], row);
    for (let i = from - 1; i >= index && i >= 0; i--) list.insertBefore(all[i], row.nextSibling);
  };
  const finish = (row, before, cancel = false) => {
    if (cancel) placeRow(rows(), row, before);
    row.classList.remove("is-lifted");
    row.querySelector(".nk-sortable-grip")?.setAttribute("aria-pressed", "false");
    if (!cancel && rows().indexOf(row) !== before) emit(list, "nk:change", { value: order() });
  };
  for (const row of rows()) {
    const grip = row.querySelector(".nk-sortable-grip");
    if (!grip) continue;
    grip.type = "button";
    grip.setAttribute("aria-pressed", "false");
    grip.setAttribute("aria-roledescription", "sortable");
    let before = null, lifted = false;
    // drag: the row follows the pointer between its neighbours' midlines
    drag(row, {
      handle: grip, cls: "is-lifted",
      start: () => {
        if (lifted || row.classList.contains("is-lifted")) return false;
        before = rows().indexOf(row);
        document.body.classList.add("nk-sorting");
        grip.setAttribute("aria-pressed", "true");
      },
      move: (e) => {
        const all = rows(), others = all.filter((r) => r !== row);
        const index = others.findIndex((r) => { const b = r.getBoundingClientRect(); return e.clientY < b.top + b.height / 2; });
        placeRow(all, row, index < 0 ? others.length : index);
        grip.focus({ preventScroll: true });
      },
      end: (e) => { document.body.classList.remove("nk-sorting"); finish(row, before, e.type !== "pointerup"); },
    });
    // keyboard: lift, move, drop
    grip.addEventListener("keydown", (e) => {
      if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        if (e.repeat || (!lifted && row.classList.contains("is-lifted"))) return;
        if (!lifted) { lifted = true; before = rows().indexOf(row); row.classList.add("is-lifted"); grip.setAttribute("aria-pressed", "true"); say(row, "lifted"); }
        else { lifted = false; finish(row, before); say(row, "dropped"); }
      } else if (lifted && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
        e.preventDefault();
        const all = rows();
        placeRow(all, row, all.indexOf(row) + (e.key === "ArrowUp" ? -1 : 1));
        row.scrollIntoView({ block: "nearest", inline: "nearest" });
        say(row, "moved");
      } else if (lifted && e.key === "Escape") {
        e.preventDefault();
        lifted = false;
        finish(row, before, true);
        row.scrollIntoView({ block: "nearest", inline: "nearest" });
        say(row, "put back");
      }
    });
    grip.addEventListener("blur", () => { if (lifted) { lifted = false; finish(row, before); } });
  }
}

/* ---- Chart: a time series with axes, for monitoring. <figure class="nk-chart"
   data-series='[{"name":"GPU0 junction","values":[71,72,…]}]' data-start="2026-09-28T13:00:00Z"
   data-step="60" data-unit="°C" data-limit="95" aria-label="…"></figure>
   Lines are the ink ladder (a series may carry "tone"); the part of a line
   past data-limit is drawn in --err, because that part is the problem. Hover
   or arrow keys read any point; null is a gap. el.nkSet(series) replaces the
   data; el.nkPush(v, …) appends one reading per series and drops the oldest. ---- */
const SERIES = ["var(--text)", "var(--muted)", "var(--dim)"];
const chartSummaries = new WeakMap();
let chartId = 0;
function niceStep(span) {
  const raw = span / 3, mag = 10 ** Math.floor(Math.log10(raw || 1)), f = raw / mag;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * mag;
}
function chartData(el) {
  let series = json(el.dataset.series, null);
  const label = el.getAttribute("aria-label");
  if (!series) series = [{ name: label && label !== chartSummaries.get(el) ? label : "", values: json(el.dataset.values, []) }];
  return series.map((s, i) => ({ name: s.name ?? "", values: s.values ?? [], colour: s.tone ? `var(--${{ crit: "err", ok: "ok", warn: "warn", info: "info" }[s.tone] ?? s.tone})` : SERIES[Math.min(i, SERIES.length - 1)] }));
}
function drawChart(el) {
  const series = chartData(el);
  const unitOf = el.dataset.unit || "";
  const val = (v) => fmtUnit(v, unitOf);
  const nums = series.flatMap((s) => s.values.filter((v) => typeof v === "number"));
  const n = Math.max(0, ...series.map((s) => s.values.length));
  el.setAttribute("role", "figure");
  if (!el.hasAttribute("tabindex")) el.tabIndex = 0;
  // Only replace a summary the kit wrote. Applications can name a chart at any time.
  const label = el.getAttribute("aria-label");
  const automatic = !label || label === chartSummaries.get(el);
  if (!automatic) chartSummaries.delete(el);
  if (!nums.length || n < 2) {
    if (automatic) el.removeAttribute("aria-label");
    chartSummaries.delete(el);
    el._nkChartN = 0;
    el._nkChartShow = el._nkChartX = null;
    delete el.dataset.at;
    el.replaceChildren(make("p", "nk-chart-empty", "No readings yet"));
    return;
  }
  const id = el.dataset.chartId ||= `nkc${++chartId}`;
  const start = el.dataset.start ? (isNaN(el.dataset.start) ? Date.parse(el.dataset.start) : Number(el.dataset.start)) : null;
  const stepMs = (Number(el.dataset.step) || 60) * 1000;
  const limit = el.dataset.limit !== undefined && el.dataset.limit !== "" ? Number(el.dataset.limit) : null;
  let lo = el.dataset.min != null ? Number(el.dataset.min) : Math.min(...nums, limit ?? Infinity);
  let hi = el.dataset.max != null ? Number(el.dataset.max) : Math.max(...nums, limit ?? -Infinity);
  if (hi === lo) { hi += 1; lo -= 1; }
  const tick = niceStep(hi - lo);
  if (el.dataset.min == null) lo = Math.floor(lo / tick) * tick;
  if (el.dataset.max == null) hi = Math.ceil(hi / tick) * tick;
  const ticks = [];
  for (let v = lo; v <= hi + tick / 1000; v += tick) ticks.push(+v.toFixed(10));

  const s = svg("svg", { "aria-hidden": "true" });
  const readout = make("div", "nk-chart-readout"); readout.hidden = true; readout.setAttribute("aria-live", "polite");
  const parts = [s, readout];
  if (series.length > 1) {
    const legend = make("div", "nk-chart-legend");
    for (const se of series) {
      const last = [...se.values].reverse().find((v) => typeof v === "number");
      const item = make("span"); item.style.setProperty("--series", se.colour);
      item.append(make("i"), make("span", "", se.name), make("b", "", val(last)));
      legend.append(item);
    }
    parts.push(legend);
  }
  el.replaceChildren(...parts);
  const W = Math.max(120, s.clientWidth), H = Math.max(60, s.clientHeight);
  s.setAttribute("viewBox", `0 0 ${W} ${H}`);
  const labels = ticks.map((v) => val(v));
  const left = Math.max(...labels.map((l) => l.length)) * 6.4 + 12, right = 10, top = 8, bottom = start != null ? 24 : 8;
  const pw = W - left - right, ph = H - top - bottom;
  const x = (i) => left + (i / (n - 1)) * pw;
  const y = (v) => top + (1 - (v - lo) / (hi - lo)) * ph;
  const g = (cls) => { const e = svg("g", { class: cls }); s.append(e); return e; };

  const grid = g("nk-chart-grid");
  ticks.forEach((v, k) => {
    const py = Math.round(y(v)) + 0.5;
    grid.append(svg("line", { x1: left, x2: W - right, y1: py, y2: py, class: v === lo ? "is-base" : "" }));
    const t = svg("text", { x: left - 8, y: py + 3.5, class: "nk-chart-tick", "text-anchor": "end" }); t.textContent = labels[k]; grid.append(t);
  });
  if (start != null) {
    const count = Math.max(2, Math.min(n, Math.floor(pw / 90)));
    for (let k = 0; k < count; k++) {
      const i = Math.round((k / (count - 1)) * (n - 1));
      const t = svg("text", { x: x(i), y: H - 6, class: "nk-chart-tick", "text-anchor": k === 0 ? "start" : k === count - 1 ? "end" : "middle" });
      t.textContent = fmtClock(start + i * stepMs, { seconds: stepMs < 60000 }); grid.append(t);
    }
  }
  const defs = svg("defs"); s.append(defs);
  if (limit != null) {
    const clip = svg("clipPath", { id: `${id}-over` }); clip.append(svg("rect", { x: 0, y: 0, width: W, height: Math.max(0, y(limit)) })); defs.append(clip);
  }
  const paths = (values) => {
    const runs = [];
    values.forEach((v, i) => { if (typeof v !== "number") runs.push(null); else if (runs.at(-1)) runs.at(-1).push([x(i), y(v)]); else runs.push([[x(i), y(v)]]); });
    return runs.filter(Boolean).map((r) => r.map(([px, py], k) => `${k ? "L" : "M"}${px.toFixed(1)} ${py.toFixed(1)}`).join(""));
  };
  const lines = g("nk-chart-lines");
  series.forEach((se, si) => {
    const ds = paths(se.values);
    for (const d of ds) {
      if (si === 0 && series.length === 1) {
        const m = d.match(/M(-?[\d.]+)/), e = d.match(/(-?[\d.]+) -?[\d.]+$/);   // a point past the scale has negative coordinates
        lines.append(svg("path", { class: "nk-chart-area", d: `${d}L${e[1]} ${top + ph}L${m[1]} ${top + ph}Z` }));
      }
      lines.append(svg("path", { class: "nk-chart-line", d, style: `--series:${se.colour}` }));
      if (limit != null) lines.append(svg("path", { class: "nk-chart-line is-over", d, "clip-path": `url(#${id}-over)` }));
    }
    const lastI = se.values.findLastIndex((v) => typeof v === "number");
    if (lastI >= 0) lines.append(svg("circle", { class: "nk-chart-end", cx: x(lastI), cy: y(se.values[lastI]), r: 2.5, style: `--series:${limit != null && se.values[lastI] > limit ? "var(--err)" : se.colour}` }));
  });
  if (limit != null) {
    const ly = Math.round(y(limit)) + 0.5, lim = g("nk-chart-limit");
    lim.append(svg("line", { x1: left, x2: W - right, y1: ly, y2: ly }));
    const t = svg("text", { x: left + 6, y: ly - 5, "text-anchor": "start" }); t.textContent = `limit ${val(limit)}`; lim.append(t);
  }
  const cursor = g("nk-chart-cursor"); cursor.style.visibility = "hidden";
  const cline = svg("line", { y1: top, y2: top + ph }); cursor.append(cline);
  const dots = series.map((se) => { const c = svg("circle", { r: 3.5, class: "nk-chart-dot", style: `--series:${se.colour}` }); cursor.append(c); return c; });

  const show = (i) => {
    if (i == null) { cursor.style.visibility = "hidden"; readout.hidden = true; delete el.dataset.at; return; }
    const px = x(i);
    cline.setAttribute("x1", px); cline.setAttribute("x2", px);
    series.forEach((se, k) => { const v = se.values[i]; dots[k].style.display = typeof v === "number" ? "" : "none"; if (typeof v === "number") { dots[k].setAttribute("cx", px); dots[k].setAttribute("cy", y(v)); } });
    cursor.style.visibility = "visible";
    readout.replaceChildren();
    if (start != null) readout.append(make("time", "", fmtClock(start + i * stepMs, { seconds: stepMs < 60000 })));
    for (const se of series) {
      const row = make("div"); row.style.setProperty("--series", se.colour);
      const v = se.values[i];
      const b = make("b", "", val(v)); if (limit != null && v > limit) b.dataset.tone = "crit";
      row.append(make("i"), make("span", "", se.name || "value"), b);
      readout.append(row);
    }
    readout.hidden = false;
    // Percentages in translate() refer to the readout's own width.
    const side = px > W / 2 ? `${px - 12}px - 100%` : `${px + 12}px`;
    readout.style.setProperty("--rx", `clamp(0px, ${side}, ${W}px - 100%)`);
    readout.style.setProperty("--ry", `${top}px`);
    el.dataset.at = i;
  };
  el._nkChartShow = show;
  if (el.dataset.at != null && el.matches(":hover, :focus")) show(Math.min(n - 1, Number(el.dataset.at)));
  if (automatic) {
    const readings = series.map(({ name, values }) => {
      const known = values.filter(Number.isFinite);
      if (!known.length) return `${name || "Series"}, no readings`;
      return `${name || "Series"}, ${val(known[0])} to ${val(known.at(-1))}, low ${val(Math.min(...known))}, high ${val(Math.max(...known))}`;
    });
    if (limit != null) readings.push(`Limit ${val(limit)}`);
    const summary = readings.join(". ");
    chartSummaries.set(el, summary);
    if (summary !== label) el.setAttribute("aria-label", summary);
  }
  el._nkChartN = n; el._nkChartX = (clientX) => { const r = s.getBoundingClientRect(); return Math.round(((clientX - r.left) * (W / r.width) - left) / pw * (n - 1)); };
}
function enhanceChart(el) {
  if (!once(el, "nkChart")) return;
  sizes.observe(el);
  const clamp = (i) => Math.max(0, Math.min((el._nkChartN || 1) - 1, i));
  el.addEventListener("pointermove", (e) => el._nkChartShow?.(clamp(el._nkChartX(e.clientX))));
  el.addEventListener("pointerleave", () => { if (document.activeElement !== el) el._nkChartShow?.(null); });
  el.addEventListener("keydown", (e) => {
    const n = el._nkChartN || 0, at = el.dataset.at != null ? Number(el.dataset.at) : n - 1;
    const j = e.key === "Escape" ? null : arrowIndex(e, at, n, { axis: "x", loop: false });
    if (e.key === "Escape") { el._nkChartShow?.(null); return; }
    if (j == null) return;
    e.preventDefault(); el._nkChartShow?.(j);
  });
  el.addEventListener("focus", () => el._nkChartShow?.(el._nkChartN - 1));
  el.addEventListener("blur", () => el._nkChartShow?.(null));
  el.nkSet = (series) => { el.dataset.series = JSON.stringify(series); };
  el.nkPush = (...vals) => {
    const series = json(el.dataset.series, null);
    if (!series) return;
    const requested = Number(el.dataset.keep);
    const keep = Number.isInteger(requested) && requested > 0 ? requested : Math.max(2, ...series.map((s) => s.values.length));
    let dropped = 0;
    series.forEach((s, k) => { s.values.push(vals[k] ?? null); while (s.values.length > keep) { s.values.shift(); dropped = 1; } });
    if (dropped && el.dataset.start) {   // the window slides: its start moves forward one step
      const t = isNaN(el.dataset.start) ? Date.parse(el.dataset.start) : Number(el.dataset.start);
      el.dataset.start = String(t + (Number(el.dataset.step) || 60) * 1000);
    }
    el.dataset.series = JSON.stringify(series);
  };
  drawChart(el);
}

/* ---- Log view: <div class="nk-log" aria-label="ledger-api"><pre>…lines…</pre></div>.
   A filter field, a level bank (all · warnings · errors) and a count over a
   virtualised list (only the rows on screen exist), so it holds thousands of
   lines. Errors and warnings carry a lamp; timestamps and levels are read
   from each line; ANSI colours map onto the state colours. It follows the
   newest line until you scroll up, then counts what arrived and offers a
   way back. log(el, lines) appends (strings, or { t, level, text });
   el.nkSet(lines) replaces. data-max caps the lines kept (default 5000). ---- */
const LOG_TIME = /^\s*\[?(\d{4}-\d\d-\d\d[T ][\d:]+(?:\.\d+)?(?:Z|[+-]\d\d:?\d\d)?|\d\d:\d\d:\d\d)(?:\.\d+)?\]?\s+/;
const LOG_LEVEL = /\b(FATAL|ERROR|ERR|WARN(?:ING)?|INFO|DEBUG|TRACE)\b:?\s*/i;
const ANSI = /\x1b\[([\d;]*)m/g;
const ANSI_COLOUR = { 31: "red", 91: "red", 32: "green", 92: "green", 33: "yellow", 93: "yellow", 34: "blue", 94: "blue", 36: "blue", 96: "blue", 35: "magenta", 95: "magenta", 90: "dim", 2: "dim" };
const levelOf = (s) => { s = String(s || "").toLowerCase(); return /fatal|err/.test(s) ? "error" : /warn/.test(s) ? "warn" : /debug|trace/.test(s) ? "debug" : s ? "info" : ""; };
function parseLog(line) {
  if (line && typeof line === "object") {
    const t = line.t ?? line.time;
    return { time: t == null ? "" : typeof t === "string" && /^\d\d:\d\d/.test(t) ? t.slice(0, 8) : fmtClock(t, { seconds: true }), level: levelOf(line.level), text: String(line.text ?? line.msg ?? ""), plain: String(line.text ?? line.msg ?? "").replace(ANSI, "") };
  }
  let text = String(line), time = "", level = "";
  const bare = () => text.replace(ANSI, "");
  const tm = bare().match(LOG_TIME);
  if (tm) { time = /^\d\d:/.test(tm[1]) ? tm[1] : fmtClock(Date.parse(tm[1].replace(" ", "T")), { seconds: true }); text = text.replace(/^(\x1b\[[\d;]*m)*/, "").replace(LOG_TIME, ""); }
  const lm = bare().slice(0, 40).match(LOG_LEVEL);
  if (lm) { level = levelOf(lm[1]); if (bare().indexOf(lm[0]) < 12) text = text.replace(LOG_LEVEL, ""); }
  return { time, level, text, plain: text.replace(ANSI, "") };
}
function ansiNodes(text) {
  const out = [];
  let last = 0, colour = "", bold = false, m;
  const flush = (end) => {
    if (end <= last) return;
    const chunk = text.slice(last, end);
    if (!colour && !bold) out.push(chunk);
    else { const sp = make("span", [colour && `nk-ansi-${colour}`, bold && "nk-ansi-bold"].filter(Boolean).join(" "), chunk); out.push(sp); }
  };
  ANSI.lastIndex = 0;
  while ((m = ANSI.exec(text))) {
    flush(m.index); last = ANSI.lastIndex;
    for (const code of (m[1] || "0").split(";").map(Number)) {
      if (code === 0) { colour = ""; bold = false; } else if (code === 1) bold = true; else if (code === 22) bold = false; else if (code === 39) colour = ""; else if (ANSI_COLOUR[code]) colour = ANSI_COLOUR[code];
    }
  }
  flush(text.length);
  return out;
}
function marked(text, q) {
  const out = [], low = text.toLowerCase();
  let i = 0, j;
  while (q && (j = low.indexOf(q, i)) >= 0) { out.push(text.slice(i, j), make("mark", "", text.slice(j, j + q.length))); i = j + q.length; }
  out.push(text.slice(i));
  return out;
}
const logRender = new WeakMap();
export function log(el, lines) { el.nkLog?.(Array.isArray(lines) ? lines : [lines]); }
function enhanceLog(box) {
  if (!once(box, "nkLog")) return;
  const initial = box.querySelector("pre")?.textContent ?? "";
  const max = Number(box.dataset.max) || 5000;
  const bar = make("div", "nk-log-bar");
  bar.innerHTML = `<label class="nk-input is-small nk-log-filter"><svg class="nk-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input type="search" placeholder="Filter lines" aria-label="Filter lines"><button class="nk-input-clear" type="button" aria-label="Clear"></button></label>`
    + `<div class="nk-segmented nk-log-levels" role="tablist" aria-label="Levels"><button class="nk-segmented-btn" role="tab" aria-selected="true" data-value="all"><span class="nk-segmented-label">All</span></button><button class="nk-segmented-btn" role="tab" aria-selected="false" data-value="warn"><span class="nk-segmented-label">Warnings</span></button><button class="nk-segmented-btn" role="tab" aria-selected="false" data-value="error"><span class="nk-segmented-label">Errors</span><span class="nk-segmented-badge" data-tone="crit" hidden></span></button></div>`
    + `<span class="nk-log-count"></span>`;
  const body = make("div", "nk-log-body");
  body.tabIndex = 0;
  body.setAttribute("role", "log");
  body.setAttribute("aria-live", "off");          // a busy log would drown a screen reader; the count line speaks instead
  body.setAttribute("aria-label", box.getAttribute("aria-label") || "Log");
  const spacer = make("div", "nk-log-spacer"), rows = make("div", "nk-log-rows");
  body.append(spacer, rows);
  const jump = make("button", "nk-log-jump"); jump.type = "button"; jump.hidden = true;
  box.replaceChildren(bar, body, jump);
  enhance(bar);
  const input = bar.querySelector("input"), count = bar.querySelector(".nk-log-count"), badge = bar.querySelector(".nk-segmented-badge");
  count.setAttribute("aria-live", "polite");

  let lines = [], view = [], q = "", only = "all", follow = true, unseen = 0, errors = 0;
  const rowH = () => cssPx(box, "--log-row") || 20;
  const matches = (l) => (only === "all" || (only === "warn" ? l.level === "warn" || l.level === "error" : l.level === "error")) && (!q || l.plain.toLowerCase().includes(q));
  const row = (l) => {
    const r = make("div", "nk-log-line");
    if (l.level) r.dataset.level = l.level;
    const lamp = make("span", "nk-log-lamp");
    if (l.level === "error" || l.level === "warn") { const led = make("span", "nk-led"); led.dataset.tone = l.level === "error" ? "crit" : "warn"; lamp.append(led); }
    const text = make("span", "nk-log-text");
    text.append(...(q ? marked(l.plain, q) : ansiNodes(l.text)));
    r.append(lamp);
    if (l.time) r.append(make("time", "", l.time));
    r.append(text);
    return r;
  };
  let frame = 0;
  const render = () => {
    frame = 0;
    const h = rowH(), topRow = Math.max(0, Math.floor(body.scrollTop / h) - 8), end = Math.min(view.length, Math.ceil((body.scrollTop + body.clientHeight) / h) + 8);
    spacer.style.height = `${view.length * h}px`;
    rows.style.transform = `translateY(${topRow * h}px)`;
    rows.replaceChildren(...view.slice(topRow, end).map((i) => row(lines[i])));
    if (!view.length) rows.replaceChildren(make("div", "nk-log-empty", lines.length ? "No lines match" : "No lines yet"));
  };
  const schedule = () => { frame ||= requestAnimationFrame(render); };
  const status = () => {
    errors = lines.reduce((n, l) => n + (l.level === "error"), 0);
    badge.hidden = !errors; badge.textContent = errors;
    count.textContent = view.length === lines.length ? `${plural(lines.length, "line")}${errors ? ` · ${plural(errors, "error")}` : ""}` : `${fmtNum(view.length)} of ${plural(lines.length, "line")}`;
    jump.hidden = follow || !unseen;
    jump.textContent = `${plural(unseen, "new line")} ↓`;
  };
  const toEnd = () => { follow = true; unseen = 0; render(); body.scrollTop = body.scrollHeight; status(); };
  const rebuild = () => { view = []; lines.forEach((l, i) => { if (matches(l)) view.push(i); }); };
  const push = (more) => {
    const parsed = more.flatMap((m) => (typeof m === "string" ? m.split("\n").filter((s) => s !== "") : [m])).map(parseLog);
    lines.push(...parsed);
    if (lines.length > max) { lines.splice(0, lines.length - max); rebuild(); }
    else { const base = lines.length - parsed.length; parsed.forEach((l, k) => { if (matches(l)) view.push(base + k); }); }
    if (follow) toEnd(); else { unseen += parsed.filter(matches).length; schedule(); status(); }
  };
  box.nkLog = push;
  box.nkSet = (all) => { lines = []; view = []; unseen = 0; push(Array.isArray(all) ? all : [all]); };
  body.addEventListener("scroll", () => {
    const atEnd = body.scrollTop + body.clientHeight >= body.scrollHeight - rowH();
    if (atEnd !== follow) { follow = atEnd; if (follow) unseen = 0; status(); }
    schedule();
  });
  body.addEventListener("keydown", (e) => {
    if (e.key === "End") { e.preventDefault(); toEnd(); }
    if (e.key === "Home") { e.preventDefault(); follow = false; body.scrollTop = 0; status(); }
  });
  jump.addEventListener("click", toEnd);
  input.addEventListener("input", () => { q = input.value.trim().toLowerCase(); rebuild(); toEnd(); });
  bar.querySelector(".nk-log-levels").addEventListener("nk:change", (e) => { e.stopPropagation(); only = e.detail.value; rebuild(); toEnd(); });
  logRender.set(body, schedule);
  sizes.observe(body);
  push(initial ? [initial] : []);
}

/* ---- init: enhance what is there, redraw on resize, follow additions. ---- */
const drawn = new WeakSet();
/* ---- Toggle group: .nk-toggle-group of button[aria-pressed] data-value. Many of
   many, or data-single for at most one. nk:change carries an array, with
   data-single a string or null; nkSet takes the same. One Tab stop, arrows move
   (inside a .nk-toolbar the toolbar owns the arrows). Unlike .nk-segmented,
   nothing has to be on. ---- */
function enhanceToggleGroup(group) {
  if (!once(group, "nkToggleGroup")) return;
  if (!group.getAttribute("role")) group.setAttribute("role", "group");
  const single = group.dataset.single != null;
  const keys = () => [...group.querySelectorAll(":scope > button[aria-pressed]")];
  const live = () => keys().filter((k) => !k.disabled);
  const isOn = (k) => k.getAttribute("aria-pressed") === "true";
  const valueOf = (k) => k.dataset.value ?? k.textContent.trim();
  const read = () => { const on = keys().filter(isOn).map(valueOf); return single ? on[0] ?? null : on; };
  const roving = !group.closest(".nk-toolbar");
  const rove = (to) => { if (roving) keys().forEach((k) => { k.tabIndex = k === to ? 0 : -1; }); };
  for (const k of keys()) k.type = "button";
  rove(live().find(isOn) ?? live()[0]);
  group.addEventListener("click", (e) => {
    const k = e.target.closest("button[aria-pressed]");
    if (!k || k.parentElement !== group || k.disabled) return;
    const on = !isOn(k);
    if (single && on) keys().forEach((o) => o.setAttribute("aria-pressed", "false"));
    k.setAttribute("aria-pressed", String(on));
    rove(k);
    emit(group, "nk:change", { value: read() });
  });
  if (roving) group.addEventListener("keydown", (e) => {
    const list = live(), j = arrowIndex(e, list.indexOf(e.target), list.length, { axis: "x", rtl: isRtl(group) });
    if (j == null) return;
    e.preventDefault();
    rove(list[j]);
    list[j].focus();
  });
  group.nkSet = (v) => {
    const on = new Set(Array.isArray(v) ? v : v == null ? [] : [v]);
    for (const k of keys()) k.setAttribute("aria-pressed", String(on.has(valueOf(k))));
    rove(live().find(isOn) ?? live()[0]);
  };
}

/* ---- Copy: <button class="nk-copy nk-icon-button" aria-label="Copy URL"
   data-copy-text="…"> or data-copy-from="#id" (a field's value, or an element's
   text). The icon is a check for 1.5 s; on failure the tooltip says so and the
   icon goes crit. In a .nk-copy-field it copies the .nk-copy-value beside it:
   <div class="nk-copy-field"><code class="nk-copy-value">…</code><button class="nk-copy nk-icon-button is-ghost" aria-label="Copy"></button></div> ---- */
function enhanceCopy(btn) {
  if (!once(btn, "nkCopy")) return;
  if (!btn.children.length && !btn.textContent.trim()) btn.append(icon("copy"));
  btn.type = "button";
  const label = btn.getAttribute("aria-label"), tip = btn.dataset.tooltip;
  const rest = [...btn.childNodes];
  const source = () => {
    if (btn.dataset.copyText != null) return btn.dataset.copyText;
    let from;
    try {
      from = btn.dataset.copyFrom ? document.querySelector(btn.dataset.copyFrom) : btn.closest(".nk-copy-field")?.querySelector(".nk-copy-value");
    } catch { return null; }
    return from ? from.value ?? from.textContent.trim() : null;
  };
  let timer, latest = 0;
  const settle = () => {
    btn.classList.remove("is-copied", "is-failed");
    btn.replaceChildren(...rest);
    if (label == null) btn.removeAttribute("aria-label"); else btn.setAttribute("aria-label", label);
    if (tip == null) delete btn.dataset.tooltip; else btn.dataset.tooltip = tip;
  };
  btn.addEventListener("click", async () => {
    if (disabled(btn)) return;
    const request = ++latest, value = source();
    const ok = value != null && await copyText(value);
    if (request !== latest) return;
    clearTimeout(timer);
    settle();
    btn.classList.add(ok ? "is-copied" : "is-failed");
    if (ok) { btn.setAttribute("aria-label", "Copied"); btn.replaceChildren(icon("check")); }
    else {
      btn.setAttribute("aria-label", "Couldn't copy");
      btn.dataset.tooltip = "Couldn't copy — select it and copy by hand";
      emit(btn, "nk:tip");
    }
    timer = setTimeout(settle, ok ? COPIED_MS : COPIED_MS * 2);
  });
}

/* ---- Hold to confirm: <button class="nk-button nk-hold" data-hold="1200"
   data-tone="crit" data-action="purge">Hold to purge</button>. While held, by
   pointer or Space/Enter, a fill sweeps across the face; let go early and it
   recedes; at the end nk:confirm fires, once per hold. The fill says how long is
   left, so it is painted here and runs under reduced motion too. A click with no
   press behind it (a screen reader's) confirms directly: it can't hold. ---- */
const HOLD_MS = 1200, HOLD_BACK_MS = 200;
function enhanceHold(btn) {
  if (!once(btn, "nkHold")) return;
  btn.type = "button";
  const label = btn.textContent.trim();
  const ms = () => Number(btn.dataset.hold) || HOLD_MS;
  const fill = make("span", "nk-hold-fill");
  fill.setAttribute("aria-hidden", "true");
  btn.prepend(fill);
  btn.setAttribute("aria-description", `Hold for ${ms() / 1000} s`);
  let p = 0, dir = 0, last = 0, frame = 0, spent = false, key = null;
  const confirm = () => { if (!disabled(btn) && btn.isConnected) emit(btn, "nk:confirm", { action: btn.dataset.action ?? label }); };
  const tick = (now) => {
    frame = 0;
    if (disabled(btn) || !btn.isConnected) dir = -1;
    now = Math.max(last, now);
    p = Math.max(0, Math.min(1, p + (dir * (now - last)) / (dir > 0 ? ms() : HOLD_BACK_MS)));
    last = now;
    fill.style.width = `${p * 100}%`;
    if (dir > 0 && p >= 1) { spent = true; dir = 0; confirm(); }
    else if (dir < 0 && p <= 0) dir = 0;
    if (dir) frame = requestAnimationFrame(tick);
  };
  const run = (d) => { dir = d; last = performance.now(); frame ||= requestAnimationFrame(tick); };
  const press = () => {
    if (spent || dir > 0 || disabled(btn)) return false;
    // A new hold starts from zero even while the old fill is receding.
    p = 0;
    fill.style.width = "0%";
    run(1);
  };
  // A quick tap can end before the first frame paints any progress.
  const release = () => { spent = false; run(-1); };
  drag(btn, {
    start: press, end: release, cls: "is-holding",
    move: (e) => {                                  // sliding off the button is letting go
      const r = btn.getBoundingClientRect();
      if (dir > 0 && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) run(-1);
    },
  });
  btn.addEventListener("contextmenu", (e) => { if (btn.classList.contains("is-holding")) e.preventDefault(); });   // a finger held down
  btn.addEventListener("keydown", (e) => {
    if (e.key !== " " && e.key !== "Enter") return;
    e.preventDefault();
    if (e.repeat || key) return;
    key = e.key;
    btn.classList.add("is-holding");
    press();
  });
  const letGo = () => { btn.classList.remove("is-holding"); release(); setTimeout(() => { key = null; }); };
  btn.addEventListener("keyup", (e) => { if (e.key === key) { e.preventDefault(); letGo(); } });
  btn.addEventListener("blur", () => { if (key) letGo(); });
  btn.addEventListener("click", (e) => { if (e.detail === 0 && !key) confirm(); });
}

/* ---- Status button: .nk-button[data-state="busy|done|failed"]. Busy prints a
   spinner, sets aria-busy and ignores clicks; done a check; failed a crit tone.
   The width is held from the moment a state is set. busy(button, promise,
   { done, failed }) does the whole round: busy, then done or failed (with those
   words if given), idle again after 2 s. It returns the promise. ---- */
const STATE_MS = 2000;
const buttonWidths = new WeakMap();
function syncButtonState(btn) {
  const state = btn.dataset.state;
  if (state === "busy") btn.setAttribute("aria-busy", "true"); else btn.removeAttribute("aria-busy");
  if (state && !buttonWidths.has(btn) && !btn.style.getPropertyPriority("width") && btn.getClientRects().length) {
    buttonWidths.set(btn, btn.style.width);
    btn.style.width = getComputedStyle(btn).width;
  } else if (!state && buttonWidths.has(btn)) {
    btn.style.width = buttonWidths.get(btn);
    buttonWidths.delete(btn);
  }
}
let guarding = false;
function guardBusyButtons() {
  if (guarding) return;
  guarding = true;
  document.addEventListener("click", (e) => {
    if (e.target.closest?.('.nk-button[data-state="busy"]')) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);
}
export function busy(btn, promise, { done, failed } = {}) {
  guardBusyButtons();
  clearTimeout(btn.nkStateTimer);
  btn.nkRestState?.();
  const set = (state) => { if (state) btn.dataset.state = state; else delete btn.dataset.state; syncButtonState(btn); };
  const rest = [...btn.childNodes];
  // Only the most recent request owns this button's label and reset timer.
  const restore = () => {
    if (btn.nkRestState !== restore) return;
    btn.nkRestState = null;
    set(null);
    btn.replaceChildren(...rest);
  };
  btn.nkRestState = restore;
  set("busy");
  const settle = (state, words) => {
    if (btn.nkRestState !== restore) return;
    set(state);
    if (words) btn.replaceChildren(make("span", "nk-button-said", words));
    btn.nkStateTimer = setTimeout(restore, STATE_MS);
  };
  const p = Promise.resolve(promise);
  p.then(() => settle("done", done), () => settle("failed", failed));
  return p;
}

/* ---- Theme: <div class="nk-theme" aria-label="Theme"></div> prints three detents,
   Light / Dark / System; <button class="nk-theme is-toggle nk-icon-button"> is one
   key that flips light and dark. Sets <html data-theme>, stores under localStorage
   nk-theme, follows prefers-color-scheme in System, and every switcher on the page
   stays in step. nk:change carries the mode; nkSet takes it. ---- */
const THEMES = { light: "Light", dark: "Dark", system: "System" };
const themeSwitches = new Set();
const systemDark = matchMedia("(prefers-color-scheme: dark)");
let themeMode = null;
const resolveTheme = (mode) => (mode === "system" ? (systemDark.matches ? "dark" : "light") : mode);
function setTheme(mode, store = true) {
  themeMode = mode;
  document.documentElement.dataset.theme = resolveTheme(mode);
  if (store) try { localStorage.setItem("nk-theme", mode); } catch {}
  themeSwitches.forEach((draw) => draw());
}
function installTheme() {
  if (themeMode) return;
  let stored = null;
  try { stored = localStorage.getItem("nk-theme"); } catch {}
  setTheme(THEMES[stored] ? stored : THEMES[document.documentElement.dataset.theme] ? document.documentElement.dataset.theme : "system", false);
  systemDark.addEventListener("change", () => { if (themeMode === "system") setTheme("system", false); });
  // something else on the page set the theme: believe it
  new MutationObserver(() => {
    const now = document.documentElement.dataset.theme;
    if (THEMES[now] && now !== resolveTheme(themeMode)) { themeMode = now; themeSwitches.forEach((draw) => draw()); }
  }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
}
function enhanceTheme(box) {
  if (!once(box, "nkTheme")) return;
  installTheme();
  const change = (mode) => { setTheme(mode); emit(box, "nk:change", { value: mode }); };
  box.nkSet = (mode) => { if (THEMES[mode]) setTheme(mode); };
  if (box.classList.contains("is-toggle")) {
    box.type = "button";
    const draw = () => {
      const to = resolveTheme(themeMode) === "dark" ? "light" : "dark";
      box.replaceChildren(icon(to === "light" ? "sun" : "moon"));
      box.setAttribute("aria-label", `Switch to ${to} theme`);
      box.dataset.tooltip = `Switch to ${to}`;
    };
    box.addEventListener("click", () => change(resolveTheme(themeMode) === "dark" ? "light" : "dark"));
    themeSwitches.add(draw);
    draw();
    return;
  }
  box.setAttribute("role", "radiogroup");
  if (!box.getAttribute("aria-label")) box.setAttribute("aria-label", "Theme");
  const btns = Object.entries(THEMES).map(([mode, name]) => {
    const b = make("button", "nk-segmented-btn", name);
    b.type = "button";
    b.setAttribute("role", "radio");
    b.dataset.value = mode;
    b.addEventListener("click", () => change(mode));
    return b;
  });
  box.replaceChildren(...btns);
  box.addEventListener("keydown", (e) => {
    const j = arrowIndex(e, btns.indexOf(e.target), btns.length, { rtl: isRtl(box) });
    if (j == null) return;
    e.preventDefault();
    btns[j].focus();
    change(btns[j].dataset.value);
  });
  const draw = () => btns.forEach((b) => { const on = b.dataset.value === themeMode; b.setAttribute("aria-checked", String(on)); b.tabIndex = on ? 0 : -1; });
  themeSwitches.add(draw);
  draw();
}

/* ---- Confirm popover: <button data-ask="Delete 3 renders?" data-ask-yes="Delete"
   data-ask-no="Keep" data-tone="crit" data-action="delete-renders">. A small face
   beside the trigger with the question and two buttons, the safe one first and
   focused. Yes fires nk:confirm on the trigger; Escape, an outside click or
   leaving it cancels. For where a two-step pill doesn't fit. ---- */
function enhanceAsk(btn) {
  if (!once(btn, "nkAsk")) return;
  const label = btn.textContent.trim() || btn.getAttribute("aria-label");
  btn.setAttribute("aria-haspopup", "dialog");
  btn.setAttribute("aria-expanded", "false");
  let pop = null;
  const open = () => {
    pop = make("div", "nk-popover nk-ask");
    pop.popover = "auto";
    pop.setAttribute("role", "alertdialog");
    pop.setAttribute("aria-label", btn.dataset.ask);
    const no = make("button", "nk-button is-sm", btn.dataset.askNo || "Cancel"), yes = make("button", "nk-button is-sm nk-ask-yes", btn.dataset.askYes || "Confirm");
    no.type = yes.type = "button";
    yes.dataset.tone = btn.dataset.tone || "accent";
    const row = make("div", "nk-ask-actions");
    row.append(no, yes);
    pop.append(make("p", "nk-ask-text", btn.dataset.ask), row);
    (btn.closest("dialog") ?? document.body).append(pop);   // a modal makes the rest of the page inert
    const shown = pop;
    anchorTo(shown, btn);
    shown.addEventListener("toggle", (e) => { if (e.newState === "closed") { shown.remove(); if (pop === shown) pop = null; } });
    const close = (focus) => { if (shown.matches(":popover-open")) shown.hidePopover(); if (focus) btn.focus(); };
    no.addEventListener("click", () => close(true));
    yes.addEventListener("click", () => { close(true); emit(btn, "nk:confirm", { action: btn.dataset.action ?? label }); });
    shown.addEventListener("keydown", (e) => {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); return close(true); }
      const list = [no, yes], j = arrowIndex(e, list.indexOf(e.target), 2, { axis: "x", rtl: isRtl(shown) });
      if (j != null) { e.preventDefault(); list[j].focus(); }
    });
    shown.addEventListener("focusout", (e) => { if (e.relatedTarget && !shown.contains(e.relatedTarget)) close(); });
    shown.showPopover();
    place(shown, btn);
    no.focus({ preventScroll: true });
  };
  let wasOpen = false;
  btn.addEventListener("pointerdown", () => { wasOpen = !!pop; });   // the press has already closed it
  btn.addEventListener("click", () => {
    if (!wasOpen && !pop?.matches(":popover-open")) open();
    else if (pop?.matches(":popover-open")) pop.hidePopover();
    wasOpen = false;
  });
}

/* ---- Inline edit: <span class="nk-inline-edit" data-label="Run name"
   data-placeholder="Name this run">hero shot v4</span>. A click, or Enter when
   focused, swaps in a field in the same type and box. Enter or blur commits
   (nk:change), Escape reverts; empty keeps the old value unless data-allow-empty.
   One line. nkSet takes a value. ---- */
function enhanceInlineEdit(box) {
  if (!once(box, "nkInlineEdit")) return;
  const placeholder = box.dataset.placeholder ?? "";
  const name = box.dataset.label || "Edit";
  let value = box.textContent.trim(), input = null;
  const text = make("span", "nk-inline-edit-text");
  const pencil = icon("edit", "nk-inline-edit-pencil");
  box.replaceChildren(text, pencil);
  const draw = () => {
    text.textContent = value || placeholder;
    box.classList.toggle("is-empty", !value);
    box.setAttribute("aria-label", `${name}: ${value || "empty"}`);
  };
  box.tabIndex = 0;
  box.setAttribute("role", "button");
  const finish = (commit, focus) => {
    if (!input) return;
    const next = input.value.trim(), field = input;
    input = null;
    field.remove();
    box.classList.remove("is-editing");
    box.tabIndex = 0;
    const changed = commit && next !== value && (next || box.dataset.allowEmpty != null);
    if (changed) value = next;
    draw();
    if (focus) box.focus();
    if (changed) emit(box, "nk:change", { value });
  };
  const edit = () => {
    if (input || disabled(box)) return;
    input = make("input", "nk-inline-edit-field");
    input.value = value;
    input.placeholder = placeholder;
    input.setAttribute("aria-label", name);
    input.autocomplete = "off";
    box.classList.add("is-editing");
    box.removeAttribute("tabindex");
    box.append(input);
    input.addEventListener("input", () => { text.textContent = input.value || placeholder || " "; });
    input.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Enter") { e.preventDefault(); finish(true, true); }
      else if (e.key === "Escape") { e.preventDefault(); finish(false, true); }
    });
    input.addEventListener("blur", () => finish(true, false));
    input.focus();
    input.select();
  };
  box.addEventListener("click", edit);
  box.addEventListener("keydown", (e) => { if (e.target === box && e.key === "Enter") { e.preventDefault(); edit(); } });
  box.nkSet = (v) => { finish(false, false); value = String(v ?? "").trim(); draw(); };
  draw();
}

/* ---- Shortcut recorder: <button class="nk-shortcut" aria-label="Open palette"
   data-value="Ctrl+K" data-taken='{"Ctrl+S":"Save"}'></button>. A click arms it;
   the next combination is recorded as "Ctrl+Shift+K". Escape, Tab or leaving it
   cancels, Backspace clears. A taken combination says who has it and isn't
   committed. nk:change carries the combination ("" when cleared); nkSet takes one. ---- */
const KEY_NAMES = { " ": "Space", "+": "Plus", ArrowUp: "Up", ArrowDown: "Down", ArrowLeft: "Left", ArrowRight: "Right" };
const heldMods = (e) => [e.ctrlKey && "Ctrl", e.altKey && "Alt", e.shiftKey && "Shift", e.metaKey && "Meta"].filter(Boolean);
const keyName = (e) => {
  const m = /^(?:Key|Digit)(.)$/.exec(e.code);     // the key itself, not what Shift or Alt made of it
  return m ? m[1] : KEY_NAMES[e.key] ?? (e.key.length === 1 ? e.key.toUpperCase() : e.key);
};
function enhanceShortcut(btn) {
  if (!once(btn, "nkShortcut")) return;
  btn.type = "button";
  const name = btn.getAttribute("aria-label") || "Shortcut";
  let value = btn.dataset.value ?? "", armed = false;
  const caps = (combo) => combo.split("+").map((k) => make("kbd", "nk-kbd", k));
  const draw = (live = "", clash = "") => {
    btn.classList.toggle("is-armed", armed);
    btn.classList.toggle("has-clash", !!clash);
    const parts = armed ? (live ? caps(live) : [make("span", "nk-shortcut-hint", "Press keys")]) : value ? caps(value) : [make("span", "nk-shortcut-hint", "Not set")];
    if (clash) {
      const note = make("span", "nk-shortcut-note", clash);
      note.setAttribute("role", "status");
      parts.push(note);
    }
    btn.replaceChildren(...parts);
    btn.setAttribute("aria-label", `${name}: ${armed ? "press keys" : value || "not set"}`);
  };
  const stop = () => { armed = false; draw(); };
  const commit = (combo) => {
    const changed = combo !== value;
    value = combo;
    btn.dataset.value = combo;
    stop();
    if (changed) emit(btn, "nk:change", { value });
  };
  btn.addEventListener("click", () => { armed = !armed; draw(); });
  btn.addEventListener("blur", () => { if (armed) stop(); });
  btn.addEventListener("keydown", (e) => {
    if (!armed) return;
    if (e.key === "Tab") return stop();
    e.preventDefault();
    e.stopPropagation();
    if (e.repeat) return;
    const mods = heldMods(e);
    if (e.key === "Escape") return stop();
    if ((e.key === "Backspace" || e.key === "Delete") && !mods.length) return commit("");
    if (["Control", "Alt", "Shift", "Meta", "AltGraph", "Dead"].includes(e.key)) return draw(mods.join("+"));
    const combo = [...mods, keyName(e)].join("+");
    const owner = json(btn.dataset.taken, {})?.[combo];
    if (owner && combo !== value) return draw(combo, `Already used by ${owner}`);
    commit(combo);
  });
  btn.addEventListener("keyup", (e) => {
    if (armed && !btn.classList.contains("has-clash")) draw(heldMods(e).join("+"));
    if (e.key === " ") e.preventDefault();
  });
  btn.nkSet = (v) => { value = v ?? ""; btn.dataset.value = value; stop(); };
  draw();
}

/* ---- Time picker: <label class="nk-input nk-timepicker" data-step="15"><input
   type="time" value="06:00" aria-label="Peak starts"></label>. The same shape as the
   date picker: typeable, with a popover of hour and minute columns. A native time
   field prints 12-hour in some locales, so it becomes a text field; the value is
   always 24-hour HH:MM. Picking a minute closes it. nk:change; nkSet. ---- */
const parseTime = (s) => {
  const m = /^(\d{1,2})(?::?(\d{2}))?$/.exec(String(s ?? "").trim());
  if (!m || +m[1] > 23 || +(m[2] ?? 0) > 59) return null;
  return `${m[1].padStart(2, "0")}:${m[2] ?? "00"}`;
};
function enhanceTimepicker(box) {
  if (!once(box, "nkTimepicker")) return;
  const input = box.querySelector("input");
  if (!input) return;
  input.type = "text";
  input.inputMode = "numeric";
  input.placeholder ||= "HH:MM";
  input.autocomplete = "off";
  const btn = make("button", "nk-datepicker-btn");
  btn.type = "button";
  btn.setAttribute("aria-label", "Choose a time");
  btn.setAttribute("aria-haspopup", "dialog");
  btn.append(icon("clock"));
  box.append(btn);
  const pop = make("div", "nk-datepicker-pop nk-timepicker-pop");
  pop.popover = "auto";
  const pad = (n) => String(n).padStart(2, "0");
  const step = Math.max(1, Math.min(60, Number(box.dataset.step) || 5));
  const column = (label, values) => {
    const col = make("div", "nk-time-col");
    col.setAttribute("role", "listbox");
    col.setAttribute("aria-label", label);
    col.append(...values.map((v) => {
      const b = make("button", "nk-time-opt", v);
      b.type = "button";
      b.setAttribute("role", "option");
      return b;
    }));
    return col;
  };
  const hours = column("Hours", Array.from({ length: 24 }, (_, i) => pad(i)));
  const minutes = column("Minutes", Array.from({ length: Math.ceil(60 / step) }, (_, i) => pad(i * step)));
  pop.append(hours, minutes);
  box.after(pop);
  anchorTo(pop, box);
  const draw = () => {
    const [h, m] = (parseTime(input.value) ?? "").split(":");
    for (const [col, on] of [[hours, h], [minutes, m]]) {
      const opts = [...col.children], hit = opts.find((o) => o.textContent === on);
      for (const o of opts) { o.setAttribute("aria-selected", String(o === hit)); o.tabIndex = o === (hit ?? opts[0]) ? 0 : -1; }
      if (hit) col.scrollTop = hit.offsetTop - (col.clientHeight - hit.offsetHeight) / 2;
    }
  };
  const set = (v) => {
    if (v === input.value) return;
    input.value = v;
    box.classList.remove("has-error");
    input.dispatchEvent(new Event("change", { bubbles: true }));
    emit(box, "nk:change", { value: v });
  };
  const close = (back) => { pop.hidePopover(); back.focus(); };
  pop.addEventListener("click", (e) => {
    const o = e.target.closest(".nk-time-opt");
    if (!o) return;
    const [h, m] = (parseTime(input.value) ?? "00:00").split(":");
    if (o.parentElement === hours) { set(`${o.textContent}:${m}`); draw(); o.focus(); }
    else { set(`${h}:${o.textContent}`); close(input); }
  });
  pop.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { e.preventDefault(); return close(btn); }
    const o = e.target.closest(".nk-time-opt");
    if (!o) return;
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      (o.parentElement === hours ? minutes : hours).querySelector('[tabindex="0"]').focus();
      return;
    }
    const opts = [...o.parentElement.children], j = arrowIndex(e, opts.indexOf(o), opts.length, { axis: "y", loop: false });
    if (j == null) return;
    e.preventDefault();
    opts.forEach((x, i) => { x.tabIndex = i === j ? 0 : -1; });
    opts[j].focus();
  });
  btn.addEventListener("click", () => {
    if (pop.matches(":popover-open")) return pop.hidePopover();
    pop.showPopover();
    draw();
    hours.querySelector('[tabindex="0"]').focus({ preventScroll: true });
  });
  input.addEventListener("change", (e) => {
    if (!e.isTrusted) return;
    const v = input.value.trim() ? parseTime(input.value) : "";
    box.classList.toggle("has-error", v == null);
    if (v == null) return;
    input.value = v;
    emit(box, "nk:change", { value: v });
  });
  box.nkSet = (v) => { input.value = parseTime(v) ?? ""; box.classList.remove("has-error"); };
}

/* ---- Password strength: <div class="nk-strength" data-for="#password"></div>. Four
   segments, a word (Too short, Weak, Fair, Good, Strong) and one specific fact, from
   a small estimator: length, character classes, repeats, runs, a short common list.
   data-min sets the shortest allowed (8). Empty prints nothing. strength(text) gives
   the same verdict to code. ---- */
const COMMON_PASSWORDS = new Set("password passw0rd p@ssw0rd pass qwerty qwertyuiop azerty asdfgh asdfghjkl zxcvbn zxcvbnm letmein admin administrator welcome login master monkey dragon sunshine princess football baseball shadow superman batman trustno1 iloveyou abc123 abcdef abcd1234 changeme secret hello freedom whatever 123456 1234567 12345678 123456789 1234567890 111111 000000 654321".split(" "));
const STRENGTH = [["Too short", "crit"], ["Weak", "crit"], ["Fair", "warn"], ["Good", "ok"], ["Strong", "ok"]];
export function strength(text, min = 8) {
  if (!text) return null;
  const lower = text.toLowerCase();
  const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^a-zA-Z\d]/].map((re) => re.test(text));
  const pool = [26, 26, 10, 33].reduce((sum, n, i) => sum + (classes[i] ? n : 0), 0);
  const repeats = /(.)\1\1/.test(text);
  // runs of neighbouring characters (abcd, 4321) and repeats count as one character each
  let run = 1, dir = 0, longest = 1, plain = 1;
  for (let i = 1; i < lower.length; i++) {
    const d = lower.charCodeAt(i) - lower.charCodeAt(i - 1);
    if (Math.abs(d) <= 1 && (run === 1 || d === dir)) { dir = d; run++; }
    else { run = 1; dir = 0; }
    if (run < 3) plain++;
    longest = Math.max(longest, d === 0 ? 0 : run);
  }
  const bits = plain * Math.log2(pool);
  const common = COMMON_PASSWORDS.has(lower) || COMMON_PASSWORDS.has(lower.replace(/[\d!?.@#$]+$/, ""));
  const verdict = (level, fact) => ({ level, word: STRENGTH[level][0], tone: STRENGTH[level][1], fact });
  if (common) return verdict(1, "Common password");
  if (text.length < min) return verdict(0, `Add ${plural(min - text.length, "more character", "more characters")}`);
  const level = bits < 36 ? 1 : bits < 52 ? 2 : bits < 80 ? 3 : 4;
  if (level === 4) return verdict(4, `${plural(text.length, "character")} from ${plural(classes.filter(Boolean).length, "class", "classes")}`);
  if (repeats) return verdict(level, "Repeats a character three times");
  if (longest >= 4) return verdict(level, "Contains a run like abcd or 1234");
  if (!classes[2] && !classes[3]) return verdict(level, "Add a digit or a symbol");
  if (!classes[3]) return verdict(level, "Add a symbol");
  if (!classes[0] || !classes[1]) return verdict(level, classes[1] ? "Add a lowercase letter" : "Add a capital letter");
  return verdict(level, `Add ${plural(Math.ceil((80 - bits) / Math.log2(pool)), "more character", "more characters")}`);
}
function enhanceStrength(box) {
  if (!once(box, "nkStrength")) return;
  const input = document.querySelector(box.dataset.for);
  if (!input) return;
  const segs = Array.from({ length: 4 }, () => make("span", "nk-strength-seg"));
  const bar = make("span", "nk-strength-bar"), word = make("span", "nk-strength-word"), fact = make("span", "nk-strength-fact");
  bar.setAttribute("aria-hidden", "true");
  bar.append(...segs);
  box.setAttribute("aria-live", "polite");
  box.replaceChildren(bar, word, fact);
  const draw = () => {
    const v = strength(input.value, Number(box.dataset.min) || 8);
    if (v) box.dataset.tone = v.tone; else delete box.dataset.tone;
    segs.forEach((s, i) => s.classList.toggle("on", !!v && i < Math.max(1, v.level)));
    word.textContent = v?.word ?? "";
    fact.textContent = v?.fact ?? "";
  };
  box.nkRefresh = draw;
  input.addEventListener("input", draw);
  draw();
}

/* ---- Rating: <div class="nk-rating" data-value="3" aria-label="Render quality"></div>
   prints five square lamps as native radios, so the keyboard works by itself, and
   the reading beside them. data-readonly data-value="3.5" only displays, half lit
   by a half lamp; data-name names the radios for a form. nk:change carries the
   number; nkSet takes one (null clears). ---- */
let ratingId = 0;
function enhanceRating(box) {
  if (!once(box, "nkRating")) return;
  const readonly = box.dataset.readonly != null;
  const name = box.dataset.name || `nk-rating-${++ratingId}`;
  const lamps = [1, 2, 3, 4, 5].map((n) => {
    const face = make("span", "nk-rating-face");
    if (readonly) { const lamp = make("span", "nk-rating-lamp"); lamp.append(face); return lamp; }
    const lamp = make("label", "nk-rating-lamp"), radio = make("input");
    radio.type = "radio";
    radio.name = name;
    radio.value = n;
    radio.disabled = box.dataset.disabled != null;
    radio.setAttribute("aria-label", `${n} of 5`);
    lamp.append(radio, face);
    return lamp;
  });
  const out = make("span", "nk-rating-reading");
  box.replaceChildren(...lamps, out);
  box.setAttribute("role", readonly ? "img" : "radiogroup");
  const label = box.getAttribute("aria-label") || "Rating";
  if (!readonly && !box.hasAttribute("aria-labelledby")) box.setAttribute("aria-label", label);
  const draw = (raw) => {
    const number = Number(raw);
    const known = number > 0 && number <= 5 && (readonly || Number.isInteger(number));
    const v = known ? number : null, half = known ? Math.round(v * 2) / 2 : 0;
    lamps.forEach((lamp, i) => {
      lamp.classList.toggle("is-on", half >= i + 1);
      lamp.classList.toggle("is-half", half === i + .5);
      const radio = lamp.querySelector("input");
      if (radio) radio.checked = known && v === i + 1;
    });
    out.textContent = fmtFraction(v, 5);
    if (known) box.dataset.value = v; else delete box.dataset.value;
    if (readonly) box.setAttribute("aria-label", `${label}: ${known ? `${fmtNum(v)} of 5` : "no rating"}`);
  };
  box.addEventListener("change", (e) => {
    if (!e.target.matches?.("input[type=radio]")) return;
    draw(e.target.value);
    emit(box, "nk:change", { value: Number(e.target.value) });
  });
  box.nkSet = draw;
  draw(box.dataset.value);
  if (!readonly) {
    for (const radio of box.querySelectorAll("input")) radio.defaultChecked = radio.checked;
    box.nkRefresh = () => draw(box.querySelector("input:checked")?.value);
  }
}

/* ---- Filter bar: .nk-filterbar data-filters='["status: failed"]' holds a search
   .nk-input, a .nk-filterbar-tags row the kit fills with removable tags, an "Add
   filter" [data-menu] whose items carry data-filter="status: running", a
   .nk-filterbar-clear and a .nk-filterbar-count the page writes. Adding or removing
   emits nk:change with the filters left; nkSet takes an array. ---- */
function enhanceFilterbar(bar) {
  if (!once(bar, "nkFilterbar")) return;
  const row = bar.querySelector(".nk-filterbar-tags"), clear = bar.querySelector(".nk-filterbar-clear");
  let filters = json(bar.dataset.filters, []) ?? [];
  const draw = () => {
    row.replaceChildren(...filters.map((f) => {
      const tag = make("span", "nk-taginput-tag", f), x = make("button");
      x.type = "button";
      x.dataset.remove = f;
      x.setAttribute("aria-label", `Remove ${f}`);
      tag.append(x);
      return tag;
    }));
    row.hidden = !filters.length;
    if (clear) clear.hidden = !filters.length;
  };
  const change = () => { draw(); emit(bar, "nk:change", { value: [...filters] }); };
  row.addEventListener("click", (e) => {
    const x = e.target.closest("[data-remove]");
    if (!x) return;
    const i = filters.indexOf(x.dataset.remove);
    filters = filters.filter((f) => f !== x.dataset.remove);
    change();
    // the focus stays in the bar, on the neighbouring tag or the search
    (row.querySelectorAll("[data-remove]")[Math.min(i, filters.length - 1)] ?? bar.querySelector("input"))?.focus();
  });
  clear?.addEventListener("click", () => { filters = []; change(); bar.querySelector("input")?.focus(); });
  bar.addEventListener("nk:confirm", (e) => {
    const f = e.target.dataset?.filter;
    if (!f || filters.includes(f)) return;
    filters = [...filters, f];
    change();
  });
  bar.nkSet = (v) => { filters = [...(v ?? [])]; draw(); };
  draw();
}

/* ---- Document tabs: .nk-doctabs of <button role="tab" data-value="router.ts">
   (class is-dirty, is-pinned; aria-selected="true" on the open one). The kit
   wraps each in .nk-doctab with its lamp and close, and adds the new-tab key
   (data-add="false" leaves it out). Click, or arrows, chooses; Shift+arrows move
   the tab, as does dragging it (a mouse or pen: a finger scrolls the row); Delete or
   a middle click closes. Pinned tabs have
   no close and stay ahead of the rest. nk:change { value, order }; nk:add;
   nk:close { value } is cancelable (ask about a dirty tab, then el.nkClose(value)).
   el.nkSet(value) chooses, el.nkAdd({ value, label, dirty, pinned, controls }) opens one;
   neither emits. ---- */
let docStripIds = 0;
function enhanceDocTabs(box) {
  if (!once(box, "nkDoctabs")) return;
  const list = make("div", "nk-doctabs-list nk-scroll is-x");
  list.setAttribute("role", "tablist");
  list.tabIndex = -1;
  if (box.hasAttribute("aria-label")) { list.setAttribute("aria-label", box.getAttribute("aria-label")); box.removeAttribute("aria-label"); }
  const wraps = () => [...list.children];
  const tabOf = (w) => w.querySelector("[role=tab]");
  const valueOf = (w) => tabOf(w).dataset.value ?? w.querySelector(".nk-doctab-name").textContent.trim();
  const panelOf = (w) => {
    const id = tabOf(w).getAttribute("aria-controls");
    return id ? document.getElementById(id) : null;
  };
  const order = () => wraps().map(valueOf);
  const current = () => wraps().find((w) => tabOf(w).getAttribute("aria-selected") === "true") ?? null;
  const announce = () => { const w = current(); emit(box, "nk:change", { value: w ? valueOf(w) : null, order: order() }); };
  const reveal = (w) => {
    if (box.hasAttribute("data-scroll-keys")) syncScroll(list);
    const l = list.getBoundingClientRect(), r = w.getBoundingClientRect();
    const edge = Math.max(0, Math.min(1.5 * remPx(), (l.width - r.width) / 2));
    if (r.left < l.left + edge) list.scrollLeft -= l.left + edge - r.left;
    else if (r.right > l.right - edge) list.scrollLeft += r.right - l.right + edge;
    syncScroll(list);
  };
  const choose = (w) => {
    for (const o of wraps()) {
      const t = tabOf(o), on = o === w;
      t.setAttribute("aria-selected", String(on));
      t.tabIndex = on ? 0 : -1;
      const panel = panelOf(o);
      if (panel) panel.hidden = !on;
    }
    if (w) reveal(w);
  };
  // the neighbours step round the moved tab, so it never leaves the page and keeps its pointer
  const swap = (w, next) => { if (next) list.insertBefore(w.nextElementSibling, w); else list.insertBefore(w.previousElementSibling, w.nextElementSibling); };
  const canSwap = (w, o) => o && o.classList.contains("is-pinned") === w.classList.contains("is-pinned");
  const remove = (w) => {
    const all = wraps(), i = all.indexOf(w), wasCurrent = w === current(), panel = panelOf(w);
    const hadFocus = w.contains(document.activeElement) || panel?.contains(document.activeElement);
    if (panel) panel.hidden = true;
    w.remove();
    const next = all[i + 1] ?? all[i - 1] ?? null;
    if (wasCurrent) choose(next);
    if (hadFocus) {
      const selected = current();
      const target = selected ? tabOf(selected) : box.querySelector(".nk-doctabs-add") ?? list;
      target.focus({ preventScroll: true });
    }
    syncScroll(list);
  };
  const close = (w) => {
    if (w.classList.contains("is-pinned")) return;
    if (emitCancelable(box, "nk:close", { value: valueOf(w) })) { remove(w); announce(); }
  };
  const dress = (tab) => {
    const w = make("div", "nk-doctab");
    w.setAttribute("role", "presentation");
    for (const c of ["is-dirty", "is-pinned"]) if (tab.classList.contains(c)) w.classList.add(c);
    tab.className = "nk-doctab-tab";
    tab.type = "button";
    tab.setAttribute("role", "tab");
    tab.setAttribute("aria-keyshortcuts", "Delete");
    const name = make("span", "nk-doctab-name");
    name.append(...tab.childNodes);
    const lamp = make("span", "nk-led nk-doctab-lamp");
    lamp.append(make("span", "nk-sr-only", "unsaved"));
    tab.append(icon("pin", "nk-icon nk-doctab-pin"), name, lamp);
    const x = make("button", "nk-doctab-close");
    x.type = "button";
    x.tabIndex = -1;
    x.setAttribute("aria-label", `Close ${name.textContent.trim()}`);
    x.append(icon("x"));
    w.append(tab, x);
    let before = null;
    drag(w, {
      threshold: 4, cls: "is-lifted",
      start: (e) => { if (e.target.closest(".nk-doctab-close")) return false; before = order().join("\u0000"); },
      move: (e) => {
        const l = list.getBoundingClientRect(), edge = 1.5 * remPx();
        if (e.clientX < l.left + edge) list.scrollLeft -= 6; else if (e.clientX > l.right - edge) list.scrollLeft += 6;
        const mid = (o) => { const b = o.getBoundingClientRect(); return b.left + b.width / 2; };
        const rtl = isRtl(list), past = (o) => (rtl ? e.clientX < mid(o) : e.clientX > mid(o)), back = (o) => (rtl ? e.clientX > mid(o) : e.clientX < mid(o));
        while (canSwap(w, w.nextElementSibling) && past(w.nextElementSibling)) swap(w, true);
        while (canSwap(w, w.previousElementSibling) && back(w.previousElementSibling)) swap(w, false);
      },
      end: (e, moved) => {
        if (!moved) return;
        const changed = order().join("\u0000") !== before, was = current();
        choose(w);
        tab.focus({ preventScroll: true });
        if (changed || was !== w) announce();
      },
    });
    return w;
  };
  const tabs = [...box.querySelectorAll(":scope > [role=tab]")];
  tabs.sort((a, b) => Number(b.classList.contains("is-pinned")) - Number(a.classList.contains("is-pinned")));
  list.append(...tabs.map(dress));
  box.replaceChildren(list);
  if (box.hasAttribute("data-scroll-keys")) {
    list.id = `nk-files-${++docStripIds}`;
    const keys = make("div", "nk-doctabs-arrows");
    keys.hidden = true;
    for (const step of [-1, 1]) {
      const key = make("button", "nk-icon-button is-ghost");
      key.type = "button";
      key.setAttribute("aria-controls", list.id);
      key.setAttribute("aria-label", step < 0 ? box.dataset.backLabel ?? "Scroll to earlier files" : box.dataset.forwardLabel ?? "Scroll to later files");
      key.append(icon("chevron-right"));
      key.addEventListener("click", () => {
        if (key.getAttribute("aria-disabled") === "true") return;
        list.scrollLeft += (isRtl(list) ? -step : step) * Math.max(1, list.clientWidth * .8);
        syncScroll(list);
      });
      keys.append(key);
    }
    box.append(keys);
  }
  if (box.dataset.add !== "false") {
    const add = make("button", "nk-doctabs-add nk-icon-button is-ghost");
    add.type = "button";
    add.setAttribute("aria-label", box.dataset.addLabel ?? "New tab");
    add.dataset.tooltip = box.dataset.addLabel ?? "New tab";
    add.append(icon("plus"));
    add.addEventListener("click", () => emit(box, "nk:add", {}));
    box.append(add);
  }
  choose(wraps().find((w) => tabOf(w).getAttribute("aria-selected") === "true") ?? wraps()[0] ?? null);
  list.addEventListener("click", (e) => {
    const w = e.target.closest(".nk-doctab");
    if (!w) return;
    if (e.target.closest(".nk-doctab-close")) { close(w); return; }
    tabOf(w).focus({ preventScroll: true });
    if (w !== current()) { choose(w); announce(); }
  });
  list.addEventListener("mousedown", (e) => { if (e.button === 1 && e.target.closest(".nk-doctab")) e.preventDefault(); });   // no autoscroll puck
  list.addEventListener("auxclick", (e) => { const w = e.target.closest(".nk-doctab"); if (w && e.button === 1) { e.preventDefault(); close(w); } });
  list.addEventListener("keydown", (e) => {
    const w = e.target.closest?.(".nk-doctab");
    if (!w) return;
    if (e.key === "Delete") { e.preventDefault(); close(w); return; }
    const all = wraps(), i = all.indexOf(w), j = arrowIndex(e, i, all.length, { axis: "x", rtl: isRtl(list), loop: !e.shiftKey });
    if (j == null) return;
    e.preventDefault();
    if (e.shiftKey) {
      if (j === i || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return;
      if (canSwap(w, all[j])) { swap(w, j > i); tabOf(w).focus(); reveal(w); announce(); }
    } else {
      const changed = current() !== all[j];
      choose(all[j]);
      tabOf(all[j]).focus();
      if (changed) announce();
    }
  });
  tabWheelScroll(list);
  enhanceScroll(list);
  const find = (v) => wraps().find((w) => valueOf(w) === v);
  box.nkSet = (v) => { const w = find(v); if (w) choose(w); };
  box.nkClose = (v) => { const w = find(v); if (w) remove(w); };
  box.nkAdd = ({ value, label = value, dirty = false, pinned = false, controls }, select = true) => {
    const t = make("button", "", label);
    t.dataset.value = value;
    if (controls) t.setAttribute("aria-controls", controls);
    const w = dress(t);
    w.classList.toggle("is-dirty", dirty);
    w.classList.toggle("is-pinned", pinned);
    tabOf(w).setAttribute("aria-selected", "false");
    tabOf(w).tabIndex = -1;
    const before = pinned ? list.querySelector(".nk-doctab:not(.is-pinned)") : null;
    list.insertBefore(w, before);
    if (select || !current()) choose(w);
    else if (panelOf(w)) panelOf(w).hidden = true;
    syncScroll(list);
    return w;
  };
}

/* ---- Progress ring: <div class="nk-ring" data-value="62"></div>, of data-max
   (100). The kit draws the arc and prints the centre: "62%", or with data-unit the
   amount; an empty value prints "—", no data-value at all is indeterminate. .is-sm
   has no centre: the reading goes to its tooltip and assistive tech. ---- */
function syncRing(el) {
  if (!el.querySelector(":scope > svg")) {
    const s = svg("svg", { viewBox: "0 0 100 100", "aria-hidden": "true" });
    s.append(svg("circle", { class: "nk-ring-arc", cx: 50, cy: 50, r: 42.5, pathLength: 100 }));
    el.prepend(s);
  }
  const small = el.classList.contains("is-sm");
  let centre = el.querySelector(":scope > .nk-ring-value");
  if (!centre && !small) centre = el.appendChild(make("span", "nk-ring-value"));
  const none = el.dataset.value == null;
  const { ok, value: v, fraction: f } = progressValue(el);
  el.classList.toggle("is-indeterminate", none);
  el.classList.toggle("is-unknown", !none && !ok);
  el.style.setProperty("--ring-v", (f * 100).toFixed(2));
  const text = none ? "" : ok ? (el.dataset.unit ? fmtUnit(v, el.dataset.unit) : fmtPercent(f)) : fmtUnit(null);
  if (ok) el.setAttribute("aria-valuetext", text);
  reading(centre, text);
  if (small && (el.dataset.nkTip || !el.dataset.tooltip)) { el.dataset.nkTip = "1"; if (text) el.dataset.tooltip = text; else delete el.dataset.tooltip; }
}

/* ---- Countdown: <time class="nk-countdown" datetime="2026-11-08T12:00Z"> prints
   "3 d 02:14:09". data-warn="600" tones warn for the last 600 s; at zero it prints
   data-done and takes data-tone-done (crit when bare), and emits nk:done once.
   data-since (with a date, or bare to use datetime) counts up instead, data-warn then
   meaning "after this long". A bad date prints "—". One 1 s timer for them all,
   which stops when none are left on the page. ---- */
const countdowns = new Set();
const expiredTimers = new WeakSet();
let countdownTimer = 0;
const span = (s) => {
  const p = (n) => String(n).padStart(2, "0"), d = Math.floor(s / 86400);
  return `${d ? `${d} d ` : ""}${p(Math.floor(s / 3600) % 24)}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`;
};
// Each animated column contains only its current digit. The previous
// digit is a decorative CSS row, so copy/paste retains the exact time.
function rollTime(el, text) {
  const digit = (value) => {
    const frame = make("span", "nk-countdown-digit");
    frame.append(make("span", "", value));
    return frame;
  };
  if (el.childNodes.length !== text.length || !el.querySelector(".nk-countdown-digit")) {
    el.replaceChildren(...Array.from(text, c => /[0-9]/.test(c) ? digit(c) : c));
    return;
  }
  for (const [i, frame] of el.childNodes.entries()) {
    if (frame.textContent === text[i] || frame.nodeType !== 1) continue;
    const next = make("span", "", text[i]);
    next.dataset.previous = frame.textContent;
    frame.replaceChildren(next);
  }
}
function syncCountdown(el) {
  const since = el.dataset.since != null, at = Date.parse((since && el.dataset.since) || el.getAttribute("datetime") || "");
  const warn = Number(el.dataset.warn);
  let text, tone = null;
  if (!Number.isFinite(at)) { text = fmtUnit(null); delete el.dataset.nkDone; expiredTimers.delete(el); }
  else if (since) {
    // Elapsed time can use the same timestamp without completing it again.
    delete el.dataset.nkDone;
    const s = Math.max(0, Math.floor((Date.now() - at) / 1000));   // time only moves forward
    text = span(s);
    if (warn > 0 && s >= warn) tone = "warn";
  } else {
    const s = Math.ceil((at - Date.now()) / 1000);
    if (s > 0) {
      text = span(s);
      delete el.dataset.nkDone;
      expiredTimers.delete(el);
      if (warn > 0 && s <= warn) tone = "warn";
    } else {
      text = el.dataset.done ?? span(0);
      if (el.dataset.toneDone != null) tone = el.dataset.toneDone || "crit";
      // Editing an already expired deadline cannot complete the job twice.
      if (!expiredTimers.has(el)) {
        expiredTimers.add(el);
        queueMicrotask(() => emit(el, "nk:done", {}));
      }
      if (!el.dataset.nkDone) el.dataset.nkDone = "1";
    }
  }
  // Keep the plain text path for ordinary timers, unknowns and done labels.
  if (tone === "warn" && !el.dataset.nkDone && el.hasAttribute("data-roll") &&
      matchMedia("(prefers-reduced-motion: no-preference)").matches) rollTime(el, text);
  else if (el.firstChild?.nodeType === 3 && !el.firstChild.nextSibling) el.firstChild.nodeValue = text;
  else el.textContent = text;
  if (tone) el.dataset.tone = tone; else delete el.dataset.tone;
}
function enhanceCountdown(el) {
  if (once(el, "nkCountdown") && !el.hasAttribute("role")) el.setAttribute("role", "timer");
  syncCountdown(el);
  countdowns.add(el);
  countdownTimer ||= setInterval(() => {
    for (const c of countdowns) if (c.isConnected) syncCountdown(c); else countdowns.delete(c);
    if (!countdowns.size) { clearInterval(countdownTimer); countdownTimer = 0; }
  }, 1000);
}

/* ---- Expand: <p class="nk-expand" style="--lines:3">, or a <pre>. A Show more
   key follows it, only when the text is really clamped, re-checked on resize.
   data-more and data-less rename the key. ---- */
function enhanceExpand(el) {
  if (!once(el, "nkExpand")) return;
  const key = make("button", "nk-expand-toggle nk-button is-quiet is-sm");
  key.type = "button";
  key.hidden = true;
  el.id ||= `nk-expand-${++expandIds}`;
  key.setAttribute("aria-controls", el.id);
  el.after(key);
  const label = (open) => {
    key.textContent = open ? el.dataset.less ?? "Show less" : el.dataset.more ?? "Show more";
    key.setAttribute("aria-expanded", String(open));
  };
  const check = () => {
    const open = el.classList.contains("is-open");
    el.classList.remove("is-open");                       // measured clamped, in one go: nothing paints
    const clamped = el.scrollHeight > el.clientHeight + 1;
    el.classList.toggle("is-open", open);
    key.hidden = !clamped;
  };
  key.addEventListener("click", () => label(el.classList.toggle("is-open")));
  label(false);
  check();
  watch(el, check);
}
let expandIds = 0;

/* ---- Table of contents: <nav class="nk-toc" data-target="#article"> builds its
   links from the target's h2 and h3 (data-levels="2,3", ids added where missing),
   or takes hand-written <a href="#id">. The heading you are reading is marked with
   a lit lamp and aria-current="true"; a click scrolls to it (instantly under reduced
   motion) and leaves focus alone. el.nkRefresh() rebuilds after the text changes.
   One observer per scroller, however many contents lists. ---- */
const tocScrollers = new Map();
function scrollerOf(el) {
  for (let p = el.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
    if (/auto|scroll/.test(getComputedStyle(p).overflowY)) return p;
  }
  return null;
}
function syncToc(state) {
  if (state.hold) return;
  const box = state.root?.getBoundingClientRect() ?? { top: 0, height: innerHeight };
  const line = box.top + box.height * (state.atEnd ? 1 : .3);
  let now = null;
  for (const l of state.links) if (l.h.getBoundingClientRect().top <= line + 1) now = l;
  markToc(state, now);
}
function markToc(state, now) {
  for (const l of state.links) {
    if (l === now) l.a.setAttribute("aria-current", "true"); else l.a.removeAttribute("aria-current");
  }
}
function tocWatchers(root) {
  let w = tocScrollers.get(root);
  if (w) return w;
  // A desktop rail and a mobile outline can follow the same heading.
  const lists = new WeakMap();
  const each = (entries, before) => {
    const seen = new Set();
    for (const e of entries) for (const state of lists.get(e.target) ?? []) {
      before?.(state, e);
      seen.add(state);
    }
    seen.forEach(syncToc);
  };
  w = {
    band: new IntersectionObserver((es) => each(es), { root, rootMargin: "0px 0px -70% 0px" }),
    end: new IntersectionObserver((es) => each(es, (s, e) => { s.atEnd = e.isIntersecting; }), { root, rootMargin: "0px 0px 4px 0px" }),
    add(el, state) {
      if (!lists.has(el)) {
        lists.set(el, new Set());
        (el === state.end ? w.end : w.band).observe(el);
      }
      lists.get(el).add(state);
    },
    remove(el, state) {
      const users = lists.get(el);
      if (users?.delete(state) && !users.size) {
        (el === state.end ? w.end : w.band).unobserve(el);
        lists.delete(el);
      }
    },
  };
  tocScrollers.set(root, w);
  return w;
}
function enhanceToc(toc) {
  if (!once(toc, "nkToc")) return;
  if (!toc.hasAttribute("aria-label") && !toc.hasAttribute("aria-labelledby")) toc.setAttribute("aria-label", "On this page");
  const state = { links: [], root: null, atEnd: false, hold: false, end: null, watch: null };
  const hand = !!toc.querySelector("a[href^='#']");
  const build = () => {
    for (const l of state.links) state.watch.remove(l.h, state);
    if (state.end) { state.watch.remove(state.end, state); state.end.remove(); state.end = null; }
    state.hold = state.atEnd = false;
    const target = toc.dataset.target ? document.querySelector(toc.dataset.target) : null;
    if (!hand && target) {
      const levels = (toc.dataset.levels ?? "2,3").match(/[1-6]/g) ?? ["2", "3"];
      const links = [...target.querySelectorAll(levels.map((n) => `h${n}`).join(","))].map((h) => {
        if (!h.id) {
          const slug = h.textContent.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "section";
          let id = slug, n = 1;
          while (document.getElementById(id)) id = `${slug}-${++n}`;
          h.id = id;
        }
        const a = make("a", "nk-toc-link", h.textContent.trim());
        a.href = `#${h.id}`;
        a.dataset.level = String(levels.indexOf(h.tagName[1]) + 1);
        return a;
      });
      toc.replaceChildren(...links);
    }
    state.links = [...toc.querySelectorAll("a[href^='#']")].map((a) => {
      a.classList.add("nk-toc-link");
      a.dataset.level ??= "1";
      return { a, h: document.getElementById(decodeURIComponent(a.hash.slice(1))) };
    }).filter((l) => l.h);
    const first = state.links[0]?.h;
    if (!first) return;
    state.root = scrollerOf(first);
    state.watch = tocWatchers(state.root);
    for (const l of state.links) state.watch.add(l.h, state);
    state.end = make("span", "nk-toc-end");
    state.end.setAttribute("aria-hidden", "true");
    (target ?? first.parentElement).append(state.end);
    state.watch.add(state.end, state);
    syncToc(state);
  };
  toc.addEventListener("click", (e) => {
    const a = e.target.closest?.("a"), l = a && state.links.find((x) => x.a === a);
    if (!l || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    const behavior = matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth";
    if (state.root) {
      const margin = parseFloat(getComputedStyle(l.h).scrollMarginTop) || 0;
      state.root.scrollTo({ top: state.root.scrollTop + l.h.getBoundingClientRect().top - state.root.getBoundingClientRect().top - margin, behavior });
    } else l.h.scrollIntoView({ behavior, block: "start" });
    history.replaceState(history.state, "", a.hash);
    // the clicked heading stays lit until the scroll lands, even one too near the end to reach the top
    markToc(state, l);
    state.hold = true;
    const release = () => { state.hold = false; };
    (state.root ?? window).addEventListener("scrollend", release, { once: true });
    setTimeout(release, 1500);
  });
  toc.nkRefresh = build;
  build();
}

/* ---- Checklist: .nk-checklist > .nk-checklist-head (a title) + .nk-checklist-item
   rows with data-value: a .nk-checkbox with the name, an optional .nk-checklist-line
   and action. The kit counts "2 of 5" and draws the meter; the first undone row is
   open. data-persist="key" keeps it in localStorage. All done, it says so and offers
   Dismiss (nk:dismiss). nk:change { value: [ids], done }; el.nkSet([ids]) doesn't. ---- */
function enhanceChecklist(box) {
  if (!once(box, "nkChecklist")) return;
  const rows = [...box.querySelectorAll(".nk-checklist-item")];
  const inputOf = (r) => r.querySelector("input[type=checkbox]");
  const idOf = (r) => r.dataset.value ?? r.textContent.trim();
  const head = box.querySelector(".nk-checklist-head") ?? box.insertBefore(make("div", "nk-checklist-head"), box.firstChild);
  const count = make("span", "nk-checklist-count"), seg = make("div", "nk-seg");
  seg.setAttribute("aria-hidden", "true");
  head.append(count, seg);
  const foot = make("div", "nk-checklist-done");
  foot.hidden = true;
  const said = make("span"), dismiss = make("button", "nk-button is-quiet is-sm", "Dismiss");
  dismiss.type = "button";
  const lamp = make("span", "nk-led");
  lamp.dataset.tone = "ok";
  foot.append(lamp, said, dismiss);
  box.append(foot);
  const key = box.dataset.persist;
  const stored = () => { if (!key) return null; try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
  const store = (dismissed) => { if (!key) return; try { localStorage.setItem(key, JSON.stringify({ done: done(), dismissed })); } catch {} };
  const complete = (r) => {
    const c = inputOf(r);
    return !!c?.checked && !c.indeterminate;
  };
  const done = () => rows.filter(complete).map(idOf);
  const sync = () => {
    const ids = done(), n = rows.length, all = n > 0 && ids.length === n;
    let opened = false;
    for (const r of rows) {
      const isDone = complete(r), open = !isDone && !opened;
      opened ||= open;
      r.classList.toggle("is-done", isDone);
      r.classList.toggle("is-open", open);
    }
    count.textContent = `${ids.length} of ${n}`;
    seg.dataset.frac = String(n ? ids.length / n : 0);
    drawSeg(seg);
    foot.hidden = !all;
    said.textContent = `All ${n} done.`;
    return { ids, all };
  };
  const put = (ids) => {
    for (const r of rows) {
      const c = inputOf(r);
      if (c) { c.indeterminate = false; c.checked = ids.includes(idOf(r)); }
    }
  };
  const saved = stored();
  if (saved?.done) put(saved.done);
  if (saved?.dismissed) box.hidden = true;
  box.addEventListener("change", (e) => {
    const row = e.target.closest?.(".nk-checklist-item");
    if (!rows.includes(row) || e.target !== inputOf(row)) return;
    const { ids, all } = sync();
    store(false);
    emit(box, "nk:change", { value: ids, done: all });
  });
  dismiss.addEventListener("click", () => { box.hidden = true; store(true); emit(box, "nk:dismiss", {}); });
  box.nkSet = (ids) => { put(Array.isArray(ids) ? ids : []); box.hidden = false; sync(); store(false); };
  box.nkRefresh = () => { sync(); store(false); };
  drawn.add(seg);
  sizes.observe(seg);
  sync();
}

/* ---- Avatar upload: <label class="nk-avatar-upload" data-max-bytes="2097152">
   <input type="file" accept="image/*"><span class="nk-avatar is-large">SA</span></label>.
   Choose or drop a picture and the avatar shows it; a file too large says so. A
   Remove key appears once one is set. nk:change { value: File|null };
   el.nkSet(url|null) doesn't emit. ---- */
function enhanceAvatarUpload(label) {
  if (!once(label, "nkAvatarUpload")) return;
  const input = label.querySelector("input[type=file]"), avatar = label.querySelector(".nk-avatar");
  if (!input || !avatar) return;
  const initials = [...avatar.childNodes].filter((n) => n.nodeName !== "IMG");
  const box = make("div", "nk-avatar-upload-box");
  label.before(box);
  const edit = make("span", "nk-avatar-upload-edit");
  edit.setAttribute("aria-hidden", "true");
  edit.append(icon("edit"));
  const remove = make("button", "nk-avatar-upload-remove nk-button is-quiet is-sm", "Remove");
  remove.type = "button";
  const error = make("p", "nk-field-error");
  error.hidden = true;
  error.setAttribute("aria-live", "polite");
  error.id = `nk-avatar-error-${++avatarIds}`;
  input.setAttribute("aria-describedby", error.id);
  label.append(edit);
  box.append(label, remove, error);
  const fail = (text) => { error.textContent = text; error.hidden = !text; if (text) input.setAttribute("aria-invalid", "true"); else input.removeAttribute("aria-invalid"); };
  const show = (url, file) => {
    if (!url) { avatar.replaceChildren(...initials); remove.hidden = true; return; }
    // the picture goes in once it has decoded, when it needs its object URL no longer; a bad file changes nothing
    const img = make("img");
    img.alt = "";
    img.addEventListener("load", () => {
      if (file) URL.revokeObjectURL(url);
      avatar.replaceChildren(img);
      remove.hidden = false;
      if (file) emit(label, "nk:change", { value: file });
    }, { once: true });
    img.addEventListener("error", () => {
      if (file) URL.revokeObjectURL(url);
      fail(file ? `${file.name} can't be read as an image.` : "That picture could not be loaded.");
    }, { once: true });
    img.src = url;
  };
  const take = (file) => {
    if (!file) return;
    const max = Number(label.dataset.maxBytes);
    if (/^image\//.test(input.accept) && !file.type.startsWith("image/")) { fail(`${file.name} is not an image.`); return; }
    if (max > 0 && file.size > max) { fail(`${file.name} is ${bytes(file.size)}; the limit is ${bytes(max)}.`); return; }
    fail("");
    show(URL.createObjectURL(file), file);
  };
  input.addEventListener("change", () => { take(input.files[0]); input.value = ""; });
  ["dragenter", "dragover"].forEach((t) => label.addEventListener(t, (e) => { e.preventDefault(); if (!input.disabled) label.classList.add("is-over"); }));
  ["dragleave", "drop"].forEach((t) => label.addEventListener(t, (e) => { e.preventDefault(); label.classList.remove("is-over"); }));
  label.addEventListener("drop", (e) => { if (!input.disabled) take(e.dataTransfer.files[0]); });
  remove.addEventListener("click", () => { show(null); fail(""); input.focus(); emit(label, "nk:change", { value: null }); });
  label.nkSet = (url) => { fail(""); show(url || null); };
  remove.hidden = !avatar.querySelector("img");
}
let avatarIds = 0;

/* ---- Signature pad: <div class="nk-signature" aria-label="Sign for rig-01"></div>.
   Pen pressure, or speed for a mouse or finger, sets the width. Ink follows --text
   and repaints when the theme flips; the strokes are kept as points, so a resize
   only rescales them. el.nkValue("svg"|"png") gives dark ink on transparent whatever
   the theme, and null when empty. nk:change { empty, strokes } after each stroke,
   Undo or Clear; el.nkSet(null) clears without it. aria-disabled="true" locks it. ---- */
const EXPORT_INK = "#161616";    // paper is not a theme: an export is dark ink on nothing
const signaturePads = new Set();
let signatureTheme = null;
function signaturePiece(pts, i) {
  const n = pts.length, at = (j) => pts[Math.min(j, n - 1)];
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const c = at(i - 1), a = i < 2 ? pts[0] : mid(pts[i - 2], c);
  let b = i >= n ? pts[n - 1] : mid(c, pts[i]);
  if (a[0] === b[0] && a[1] === b[1]) b = [b[0] + .01, b[1]];   // a dot is a very short line
  return { a, c, b, w: (c[2] + at(i)[2]) / 2 };
}
function signatureInk(ctx, pts, from = 1, to = pts.length, floor = 0) {
  for (let i = from; i <= to; i++) {
    const { a, c, b, w } = signaturePiece(pts, i);
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.quadraticCurveTo(c[0], c[1], b[0], b[1]);
    ctx.lineWidth = Math.max(w, floor);
    ctx.stroke();
  }
}
function enhanceSignature(box) {
  if (box.nkRepaint) { signaturePads.add(box); return; }
  const pad = make("div", "nk-signature-pad"), canvas = box.querySelector("canvas") ?? make("canvas");
  const line = make("span", "nk-signature-line"), x = make("span", "nk-signature-x", "x");
  line.setAttribute("aria-hidden", "true");
  x.setAttribute("aria-hidden", "true");
  pad.append(line, x, canvas);
  const keys = make("div", "nk-signature-actions");
  const button = (text, fn) => { const b = make("button", "nk-button is-quiet is-sm", text); b.type = "button"; b.addEventListener("click", fn); keys.append(b); return b; };
  const name = box.getAttribute("aria-label") ?? "Signature";
  box.removeAttribute("aria-label");
  box.setAttribute("role", "group");
  box.setAttribute("aria-label", name);
  canvas.setAttribute("role", "img");
  const ctx = canvas.getContext("2d");
  const BASELINE = .72;    // where the printed line sits, a share of the height (signature.css)
  let strokes = [], cur = null, base = null, rect = null, last = null;
  // base: the pad's size at the first stroke. Points stay in it; only the view scales.
  const view = () => {
    const w = pad.clientWidth, h = pad.clientHeight;
    if (!base) return { k: 1, oy: 0 };
    const k = Math.min(1, w / base.w, h / base.h) || 1;
    return { k, oy: h * BASELINE - base.h * BASELINE * k };
  };
  const pen = () => {
    const dpr = devicePixelRatio || 1, { k, oy } = view();
    ctx.setTransform(dpr * k, 0, 0, dpr * k, 0, dpr * oy);
    ctx.strokeStyle = getComputedStyle(box).color;
    ctx.lineCap = ctx.lineJoin = "round";
  };
  const repaint = () => {
    const dpr = devicePixelRatio || 1, w = Math.round(pad.clientWidth * dpr), h = Math.round(pad.clientHeight * dpr);
    if (!w || !h) return;
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);
    pen();
    for (const s of strokes) signatureInk(ctx, s, 1, s.length, 1 / view().k);    // scaled down, ink never goes below a hairline
  };
  const refresh = () => {
    const empty = !strokes.length, off = disabled(box);
    box.classList.toggle("is-empty", empty);
    undo.disabled = clear.disabled = empty || off;
    canvas.setAttribute("aria-label", empty ? `${name}: empty` : `${name}: signed`);
  };
  const changed = () => { refresh(); emit(box, "nk:change", { empty: !strokes.length, strokes: strokes.length }); };
  const undo = button("Undo stroke", () => { strokes.pop(); if (!strokes.length) base = null; repaint(); changed(); });
  const clear = button("Clear", () => { strokes = []; base = null; repaint(); changed(); });
  box.replaceChildren(pad, keys);
  const add = (e) => {
    const { k, oy } = view(), px = (e.clientX - rect.left) / k, py = (e.clientY - rect.top - oy) / k, t = e.timeStamp;
    const prev = cur[cur.length - 1];
    if (prev && Math.hypot(px - prev[0], py - prev[1]) < .75) return;
    const room = 2.4 * remPx() / 16;
    let width;
    if (e.pointerType === "pen" && e.pressure > 0) width = room * (.4 + e.pressure * 1.3);
    else {
      const speed = prev ? Math.hypot(px - prev[0], py - prev[1]) / Math.max(1, t - last) : 0;
      width = room * Math.max(.45, 1.15 - speed * .32);
    }
    last = t;
    cur.push([+px.toFixed(1), +py.toFixed(1), +(prev ? prev[2] * .7 + width * .3 : width).toFixed(2)]);
    pen();
    // live, each piece is inked once, up to the midpoint it now has; the stroke's tail waits for the release
    const piece = Math.max(1, cur.length - 1);
    signatureInk(ctx, cur, piece, piece);
  };
  drag(box, {
    handle: canvas, cls: "is-signing",
    start: (e) => {
      if (cur) return false;
      rect = canvas.getBoundingClientRect();
      base ??= { w: pad.clientWidth, h: pad.clientHeight };
      cur = [];
      strokes.push(cur);
      add(e);
    },
    move: (e) => { for (const c of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) add(c); },
    end: () => { if (!cur) return; cur = null; repaint(); changed(); },
  });
  box.nkValue = (kind = "svg") => {
    if (!strokes.length) return null;
    if (kind === "png") {
      const out = document.createElement("canvas"), c = out.getContext("2d"), scale = 2;
      out.width = base.w * scale;
      out.height = base.h * scale;
      c.scale(scale, scale);
      c.strokeStyle = EXPORT_INK;
      c.lineCap = c.lineJoin = "round";
      for (const s of strokes) signatureInk(c, s);
      return out.toDataURL("image/png");
    }
    const paths = strokes.flatMap((s) => {
      const out = [];
      for (let i = 1; i <= s.length; i++) {
        const { a, c, b, w } = signaturePiece(s, i);
        out.push(`<path d="M${a[0]} ${a[1]}Q${c[0]} ${c[1]} ${+b[0].toFixed(2)} ${+b[1].toFixed(2)}" stroke-width="${+w.toFixed(2)}"/>`);
      }
      return out;
    });
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${base.w} ${base.h}" width="${base.w}" height="${base.h}" fill="none" stroke="${EXPORT_INK}" stroke-linecap="round" stroke-linejoin="round">${paths.join("")}</svg>`;
  };
  box.nkSet = (v) => { if (v == null) { strokes = []; base = null; cur = null; repaint(); refresh(); } };
  box.nkRepaint = repaint;
  signaturePads.add(box);
  signatureTheme ??= new MutationObserver(() => {
    for (const p of signaturePads) if (p.isConnected) p.nkRepaint(); else signaturePads.delete(p);
  });
  signatureTheme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  watch(pad, repaint);
  watch(box, refresh, ["aria-disabled"]);
  refresh();
}

/* ---- Opt-in modules (js/charts.js, js/tools.js, js/viewers.js, js/planning.js,
   js/ai.js) add their behaviours with register(selector, fn), and reach the
   kit's shared parts through helpers, so no module grows its own copy of
   pointer, arrow-key or popover logic. Import them before or after init();
   either way what is already on the page gets enhanced. ---- */
const registered = [];
let started = false;
export function register(selector, fn) {
  registered.push([selector, fn]);
  if (started) document.querySelectorAll(selector).forEach(fn);
}
// Redraw el when it changes size or one of the named attributes changes, at
// most once a frame. One observer of each kind for the whole page.
const watchers = new WeakMap();
const watchSizes = new ResizeObserver((entries) => { for (const e of entries) watchers.get(e.target)?.(); });
const watchAttrs = new MutationObserver((records) => { for (const r of records) watchers.get(r.target)?.(); });
function watch(el, draw, attrs = []) {
  let frame = 0;
  watchers.set(el, () => { frame ||= requestAnimationFrame(() => { frame = 0; draw(el); }); });
  watchSizes.observe(el);
  if (attrs.length) watchAttrs.observe(el, { attributes: true, attributeFilter: attrs });
}

// Browsers match :focus-visible on clicked text fields too. Keep the caret
// and native focus, but reserve the ring for keyboard navigation. Capture
// before a picker or dialog can move focus in its own event handler.
let trackingFocus = false;
function trackFocus() {
  trackingFocus = true;
  let keyboard = false;
  const sync = () => document.documentElement.toggleAttribute("data-nk-quiet-focus", !keyboard);
  sync(); // Initial autofocus is quiet.
  document.addEventListener("pointerdown", () => { keyboard = false; sync(); }, true);
  document.addEventListener("keydown", e => {
    if (e.isComposing || ["Shift", "Control", "Alt", "Meta"].includes(e.key)) return;
    keyboard = true;
    // Typing in a clicked field leaves it quiet until focus actually moves.
    if (!e.target.matches?.(":read-write")) sync();
  }, true);
  document.addEventListener("focusin", sync, true);
}

function enhance(root) {
  if (!(root instanceof Element || root instanceof Document)) return;
  if (!trackingFocus) trackFocus();
  const all = (sel) => [...(root.matches?.(sel) ? [root] : []), ...root.querySelectorAll(sel)];
  all("select.nk-select:not([multiple])").forEach(enhanceSelect);
  all("select.nk-select[multiple]").forEach(enhanceMultiSelect);
  all(".nk-picker, .nk-modelpicker").forEach(enhancePicker);
  all(".nk-pill-button").forEach(enhancePill);
  all(".nk-segmented").forEach(enhanceSegmented);
  all(".nk-choice").forEach(enhanceChoice);
  all(".nk-switch").forEach(enhanceSwitch);
  all(".nk-checkbox-group").forEach(enhanceCheckGroup);
  all(".nk-seg").forEach(segReading);
  for (const el of all(".nk-seg[data-frac], .nk-seg[data-max], .nk-bars[data-values], .nk-chips")) if (!drawn.has(el)) { drawn.add(el); sizes.observe(el); }
  all(".nk-spark[data-values]").forEach(drawSpark);
  all(".nk-progress[data-value], .nk-progress.is-indeterminate").forEach(syncProgress);
  all(".nk-dial[data-progress]").forEach(syncDial);
  all(".nk-stages").forEach(syncStages);   // an SVG in a viewBox: scales without a redraw
  all(".nk-donut[data-segments]").forEach(drawDonut);
  all(".nk-level").forEach(enhanceLevel);
  all(".nk-carousel").forEach(enhanceCarousel);
  all(".nk-matrix").forEach(drawMatrix);
  all("[data-dialog]").forEach(enhanceDialogTrigger);
  all("dialog.nk-dialog, dialog.nk-drawer").forEach(enhanceDialog);
  all("button.nk-drawer-grip").forEach(enhanceSheetGrip);
  all("[data-menu]").forEach(enhanceMenuTrigger);
  all("[data-popover]").forEach(enhancePopoverTrigger);
  all(".nk-notice").forEach(enhanceNotice);
  all("input.nk-slider").forEach(enhanceSlider);
  all(".nk-stepper").forEach(enhanceStepper);
  all("input[data-filter]").forEach(enhanceFilter);
  all(".nk-composer").forEach(enhanceComposer);
  all(".nk-code").forEach(enhanceCode);
  all(".nk-swatches").forEach(enhanceSwatches);
  all(".nk-knob[data-min], .nk-knob[data-max]").forEach(enhanceRangeKnob);
  all(".nk-knob:not([data-min]):not([data-max])").forEach(enhanceKnob);
  all("table.nk-datatable").forEach(enhanceDataTable);
  all(".nk-drop").forEach(enhanceDrop);
  all(".nk-splitpane").forEach(enhanceSplit);
  all(".nk-scroll").forEach(enhanceScroll);
  all(".nk-wheel").forEach(enhanceWheel);
  all(".nk-angle").forEach(enhanceAngle);
  all(".nk-scale").forEach(enhanceScale);
  all(".nk-knob-frame").forEach(enhanceKnobFrame);
  all(".nk-scrub").forEach(enhanceScrub);
  all('.nk-tabs-list:not([aria-orientation="vertical"])').forEach(list => tabWheelScroll(list));
  all(".nk-tabs").forEach(enhanceTabs);
  all(".nk-combobox").forEach(enhanceCombobox);
  all("dialog.nk-command").forEach(enhanceCommand);
  all("[data-command]").forEach(enhanceCommandTrigger);
  all("[data-context-menu]").forEach(enhanceContextMenu);
  all(".nk-toolbar").forEach(enhanceToolbar);
  all(".nk-input-clear").forEach(enhanceInputClear);
  all(".nk-button[data-icon], .nk-button.is-danger").forEach(enhanceButton);
  all(".nk-calendar").forEach(enhanceCalendar);
  all(".nk-datepicker").forEach(enhanceDatepicker);
  all(".nk-range").forEach(enhanceRange);
  all(".nk-otp").forEach(enhanceOtp);
  all(".nk-input-reveal").forEach(enhanceReveal);
  all(".nk-taginput").forEach(enhanceTagInput);
  all(".nk-menubar").forEach(enhanceMenubar);
  all(".nk-banner").forEach(enhanceBanner);
  all(".nk-sortable").forEach(enhanceSortable);
  all(".nk-colour").forEach(enhanceColour);
  all(".nk-chart").forEach(enhanceChart);
  all(".nk-log").forEach(enhanceLog);
  all(".nk-toggle-group").forEach(enhanceToggleGroup);
  all(".nk-copy").forEach(enhanceCopy);
  all(".nk-hold").forEach(enhanceHold);
  guardBusyButtons();
  all(".nk-button[data-state]").forEach(syncButtonState);
  all(".nk-theme").forEach(enhanceTheme);
  all("[data-ask]").forEach(enhanceAsk);
  all(".nk-inline-edit").forEach(enhanceInlineEdit);
  all(".nk-shortcut").forEach(enhanceShortcut);
  all(".nk-timepicker").forEach(enhanceTimepicker);
  all(".nk-strength").forEach(enhanceStrength);
  all(".nk-rating").forEach(enhanceRating);
  all(".nk-filterbar").forEach(enhanceFilterbar);
  all(".nk-doctabs").forEach(enhanceDocTabs);
  all(".nk-ring").forEach(syncRing);
  all(".nk-countdown").forEach(enhanceCountdown);
  all(".nk-expand").forEach(enhanceExpand);
  all(".nk-toc").forEach(enhanceToc);
  all(".nk-checklist").forEach(enhanceChecklist);
  all(".nk-avatar-upload").forEach(enhanceAvatarUpload);
  all(".nk-signature").forEach(enhanceSignature);
  for (const [selector, fn] of registered) all(selector).forEach(fn);
  all(".nk-panel-body, .nk-page").forEach(alignMeters);
  if (root instanceof Element) migrateTitles(root); else migrateTitles(document.body);
}
// Redraws wait for the next frame: drawing can resize what is observed
// (chips reflow), and doing it inside the callback loops the observer.
const pendingDraw = new Set();
let drawFrame = 0;
const sizes = new ResizeObserver((entries) => {
  for (const { target } of entries) pendingDraw.add(target);
  drawFrame ||= requestAnimationFrame(() => {
    drawFrame = 0;
    for (const target of pendingDraw) {
      if (target.matches(".nk-seg")) drawSeg(target);
      else if (target.matches(".nk-bars")) drawBars(target);
      else if (target.matches(".nk-chips")) fitChips(target);
      else if (target.matches(".nk-chart")) drawChart(target);
      else if (target.matches(".nk-log-body")) logRender.get(target)?.();
    }
    pendingDraw.clear();
  });
});

let forwarding = false;
export function init(root = document, { icons } = {}) {
  if (icons) SPRITE = icons;
  started = true;
  // el.dispatchEvent(new CustomEvent("nk:set", { detail: { value } })) is the
  // same as el.nkSet(value), for code that only has events to hand
  if (!forwarding) {
    forwarding = true;
    document.addEventListener("nk:set", (e) => e.target.nkSet?.(e.detail?.value));
    // Reset fires before the browser restores the children's default values.
    document.addEventListener("reset", (e) => {
      const groups = e.target.querySelectorAll?.([
        ".nk-checkbox-group", ".nk-checklist", ".nk-datepicker", ".nk-stepper", ".nk-composer",
        ".nk-rating", "input[data-filter]", ".nk-combobox", "input.nk-slider", ".nk-range", ".nk-otp", ".nk-strength", ".nk-colour",
      ].join(","));
      if (groups?.length) setTimeout(() => {
        if (!e.defaultPrevented) groups.forEach(group => group.nkRefresh?.());
      });
    });
  }
  installTooltips();
  enhance(root);
  document.fonts?.ready.then(() => root.querySelectorAll?.(".nk-panel-body, .nk-page").forEach(alignMeters));
  new MutationObserver((records) => {
    for (const r of records) {
      if (r.type === "attributes") {
        const el = r.target;
        if (r.attributeName === "data-state") { if (el.matches(".nk-button")) syncButtonState(el); }
        else if (el.matches(".nk-seg")) drawSeg(el);
        else if (el.matches(".nk-bars")) drawBars(el);
        else if (el.matches(".nk-donut")) drawDonut(el);
        else if (el.matches(".nk-progress") && (r.attributeName === "data-value" || el.hasAttribute("data-value") || el.classList.contains("is-indeterminate"))) syncProgress(el);
        else if (el.matches(".nk-ring")) syncRing(el);
        else if (el.matches(".nk-countdown")) syncCountdown(el);
        else if (el.matches(".nk-dial")) syncDial(el);
        else if (el.matches(".nk-stages > li")) syncStages(el.parentElement);
        else if (el.matches(".nk-matrix")) drawMatrix(el);
        else if (el.matches(".nk-spark")) drawSpark(el);
        else if (el.matches(".nk-chart")) drawChart(el);
        else if (r.attributeName === "title") migrateTitles(el);
      } else r.addedNodes.forEach(enhance);
    }
  }).observe(root === document ? document.body : root, {
    subtree: true, childList: true, attributes: true,
    attributeFilter: ["data-frac", "data-values", "data-highlight", "data-segments", "data-center", "data-amount-unit", "data-value", "data-max", "data-progress", "data-text", "data-series", "data-limit", "data-unit", "data-state", "title", "datetime", "data-since", "data-roll", "data-warn"],
  });
}

export { enhance, drawSeg, drawDonut, drawBars, drawMatrix, drawSpark, drawChart, alignMeters };
export const helpers = { make, svg, emit, once, json, disabled, isRtl, remPx, cssPx, pathIcon, arrowIndex, drag, follow, place, menuKeys, valueModel, sliderAria, watch };
export * as format from "./format.js";
