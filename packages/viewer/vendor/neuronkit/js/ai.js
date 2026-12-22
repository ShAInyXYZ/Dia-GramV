// NeuronKit AI (opt-in) — Reasoning, tool calls, agent plans, citations, suggestions, the context meter, and comments.
//
//   <link rel="stylesheet" href="neuronkit/css/ai.css">
//   <script type="module">
//     import { init } from "./neuronkit/js/neuronkit.js";
//     import "./neuronkit/js/ai.js";
//     init();
//   </script>
import { register, helpers, icon, toast, drawSeg, copyText } from "./neuronkit.js";
import * as format from "./format.js";

const { make, svg, emit, once, json, disabled, isRtl, remPx, cssPx, pathIcon, arrowIndex, drag, follow, place, valueModel, sliderAria, watch } = helpers;

const CHECK_MS = 1400;   // the same beat as the code block's "Copied"

// A number from an attribute: missing or blank is unknown, not zero.
const known = (v) => (v == null || v === "" ? NaN : Number(v));

// How long since an attribute's time. "now" means from when the kit first saw it.
function sinceOf(el) {
  if (el.dataset.since === "now") el.dataset.since = String(Date.now());
  const s = el.dataset.since, n = Number(s);
  return Number.isFinite(n) ? n : Date.parse(s);
}
const elapsed = (from) => (Date.now() - from < 1000 ? format.unit(0, "s") : format.duration(Date.now() - from));

// One timer for everything on the page that counts up; it stops with the last of them.
const ticking = new Map();
let tickTimer = 0;
function tick(el, fn) {
  fn();
  ticking.set(el, fn);
  tickTimer ||= setInterval(() => {
    for (const [e, f] of ticking) { if (e.isConnected) f(); else ticking.delete(e); }
    if (!ticking.size) { clearInterval(tickTimer); tickTimer = 0; }
  }, 1000);
}

// Copy, with the kit's feedback on an icon button: a check for a beat.
async function copyTo(btn, text) {
  if (!(await copyText(text))) { toast("Select the text to copy it", "warn"); return; }
  btn.nkRest ??= { label: btn.getAttribute("aria-label"), face: btn.firstElementChild };
  btn.setAttribute("aria-label", "Copied");
  btn.replaceChildren(icon("check"));
  clearTimeout(btn.nkCopied);
  btn.nkCopied = setTimeout(() => { btn.setAttribute("aria-label", btn.nkRest.label); btn.replaceChildren(btn.nkRest.face); btn.nkRest = null; }, CHECK_MS);
}

/* ---- Hover popover: opens on hover or keyboard focus, stays while the pointer
   is on it, Escape or a press elsewhere closes it, and a tap opens it on touch.
   Never takes focus. One at a time, built when opened, so a page of citations
   holds no popovers. peek(trigger, fill, cls) → refresh(). ---- */
const HOVER_MS = 180, LEAVE_MS = 280;
let peeked = null, peekId = 0;
function peekListeners() {
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") peeked?.shut(); });
  document.addEventListener("pointerdown", (e) => { if (peeked && !peeked.pop.contains(e.target) && !peeked.trigger.contains(e.target)) peeked.shut(); });
  document.addEventListener("pointerover", () => { if (peeked && !peeked.trigger.isConnected) peeked.shut(); });
}
function peek(trigger, fill, cls) {
  let open = null, timer = 0, touched = false;
  const later = (fn, ms) => { clearTimeout(timer); timer = setTimeout(fn, ms); };
  const shut = () => { clearTimeout(timer); if (!open) return; const p = open; open = null; if (peeked?.pop === p) peeked = null; trigger.removeAttribute("aria-describedby"); p.hidePopover(); };
  const show = () => {
    clearTimeout(timer);
    if (open || !trigger.isConnected) return;
    if (!peekId) peekListeners();
    peeked?.shut();
    const p = open = make("div", `nk-popover nk-peek ${cls}`);
    p.id = `nk-peek-${++peekId}`;
    p.popover = "manual";
    fill(p);
    p.addEventListener("pointerenter", () => clearTimeout(timer));
    p.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") later(shut, LEAVE_MS); });
    p.addEventListener("toggle", (e) => { if (e.newState === "closed") p.remove(); });
    document.body.append(p);
    follow(p, trigger);
    p.showPopover();
    place(p, trigger);
    trigger.setAttribute("aria-describedby", p.id);
    peeked = { pop: p, trigger, shut };
  };
  trigger.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") later(show, HOVER_MS); });
  trigger.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") later(shut, LEAVE_MS); });
  trigger.addEventListener("focus", () => { if (trigger.matches(":focus-visible")) show(); });
  trigger.addEventListener("blur", () => later(shut, LEAVE_MS));
  trigger.addEventListener("pointerdown", (e) => { touched = e.pointerType !== "mouse"; });
  trigger.addEventListener("click", (e) => {
    if (!touched) return;
    touched = false;
    if (!open) { e.preventDefault(); show(); } else if (!trigger.matches("a[href]")) shut();
  });
  return () => { if (open) { open.replaceChildren(); fill(open); place(open, trigger); } };
}

