<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import {
  Building2,
  Clock3,
  Download,
  ListChecks,
  MessagesSquare,
  Phone,
} from "lucide-vue-next";
import { api, pretty } from "../api";
import { localDate, reportRange } from "../metrics";
import TrendChart from "./TrendChart.vue";

type Values = Record<string, number | null>;
type Point = {
  date?: string;
  month?: string;
  [key: string]: string | number | null | undefined;
};
type Segment = {
  label: string;
  leads: number;
  won: number;
  conversion: number | null;
};
type SalesReport = {
  daily: Point[];
  monthly: Point[];
  totals: Values;
  outcomes: Values;
  stages: Values;
  funnel: Values;
  sources: Segment[];
  projects: Segment[];
  owners: Segment[];
  inventory: { since: string; counts: Values | null };
  generated: string;
};

const props = defineProps<{
  owner: string;
  project: string;
  stage: string;
  admin: boolean;
  monthly: boolean;
  revision: number;
}>();

const series: Record<string, string> = {
  leads: "Leads added",
  calls: "Calls logged",
  visits: "Visits scheduled",
  attended: "Visits completed",
  followups: "Follow-ups due",
  completed: "Follow-ups completed",
  sent: "Simulator sent",
  received: "Simulator received",
  available: "Available units",
};

const percent = (v: number | null) => (v == null ? "—" : v.toFixed(1) + "%");
const number = (v: number | null) =>
  v == null ? "—" : v.toLocaleString("en-IN");
const label = (value: string) =>
  new Date(value + (value.length === 7 ? "-01" : "") + "T12:00:00").toLocaleDateString(
    "en-GB",
    value.length === 7
      ? { month: "short", year: "numeric" }
      : { day: "numeric", month: "short", year: "numeric" },
  );

const grain = ref("monthly");
const metric = ref("leads");
const preset = ref(props.monthly ? "year" : "30");
const range = ref(reportRange(preset.value, new Date()));
const failure = ref("");
const fileError = ref("");
const downloading = ref(false);
const response = ref<{ key: string; report: SalesReport } | undefined>(undefined);

const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
const today = computed(() => localDate(new Date()));
const requestJson = computed(() =>
  JSON.stringify({
    ...range.value,
    zone,
    owner: props.owner || null,
    stage: props.stage || null,
    project: props.project || null,
  }),
);
const requestKey = computed(() => requestJson.value + props.revision);
const report = computed(() =>
  response.value?.key === requestKey.value ? response.value.report : undefined,
);

let timer: ReturnType<typeof setTimeout> | undefined;
let fetchSeq = 0;

watch(
  [requestJson, requestKey, today, () => range.value.start, () => range.value.through],
  () => {
    if (timer) clearTimeout(timer);
    const seq = ++fetchSeq;
    const key = requestKey.value;
    const body = requestJson.value;
    failure.value = "";
    fileError.value = "";
    response.value = undefined;
    if (
      !range.value.start ||
      !range.value.through ||
      range.value.start > range.value.through ||
      range.value.through > today.value ||
      Date.parse(range.value.through) - Date.parse(range.value.start) > 365 * 86400000
    ) {
      failure.value =
        "Choose a valid range of up to 366 days ending no later than today.";
      return;
    }
    timer = setTimeout(() => {
      api<SalesReport>("reports/sales", JSON.parse(body))
        .then((data) => {
          if (seq === fetchSeq) response.value = { key, report: data };
        })
        .catch((err) => {
          if (seq === fetchSeq) failure.value = (err as Error).message;
        });
    }, 150);
  },
  { immediate: true },
);

onBeforeUnmount(() => {
  fetchSeq++;
  if (timer) clearTimeout(timer);
});

function onPresetChange(e: Event) {
  const p = (e.target as HTMLSelectElement).value;
  preset.value = p;
  if (p !== "custom") range.value = reportRange(p, new Date());
}

function onDateChange(field: "start" | "through", e: Event) {
  preset.value = "custom";
  range.value = {
    ...range.value,
    [field]: (e.target as HTMLInputElement).value,
  };
}

async function download(format: string) {
  downloading.value = true;
  fileError.value = "";
  try {
    const r = await fetch("/api/v1/reports/sales/export?format=" + format, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-EstatePilot": "1" },
      body: requestJson.value,
    });
    if (!r.ok) {
      if (r.status === 401) window.dispatchEvent(new Event("expired"));
      throw Error("Unable to export report. Refresh and try again.");
    }
    const url = URL.createObjectURL(await r.blob());
    const a = document.createElement("a");
    a.href = url;
    a.download =
      "estatepilot-demo-" + range.value.start + "-" + range.value.through + "." + format;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  } catch (e) {
    fileError.value = (e as Error).message;
  } finally {
    downloading.value = false;
  }
}

