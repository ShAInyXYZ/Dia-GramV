<script>
  // <Picker label="Layout" bind:value options={[{ id, name, desc?, group?, meta?, disabled? }]} />
  // small fits a toolbar, quiet hides the face. The menu filters over six choices.
  // A choice may carry an icon and a tone; icon gives the picker one of its own,
  // and iconOnly shows the icon alone (the name is in the tooltip). bare drops
  // the face and the arrow; a choice's face is a shorter text for the button.
  import { nk } from "./nk.js";
  let {
    label, value = $bindable(), options = [], disabled = false, small = false, quiet = false, bare = false, icon, iconOnly = false,
    onchange, ...rest
  } = $props();
  let el = $state();
  $effect(() => { el?.nkSet?.(value); });
</script>
<span style="display:contents">
  <button bind:this={el} type="button" class="nk-button nk-picker" class:is-sm={small} class:is-quiet={quiet} class:is-bare={bare} class:is-icon={iconOnly}
    data-label={label} data-icon={icon} data-value={value} data-options={JSON.stringify(options)} aria-label={label}
    {disabled} {...rest}
    use:nk={{ onchange: (v) => { value = v; onchange?.(v); } }}></button>
</span>