/* ---- Reasoning: <details class="nk-reasoning" data-state="thinking|done"
   data-seconds="6"> with a .nk-reasoning-body. The kit prints the summary, and
   while thinking follows the newest line unless you scrolled up. Moves no focus. ---- */
const dots = (small = true) => {
  const d = make("span", `nk-dots${small ? " is-sm" : ""}`);
  d.dataset.tone = "busy";
  d.setAttribute("aria-hidden", "true");
  d.append(make("i"), make("i"), make("i"));
  return d;
};
function enhanceReasoning(el) {
  if (!once(el, "nkReasoning")) return;
  let summary = el.querySelector(":scope > summary");
  if (!summary) { summary = make("summary"); el.prepend(summary); }
  const body = el.querySelector(":scope > .nk-reasoning-body");
  let stick = true;
  const toEnd = () => { if (body && stick && el.dataset.state === "thinking") body.scrollTop = body.scrollHeight; };
  const draw = () => {
    const thinking = el.dataset.state === "thinking";
    el.setAttribute("aria-busy", String(thinking));
    const text = thinking ? "Thinking" : `Thought for ${format.duration(known(el.dataset.seconds) * 1000)}`;
    if (summary.firstChild?.textContent !== text) summary.replaceChildren(make("span", "", text), ...(thinking ? [dots()] : []));
    toEnd();
  };
  if (body) {
    body.addEventListener("scroll", () => { stick = body.scrollHeight - body.scrollTop - body.clientHeight < 8; }, { passive: true });
    new MutationObserver(toEnd).observe(body, { childList: true, characterData: true, subtree: true });
    el.addEventListener("toggle", toEnd);
  }
  draw();
  watch(el, draw, ["data-state", "data-seconds"]);
}

/* ---- Tool call: <details class="nk-toolcall" data-state="running|ok|failed"
   data-ms="840" (or data-since while running) data-error="…">. The kit adds the
   lamp or spinner, the duration and the error line. A failed call opens itself
   once each time it fails; close it and it stays closed. ---- */
