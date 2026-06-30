import { describe, expect, it } from 'vitest'
import { createDefaultProjectGeneralSettings } from '@shared/project-panel'
import type { ProjectVariable } from '@shared/types'
import { duplicateParameter, validateProjectConfig } from './project-settings'

const t = (key: string, vars?: Record<string, string | number>) => {
  if (key === 'projects.settings.validationDuplicateKey') {
    return `duplicate:${vars?.key ?? ''}`
  }

  return key
}

const baseParameter: ProjectVariable = {
  id: 'project-name',
  key: 'ProjectName',
  label: 'Project Name',
  type: 'text',
  defaultValue: '',
  saveHistory: true,
  folderBreak: false,
  useInPath: true,
  locked: false,
  required: true,
  prefix: '',
  suffix: '',
}

describe('project settings helpers', () => {
  it('flags invalid parameter and general settings states', () => {
    const issues = validateProjectConfig(
      [
        {
          ...baseParameter,
          id: 'a',
          key: 'Client',
          label: '',
        },
        {
          ...baseParameter,
          id: 'b',
          key: 'client',
          type: 'select',
          defaultValue: '   ',
        },
        {
          ...baseParameter,
          id: 'c',
          key: '',
          label: 'Episode',
          type: 'number',
          defaultValue: 'abc',
        },
      ],
      {
        ...createDefaultProjectGeneralSettings(),
        fixedOutputLocation: true,
        fixedOutputPath: '',
        dateFormat: '',
        separator: '/',
      },
      t,
    )

    expect(issues.map((issue) => issue.message)).toEqual([
      'projects.settings.validationLabelRequired',
      'duplicate:Client',
      'duplicate:client',
      'projects.settings.validationSelectOptions',
      'projects.settings.validationKeyRequired',
      'projects.settings.validationNumberDefault',
      'projects.settings.validationFixedOutputPath',
      'projects.settings.validationDateFormat',
      'projects.settings.validationSeparator',
    ])
  })

  it('duplicates parameters with unique ids, keys, and labels', () => {
    const duplicate = duplicateParameter(
      baseParameter,
      [
        baseParameter,
        {
          ...baseParameter,
          id: 'copy-existing',
          key: 'ProjectNameCopy',
          label: 'Project Name 副本',
        },
      ],
      '副本',
    )

    expect(duplicate.id).not.toBe(baseParameter.id)
    expect(duplicate.key).toBe('ProjectNameCopy2')
    expect(duplicate.label).toBe('Project Name 副本 2')
  })
})
