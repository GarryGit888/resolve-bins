import { ipcMain, app, dialog, shell, BrowserWindow } from 'electron'
import fs from 'fs/promises'
import fsSync from 'fs'
import os from 'os'
import path from 'path'
import { fileURLToPath } from 'url'
import { spawn } from 'child_process'
import {
  buildProjectPathSegments,
  getProjectNameFromSegments,
  normalizeProjectTemplatesData,
  resolveProjectTemplateStructure,
} from '../shared/project-panel.js'
import { normalizeMaterialTemplatesData, normalizeMaterialTimelinePlansData } from '../shared/material-planning.js'
import type {
  ApplyTimelinePlanRequest,
  AppDataImportResult,
  AppDataSnapshot,
  BinNode,
  CreateMaterialBinsRequest,
  FileOperationResult,
  FolderImportData,
  MaterialTemplatesData,
  MaterialTimelinePlansData,
  ProjectCreateRequest,
  ProjectGenerateResult,
  ProjectTemplatesData,
  ResolveStatus,
  ResolveTimelineInfo,
  TemplatesData,
} from '../shared/types.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

function logToFile(msg: string) {
  const logPath = path.join(app.getPath('userData'), 'debug.log')
  fsSync.appendFileSync(logPath, `[${new Date().toISOString()}] ${msg}\n`)
}

function getTemplatesPath(): string {
  const userData = app.getPath('userData')
  return path.join(userData, 'templates.json')
}

function getProjectsPath(): string {
  const userData = app.getPath('userData')
  return path.join(userData, 'projects.json')
}

function getMaterialTemplatesPath(): string {
  const userData = app.getPath('userData')
  return path.join(userData, 'material-templates.json')
}

function getMaterialTimelinePlansPath(): string {
  const userData = app.getPath('userData')
  return path.join(userData, 'material-timeline-plans.json')
}