const TOOL_STATE = { running: "Running", ok: "Succeeded", failed: "Failed" };
function enhanceToolcall(el) {
  if (!once(el, "nkToolcall")) return;
  const summary = el.querySelector(":scope > summary");
  const body = el.querySelector(":scope > .nk-toolcall-body");
  if (!summary) return;
  const lamp = make("span", "nk-toolcall-lamp"), time = make("span", "nk-toolcall-time");
  lamp.setAttribute("role", "img");
  summary.prepend(lamp);
  summary.append(time);
  const error = make("p", "nk-toolcall-error");
  const draw = () => {
    const state = el.dataset.state;
    if (lamp.dataset.state !== state) {
      lamp.dataset.state = state ?? "";
      lamp.setAttribute("aria-label", TOOL_STATE[state] ?? "Unknown");
      if (state === "running") { const s = make("span", "nk-spinner is-sm"); lamp.replaceChildren(s); }
      else { const l = make("span", "nk-led"); if (state === "ok") l.dataset.tone = "ok"; if (state === "failed") l.dataset.tone = "crit"; lamp.replaceChildren(l); }
    }
    const counting = state === "running" && el.dataset.since != null;
    if (counting) tick(el, () => { if (el.dataset.state === "running") time.textContent = elapsed(sinceOf(el)); else ticking.delete(el); });
    else time.textContent = state === "running" ? "" : format.duration(known(el.dataset.ms));
    if (state === "failed" && el.dataset.error) { error.textContent = el.dataset.error; if (body && !error.isConnected) body.prepend(error); }
    else error.remove();
    if (state === "failed") { if (!el.dataset.nkFailed) { el.dataset.nkFailed = "1"; el.open = true; } }
    else delete el.dataset.nkFailed;
  };
  draw();
  watch(el, draw, ["data-state", "data-ms", "data-since", "data-error"]);
}

/* ---- Plan: section.nk-plan with an ol of li[data-state="done|now|todo|failed|
   skipped"]. The kit builds the head around .nk-plan-title, counts "2 of 5" from
   the states and fills the meter, and follows any state you change. ---- */
