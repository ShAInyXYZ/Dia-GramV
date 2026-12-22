<script>
  // <Spark values={[3,4,6,5,8]} tone="warn" width={96} /> — null is a gap.
  import { drawSpark } from "../js/neuronkit.js";
  let { values = [], tone, width, height, label } = $props();
  let el = $state();
  $effect(() => { values; if (el) drawSpark(el); });
</script>
<span bind:this={el} class="nk-spark" data-tone={tone} data-values={JSON.stringify(values)} aria-label={label} style:--spark-w={width ? `${width}px` : undefined} style:--spark-h={height ? `${height}px` : undefined}></span>
