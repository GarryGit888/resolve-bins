import type {
  FolderNode,
  ProjectCreateRequest,
  ProjectGeneralSettings,
  ProjectInstance,
  ProjectTemplatesData,
  ProjectVariable,
} from './types.js'

const MAX_HISTORY_ITEMS = 12
const MAX_RECENT_PROJECTS = 10
const DEFAULT_PROJECT_NAME = 'Untitled_Project'

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const WEEKDAY_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const MONTH_LONG = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

export type ProjectValueIssueCode = 'required' | 'unsafePath'

export interface ProjectValueIssue {
  key: string
  label: string
  code: ProjectValueIssueCode
}

export function createDefaultProjectGeneralSettings(): ProjectGeneralSettings {
  return {
    fixedOutputLocation: false,
    fixedOutputPath: '',
    openFolderAfterCreate: true,
    strictNaming: false,
    preventOverwrite: true,
    autoRenameTemplateFiles: true,
    dateFormat: '%Y%m%d',
    separator: '_',
  }
}

export function normalizeProjectTemplatesData(data: Partial<ProjectTemplatesData> | null | undefined): ProjectTemplatesData {
  return {
    instances: Array.isArray(data?.instances) ? data.instances.map(normalizeInstance) : [],
    parameters: Array.isArray(data?.parameters) ? data.parameters.map(normalizeParameter) : [],
    general: { ...createDefaultProjectGeneralSettings(), ...(data?.general ?? {}) },
    histories: normalizeHistories(data?.histories),
    lastOutputPath: typeof data?.lastOutputPath === 'string' ? data.lastOutputPath : '',
    lastResolveTemplateName: typeof data?.lastResolveTemplateName === 'string' ? data.lastResolveTemplateName : '',
  }
}

function normalizeInstance(instance: ProjectInstance): ProjectInstance {
  return {
    id: instance.id,
    templateId: instance.templateId,
    name: instance.name,
    values: { ...(instance.values ?? {}) },
    outputRoot: instance.outputRoot ?? '',
    projectPath: instance.projectPath ?? '',
    createdAt: instance.createdAt,
  }
}

function normalizeHistories(histories: ProjectTemplatesData['histories'] | undefined): Record<string, string[]> {
  if (!histories || typeof histories !== 'object') {
    return {}
  }

  return Object.fromEntries(
    Object.entries(histories).map(([key, values]) => [
      key,
      Array.isArray(values)
        ? values.filter((value): value is string => typeof value === 'string' && value.trim().length > 0).slice(0, MAX_HISTORY_ITEMS)
        : [],
    ]),
  )
}

function normalizeFolderNodes(nodes: FolderNode[] | undefined): FolderNode[] {
  if (!Array.isArray(nodes)) {
    return []
  }

  return nodes.map((node) => ({
    name: node.name,
    children: normalizeFolderNodes(node.children),
    isLocked: node.isLocked,
  }))
}

function normalizeParameter(parameter: ProjectVariable): ProjectVariable {
  return {
    id: parameter.id,
    key: parameter.key,
    label: parameter.label,
    type: parameter.type,
    defaultValue: parameter.defaultValue ?? '',
    saveHistory: Boolean(parameter.saveHistory),
    folderBreak: Boolean(parameter.folderBreak),
    useInPath: parameter.useInPath !== false,
    locked: Boolean(parameter.locked),
    required: Boolean(parameter.required),
    prefix: parameter.prefix ?? '',
    suffix: parameter.suffix ?? '',
    nextValue: typeof parameter.nextValue === 'number' ? parameter.nextValue : undefined,
  }
}

export function createInitialProjectValues(
  parameters: ProjectVariable[],
  general: ProjectGeneralSettings,
  username: string,
): Record<string, string> {
  const values: Record<string, string> = {}

  for (const parameter of parameters) {
    values[parameter.key] = getParameterInitialValue(parameter, general, username)
  }

  return values
}

export function mergeProjectFormValues(
  currentValues: Record<string, string>,
  parameters: ProjectVariable[],
  general: ProjectGeneralSettings,
  username: string,
): Record<string, string> {
  const defaults = createInitialProjectValues(parameters, general, username)
  const nextValues: Record<string, string> = {}

  for (const parameter of parameters) {
    const hasCurrentValue = Object.prototype.hasOwnProperty.call(currentValues, parameter.key)
    const currentValue = currentValues[parameter.key] ?? ''

    if (parameter.type === 'user') {
      nextValues[parameter.key] = defaults[parameter.key]
      continue
    }

    if (parameter.locked) {
      nextValues[parameter.key] = hasCurrentValue ? currentValue : defaults[parameter.key]
      continue
    }

    if (parameter.type === 'select') {
      const options = getParameterOptions(parameter)
      nextValues[parameter.key] = hasCurrentValue && options.includes(currentValue)
        ? currentValue
        : defaults[parameter.key]
      continue
    }

    nextValues[parameter.key] = hasCurrentValue ? currentValue : defaults[parameter.key]
  }

  return nextValues
}

