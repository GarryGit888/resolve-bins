import { createDefaultProjectGeneralSettings, normalizeProjectTemplatesData } from '@shared/project-panel'
import type { ProjectTemplatesData, ProjectVariable } from '@shared/types'

type TranslateFn = (key: string, vars?: Record<string, string | number>) => string

export function createDefaultProjectParameters(t: TranslateFn): ProjectVariable[] {
  return [
    {
      id: 'date',
      key: 'Date',
      label: t('projects.variableLabels.date'),
      type: 'date',
      defaultValue: '',
      saveHistory: false,
      folderBreak: true,
      useInPath: true,
      locked: false,
      required: true,
      prefix: '',
      suffix: '',
    },
    {
      id: 'project-type',
      key: 'ProjectType',
      label: t('projects.variableLabels.projectType'),
      type: 'select',
      defaultValue: [
        t('projects.projectTypes.event'),
        t('projects.projectTypes.commercial'),
        t('projects.projectTypes.documentary'),
        t('projects.projectTypes.shortFilm'),
        t('projects.projectTypes.musicVideo'),
        t('projects.projectTypes.wedding'),
      ].join(', '),
      saveHistory: true,
      folderBreak: false,
      useInPath: true,
      locked: false,
      required: true,
      prefix: '',
      suffix: '',
    },
    {
      id: 'project-name',
      key: 'ProjectName',
      label: t('projects.variableLabels.projectName'),
      type: 'text',
      defaultValue: '',
      saveHistory: true,
      folderBreak: false,
      useInPath: true,
      locked: false,
      required: true,
      prefix: '',
      suffix: '',
    },
    {
      id: 'episode',
      key: 'Episode',
      label: t('projects.variableLabels.episode'),
      type: 'text',
      defaultValue: '',
      saveHistory: true,
      folderBreak: false,
      useInPath: true,
      locked: false,
      required: false,
      prefix: '',
      suffix: '',
    },
    {
      id: 'client',
      key: 'Client',
      label: t('projects.variableLabels.client'),
      type: 'text',
      defaultValue: '',
      saveHistory: true,
      folderBreak: false,
      useInPath: false,
      locked: false,
      required: false,
      prefix: '',
      suffix: '',
    },
    {
      id: 'artist',
      key: 'Artist',
      label: t('projects.variableLabels.artist'),
      type: 'text',
      defaultValue: '',
      saveHistory: true,
      folderBreak: false,
      useInPath: false,
      locked: false,
      required: false,
      prefix: '',
      suffix: '',
    },
    {
      id: 'user',
      key: 'User',
      label: t('projects.variableLabels.user'),
      type: 'user',
      defaultValue: '',
      saveHistory: false,
      folderBreak: false,
      useInPath: false,
      locked: true,
      required: false,
      prefix: '',
      suffix: '',
    },
  ]
}

export function createDefaultProjectConfig(t: TranslateFn): ProjectTemplatesData {
  return {
    instances: [],
    parameters: createDefaultProjectParameters(t),
    general: createDefaultProjectGeneralSettings(),
    histories: {},
    lastOutputPath: '',
    lastResolveTemplateName: '',
  }
}

export function hydrateProjectConfig(raw: Partial<ProjectTemplatesData> | null | undefined, t: TranslateFn): ProjectTemplatesData {
  const defaults = createDefaultProjectConfig(t)
  const normalized = normalizeProjectTemplatesData(raw)

  return {
    ...defaults,
    ...normalized,
    parameters: normalized.parameters.length > 0 ? normalized.parameters : defaults.parameters,
    general: {
      ...defaults.general,
      ...normalized.general,
    },
    histories: normalized.histories,
    lastOutputPath: normalized.lastOutputPath || defaults.lastOutputPath,
    lastResolveTemplateName: normalized.lastResolveTemplateName || defaults.lastResolveTemplateName,
  }
}
