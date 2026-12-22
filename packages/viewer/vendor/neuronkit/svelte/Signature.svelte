<script>
  // <Signature bind:this={pad} bind:empty label="Sign off hero shot v4" onchange={({ empty, strokes }) => …} />
  // pad.value("svg" | "png") gives dark ink on transparent, null when empty; pad.clear().
  // disabled locks it.
  import { nk } from "./nk.js";
  let { empty = $bindable(true), label = "Signature", disabled = false, height, onchange } = $props();
  let el = $state();
  export function value(kind = "svg") { return el?.nkValue?.(kind) ?? null; }
  export function clear() { el?.nkSet?.(null); empty = true; }
  const got = (_, e) => { empty = e.detail.empty; onchange?.({ empty: e.detail.empty, strokes: e.detail.strokes }); };
</script>
<div bind:this={el} class="nk-signature" aria-label={label} aria-disabled={disabled ? "true" : undefined} style:--signature-h={height} use:nk={{ onchange: got }}></div>
