<script>
  // <Shortcut bind:value label="Command palette" taken={{ "Ctrl+S": "Save run" }} />
  // Click to arm, press the combination ("Ctrl+Shift+K"); Escape cancels, Backspace
  // clears (""). A taken combination says who has it and isn't kept.
  import { nk } from "./nk.js";
  let { value = $bindable(""), label, taken, disabled = false, onchange } = $props();
  let el = $state();
  $effect(() => { el?.nkSet?.(value); });
</script>
<button bind:this={el} class="nk-shortcut" type="button" aria-label={label} data-value={value} data-taken={taken ? JSON.stringify(taken) : undefined} {disabled} use:nk={{ onchange: (v) => { value = v; onchange?.(v); } }}></button>
