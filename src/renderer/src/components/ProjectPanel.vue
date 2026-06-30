<script setup lang="ts">
import { useI18n } from '../i18n'

const { t } = useI18n()

defineProps<{
  active: boolean
  settingsActive: boolean
}>()

const emit = defineEmits<{
  activate: []
  openSettings: []
}>()
</script>

<template>
  <div class="px-3 py-2 border-b border-app-border">
    <div class="flex items-center gap-1">
      <button
        @click="emit('activate')"
        class="flex-1 flex items-center gap-2 px-2 py-1.5 rounded-lg transition-colors"
        :class="active ? 'bg-app-gray/60 text-app-text' : 'hover:bg-app-gray/30 text-app-muted hover:text-app-text'"
      >
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
          <path d="M2 4h12M2 8h12M2 12h12" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
        </svg>
        <span class="text-xs font-semibold tracking-wider">{{ t('projects.header') }}</span>
      </button>
      <button
        @click="emit('openSettings')"
        class="w-7 h-7 flex items-center justify-center rounded-lg transition-colors"
        :class="settingsActive ? 'bg-app-gray/60 text-app-orange' : 'hover:bg-app-gray/30 text-app-muted hover:text-app-text'"
        :title="t('projects.settings.title')"
      >
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
          <path d="M7 9.5C8.38 9.5 9.5 8.38 9.5 7C9.5 5.62 8.38 4.5 7 4.5C5.62 4.5 4.5 5.62 4.5 7C4.5 8.38 5.62 9.5 7 9.5Z" stroke="currentColor" stroke-width="1.2"/>
          <path d="M11.5 9C11.5 9 11 9.5 10.5 9.5C10 9.5 9.5 9 9.5 8.5V7C9.5 5.62 8.38 4.5 7 4.5C5.62 4.5 4.5 5.62 4.5 7C4.5 8.38 5.62 9.5 7 9.5C7.5 9.5 8 9.5 8.5 9.5C9 9.5 9.5 10 9.5 10.5C9.5 11 9.5 11.5 9.5 12" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>
        </svg>
      </button>
    </div>
  </div>
</template>
