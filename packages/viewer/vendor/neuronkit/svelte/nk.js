// NeuronKit for Svelte 5 — the glue. The components in this folder render the
// kit's own markup and let neuronkit.js do the behaviour, so a Svelte app and
// a plain page look and act the same. Import the CSS once in your app:
//   import "neuronkit/css";
// then the components:  import { Knob, Select } from "neuronkit/svelte";
import { enhance, toast, icon, init } from "../js/neuronkit.js";

let uid = 0;
export const nkId = (prefix = "nk") => `${prefix}-${++uid}`;

/* use:nk — enhances the node (and what's inside it) once, and forwards the
   kit's events: use:nk={{ onchange: (v) => …, onconfirm: (action) => … }}. */
export function nk(node, handlers = {}) {
  let h = handlers;
  const change = (e) => h.onchange?.(e.detail?.value, e);
  const confirm = (e) => h.onconfirm?.(e.detail?.action, e);
  node.addEventListener("nk:change", change);
  node.addEventListener("nk:confirm", confirm);
  enhance(node);
  return {
    update(next) { h = next ?? {}; },
    destroy() { node.removeEventListener("nk:change", change); node.removeEventListener("nk:confirm", confirm); },
  };
}

export { enhance, toast, icon, init };
