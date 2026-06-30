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

  const clearTimer = () => {
    if (timerId) {
      globalThis.clearTimeout(timerId)
      timerId = null
    }
  }

  return {
    schedule(delay = 400) {
      clearTimer()
      timerId = globalThis.setTimeout(() => {
        timerId = null
        void task()
      }, delay)
    },
    async flush() {
      clearTimer()
      await task()
    },
    cancel() {
      clearTimer()
    },
  }
}
