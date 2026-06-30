import { ref, computed } from 'vue'
import en from './en'
import zhCN from './zh-CN'

export type Locale = 'en' | 'zh-CN'
export type MessageKey = keyof typeof en

const messages: Record<Locale, typeof en> = {
  en,
  'zh-CN': zhCN,
}

const stored = localStorage.getItem('locale') as Locale | null
const locale = ref<Locale>(stored || 'zh-CN')

export function useI18n() {
  const t = (key: string, params?: Record<string, string | number>): string => {
    const keys = key.split('.')
    let result: any = messages[locale.value]
    for (const k of keys) {
      if (result && typeof result === 'object' && k in result) {
        result = result[k]
      } else {
        result = undefined
        break
      }
    }
    if (typeof result !== 'string') {
      let fallback: any = messages['en']
      for (const k of keys) {
        if (fallback && typeof fallback === 'object' && k in fallback) {
          fallback = fallback[k]
        } else {
          fallback = key
          break
        }
      }
      result = typeof fallback === 'string' ? fallback : key
    }
    if (params) {
      for (const [pk, pv] of Object.entries(params)) {
        result = result.replace(`{${pk}}`, String(pv))
      }
    }
    return result
  }

  const setLocale = (newLocale: Locale) => {
    locale.value = newLocale
    localStorage.setItem('locale', newLocale)
  }

  return {
    locale: computed(() => locale.value),
    t,
    setLocale,
  }
}
