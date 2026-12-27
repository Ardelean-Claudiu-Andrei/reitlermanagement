import { apiFetch } from "./api"
import type { UploadedFile } from "./types"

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

// ─── Laser cutting ───────────────────────────────────────────────────────────

export interface LaserItem {
  partId: string
  code: string
  name: string
  quantity: number
  cut: number
  done: boolean
  cutBy: string
  cutAt: string | null
  location: string
  material: string
  thickness: number | null
  imageUrl: string | null
  files: UploadedFile[]
}

export interface LaserRequest extends LaserItem {
  requestId: string
  requestedBy: string
  projectId: string | null
  projectCode: string | null
  notes: string
  createdAt: string | null
}

export interface LaserProject {
  projectId: string
  code: string
  name: string
  status: string
  deadline: string
  company: string
  items: LaserItem[]
}

export const laserApi = {
  list: (): Promise<LaserProject[]> => request("/api/laser"),
  get: (projectId: string): Promise<LaserProject> => request(`/api/laser/${projectId}`),
  requests: (): Promise<LaserRequest[]> => request("/api/laser/requests"),
  setRequestCut: (requestId: string, cut: number): Promise<LaserRequest> =>
    request(`/api/laser/requests/${requestId}`, { method: "PUT", body: JSON.stringify({ cut }) }),
  setCut: (projectId: string, partId: string, cut: number): Promise<LaserItem> =>
    request(`/api/laser/${projectId}/${partId}`, { method: "PUT", body: JSON.stringify({ cut }) }),
}

// ─── Order requests ──────────────────────────────────────────────────────────

export type OrderKind = "part" | "tool" | "laser" | "other"
export type OrderStatus = "pending" | "approved" | "ordered" | "received" | "rejected"

export interface OrderRequest {
  id: string
  itemName: string
  kind: OrderKind
  quantity: number
  cut: number
  unit: string
  partId: string | null
  partCode: string | null
  supplier: string
  projectId: string | null
  projectCode: string | null
  notes: string
  status: OrderStatus
  responseNote: string
  requestedById: string
  requestedBy: string
  handledBy: string
  createdAt: string | null
  updatedAt: string | null
}

export type OrderInput = Pick<OrderRequest, "itemName" | "kind" | "quantity" | "unit" | "partId" | "projectId" | "notes">

export const ORDER_KIND_LABELS: Record<OrderKind, string> = { part: "Piesă", tool: "Sculă", laser: "Tăiere laser", other: "Altceva" }

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending: "În așteptare",
  approved: "Aprobat",
  ordered: "Comandat",
  received: "Primit",
  rejected: "Respins",
}

export const OPEN_STATUSES: OrderStatus[] = ["pending", "approved", "ordered"]

export const ordersApi = {
  list: (): Promise<OrderRequest[]> => request("/api/order-requests"),
  create: (data: OrderInput): Promise<OrderRequest> =>
    request("/api/order-requests", { method: "POST", body: JSON.stringify(data) }),
  setStatus: (id: string, status: OrderStatus, responseNote?: string): Promise<OrderRequest> =>
    request(`/api/order-requests/${id}/status`, { method: "PATCH", body: JSON.stringify({ status, responseNote }) }),
  delete: (id: string): Promise<void> => request(`/api/order-requests/${id}`, { method: "DELETE" }),
}
