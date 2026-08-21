<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import CheckinPanel from './components/CheckinPanel.vue'
import StatisticsPanel from './components/StatisticsPanel.vue'
import TaskList from './components/TaskList.vue'
import { useTimer } from './composables/useTimer'
import {
  dataApi,
  registerNetworkRecovery,
  subscribeNetworkStatus,
  timerApi,
} from './services/api'

const DEFAULT_CONFIG = Object.freeze({ studyDuration: 25, restDuration: 5 })

const config = reactive({ ...DEFAULT_CONFIG })
const configDraft = reactive({
  studyDuration: String(DEFAULT_CONFIG.studyDuration),
  restDuration: String(DEFAULT_CONFIG.restDuration),
})
const validationErrors = reactive({ studyDuration: '', restDuration: '' })
const settingsOpen = ref(false)
const savingConfig = ref(false)
const saveError = ref('')
const currentTaskId = ref(null)
const checkinRefreshToken = ref(0)
const statsRefreshToken = ref(0)
const chartType = ref('bar')
const initializing = ref(true)
const networkOffline = ref(false)
const networkMessage = ref('')
const toast = reactive({ visible: false, message: '', tone: 'info' })
const completionDialog = reactive({ open: false, title: '', message: '' })
let toastTimer = null
let stopNetworkRecovery = () => {}
let unsubscribeNetworkStatus = () => {}

function showToast(message, tone = 'info') {
  if (toastTimer !== null) {
    clearTimeout(toastTimer)
    toastTimer = null
  }

  toast.message = message
  toast.tone = tone
  toast.visible = true
  toastTimer = setTimeout(() => {
    toast.visible = false
    toastTimer = null
  }, 3200)
}

function formatLocalDate(date = new Date()) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function createSessionId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }

  return `${Date.now()}-${Math.random().toString(16).slice(2)}`
}

async function handleComplete(finishedMode) {
  if (finishedMode === 'study') {
    const session = {
      id: createSessionId(),
      date: formatLocalDate(),
      minutes: timerConfig.studyDuration,
      taskId: currentTaskId.value,
      createTime: new Date().toISOString(),
    }
    const result = await dataApi.addSession(session)

    if (result.data) {
      checkinRefreshToken.value += 1
      statsRefreshToken.value += 1
    }

    completionDialog.title = '专注完成'
    completionDialog.message = result.data
      ? `你完成了 ${timerConfig.studyDuration} 分钟专注，现在可以休息一下。`
      : '专注已完成，但本次记录未能保存，请检查浏览器存储设置。'
  } else {
    completionDialog.title = '休息结束'
    completionDialog.message = '休息完成，准备好后可以开始下一轮专注。'
  }

  completionDialog.open = true
}

const timer = useTimer({ initialConfig: config, onComplete: handleComplete })
const {
  config: timerConfig,
  mode,
  running,
  remaining,
  progress,
  start,
  pause,
  reset,
  switchMode,
  applyConfig,
} = timer

const display = computed(() => {
  const minutes = Math.floor(remaining.value / 60)
  const seconds = remaining.value % 60
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
})

const dialStyle = computed(() => ({
  '--progress': `${progress.value}%`,
  '--accent': mode.value === 'study' ? '#ef6f61' : '#3ba99c',
  '--accent-soft': mode.value === 'study' ? '#fff0ed' : '#e9f8f5',
}))

function normalizeConfig(candidate) {
  const studyDuration = Number(candidate?.studyDuration)
  const restDuration = Number(candidate?.restDuration)

  if (
    !Number.isInteger(studyDuration) || studyDuration < 1 || studyDuration > 180 ||
    !Number.isInteger(restDuration) || restDuration < 1 || restDuration > 60
  ) {
    return null
  }

  return { studyDuration, restDuration }
}

