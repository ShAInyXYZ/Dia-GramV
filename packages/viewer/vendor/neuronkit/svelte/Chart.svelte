<script>
  // <Chart series={[{ name: "GPU0 junction", values: [71, 72, null, 74] }]} start={t0} step={60} unit="°C" limit={95} />
  // A time series with axes; the stretch past the limit turns red. null is a gap.
  // Hover or arrow keys read a point. Change series (or push into it) and it redraws.
  import { nk } from "./nk.js";
  import { drawChart } from "../js/neuronkit.js";
  let { series = [], start, step = 60, unit = "", limit, min, max, height, label } = $props();
  let el = $state();
  const data = $derived(JSON.stringify(series.map((s) => ({ ...s, values: [...s.values] }))));
  const t0 = $derived(start instanceof Date ? start.getTime() : start);
  $effect(() => { data; t0; limit; min; max; unit; if (el) drawChart(el); });
</script>
<figure bind:this={el} class="nk-chart" data-series={data} data-start={t0} data-step={step} data-unit={unit} data-limit={limit} data-min={min} data-max={max} aria-label={label} style:--chart-h={height ? `${height}px` : undefined} use:nk></figure>
