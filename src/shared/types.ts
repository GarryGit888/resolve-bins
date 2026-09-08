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

export interface FolderImportData {
  name: string
  bins: BinNode[]
}

export type ThemeAccent = 'orange' | 'purple' | 'blue' | 'green'

export interface ResolveStatus {
  connected: boolean
  projectName: string | null
  error: string | null
}

export interface MaterialTemplateNode {
  name: string
  children: MaterialTemplateNode[]
  color?: string
}

export interface MaterialTemplatesData {
  [key: string]: MaterialTemplateNode[]
}

export type MaterialPlanLevelMode = 'root' | 'level' | 'leaf'

export interface MaterialPlanSegment {
  id: string
  name: string
  color: string
  ratio: number
  sourcePath: string[]
}

export interface MaterialTimelinePlan {
  id: string
  name: string
  templateName: string
  segments: MaterialPlanSegment[]
  createdAt: string
  updatedAt: string
}

export interface MaterialTimelinePlansData {
  [templateName: string]: MaterialTimelinePlan[]
}

export interface ResolveTimelineInfo {
  connected: boolean
  projectName: string | null
  timelineName: string | null
  startFrame: number | null
  endFrame: number | null
  frameRate: number | null
  totalFrames: number | null
  durationSeconds: number | null
  error: string | null
}

export interface CreateMaterialBinsRequest {
  templateName: string
  parentBinName: string
  nodes: MaterialTemplateNode[]
}

export interface ApplyTimelinePlanRequest {
  templateName: string
  levelMode: MaterialPlanLevelMode
  level?: number
  segments: MaterialPlanSegment[]
  overwriteExisting: boolean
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

export interface AppDataSnapshot {
  version: 1
  exportedAt: string
  templates: TemplatesData
  materialTemplates: MaterialTemplatesData
  materialTimelinePlans?: MaterialTimelinePlansData
  projects: ProjectTemplatesData
}

export interface AppDataImportResult extends FileOperationResult {
  data?: AppDataSnapshot
  backupPath?: string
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
  'material-templates:load': () => Promise<MaterialTemplatesData>
  'material-templates:save': (data: MaterialTemplatesData) => Promise<boolean>
  'material-timeline-plans:load': () => Promise<MaterialTimelinePlansData>
  'material-timeline-plans:save': (data: MaterialTimelinePlansData) => Promise<boolean>
  'fs:select-folders': () => Promise<FolderImportData[]>
  'resolve:apply': (templateName: string, bins: BinNode[]) => Promise<{ success: boolean; error?: string }>
  'resolve:check-status': () => Promise<ResolveStatus>
  'resolve:create-material-bins': (request: CreateMaterialBinsRequest) => Promise<{ success: boolean; error?: string }>
  'resolve:get-current-timeline-info': () => Promise<ResolveTimelineInfo>
  'resolve:apply-material-plan-markers': (request: ApplyTimelinePlanRequest) => Promise<{ success: boolean; error?: string }>
  'projects:load': () => Promise<ProjectTemplatesData>
  'projects:save': (data: ProjectTemplatesData) => Promise<boolean>
  'projects:generate': (request: ProjectCreateRequest) => Promise<ProjectGenerateResult>
  'projects:select-folder': () => Promise<string | null>
  'projects:import-config': () => Promise<ProjectTemplatesData | null>
  'projects:export-config': (data: ProjectTemplatesData) => Promise<FileOperationResult>
  'projects:get-current-user': () => Promise<string>
  'app-data:create-backup': () => Promise<FileOperationResult>
  'app-data:export': () => Promise<FileOperationResult>
  'app-data:import': () => Promise<AppDataImportResult>
}
