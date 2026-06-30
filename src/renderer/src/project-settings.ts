import type { ProjectGeneralSettings, ProjectVariable } from '@shared/types'

type TranslateFn = (key: string, vars?: Record<string, string | number>) => string

export interface ProjectConfigValidationIssue {
  id?: string
  scope: 'parameter' | 'general'
  field: string
  severity: 'error'
  message: string
}

export function validateProjectConfig(
  parameters: ProjectVariable[],
  general: ProjectGeneralSettings,
  t: TranslateFn,
): ProjectConfigValidationIssue[] {
  const issues: ProjectConfigValidationIssue[] = []
  const normalizedKeyCounts = new Map<string, number>()

  for (const parameter of parameters) {
    const normalizedKey = parameter.key.trim().toLowerCase()
    if (normalizedKey) {
      normalizedKeyCounts.set(normalizedKey, (normalizedKeyCounts.get(normalizedKey) ?? 0) + 1)
    }
  }

  for (const parameter of parameters) {
    if (!parameter.key.trim()) {
      issues.push({
        id: parameter.id,
        scope: 'parameter',
        field: 'key',
        severity: 'error',
        message: t('projects.settings.validationKeyRequired'),
      })
    }

    if (!parameter.label.trim()) {
      issues.push({
        id: parameter.id,
        scope: 'parameter',
        field: 'label',
        severity: 'error',
        message: t('projects.settings.validationLabelRequired'),
      })
    }

    const normalizedKey = parameter.key.trim().toLowerCase()
    if (normalizedKey && (normalizedKeyCounts.get(normalizedKey) ?? 0) > 1) {
      issues.push({
        id: parameter.id,
        scope: 'parameter',
        field: 'key',
        severity: 'error',
        message: t('projects.settings.validationDuplicateKey', { key: parameter.key.trim() }),
      })
    }

    if (parameter.type === 'select' && getSelectOptions(parameter.defaultValue).length === 0) {
      issues.push({
        id: parameter.id,
        scope: 'parameter',
        field: 'defaultValue',
        severity: 'error',
        message: t('projects.settings.validationSelectOptions'),
      })
    }

    if (parameter.type === 'number' && parameter.defaultValue.trim()) {
      const parsed = Number(parameter.defaultValue)
      if (!Number.isFinite(parsed)) {
        issues.push({
          id: parameter.id,
          scope: 'parameter',
          field: 'defaultValue',
          severity: 'error',
          message: t('projects.settings.validationNumberDefault'),
        })
      }
    }
  }

  if (general.fixedOutputLocation && !general.fixedOutputPath.trim()) {
    issues.push({
      scope: 'general',
      field: 'fixedOutputPath',
      severity: 'error',
      message: t('projects.settings.validationFixedOutputPath'),
    })
  }

  if (!general.dateFormat.trim()) {
    issues.push({
      scope: 'general',
      field: 'dateFormat',
      severity: 'error',
      message: t('projects.settings.validationDateFormat'),
    })
  }

  if (/[\\/]/.test(general.separator)) {
    issues.push({
      scope: 'general',
      field: 'separator',
      severity: 'error',
      message: t('projects.settings.validationSeparator'),
    })
  }

  return issues
}

export function duplicateParameter(
  parameter: ProjectVariable,
  parameters: ProjectVariable[],
  duplicateSuffixLabel: string,
): ProjectVariable {
  const nextId = `param-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  const nextKey = buildUniqueKey(parameter.key || 'Field', parameters)
  const nextLabel = parameter.label.trim()
    ? buildUniqueLabel(parameter.label.trim(), parameters, duplicateSuffixLabel)
    : ''

  return {
    ...parameter,
    id: nextId,
    key: nextKey,
    label: nextLabel,
  }
}

function getSelectOptions(defaultValue: string): string[] {
  return defaultValue
    .split(',')
    .map((option) => option.trim())
    .filter((option) => option.length > 0)
}

function buildUniqueKey(baseKey: string, parameters: ProjectVariable[]): string {
  const sanitizedBase = baseKey.replace(/[^A-Za-z0-9]+/g, '') || 'Field'
  const usedKeys = new Set(parameters.map((parameter) => parameter.key.trim().toLowerCase()).filter(Boolean))

  let candidate = `${sanitizedBase}Copy`
  let index = 2

  while (usedKeys.has(candidate.toLowerCase())) {
    candidate = `${sanitizedBase}Copy${index}`
    index += 1
  }

  return candidate
}

function buildUniqueLabel(baseLabel: string, parameters: ProjectVariable[], duplicateSuffixLabel: string): string {
  const usedLabels = new Set(parameters.map((parameter) => parameter.label.trim()).filter(Boolean))

  let candidate = `${baseLabel} ${duplicateSuffixLabel}`.trim()
  let index = 2

  while (usedLabels.has(candidate)) {
    candidate = `${baseLabel} ${duplicateSuffixLabel} ${index}`.trim()
    index += 1
  }

  return candidate
}