function validateDuration(field, label, min, max) {
  const rawValue = configDraft[field].trim()

  if (!rawValue) {
    validationErrors[field] = `请输入${label}时长`
    return null
  }

  const value = Number(rawValue)

  if (!Number.isFinite(value)) {
    validationErrors[field] = `${label}时长必须是数字`
    return null
  }

  if (!Number.isInteger(value)) {
    validationErrors[field] = `${label}时长必须是整数分钟`
    return null
  }

  if (value < min || value > max) {
    validationErrors[field] = `${label}时长需在 ${min}～${max} 分钟之间`
    return null
  }

  validationErrors[field] = ''
  return value
}

function openSettings() {
  configDraft.studyDuration = String(config.studyDuration)
  configDraft.restDuration = String(config.restDuration)
  validationErrors.studyDuration = ''
  validationErrors.restDuration = ''
  saveError.value = ''
  settingsOpen.value = true
}

function closeSettings() {
  if (!savingConfig.value) settingsOpen.value = false
}

async function saveConfig() {
  if (savingConfig.value) return

  const studyDuration = validateDuration('studyDuration', '专注', 1, 180)
  const restDuration = validateDuration('restDuration', '休息', 1, 60)

  if (studyDuration === null || restDuration === null) return

  savingConfig.value = true
  saveError.value = ''

  try {
    const nextConfig = { studyDuration, restDuration }
    const result = await timerApi.updateConfig(nextConfig)

    if (!result.data) {
      saveError.value = result.reason || '配置保存失败，请稍后重试'
      return
    }

    const effectiveConfig = normalizeConfig(result.data) || nextConfig
    Object.assign(config, effectiveConfig)
    applyConfig(effectiveConfig)
    settingsOpen.value = false
    showToast(result.offline ? '配置已保存到本地' : '配置保存成功', 'success')
  } catch {
    saveError.value = '配置保存失败，请稍后重试'
  } finally {
    savingConfig.value = false
  }
}

function toggleTimer() {
  running.value ? pause() : start()
}

function setCurrentTaskId(taskId) {
  currentTaskId.value = taskId
}

function refreshStatistics() {
  statsRefreshToken.value += 1
}

onMounted(async () => {
  unsubscribeNetworkStatus = subscribeNetworkStatus((status) => {
    networkOffline.value = status.offline
    networkMessage.value = status.message || ''
    if (status.toast) showToast(status.toast, status.tone)
  })
  stopNetworkRecovery = registerNetworkRecovery()

  try {
    const result = await timerApi.getConfig()
    const loadedConfig = normalizeConfig(result.data)

    if (loadedConfig) {
      Object.assign(config, loadedConfig)
      applyConfig(loadedConfig)
    }
  } catch {
    showToast('初始化未能完成，已使用默认配置', 'warning')
  } finally {
    initializing.value = false
  }
})

onBeforeUnmount(() => {
  stopNetworkRecovery()
  unsubscribeNetworkStatus()

  if (toastTimer !== null) {
    clearTimeout(toastTimer)
    toastTimer = null
  }
})
</script>

