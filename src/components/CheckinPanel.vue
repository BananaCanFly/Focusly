<script setup>
import { onBeforeUnmount, onMounted, watch } from 'vue'
import { useCheckin } from '../composables/useCheckin'

const props = defineProps({
  refreshToken: {
    type: Number,
    default: 0,
  },
})
const emit = defineEmits(['clock-added'])
let midnightTimer = null

const {
  today,
  loading,
  submitting,
  message,
  error,
  todayStudyTime,
  hasClockedToday,
  recentDays,
  streak,
  loadData,
  checkIn,
} = useCheckin()

function scheduleMidnightRefresh() {
  if (midnightTimer !== null) clearTimeout(midnightTimer)

  const now = new Date()
  const nextMidnight = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
    0,
    0,
    1,
  )

  midnightTimer = setTimeout(async () => {
    await loadData()
    scheduleMidnightRefresh()
  }, nextMidnight.getTime() - now.getTime())
}

function handleVisibilityChange() {
  if (document.visibilityState === 'visible') {
    loadData()
    scheduleMidnightRefresh()
  }
}

async function handleCheckIn() {
  if (await checkIn()) emit('clock-added')
}

watch(() => props.refreshToken, loadData)

onMounted(() => {
  loadData()
  scheduleMidnightRefresh()
  document.addEventListener('visibilitychange', handleVisibilityChange)
})

onBeforeUnmount(() => {
  if (midnightTimer !== null) {
    clearTimeout(midnightTimer)
    midnightTimer = null
  }
  document.removeEventListener('visibilitychange', handleVisibilityChange)
})
</script>

<template>
  <section class="checkin-card" aria-labelledby="checkin-title">
    <div class="checkin-heading">
      <div>
        <p class="eyebrow">DAILY CHECK-IN</p>
        <h2 id="checkin-title">每日学习打卡</h2>
        <p>{{ today }}</p>
      </div>
      <div class="streak-block">
        <strong>{{ streak }}</strong>
        <span>连续打卡天数</span>
      </div>
    </div>

    <div class="checkin-summary">
      <span>今日累计专注</span>
      <strong>{{ todayStudyTime }} <small>分钟</small></strong>
      <button
        type="button"
        class="button button--checkin"
        :disabled="hasClockedToday || submitting || loading"
        @click="handleCheckIn"
      >
        {{ hasClockedToday ? '今日已打卡' : submitting ? '打卡中…' : '立即打卡' }}
      </button>
    </div>

    <p v-if="message" class="checkin-message">{{ message }}</p>
    <p v-else-if="hasClockedToday" class="checkin-message">今日打卡已经完成，明天继续保持。</p>
    <p v-if="error" class="task-error">{{ error }}</p>

    <div class="recent-checkins">
      <h3>最近 14 天</h3>
      <div class="recent-days" aria-label="最近十四天打卡记录">
        <div
          v-for="day in recentDays"
          :key="day.date"
          class="day-cell"
          :class="{
            'day-cell--clocked': day.clocked,
            'day-cell--today': day.today,
          }"
          :title="`${day.date}${day.clocked ? ' 已打卡' : ' 未打卡'}`"
        >
          <span>{{ day.label }}</span>
          <strong aria-hidden="true">{{ day.clocked ? '✓' : '·' }}</strong>
        </div>
      </div>
    </div>
  </section>
</template>