const planSteps = new MutationObserver((records) => {
  for (const plan of new Set(records.map((r) => r.target.closest?.(".nk-plan")))) plan?.nkDraw?.();
});
function enhancePlan(el) {
  if (!once(el, "nkPlan")) return;
  const list = el.querySelector(":scope > ol");
  if (!list) return;
  const head = make("div", "nk-plan-head"), count = make("span", "nk-plan-count"), seg = make("div", "nk-seg");
  const title = el.querySelector(":scope > .nk-plan-title");
  seg.setAttribute("aria-hidden", "true");
  seg.dataset.frac = "0";
  head.append(...(title ? [title] : []), count, seg);
  el.prepend(head);
  el.nkDraw = () => {
    const steps = [...list.children], of = (s) => steps.filter((li) => li.dataset.state === s).length;
    const total = steps.length - of("skipped"), done = of("done");
    count.textContent = steps.length ? `${format.num(done)} of ${format.num(total)}` : format.UNKNOWN;
    seg.dataset.frac = String(total ? done / total : 0);
    if (of("failed")) seg.dataset.tone = "crit"; else delete seg.dataset.tone;
    for (const li of steps) { if (li.dataset.state === "now") li.setAttribute("aria-current", "step"); else li.removeAttribute("aria-current"); }
  };
  el.nkDraw();
  watch(seg, drawSeg, ["data-frac"]);
  planSteps.observe(list, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-state"] });
}

/* ---- Agent status: .nk-agent-status data-since="ISO | epoch ms | now". Prints
   the elapsed time on the one shared timer. ---- */
function enhanceAgentStatus(el) {
  if (!once(el, "nkAgentStatus")) return;
  el.setAttribute("role", "status");
  if (el.dataset.since == null) return;
  const time = make("span", "nk-agent-status-time");
  time.setAttribute("aria-hidden", "true");
  el.append(time);
  tick(el, () => { time.textContent = elapsed(sinceOf(el)); });
}

/* ---- Citation: a.nk-cite data-domain data-title data-excerpt href. Hover or
   focus opens the popover; the keycap stays a plain link. On touch the first tap
   opens the popover, whose title is the link. ---- */
function enhanceCite(el) {
  if (!once(el, "nkCite")) return;
  const { title } = el.dataset;
  if (title) el.setAttribute("aria-label", `Source ${el.textContent.trim()}: ${title}`);
  if (!el.matches("a[href], button")) el.tabIndex = 0;
  peek(el, (p) => {
    const href = el.getAttribute("href"), { domain, title, excerpt } = el.dataset;
    if (domain) p.append(make("span", "nk-cite-domain", domain));
    const t = make(href ? "a" : "strong", "nk-cite-title", title ?? el.textContent.trim());
    if (href) t.href = href;
    p.append(t);
    if (excerpt) p.append(make("p", "nk-cite-excerpt", excerpt));
  }, "nk-cite-pop");
}

/* ---- Source list: each row's initial comes from its domain, or its title. The
   number is a CSS counter, so it follows the rows. ---- */
function enhanceSourceRow(a) {
  if (!once(a, "nkSource")) return;
  const name = a.querySelector(".nk-source-domain")?.textContent.trim() || a.textContent.trim();
  const initial = make("span", "nk-source-initial", name.charAt(0));
  initial.setAttribute("aria-hidden", "true");
  a.prepend(initial);
}

/* ---- Suggestions: a click emits nk:change {value}. data-for="#composer" puts
   the text in that composer's textarea and focuses it, because the person
   pressed it, and tells the composer so it grows and lights its send. ---- */
function enhanceSuggestions(box) {
  if (!once(box, "nkSuggestions")) return;
  box.addEventListener("click", (e) => {
    const btn = e.target.closest("button");
    if (!btn || btn.disabled || !box.contains(btn)) return;
    const value = btn.dataset.value ?? btn.textContent.trim();
    const target = box.dataset.for && document.querySelector(box.dataset.for);
    const ta = target?.matches("textarea") ? target : target?.querySelector("textarea");
    if (ta) {
      ta.value = value;
      ta.dispatchEvent(new Event("input", { bubbles: true }));
      ta.focus();
      ta.setSelectionRange(value.length, value.length);
    }
    emit(box, "nk:change", { value });
  });
}

/* ---- Response actions: .nk-response-actions data-copy-from="#answer" data-model
   data-ms data-tokens. The kit builds copy, retry and the thumbs and prints the
   reading (or leaves your own .nk-response-reading alone). nk:change {value:
   "up"|"down"|null}, nk:confirm {action:"retry"}, el.nkSet(v) without an event. ---- */
function answerText(el) {
  const cites = [...el.querySelectorAll(".nk-cite")];   // a keycap's number isn't part of the sentence
  cites.forEach((c) => { c.hidden = true; });
  const text = el.innerText.trim();
  cites.forEach((c) => { c.hidden = false; });
  return text;
}
function enhanceResponseActions(el) {
  if (!once(el, "nkResponseActions")) return;
  const key = (name, label, fn) => {
    const b = make("button", "nk-icon-button is-ghost");
    b.type = "button";
    b.setAttribute("aria-label", label);
    b.dataset.tooltip = label;
    b.append(icon(name));
    b.addEventListener("click", () => fn(b));
    return b;
  };
  let value = null;
  const paint = () => {
    up.setAttribute("aria-pressed", String(value === "up"));
    down.setAttribute("aria-pressed", String(value === "down"));
  };
  const vote = (v) => { value = value === v ? null : v; paint(); emit(el, "nk:change", { value }); };
  const copy = key("copy", "Copy answer", (b) => { const from = document.querySelector(el.dataset.copyFrom); if (from) copyTo(b, answerText(from)); });
  const retry = key("refresh", "Retry", () => emit(el, "nk:confirm", { action: "retry" }));
  const up = key("thumb-up", "Good answer", () => vote("up"));
  const down = key("thumb-down", "Bad answer", () => vote("down"));
  copy.disabled = !el.dataset.copyFrom;
  let reading = el.querySelector(":scope > .nk-response-reading");
  if (!reading) {
    const { model, ms, tokens } = el.dataset, parts = [];
    if (model) parts.push(model);
    if (ms != null) parts.push(format.unit(known(ms) / 1000, "s", { digits: 1 }));
    if (tokens != null) parts.push(format.unit(known(tokens), "tok"));
    if (parts.length) reading = make("span", "nk-response-reading", parts.join(" · "));
  }
  el.replaceChildren(copy, retry, up, down, ...(reading ? [reading] : []));
  el.setAttribute("role", "group");
  el.setAttribute("aria-label", el.getAttribute("aria-label") ?? "Answer actions");
  paint();
  el.nkSet = (v) => { value = v === "up" || v === "down" ? v : null; paint(); };
}

/* ---- Context meter: .nk-context data-used data-limit data-unit="tok"
   data-parts='[{"label":"System","value":1200}]'. Prints the percent from the
   amounts, warn from .8, crit from .95, "—" for an unknown. Change the attributes
   and it follows. ---- */
function enhanceContext(el) {
  if (!once(el, "nkContext")) return;
  const seg = make("div", "nk-seg"), pct = make("span", "nk-context-pct");
  seg.setAttribute("aria-hidden", "true");
  seg.dataset.frac = "0";
  el.replaceChildren(seg, pct);
  if (!el.matches("button")) el.tabIndex = 0;
  else el.type = "button";
  const amounts = () => {
    const used = known(el.dataset.used), limit = known(el.dataset.limit);
    return { used, limit, frac: limit > 0 ? used / limit : NaN };
  };
  const refresh = peek(el, (p) => {
    const { used, limit } = amounts(), u = el.dataset.unit ?? "tok";
    p.append(make("div", "nk-context-pop-head", `${format.fraction(used, limit)} ${u}`));
    const parts = json(el.dataset.parts, []);
    if (parts.length) {
      const rows = make("dl", "nk-peek-rows");
      for (const { label, value } of parts) rows.append(make("dt", "", label), make("dd", "", format.num(value)));
      p.append(rows);
    }
  }, "nk-context-pop");
  const draw = () => {
    const { frac } = amounts(), tone = frac >= .95 ? "crit" : frac >= .8 ? "warn" : "";
    pct.textContent = format.percent(frac);
    el.setAttribute("aria-label", `Context ${pct.textContent} used`);
    for (const t of [seg, pct]) { if (tone) t.dataset.tone = tone; else delete t.dataset.tone; }
    const next = String(Number.isFinite(frac) ? Math.min(1, Math.max(0, frac)) : 0);
    if (seg.dataset.frac !== next) seg.dataset.frac = next;
    refresh();
  };
  draw();
  watch(seg, drawSeg, ["data-frac", "data-tone"]);
  watch(el, draw, ["data-used", "data-limit", "data-parts", "data-unit"]);
}

/* ---- Comment: the toggle on a resolved comment, and its quiet actions. Reply
   emits nk:confirm {action:"reply"}; Resolve folds it and emits {action:"resolve"}
   or {action:"reopen"}. Any other [data-action] just emits. ---- */
function enhanceComment(el) {
  if (!once(el, "nkComment")) return;
  const head = el.querySelector(":scope > .nk-comment-main > .nk-comment-head");
  const resolve = el.querySelector(':scope > .nk-comment-main > .nk-comment-foot [data-action="resolve"], :scope > .nk-comment-main > .nk-comment-foot [data-action="reopen"]');
  const toggle = make("button", "nk-comment-toggle", "Resolved");
  toggle.type = "button";
  const draw = () => {
    const resolved = el.classList.contains("is-resolved");
    toggle.setAttribute("aria-expanded", String(el.classList.contains("is-open")));
    if (resolve) { resolve.dataset.action = resolved ? "reopen" : "resolve"; resolve.textContent = resolved ? "Reopen" : "Resolve"; }
  };
  toggle.addEventListener("click", () => { el.classList.toggle("is-open"); draw(); });
  head?.append(toggle);
  el.addEventListener("click", (e) => {
    const action = e.target.closest("[data-action]");
    if (!action || action.closest(".nk-comment") !== el || !action.closest(".nk-comment-foot")) return;
    const name = action.dataset.action;
    if (name === "resolve") { el.classList.add("is-resolved"); el.classList.remove("is-open"); draw(); toggle.focus(); }
    if (name === "reopen") { el.classList.remove("is-resolved", "is-open"); draw(); }
    emit(el, "nk:confirm", { action: name });
  });
  draw();
  watch(el, draw, ["class"]);
}

/* ---- Reactions: .nk-reactions data-choices='["+1","✓"]' of button.nk-reaction
   data-value data-count aria-pressed. nk:change {value, on}. A count of 0 removes
   the pill. el.nkSet([{value, count, on}]) without an event. ---- */
// The reaction itself, marked so js/emoji.js (if loaded) draws it in the page's pack.
const reactionFace = (value) => { const s = make("span", "nk-reaction-face", value); s.dataset.emoji = value; return s; };
function enhanceReactions(box) {
  if (!once(box, "nkReactions")) return;
  const pills = () => [...box.querySelectorAll(":scope > .nk-reaction")];
  const paint = (b) => {
    const n = known(b.dataset.count);
    b.type = "button";
    b.setAttribute("aria-pressed", b.getAttribute("aria-pressed") === "true" ? "true" : "false");
    b.setAttribute("aria-label", `${b.dataset.value}: ${format.plural(n, "person", "people")}`);
    b.replaceChildren(reactionFace(b.dataset.value), make("span", "nk-reaction-count", format.num(n)));
  };
  const addPill = (value, count, on) => {
    const b = make("button", "nk-reaction");
    b.dataset.value = value;
    b.dataset.count = String(count);
    b.setAttribute("aria-pressed", String(!!on));
    paint(b);
    add ? add.before(b) : box.append(b);
    return b;
  };
  const toggle = (value) => {
    let b = pills().find((p) => p.dataset.value === value), on = true;
    if (!b) b = addPill(value, 1, true);
    else {
      on = b.getAttribute("aria-pressed") !== "true";
      const n = (Number(b.dataset.count) || 0) + (on ? 1 : -1);
      if (n <= 0) {
        const next = b.nextElementSibling?.matches("button") ? b.nextElementSibling : b.previousElementSibling;
        if (document.activeElement === b) next?.focus();
        b.remove();
      } else {
        b.dataset.count = String(n);
        b.setAttribute("aria-pressed", String(on));
        paint(b);
      }
    }
    emit(box, "nk:change", { value, on });
  };
  const choices = json(box.dataset.choices, []);
  let add = null;
  if (choices.length) {
    add = make("button", "nk-reactions-add");
    add.type = "button";
    add.setAttribute("aria-label", "Add a reaction");
    add.setAttribute("aria-haspopup", "menu");
    add.setAttribute("aria-expanded", "false");
    add.dataset.tooltip = "Add a reaction";
    add.append(icon("plus"));
    const menu = make("div", "nk-menu nk-reactions-menu");
    menu.popover = "auto";
    menu.setAttribute("role", "menu");
    menu.setAttribute("aria-label", "Reactions");
    for (const c of choices) {
      const item = make("button", "nk-menu-item");
      item.append(reactionFace(c));
      item.type = "button";
      item.setAttribute("role", "menuitem");
      item.dataset.value = c;
      menu.append(item);
    }
    box.append(add, menu);
    follow(menu, add);
    let wasOpen = false;
    add.addEventListener("pointerdown", () => { wasOpen = menu.matches(":popover-open"); });
    add.addEventListener("click", () => {
      if (wasOpen || menu.matches(":popover-open")) menu.hidePopover();
      else { menu.showPopover(); place(menu, add); menu.querySelector(".nk-menu-item")?.focus({ preventScroll: true }); }
      wasOpen = false;
    });
    menu.addEventListener("toggle", (e) => add.setAttribute("aria-expanded", String(e.newState === "open")));
    menu.addEventListener("keydown", (e) => {
      const items = [...menu.querySelectorAll(".nk-menu-item")];
      const j = arrowIndex(e, items.indexOf(document.activeElement), items.length, { axis: "both", rtl: isRtl(menu) });
      if (j != null) { e.preventDefault(); items[j].focus(); }
      else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); menu.hidePopover(); add.focus(); }
      else if (e.key === "Tab") { menu.hidePopover(); add.focus(); }
    });
    menu.addEventListener("click", (e) => {
      const item = e.target.closest(".nk-menu-item");
      if (!item) return;
      menu.hidePopover();
      add.focus();
      toggle(item.dataset.value);
    });
  }
  for (const b of pills()) { if ((Number(b.dataset.count) || 0) <= 0) b.remove(); else paint(b); }
  box.addEventListener("click", (e) => {
    const b = e.target.closest(".nk-reaction");
    if (b && box.contains(b)) toggle(b.dataset.value);
  });
  box.nkSet = (list) => {
    pills().forEach((p) => p.remove());
    for (const { value, count, on } of list ?? []) if (count > 0) addPill(value, count, on);
  };
}

