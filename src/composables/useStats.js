import { ref } from 'vue'
import { getStatistics } from '../services/stats'

export function useStats() {
  const range = ref('week')
  const data = ref([])
  const loading = ref(false)
  const error = ref('')
  const offline = ref(false)

  async function loadStats(nextRange = range.value) {
    if (nextRange !== 'week' && nextRange !== 'month') return false

    range.value = nextRange
    loading.value = true
    error.value = ''

    try {
      const result = await getStatistics(nextRange)
      data.value = Array.isArray(result.data) ? result.data : []
      offline.value = result.offline

      if (!result.data) error.value = result.reason || '统计数据加载失败'
      return true
    } finally {
      loading.value = false
    }
  }

  return {
    range,
    data,
    loading,
    error,
    offline,
    loadStats,
  }
}