<template>
  <main class="app-shell">
    <header class="app-header">
      <p class="eyebrow">FOCUSLY</p>
      <h1>把注意力留给重要的事</h1>
      <p>用清晰的节奏完成一次专注，再安心休息。</p>
    </header>

    <div v-if="networkOffline" class="network-banner" role="status">
      <span aria-hidden="true"></span>
      {{ networkMessage || '当前使用本地数据，网络恢复后会自动同步' }}
    </div>

    <div class="focus-overview-grid">
      <section class="timer-card" :class="`timer-card--${mode}`">
        <div class="mode-switch" aria-label="计时模式">
          <button type="button" :class="{ active: mode === 'study' }" :aria-pressed="mode === 'study'" @click="switchMode('study')">专注</button>
          <button type="button" :class="{ active: mode === 'rest' }" :aria-pressed="mode === 'rest'" @click="switchMode('rest')">休息</button>
        </div>

        <div class="timer-dial" :style="dialStyle">
          <div class="timer-dial__inner">
            <span class="timer-label">{{ mode === 'study' ? '专注时间' : '休息时间' }}</span>
            <strong class="timer-display">{{ display }}</strong>
            <span class="timer-status">{{ running ? '进行中' : '已暂停' }}</span>
          </div>
        </div>

        <div class="timer-actions">
          <button type="button" class="button button--primary" @click="toggleTimer">{{ running ? '暂停' : '开始' }}</button>
          <button type="button" class="button button--secondary" @click="reset">重置</button>
          <button type="button" class="button button--ghost" @click="openSettings">设置</button>
        </div>

        <p class="timer-summary">当前配置：专注 {{ config.studyDuration }} 分钟 · 休息 {{ config.restDuration }} 分钟</p>
      </section>

      <CheckinPanel :refresh-token="checkinRefreshToken" @clock-added="refreshStatistics" />
    </div>
    <StatisticsPanel
      v-model:chart-type="chartType"
      :refresh-token="statsRefreshToken"
    />
    <TaskList @current-change="setCurrentTaskId" />
  </main>

  <div v-if="settingsOpen" class="modal-backdrop" @click.self="closeSettings">
    <section class="modal-card" role="dialog" aria-modal="true" aria-labelledby="settings-title">
      <div class="modal-heading">
        <div>
          <p class="eyebrow">TIMER SETTINGS</p>
          <h2 id="settings-title">设置计时时长</h2>
        </div>
        <button type="button" class="icon-button" aria-label="关闭设置" :disabled="savingConfig" @click="closeSettings">×</button>
      </div>

      <form class="settings-form" novalidate @submit.prevent="saveConfig">
        <label class="field-group">
          <span>专注时长 <small>1～180 分钟</small></span>
          <input v-model="configDraft.studyDuration" type="text" inputmode="numeric" autocomplete="off" :aria-invalid="Boolean(validationErrors.studyDuration)" />
          <span v-if="validationErrors.studyDuration" class="field-error">{{ validationErrors.studyDuration }}</span>
        </label>

        <label class="field-group">
          <span>休息时长 <small>1～60 分钟</small></span>
          <input v-model="configDraft.restDuration" type="text" inputmode="numeric" autocomplete="off" :aria-invalid="Boolean(validationErrors.restDuration)" />
          <span v-if="validationErrors.restDuration" class="field-error">{{ validationErrors.restDuration }}</span>
        </label>

        <p v-if="saveError" class="save-error">{{ saveError }}</p>
        <div class="modal-actions">
          <button type="button" class="button button--secondary" :disabled="savingConfig" @click="closeSettings">取消</button>
          <button type="submit" class="button button--primary" :disabled="savingConfig">{{ savingConfig ? '保存中…' : '保存配置' }}</button>
        </div>
      </form>
    </section>
  </div>

  <div v-if="completionDialog.open" class="modal-backdrop" @click.self="completionDialog.open = false">
    <section class="modal-card modal-card--compact" role="dialog" aria-modal="true" aria-labelledby="completion-title">
      <div class="completion-mark" aria-hidden="true">✓</div>
      <h2 id="completion-title">{{ completionDialog.title }}</h2>
      <p>{{ completionDialog.message }}</p>
      <button type="button" class="button button--primary button--wide" @click="completionDialog.open = false">知道了</button>
    </section>
  </div>

  <div v-if="initializing" class="initial-loading" role="status" aria-live="polite">
    <span class="loading-spinner" aria-hidden="true"></span>
    <strong>正在加载 Focusly…</strong>
    <small>正在恢复你的本地数据与计时配置</small>
  </div>

  <Transition name="toast">
    <div
      v-if="toast.visible"
      class="app-toast"
      :class="`app-toast--${toast.tone}`"
      role="status"
      aria-live="polite"
    >
      {{ toast.message }}
    </div>
  </Transition>
</template>
