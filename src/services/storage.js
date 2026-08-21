const STORAGE_PREFIX = 'focusly:'

const STORAGE_TYPES = Object.freeze({
  CONFIG: 'config',
  TASKS: 'tasks',
  CLOCKS: 'clocks',
  SESSIONS: 'sessions',
  PENDING: 'pending',
})

const DEFAULT_VALUES = Object.freeze({
  [STORAGE_TYPES.CONFIG]: Object.freeze({
    studyDuration: 25,
    restDuration: 5,
  }),
  [STORAGE_TYPES.TASKS]: Object.freeze([]),
  [STORAGE_TYPES.CLOCKS]: Object.freeze([]),
  [STORAGE_TYPES.SESSIONS]: Object.freeze([]),
  [STORAGE_TYPES.PENDING]: Object.freeze([]),
})

const MAX_PENDING_ITEMS = 100

function getOperationIdentity(operation) {
  if (operation?.action?.startsWith('task:')) return operation.data?.id || operation.params?.id
  if (operation?.action === 'clock:add') return operation.data?.date
  return null
}

/**
 * 在不改变最终业务结果的前提下压缩同一实体的待同步操作，避免简单截断队首
 * 破坏 add -> update -> delete 的先后依赖。
 */
function compactPending(queue, operation) {
  const identity = getOperationIdentity(operation)

  if (operation.action === 'config:update') {
    return [...queue.filter((item) => item.action !== operation.action), operation]
  }

  if (!identity) return [...queue, operation]

  const sameEntity = (item) =>
    getOperationIdentity(item) === identity &&
    item.action?.split(':')[0] === operation.action?.split(':')[0]

  if (operation.action === 'task:update') {
    const pendingAdd = queue.find(
      (item) => sameEntity(item) && item.action === 'task:add',
    )

    if (pendingAdd) {
      return queue.map((item) =>
        item === pendingAdd
          ? { ...item, data: { ...item.data, ...operation.data } }
          : item,
      )
    }

    return [
      ...queue.filter(
        (item) => !(sameEntity(item) && item.action === 'task:update'),
      ),
      operation,
    ]
  }

  if (operation.action === 'task:delete') {
    const hasPendingAdd = queue.some(
      (item) => sameEntity(item) && item.action === 'task:add',
    )
    const remaining = queue.filter((item) => !sameEntity(item))
    return hasPendingAdd ? remaining : [...remaining, operation]
  }

  if (operation.action === 'clock:add') {
    return [
      ...queue.filter(
        (item) => !(sameEntity(item) && item.action === 'clock:add'),
      ),
      operation,
    ]
  }

  return [...queue, operation]
}

/**
 * 通过 JSON 往返生成独立副本，避免调用方修改 read() 的返回值时，
 * 意外污染模块内部的默认对象或后续读取结果。
 */
function clone(value) {
  return JSON.parse(JSON.stringify(value))
}

function isSupportedType(type) {
  return Object.prototype.hasOwnProperty.call(DEFAULT_VALUES, type)
}

function getStorageKey(type) {
  return `${STORAGE_PREFIX}${type}`
}

function getDefaultValue(type) {
  return clone(DEFAULT_VALUES[type])
}

/**
 * 读取指定类型的数据。缓存不存在、JSON 已损坏或浏览器禁止访问存储时，
 * 均返回该类型的安全默认值，避免存储异常阻断页面初始化。
 */
export function read(type) {
  if (!isSupportedType(type)) {
    return null
  }

  try {
    const rawValue = localStorage.getItem(getStorageKey(type))

    if (rawValue === null) {
      return getDefaultValue(type)
    }

    const parsedValue = JSON.parse(rawValue)
    const expectsArray = Array.isArray(DEFAULT_VALUES[type])
    const hasExpectedShape = expectsArray
      ? Array.isArray(parsedValue)
      : parsedValue !== null &&
        typeof parsedValue === 'object' &&
        !Array.isArray(parsedValue)

    return hasExpectedShape ? clone(parsedValue) : getDefaultValue(type)
  } catch (error) {
    console.warn(`[Focusly storage] Failed to read ${type}.`, error)
    return getDefaultValue(type)
  }
}

/**
 * 写入指定类型的数据。返回布尔值供业务层决定是否提示用户，
 * 同时吞掉配额不足、隐私模式限制等异常，保证页面不会因此崩溃。
 */
export function write(type, value) {
  if (!isSupportedType(type)) {
    return false
  }

  const expectsArray = Array.isArray(DEFAULT_VALUES[type])
  const hasExpectedShape = expectsArray
    ? Array.isArray(value)
    : value !== null && typeof value === 'object' && !Array.isArray(value)

  if (!hasExpectedShape) {
    return false
  }

  try {
    localStorage.setItem(getStorageKey(type), JSON.stringify(clone(value)))
    return true
  } catch (error) {
    console.warn(`[Focusly storage] Failed to write ${type}.`, error)
    return false
  }
}

/**
 * 将离线操作加入待同步队列。仅保留最近 100 条，防止长期离线时
 * 队列无限增长并耗尽 LocalStorage 配额。
 */
export function enqueue(operation) {
  if (operation === null || typeof operation !== 'object' || Array.isArray(operation)) {
    return false
  }

  try {
    const queue = read(STORAGE_TYPES.PENDING)
    const nextQueue = compactPending(queue, clone(operation))

    // 队列无法安全压缩时拒绝新操作，不能静默删除仍有依赖关系的旧操作。
    if (nextQueue.length > MAX_PENDING_ITEMS) return false

    return write(STORAGE_TYPES.PENDING, nextQueue)
  } catch (error) {
    console.warn('[Focusly storage] Failed to enqueue operation.', error)
    return false
  }
}

export { STORAGE_TYPES }
