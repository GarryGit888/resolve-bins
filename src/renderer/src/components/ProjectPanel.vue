<script setup lang="ts">
import { useI18n } from '../i18n'

const { t } = useI18n()

defineProps<{
  activeSection: 'templates' | 'projects' | 'materials' | 'settings'
}>()

const emit = defineEmits<{
  activateTemplates: []
  activateProjects: []
  activateMaterial: []
  openSettings: []
}>()
</script>

<template>
  <div class="px-3 py-3 border-b border-app-border">
    <div class="space-y-1.5">
      <button
        @click="emit('activateTemplates')"
        class="w-full flex items-center gap-2 px-3 py-2 rounded-lg transition-all active:scale-[0.98] text-left"
        :class="activeSection === 'templates' ? 'bg-app-gray/60 text-app-text' : 'hover:bg-app-gray/30 text-app-muted hover:text-app-text'"
      >
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
          <path d="M2.5 4.5h11M2.5 8h11M2.5 11.5h11" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>
        </svg>
        <span class="text-xs font-semibold tracking-wider">{{ t('templates.header') }}</span>
      </button>
      <button
        @click="emit('activateProjects')"
        class="w-full flex items-center gap-2 px-3 py-2 rounded-lg transition-all active:scale-[0.98] text-left"
        :class="activeSection === 'projects' ? 'bg-app-gray/60 text-app-text' : 'hover:bg-app-gray/30 text-app-muted hover:text-app-text'"
      >
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
          <path d="M3 4.5h10M3 8h10M3 11.5h6.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>
        </svg>
        <span class="text-xs font-semibold tracking-wider">{{ t('projects.header') }}</span>
      </button>
      <button
        @click="emit('activateMaterial')"
        class="w-full flex items-center gap-2 px-3 py-2 rounded-lg transition-all active:scale-[0.98] text-left"
        :class="activeSection === 'materials' ? 'bg-app-gray/60 text-app-text' : 'hover:bg-app-gray/30 text-app-muted hover:text-app-text'"
      >
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
          <path d="M2.5 4.5h11M2.5 8h11M2.5 11.5h5.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>
          <rect x="10" y="10" width="3.5" height="3.5" rx="0.8" stroke="currentColor" stroke-width="1.2"/>
        </svg>
        <span class="text-xs font-semibold tracking-wider">{{ t('materialPlanning.nav') }}</span>
      </button>
      <button
        @click="emit('openSettings')"
        class="w-full flex items-center gap-2 px-3 py-2 rounded-lg transition-all active:scale-[0.98] text-left"
        :class="activeSection === 'settings' ? 'bg-app-gray/60 text-app-orange' : 'hover:bg-app-gray/30 text-app-muted hover:text-app-text'"
      >
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
          <path d="M7 9.5C8.38 9.5 9.5 8.38 9.5 7C9.5 5.62 8.38 4.5 7 4.5C5.62 4.5 4.5 5.62 4.5 7C4.5 8.38 5.62 9.5 7 9.5Z" stroke="currentColor" stroke-width="1.2"/>
          <path d="M11.5 9C11.5 9 11 9.5 10.5 9.5C10 9.5 9.5 9 9.5 8.5V7C9.5 5.62 8.38 4.5 7 4.5C5.62 4.5 4.5 5.62 4.5 7C4.5 8.38 5.62 9.5 7 9.5C7.5 9.5 8 9.5 8.5 9.5C9 9.5 9.5 10 9.5 10.5C9.5 11 9.5 11.5 9.5 12" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>
        </svg>
        <span class="text-xs font-semibold tracking-wider">{{ t('projects.settings.title') }}</span>
      </button>
    </div>
  </div>
</template>
