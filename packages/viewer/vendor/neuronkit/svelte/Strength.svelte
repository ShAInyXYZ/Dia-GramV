<script>
  // <Strength for="#password" min={8} value={password} /> — four segments, a word and
  // one fact, for the field that for points at. It redraws as the field is typed in;
  // pass the same value you bind to the field and it also redraws when code sets it.
  // strength(text) from neuronkit.js gives the same verdict to code.
  import { nk } from "./nk.js";
  let { for: target, min, value } = $props();
  $effect(() => { value; document.querySelector(target)?.dispatchEvent(new Event("input")); });
</script>
<div class="nk-strength" data-for={target} data-min={min} use:nk></div>
