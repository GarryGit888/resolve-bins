import type {
  MaterialPlanLevelMode,
  MaterialPlanSegment,
  MaterialTemplateNode,
  MaterialTimelinePlan,
  MaterialTimelinePlansData,
} from './types.js'

export const RESOLVE_MARKER_PALETTE = [
  { name: 'Blue', hex: '#3B82F6' },
  { name: 'Cyan', hex: '#06B6D4' },
  { name: 'Green', hex: '#22C55E' },
  { name: 'Yellow', hex: '#EAB308' },
  { name: 'Red', hex: '#EF4444' },
  { name: 'Pink', hex: '#EC4899' },
  { name: 'Purple', hex: '#8B5CF6' },
  { name: 'Fuchsia', hex: '#D946EF' },
] as const

const RESOLVE_MARKER_NAME_SET = new Set(RESOLVE_MARKER_PALETTE.map((item) => item.name.toLowerCase()))

export interface MaterialSegmentSource {
  id: string
  name: string
  color: string
  sourcePath: string[]
  depth: number
}

export interface MaterialPlanFrameSegment extends MaterialPlanSegment {
  startFrame: number
  durationFrames: number
}

export function cloneMaterialNodes(nodes: MaterialTemplateNode[]): MaterialTemplateNode[] {
  return JSON.parse(JSON.stringify(nodes))
}

export function normalizeMaterialTemplatesData(
  data: Partial<Record<string, MaterialTemplateNode[]>> | null | undefined,
): Record<string, MaterialTemplateNode[]> {
  if (!data || typeof data !== 'object') {
    return {}
  }

  return Object.fromEntries(
    Object.entries(data).map(([key, nodes]) => [key, normalizeMaterialNodes(nodes)]),
  )
}

export function normalizeMaterialTimelinePlansData(
  data: Partial<Record<string, MaterialTimelinePlan[]>> | null | undefined,
): MaterialTimelinePlansData {
  if (!data || typeof data !== 'object') {
    return {}
  }

  return Object.fromEntries(
    Object.entries(data).map(([templateName, plans]) => [
      templateName,
      Array.isArray(plans)
        ? plans.flatMap((plan) => normalizeMaterialTimelinePlan(plan, templateName) ? [normalizeMaterialTimelinePlan(plan, templateName)!] : [])
        : [],
    ]),
  )
}

export function normalizeMaterialTimelinePlan(
  plan: Partial<MaterialTimelinePlan> | null | undefined,
  templateName: string,
): MaterialTimelinePlan | null {
  if (!plan || typeof plan !== 'object' || typeof plan.name !== 'string' || !plan.name.trim()) {
    return null
  }

  const now = new Date().toISOString()
  const segments = Array.isArray(plan.segments)
    ? plan.segments.flatMap((segment, index) => normalizeMaterialPlanSegment(segment, index) ? [normalizeMaterialPlanSegment(segment, index)!] : [])
    : []

  return {
    id: typeof plan.id === 'string' && plan.id ? plan.id : `plan-${Date.now()}`,
    name: plan.name.trim(),
    templateName,
    segments: normalizeSegmentRatios(segments),
    createdAt: typeof plan.createdAt === 'string' ? plan.createdAt : now,
    updatedAt: typeof plan.updatedAt === 'string' ? plan.updatedAt : now,
  }
}

export function normalizeMaterialNodes(nodes: MaterialTemplateNode[] | undefined): MaterialTemplateNode[] {
  if (!Array.isArray(nodes)) {
    return []
  }

  return nodes.map((node) => ({
    name: node.name ?? 'Untitled',
    color: typeof node.color === 'string' ? node.color : undefined,
    children: normalizeMaterialNodes(node.children),
  }))
}