/* ---- Presence: .nk-presence data-people='[{"name","state","tone","agent"}]'. The
   kit draws up to three avatars, the count, and on hover or focus who and what.
   Change the attribute and it follows. Nobody is 0, a missing list is "—". ---- */
const SHOWN = 3;
const initials = (name) => { const w = String(name ?? "?").split(/[\s_-]+/).filter(Boolean); return (w.length > 1 ? w[0][0] + w[1][0] : String(name ?? "?").slice(0, 2)); };
function enhancePresence(el) {
  if (!once(el, "nkPresence")) return;
  el.tabIndex = 0;
  el.setAttribute("role", "group");
  const people = () => json(el.dataset.people, null);
  const refresh = peek(el, (p) => {
    for (const { name, state, tone } of people() ?? []) {
      const row = make("div", "nk-presence-row"), led = make("span", "nk-led");
      if (tone) led.dataset.tone = tone;
      row.append(led, make("span", "", name), make("small", "", state ?? ""));
      p.append(row);
    }
  }, "nk-presence-pop");
  const draw = () => {
    const list = people();
    const stack = make("span", "nk-avatars");
    stack.setAttribute("aria-hidden", "true");
    for (const { name, agent } of (list ?? []).slice(0, SHOWN)) stack.append(make("span", `nk-avatar${agent ? " is-agent" : ""}`, initials(name)));
    if (list?.length > SHOWN) stack.append(make("span", "nk-avatar is-more", `+${list.length - SHOWN}`));
    const n = list ? format.num(list.length) : format.UNKNOWN;
    el.replaceChildren(...(list?.length ? [stack] : []), make("span", "nk-presence-count", `${n} here`));
    el.setAttribute("aria-label", `${n} here${list?.length ? `: ${list.map((x) => x.name).join(", ")}` : ""}`);
    refresh();
  };
  draw();
  watch(el, draw, ["data-people"]);
}

