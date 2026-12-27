"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { ArrowRight, Plus, Settings2, Trash2, X } from "lucide-react"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import { getCurrentUser } from "@/lib/api"
import { useAppData } from "@/lib/app-context"
import type { AppRole } from "@/lib/permissions"
import {
  ordersApi,
  ORDER_KIND_LABELS,
  ORDER_STATUS_LABELS,
  OPEN_STATUSES,
  type OrderInput,
  type OrderKind,
  type OrderRequest,
  type OrderStatus,
} from "@/lib/workshop"

const SELECT_CLASS =
  "border-input dark:bg-input/30 h-9 w-full rounded-md border bg-transparent px-2 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"

const STATUS_STYLE: Record<OrderStatus, string> = {
  pending: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200",
  approved: "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-200",
  ordered: "bg-violet-100 text-violet-800 dark:bg-violet-900/40 dark:text-violet-200",
  received: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200",
  rejected: "bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-200",
}

const EMPTY: OrderInput = { itemName: "", kind: "part", quantity: 1, unit: "buc", partId: null, projectId: null, notes: "" }

export default function OrdersPage() {
  const { projects, parts } = useAppData()
  const [orders, setOrders] = useState<OrderRequest[]>([])
  const [loading, setLoading] = useState(true)
  const [showAll, setShowAll] = useState(false)
  const [me, setMe] = useState<{ id: string; role: AppRole }>({ id: "", role: "employee" })

  const [createOpen, setCreateOpen] = useState(false)
  const [form, setForm] = useState<OrderInput>(EMPTY)
  const [saving, setSaving] = useState(false)

  const [managing, setManaging] = useState<OrderRequest | null>(null)
  const [newStatus, setNewStatus] = useState<OrderStatus>("pending")
  const [responseNote, setResponseNote] = useState("")

  const isManager = me.role === "admin" || me.role === "engineer"

  useEffect(() => {
    const u = getCurrentUser()
    if (u) setMe({ id: u.id, role: (u.role ?? "employee") as AppRole })
    ordersApi
      .list()
      .then(setOrders)
      .catch(() => toast.error("Eroare la încărcarea cererilor"))
      .finally(() => setLoading(false))
  }, [])

  const visible = useMemo(
    () => (showAll ? orders : orders.filter((o) => OPEN_STATUSES.includes(o.status))),
    [orders, showAll]
  )
  const pendingCount = orders.filter((o) => o.status === "pending").length
  const activeProjects = (projects ?? []).filter((p) => p.status !== "cancelled" && p.status !== "done")
  const partLabel = (p: { name: string; code?: string | null }) => (p.code ? `${p.name} (${p.code})` : p.name)
  const linkedPart = (parts ?? []).find((p) => p.id === form.partId)

  /** Typing a catalog part's label (from the suggestions) links the request to that part. */
  function onItemNameChange(value: string) {
    const part = (parts ?? []).find((p) => partLabel(p) === value)
    if (part) {
      setForm((f) => ({ ...f, itemName: part.name, partId: part.id, kind: f.kind === "laser" ? "laser" : "part", unit: part.unit || f.unit }))
    } else {
      setForm((f) => ({ ...f, itemName: value, partId: f.partId && value === linkedPart?.name ? f.partId : null }))
    }
  }

  async function handleCreate() {
    if (!form.itemName.trim()) return toast.error("Scrie ce trebuie comandat")
    if (!form.quantity || form.quantity < 1) return toast.error("Cantitatea trebuie să fie cel puțin 1")
    if (form.kind === "laser" && !form.partId) return toast.error("Pentru tăiere laser alege piesa din catalog")
    setSaving(true)
    try {
      const created = await ordersApi.create(form)
      setOrders((prev) => [created, ...prev])
      setCreateOpen(false)
      toast.success("Cerere trimisă")
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Eroare la trimitere")
    } finally {
      setSaving(false)
    }
  }

  function openManage(o: OrderRequest) {
    setManaging(o)
    setNewStatus(o.status)
    setResponseNote(o.responseNote)
  }

  async function handleStatus() {
    if (!managing) return
    try {
      const updated = await ordersApi.setStatus(managing.id, newStatus, responseNote)
      setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)))
      setManaging(null)
      toast.success("Cerere actualizată")
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Eroare la actualizare")
    }
  }

  async function handleDelete(o: OrderRequest) {
    if (!window.confirm(`Ștergi cererea „${o.itemName}”?`)) return
    try {
      await ordersApi.delete(o.id)
      setOrders((prev) => prev.filter((x) => x.id !== o.id))
      toast.success("Cerere ștearsă")
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Eroare la ștergere")
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold text-foreground">Cereri de comandă</h2>
          <p className="text-sm text-muted-foreground">
            {isManager
              ? `Cererile tuturor angajaților pentru piese și scule${pendingCount ? ` · ${pendingCount} în așteptare` : ""}`
              : "Cere piese sau scule. Vezi aici ce s-a aprobat și ce s-a comandat."}
          </p>
        </div>
        <Button
          onClick={() => {
            setForm(EMPTY)
            setCreateOpen(true)
          }}
        >
          <Plus className="mr-2 h-4 w-4" />
          Cerere nouă
        </Button>
      </div>

      <div className="grid gap-2 rounded-lg border bg-secondary/30 p-3 text-sm sm:grid-cols-[1fr_auto_1fr_auto_1fr] sm:items-center">
        <p><span className="font-semibold">1. Angajatul cere</span> o piesă sau o sculă care lipsește, cu „Cerere nouă”.</p>
        <ArrowRight className="hidden h-4 w-4 text-muted-foreground sm:block" />
        <p><span className="font-semibold">2. Adminul sau inginerul</span> o aprobă, o comandă la furnizor sau o respinge.</p>
        <ArrowRight className="hidden h-4 w-4 text-muted-foreground sm:block" />
        <p><span className="font-semibold">3. Angajatul vede aici</span> statusul și mesajul, până când marfa e primită.</p>
      </div>

      <Card>
        <CardContent className="pt-6">
          <div className="mb-3 flex gap-1">
            <Button size="sm" variant={showAll ? "ghost" : "secondary"} onClick={() => setShowAll(false)}>
              Active
            </Button>
            <Button size="sm" variant={showAll ? "secondary" : "ghost"} onClick={() => setShowAll(true)}>
              Toate
            </Button>
          </div>
          {loading ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Se încarcă...</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Data</TableHead>
                  <TableHead>Ce trebuie</TableHead>
                  <TableHead>Tip</TableHead>
                  <TableHead className="text-right">Cantitate</TableHead>
                  <TableHead>Proiect</TableHead>
                  {isManager && <TableHead>Cerut de</TableHead>}
                  <TableHead>Status</TableHead>
                  <TableHead className="w-[90px]" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {visible.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={8} className="h-24 text-center text-muted-foreground">
                      {showAll ? "Nicio cerere." : "Nicio cerere activă."}
                    </TableCell>
                  </TableRow>
                )}
                {visible.map((o) => (
                  <TableRow key={o.id}>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                      {o.createdAt ? new Date(o.createdAt).toLocaleDateString("ro-RO") : "—"}
                    </TableCell>
                    <TableCell>
                      <p className="font-medium">
                        {o.itemName}
                        {o.partCode && <span className="ml-1.5 font-mono text-xs text-muted-foreground">{o.partCode}</span>}
                      </p>
                      {isManager && o.supplier && <p className="text-xs text-muted-foreground">Furnizor: {o.supplier}</p>}
                      {o.notes && <p className="text-xs text-muted-foreground">{o.notes}</p>}
                    </TableCell>
                    <TableCell className="text-sm">{ORDER_KIND_LABELS[o.kind]}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {o.quantity} {o.unit}
                    </TableCell>
                    <TableCell className="text-sm">
                      {o.projectId && o.projectCode ? (
                        <Link href={`/projects/${o.projectId}`} className="font-mono text-xs hover:underline">
                          {o.projectCode}
                        </Link>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    {isManager && <TableCell className="text-sm">{o.requestedBy}</TableCell>}
                    <TableCell>
                      <span className={cn("rounded px-1.5 py-0.5 text-xs font-medium", STATUS_STYLE[o.status])}>
                        {o.kind === "laser" && o.status === "received" ? "Tăiat" : ORDER_STATUS_LABELS[o.status]}
                      </span>
                      {o.kind === "laser" && o.status !== "received" && o.status !== "rejected" && (
                        <span className="ml-1.5 text-xs tabular-nums text-muted-foreground">{o.cut}/{o.quantity} tăiate</span>
                      )}
                      {o.responseNote && <p className="mt-1 text-xs text-muted-foreground">{o.responseNote}</p>}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1">
                        {isManager && (
                          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openManage(o)} aria-label="Schimbă statusul">
                            <Settings2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                        {((o.requestedById === me.id && o.status === "pending") || me.role === "admin") && (
                          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => handleDelete(o)} aria-label="Șterge">
                            <Trash2 className="h-3.5 w-3.5 text-destructive" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Cerere nouă</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="itemName">Ce trebuie comandat *</Label>
              <Input
                id="itemName"
                list="catalog-parts"
                value={form.itemName}
                onChange={(e) => onItemNameChange(e.target.value)}
                placeholder="Caută în catalogul de piese sau scrie liber"
                autoFocus
              />
              <datalist id="catalog-parts">
                {(parts ?? []).map((p) => (
                  <option key={p.id} value={partLabel(p)} />
                ))}
              </datalist>
              {linkedPart ? (
                <p className="flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-400">
                  Din catalog{linkedPart.code ? `: ${linkedPart.code}` : ""}
                  {linkedPart.purchaseSupplier ? ` · furnizor ${linkedPart.purchaseSupplier}` : ""}
                  <button
                    type="button"
                    className="rounded p-0.5 hover:bg-secondary"
                    aria-label="Scoate legătura cu catalogul"
                    onClick={() => setForm((f) => ({ ...f, partId: null }))}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </p>
              ) : form.kind === "laser" ? (
                <p className="text-xs text-amber-600">Pentru tăiere laser alege piesa din catalog, ca operatorul să aibă fișierul DXF.</p>
              ) : (
                <p className="text-xs text-muted-foreground">Pentru scule sau lucruri care nu sunt în catalog, scrie liber.</p>
              )}
              {form.kind === "laser" && (
                <p className="text-xs text-muted-foreground">Cererea ajunge direct la operator, în pagina Tăiere laser.</p>
              )}
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="kind">Tip</Label>
                <select id="kind" className={SELECT_CLASS} value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as OrderKind })}>
                  {(Object.keys(ORDER_KIND_LABELS) as OrderKind[]).map((k) => (
                    <option key={k} value={k}>{ORDER_KIND_LABELS[k]}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="qty">Cantitate *</Label>
                <Input
                  id="qty"
                  type="number"
                  min={1}
                  value={form.quantity || ""}
                  onChange={(e) => setForm({ ...form, quantity: parseInt(e.target.value, 10) || 0 })}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="unit">Unitate</Label>
                <Input id="unit" list="units" value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} maxLength={20} />
                <datalist id="units">
                  {["buc", "set", "m", "kg", "l", "cutie"].map((u) => (
                    <option key={u} value={u} />
                  ))}
                </datalist>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="project">Pentru proiectul (opțional)</Label>
              <select
                id="project"
                className={SELECT_CLASS}
                value={form.projectId ?? ""}
                onChange={(e) => setForm({ ...form, projectId: e.target.value || null })}
              >
                <option value="">— Fără proiect —</option>
                {activeProjects.map((p) => (
                  <option key={p.id} value={p.id}>{p.code} — {p.name}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="notes">Detalii</Label>
              <Textarea
                id="notes"
                rows={3}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="Dimensiuni, cod, furnizor, cât de urgent e..."
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Anulează</Button>
            <Button onClick={handleCreate} disabled={saving}>{saving ? "Se trimite..." : "Trimite cererea"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!managing} onOpenChange={(open) => !open && setManaging(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{managing?.itemName}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <p className="text-sm text-muted-foreground">
              {managing?.quantity} {managing?.unit} · cerut de {managing?.requestedBy}
            </p>
            <div className="space-y-1.5">
              <Label htmlFor="status">Status</Label>
              <select id="status" className={SELECT_CLASS} value={newStatus} onChange={(e) => setNewStatus(e.target.value as OrderStatus)}>
                {(Object.keys(ORDER_STATUS_LABELS) as OrderStatus[]).map((s) => (
                  <option key={s} value={s}>{ORDER_STATUS_LABELS[s]}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="response">Mesaj pentru angajat</Label>
              <Textarea
                id="response"
                rows={2}
                value={responseNote}
                onChange={(e) => setResponseNote(e.target.value)}
                placeholder="ex: vine joi, sau motivul respingerii"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setManaging(null)}>Anulează</Button>
            <Button onClick={handleStatus}>Salvează</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
