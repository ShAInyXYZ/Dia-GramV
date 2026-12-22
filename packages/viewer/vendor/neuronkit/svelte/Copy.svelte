<script>
  // <Copy text="run-8812" label="Copy run id" /> — an icon key; from="#field" copies
  // that field's value (or an element's text). With children it is a button with words.
  // field shows the text in an inset with the key at its end:
  // <Copy field text="https://rig-01.local:8188/v1/runs/8812" label="Copy URL" />
  import { nk } from "./nk.js";
  let { text, from, label = "Copy", field = false, children } = $props();
</script>
{#if field}
  <div class="nk-copy-field"><code class="nk-copy-value">{text}</code><button class="nk-copy nk-icon-button is-ghost" type="button" aria-label={label} data-tooltip={label} use:nk></button></div>
{:else if children}
  <button class="nk-copy nk-button" type="button" data-copy-text={text} data-copy-from={from} use:nk>{@render children()}</button>
{:else}
  <button class="nk-copy nk-icon-button" type="button" aria-label={label} data-tooltip={label} data-copy-text={text} data-copy-from={from} use:nk></button>
{/if}