function formatBackupTimestamp(date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`
}

async function loadTemplates(): Promise<TemplatesData> {
  const filePath = getTemplatesPath()
  try {
    const data = await fs.readFile(filePath, 'utf-8')
    return JSON.parse(data)
  } catch {
    return {}
  }
}

async function saveTemplates(data: TemplatesData): Promise<boolean> {
  const filePath = getTemplatesPath()
  await fs.mkdir(path.dirname(filePath), { recursive: true })
  await fs.writeFile(filePath, JSON.stringify(data, null, 2), 'utf-8')
  return true
}

async function loadMaterialTemplates(): Promise<MaterialTemplatesData> {
  const filePath = getMaterialTemplatesPath()
  try {
    const data = await fs.readFile(filePath, 'utf-8')
    return normalizeMaterialTemplatesData(JSON.parse(data))
  } catch {
    return {}
  }
}

async function saveMaterialTemplates(data: MaterialTemplatesData): Promise<boolean> {
  const filePath = getMaterialTemplatesPath()
  await fs.mkdir(path.dirname(filePath), { recursive: true })
  await fs.writeFile(filePath, JSON.stringify(normalizeMaterialTemplatesData(data), null, 2), 'utf-8')
  return true
}

async function loadMaterialTimelinePlans(): Promise<MaterialTimelinePlansData> {
  const filePath = getMaterialTimelinePlansPath()
  try {
    const data = await fs.readFile(filePath, 'utf-8')
    return normalizeMaterialTimelinePlansData(JSON.parse(data))
  } catch {
    return {}
  }
}

async function saveMaterialTimelinePlans(data: MaterialTimelinePlansData): Promise<boolean> {
  const filePath = getMaterialTimelinePlansPath()
  await fs.mkdir(path.dirname(filePath), { recursive: true })
  await fs.writeFile(filePath, JSON.stringify(normalizeMaterialTimelinePlansData(data), null, 2), 'utf-8')
  return true
}

async function loadProjectTemplates(): Promise<ProjectTemplatesData> {
  const filePath = getProjectsPath()
  try {
    const data = await fs.readFile(filePath, 'utf-8')
    return normalizeProjectTemplatesData(JSON.parse(data))
  } catch {
    return normalizeProjectTemplatesData({})
  }
}

async function saveProjectTemplates(data: ProjectTemplatesData): Promise<boolean> {
  const filePath = getProjectsPath()
  await fs.mkdir(path.dirname(filePath), { recursive: true })
  await fs.writeFile(filePath, JSON.stringify(normalizeProjectTemplatesData(data), null, 2), 'utf-8')
  return true
}

function normalizeBinNodes(value: unknown): BinNode[] {
  if (!Array.isArray(value)) {
    return []
  }

  return value.flatMap((node) => {
    if (!node || typeof node !== 'object') {
      return []
    }

    const record = node as Record<string, unknown>
    if (typeof record.name !== 'string') {
      return []
    }

    return [{
      name: record.name,
      children: normalizeBinNodes(record.children),
      ...(typeof record.color === 'string' ? { color: record.color } : {}),
    }]
  })
}

function normalizeTemplatesData(value: unknown): TemplatesData {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {}
  }

  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>)
      .filter(([name, nodes]) => name.trim() && Array.isArray(nodes))
      .map(([name, nodes]) => [name, normalizeBinNodes(nodes)]),
  )
}

function createAppDataSnapshot(
  templates: TemplatesData,
  materialTemplates: MaterialTemplatesData,
  materialTimelinePlans: MaterialTimelinePlansData,
  projects: ProjectTemplatesData,
): AppDataSnapshot {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    templates: normalizeTemplatesData(templates),
    materialTemplates: normalizeTemplatesData(materialTemplates),
    materialTimelinePlans: normalizeMaterialTimelinePlansData(materialTimelinePlans),
    projects: normalizeProjectTemplatesData(projects),
  }
}

async function loadAppDataSnapshot(): Promise<AppDataSnapshot> {
  return createAppDataSnapshot(
    await loadTemplates(),
    await loadMaterialTemplates(),
    await loadMaterialTimelinePlans(),
    await loadProjectTemplates(),
  )
}

function parseAppDataSnapshot(value: unknown): AppDataSnapshot {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Invalid Resolve Bins backup file')
  }

  const record = value as Record<string, unknown>
  if (record.version !== 1 || !record.templates || !record.materialTemplates || !record.projects) {
    throw new Error('This file is not a compatible Resolve Bins backup')
  }

  return createAppDataSnapshot(
    record.templates as TemplatesData,
    record.materialTemplates as MaterialTemplatesData,
    record.materialTimelinePlans as MaterialTimelinePlansData | undefined ?? {},
    record.projects as ProjectTemplatesData,
  )
}

async function writeAppDataBackup(snapshot?: AppDataSnapshot): Promise<FileOperationResult> {
  const backupDirectory = path.join(app.getPath('documents'), 'Resolve Bins Backups')
  const backupPath = path.join(backupDirectory, `resolve-bins-backup-${formatBackupTimestamp()}.json`)
  const data = snapshot ?? await loadAppDataSnapshot()
  await fs.mkdir(backupDirectory, { recursive: true })
  await fs.writeFile(backupPath, JSON.stringify(data, null, 2), 'utf-8')
  return { success: true, path: backupPath }
}

async function exportAppData(): Promise<FileOperationResult> {
  const result = await dialog.showSaveDialog({
    defaultPath: `resolve-bins-backup-${formatBackupTimestamp()}.json`,
    filters: [{ name: 'Resolve Bins Backup', extensions: ['json'] }],
  })

  if (result.canceled || !result.filePath) {
    return { success: false, error: 'Export canceled' }
  }

  await fs.writeFile(result.filePath, JSON.stringify(await loadAppDataSnapshot(), null, 2), 'utf-8')
  return { success: true, path: result.filePath }
}

async function importAppData(): Promise<AppDataImportResult> {
  const result = await dialog.showOpenDialog({
    properties: ['openFile'],
    filters: [{ name: 'Resolve Bins Backup', extensions: ['json'] }],
  })

  if (result.canceled || result.filePaths.length === 0) {
    return { success: false, error: 'Import canceled' }
  }

  const imported = parseAppDataSnapshot(JSON.parse(await fs.readFile(result.filePaths[0], 'utf-8')))
  const backup = await writeAppDataBackup()
  await Promise.all([
    saveTemplates(imported.templates),
    saveMaterialTemplates(imported.materialTemplates),
    saveMaterialTimelinePlans(imported.materialTimelinePlans ?? {}),
    saveProjectTemplates(imported.projects),
  ])

  return { success: true, data: imported, backupPath: backup.path }
}

async function generateProject(
  request: ProjectCreateRequest,
): Promise<ProjectGenerateResult> {
  try {
    const createdFolders: string[] = []
    const outputRoot = request.general.fixedOutputLocation && request.general.fixedOutputPath
      ? request.general.fixedOutputPath
      : request.outputPath

    if (!outputRoot) {
      return {
        success: false,
        error: 'Output path is required',
      }
    }

    const segments = buildProjectPathSegments(request.parameters, request.values, request.general)
    const projectName = getProjectNameFromSegments(segments)
    const projectPath = path.join(outputRoot, ...segments)

    if (request.general.preventOverwrite && fsSync.existsSync(projectPath)) {
      return {
        success: false,
        error: `Project folder already exists: ${projectPath}`,
      }
    }

    const resolvedFolderStructure = resolveProjectTemplateStructure(
      request.template,
      request.values,
      request.general,
      projectName,
    )

    async function createFolderStructure(nodes: typeof resolvedFolderStructure, currentPath: string) {
      for (const node of nodes) {
        const folderPath = path.join(currentPath, node.name)

        await fs.mkdir(folderPath, { recursive: true })
        createdFolders.push(folderPath)

        if (node.children && node.children.length > 0) {
          await createFolderStructure(node.children, folderPath)
        }
      }
    }

    await fs.mkdir(projectPath, { recursive: true })
    createdFolders.push(projectPath)

    await createFolderStructure(resolvedFolderStructure, projectPath)

    if (request.general.openFolderAfterCreate) {
      void shell.openPath(projectPath)
    }

    return {
      success: true,
      projectName,
      projectPath,
      outputPath: projectPath,
      createdFolders
    }
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : String(err)
    }
  }
}

function getPythonScriptPath(): string {
  if (app.isPackaged) {
    const packagedCandidates = [
      path.join(process.resourcesPath, 'python', 'create_bins.py'),
      path.join(process.resourcesPath, 'app.asar.unpacked', 'python', 'create_bins.py'),
    ]

    for (const candidate of packagedCandidates) {
      if (fsSync.existsSync(candidate)) {
        return candidate
      }
    }

    return packagedCandidates[0]
  }
  // In dev, go up from dist/main/main to project root
  return path.join(__dirname, '../../../python/create_bins.py')
}

function applyToResolve(templateName: string, bins: BinNode[]): Promise<{ success: boolean; error?: string }> {
  return new Promise((resolve) => {
    const scriptPath = getPythonScriptPath()
    const pythonPath = getPythonPath()
    const payload = JSON.stringify({ templateName, bins })

    logToFile(`[Apply] Applying template: ${templateName}`)
    logToFile(`[Apply] Python path: ${pythonPath}`)
    logToFile(`[Apply] Script path: ${scriptPath}`)

    const python = spawn(pythonPath, [scriptPath, '--create-bins'], {
      stdio: ['pipe', 'pipe', 'pipe'],
    })
    let settled = false

    let stdout = ''
    let stderr = ''
    const timer = setTimeout(() => {
      logToFile('[Apply] Python script timed out after 30s')
      python.kill()
      finish({ success: false, error: 'Python script timed out (30s)' })
    }, 30000)

    function finish(result: { success: boolean; error?: string }) {
      if (settled) {
        return
      }

      settled = true
      clearTimeout(timer)
      resolve(result)
    }

    python.stdout.on('data', (data) => {
      stdout += data.toString()
    })

    python.stderr.on('data', (data) => {
      stderr += data.toString()
    })

    python.stdin.write(payload)
    python.stdin.end()

    python.on('close', (code) => {
      if (code === 0) {
        finish({ success: true })
      } else {
        finish({ success: false, error: stderr || stdout || 'Unknown error' })
      }
    })

    python.on('error', (err) => {
      finish({ success: false, error: `Failed to launch Python: ${err.message}` })
    })
  })
}

function runResolveCommand<TPayload = unknown>(
  command: string,
  payload?: TPayload,
): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const scriptPath = getPythonScriptPath()
    const pythonPath = getPythonPath()
    const python = spawn(pythonPath, [scriptPath, command], {
      stdio: ['pipe', 'pipe', 'pipe'],
    })

    let stdout = ''
    let stderr = ''

    python.stdout.on('data', (data) => {
      stdout += data.toString()
    })

    python.stderr.on('data', (data) => {
      stderr += data.toString()
    })

    python.on('close', (code) => {
      resolve({ code: code ?? 1, stdout, stderr })
    })

    python.on('error', (err) => {
      reject(err)
    })

    if (payload !== undefined) {
      python.stdin.write(JSON.stringify(payload))
    }

    python.stdin.end()
  })
}

function getPythonPath(): string {
  // Try to find python3 in common locations
  const paths = [
    '/usr/local/bin/python3',
    '/usr/bin/python3',
    '/Library/Frameworks/Python.framework/Versions/3.14/bin/python3',
    '/Library/Frameworks/Python.framework/Versions/3.13/bin/python3',
    '/Library/Frameworks/Python.framework/Versions/3.12/bin/python3',
  ]

  for (const p of paths) {
    if (fsSync.existsSync(p)) {
      return p
    }
  }

  return 'python3' // fallback to PATH
}

function checkResolveStatus(): Promise<ResolveStatus> {
  return new Promise((resolve) => {
    const scriptPath = getPythonScriptPath()
    const pythonPath = getPythonPath()
    logToFile(`[Resolve Check] Starting...`)
    logToFile(`[Resolve Check] Python path: ${pythonPath}`)
    logToFile(`[Resolve Check] Script path: ${scriptPath}`)
    logToFile(`[Resolve Check] Script exists: ${fsSync.existsSync(scriptPath)}`)

    const python = spawn(pythonPath, [scriptPath, '--check-status'], {
      stdio: ['pipe', 'pipe', 'pipe'],
    })
    let settled = false

    let stdout = ''
    let stderr = ''
    const timer = setTimeout(() => {
      logToFile('[Resolve Check] Timed out after 10s')
      python.kill()
      finish({ connected: false, projectName: null, error: 'Status check timed out' })
    }, 10000)

    function finish(result: ResolveStatus) {
      if (settled) {
        return
      }

      settled = true
      clearTimeout(timer)
      resolve(result)
    }

    python.stdout.on('data', (data) => {
      stdout += data.toString()
    })

    python.stderr.on('data', (data) => {
      stderr += data.toString()
    })

    python.on('close', (code) => {
      logToFile(`[Resolve Check] Exit code: ${code}`)
      logToFile(`[Resolve Check] stdout: ${stdout}`)
      logToFile(`[Resolve Check] stderr: ${stderr}`)

      if (code === 0) {
        try {
          const result = JSON.parse(stdout)
          finish(result)
        } catch {
          finish({ connected: false, projectName: null, error: 'Invalid response from Python' })
        }
      } else {
        finish({ connected: false, projectName: null, error: stderr || 'DaVinci Resolve not detected' })
      }
    })

    python.on('error', (err) => {
      logToFile(`[Resolve Check] Spawn error: ${err.message}`)
      finish({ connected: false, projectName: null, error: 'Python 3 not found in PATH' })
    })
  })
}

async function createMaterialBins(request: CreateMaterialBinsRequest): Promise<{ success: boolean; error?: string }> {
  try {
    const result = await runResolveCommand('--create-material-bins', request)
    if (result.code === 0) {
      return { success: true }
    }

    return {
      success: false,
      error: result.stderr || result.stdout || 'Failed to create material bins',
    }
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : String(err),
    }
  }
}

async function getCurrentTimelineInfo(): Promise<ResolveTimelineInfo> {
  try {
    const result = await runResolveCommand('--get-current-timeline-info')
    const raw = result.stdout.trim()
    if (!raw) {
      return {
        connected: false,
        projectName: null,
        timelineName: null,
        startFrame: null,
        endFrame: null,
        frameRate: null,
        totalFrames: null,
        durationSeconds: null,
        error: result.stderr || 'Invalid timeline response',
      }
    }

    return JSON.parse(raw) as ResolveTimelineInfo
  } catch (err) {
    return {
      connected: false,
      projectName: null,
      timelineName: null,
      startFrame: null,
      endFrame: null,
      frameRate: null,
      totalFrames: null,
      durationSeconds: null,
      error: err instanceof Error ? err.message : String(err),
    }
  }
}

async function applyMaterialPlanMarkers(
  request: ApplyTimelinePlanRequest,
): Promise<{ success: boolean; error?: string }> {
  try {
    const result = await runResolveCommand('--apply-material-plan-markers', request)
    if (result.code === 0) {
      return { success: true }
    }

    return {
      success: false,
      error: result.stderr || result.stdout || 'Failed to apply material plan markers',
    }
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : String(err),
    }
  }
}

async function readFolderStructure(folderPath: string): Promise<BinNode[]> {
  const result: BinNode[] = []

  async function scanDir(dirPath: string): Promise<BinNode[]> {
    const entries = await fs.readdir(dirPath, { withFileTypes: true })
    const nodes: BinNode[] = []

    for (const entry of entries) {
      if (entry.isDirectory() && !entry.name.startsWith('.')) {
        const node: BinNode = {
          name: entry.name,
          children: await scanDir(path.join(dirPath, entry.name))
        }
        nodes.push(node)
      }
    }

    return nodes
  }

  try {
    const stat = await fs.stat(folderPath)
    if (stat.isDirectory()) {
      const topLevelEntries = await fs.readdir(folderPath, { withFileTypes: true })

      for (const entry of topLevelEntries) {
        if (entry.isDirectory() && !entry.name.startsWith('.')) {
          const node: BinNode = {
            name: entry.name,
            children: await scanDir(path.join(folderPath, entry.name))
          }
          result.push(node)
        }
      }
    }
  } catch (err) {
    console.error('Failed to read folder structure:', err)
  }

  return result
}

async function selectFoldersForImport(): Promise<FolderImportData[]> {
  const result = await dialog.showOpenDialog({
    properties: ['openDirectory', 'multiSelections'],
  })

  if (result.canceled || result.filePaths.length === 0) {
    return []
  }

  return await Promise.all(result.filePaths.map(async (folderPath) => ({
    name: path.basename(folderPath),
    bins: await readFolderStructure(folderPath),
  })))
}

async function importProjectConfig(): Promise<ProjectTemplatesData | null> {
  const result = await dialog.showOpenDialog({
    properties: ['openFile'],
    filters: [{ name: 'JSON', extensions: ['json'] }],
  })

  if (result.canceled || result.filePaths.length === 0) {
    return null
  }

  const filePath = result.filePaths[0]
  const data = await fs.readFile(filePath, 'utf-8')
  return normalizeProjectTemplatesData(JSON.parse(data))
}

async function exportProjectConfig(data: ProjectTemplatesData): Promise<FileOperationResult> {
  const result = await dialog.showSaveDialog({
    defaultPath: 'resolve-bins-project-panel.json',
    filters: [{ name: 'JSON', extensions: ['json'] }],
  })

  if (result.canceled || !result.filePath) {
    return { success: false, error: 'Export canceled' }
  }

  await fs.writeFile(result.filePath, JSON.stringify(normalizeProjectTemplatesData(data), null, 2), 'utf-8')

  return {
    success: true,
    path: result.filePath,
  }
}

export function setupIPC() {
  logToFile('[IPC] Setting up IPC handlers...')

  ipcMain.handle('templates:load', async () => {
    return await loadTemplates()
  })

  ipcMain.handle('window:set-always-on-top', (event, enabled: boolean) => {
    const window = BrowserWindow.fromWebContents(event.sender)
    if (!window || window.isDestroyed()) {
      return false
    }

    window.setAlwaysOnTop(Boolean(enabled))
    return window.isAlwaysOnTop()
  })

  ipcMain.handle('templates:save', async (_, data: TemplatesData) => {
    return await saveTemplates(data)
  })

  ipcMain.handle('material-templates:load', async () => {
    return await loadMaterialTemplates()
  })

  ipcMain.handle('material-templates:save', async (_, data: MaterialTemplatesData) => {
    return await saveMaterialTemplates(data)
  })

  ipcMain.handle('material-timeline-plans:load', async () => {
    return await loadMaterialTimelinePlans()
  })

  ipcMain.handle('material-timeline-plans:save', async (_, data: MaterialTimelinePlansData) => {
    return await saveMaterialTimelinePlans(data)
  })

  ipcMain.handle('resolve:apply', async (_, templateName: string, bins: BinNode[]) => {
    return await applyToResolve(templateName, bins)
  })

  ipcMain.handle('resolve:check-status', async () => {
    return await checkResolveStatus()
  })

  ipcMain.handle('resolve:create-material-bins', async (_, request: CreateMaterialBinsRequest) => {
    return await createMaterialBins(request)
  })

  ipcMain.handle('resolve:get-current-timeline-info', async () => {
    return await getCurrentTimelineInfo()
  })

  ipcMain.handle('resolve:apply-material-plan-markers', async (_, request: ApplyTimelinePlanRequest) => {
    return await applyMaterialPlanMarkers(request)
  })

  ipcMain.handle('fs:read-folder', async (_, folderPath: string) => {
    return await readFolderStructure(folderPath)
  })

  ipcMain.handle('fs:select-folders', async () => {
    return await selectFoldersForImport()
  })

  ipcMain.handle('projects:load', async () => {
    return await loadProjectTemplates()
  })

  ipcMain.handle('projects:save', async (_, data: ProjectTemplatesData) => {
    return await saveProjectTemplates(data)
  })

  ipcMain.handle('projects:generate', async (_, request: ProjectCreateRequest) => {
    return await generateProject(request)
  })

  ipcMain.handle('projects:select-folder', async () => {
    const result = await dialog.showOpenDialog({
      properties: ['openDirectory', 'createDirectory']
    })
    if (result.canceled || result.filePaths.length === 0) {
      return null
    }
    return result.filePaths[0]
  })

  ipcMain.handle('projects:import-config', async () => {
    return await importProjectConfig()
  })

  ipcMain.handle('projects:export-config', async (_, data: ProjectTemplatesData) => {
    return await exportProjectConfig(data)
  })

  ipcMain.handle('app-data:create-backup', async () => {
    return await writeAppDataBackup()
  })

  ipcMain.handle('app-data:export', async () => {
    return await exportAppData()
  })

  ipcMain.handle('app-data:import', async () => {
    return await importAppData()
  })

  ipcMain.handle('projects:get-current-user', async () => {
    return os.userInfo().username
  })
}
