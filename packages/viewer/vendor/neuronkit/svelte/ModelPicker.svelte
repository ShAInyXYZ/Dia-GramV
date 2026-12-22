<script>
  // <ModelPicker bind:value models={[{ id, name, desc?, meta?, disabled?, group? }]} />
  // The quiet picker and its menu, with a filter over six models. An id it doesn't know prints —.
  // Load the family:  import "neuronkit/css/ai.css";
  import { nk } from "./nk.js";
  import "../js/ai.js";
  let { value = $bindable(), models = [], disabled = false, onchange } = $props();
  let el = $state();
  $effect(() => { el?.nkSet?.(value); });
</script>
<div style="display:contents">
  <button bind:this={el} class="nk-modelpicker" type="button" data-value={value} data-models={JSON.stringify(models)} aria-label="Model" {disabled} use:nk={{ onchange: (v) => { value = v; onchange?.(v); } }}></button>
</div>