const isMonthlyGrain = computed(() => grain.value === "monthly");
const ledgerRows = computed(() =>
  report.value ? (isMonthlyGrain.value ? report.value.monthly : report.value.daily) : [],
);
const ledgerCols = computed<Record<string, string>>(() => ({
  leads: "Leads",
  won: "Now won",
  ...(isMonthlyGrain.value ? { conversion: "Win rate" } : {}),
  calls: "Calls",
  visits: "Visits",
  attended: "Attended",
  missed: "No-shows",
  followups: "Due",
  completed: "Completed",
  ...(isMonthlyGrain.value ? { completion: "Completion" } : {}),
  failed: "Failed",
  cancelled: "Cancelled",
  sent: "Sim. sent",
  received: "Sim. received",
  available: "Available units",
}));

const summaryCards = computed(() => {
  if (!report.value) return [];
  const t = report.value.totals;
  return [
    {
      title: "Leads added",
      value: number(t.leads),
      detail: number(t.won) + " now won",
      icon: Building2,
    },
    {
      title: "Lead conversion",
      value: percent(t.conversion),
      detail: "Current won share",
      icon: ListChecks,
    },
    {
      title: "First outreach",
      value: t.response_minutes == null ? "—" : number(t.response_minutes) + " min",
      detail: t.contacted ? "Mean for " + t.contacted + " leads" : "No outreach recorded",
      icon: Clock3,
    },
    {
      title: "Calls logged",
      value: number(t.calls),
      detail: "All recorded outcomes",
      icon: Phone,
    },
    {
      title: "Visit conversion",
      value: percent(t.visit_conversion),
      detail: t.visitors
        ? t.visit_wins + " of " + t.visitors + " visitors now won"
        : "No visits completed",
      icon: Building2,
    },
    {
      title: "Follow-ups",
      value: percent(t.completion),
      detail: t.followups
        ? t.completed + " of " + t.followups + " due completed"
        : "No follow-ups due",
      icon: ListChecks,
    },
    {
      title: "Simulator replies",
      value: percent(t.reply_rate),
      detail: t.recipients
        ? t.replies + " of " + t.recipients + " recipients replied"
        : "No simulated sends",
      icon: MessagesSquare,
    },
    {
      title: "Available units",
      value: number(report.value.inventory.counts?.available ?? null),
      detail: "At period end • project only",
      icon: Building2,
    },
  ];
});

const barMax = (data: Values) => Math.max(1, ...Object.values(data).map((v) => v ?? 0));
const hasKeys = (data: Values) => Object.keys(data).length > 0;
</script>

