<script>
  // <Slider bind:value min={0} max={10} step={1} label="Steps" ticks={11} labels={["0","5","10"]} />
  import { nk, nkId } from "./nk.js";
  let { value = $bindable(0), min = 0, max = 100, step = 1, unit, label, ticks, labels, disabled = false, id = nkId("slider"), onchange } = $props();
  let el;
  // a value set from code: let the kit repaint the fill, the reading and the scale
  $effect(() => { value; el?.dispatchEvent(new Event("input")); });
</script>
<div class="nk-slider-row" use:nk>
  {#if label}<label for={id} style="color:var(--muted);font-size:var(--fs-small)">{label}</label>{/if}
  <input bind:this={el} {id} class="nk-slider" type="range" {min} {max} {step} {disabled} data-unit={unit} bind:value onchange={() => onchange?.(Number(value))}>
  <output></output>
  {#if ticks}<div class="nk-scale" data-for={id} data-ticks={ticks} data-labels={labels ? JSON.stringify(labels) : undefined}></div>{/if}
</div>