export function extractMaterialSegments(
  nodes: MaterialTemplateNode[],
  mode: MaterialPlanLevelMode,
  level?: number,
): MaterialSegmentSource[] {
  const normalizedLevel = typeof level === 'number' && Number.isInteger(level) && level >= 0
    ? level
    : 0
  const results: MaterialSegmentSource[] = []

  function visit(currentNodes: MaterialTemplateNode[], path: string[], depth: number) {
    currentNodes.forEach((node, index) => {
      const nextPath = [...path, node.name]
      const hasChildren = node.children.length > 0
      const color = normalizeResolveMarkerColor(node.color, results.length)
      const item: MaterialSegmentSource = {
        id: buildSegmentId(nextPath, index),
        name: node.name,
        color,
        sourcePath: nextPath,
        depth,
      }

      if (mode === 'root' && depth === 0) {
        results.push(item)
      } else if (mode === 'level' && depth === normalizedLevel) {
        results.push(item)
      } else if (mode === 'leaf' && !hasChildren) {
        results.push(item)
      }

      if (hasChildren) {
        visit(node.children, nextPath, depth + 1)
      }
    })
  }

  visit(nodes, [], 0)
  return results
}

export function createDefaultMaterialPlanSegments(sources: MaterialSegmentSource[]): MaterialPlanSegment[] {
  if (sources.length === 0) {
    return []
  }

  const evenRatio = 1 / sources.length
  return sources.map((source, index) => ({
    id: source.id || `segment-${index + 1}`,
    name: source.name,
    color: normalizeResolveMarkerColor(source.color, index),
    ratio: evenRatio,
    sourcePath: source.sourcePath,
  }))
}

export function reconcileMaterialPlanSegments(
  sources: MaterialSegmentSource[],
  previousSegments: MaterialPlanSegment[] | undefined,
): MaterialPlanSegment[] {
  if (sources.length === 0) {
    return []
  }

  const previousMap = new Map(previousSegments?.map((segment) => [segment.id, segment]) ?? [])
  const nextSegments = sources.map((source, index) => {
    const previous = previousMap.get(source.id)
    return {
      id: source.id,
      name: source.name,
      color: normalizeResolveMarkerColor(previous?.color ?? source.color, index),
      ratio: previous?.ratio ?? 0,
      sourcePath: source.sourcePath,
    }
  })

  const hasPrevious = nextSegments.some((segment) => segment.ratio > 0)
  if (!hasPrevious) {
    return createDefaultMaterialPlanSegments(sources)
  }

  return normalizeSegmentRatios(nextSegments)
}

export function normalizeSegmentRatios(segments: MaterialPlanSegment[]): MaterialPlanSegment[] {
  if (segments.length === 0) {
    return []
  }

  const safeRatios = segments.map((segment) => Math.max(0, Number.isFinite(segment.ratio) ? segment.ratio : 0))
  const total = safeRatios.reduce((sum, value) => sum + value, 0)

  if (total <= 0) {
    return createDefaultMaterialPlanSegments(
      segments.map((segment, index) => ({
        id: segment.id,
        name: segment.name,
        color: normalizeResolveMarkerColor(segment.color, index),
        sourcePath: segment.sourcePath,
        depth: segment.sourcePath.length - 1,
      })),
    )
  }

  return segments.map((segment, index) => ({
    ...segment,
    ratio: safeRatios[index] / total,
  }))
}

export function insertMaterialPlanSegment(
  segments: MaterialPlanSegment[],
  segment: MaterialPlanSegment,
  insertionIndex: number,
): MaterialPlanSegment[] {
  const normalized = normalizeSegmentRatios(segments)
  const index = clamp(Math.round(insertionIndex), 0, normalized.length)

  if (normalized.length === 0) {
    return [{ ...segment, ratio: 1 }]
  }

  const insertedRatio = Math.min(0.2, 1 / (normalized.length + 1))
  const scaled = normalized.map((item) => ({ ...item, ratio: item.ratio * (1 - insertedRatio) }))
  scaled.splice(index, 0, { ...segment, ratio: insertedRatio })
  return normalizeSegmentRatios(scaled)
}

