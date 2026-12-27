"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Progress } from "@/components/ui/progress"
import { FilePreviewModal } from "@/components/file-preview-modal"
import { Copy, Download, Eye, FileDown, ImageOff, Inbox, Layers, Minus, Plus, Zap } from "lucide-react"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import { getUploadFileUrl, projectsApi } from "@/lib/api"
import type { UploadedFile } from "@/lib/types"
import { laserApi, type LaserItem, type LaserProject, type LaserRequest } from "@/lib/workshop"

type View = "project" | "material"
/** A part to cut: from a project's laser list, or from a laser-cut request (requestId set). */
type Row = LaserItem & {
  projectId: string | null
  projectCode: string | null
  requestId?: string
  requestedBy?: string
  notes?: string
}

function materialKey(i: LaserItem): string {
  const parts = [i.material.trim(), i.thickness != null ? `${i.thickness} mm` : ""].filter(Boolean)
  return parts.length ? parts.join(" · ") : "Material nespecificat"
}

function whenLabel(iso: string | null): string {
  if (!iso) return ""
  const d = new Date(iso)
  const today = new Date()
  const time = d.toLocaleTimeString("ro-RO", { hour: "2-digit", minute: "2-digit" })
  return d.toDateString() === today.toDateString() ? `azi ${time}` : `${d.toLocaleDateString("ro-RO")} ${time}`
}

function PartImage({ url }: { url: string | null }) {
  const [broken, setBroken] = useState(false)
  return (
    <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-white">
      {url && !broken ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={getUploadFileUrl(url)} alt="" className="h-full w-full object-contain" onError={() => setBroken(true)} />
      ) : (
        <ImageOff className="h-5 w-5 text-muted-foreground" />
      )}
    </div>
  )
}

function LaserRow({
  row,
  showProject,
  onCut,
  onPreview,
}: {
  row: Row
  showProject: boolean
  onCut: (row: Row, cut: number) => void
  onPreview: (f: UploadedFile) => void
}) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-4 rounded-lg border p-3 sm:flex-nowrap",
        row.done && "bg-emerald-50/60 dark:bg-emerald-950/20"
      )}
    >
      <Checkbox
        checked={row.done}
        onCheckedChange={(v) => onCut(row, v === true ? row.quantity : 0)}
        className="h-7 w-7 shrink-0"
        aria-label={`${row.name}: tot tăiat`}
      />
      <PartImage url={row.imageUrl} />

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <p className={cn("font-semibold", row.done && "text-muted-foreground line-through")}>{row.name}</p>
          {row.code && <span className="font-mono text-xs text-muted-foreground">{row.code}</span>}
          {row.requestId && (
            <span className="rounded bg-violet-100 px-1.5 text-xs text-violet-800 dark:bg-violet-900/40 dark:text-violet-200">
              Cerere de la {row.requestedBy}
            </span>
          )}
          {(showProject || row.requestId) && row.projectId && (
            <Link href={`/projects/${row.projectId}`} className="font-mono text-xs text-blue-600 hover:underline">
              {row.projectCode}
            </Link>
          )}
        </div>
        <p className="text-xs text-muted-foreground">{materialKey(row)}</p>
        {row.notes && <p className="text-xs italic text-muted-foreground">„{row.notes}”</p>}

        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          {row.files.map((f) => (
            <span key={f.id} className="inline-flex items-center overflow-hidden rounded-md border text-xs">
              <span className="max-w-[180px] truncate px-2 py-1 font-mono" title={f.originalFilename}>
                {f.originalFilename}
              </span>
              <button
                type="button"
                className="border-l px-1.5 py-1 hover:bg-secondary"
                onClick={() => onPreview(f)}
                aria-label={`Previzualizează ${f.originalFilename}`}
              >
                <Eye className="h-3.5 w-3.5" />
              </button>
              <a
                href={getUploadFileUrl(f.url)}
                download={f.originalFilename}
                className="border-l px-1.5 py-1 hover:bg-secondary"
                aria-label={`Descarcă ${f.originalFilename}`}
              >
                <Download className="h-3.5 w-3.5" />
              </a>
            </span>
          ))}
          {row.files.length === 0 && row.location && (
            <span className="inline-flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
              <span className="truncate font-mono" title={row.location}>{row.location}</span>
              <button
                type="button"
                className="shrink-0 rounded p-1 hover:bg-secondary hover:text-foreground"
                aria-label="Copiază locația fișierului"
                onClick={() => navigator.clipboard.writeText(row.location).then(() => toast.success("Locație copiată"))}
              >
                <Copy className="h-3 w-3" />
              </button>
            </span>
          )}
          {row.files.length === 0 && !row.location && (
            <span className="text-xs text-amber-600">Niciun fișier DXF încărcat la piesă</span>
          )}
        </div>
        {row.cutBy && (
          <p className="mt-1 text-[11px] text-muted-foreground">
            Ultima actualizare: {row.cutBy}, {whenLabel(row.cutAt)}
          </p>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-1">
        <Button variant="outline" size="icon" className="h-9 w-9" disabled={row.cut === 0} onClick={() => onCut(row, row.cut - 1)} aria-label="Minus una">
          <Minus className="h-4 w-4" />
        </Button>
        <div className="w-20 text-center">
          <p className="text-[10px] font-semibold uppercase text-muted-foreground">Tăiate</p>
          <p className="text-xl font-bold tabular-nums leading-none">
            {row.cut}
            <span className="text-sm font-medium text-muted-foreground">/{row.quantity}</span>
          </p>
        </div>
        <Button variant="outline" size="icon" className="h-9 w-9" disabled={row.done} onClick={() => onCut(row, row.cut + 1)} aria-label="Plus una">
          <Plus className="h-4 w-4" />
        </Button>
      </div>
    </div>
  )
}

