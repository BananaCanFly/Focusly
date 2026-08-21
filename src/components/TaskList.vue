<script setup>
import { onMounted, ref } from 'vue'
import { useTasks } from '../composables/useTasks'

const emit = defineEmits(['current-change'])

const {
  tasks,
  currentTaskId,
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
} = useTasks()

const newContent = ref('')
const newDescription = ref('')
const editingId = ref(null)
const editContent = ref('')
const editDescription = ref('')
const localError = ref('')
const clearDialogOpen = ref(false)

async function submitTask() {
  localError.value = ''

  if (!newContent.value.trim()) {
    localError.value = '请输入任务名称'
    return
  }

  const added = await addTask(newContent.value, newDescription.value)

  if (added) {
    newContent.value = ''
    newDescription.value = ''
  }
}

function beginEdit(task) {
  editingId.value = task.id
  editContent.value = task.content
  editDescription.value = task.description || ''
  localError.value = ''
}

function cancelEdit() {
  editingId.value = null
  editContent.value = ''
  editDescription.value = ''
  localError.value = ''
}

async function saveEdit(taskId) {
  if (!editContent.value.trim()) {
    localError.value = '编辑后的任务名称不能为空'
    return
  }

  const updated = await updateTask(
    taskId,
    editContent.value,
    editDescription.value,
  )

  if (updated) cancelEdit()
}

async function handleToggle(taskId) {
  await toggleTask(taskId)
  emit('current-change', currentTaskId.value)
}

async function handleDelete(taskId) {
  const deleted = await deleteTask(taskId)
  if (deleted) emit('current-change', currentTaskId.value)
}

function handleSetCurrent(taskId) {
  if (setCurrentTask(taskId)) {
    emit('current-change', currentTaskId.value)
  }
}

async function confirmClear() {
  const cleared = await clearTasks()

  if (cleared) {
    clearDialogOpen.value = false
    cancelEdit()
    emit('current-change', null)
  }
}

onMounted(loadTasks)
</script>

<template>
  <section class="task-card" aria-labelledby="task-title">
    <div class="task-heading">
      <div>
        <p class="eyebrow">LEARNING TASKS</p>
        <h2 id="task-title">学习任务</h2>
      </div>
      <button
        v-if="tasks.length"
        type="button"
        class="text-button text-button--danger"
        :disabled="mutating"
        @click="clearDialogOpen = true"
      >
        清空全部
      </button>
    </div>

    <div class="task-layout">
      <div class="task-compose-pane">
        <form class="task-create" @submit.prevent="submitTask">
          <label class="sr-only" for="new-task-content">任务名称</label>
          <input
            id="new-task-content"
            v-model="newContent"
            type="text"
            maxlength="100"
            placeholder="准备完成什么？"
          />
          <label class="sr-only" for="new-task-description">任务描述</label>
          <input
            id="new-task-description"
            v-model="newDescription"
            type="text"
            maxlength="300"
            placeholder="补充描述（可选）"
          />
          <button type="submit" class="button button--primary" :disabled="mutating">
            添加任务
          </button>
        </form>

        <p v-if="localError || error" class="task-error">{{ localError || error }}</p>
      </div>

      <div class="task-list-pane">
        <p v-if="loading" class="task-empty">正在加载任务…</p>
        <p v-else-if="!tasks.length" class="task-empty">还没有任务，添加今天的第一个目标吧。</p>

        <ul v-else class="task-list">
      <li
        v-for="task in tasks"
        :key="task.id"
        class="task-item"
        :class="{
          'task-item--completed': task.status === '1',
          'task-item--current': currentTaskId === task.id,
        }"
      >
        <template v-if="editingId === task.id">
          <form class="task-edit" @submit.prevent="saveEdit(task.id)">
            <input v-model="editContent" type="text" maxlength="100" aria-label="编辑任务名称" />
            <input v-model="editDescription" type="text" maxlength="300" aria-label="编辑任务描述" placeholder="任务描述（可选）" />
            <div class="task-edit__actions">
              <button type="button" class="text-button" :disabled="mutating" @click="cancelEdit">取消</button>
              <button type="submit" class="text-button text-button--accent" :disabled="mutating">保存</button>
            </div>
          </form>
        </template>

        <template v-else>
          <button
            type="button"
            class="task-check"
            :class="{ checked: task.status === '1' }"
            :aria-label="task.status === '1' ? '标记为未完成' : '标记为已完成'"
            :disabled="mutating"
            @click="handleToggle(task.id)"
          >
            {{ task.status === '1' ? '✓' : '' }}
          </button>

          <div class="task-copy">
            <strong>{{ task.content }}</strong>
            <p v-if="task.description">{{ task.description }}</p>
            <span v-if="currentTaskId === task.id" class="current-badge">当前专注任务</span>
          </div>

          <div class="task-item__actions">
            <button
              v-if="task.status === '0'"
              type="button"
              class="text-button text-button--accent"
              :disabled="mutating"
              @click="handleSetCurrent(task.id)"
            >
              {{ currentTaskId === task.id ? '取消当前' : '设为当前' }}
            </button>
            <button type="button" class="text-button" :disabled="mutating" @click="beginEdit(task)">编辑</button>
            <button type="button" class="text-button text-button--danger" :disabled="mutating" @click="handleDelete(task.id)">删除</button>
          </div>
        </template>
      </li>
        </ul>
      </div>
    </div>
  </section>

  <div v-if="clearDialogOpen" class="modal-backdrop" @click.self="clearDialogOpen = false">
    <section class="modal-card modal-card--compact" role="dialog" aria-modal="true" aria-labelledby="clear-task-title">
      <div class="warning-mark" aria-hidden="true">!</div>
      <h2 id="clear-task-title">清空全部任务？</h2>
      <p>该操作会删除所有任务，且无法直接撤销。</p>
      <div class="modal-actions modal-actions--center">
        <button type="button" class="button button--secondary" :disabled="mutating" @click="clearDialogOpen = false">取消</button>
        <button type="button" class="button button--danger" :disabled="mutating" @click="confirmClear">{{ mutating ? '清空中…' : '确认清空' }}</button>
      </div>
    </section>
  </div>
</template>
