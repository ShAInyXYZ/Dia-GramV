<script>
  // <Curve bind:points xMin={0} xMax={10} yMin={0} yMax={1} label="Brush falloff" />
  // points: [{ x, y, in?, out?, mode? }] (smooth · linear · step), in the curve's own
  // units; it comes back on release with the handles filled in. mode="easing" locks the
  // ends to 0,0 and 1,1. The ranges and mode are read once.
  // Load the family:  import "neuronkit/css/tools.css";
  import { untrack } from "svelte";
  import { nk } from "./nk.js";
  import "../js/tools.js";
  let { points = $bindable([]), xMin, xMax, yMin, yMax, mode, label, disabled = false, onchange } = $props();
  let el = $state(), seen = untrack(() => JSON.stringify(points));
  // only a change that didn't come from the kit goes back in (a reload drops the selected key)
  $effect(() => { const s = JSON.stringify(points); if (s !== seen && el?.nkSet) { seen = s; el.nkSet($state.snapshot(points)); } });
  const got = (v) => { seen = JSON.stringify(v); points = v; onchange?.(v); };
</script>
<div bind:this={el} class="nk-curve" data-points={untrack(() => seen)} data-x-min={xMin} data-x-max={xMax} data-y-min={yMin} data-y-max={yMax} data-mode={mode} aria-label={label} aria-disabled={disabled ? "true" : undefined} use:nk={{ onchange: got }}></div>