export default function LaserPage() {
  // ?project=<id> shows a single project (linked from the project page), whatever its status
  const [onlyProject, setOnlyProject] = useState<string | null | undefined>(undefined)
  const [projects, setProjects] = useState<LaserProject[]>([])
  const [requests, setRequests] = useState<LaserRequest[]>([])
  const [loading, setLoading] = useState(true)
  const [hideDone, setHideDone] = useState(false)
  const [view, setView] = useState<View>("project")
  const [preview, setPreview] = useState<UploadedFile | null>(null)

  useEffect(() => {
    setOnlyProject(new URLSearchParams(window.location.search).get("project"))
  }, [])

  useEffect(() => {
    if (onlyProject === undefined) return
    setLoading(true)
    const load = onlyProject ? laserApi.get(onlyProject).then((p) => [p]) : laserApi.list()
    Promise.all([load, onlyProject ? Promise.resolve([]) : laserApi.requests()])
      .then(([p, r]) => {
        setProjects(p)
        setRequests(r)
      })
      .catch(() => toast.error("Eroare la încărcarea listei laser"))
      .finally(() => setLoading(false))
  }, [onlyProject])

  function replaceItem(projectId: string, item: LaserItem) {
    setProjects((prev) =>
      prev.map((p) =>
        p.projectId !== projectId ? p : { ...p, items: p.items.map((i) => (i.partId === item.partId ? item : i)) }
      )
    )
  }

  async function setCut(row: Row, cut: number) {
    const next = Math.max(0, Math.min(cut, row.quantity))
    if (row.requestId) {
      const id = row.requestId
      const patch = (r: LaserRequest) => setRequests((prev) => prev.map((x) => (x.requestId === id ? r : x)))
      const before = requests.find((r) => r.requestId === id)!
      patch({ ...before, cut: next, done: next >= row.quantity }) // optimistic; a finished request stays until reload
      try {
        patch(await laserApi.setRequestCut(id, next))
      } catch {
        patch(before)
        toast.error("Nu s-a putut salva")
      }
      return
    }
    const { projectId: pid, projectCode: _c, requestId: _r, requestedBy: _b, notes: _n, ...before } = row
    const projectId = pid!
    replaceItem(projectId, { ...before, cut: next, done: next >= row.quantity }) // optimistic
    try {
      replaceItem(projectId, await laserApi.setCut(projectId, row.partId, next))
    } catch {
      replaceItem(projectId, before)
      toast.error("Nu s-a putut salva")
    }
  }

  async function downloadPdf(p: LaserProject) {
    try {
      const blob = await projectsApi.exportLaserCuttingPdf(p.projectId)
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = `taiere-laser-${p.code}.pdf`
      a.click()
      URL.revokeObjectURL(url)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Eroare la generare PDF")
    }
  }

  const rowsOf = (p: LaserProject): Row[] =>
    p.items.map((i) => ({ ...i, projectId: p.projectId, projectCode: p.code })).filter((r) => !hideDone || !r.done)

  const requestRows: Row[] = requests.filter((r) => !hideDone || !r.done)

  const materialGroups = useMemo(() => {
    const groups = new Map<string, Row[]>()
    const all = [...requestRows, ...projects.flatMap(rowsOf)]
    for (const r of all) groups.set(materialKey(r), [...(groups.get(materialKey(r)) ?? []), r])
    return [...groups.entries()].sort(([a], [b]) =>
      a === "Material nespecificat" ? 1 : b === "Material nespecificat" ? -1 : a.localeCompare(b)
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projects, requests, hideDone])

  const allItems: LaserItem[] = [...requests, ...projects.flatMap((p) => p.items)]
  const totalPieces = allItems.reduce((a, i) => a + i.quantity, 0)
  const cutPieces = allItems.reduce((a, i) => a + i.cut, 0)

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold text-foreground">Tăiere laser</h2>
          <p className="text-sm text-muted-foreground">
            {onlyProject ? (
              <>
                Un singur proiect. <Link href="/laser" className="underline">Vezi toate proiectele în lucru</Link>
              </>
            ) : (
              "Deschide DXF-ul piesei, taie, apoi notează câte bucăți ai tăiat."
            )}
            {totalPieces > 0 && ` · ${cutPieces}/${totalPieces} bucăți tăiate în total`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {!onlyProject && (
            <div className="flex gap-1 rounded-lg border p-0.5">
              <Button size="sm" variant={view === "project" ? "secondary" : "ghost"} onClick={() => setView("project")}>
                <Zap className="mr-1 h-3.5 w-3.5" />
                Pe proiect
              </Button>
              <Button size="sm" variant={view === "material" ? "secondary" : "ghost"} onClick={() => setView("material")}>
                <Layers className="mr-1 h-3.5 w-3.5" />
                Pe material
              </Button>
            </div>
          )}
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={hideDone} onCheckedChange={(v) => setHideDone(v === true)} />
            Ascunde piesele terminate
          </label>
        </div>
      </div>

      {loading ? (
        <p className="py-10 text-center text-sm text-muted-foreground">Se încarcă...</p>
      ) : projects.length === 0 && requests.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            Nicio piesă de tăiat: nici în proiectele în lucru, nici în cererile de tăiere.
          </CardContent>
        </Card>
      ) : view === "material" && !onlyProject ? (
        materialGroups.map(([key, rows]) => {
          const qty = rows.reduce((a, r) => a + r.quantity, 0)
          const cut = rows.reduce((a, r) => a + r.cut, 0)
          return (
            <Card key={key}>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center justify-between gap-2 text-base">
                  <span className="flex items-center gap-2">
                    <Layers className="h-4 w-4 text-blue-600" />
                    {key}
                  </span>
                  <span className="text-sm font-medium tabular-nums text-muted-foreground">{cut}/{qty} buc</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {rows.map((r) => (
                  <LaserRow key={r.requestId ?? `${r.projectId}-${r.partId}`} row={r} showProject onCut={setCut} onPreview={setPreview} />
                ))}
              </CardContent>
            </Card>
          )
        })
      ) : (
        <>
        {requests.length > 0 && (
          <Card className="border-violet-200 dark:border-violet-900">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center justify-between gap-2 text-base">
                <span className="flex items-center gap-2">
                  <Inbox className="h-4 w-4 text-violet-600" />
                  Cereri de tăiere ({requests.filter((r) => !r.done).length})
                </span>
                <Link href="/orders" className="text-xs font-normal text-muted-foreground hover:underline">
                  Cereri comandă
                </Link>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {requestRows.length === 0 && <p className="py-4 text-center text-sm text-muted-foreground">Toate cererile sunt tăiate.</p>}
              {requestRows.map((r) => (
                <LaserRow key={r.requestId} row={r} showProject={false} onCut={setCut} onPreview={setPreview} />
              ))}
            </CardContent>
          </Card>
        )}
        {projects.map((p) => {
          const rows = rowsOf(p)
          const qty = p.items.reduce((a, i) => a + i.quantity, 0)
          const cut = p.items.reduce((a, i) => a + i.cut, 0)
          return (
            <Card key={p.projectId}>
              <CardHeader className="gap-3 pb-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <CardTitle className="flex items-center gap-2 text-base">
                      <Zap className="h-4 w-4 text-blue-600" />
                      <Link href={`/projects/${p.projectId}`} className="hover:underline">
                        {p.code} — {p.name}
                      </Link>
                    </CardTitle>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {[p.company, p.deadline && `Termen: ${new Date(p.deadline).toLocaleDateString("ro-RO")}`]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => downloadPdf(p)}>
                    <FileDown className="mr-1 h-3.5 w-3.5" />
                    PDF
                  </Button>
                </div>
                <div className="flex items-center gap-3">
                  <Progress value={qty ? (cut / qty) * 100 : 0} className="h-2" />
                  <span className="shrink-0 text-sm font-medium tabular-nums">
                    {cut}/{qty} buc tăiate
                  </span>
                </div>
              </CardHeader>
              <CardContent className="space-y-2">
                {rows.length === 0 && <p className="py-4 text-center text-sm text-muted-foreground">Totul e tăiat.</p>}
                {rows.map((r) => (
                  <LaserRow key={r.partId} row={r} showProject={false} onCut={setCut} onPreview={setPreview} />
                ))}
              </CardContent>
            </Card>
          )
        })}
        </>
      )}

      <FilePreviewModal file={preview} onClose={() => setPreview(null)} />
    </div>
  )
}
