import { formatBenefitsDisplayPath, formatDuration, type BenefitsCompletion } from './benefitsStore'
import { downloadXlsx, type XCell, type XSheet } from './xlsx'

const pad = (n: number) => String(n).padStart(2, '0')
const dayStamp = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const toDate = (iso: string | null | undefined): Date | null => {
  if (!iso) return null
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? null : d
}

/** "Global Care Cabuyao" -> "Global-Care-Cabuyao" (safe in a file name). */
function fileSafe(s: string): string {
  return s.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'Branch'
}

function minutesBetween(startIso: string | null | undefined, endIso: string): number | null {
  const s = toDate(startIso)
  const e = toDate(endIso)
  if (!s || !e) return null
  return Math.max(0, Math.round((e.getTime() - s.getTime()) / 60000))
}

export function completedSheet(rows: BenefitsCompletion[]): XSheet {
  const head: XCell[] = [
    'No.', 'Patient', 'Program', 'Path', 'Started', 'Finished', 'Duration', 'Duration (minutes)',
    'Completed by', 'Edited by', 'Edited at',
  ]
  const body: XCell[][] = rows.map((r, i) => [
    i + 1,
    r.patient_name,
    r.program_name,
    formatBenefitsDisplayPath(r.path),
    toDate(r.started_at),
    toDate(r.created_at),
    formatDuration(r.started_at || r.created_at, r.created_at),
    minutesBetween(r.started_at || r.created_at, r.created_at),
    r.created_by || '',
    r.updated_by || '',
    toDate(r.updated_at),
  ])
  return {
    name: 'Completed records',
    rows: [head, ...body],
    widths: [7, 30, 30, 52, 18, 18, 14, 18, 28, 28, 18],
  }
}

function summarySheet(
  rows: BenefitsCompletion[],
  meta: { siteName: string; adminEmail?: string; scope: string },
): XSheet {
  const times = rows.map((r) => new Date(r.created_at).getTime()).filter((t) => Number.isFinite(t))
  const oldest = times.length ? new Date(Math.min(...times)) : null
  const newest = times.length ? new Date(Math.max(...times)) : null
  const byProgram = new Map<string, number>()
  for (const r of rows) byProgram.set(r.program_name || '—', (byProgram.get(r.program_name || '—') ?? 0) + 1)
  const programs = [...byProgram.entries()].sort((a, b) => b[1] - a[1])
  const label = (v: string): XCell => ({ v, bold: true })
  const out: XCell[][] = [
    [label('Branch'), meta.siteName],
    [label('List'), meta.scope],
    [label('Exported on'), new Date()],
    [label('Exported by'), meta.adminEmail || ''],
    [label('Completed records'), rows.length],
    [label('Oldest record'), oldest],
    [label('Newest record'), newest],
    [],
    [label('Program'), label('Records')],
    ...programs.map(([p, n]): XCell[] => [p, n]),
  ]
  return { name: 'Summary', rows: out, widths: [30, 36], table: false }
}

/** Downloads the given finished records as a formatted Excel file. */
export function exportCompletedToExcel(
  rows: BenefitsCompletion[],
  meta: { siteName: string; adminEmail?: string; scope: string },
): string {
  const filename = `${fileSafe(meta.siteName)}-Completed-${dayStamp(new Date())}.xlsx`
  downloadXlsx(filename, [completedSheet(rows), summarySheet(rows, meta)])
  return filename
}
