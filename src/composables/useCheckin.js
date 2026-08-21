import { computed, ref } from 'vue'
import { dataApi } from '../services/api'
import {
  formatMonthDay,
  getRecentLocalDates,
  getToday,
  shiftLocalDate,
} from '../utils/date'

export function useCheckin() {
  const today = ref(getToday())
  const sessions = ref([])
  const clocks = ref([])
  const loading = ref(false)
  const submitting = ref(false)
  const message = ref('')
  const error = ref('')

  const todayStudyTime = computed(() => {
    const total = sessions.value.reduce((sum, session) => {
      if (session.date !== today.value) return sum

      const minutes = Number(session.minutes)
      return Number.isFinite(minutes) ? sum + Math.max(0, minutes) : sum
    }, 0)

    return Math.round(total * 100) / 100
  })

  const hasClockedToday = computed(() =>
    clocks.value.some((clock) => clock.date === today.value),
  )

  const recentDays = computed(() => {
    const clockedDates = new Set(clocks.value.map((clock) => clock.date))

    return getRecentLocalDates(14, today.value).map((date) => ({
      date,
      label: formatMonthDay(date),
      clocked: clockedDates.has(date),
      today: date === today.value,
    }))
  })

  const streak = computed(() => {
    const clockedDates = new Set(clocks.value.map((clock) => clock.date))
    // 今天未打卡不应立即把仍在延续的历史连续天数清零，所以从昨天倒推；
    // 一旦遇到首个缺口就停止，避免把不连续日期误计入 streak。
    let cursor = hasClockedToday.value
      ? today.value
      : shiftLocalDate(today.value, -1)
    let count = 0

    while (clockedDates.has(cursor)) {
      count += 1
      cursor = shiftLocalDate(cursor, -1)
    }

    return count
  })

  async function loadData() {
    today.value = getToday()
    loading.value = true
    error.value = ''

    try {
      const [clockResult, sessionResult] = await Promise.all([
        dataApi.getClocks(),
        dataApi.getSessions(),
      ])

      clocks.value = Array.isArray(clockResult.data) ? clockResult.data : []
      sessions.value = Array.isArray(sessionResult.data) ? sessionResult.data : []

      if (!Array.isArray(clockResult.data)) {
        error.value = clockResult.reason || '打卡记录加载失败'
      }
    } finally {
      loading.value = false
    }
  }

  async function checkIn() {
    today.value = getToday()
    message.value = ''
    error.value = ''

    if (submitting.value) {
      message.value = '打卡正在处理中，请稍候'
      return false
    }

    if (clocks.value.some((clock) => clock.date === today.value)) {
      message.value = '今天已经打过卡了，明天再来继续坚持吧'
      return false
    }

    const performCheckIn = async () => {
      // 提交前重新读取 clocks 和 sessions，覆盖多标签页造成的页面状态过期。
      const [clockResult, sessionResult] = await Promise.all([
        dataApi.getClocks(),
        dataApi.getSessions(),
      ])
      clocks.value = Array.isArray(clockResult.data) ? clockResult.data : []
      sessions.value = Array.isArray(sessionResult.data) ? sessionResult.data : []

      if (clocks.value.some((clock) => clock.date === today.value)) {
        message.value = '今天已经打过卡了，明天再来继续坚持吧'
        return false
      }

      const clock = {
        date: today.value,
        studyTime: todayStudyTime.value,
        createTime: new Date().toISOString(),
      }
      const result = await dataApi.addClock(clock)

      if (!result.data) {
        error.value = result.reason || '打卡失败，请稍后重试'
        return false
      }

      await loadData()
      message.value = `打卡成功，今日累计专注 ${clock.studyTime} 分钟`
      return true
    }

    submitting.value = true

    try {
      // Web Locks 在同源标签页之间串行化“检查 + 新增”。服务端仍应以日期
      // 建立唯一约束，作为不同设备和不支持 Web Locks 浏览器的最终保障。
      if (typeof navigator !== 'undefined' && navigator.locks?.request) {
        return await navigator.locks.request(
          'focusly:daily-checkin',
          performCheckIn,
        )
      }

      return await performCheckIn()
    } finally {
      submitting.value = false
    }
  }

  return {
    today,
    clocks,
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
  }
}
