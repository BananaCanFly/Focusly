<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { init, use } from 'echarts/core'
import { BarChart, LineChart, PieChart } from 'echarts/charts'
import { GridComponent, LegendComponent, TooltipComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'

use([
  BarChart,
  LineChart,
  PieChart,
  GridComponent,
  LegendComponent,
  TooltipComponent,
  CanvasRenderer,
])

const props = defineProps({
  data: {
    type: Array,
    default: () => [],
  },
  type: {
    type: String,
    default: 'bar',
    validator: (value) => ['bar', 'line', 'area', 'pie'].includes(value),
  },
})

const chartContainer = ref(null)
const hasValidData = computed(() =>
  props.data.some((item) => Number(item?.studyTime) > 0),
)

let chartInstance = null
let resizeObserver = null

// ECharts 实例管理 Canvas 和事件，不需要进入 Vue 深度响应式系统；props 变化
// 由 watch 驱动 setOption，容器变化由 ResizeObserver 驱动 resize，各司其职。

function createCartesianOption() {
  const isMonth = props.data.length > 10
  const isLine = props.type === 'line' || props.type === 'area'

  return {
    animationDuration: 350,
    grid: { top: 24, right: 10, bottom: 36, left: 48 },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (items) => {
        const item = items[0]
        return `${item.axisValue}<br/>专注 ${item.value} 分钟`
      },
    },
    xAxis: {
      type: 'category',
      data: props.data.map((item) => item.date),
      axisTick: { show: false },
      axisLine: { lineStyle: { color: '#d9e3df' } },
      axisLabel: {
        color: '#75857f',
        interval: isMonth ? 4 : 0,
        formatter: (value) => value.slice(5).replace('-', '/'),
      },
    },
    yAxis: {
      type: 'value',
      minInterval: 1,
      name: '分钟',
      nameTextStyle: { color: '#899791' },
      axisLabel: { color: '#75857f' },
      splitLine: { lineStyle: { color: '#edf2f0' } },
    },
    series: [
      {
        type: isLine ? 'line' : 'bar',
        data: props.data.map((item) => Number(item.studyTime) || 0),
        smooth: isLine,
        symbol: isLine ? 'circle' : undefined,
        symbolSize: isLine ? 7 : undefined,
        showSymbol: !isMonth,
        areaStyle: props.type === 'area' ? { color: '#8ed5ca', opacity: 0.32 } : undefined,
        lineStyle: isLine ? { color: '#3ba99c', width: 3 } : undefined,
        barMaxWidth: isLine ? undefined : isMonth ? 16 : 34,
        itemStyle: {
          color: '#3ba99c',
          borderRadius: isLine ? undefined : [6, 6, 0, 0],
        },
        emphasis: { itemStyle: { color: '#ef6f61' } },
      },
    ],
  }
}

function createPieOption() {
  const pieData = props.data
    .filter((item) => Number(item.studyTime) > 0)
    .map((item) => ({ name: item.date, value: Number(item.studyTime) }))
  const isMonth = props.data.length > 10

  return {
    animationDuration: 350,
    tooltip: {
      trigger: 'item',
      formatter: (item) =>
        `${item.name}<br/>专注 ${item.value} 分钟<br/>占比 ${item.percent}%`,
    },
    legend: {
      type: isMonth ? 'scroll' : 'plain',
      left: 'center',
      right: 10,
      bottom: 0,
      textStyle: { color: '#75857f', fontSize: 11 },
      pageTextStyle: { color: '#75857f' },
      pageIconColor: '#3ba99c',
      pageIconInactiveColor: '#c9d5d1',
    },
    series: [
      {
        type: 'pie',
        radius: ['42%', '68%'],
        center: ['50%', '44%'],
        avoidLabelOverlap: true,
        data: pieData,
        label: { show: false },
        emphasis: {
          scaleSize: 8,
          label: {
            show: true,
            formatter: '{b}\n{c} 分钟',
            fontWeight: 700,
          },
        },
      },
    ],
  }
}

function createOption() {
  return props.type === 'pie' ? createPieOption() : createCartesianOption()
}

function renderChart() {
  if (!hasValidData.value) {
    chartInstance?.clear()
    return
  }

  if (!chartInstance && chartContainer.value) {
    chartInstance = init(chartContainer.value)
  }

  chartInstance?.setOption(createOption(), true)
  chartInstance?.resize()
}

watch(
  [() => props.data, () => props.type],
  () => nextTick(renderChart),
  { deep: true },
)

onMounted(() => {
  resizeObserver = new ResizeObserver(() => chartInstance?.resize())
  resizeObserver.observe(chartContainer.value)
  nextTick(renderChart)
})

onBeforeUnmount(() => {
  // disconnect 防止观察器继续持有 DOM，dispose 则释放 ECharts 的 Canvas、事件
  // 与内部缓存；仅清空容器不足以完成这些资源释放。
  resizeObserver?.disconnect()
  resizeObserver = null
  chartInstance?.dispose()
  chartInstance = null
})
</script>

<template>
  <div class="stats-chart-wrap">
    <div v-show="hasValidData" ref="chartContainer" class="stats-chart"></div>
    <div v-if="!hasValidData" class="stats-empty">
      <strong>还没有专注数据</strong>
      <p>完成一次完整专注后，这里会出现学习时长图表。</p>
    </div>
  </div>
</template>