/* ---- Typing: .nk-typing data-ms="6000". Adds the dots and fades after data-ms;
   no data-ms stays until you clear it. el.nkSet("Sam is typing") restarts it,
   el.nkSet("") stops it now. ---- */
function enhanceTyping(el) {
  if (!once(el, "nkTyping")) return;
  el.setAttribute("role", "status");
  const label = make("span", "", el.textContent.trim());
  const d = dots();
  d.removeAttribute("data-tone");
  el.replaceChildren(label, d);
  let timer = 0;
  const arm = () => {
    clearTimeout(timer);
    el.classList.toggle("is-gone", !label.textContent);
    const ms = known(el.dataset.ms);
    if (label.textContent && ms > 0) timer = setTimeout(() => el.classList.add("is-gone"), ms);
  };
  el.nkSet = (text) => { label.textContent = text ?? ""; arm(); };
  arm();
}

register("details.nk-reasoning", enhanceReasoning);
register("details.nk-toolcall", enhanceToolcall);
register(".nk-plan", enhancePlan);
register(".nk-agent-status", enhanceAgentStatus);
register(".nk-cite", enhanceCite);
register(".nk-source-list > li > a", enhanceSourceRow);
register(".nk-suggestions", enhanceSuggestions);
register(".nk-response-actions", enhanceResponseActions);
register(".nk-context", enhanceContext);
register(".nk-comment", enhanceComment);
register(".nk-reactions", enhanceReactions);
register(".nk-presence", enhancePresence);
register(".nk-typing", enhanceTyping);
