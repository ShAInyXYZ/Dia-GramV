<script>
  // <Gradient bind:stops label="Light ramp" onchange={({ stops, css }) => …} />
  // stops: [{ pos 0–1, color "#rrggbb", alpha 0–1 }]. Click the strip to add, drag a stop
  // to move it, far off to remove it. onchange also gets the CSS gradient.
  // Load the family:  import "neuronkit/css/tools.css";
  import { untrack } from "svelte";
  import { nk } from "./nk.js";
  import "../js/tools.js";
  let { stops = $bindable([]), label, disabled = false, onchange } = $props();
  let el = $state(), seen = untrack(() => JSON.stringify(stops));
  $effect(() => { const s = JSON.stringify(stops); if (s !== seen && el?.nkSet) { seen = s; el.nkSet($state.snapshot(stops)); } });
  const got = (v) => { seen = JSON.stringify(v.stops); stops = v.stops; onchange?.(v); };
</script>
<div bind:this={el} class="nk-gradient" data-stops={untrack(() => seen)} aria-label={label} aria-disabled={disabled ? "true" : undefined} use:nk={{ onchange: got }}></div>
