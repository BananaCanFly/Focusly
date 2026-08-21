import { computed, ref } from 'vue'
import { dataApi } from '../services/api'

let lastTaskTimestamp = 0

function createTimestampId() {
  const now = Date.now()
  lastTaskTimestamp = Math.max(now, lastTaskTimestamp + 1)
  return String(lastTaskTimestamp)
}

function succeeded(result) {
  return result.offline || !result.reason || result.data !== null
}

export function useTasks() {
  const tasks = ref([])
  const currentTaskId = ref(null)
  const loading = ref(false)
  const mutating = ref(false)
  const error = ref('')

  const currentTask = computed(
    () => tasks.value.find((task) => task.id === currentTaskId.value) || null,
  )

  function upsertTask(task) {
    const index = tasks.value.findIndex((item) => item.id === task.id)

    if (index === -1) {
      tasks.value = [...tasks.value, task]
    } else {
      tasks.value = tasks.value.map((item) =>
        item.id === task.id ? task : item,
      )
    }
  }

  async function loadTasks() {
    loading.value = true
    error.value = ''

    try {
      const result = await dataApi.getTasks()
      tasks.value = Array.isArray(result.data) ? result.data : []

      if (result.reason && !result.offline) error.value = result.reason
    } finally {
      loading.value = false
    }
  }

  async function addTask(content, description = '') {
    if (mutating.value) return false

    const normalizedContent = content.trim()
    const normalizedDescription = description.trim()

    if (!normalizedContent) {
      error.value = '任务名称不能为空'
      return false
    }

    if (normalizedContent.length > 100) {
      error.value = '任务名称不能超过 100 个字符'
      return false
    }

    if (normalizedDescription.length > 300) {
      error.value = '任务描述不能超过 300 个字符'
      return false
    }

    const task = {
      id: createTimestampId(),
      content: normalizedContent,
      description: normalizedDescription,
      status: '0',
      createTime: new Date().toISOString(),
    }

    mutating.value = true
    error.value = ''

    try {
      const result = await dataApi.addTask(task)

      if (!succeeded(result) || !result.data) {
        error.value = result.reason || '新增任务失败'
        return false
      }

      upsertTask(result.data)
      return true
    } finally {
      mutating.value = false
    }
  }

  async function updateTask(id, content, description = '') {
    if (mutating.value) return false

    const normalizedContent = content.trim()
    const normalizedDescription = description.trim()
    const existingTask = tasks.value.find((task) => task.id === id)

    if (!existingTask || !normalizedContent) {
      error.value = !normalizedContent ? '任务名称不能为空' : '任务不存在'
      return false
    }

    if (normalizedContent.length > 100) {
      error.value = '任务名称不能超过 100 个字符'
      return false
    }

    if (normalizedDescription.length > 300) {
      error.value = '任务描述不能超过 300 个字符'
      return false
    }

    const task = {
      ...existingTask,
      content: normalizedContent,
      description: normalizedDescription,
    }

    mutating.value = true
    error.value = ''

    try {
      const result = await dataApi.updateTask(task)

      if (!succeeded(result) || !result.data) {
        error.value = result.reason || '更新任务失败'
        return false
      }

      upsertTask(result.data)
      return true
    } finally {
      mutating.value = false
    }
  }

  async function toggleTask(id) {
    if (mutating.value) return false

    const task = tasks.value.find((item) => item.id === id)

    if (!task) return false

    const nextStatus = task.status === '1' ? '0' : '1'
    mutating.value = true
    error.value = ''

    try {
      const result = await dataApi.updateTask({ ...task, status: nextStatus })

      if (!succeeded(result) || !result.data) {
        error.value = result.reason || '任务状态更新失败'
        return false
      }

      upsertTask(result.data)

      if (nextStatus === '1' && currentTaskId.value === id) {
        currentTaskId.value = null
      }

      return true
    } finally {
      mutating.value = false
    }
  }

  async function deleteTask(id) {
    if (mutating.value) return false

    mutating.value = true
    error.value = ''

    try {
      const result = await dataApi.deleteTask(id)

      if (!succeeded(result)) {
        error.value = result.reason || '删除任务失败'
        return false
      }

      tasks.value = tasks.value.filter((task) => task.id !== id)
      if (currentTaskId.value === id) currentTaskId.value = null
      return true
    } finally {
      mutating.value = false
    }
  }

  async function clearTasks() {
    if (mutating.value) return false

    mutating.value = true
    error.value = ''

    try {
      const result = await dataApi.clearTasks()
      tasks.value = Array.isArray(result.data) ? result.data : tasks.value

      if (!succeeded(result)) {
        error.value = result.reason || '清空任务失败'
        return false
      }

      currentTaskId.value = null
      return true
    } finally {
      mutating.value = false
    }
  }

  function setCurrentTask(id) {
    const task = tasks.value.find((item) => item.id === id)

    if (!task || task.status !== '0') return false

    currentTaskId.value = currentTaskId.value === id ? null : id
    return true
  }

  return {
    tasks,
    currentTaskId,
    currentTask,
    loading,
    mutating,
    error,
    loadTasks,
    addTask,
    updateTask,
    toggleTask,
    deleteTask,
    clearTasks,
    setCurrentTask,
  }
}
