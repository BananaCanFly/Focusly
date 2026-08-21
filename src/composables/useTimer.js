import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'

const MODES = Object.freeze({
  STUDY: 'study',
  REST: 'rest',
})

const DEFAULT_CONFIG = Object.freeze({
  studyDuration: 25,
  restDuration: 5,
})

const TICK_INTERVAL = 250

// 250ms 只提高归零和前台恢复的响应速度；显示秒数仍由 deadline 差值取整，
// 因而刷新频率不会让计时速度变成正常速度的四倍。

function isPositiveNumber(value) {
  return Number.isFinite(value) && value > 0
}

function normalizeConfig(config) {
  const studyDuration = Number(config?.studyDuration)
  const restDuration = Number(config?.restDuration)

  if (!isPositiveNumber(studyDuration) || !isPositiveNumber(restDuration)) {
    return null
  }

  return { studyDuration, restDuration }
}

function formatDisplay(totalSeconds) {
  const seconds = Math.max(0, Math.ceil(totalSeconds))
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const remainingSeconds = seconds % 60

  return [hours, minutes, remainingSeconds]
    .map((value) => String(value).padStart(2, '0'))
    .join(':')
}

/**
 * 番茄计时状态机。deadline 和 remainingMs 使用普通变量保存，避免把
 * setInterval 的执行次数误当成真实经过时间；响应式 remaining 只服务于 UI。
 */
export function useTimer({ initialConfig = DEFAULT_CONFIG, onComplete } = {}) {
  const normalizedInitialConfig = normalizeConfig(initialConfig) || DEFAULT_CONFIG
  const config = reactive({ ...normalizedInitialConfig })
  const mode = ref(MODES.STUDY)
  const running = ref(false)

  let tickerId = null
  let deadline = null
  let remainingMs = config.studyDuration * 60 * 1000

  const remaining = ref(Math.ceil(remainingMs / 1000))

  const currentDurationSeconds = computed(() => {
    const minutes =
      mode.value === MODES.STUDY
        ? config.studyDuration
        : config.restDuration

    return minutes * 60
  })

  const progress = computed(() => {
    const total = currentDurationSeconds.value

    if (total <= 0) {
      return 0
    }

    return Math.min(100, Math.max(0, ((total - remaining.value) / total) * 100))
  })

  const display = computed(() => formatDisplay(remaining.value))

  function setFullDuration() {
    remainingMs = currentDurationSeconds.value * 1000
    remaining.value = Math.ceil(remainingMs / 1000)
  }

  /**
   * 只负责销毁刷新器并结束运行态。所有停止路径都经过这里，确保同一时刻
   * 最多存在一个 interval。
   */
  function stopTicker() {
    if (tickerId !== null) {
      clearInterval(tickerId)
      tickerId = null
    }

    deadline = null
    running.value = false
  }

  function completeCurrentMode() {
    const finishedMode = mode.value

    stopTicker()
    mode.value =
      finishedMode === MODES.STUDY ? MODES.REST : MODES.STUDY
    setFullDuration()

    if (typeof onComplete === 'function') {
      try {
        onComplete(finishedMode)
      } catch (error) {
        // 外部回调失败不应破坏计时器已完成的模式切换与清理。
        console.error('[Focusly timer] onComplete callback failed.', error)
      }
    }
  }

  /**
   * 根据绝对截止时间反推剩余时间。interval 即使被浏览器延迟，下一次 tick
   * 也会用 Date.now() 校准，而不是只补减一次。
   */
  function tick() {
    if (!running.value || deadline === null) {
      return
    }

    remainingMs = Math.max(0, deadline - Date.now())
    remaining.value = Math.ceil(remainingMs / 1000)

    if (remainingMs === 0) {
      completeCurrentMode()
    }
  }

  function start() {
    if (running.value) {
      return false
    }

    if (remainingMs <= 0) {
      setFullDuration()
    }

    deadline = Date.now() + remainingMs
    running.value = true
    tick()
    tickerId = setInterval(tick, TICK_INTERVAL)

    return true
  }

  function pause() {
    if (!running.value) {
      return false
    }

    // 先按真实时间校准，再清除 interval，保留毫秒级暂停位置。
    remainingMs = Math.max(0, deadline - Date.now())
    remaining.value = Math.ceil(remainingMs / 1000)
    stopTicker()

    return true
  }

  function reset() {
    stopTicker()
    setFullDuration()
  }

  function switchMode(nextMode) {
    const targetMode =
      nextMode ??
      (mode.value === MODES.STUDY ? MODES.REST : MODES.STUDY)

    if (targetMode !== MODES.STUDY && targetMode !== MODES.REST) {
      return false
    }

    stopTicker()
    mode.value = targetMode
    setFullDuration()

    return true
  }

  function applyConfig(nextConfig) {
    const normalizedConfig = normalizeConfig(nextConfig)

    if (!normalizedConfig) {
      return false
    }

    stopTicker()
    config.studyDuration = normalizedConfig.studyDuration
    config.restDuration = normalizedConfig.restDuration
    setFullDuration()

    return true
  }

  function handleVisibilityChange() {
    if (document.visibilityState === 'visible' && running.value) {
      tick()
    }
  }

  onMounted(() => {
    document.addEventListener('visibilitychange', handleVisibilityChange)
  })

  onBeforeUnmount(() => {
    // composable 的生命周期可能早于页面关闭结束，必须在卸载钩子释放原生
    // 定时器和 document 监听器，避免重新挂载后残留后台工作。
    stopTicker()
    document.removeEventListener('visibilitychange', handleVisibilityChange)
  })

  return {
    config,
    mode,
    running,
    remaining,
    progress,
    display,
    start,
    pause,
    reset,
    switchMode,
    applyConfig,
  }
}

export { MODES }
