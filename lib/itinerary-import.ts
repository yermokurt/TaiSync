import type { ImportedActivity } from '@/lib/stores/useItineraryStore'
import type { WorkBook } from 'xlsx'

export type ImportWarning = 'Missing or invalid start time' | 'Missing activity title' | 'Unknown category' | 'Duration could not be read' | 'Possible duplicate'

export interface ItineraryImportRow {
  id: string
  title: string
  startTime: string | null
  endTime: string | null
  durationMinutes: number | null
  locationName: string | null
  category: string
  description: string | null
  estimatedFareNtd: number | null
  warnings: ImportWarning[]
  included: boolean
}

export interface ParsedItineraryImport {
  worksheetName: string
  detectedDate: string | null
  headerRow: number
  rows: ItineraryImportRow[]
  dateWarning?: string
  error?: string
}

export interface ItinerarySheetMetadata {
  name: string
  isItinerary: boolean
  recognizedHeaderCount: number
  activityCount: number
}

/** Kept only in memory during the import flow. Never place this in persisted state. */
export interface ItineraryWorkbook {
  fileName: string
  workbook: WorkBook
  sheets: ItinerarySheetMetadata[]
}

const makeId = () => crypto.randomUUID()
const normalize = (value: unknown) => String(value ?? '').trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
const aliases: Record<string, string[]> = {
  start: ['start time', 'travel start time'], end: ['end time', 'travel end time'], duration: ['duration', 'est travel time', 'est travel time hrs'],
  title: ['activity', 'title'], location: ['location', 'place'], category: ['category'], notes: ['notes', 'note'], fareNtd: ['fare ntd', 'ntd fare'], farePhp: ['fare php', 'php fare'], rateNtd: ['rate ntd', 'ntd rate'], ratePhp: ['rate php', 'php rate'],
}

function columnMap(row: unknown[]): Record<string, number> {
  const map: Record<string, number> = {}
  Object.entries(aliases).forEach(([name, names]) => {
    const index = row.findIndex((cell) => names.includes(normalize(cell)))
    if (index >= 0) map[name] = index
  })
  return map
}

function findHeaderRow(matrix: unknown[][]) {
  return matrix.findIndex((row) => {
    const columns = columnMap(row)
    return columns.title !== undefined && Object.keys(columns).length >= 2
  })
}

function inspectSheet(workbook: WorkBook, name: string): ItinerarySheetMetadata {
  const XLSX = requireXlsx()
  const sheet = workbook.Sheets[name]
  if (!sheet) return { name, isItinerary: false, recognizedHeaderCount: 0, activityCount: 0 }
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: true, defval: '' })
  const headerRow = findHeaderRow(matrix)
  if (headerRow < 0) return { name, isItinerary: false, recognizedHeaderCount: 0, activityCount: 0 }
  const columns = columnMap(matrix[headerRow])
  const titleColumn = columns.title
  const activityCount = matrix.slice(headerRow + 1).filter((row) => String(row[titleColumn] ?? '').trim()).length
  return { name, isItinerary: true, recognizedHeaderCount: Object.keys(columns).length, activityCount }
}

// `xlsx` is bundled and dynamically loaded in the browser. This helper keeps
// metadata inspection and selected-sheet parsing on the same local module.
let xlsxModule: typeof import('xlsx') | null = null
function requireXlsx() {
  if (!xlsxModule) throw new Error('Workbook parser has not been loaded.')
  return xlsxModule
}

function formatExcelFraction(value: number): string {
  const fraction = ((value % 1) + 1) % 1
  const totalMinutes = Math.round(fraction * 24 * 60) % (24 * 60)
  return `${String(Math.floor(totalMinutes / 60)).padStart(2, '0')}:${String(totalMinutes % 60).padStart(2, '0')}`
}

