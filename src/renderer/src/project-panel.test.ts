import { describe, expect, it } from 'vitest'
import {
  buildProjectPathPreview,
  buildProjectPathSegments,
  createDefaultProjectGeneralSettings,
  formatProjectDate,
  mergeProjectFormValues,
  resolveProjectTemplateStructure,
  validateProjectValues,
} from '@shared/project-panel'
import type { ProjectCreateRequest, ProjectVariable } from '@shared/types'

describe('project panel helpers', () => {
  const parameters: ProjectVariable[] = [
    {
      id: 'date',
      key: 'Date',
      label: 'Date',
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
      id: 'project',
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
    },
    {
      id: 'episode',
      key: 'Episode',
      label: 'Episode',
      type: 'text',
      defaultValue: '',
      saveHistory: true,
      folderBreak: true,
      useInPath: true,
      locked: false,
      required: false,
      prefix: 'ep',
      suffix: '',
    },
  ]

  const template: ProjectCreateRequest['template'] = {
    id: 'general',
    name: 'General',
    folderStructure: [
      { name: '01_Footage', children: [] },
      { name: '[ProjectName]_Exports', children: [] },
      { name: '[template]', children: [] },
    ],
  }

  it('builds folder break segments with separators and affixes', () => {
    const segments = buildProjectPathSegments(
      parameters,
      {
        Date: '20260601',
        ProjectName: 'ResolveBins',
        Episode: '07',
      },
      createDefaultProjectGeneralSettings(),
    )

    expect(segments).toEqual(['20260601_ResolveBins', 'ep07'])
  })

  it('sanitizes values in strict naming mode', () => {
    const general = {
      ...createDefaultProjectGeneralSettings(),
      strictNaming: true,
    }

    const segments = buildProjectPathSegments(
      parameters,
      {
        Date: '2026-06-01',
        ProjectName: 'My Project / CN',
        Episode: '07 A',
      },
      general,
    )

    expect(segments).toEqual(['2026-06-01_MyProjectCN', 'ep07A'])
    expect(buildProjectPathPreview('/Projects', parameters, {
      Date: '2026-06-01',
      ProjectName: 'My Project / CN',
      Episode: '07 A',
    }, general)).toBe('/Projects/2026-06-01_MyProjectCN/ep07A')
  })

  it('keeps Chinese text in strict naming mode while removing invalid path characters', () => {
    const general = {
      ...createDefaultProjectGeneralSettings(),
      strictNaming: true,
    }

    const segments = buildProjectPathSegments(
      parameters,
      {
        Date: '20260601',
        ProjectName: '活动/测试',
        Episode: '1',
      },
      general,
    )

    expect(segments).toEqual(['20260601_活动测试', 'ep1'])
    expect(buildProjectPathPreview('/Projects', parameters, {
      Date: '20260601',
      ProjectName: '活动/测试',
      Episode: '1',
    }, general)).toBe('/Projects/20260601_活动测试/ep1')
  })

  it('resolves template tokens and auto-renames template folders', () => {
    const nodes = resolveProjectTemplateStructure(
      template,
      {
        ProjectName: 'ResolveBins',
      },
      createDefaultProjectGeneralSettings(),
      'ResolveBins',
    )

    expect(nodes.map((node) => node.name)).toEqual(['01_Footage', 'ResolveBins_Exports', 'ResolveBins'])
  })

  it('formats Post Haste style date placeholders', () => {
    const formatted = formatProjectDate('%Y-%m-%d_%H%M', new Date('2026-06-01T08:09:10'))
    expect(formatted).toBe('2026-06-01_0809')
  })

  it('treats filled Chinese values as valid required fields in strict naming mode', () => {
    const general = {
      ...createDefaultProjectGeneralSettings(),
      strictNaming: true,
    }

    expect(validateProjectValues(
      parameters,
      {
        Date: '20260601',
        ProjectName: '测试',
        Episode: '',
      },
      general,
    )).toEqual([])
  })

  it('rejects unsafe path characters when strict naming is disabled', () => {
    expect(validateProjectValues(
      parameters,
      {
        Date: '20260601',
        ProjectName: 'Client / CN',
        Episode: '',
      },
      createDefaultProjectGeneralSettings(),
    )).toEqual(['Project Name'])
  })

  it('rejects path values that end with a dot or space', () => {
    expect(validateProjectValues(
      parameters,
      {
        Date: '20260601',
        ProjectName: 'Client.',
        Episode: '',
      },
      createDefaultProjectGeneralSettings(),
    )).toEqual(['Project Name'])
  })

  it('preserves typed values when syncing project form state', () => {
    const synced = mergeProjectFormValues(
      {
        Date: '20260601',
        ProjectName: 'MyMainProject',
        Episode: '',
      },
      parameters,
      createDefaultProjectGeneralSettings(),
      'browser-preview',
    )

    expect(synced).toEqual({
      Date: '20260601',
      ProjectName: 'MyMainProject',
      Episode: '',
    })
  })

  it('keeps select values only when they are still valid options', () => {
    const selectParameters: ProjectVariable[] = [
      {
        id: 'project-type',
        key: 'ProjectType',
        label: 'Project Type',
        type: 'select',
        defaultValue: 'Event, Commercial',
        saveHistory: true,
        folderBreak: false,
        useInPath: true,
        locked: false,
        required: true,
        prefix: '',
        suffix: '',
      },
      {
        id: 'user',
        key: 'User',
        label: 'User',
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

    expect(
      mergeProjectFormValues(
        { ProjectType: 'Commercial', User: 'old-name' },
        selectParameters,
        createDefaultProjectGeneralSettings(),
        'browser-preview',
      ),
    ).toEqual({
      ProjectType: 'Commercial',
      User: 'browser-preview',
    })

    expect(
      mergeProjectFormValues(
        { ProjectType: 'Documentary' },
        selectParameters,
        createDefaultProjectGeneralSettings(),
        'browser-preview',
      ),
    ).toEqual({
      ProjectType: 'Event',
      User: 'browser-preview',
    })

    expect(
      mergeProjectFormValues(
        { ProjectType: 'Commercial', User: 'typed-over-user' },
        [
          ...selectParameters.slice(0, 1),
          {
            ...selectParameters[1],
            defaultValue: 'configured-user',
          },
        ],
        createDefaultProjectGeneralSettings(),
        'browser-preview',
      ),
    ).toEqual({
      ProjectType: 'Commercial',
      User: 'configured-user',
    })

    expect(
      mergeProjectFormValues(
        { ProjectType: 'Commercial', Artist: 'draft-editor' },
        [
          ...selectParameters.slice(0, 1),
          {
            id: 'artist',
            key: 'Artist',
            label: 'Artist',
            type: 'text',
            defaultValue: 'configured-editor',
            saveHistory: true,
            folderBreak: false,
            useInPath: true,
            locked: true,
            required: false,
            prefix: '',
            suffix: '',
          },
        ],
        createDefaultProjectGeneralSettings(),
        'browser-preview',
      ),
    ).toEqual({
      ProjectType: 'Commercial',
      Artist: 'draft-editor',
    })
  })
})
