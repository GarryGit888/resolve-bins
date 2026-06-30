export interface BinNode {
  name: string
  children: BinNode[]
  color?: string
}

export interface Template {
  id: string
  name: string
  bins: BinNode[]
}

export interface TemplatesData {
  [key: string]: BinNode[]
}

export interface ResolveStatus {
  connected: boolean
  projectName: string | null
  error: string | null
}

// ==================== Project Types ====================

export interface FolderNode {
  name: string
  children: FolderNode[]
  isLocked?: boolean
}

export type ProjectVariableType = 'text' | 'date' | 'number' | 'select' | 'user'

export interface ProjectVariable {
  id: string
  key: string
  label: string
  type: ProjectVariableType
  defaultValue: string
  saveHistory: boolean
  folderBreak: boolean
  useInPath: boolean
  locked: boolean
  required: boolean
  prefix: string
  suffix: string
  nextValue?: number
}

export interface ProjectGeneralSettings {
  fixedOutputLocation: boolean
  fixedOutputPath: string
  openFolderAfterCreate: boolean
  strictNaming: boolean
  preventOverwrite: boolean
  autoRenameTemplateFiles: boolean
  dateFormat: string
  separator: string
}

export interface ProjectInstance {
  id: string
  templateId: string
  name: string
  values: Record<string, string>
  outputRoot: string
  projectPath: string
  createdAt: string
}

export interface ProjectTemplatesData {
  instances: ProjectInstance[]
  parameters: ProjectVariable[]
  general: ProjectGeneralSettings
  histories: Record<string, string[]>
  lastOutputPath?: string
  lastResolveTemplateName?: string
}

export interface ProjectCreateRequest {
  template: {
    id: string
    name: string
    folderStructure: FolderNode[]
  }
  parameters: ProjectVariable[]
  values: Record<string, string>
  outputPath: string
  general: ProjectGeneralSettings
}

export interface FileOperationResult {
  success: boolean
  path?: string
  error?: string
}

export interface ProjectGenerateResult {
  success: boolean
  projectName?: string
  projectPath?: string
  outputPath?: string
  error?: string
  createdFolders?: string[]
}

export interface IPCChannels {
  'templates:load': () => Promise<TemplatesData>
  'templates:save': (data: TemplatesData) => Promise<boolean>
  'resolve:apply': (templateName: string, bins: BinNode[]) => Promise<{ success: boolean; error?: string }>
  'resolve:check-status': () => Promise<ResolveStatus>
  'projects:load': () => Promise<ProjectTemplatesData>
  'projects:save': (data: ProjectTemplatesData) => Promise<boolean>
  'projects:generate': (request: ProjectCreateRequest) => Promise<ProjectGenerateResult>
  'projects:select-folder': () => Promise<string | null>
  'projects:import-config': () => Promise<ProjectTemplatesData | null>
  'projects:export-config': (data: ProjectTemplatesData) => Promise<FileOperationResult>
  'projects:get-current-user': () => Promise<string>
}