<template>
  <div class="reports">
    <div class="range">
      <label>
        Period
        <select :value="preset" @change="onPresetChange">
          <option value="week">Last 7 days</option>
          <option value="30">Last 30 days</option>
          <option value="month">This month</option>
          <option value="last">Last month</option>
          <option value="year">Last 12 months</option>
          <option value="custom">Custom dates</option>
        </select>
      </label>
      <label>
        From
        <input
          type="date"
          :value="range.start"
          :max="today"
          @input="onDateChange('start', $event)"
        />
      </label>
      <label>
        Through
        <input
          type="date"
          :value="range.through"
          :max="today"
          @input="onDateChange('through', $event)"
        />
      </label>
      <div v-if="admin" class="exports">
        <button
          v-for="f in ['csv', 'xlsx']"
          :key="f"
          :disabled="!report || downloading"
          @click="download(f)"
        >
          <Download :size="15" />
          Export {{ f.toUpperCase() }}
        </button>
      </div>
    </div>

    <p v-if="fileError" role="alert">{{ fileError }}</p>
    <p v-if="failure" role="alert">{{ failure }}</p>
    <p v-else-if="!report" role="status">Preparing report…</p>

    <template v-else>
      <div class="scopeNote">
        <span>{{ label(range.start) }} – {{ label(range.through) }} · {{ zone }}</span>
        <span>Updated {{ new Date(report.generated).toLocaleTimeString() }}</span>
      </div>

      <template v-if="monthly">
        <section class="panel reportBox">
          <div class="pageHead">
            <h2>Performance report</h2>
            <select aria-label="Group report by" v-model="grain">
              <option value="monthly">Monthly</option>
              <option value="daily">Daily</option>
            </select>
          </div>
          <p>
            Each row covers the selected dates only. Scroll across for follow-ups,
            simulator activity and stock.
          </p>
          <div class="reportScroll ledger" tabindex="0">
            <table aria-label="Performance report">
              <thead>
                <tr>
                  <th>{{ isMonthlyGrain ? "Month" : "Day" }}</th>
                  <th v-for="name in Object.values(ledgerCols)" :key="name">{{ name }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in ledgerRows" :key="row.date || row.month">
                  <td>{{ label(row.date || row.month!) }}</td>
                  <td v-for="key in Object.keys(ledgerCols)" :key="key">
                    {{
                      key === "conversion" || key === "completion"
                        ? percent((row[key] ?? null) as number | null)
                        : number((row[key] ?? null) as number | null)
                    }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
        <TrendChart
          :key="grain"
          :rows="ledgerRows"
          :monthly="isMonthlyGrain"
          :metric="metric"
          :series="series"
          :format-label="label"
          :format-number="number"
          @update:metric="metric = $event"
        />
      </template>

      <div v-else class="chartPair">
        <TrendChart
          :rows="report.daily"
          :monthly="false"
          :metric="metric"
          :series="series"
          :format-label="label"
          :format-number="number"
          @update:metric="metric = $event"
        />
        <section class="panel reportBox">
          <h2>Sales funnel</h2>
          <p>Leads created in range. Each step requires the previous one.</p>
          <div v-for="(n, key) in report.funnel" :key="key" class="reportBar">
            <span>{{ pretty(String(key)) }}</span>
            <div>
              <i :style="{ width: ((n ?? 0) * 100) / barMax(report.funnel) + '%' }" />
            </div>
            <b>{{ number(n) }}</b>
          </div>
          <p v-if="!hasKeys(report.funnel)">No records in this period.</p>
        </section>
      </div>

      <section class="reportMetrics">
        <div v-for="card in summaryCards" :key="card.title" class="panel stat">
          <div>
            <component :is="card.icon" :size="16" />
            {{ card.title }}
          </div>
          <strong>{{ card.value }}</strong>
          <small>{{ card.detail }}</small>
        </div>
      </section>

      <details class="definitions">
        <summary>How these numbers are calculated</summary>
        <p>
          Leads are grouped by creation date, current owner and current stage. Won
          counts use their current status. Archived leads are excluded. The funnel
          requires outreach, then a completed visit scheduled after that outreach,
          then current won status. A direct sale can count as won without passing
          every funnel step.
        </p>
        <p>
          First outreach measures time to the first logged call attempt or simulated
          send by period end. Activity includes older leads. Calls and messages use
          their log dates. Visits and follow-ups use scheduled dates and current
          outcomes. Visit conversion counts distinct visitors now won. Completion
          includes done and simulated steps, excluding cancelled tasks and visits.
        </p>
        <p>
          WhatsApp is simulated. Reply rate counts unique recipients who replied
          after a send in the same period. Inventory follows the project filter
          only. A dash indicates missing history or a rate with no eligible records.
        </p>
      </details>

      <div class="chartPair">
        <section
          v-for="section in [
            { title: 'Lead sources', rows: report.sources, show: true },
            { title: 'Project performance', rows: report.projects, show: true },
            { title: 'Salesperson performance', rows: report.owners, show: admin },
          ].filter((s) => s.show)"
          :key="section.title"
          class="panel reportBox"
        >
          <h2>{{ section.title }}</h2>
          <div v-if="section.rows.length" class="reportScroll">
            <table :aria-label="section.title">
              <thead>
                <tr>
                  <th>Group</th>
                  <th>Leads</th>
                  <th>Won</th>
                  <th>Win rate</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(r, i) in section.rows" :key="i">
                  <td>{{ r.label }}</td>
                  <td>{{ r.leads }}</td>
                  <td>{{ r.won }}</td>
                  <td>{{ percent(r.conversion) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p v-else>No leads created in this period.</p>
        </section>

        <section
          v-for="bar in [
            { title: 'Current lead stages', data: report.stages, caption: '' },
            { title: 'Call outcomes', data: report.outcomes, caption: '' },
            {
              title: 'Site visits',
              data: {
                Scheduled: report.totals.visits,
                Completed: report.totals.attended,
                'No-shows': report.totals.missed,
              },
              caption: 'Visits scheduled in range, excluding cancellations.',
            },
            {
              title: 'Follow-up activity',
              data: {
                Due: report.totals.followups,
                Completed: report.totals.completed,
                Failed: report.totals.failed,
              },
              caption: '',
            },
            {
              title: 'WhatsApp simulator',
              data: {
                Sent: report.totals.sent,
                Received: report.totals.received,
                Recipients: report.totals.recipients,
                'Recipients who replied': report.totals.replies,
              },
              caption: '',
            },
            {
              title: 'Inventory at period end',
              data: report.inventory.counts ?? {},
              caption:
                'Tracking began ' +
                label(report.inventory.since) +
                '. Earlier stock levels are unavailable.',
            },
          ]"
          :key="bar.title"
          class="panel reportBox"
        >
          <h2>{{ bar.title }}</h2>
          <p v-if="bar.caption">{{ bar.caption }}</p>
          <div v-for="(n, key) in bar.data" :key="key" class="reportBar">
            <span>{{ pretty(String(key)) }}</span>
            <div>
              <i :style="{ width: ((n ?? 0) * 100) / barMax(bar.data) + '%' }" />
            </div>
            <b>{{ number(n) }}</b>
          </div>
          <p v-if="!hasKeys(bar.data)">No records in this period.</p>
        </section>
      </div>
    </template>
  </div>
</template>
