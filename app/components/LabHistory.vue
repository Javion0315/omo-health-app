<script setup lang="ts">
import { labHistory, difference, type Reading } from "../../domain/labs";
import { useHealth } from "../store";
const s = useHealth(),
  { tr } = s;
const readings = computed(() => labHistory(s.rows));
const names = computed(() =>
  [...new Set(readings.value.map((r) => r.name))].sort(),
);
const chosen = ref("");
const current = computed(() =>
  names.value.includes(chosen.value) ? chosen.value : readings.value[0]?.name,
);
const filtered = computed(() =>
  readings.value.filter((r) => r.name === current.value),
);
function change(a: Reading, i: number) {
  const rows = filtered.value;
  const b = rows[i + 1];
  if (
    !b ||
    rows[i - 1]?.date === a.date ||
    rows[i + 2]?.date === b.date ||
    a.sample === "Other"
  )
    return "";
  return difference(a, b);
}
</script>
<template>
  <details class="panel lab-history mt-4" v-if="readings.length">
    <summary>
      {{ tr("歷次檢驗比較", "Lab history") }} · {{ names.length }}
      {{ tr("項", "tests") }}
    </summary>
    <label
      >{{ tr("檢驗項目", "Test name")
      }}<select
        :value="current"
        @change="chosen = ($event.target as HTMLSelectElement).value"
      >
        <option v-for="name in names" :key="name">{{ name }}</option>
      </select></label
    >
    <p>
      {{
        tr(
          "依檢驗日期排序。僅在院所、檢體、單位、參考範圍與填寫的方法一致時列出與前次的差值。未填方法時只列原值。",
          "Sorted by test date. Changes are shown only for matching clinics, samples, units, intervals and recorded methods. Missing methods show original values only.",
        )
      }}
    </p>
    <article v-for="(r, i) in filtered" :key="r.id">
      <div class="between">
        <strong>{{ r.date }} · {{ r.name }}</strong
        ><b>{{ r.value }} {{ r.unit || tr("單位未記錄", "Unit unknown") }}</b>
      </div>
      <p>{{ tr("參考範圍", "Reference interval") }} · {{ r.range || "—" }}</p>
      <p v-if="i + 1 < filtered.length">
        {{
          change(r, i) !== ""
            ? tr("與前次差值", "Change from previous") +
              " · " +
              change(r, i) +
              " " +
              r.unit
            : tr(
                "條件不足或不一致，僅並列原值。",
                "Missing or differing details. Values shown without a difference.",
              )
        }}
      </p>
      <small
        >{{
          r.sample === "Blood"
            ? tr("血液", "Blood")
            : r.sample === "Urine"
              ? tr("尿液", "Urine")
              : tr("其他", "Other")
        }}
        · {{ r.method || tr("方法未記錄", "Method unknown") }}</small
      >
      <NuxtLink class="textlink" :to="'/medical/' + r.event"
        >{{ r.clinic }} · {{ tr("查看就醫紀錄", "Open visit") }} →</NuxtLink
      >
    </article>
  </details>
</template>
<style scoped>
.lab-history {
  overflow-wrap: anywhere;
}
summary {
  font-weight: 700;
  cursor: pointer;
  color: var(--forest);
}
label,
article {
  display: block;
  margin-top: 14px;
}
article {
  padding: 14px;
  background: var(--ivory);
  border-radius: 14px;
}
.between {
  gap: 10px;
  flex-wrap: wrap;
}
.textlink {
  display: block;
}
</style>
