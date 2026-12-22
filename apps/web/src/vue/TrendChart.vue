<script setup lang="ts">
import { computed, ref } from "vue";

type Point = {
  date?: string;
  month?: string;
  [key: string]: string | number | null | undefined;
};

const props = defineProps<{
  rows: Point[];
  monthly: boolean;
  metric: string;
  series: Record<string, string>;
  formatLabel: (value: string) => string;
  formatNumber: (value: number | null) => string;
}>();

const emit = defineEmits<{
  "update:metric": [value: string];
}>();

const hover = ref<number | undefined>(undefined);
const values = computed(() =>
  props.rows.map((r) => (r[props.metric] ?? null) as number | null),
);
const at = computed(() =>
  Math.max(0, Math.min(hover.value ?? props.rows.length - 1, props.rows.length - 1)),
);
const stamp = (i: number) => {
  const row = props.rows[i];
  if (!row) return "";
  return props.formatLabel(props.monthly ? row.month! : row.date!);
};
const top = computed(() => Math.max(1, ...values.value.map((v) => v ?? 0)));
const barWidth = computed(() => 600 / Math.max(1, props.rows.length));
const peak = computed(() =>
  values.value.every((v) => v === null)
    ? "—"
    : Math.max(...values.value.map((v) => v ?? 0)),
);

function onPointerMove(e: PointerEvent) {
  const target = e.currentTarget as HTMLElement;
  const box = target.getBoundingClientRect();
  hover.value = Math.max(
    0,
    Math.min(
      props.rows.length - 1,
      Math.floor(((e.clientX - box.left) * props.rows.length) / box.width),
    ),
  );
}
</script>

<template>
  <section class="panel reportBox">
    <div class="pageHead">
      <h2>{{ monthly ? "Monthly" : "Daily" }} trend</h2>
      <select
        aria-label="Trend metric"
        :value="metric"
        @change="emit('update:metric', ($event.target as HTMLSelectElement).value)"
      >
        <option v-for="(title, key) in series" :key="key" :value="key">
          {{ title }}
        </option>
      </select>
    </div>
    <p class="chartValue" aria-live="polite">
      {{ stamp(at) }}
      <b>{{ values[at] == null ? "No history" : formatNumber(values[at]) }}</b>
    </p>
    <div class="chartPlot">
      <svg
        viewBox="0 0 600 145"
        preserveAspectRatio="none"
        :aria-label="series[metric] + ' by ' + (monthly ? 'month' : 'day')"
        role="img"
      >
        <line
          v-for="y in [4, 71, 138]"
          :key="y"
          :x1="0"
          :x2="600"
          :y1="y"
          :y2="y"
          stroke="#dbe5e8"
          stroke-dasharray="4 3"
        />
        <g v-for="(v, i) in values" :key="i">
          <rect
            :x="i * barWidth"
            :width="barWidth"
            :height="138"
            :fill="v === null ? '#edf1f4' : i === at ? '#dbf3ec' : 'transparent'"
          />
          <rect
            v-if="v !== null"
            :x="(i + 0.12) * barWidth"
            :width="barWidth * 0.76"
            :y="138 - Math.max(1, (134 * (v ?? 0)) / top)"
            :height="Math.max(1, (134 * (v ?? 0)) / top)"
            :rx="Math.min(4, barWidth / 5)"
            :fill="i === at ? '#084f47' : '#199782'"
          />
        </g>
      </svg>
      <input
        type="range"
        :min="0"
        :max="Math.max(0, rows.length - 1)"
        :value="at"
        aria-label="Inspect trend"
        :aria-valuetext="stamp(at) + ' ' + formatNumber(values[at])"
        @input="hover = Number(($event.target as HTMLInputElement).value)"
        @pointermove="onPointerMove"
      />
    </div>
    <div class="axis">
      <span>{{ stamp(0) }}</span>
      <span>Peak {{ peak }}</span>
      <span v-if="rows.length > 1">{{ stamp(rows.length - 1) }}</span>
    </div>
  </section>
</template>
