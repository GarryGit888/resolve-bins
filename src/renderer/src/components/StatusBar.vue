<script setup lang="ts">
import { useI18n } from '../i18n'
import type { ResolveStatus } from '@shared/types'

const { t } = useI18n()

const props = defineProps<{
  status: ResolveStatus
  hasTemplate: boolean
  isApplying: boolean
  applyResult: { success: boolean; message: string } | null
  actionLabel?: string
  actionEnabled?: boolean
  showAction?: boolean
}>()

const emit = defineEmits<{
  apply: []
  refresh: []
}>()

function getStatusColor() {
  if (props.status.connected && props.status.projectName) return 'bg-app-success'
  if (props.status.connected) return 'bg-app-orange'
  return 'bg-app-error'
}

function getStatusText() {
  if (props.status.connected && props.status.projectName) {
    return t('status.connected', { project: props.status.projectName })
  }
  if (props.status.connected) {
    return t('status.detected')
  }
  return props.status.error || t('status.notDetected')
}

const canApply = () => {
  if (props.showAction === false) {
    return false
  }

  if (typeof props.actionEnabled === 'boolean') {
    return props.actionEnabled && !props.isApplying
  }

  return props.hasTemplate && props.status.connected && !!props.status.projectName && !props.isApplying
}
</script>

<template>
  <div class="h-14 bg-app-dark border-t border-app-border flex items-center justify-between px-4 flex-shrink-0">
    <!-- Status -->
    <div class="flex items-center gap-3 min-w-0 flex-1">
      <button
        @click="emit('refresh')"
        class="flex items-center gap-2.5 hover:opacity-80 transition-opacity no-drag flex-shrink-0"
        :title="t('status.refresh')"
      >
        <div class="relative flex items-center justify-center w-4 h-4">
          <div class="absolute w-2.5 h-2.5 rounded-full transition-colors" :class="getStatusColor()"></div>
          <div
            v-if="status.connected && status.projectName"
            class="absolute w-2.5 h-2.5 rounded-full bg-app-success animate-ping opacity-50"
          ></div>
        </div>
        <span class="text-xs text-app-muted max-w-[260px] truncate">{{ getStatusText() }}</span>
      </button>

      <!-- Apply Result -->
      <Transition
        enter-active-class="transition duration-200 ease-out"
        enter-from-class="opacity-0 translate-x-2"
        enter-to-class="opacity-100 translate-x-0"
        leave-active-class="transition duration-150 ease-in"
        leave-from-class="opacity-100 translate-x-0"
        leave-to-class="opacity-0 translate-x-2"
      >
        <div
          v-if="applyResult"
          class="flex items-center gap-2 px-3 py-1.5 rounded-full text-xs min-w-0 max-w-[52vw]"
          :class="applyResult.success ? 'bg-app-success/20 text-app-success' : 'bg-app-error/20 text-app-error'"
          :title="applyResult.message"
        >
          <svg v-if="applyResult.success" width="12" height="12" viewBox="0 0 12 12" fill="none" class="flex-shrink-0">
            <path d="M2 6l3 3 5-5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
          <svg v-else width="12" height="12" viewBox="0 0 12 12" fill="none" class="flex-shrink-0">
            <path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
          </svg>
          <span class="truncate">{{ applyResult.message }}</span>
        </div>
      </Transition>
    </div>

    <!-- Apply Button -->
    <button
      v-if="showAction !== false"
      @click="emit('apply')"
      :disabled="!canApply()"
      class="no-drag relative flex-shrink-0 px-5 py-2.5 rounded-lg text-sm font-semibold transition-all disabled:opacity-30 disabled:cursor-not-allowed overflow-hidden"
      :class="canApply()
        ? 'bg-gradient-to-r from-app-orange to-app-orange-dark text-white hover:shadow-lg hover:shadow-app-orange/20 active:scale-95'
        : 'bg-app-gray text-app-muted'"
    >
      <div
        v-if="isApplying"
        class="absolute inset-0 flex items-center justify-center bg-app-orange/90"
      >
        <svg class="animate-spin h-4 w-4 text-white" viewBox="0 0 24 24" fill="none">
          <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/>
          <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"/>
        </svg>
      </div>

      <span class="flex items-center gap-2" :class="{ 'opacity-0': isApplying }">
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
          <path d="M13 1L1 7.5l4.5 2L13 1z" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/>
          <path d="M5.5 9.5L5.5 13 13 1z" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/>
        </svg>
        {{ actionLabel || t('status.apply') }}
      </span>
    </button>
  </div>
</template>
