import axios from 'axios'
import { enqueue, read, STORAGE_TYPES, write } from './storage'

const DEFAULT_TIMEOUT = 10000
const configuredTimeout = Number(import.meta.env.VITE_API_TIMEOUT)
const configuredBaseURL = String(import.meta.env.VITE_API_BASE_URL || '').trim()
const remoteConfigured = Boolean(configuredBaseURL)
const staticMockMode = String(import.meta.env.VITE_API_STATIC_MOCK || '').toLowerCase() === 'true'
const networkStatusListeners = new Set()
let localMutationVersion = 0

/**
 * 数据访问默认以远端为权威来源，但网络不可用、响应结构不合法或仍有本地写
 * 操作待同步时，必须保留 LocalStorage 镜像。这样页面可离线工作，也不会让
 * 较旧的远端快照覆盖用户刚完成的操作。
 */

export const apiClient = axios.create({
  baseURL: configuredBaseURL || '/api',
  timeout:
    Number.isFinite(configuredTimeout) && configuredTimeout > 0
      ? configuredTimeout
      : DEFAULT_TIMEOUT,
})

class ApiBusinessError extends Error {
  constructor(message, code) {
    super(message)
    this.name = 'ApiBusinessError'
    this.code = code
  }
}

apiClient.interceptors.response.use((response) => {
  const body = response.data

  if (!body || body.code !== 200) {
    throw new ApiBusinessError(body?.msg || '远端业务请求失败', body?.code)
  }

  return body
})

/*
 * cacheKey 只负责定位本地快照；fallback 决定远端不可用时返回什么；
 * mirror 让成功写和离线写得到相同的页面结果；queue 仅记录尚未被远端确认
 * 的写操作。四者分离后，缓存读取、界面更新和网络补偿不会互相冒充。
 */

const ACTIONS = Object.freeze({
  UPDATE_CONFIG: 'config:update',
  ADD_TASK: 'task:add',
  UPDATE_TASK: 'task:update',
  DELETE_TASK: 'task:delete',
  ADD_CLOCK: 'clock:add',
})

function getReason(error) {
  if (error instanceof ApiBusinessError) {
    return error.message || '服务器未能完成该操作'
  }

  if (axios.isAxiosError(error)) {
    if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
      return '请求超时，已尝试使用本地数据'
    }

    if (!error.response || error.code === 'ERR_NETWORK') {
      return '网络连接不可用，已切换为本地模式'
    }

    if (error.response.status === 404) {
      return '远端接口暂不可用，已尝试使用本地数据'
    }

    if (error.response.status >= 500) {
      return '远端服务暂时异常，已尝试使用本地数据'
    }

    return '请求未能完成，请检查输入后重试'
  }

  return '操作未能完成，请稍后重试'
}

function publishNetworkStatus(status) {
  networkStatusListeners.forEach((listener) => listener(status))
}

export function subscribeNetworkStatus(listener) {
  networkStatusListeners.add(listener)
  listener({
    offline: !remoteConfigured ||
      (typeof navigator !== 'undefined' && !navigator.onLine),
    message: remoteConfigured ? '网络连接不可用' : '当前为本地模式',
  })

  return () => networkStatusListeners.delete(listener)
}

function isNetworkFailure(error) {
  const status = error?.response?.status

  return (
    axios.isAxiosError(error) &&
    (!error.response ||
      error.code === 'ECONNABORTED' ||
      error.code === 'ETIMEDOUT' ||
      error.code === 'ERR_NETWORK' ||
      status === 404 ||
      status >= 500)
  )
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function isValidConfig(value) {
  return (
    isObject(value) &&
    Number.isInteger(value.studyDuration) &&
    value.studyDuration >= 1 &&
    value.studyDuration <= 180 &&
    Number.isInteger(value.restDuration) &&
    value.restDuration >= 1 &&
    value.restDuration <= 60
  )
}

function isLocalDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
}

function isValidTaskList(value) {
  return Array.isArray(value) && value.every((task) =>
    isObject(task) &&
    typeof task.id === 'string' && task.id.length > 0 &&
    typeof task.content === 'string' && task.content.trim().length > 0 &&
    typeof task.description === 'string' &&
    (task.status === '0' || task.status === '1') &&
    typeof task.createTime === 'string',
  )
}

function isValidClockList(value) {
  return Array.isArray(value) && value.every((clock) =>
    isObject(clock) &&
    isLocalDate(clock.date) &&
    Number.isFinite(clock.studyTime) && clock.studyTime >= 0 &&
    typeof clock.createTime === 'string',
  )
}

function isValidStatisticList(value) {
  return Array.isArray(value) && value.every((item) =>
    isObject(item) &&
    isLocalDate(item.date) &&
    Number.isFinite(item.studyTime) && item.studyTime >= 0,
  )
}

