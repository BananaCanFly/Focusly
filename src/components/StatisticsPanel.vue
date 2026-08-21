<script setup>
import { computed, onMounted, watch } from 'vue'
import { useStats } from '../composables/useStats'
import StatsChart from './StatsChart.vue'

const props = defineProps({
  refreshToken: {
    type: Number,
    default: 0,
  },
  chartType: {
    type: String,
    default: 'bar',
  },
})
const emit = defineEmits(['update:chartType'])

const chartTypes = Object.freeze([
  { value: 'bar', label: '柱状图' },
  { value: 'line', label: '折线图' },
  { value: 'area', label: '面积图' },
  { value: 'pie', label: '环形图' },
])

const { range, data, loading, error, offline, loadStats } = useStats()
const total = computed(() =>
  data.value.reduce((sum, item) => sum + (Number(item.studyTime) || 0), 0),
)

watch(() => props.refreshToken, () => loadStats())
onMounted(() => loadStats())
</script>

<template>
  <section class="stats-card" aria-labelledby="stats-title">
    <div class="stats-heading">
      <div>
        <p class="eyebrow">FOCUS OVERVIEW</p>
        <h2 id="stats-title">专注统计</h2>
      </div>
      <div class="stats-range" aria-label="统计范围">
        <button type="button" :class="{ active: range === 'week' }" :disabled="loading" @click="loadStats('week')">近 7 天</button>
        <button type="button" :class="{ active: range === 'month' }" :disabled="loading" @click="loadStats('month')">近 30 天</button>
      </div>
    </div>

    <div class="stats-layout">
      <aside class="stats-sidebar">
        <div class="chart-type-switch" aria-label="图表类型">
          <span>图表类型</span>
          <div>
            <button
              v-for="item in chartTypes"
              :key="item.value"
              type="button"
              :class="{ active: chartType === item.value }"
              :aria-pressed="chartType === item.value"
              @click="emit('update:chartType', item.value)"
            >
              {{ item.label }}
            </button>
          </div>
        </div>

        <div class="stats-metrics">
          <div class="metric-card metric-card--primary">
            <span>累计专注</span>
            <strong>{{ total }} <small>分钟</small></strong>
          </div>
          <div class="metric-card">
            <span>统计周期</span>
            <strong>{{ range === 'week' ? '7' : '30' }} <small>天</small></strong>
          </div>
          <div class="metric-card">
            <span>数据来源</span>
            <strong class="metric-card__text">{{ offline ? '本地记录' : '远端统计' }}</strong>
          </div>
        </div>
      </aside>

      <div class="stats-visual">
        <p v-if="error" class="task-error">{{ error }}</p>
        <div v-if="loading" class="stats-loading">正在整理统计数据…</div>
        <StatsChart v-else :data="data" :type="chartType" />
      </div>
    </div>
  </section>
</template>