export function getParameterInitialValue(
  parameter: ProjectVariable,
  general: ProjectGeneralSettings,
  username: string,
): string {
  switch (parameter.type) {
    case 'date':
      return formatProjectDate(general.dateFormat)
    case 'number': {
      const explicitDefault = parseInt(parameter.defaultValue, 10)
      const value = typeof parameter.nextValue === 'number'
        ? parameter.nextValue
        : Number.isFinite(explicitDefault)
          ? explicitDefault
          : 1
      return String(value)
    }
    case 'select':
      return getParameterOptions(parameter)[0] ?? ''
    case 'user':
      return parameter.defaultValue.trim() || username
    case 'text':
    default:
      return parameter.defaultValue ?? ''
  }
}

export function getParameterOptions(parameter: ProjectVariable): string[] {
  if (parameter.type !== 'select') {
    return []
  }

  return parameter.defaultValue
    .split(',')
    .map((option) => option.trim())
    .filter((option) => option.length > 0)
}

export function validateProjectValues(
  parameters: ProjectVariable[],
  values: Record<string, string>,
  general: ProjectGeneralSettings,
): string[] {
  return getProjectValueIssues(parameters, values, general).map((issue) => issue.label)
}

export function getProjectValueIssues(
  parameters: ProjectVariable[],
  values: Record<string, string>,
  general: ProjectGeneralSettings,
): ProjectValueIssue[] {
  const errors: ProjectValueIssue[] = []

  for (const parameter of parameters) {
    const rawValue = (values[parameter.key] ?? '').trim()
    const label = parameter.label || parameter.key

    if (parameter.required && rawValue.length === 0) {
      errors.push({
        key: parameter.key,
        label,
        code: 'required',
      })
      continue
    }

    if (!parameter.useInPath || rawValue.length === 0 || general.strictNaming) {
      continue
    }

    if (hasUnsafePathCharacters(rawValue) || hasReservedPathEnding(rawValue)) {
      errors.push({
        key: parameter.key,
        label,
        code: 'unsafePath',
      })
    }
  }

  return errors
}

export function buildProjectPathSegments(
  parameters: ProjectVariable[],
  values: Record<string, string>,
  general: ProjectGeneralSettings,
): string[] {
  const groups: string[][] = [[]]

  for (const parameter of parameters) {
    if (!parameter.useInPath) {
      continue
    }

    if (parameter.folderBreak && groups[groups.length - 1].length > 0) {
      groups.push([])
    }

    const segmentPart = formatParameterForPath(parameter, values[parameter.key] ?? '', general)
    if (segmentPart.length > 0) {
      groups[groups.length - 1].push(segmentPart)
    }
  }

  const separator = general.separator ?? ''
  const segments = groups
    .map((group) => group.join(separator))
    .map((group) => group.trim())
    .filter((group) => group.length > 0)

  return segments.length > 0 ? segments : [DEFAULT_PROJECT_NAME]
}

export function buildProjectPathPreview(
  outputRoot: string,
  parameters: ProjectVariable[],
  values: Record<string, string>,
  general: ProjectGeneralSettings,
): string {
  const segments = buildProjectPathSegments(parameters, values, general)
  const relativePath = segments.join('/')

  if (!outputRoot) {
    return relativePath
  }

  const normalizedRoot = outputRoot.endsWith('/') ? outputRoot.slice(0, -1) : outputRoot
  return `${normalizedRoot}/${relativePath}`
}

export function getProjectNameFromSegments(segments: string[]): string {
  return segments[segments.length - 1] ?? DEFAULT_PROJECT_NAME
}

export function resolveProjectTemplateStructure(
  template: ProjectCreateRequest['template'],
  values: Record<string, string>,
  general: ProjectGeneralSettings,
  projectName: string,
): FolderNode[] {
  return resolveFolderNodes(template.folderStructure, values, general, projectName)
}

function resolveFolderNodes(
  nodes: FolderNode[],
  values: Record<string, string>,
  general: ProjectGeneralSettings,
  projectName: string,
): FolderNode[] {
  const resolvedNodes: FolderNode[] = []

  for (const node of nodes) {
    const resolvedName = resolveTemplateName(node.name, values, general, projectName)
    if (!resolvedName) {
      continue
    }

    resolvedNodes.push({
      name: resolvedName,
      children: resolveFolderNodes(node.children, values, general, projectName),
      isLocked: node.isLocked,
    })
  }

  return resolvedNodes
}

function resolveTemplateName(
  templateName: string,
  values: Record<string, string>,
  general: ProjectGeneralSettings,
  projectName: string,
): string {
  const trimmedTemplateName = templateName.trim()
  const autoTemplateName =
    general.autoRenameTemplateFiles &&
    (trimmedTemplateName.toLowerCase() === 'template' || trimmedTemplateName.toLowerCase() === '[template]')
      ? projectName
      : templateName

  const resolved = autoTemplateName.replace(/\[([^\]]+)\]/g, (_, token: string) => {
    if (token.toLowerCase() === 'template') {
      return projectName
    }

    const matchedKey = Object.keys(values).find((key) => key.toLowerCase() === token.toLowerCase())
    if (!matchedKey) {
      return ''
    }

    return prepareVariableValue(values[matchedKey] ?? '', general)
  })

  return general.strictNaming ? sanitizeStrictName(resolved) : resolved.trim()
}