function chooseObject(responseData, payload) {
  return isObject(responseData) && Object.keys(responseData).length > 0
    ? responseData
    : payload
}

function replaceById(items, item) {
  const index = items.findIndex((current) => current.id === item.id)

  if (index === -1) {
    return [...items, item]
  }

  return items.map((current, currentIndex) =>
    currentIndex === index ? item : current,
  )
}

function upsertByDate(items, item) {
  return [...items.filter((current) => current.date !== item.date), item]
}

/**
 * 根据操作类型更新本地镜像，并返回调用方本次操作的有效 data。
 * 静态 Mock 可能只返回空对象，因此写操作允许使用请求 payload 补全镜像。
 */
function mirror(action, responseData, payload, params) {
  switch (action) {
    case ACTIONS.UPDATE_CONFIG: {
      const config = chooseObject(responseData, payload)
      return { data: config, saved: write(STORAGE_TYPES.CONFIG, config) }
    }
    case ACTIONS.ADD_TASK: {
      const task = chooseObject(responseData, payload)
      const tasks = replaceById(read(STORAGE_TYPES.TASKS), task)
      return { data: task, saved: write(STORAGE_TYPES.TASKS, tasks) }
    }
    case ACTIONS.UPDATE_TASK: {
      const currentTasks = read(STORAGE_TYPES.TASKS)
      const existingTask = currentTasks.find((task) => task.id === payload.id) || {}
      const task = {
        ...existingTask,
        ...payload,
        ...chooseObject(responseData, {}),
      }
      const tasks = replaceById(currentTasks, task)
      return { data: task, saved: write(STORAGE_TYPES.TASKS, tasks) }
    }
    case ACTIONS.DELETE_TASK: {
      const tasks = read(STORAGE_TYPES.TASKS).filter(
        (task) => task.id !== params.id,
      )
      return { data: responseData ?? null, saved: write(STORAGE_TYPES.TASKS, tasks) }
    }
    case ACTIONS.ADD_CLOCK: {
      const clock = chooseObject(responseData, payload)
      const clocks = upsertByDate(read(STORAGE_TYPES.CLOCKS), clock)
      return { data: clock, saved: write(STORAGE_TYPES.CLOCKS, clocks) }
    }
    default:
      return { data: responseData ?? null, saved: true }
  }
}

function mirrorAndTrack(action, responseData, payload, params) {
  const result = mirror(action, responseData, payload, params)

  if (result.saved) localMutationVersion += 1
  return result
}

