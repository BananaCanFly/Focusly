import { dataApi, statApi } from './api'
import { getRecentLocalDates, getToday } from '../utils/date'

const RANGE_DAYS = Object.freeze({
  week: 7,
  month: 30,
})

function normalizePoints(records, days, valueField) {
  const dates = getRecentLocalDates(days, getToday())
  const dateSet = new Set(dates)
  const totals = records.reduce((result, record) => {
    const value = Number(record?.[valueField])

    if (dateSet.has(record?.date) && Number.isFinite(value)) {
      result[record.date] = (result[record.date] || 0) + Math.max(0, value)
    }

    return result
  }, {})

  // 以连续日期序列为准，天然补零并保证从旧到新排序。
  return dates.map((date) => ({
    date,
    studyTime: Math.round((totals[date] || 0) * 100) / 100,
  }))
}

async function buildFromLocalSessions(days) {
  const result = await dataApi.getSessions()
  const sessions = Array.isArray(result.data) ? result.data : []
  return normalizePoints(sessions, days, 'minutes')
}

export async function getStatistics(range = 'week') {
  const days = RANGE_DAYS[range]

  if (!days) {
    return { data: [], offline: true, reason: '不支持的统计范围' }
  }

  const localData = await buildFromLocalSessions(days)
  const hasLocalStudyTime = localData.some(
    (item) => Number(item.studyTime) > 0,
  )

  // sessions 是当前前端唯一的专注事实记录；存在本地记录时优先使用它，
  // 避免尚未同步 sessions 的远端统计把页面显示回退为旧值或 0。
  if (hasLocalStudyTime) {
    return { data: localData, offline: true }
  }

  const remoteResult =
    range === 'week' ? await statApi.getWeek() : await statApi.getMonth()

  if (Array.isArray(remoteResult.data)) {
    return {
      data: normalizePoints(remoteResult.data, days, 'studyTime'),
      offline: remoteResult.offline,
      ...(remoteResult.reason ? { reason: remoteResult.reason } : {}),
    }
  }

  return {
    data: localData,
    offline: true,
    reason: remoteResult.reason || '远端统计不可用，已使用本地专注记录',
  }
}

export { RANGE_DAYS }