export function recordProjectCreation(
  config: ProjectTemplatesData,
  request: ProjectCreateRequest,
  projectPath: string,
  projectName: string,
): ProjectTemplatesData {
  const normalized = normalizeProjectTemplatesData(config)
  const nextParameters = normalized.parameters.map((parameter) => {
    if (parameter.type !== 'number') {
      return parameter
    }

    const usedValue = parseInt(request.values[parameter.key] ?? '', 10)
    if (!Number.isFinite(usedValue)) {
      return parameter
    }

    return {
      ...parameter,
      nextValue: usedValue + 1,
    }
  })

  const nextHistories = { ...normalized.histories }
  for (const parameter of normalized.parameters) {
    if (!parameter.saveHistory) {
      continue
    }

    const rawValue = (request.values[parameter.key] ?? '').trim()
    if (!rawValue) {
      continue
    }

    const history = nextHistories[parameter.key] ?? []
    nextHistories[parameter.key] = [rawValue, ...history.filter((value) => value !== rawValue)].slice(0, MAX_HISTORY_ITEMS)
  }

  const createdAt = new Date().toISOString()
  const instance: ProjectInstance = {
    id: `${request.template.id}-${createdAt}`,
    templateId: request.template.id,
    name: projectName,
    values: { ...request.values },
    outputRoot: request.outputPath,
    projectPath,
    createdAt,
  }

  return {
    ...normalized,
    parameters: nextParameters,
    histories: nextHistories,
    instances: [instance, ...normalized.instances].slice(0, MAX_RECENT_PROJECTS),
    lastOutputPath: request.outputPath,
  }
}

function formatParameterForPath(
  parameter: ProjectVariable,
  value: string,
  general: ProjectGeneralSettings,
): string {
  const preparedValue = prepareVariableValue(value, general)
  if (preparedValue.length === 0) {
    return ''
  }

  const combined = `${parameter.prefix ?? ''}${preparedValue}${parameter.suffix ?? ''}`
  return general.strictNaming ? sanitizeStrictName(combined) : combined.trim()
}

function prepareVariableValue(value: string, general: ProjectGeneralSettings): string {
  const trimmed = value.trim()
  if (trimmed.length === 0) {
    return ''
  }

  return general.strictNaming ? sanitizeStrictName(trimmed) : trimmed
}

export function sanitizeStrictName(value: string): string {
  return value
    .replace(/[^\p{L}\p{N}_-]+/gu, '')
    .replace(/_{2,}/g, '_')
    .replace(/-{2,}/g, '-')
    .trim()
}

export function formatProjectDate(format: string, date = new Date()): string {
  const normalizedFormat = normalizeDateFormat(format)
  const year = date.getFullYear()
  const month = date.getMonth()
  const day = date.getDate()
  const weekday = date.getDay()
  const hours24 = date.getHours()
  const hours12 = hours24 % 12 || 12
  const minutes = date.getMinutes()
  const seconds = date.getSeconds()
  const milliseconds = date.getMilliseconds()

  const startOfYear = new Date(year, 0, 1)
  const dayOfYear = Math.floor((date.getTime() - startOfYear.getTime()) / 86400000) + 1

  const replacements: Record<string, string> = {
    '%a': WEEKDAY_SHORT[weekday],
    '%A': WEEKDAY_LONG[weekday],
    '%b': MONTH_SHORT[month],
    '%B': MONTH_LONG[month],
    '%d': String(day).padStart(2, '0'),
    '%e': String(day),
    '%F': String(milliseconds).padStart(3, '0'),
    '%H': String(hours24).padStart(2, '0'),
    '%I': String(hours12).padStart(2, '0'),
    '%j': String(dayOfYear).padStart(3, '0'),
    '%m': String(month + 1).padStart(2, '0'),
    '%M': String(minutes).padStart(2, '0'),
    '%p': hours24 >= 12 ? 'PM' : 'AM',
    '%S': String(seconds).padStart(2, '0'),
    '%w': String(weekday),
    '%y': String(year).slice(2),
    '%Y': String(year),
  }

  return Object.entries(replacements).reduce(
    (result, [token, replacement]) => result.replace(new RegExp(token, 'g'), replacement),
    normalizedFormat,
  )
}

function normalizeDateFormat(format: string): string {
  if (!format) {
    return '%Y%m%d'
  }

  switch (format) {
    case 'YYYYMMDD':
      return '%Y%m%d'
    case 'YYYY-MM-DD':
      return '%Y-%m-%d'
    case 'YYYYMM':
      return '%Y%m'
    case 'YYMMDD':
      return '%y%m%d'
    case 'MMDD':
      return '%m%d'
    default:
      return format
  }
}

function hasUnsafePathCharacters(value: string): boolean {
  return /[\\/:*?"<>|\u0000-\u001f]/u.test(value)
}

function hasReservedPathEnding(value: string): boolean {
  return /[. ]$/u.test(value)
}
