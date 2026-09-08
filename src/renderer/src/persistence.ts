import type { BinNode, TemplatesData } from '@shared/types'

export function cloneForIpc<T>(value: T): T {
  if (value === null || value === undefined) {
    return value
  }

  return JSON.parse(JSON.stringify(value)) as T
}

export function withCommittedTemplateSelection(
  templates: TemplatesData,
  selectedTemplate: string | null,
  selectedBins: BinNode[],
): TemplatesData {
  const snapshot = cloneForIpc(templates)

  if (selectedTemplate) {
    snapshot[selectedTemplate] = cloneForIpc(selectedBins)
  }

  return snapshot
}

export function createDebouncedPersistence(task: () => Promise<void>) {
  let timerId: ReturnType<typeof globalThis.setTimeout> | null = null
  let isDirty = false

  const clearTimer = () => {
    if (timerId) {
      globalThis.clearTimeout(timerId)
      timerId = null
    }
  }

  const flush = async () => {
    clearTimer()
    if (!isDirty) {
      return
    }

    await task()
    isDirty = false
  }

  return {
    schedule(delay = 400) {
      isDirty = true
      clearTimer()
      timerId = globalThis.setTimeout(() => {
        timerId = null
        void flush()
      }, delay)
    },
    markDirty() {
      isDirty = true
    },
    async flush() {
      await flush()
    },
    cancel() {
      clearTimer()
    },
  }
}