function formatLocalDate(date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function buildLocalStats(days) {
  const totals = read(STORAGE_TYPES.SESSIONS).reduce((result, session) => {
    const minutes = Number(session.minutes)

    if (session.date && Number.isFinite(minutes)) {
      result[session.date] = (result[session.date] || 0) + minutes
    }

    return result
  }, {})

  return Array.from({ length: days }, (_, index) => {
    const date = new Date()
    date.setHours(0, 0, 0, 0)
    date.setDate(date.getDate() - (days - index - 1))
    const dateKey = formatLocalDate(date)

    return {
      date: dateKey,
      studyTime: totals[dateKey] || 0,
    }
  })
}

async function getWithFallback({ url, cacheKey, fallback, validateData = () => true }) {
  if (cacheKey && remoteConfigured) {
    const pending = read(STORAGE_TYPES.PENDING)

    if (pending.length > 0) {
      const replayResult = await replayPending()
      const remaining = replayResult.data?.remaining || 0

      // 未同步写操作代表本地镜像更新，不能让旧远端快照覆盖它。
      if (remaining > 0) {
        return {
          data: fallback(),
          offline: true,
          reason: replayResult.reason || `仍有 ${remaining} 条操作待同步`,
        }
      }
    }
  }

  // 普通 Apifox 静态 Mock 不持久化 CRUD；显式启用该模式时，业务快照以
  // LocalStorage 为准，防止固定 GET 示例覆盖刚完成的本地写操作。
  if (staticMockMode && cacheKey) {
    return { data: fallback(), offline: false }
  }

  if (!remoteConfigured) {
    publishNetworkStatus({ offline: true, message: '当前为本地模式' })
    return {
      data: fallback(),
      offline: true,
      reason: '未配置 VITE_API_BASE_URL，当前使用本地数据',
    }
  }

  const requestMutationVersion = localMutationVersion

  try {
    const response = await apiClient.get(url)
    const data = response.data

    if (!validateData(data)) {
      const reason = '远端数据格式异常，已使用本地数据'
      publishNetworkStatus({ offline: true, message: reason })
      return { data: fallback(), offline: true, reason }
    }

    // GET 等待期间发生过本地写操作时，响应可能已经过期；保留较新的镜像。
    if (
      cacheKey &&
      (localMutationVersion !== requestMutationVersion ||
        read(STORAGE_TYPES.PENDING).length > 0)
    ) {
      return { data: fallback(), offline: false }
    }

    if (cacheKey) {
      if (!write(cacheKey, data)) {
        return {
          data,
          offline: false,
          reason: '远端数据已加载，但本地快照写入失败',
        }
      }
    }

    publishNetworkStatus({ offline: false, message: '已连接远端服务' })
    return { data, offline: false }
  } catch (error) {
    if (!isNetworkFailure(error)) {
      return { data: null, offline: false, reason: getReason(error) }
    }

    const reason = getReason(error)
    publishNetworkStatus({ offline: true, message: reason })

    return {
      data: fallback(),
      offline: true,
      reason,
    }
  }
}

function applyOfflineWrite({ action, method, url, data, params, reason }) {
  const mirrored = mirrorAndTrack(action, null, data, params)
  const queued = enqueue({
    action,
    method,
    url,
    data: data ?? null,
    params: params ?? null,
    createTime: new Date().toISOString(),
  })
  const failures = [
    reason,
    ...(mirrored.saved ? [] : ['本地镜像写入失败']),
    ...(queued ? [] : ['待同步队列写入失败']),
  ]

  publishNetworkStatus({ offline: true, message: failures.join('；') })

  return {
    data: mirrored.data,
    offline: true,
    reason: failures.join('；'),
  }
}

async function writeWithFallback({ action, method, url, data, params }) {
  if (!remoteConfigured) {
    return applyOfflineWrite({
      action,
      method,
      url,
      data,
      params,
      reason: '未配置 VITE_API_BASE_URL，操作已保存到本地',
    })
  }

  try {
    const response = await apiClient.request({ method, url, data, params })
    const mirrored = mirrorAndTrack(action, response.data, data, params)
    publishNetworkStatus({ offline: false, message: '已连接远端服务' })

    return {
      data: mirrored.data,
      offline: false,
      ...(mirrored.saved ? {} : { reason: '远端成功，但本地镜像写入失败' }),
    }
  } catch (error) {
    if (!isNetworkFailure(error)) {
      return { data: null, offline: false, reason: getReason(error) }
    }

    return applyOfflineWrite({
      action,
      method,
      url,
      data,
      params,
      reason: getReason(error),
    })
  }
}

let replayPromise = null

/**
 * 严格按入队顺序重放。每成功一条就持久化剩余队列；一旦失败立即停止，
 * 防止后续操作越过前置操作并造成服务端状态错序。
 */
export function replayPending() {
  if (replayPromise) {
    return replayPromise
  }

  if (!remoteConfigured) {
    const queue = read(STORAGE_TYPES.PENDING)
    publishNetworkStatus({ offline: true, message: '当前为本地模式' })

    return Promise.resolve({
      data: { replayed: 0, remaining: queue.length },
      offline: true,
      reason: '未配置 VITE_API_BASE_URL，待同步操作暂不重放',
    })
  }

  replayPromise = (async () => {
    const queue = read(STORAGE_TYPES.PENDING)
    let replayed = 0

    for (let index = 0; index < queue.length; index += 1) {
      const operation = queue[index]

      try {
        const response = await apiClient.request({
          method: operation.method,
          url: operation.url,
          data: operation.data,
          params: operation.params,
        })

        const mirrored = mirrorAndTrack(
          operation.action,
          response.data,
          operation.data,
          operation.params,
        )

        if (!mirrored.saved) {
          return {
            data: { replayed, remaining: queue.length - replayed },
            offline: false,
            reason: '同步成功，但本地镜像更新失败，队列已保留',
          }
        }

        if (!write(STORAGE_TYPES.PENDING, queue.slice(index + 1))) {
          return {
            data: { replayed, remaining: queue.length - replayed },
            offline: false,
            reason: '同步成功，但待处理队列更新失败，队列已保留',
          }
        }

        replayed += 1
      } catch (error) {
        const result = {
          data: { replayed, remaining: queue.length - replayed },
          offline: isNetworkFailure(error),
          reason: getReason(error),
        }
        publishNetworkStatus({ offline: result.offline, message: result.reason })
        return result
      }
    }

    const result = {
      data: { replayed, remaining: 0 },
      offline: false,
    }
    publishNetworkStatus({ offline: false, message: '离线操作已同步' })
    return result
  })().finally(() => {
    replayPromise = null
  })

  return replayPromise
}

export function registerNetworkRecovery() {
  if (typeof window === 'undefined') return () => {}

  const handleOffline = () => {
    publishNetworkStatus({
      offline: true,
      message: '网络已断开，操作将保存在本地',
      toast: '网络已断开，已切换为本地模式',
      tone: 'warning',
    })
  }

  const handleOnline = async () => {
    publishNetworkStatus({ offline: false, message: '网络已恢复，正在同步…' })
    const result = await replayPending()
    const remaining = result.data?.remaining || 0

    publishNetworkStatus({
      offline: result.offline || remaining > 0,
      message: remaining > 0 ? `仍有 ${remaining} 条操作待同步` : '网络已恢复',
      toast:
        remaining > 0
          ? `网络已恢复，仍有 ${remaining} 条操作待同步`
          : `网络已恢复，已同步 ${result.data?.replayed || 0} 条操作`,
      tone: remaining > 0 ? 'warning' : 'success',
    })
  }

  window.addEventListener('offline', handleOffline)
  window.addEventListener('online', handleOnline)

  // 页面打开前网络已经恢复时不会再触发 online 事件，因此启动时主动补偿。
  if (navigator.onLine && read(STORAGE_TYPES.PENDING).length > 0) {
    void handleOnline()
  }

  return () => {
    window.removeEventListener('offline', handleOffline)
    window.removeEventListener('online', handleOnline)
  }
}

export const timerApi = {
  getConfig() {
    return getWithFallback({
      url: '/timer/config',
      cacheKey: STORAGE_TYPES.CONFIG,
      fallback: () => read(STORAGE_TYPES.CONFIG),
      validateData: isValidConfig,
    })
  },

  updateConfig(config) {
    return writeWithFallback({
      action: ACTIONS.UPDATE_CONFIG,
      method: 'put',
      url: '/timer/config',
      data: config,
    })
  },
}

export const taskApi = {
  getList() {
    return getWithFallback({
      url: '/task/list',
      cacheKey: STORAGE_TYPES.TASKS,
      fallback: () => read(STORAGE_TYPES.TASKS),
      validateData: isValidTaskList,
    })
  },

  add(task) {
    return writeWithFallback({
      action: ACTIONS.ADD_TASK,
      method: 'post',
      url: '/task/add',
      data: task,
    })
  },

  update(task) {
    return writeWithFallback({
      action: ACTIONS.UPDATE_TASK,
      method: 'put',
      url: '/task/update',
      data: task,
    })
  },

  remove(id) {
    return writeWithFallback({
      action: ACTIONS.DELETE_TASK,
      method: 'delete',
      url: '/task/delete',
      params: { id },
    })
  },
}

export const clockApi = {
  getList() {
    return getWithFallback({
      url: '/clock/list',
      cacheKey: STORAGE_TYPES.CLOCKS,
      fallback: () => read(STORAGE_TYPES.CLOCKS),
      validateData: isValidClockList,
    })
  },

  add(clock) {
    return writeWithFallback({
      action: ACTIONS.ADD_CLOCK,
      method: 'post',
      url: '/clock/add',
      data: clock,
    })
  },
}

export const statApi = {
  getWeek() {
    return getWithFallback({
      url: '/stat/week',
      cacheKey: null,
      fallback: () => buildLocalStats(7),
      validateData: isValidStatisticList,
    })
  },

  getMonth() {
    return getWithFallback({
      url: '/stat/month',
      cacheKey: null,
      fallback: () => buildLocalStats(30),
      validateData: isValidStatisticList,
    })
  },
}

function operationSucceeded(result) {
  return result.offline || !result.reason || result.data !== null
}

/**
 * 页面业务只依赖 dataApi，不感知 Axios 与 LocalStorage 的切换细节。
 * session 暂无远端接口，因此也在这里封装成本地数据操作，避免组件直连存储。
 */
export const dataApi = {
  getTasks: () => taskApi.getList(),
  addTask: (task) => taskApi.add(task),
  updateTask: (task) => taskApi.update(task),
  deleteTask: (id) => taskApi.remove(id),
  getClocks: () => clockApi.getList(),
  addClock: (clock) => clockApi.add(clock),

  async clearTasks() {
    const snapshot = read(STORAGE_TYPES.TASKS)
    let usedOfflineFallback = false

    for (const task of snapshot) {
      const result = await taskApi.remove(task.id)
      usedOfflineFallback ||= result.offline

      if (!operationSucceeded(result)) {
        return {
          data: read(STORAGE_TYPES.TASKS),
          offline: usedOfflineFallback,
          reason: result.reason || '清空任务失败',
        }
      }
    }

    return { data: [], offline: usedOfflineFallback }
  },

  getSessions() {
    return Promise.resolve({
      data: read(STORAGE_TYPES.SESSIONS),
      offline: true,
    })
  },

  addSession(session) {
    const sessions = read(STORAGE_TYPES.SESSIONS)
    const saved = write(STORAGE_TYPES.SESSIONS, [...sessions, session])

    return Promise.resolve({
      data: saved ? session : null,
      offline: true,
      ...(saved ? {} : { reason: '专注记录写入失败' }),
    })
  },
}