export function resizeAdjacentSegments(
  segments: MaterialPlanSegment[],
  leftIndex: number,
  nextLeftRatio: number,
): MaterialPlanSegment[] {
  if (leftIndex < 0 || leftIndex >= segments.length - 1) {
    return normalizeSegmentRatios(segments)
  }

  const normalized = normalizeSegmentRatios(segments)
  const left = normalized[leftIndex]
  const right = normalized[leftIndex + 1]
  const pairTotal = left.ratio + right.ratio
  const minSegmentRatio = Math.min(0.08, pairTotal / 2)
  const clampedLeft = clamp(nextLeftRatio, minSegmentRatio, Math.max(minSegmentRatio, pairTotal - minSegmentRatio))
  const clampedRight = pairTotal - clampedLeft

  return normalized.map((segment, index) => {
    if (index === leftIndex) {
      return { ...segment, ratio: clampedLeft }
    }

    if (index === leftIndex + 1) {
      return { ...segment, ratio: clampedRight }
    }

    return segment
  })
}

export function allocateSegmentFrames(
  segments: MaterialPlanSegment[],
  startFrame: number,
  totalFrames: number,
): MaterialPlanFrameSegment[] {
  if (segments.length === 0 || totalFrames <= 0) {
    return []
  }

  const normalized = normalizeSegmentRatios(segments)
  let cursor = startFrame
  let remainingFrames = totalFrames

  return normalized.map((segment, index) => {
    const isLast = index === normalized.length - 1
    const durationFrames = isLast
      ? remainingFrames
      : Math.max(1, Math.floor(totalFrames * segment.ratio))

    const boundedDuration = isLast ? durationFrames : Math.min(durationFrames, remainingFrames - (normalized.length - index - 1))
    const next: MaterialPlanFrameSegment = {
      ...segment,
      startFrame: cursor,
      durationFrames: Math.max(1, boundedDuration),
    }

    cursor += next.durationFrames
    remainingFrames -= next.durationFrames
    return next
  })
}

export function formatDurationSeconds(durationSeconds: number | null | undefined): string {
  if (durationSeconds === null || durationSeconds === undefined || !Number.isFinite(durationSeconds)) {
    return '--'
  }

  const totalSeconds = Math.max(0, Math.round(durationSeconds))
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${minutes}:${String(seconds).padStart(2, '0')}`
}

export function getResolveMarkerColorHex(color: string | null | undefined): string {
  const normalized = (color ?? '').trim().toLowerCase()
  const matched = RESOLVE_MARKER_PALETTE.find((item) => item.name.toLowerCase() == normalized)
  if (matched) {
    return matched.hex
  }

  return RESOLVE_MARKER_PALETTE[0].hex
}

export function normalizeResolveMarkerColor(color: string | null | undefined, fallbackIndex = 0): string {
  const normalized = (color ?? '').trim()
  if (RESOLVE_MARKER_NAME_SET.has(normalized.toLowerCase())) {
    return RESOLVE_MARKER_PALETTE.find((item) => item.name.toLowerCase() === normalized.toLowerCase())?.name
      ?? RESOLVE_MARKER_PALETTE[fallbackIndex % RESOLVE_MARKER_PALETTE.length].name
  }

  if (normalized.startsWith('#')) {
    const matched = RESOLVE_MARKER_PALETTE.find((item) => item.hex.toLowerCase() === normalized.toLowerCase())
    if (matched) {
      return matched.name
    }
  }

  return RESOLVE_MARKER_PALETTE[fallbackIndex % RESOLVE_MARKER_PALETTE.length].name
}

function buildSegmentId(path: string[], index: number): string {
  return `${path.join('>')}::${index}`
}

function normalizeMaterialPlanSegment(segment: Partial<MaterialPlanSegment> | null | undefined, index: number): MaterialPlanSegment | null {
  if (!segment || typeof segment !== 'object' || typeof segment.name !== 'string' || !segment.name.trim()) {
    return null
  }

  const sourcePath = Array.isArray(segment.sourcePath)
    ? segment.sourcePath.filter((part): part is string => typeof part === 'string')
    : [segment.name]

  return {
    id: typeof segment.id === 'string' && segment.id ? segment.id : `segment-${index + 1}`,
    name: segment.name.trim(),
    color: normalizeResolveMarkerColor(segment.color, index),
    ratio: typeof segment.ratio === 'number' && Number.isFinite(segment.ratio)
      ? Math.max(0, segment.ratio)
      : 0,
    sourcePath,
  }
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}
