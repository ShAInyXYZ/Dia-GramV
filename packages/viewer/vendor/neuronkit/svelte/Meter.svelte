<script>
  // <Meter label="Memory" frac={0.41} value="41%" tone="warn" /> — the segmented meter.
  import { nk } from "./nk.js";
  import { drawSeg } from "../js/neuronkit.js";
  let { label, frac = 0, value, tone } = $props();
  let seg;
  $effect(() => { frac; tone; if (seg) drawSeg(seg); });
</script>
<div class="nk-meter" use:nk>
  <span class="nk-meter-label">{label}</span>
  <div bind:this={seg} class="nk-seg" data-frac={frac} data-tone={tone}></div>
  <span class="nk-meter-value">{value ?? `${Math.round(frac * 100)}%`}</span>
</div>
