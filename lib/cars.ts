import { apiFetch } from "./api"

export interface Vignette {
  country: string
  startDate: string | null
  expiryDate: string
}

export interface Car {
  id: string
  plateNumber: string
  brand: string
  model: string
  year: number | null
  vin: string
  seats: number
  isCompanyOwned: boolean
  ownerName: string
  driver: string
  rcaStart: string | null
  rcaExpiry: string | null
  cascoStart: string | null
  cascoExpiry: string | null
  itpStart: string | null
  itpExpiry: string | null
  vignettes: Vignette[]
  serviceDue: string | null
  hasFirstAidKit: boolean
  firstAidKitExpiry: string | null
  hasExtinguisher: boolean
  extinguisherExpiry: string | null
  trianglesCount: number
  vestsCount: number
  notes: string
  createdAt?: string | null
  updatedAt?: string | null
}

export type CarInput = Omit<Car, "id" | "createdAt" | "updatedAt">

async function request<T>(endpoint: string, options?: RequestInit): Promise<T> {
  const res = await apiFetch(endpoint, options)
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }))
    const detail = Array.isArray(err.detail) ? err.detail.map((d: { msg: string }) => d.msg).join(", ") : err.detail
    throw new Error(detail || "Request failed")
  }
  if (res.status === 204) return undefined as T
  return res.json()
}

export const carsApi = {
  list: (): Promise<Car[]> => request("/api/cars"),
  create: (data: CarInput): Promise<Car> =>
    request("/api/cars", { method: "POST", body: JSON.stringify(data) }),
  update: (id: string, data: CarInput): Promise<Car> =>
    request(`/api/cars/${id}`, { method: "PUT", body: JSON.stringify(data) }),
  delete: (id: string): Promise<void> => request(`/api/cars/${id}`, { method: "DELETE" }),
}

// ─── Periods ─────────────────────────────────────────────────────────────────

export type Period = { key: string; label: string; days?: number; months?: number }

export const PERIODS: Period[] = [
  { key: "1d", label: "1 zi", days: 1 },
  { key: "7d", label: "7 zile", days: 7 },
  { key: "10d", label: "10 zile", days: 10 },
  { key: "30d", label: "30 zile", days: 30 },
  { key: "1m", label: "1 lună", months: 1 },
  { key: "2m", label: "2 luni", months: 2 },
  { key: "3m", label: "3 luni", months: 3 },
  { key: "6m", label: "6 luni", months: 6 },
  { key: "12m", label: "1 an", months: 12 },
  { key: "24m", label: "2 ani", months: 24 },
]

const toIso = (d: Date) => d.toISOString().slice(0, 10)

export function todayIso(): string {
  const n = new Date()
  return toIso(new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate())))
}

/** Last valid day of a period that starts on `start` (the start day counts). Used to name a start→expiry range. */
export function addPeriod(start: string, p: Period): string {
  const [y, m, d] = start.split("-").map(Number)
  if (p.days) return toIso(new Date(Date.UTC(y, m - 1, d + p.days - 1)))
  // Clamp to the last day of the target month (31 Jan + 1 month -> 28/29 Feb), then minus one day.
  const lastDay = new Date(Date.UTC(y, m - 1 + p.months! + 1, 0)).getUTCDate()
  return toIso(new Date(Date.UTC(y, m - 1 + p.months!, Math.min(d, lastDay) - 1)))
}

/** The preset that turns `start` into `end`, if any. */
export function matchPeriod(start: string | null, end: string | null): Period | undefined {
  if (!start || !end) return undefined
  return PERIODS.find((p) => addPeriod(start, p) === end)
}

export function describePeriod(start: string | null, end: string | null): string {
  if (!start || !end) return ""
  return matchPeriod(start, end)?.label ?? `${daysUntil(end, new Date(start + "T00:00")) + 1} zile`
}

// ─── Alerts ──────────────────────────────────────────────────────────────────

export const CAR_ALERT_DAYS = 14
export const REQUIRED_TRIANGLES = 2

export type CarAlert = {
  label: string
  kind: "expired" | "soon" | "missing"
  daysLeft?: number
  date?: string
}

/** Whole days from `today` to an ISO date (YYYY-MM-DD); negative = in the past. */
export function daysUntil(iso: string, today = new Date()): number {
  const [y, m, d] = iso.split("-").map(Number)
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())) / 86400000)
}

export function carAlerts(car: Car, today = new Date()): CarAlert[] {
  const alerts: CarAlert[] = []

  const dated: [string, string | null, boolean][] = [
    ["RCA", car.rcaExpiry, true],
    ["ITP", car.itpExpiry, true],
    ["CASCO", car.cascoExpiry, false],
    ["Revizie", car.serviceDue, false],
    ["Trusă medicală", car.hasFirstAidKit ? car.firstAidKitExpiry : null, false],
    ["Extinctor", car.hasExtinguisher ? car.extinguisherExpiry : null, false],
  ]
  for (const [label, date, required] of dated) {
    if (!date) {
      if (required) alerts.push({ label: `${label} nesetat`, kind: "missing" })
      continue
    }
    const left = daysUntil(date, today)
    if (left <= CAR_ALERT_DAYS) alerts.push({ label, kind: left < 0 ? "expired" : "soon", daysLeft: left, date })
  }

  // Only the latest vignette per country counts (an old expired one next to a renewed one is fine).
  const latest = new Map<string, Vignette>()
  for (const v of car.vignettes ?? []) {
    const key = v.country.trim().toUpperCase()
    if (!latest.has(key) || latest.get(key)!.expiryDate < v.expiryDate) latest.set(key, v)
  }
  for (const [key, v] of latest) {
    const left = daysUntil(v.expiryDate, today)
    // Foreign vignettes are bought per trip, so an expired one is not a problem; a Romanian one is.
    const isRo = ["RO", "ROMANIA", "ROMÂNIA"].includes(key)
    if (left <= CAR_ALERT_DAYS && (left >= 0 || isRo))
      alerts.push({ label: `Rovinietă ${v.country}`, kind: left < 0 ? "expired" : "soon", daysLeft: left, date: v.expiryDate })
  }

  if (!car.hasFirstAidKit) alerts.push({ label: "Lipsă trusă medicală", kind: "missing" })
  if (!car.hasExtinguisher) alerts.push({ label: "Lipsă extinctor", kind: "missing" })
  if (car.trianglesCount < REQUIRED_TRIANGLES)
    alerts.push({ label: `Triunghiuri ${car.trianglesCount}/${REQUIRED_TRIANGLES}`, kind: "missing" })
  if (car.vestsCount < car.seats)
    alerts.push({ label: `Veste ${car.vestsCount}/${car.seats} locuri`, kind: "missing" })

  return alerts
}

export function describeAlert(a: CarAlert): string {
  if (a.daysLeft === undefined) return a.label
  if (a.daysLeft < 0) return `${a.label} expirat de ${-a.daysLeft} zile`
  if (a.daysLeft === 0) return `${a.label} expiră azi`
  return `${a.label} expiră în ${a.daysLeft} zile`
}

export function formatDate(iso: string | null): string {
  if (!iso) return "—"
  const [y, m, d] = iso.split("-")
  return `${d}.${m}.${y}`
}
