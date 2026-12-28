"use client"

import { useEffect, useMemo, useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import { Textarea } from "@/components/ui/textarea"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { AlertTriangle, Car as CarIcon, CheckCircle2, Pencil, Plus, Trash2, X } from "lucide-react"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import { usersApi } from "@/lib/api"
import {
  carsApi,
  carAlerts,
  daysUntil,
  describeAlert,
  describePeriod,
  formatDate,
  todayIso,
  CAR_ALERT_DAYS,
  type Car,
  type CarInput,
} from "@/lib/cars"

type Form = Omit<CarInput, "seats" | "year"> & { seats: string; year: string }

const EMPTY: Form = {
  plateNumber: "",
  brand: "",
  model: "",
  year: "",
  vin: "",
  seats: "5",
  isCompanyOwned: true,
  ownerName: "",
  driver: "",
  rcaStart: null,
  rcaExpiry: null,
  cascoStart: null,
  cascoExpiry: null,
  itpStart: null,
  itpExpiry: null,
  vignettes: [],
  serviceDue: null,
  hasFirstAidKit: false,
  firstAidKitExpiry: null,
  hasExtinguisher: false,
  extinguisherExpiry: null,
  trianglesCount: 0,
  vestsCount: 0,
  notes: "",
}

const COUNTRIES = ["RO", "HU", "AT", "BG", "CZ", "SK", "SI", "CH", "MD", "DE", "IT", "HR"]

/** Start date + expiry date. The period ("1 an", "10 zile") is derived from the two and shown in the table. */
function PeriodFields({
  start,
  end,
  onChange,
  idPrefix,
}: {
  start: string | null
  end: string | null
  onChange: (start: string | null, end: string | null) => void
  idPrefix: string
}) {
  return (
    <>
      <Input type="date" aria-label="Început" value={start ?? ""} onChange={(e) => onChange(e.target.value || null, end)} />
      <Input type="date" aria-label="Expiră" id={idPrefix} value={end ?? ""} onChange={(e) => onChange(start, e.target.value || null)} />
    </>
  )
}

function DateCell({ value, start }: { value: string | null; start?: string | null }) {
  if (!value) return <span className="text-muted-foreground">—</span>
  const left = daysUntil(value)
  const period = describePeriod(start ?? null, value)
  return (
    <>
    <span
      className={cn(
        "font-mono text-xs",
        left < 0 && "font-semibold text-red-600 dark:text-red-400",
        left >= 0 && left <= CAR_ALERT_DAYS && "font-semibold text-amber-600 dark:text-amber-400"
      )}
      title={left < 0 ? `Expirat de ${-left} zile` : `Mai sunt ${left} zile`}
    >
      {formatDate(value)}
    </span>
    {period && <p className="text-[11px] text-muted-foreground">{period}</p>}
    </>
  )
}

export default function CarsPage() {
  const [cars, setCars] = useState<Car[]>([])
  const [loading, setLoading] = useState(true)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<Car | null>(null)
  const [form, setForm] = useState<Form>(EMPTY)
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<Car | null>(null)
  const [userNames, setUserNames] = useState<string[]>([])

  useEffect(() => {
    usersApi
      .list()
      .then((list) => setUserNames(list.filter((u) => u.user.status === "active").map((u) => u.user.name).filter(Boolean)))
      .catch(console.error)
    carsApi
      .list()
      .then(setCars)
      .catch(() => toast.error("Eroare la încărcarea mașinilor"))
      .finally(() => setLoading(false))
  }, [])

  const alertsByCar = useMemo(() => new Map(cars.map((c) => [c.id, carAlerts(c)])), [cars])
  const carsWithAlerts = cars.filter((c) => (alertsByCar.get(c.id)?.length ?? 0) > 0).length

  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((f) => ({ ...f, [key]: value }))
  const setDate = (key: keyof Form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value || null }))

  const setPeriod = (startKey: keyof Form, endKey: keyof Form) => (start: string | null, end: string | null) =>
    setForm((f) => ({ ...f, [startKey]: start, [endKey]: end }))

  const setVignette = (i: number, patch: Partial<Form["vignettes"][number]>) =>
    setForm((f) => ({ ...f, vignettes: f.vignettes.map((v, j) => (j === i ? { ...v, ...patch } : v)) }))

  function openCreate() {
    setEditing(null)
    setForm(EMPTY)
    setDialogOpen(true)
  }

  function openEdit(car: Car) {
    setEditing(car)
    const { id: _id, createdAt: _c, updatedAt: _u, ...rest } = car
    setForm({ ...rest, seats: String(car.seats), year: car.year ? String(car.year) : "" })
    setDialogOpen(true)
  }

  async function handleSave() {
    const seats = parseInt(form.seats, 10)
    if (!form.plateNumber.trim()) return toast.error("Numărul de înmatriculare este obligatoriu")
    if (!seats || seats < 1) return toast.error("Numărul de locuri este obligatoriu")
    if (form.vignettes.some((v) => !v.country.trim() || !v.expiryDate))
      return toast.error("Completează țara și data expirării pentru fiecare rovinietă")
    const payload: CarInput = {
      ...form,
      seats,
      year: form.year ? parseInt(form.year, 10) : null,
      firstAidKitExpiry: form.hasFirstAidKit ? form.firstAidKitExpiry : null,
      extinguisherExpiry: form.hasExtinguisher ? form.extinguisherExpiry : null,
    }
    setSaving(true)
    try {
      if (editing) {
        const updated = await carsApi.update(editing.id, payload)
        setCars((prev) => prev.map((c) => (c.id === updated.id ? updated : c)))
        toast.success("Mașină actualizată")
      } else {
        const created = await carsApi.create(payload)
        setCars((prev) => [...prev, created].sort((a, b) => a.plateNumber.localeCompare(b.plateNumber)))
        toast.success("Mașină adăugată")
      }
      setDialogOpen(false)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Eroare la salvare")
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return
    try {
      await carsApi.delete(deleteTarget.id)
      setCars((prev) => prev.filter((c) => c.id !== deleteTarget.id))
      toast.success("Mașină ștearsă")
    } catch {
      toast.error("Eroare la ștergere")
    } finally {
      setDeleteTarget(null)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-semibold text-foreground">Mașini</h2>
          <p className="text-sm text-muted-foreground">Parc auto: asigurări, ITP și dotări obligatorii</p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="mr-2 h-4 w-4" />
          Adaugă mașină
        </Button>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total mașini</CardTitle>
            <CarIcon className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-foreground">{cars.length}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Necesită atenție</CardTitle>
            <AlertTriangle className="h-4 w-4 text-amber-600" />
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-foreground">{carsWithAlerts}</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="pt-6">
          {loading ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Se încarcă...</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nr. înmatriculare</TableHead>
                  <TableHead>Mașină</TableHead>
                  <TableHead>Locuri</TableHead>
                  <TableHead>Proprietate</TableHead>
                  <TableHead>RCA</TableHead>
                  <TableHead>ITP</TableHead>
                  <TableHead>CASCO</TableHead>
                  <TableHead>Roviniete</TableHead>
                  <TableHead>Atenționări</TableHead>
                  <TableHead className="w-[90px]" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {cars.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={10} className="h-24 text-center text-muted-foreground">
                      Nicio mașină adăugată.
                    </TableCell>
                  </TableRow>
                )}
                {cars.map((car) => {
                  const alerts = alertsByCar.get(car.id) ?? []
                  return (
                    <TableRow key={car.id}>
                      <TableCell className="font-mono font-medium">{car.plateNumber}</TableCell>
                      <TableCell className="text-sm">
                        {[car.brand, car.model].filter(Boolean).join(" ") || "—"}
                        {car.year ? <span className="text-muted-foreground"> ({car.year})</span> : null}
                        {car.driver && <p className="text-xs text-muted-foreground">{car.driver}</p>}
                      </TableCell>
                      <TableCell>{car.seats}</TableCell>
                      <TableCell className="text-sm">
                        {car.isCompanyOwned ? "Firmă" : car.ownerName || "Personal"}
                      </TableCell>
                      <TableCell><DateCell value={car.rcaExpiry} start={car.rcaStart} /></TableCell>
                      <TableCell><DateCell value={car.itpExpiry} start={car.itpStart} /></TableCell>
                      <TableCell><DateCell value={car.cascoExpiry} start={car.cascoStart} /></TableCell>
                      <TableCell>
                        {car.vignettes.length === 0 ? (
                          <span className="text-muted-foreground">—</span>
                        ) : (
                          <div className="space-y-1">
                            {[...car.vignettes]
                              .sort((a, b) => b.expiryDate.localeCompare(a.expiryDate))
                              .map((v, i) => (
                                <div key={i} className="flex items-baseline gap-1.5">
                                  <span className="text-xs font-medium">{v.country}</span>
                                  <DateCell value={v.expiryDate} />
                                </div>
                              ))}
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        {alerts.length === 0 ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-label="În regulă" />
                        ) : (
                          <div className="flex flex-wrap gap-1">
                            {alerts.map((a) => (
                              <span
                                key={a.label}
                                className={cn(
                                  "rounded px-1.5 py-0.5 text-xs",
                                  a.kind === "expired"
                                    ? "bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-200"
                                    : "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200"
                                )}
                              >
                                {describeAlert(a)}
                              </span>
                            ))}
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1">
                          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(car)} aria-label="Editează">
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setDeleteTarget(car)} aria-label="Șterge">
                            <Trash2 className="h-3.5 w-3.5 text-destructive" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editing ? `Editează ${editing.plateNumber}` : "Adaugă mașină"}</DialogTitle>
          </DialogHeader>

          <div className="space-y-5 py-2">
            <section className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="plate">Nr. înmatriculare *</Label>
                <Input id="plate" value={form.plateNumber} onChange={(e) => set("plateNumber", e.target.value)} placeholder="ex: B 123 ABC" autoFocus />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="seats">Număr locuri *</Label>
                <Input id="seats" type="number" min={1} value={form.seats} onChange={(e) => set("seats", e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="brand">Marcă</Label>
                <Input id="brand" value={form.brand} onChange={(e) => set("brand", e.target.value)} placeholder="ex: Dacia" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="model">Model</Label>
                <Input id="model" value={form.model} onChange={(e) => set("model", e.target.value)} placeholder="ex: Duster" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="year">An fabricație</Label>
                <Input id="year" type="number" min={1950} max={2100} value={form.year} onChange={(e) => set("year", e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="vin">Serie șasiu (VIN)</Label>
                <Input id="vin" value={form.vin} onChange={(e) => set("vin", e.target.value)} maxLength={50} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="driver">Șofer / responsabil</Label>
                <Input
                  id="driver"
                  list="driver-users"
                  value={form.driver}
                  onChange={(e) => set("driver", e.target.value)}
                  placeholder="Alege un user sau scrie un nume"
                />
                <datalist id="driver-users">
                  {userNames.map((n) => (
                    <option key={n} value={n} />
                  ))}
                </datalist>
              </div>
              <div className="space-y-1.5">
                <Label>Proprietate</Label>
                <label className="flex h-9 items-center gap-2 text-sm">
                  <Checkbox checked={form.isCompanyOwned} onCheckedChange={(v) => set("isCompanyOwned", v === true)} />
                  Pe firmă
                </label>
              </div>
              {!form.isCompanyOwned && (
                <div className="col-span-2 space-y-1.5">
                  <Label htmlFor="owner">Proprietar</Label>
                  <Input id="owner" value={form.ownerName} onChange={(e) => set("ownerName", e.target.value)} placeholder="Numele proprietarului" />
                </div>
              )}
            </section>

            <section>
              <h3 className="mb-2 text-sm font-semibold">Documente</h3>
              <div className="grid grid-cols-[90px_1fr_1fr] items-center gap-2">
                <span />
                <span className="text-xs text-muted-foreground">Început</span>
                <span className="text-xs text-muted-foreground">Expiră</span>
                {([
                  ["rcaStart", "rcaExpiry", "RCA"],
                  ["itpStart", "itpExpiry", "ITP"],
                  ["cascoStart", "cascoExpiry", "CASCO"],
                ] as const).map(([startKey, endKey, label]) => (
                  <div key={endKey} className="contents">
                    <Label htmlFor={endKey}>{label}</Label>
                    <PeriodFields idPrefix={endKey} start={form[startKey]} end={form[endKey]} onChange={setPeriod(startKey, endKey)} />
                  </div>
                ))}
                <Label htmlFor="serviceDue">Revizie</Label>
                <span className="text-xs text-muted-foreground">Data următoarei revizii</span>
                <Input id="serviceDue" type="date" value={form.serviceDue ?? ""} onChange={setDate("serviceDue")} />
              </div>
            </section>

            <section>
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-sm font-semibold">Roviniete</h3>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setForm((f) => ({
                      ...f,
                      vignettes: [...f.vignettes, { country: f.vignettes.length ? "" : "RO", startDate: todayIso(), expiryDate: "" }],
                    }))
                  }
                >
                  <Plus className="mr-1 h-3.5 w-3.5" />
                  Adaugă rovinietă
                </Button>
              </div>
              {form.vignettes.length === 0 ? (
                <p className="text-xs text-muted-foreground">Nicio rovinietă. Poți adăuga pentru România sau alte țări.</p>
              ) : (
                <div className="grid grid-cols-[90px_1fr_1fr_32px] items-center gap-2">
                  <span className="text-xs text-muted-foreground">Țară</span>
                  <span className="text-xs text-muted-foreground">Început</span>
                  <span className="text-xs text-muted-foreground">Expiră</span>
                  <span />
                  {form.vignettes.map((v, i) => (
                    <div key={i} className="contents">
                      <Input
                        aria-label="Țară"
                        list="vignette-countries"
                        value={v.country}
                        onChange={(e) => setVignette(i, { country: e.target.value.toUpperCase() })}
                        placeholder="RO"
                        maxLength={50}
                      />
                      <PeriodFields
                        idPrefix={`vignette-${i}`}
                        start={v.startDate}
                        end={v.expiryDate || null}
                        onChange={(startDate, expiryDate) => setVignette(i, { startDate, expiryDate: expiryDate ?? "" })}
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        aria-label="Șterge rovinieta"
                        onClick={() => setForm((f) => ({ ...f, vignettes: f.vignettes.filter((_, j) => j !== i) }))}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
              <datalist id="vignette-countries">
                {COUNTRIES.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </section>

            <section>
              <h3 className="mb-2 text-sm font-semibold">Dotări obligatorii</h3>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="flex items-center gap-2 text-sm font-medium">
                    <Checkbox checked={form.hasFirstAidKit} onCheckedChange={(v) => set("hasFirstAidKit", v === true)} />
                    Trusă medicală
                  </label>
                  <Label htmlFor="kitExpiry" className="text-xs font-normal text-muted-foreground">Expiră la</Label>
                  <Input
                    id="kitExpiry"
                    type="date"
                    value={form.firstAidKitExpiry ?? ""}
                    onChange={(e) => setForm((f) => ({ ...f, firstAidKitExpiry: e.target.value || null, hasFirstAidKit: f.hasFirstAidKit || !!e.target.value }))}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="flex items-center gap-2 text-sm font-medium">
                    <Checkbox checked={form.hasExtinguisher} onCheckedChange={(v) => set("hasExtinguisher", v === true)} />
                    Extinctor
                  </label>
                  <Label htmlFor="extExpiry" className="text-xs font-normal text-muted-foreground">Expiră la</Label>
                  <Input
                    id="extExpiry"
                    type="date"
                    value={form.extinguisherExpiry ?? ""}
                    onChange={(e) => setForm((f) => ({ ...f, extinguisherExpiry: e.target.value || null, hasExtinguisher: f.hasExtinguisher || !!e.target.value }))}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="triangles">Triunghiuri reflectorizante</Label>
                  <Input id="triangles" type="number" min={0} value={form.trianglesCount} onChange={(e) => set("trianglesCount", Math.max(0, parseInt(e.target.value, 10) || 0))} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="vests">Veste reflectorizante</Label>
                  <Input id="vests" type="number" min={0} value={form.vestsCount} onChange={(e) => set("vestsCount", Math.max(0, parseInt(e.target.value, 10) || 0))} />
                  {form.vestsCount < (parseInt(form.seats, 10) || 0) && (
                    <p className="text-xs text-amber-600">Recomandat câte o vestă pentru fiecare loc ({form.seats}).</p>
                  )}
                </div>
              </div>
            </section>

            <div className="space-y-1.5">
              <Label htmlFor="notes">Observații</Label>
              <Textarea id="notes" value={form.notes} onChange={(e) => set("notes", e.target.value)} rows={3} />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Anulează</Button>
            <Button onClick={handleSave} disabled={saving}>{saving ? "Se salvează..." : "Salvează"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Șterge mașina</AlertDialogTitle>
            <AlertDialogDescription>
              Mașina {deleteTarget?.plateNumber} va fi ștearsă definitiv.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Anulează</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-destructive text-white hover:bg-destructive/90">
              Șterge
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