export function parseTime(value: unknown): string | null {
  if (typeof value === 'number' && Number.isFinite(value)) return formatExcelFraction(value)
  if (value instanceof Date && !Number.isNaN(value.getTime())) return `${String(value.getHours()).padStart(2, '0')}:${String(value.getMinutes()).padStart(2, '0')}`
  const text = String(value ?? '').trim()
  if (/^[+-]?\d+\.\d+$/.test(text)) return formatExcelFraction(Number(text))
  const match = text.match(/^(\d{1,2})(?::(\d{2})(?::(\d{2}))?)?\s*(am|pm)?$/i)
  if (!match) return null
  let hours = Number(match[1]); let minutes = Number(match[2] ?? 0); const seconds = Number(match[3] ?? 0); const suffix = match[4]?.toLowerCase()
  if (minutes > 59 || seconds > 59 || hours > 23 || (suffix && (hours < 1 || hours > 12))) return null
  if (suffix) { if (hours === 12) hours = 0; if (suffix === 'pm') hours += 12 }
  if (seconds >= 30) { minutes += 1; if (minutes === 60) { minutes = 0; hours = (hours + 1) % 24 } }
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`
}

/**
 * SheetJS can expose an Excel TIME cell as a numeric serial, a Date, or a
 * display string depending on the workbook and parser options. Keep both the
 * raw cell value and its formatted display text so valid times are never lost.
 */
export function normalizeExcelTime(rawValue: unknown, formattedValue?: unknown): string | null {
  if (typeof rawValue === 'number' && Number.isFinite(rawValue)) return formatExcelFraction(rawValue)
  if (rawValue instanceof Date && !Number.isNaN(rawValue.getTime())) return parseTime(rawValue)
  return parseTime(formattedValue) ?? parseTime(rawValue)
}

export function parseDuration(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) return value <= 1 ? Math.round(value * 24 * 60) : Math.round(value * 60)
  const text = String(value ?? '').toLowerCase().trim()
  const hours = text.match(/(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hour|hours)\b/)
  const minutes = text.match(/(\d+(?:\.\d+)?)\s*(?:m|min|mins|minute|minutes)\b/)
  if (!hours && !minutes) return null
  return Math.round((hours ? Number(hours[1]) * 60 : 0) + (minutes ? Number(minutes[1]) : 0))
}

export function normalizeCategory(value: unknown) {
  const source = String(value ?? '').trim(); const key = normalize(source)
  const map: Record<string, string> = { arrival: 'arrival', 'travel time': 'transport', transport: 'transport', dining: 'dining', eating: 'dining', coffee: 'cafe', 'sight seeing': 'sightseeing', sightseeing: 'sightseeing', 'free time': 'free_time' }
  return { category: map[key] ?? 'other', isKnown: !source || Boolean(map[key]) }
}

function parseTaiwanDate(value: unknown): string | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return toTripDate(value.getFullYear(), value.getMonth() + 1, value.getDate())
  const text = String(value ?? '').trim()
  const match = text.match(/(?:nov(?:ember)?\s+(2[1-6])(?:,?\s*2026)?|2026[-/]11[-/](2[1-6])|11[-/](2[1-6])(?:[-/]2026)?)/i)
  if (!match) return null
  const day = Number(match[1] ?? match[2] ?? match[3]); return `2026-11-${String(day).padStart(2, '0')}`
}

function toTripDate(year: number, month: number, day: number) {
  return year === 2026 && month === 11 && day >= 21 && day <= 26 ? `2026-11-${String(day).padStart(2, '0')}` : null
}

function fare(value: unknown) { const result = Number(String(value ?? '').replace(/[^0-9.-]/g, '')); return Number.isFinite(result) && result >= 0 ? result : null }

export async function readItineraryWorkbook(file: File): Promise<ItineraryWorkbook | { error: string }> {
  if (!/\.(xlsx|xls)$/i.test(file.name)) return { error: 'Choose an Excel .xlsx or .xls itinerary file.' }
  try {
    xlsxModule = await import('xlsx')
    // Keep Excel time serials numeric. `cellDates: true` turns time-only cells
    // into Date values, which can be timezone-sensitive in some workbooks.
    const workbook = xlsxModule.read(await file.arrayBuffer(), { type: 'array', cellDates: false })
    const sheets = workbook.SheetNames.filter((name, index) => workbook.Workbook?.Sheets?.[index]?.Hidden !== 1 && workbook.Workbook?.Sheets?.[index]?.Hidden !== 2)
      .map((name) => inspectSheet(workbook, name))
    if (!sheets.length) return { error: 'No readable sheets were found in this workbook.' }
    return { fileName: file.name, workbook, sheets }
  } catch {
    return { error: "We couldn't read this spreadsheet. Try saving it as an Excel workbook." }
  }
}

export function parseItineraryWorksheet(source: ItineraryWorkbook, worksheetName: string): ParsedItineraryImport {
  const sheet = source.workbook.Sheets[worksheetName]
  if (!sheet) return { worksheetName, detectedDate: null, headerRow: -1, rows: [], error: "We couldn't read the selected worksheet." }
  const XLSX = requireXlsx()
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: true, defval: '' })
  const formattedMatrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: false, defval: '' })
  const headerRow = findHeaderRow(matrix)
  const sheetNameDate = parseTaiwanDate(worksheetName)
  if (headerRow < 0) return { worksheetName, detectedDate: sheetNameDate, headerRow, rows: [], error: "This sheet doesn't appear to contain a TaiSync itinerary." }
  const columns = columnMap(matrix[headerRow])
  const contentDate = matrix.slice(0, headerRow + 1).flatMap((row) => row).map(parseTaiwanDate).find(Boolean) ?? null
  const detectedDate = contentDate ?? sheetNameDate
  const dateWarning = contentDate && sheetNameDate && contentDate !== sheetNameDate ? 'Sheet name and itinerary date do not match. Choose the destination trip day before importing.' : undefined
  const rows = matrix.slice(headerRow + 1).map((sourceRow, rowIndex): ItineraryImportRow | null => {
    const formattedRow = formattedMatrix[headerRow + 1 + rowIndex] ?? []
    const get = (name: string) => columns[name] === undefined ? '' : sourceRow[columns[name]]
    const getTime = (name: 'start' | 'end') => {
      const column = columns[name]
      if (column === undefined) return null
      const cell = sheet[XLSX.utils.encode_cell({ r: headerRow + 1 + rowIndex, c: column })]
      return normalizeExcelTime(cell?.v ?? sourceRow[column], cell?.w ?? formattedRow[column])
    }
    const title = String(get('title') ?? '').trim(); const startTime = getTime('start'); const endTime = getTime('end'); const durationMinutes = parseDuration(get('duration'))
    const locationName = String(get('location') ?? '').trim() || null; const categoryResult = normalizeCategory(get('category')); const notes = String(get('notes') ?? '').trim()
    if (!title && !startTime && !locationName && !notes) return null
    const warnings: ImportWarning[] = []; if (!title) warnings.push('Missing activity title'); if (!startTime) warnings.push('Missing or invalid start time'); if (get('duration') && !durationMinutes) warnings.push('Duration could not be read'); if (get('category') && !categoryResult.isKnown) warnings.push('Unknown category')
    const estimatedFareNtd = fare(get('fareNtd'))
    const details = [notes, locationName ? `Location: ${locationName}` : '', get('category') ? `Category: ${String(get('category')).trim()}` : '', estimatedFareNtd !== null ? `Estimated fare: NT$${estimatedFareNtd}` : ''].filter(Boolean).join('\n') || null
    return { id: makeId(), title: title || 'Untitled activity', startTime, endTime, durationMinutes, locationName, category: categoryResult.category, description: details, estimatedFareNtd, warnings, included: true }
  }).filter((row): row is ItineraryImportRow => Boolean(row))
  if (!rows.length) return { worksheetName, detectedDate, headerRow, rows, dateWarning, error: `No activities were found in ${worksheetName}.` }
  return { worksheetName, detectedDate, headerRow, rows, dateWarning }
}

/** Backwards-compatible single-sheet parser for callers outside the import UI. */
export async function parseItineraryWorkbook(file: File): Promise<ParsedItineraryImport> {
  const source = await readItineraryWorkbook(file)
  if ('error' in source) return { worksheetName: '', detectedDate: null, headerRow: -1, rows: [], error: source.error }
  return parseItineraryWorksheet(source, source.sheets[0].name)
}

export function toImportedActivities(rows: ItineraryImportRow[]): ImportedActivity[] {
  return rows.map((row) => ({ id: row.id, title: row.title, description: row.description, start_time: row.startTime, duration_minutes: row.durationMinutes, place_id: null }))
}

export function dayNumberForDate(date: string | null) {
  if (!date) return null
  const day = Number(date.slice(-2)); return day >= 21 && day <= 26 ? day - 20 : null
}

export function importBatchFingerprint(worksheetName: string, dayNumber: number, rows: ItineraryImportRow[]) {
  const source = `${worksheetName}|${dayNumber}|${rows.map((row) => `${row.startTime}|${row.title}|${row.locationName ?? ''}`).join('|')}`
  let hash = 2166136261
  for (let index = 0; index < source.length; index++) hash = Math.imul(hash ^ source.charCodeAt(index), 16777619)
  return `excel-${(hash >>> 0).toString(36)}`
}
