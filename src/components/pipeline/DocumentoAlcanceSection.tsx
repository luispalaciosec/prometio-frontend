import { useEffect, useRef, useState, type ReactNode } from "react"
import { Loader2, ScrollText } from "lucide-react"
import { toast } from "sonner"

import { EmptyState } from "@/components/empty-state"
import { DocumentoAlcanceSectionSkeleton } from "@/components/skeleton"
import type { DocumentoAlcanceDraft } from "@/components/pipeline/DocumentoAlcanceEditor"
import { draftDesdeDocumento } from "@/lib/documento-alcance-draft"
import {
  DocumentoAlcanceWizard,
  type LineaCotizacionResumen,
} from "@/components/documento-alcance-wizard/DocumentoAlcanceWizard"
import { DocumentoAlcanceEstadoBadge } from "@/components/pipeline/DocumentoAlcanceEstadoBadge"
import { DocumentoAlcanceVersiones } from "@/components/pipeline/DocumentoAlcanceVersiones"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { esConflicto, sinConfirmar } from "@/lib/api-client"
import { avisoAlEjecutivo, frases, SIN_PANTALLA } from "@/lib/aviso-aprobacion"
import { puedeVerEquipo } from "@/lib/pipeline-acceso"
import {
  aprobarDocumentoAlcance,
  crearDocumentoAlcance,
  crearNuevaVersionDocumento,
  descargarPdfDocumentoAlcance,
  enviarAprobacionDocumento,
  getDocumentoAlcance,
  listDocumentosAlcance,
  reabrirDocumentoAlcance,
  rechazarDocumentoAlcance,
} from "@/lib/api/documento-alcance"
import {
  documentoEditable,
  documentoUsable,
  documentoVigente,
  generacionEnCurso,
  ordenarVersiones,
} from "@/lib/documento-alcance"
import {
  accionesDocumentoVisibles,
  mensajeSinAccionDocumento,
  type AccionDocumentoAlcance,
} from "@/lib/documento-alcance-transiciones"
import { formatDateTime } from "@/lib/datetime-local"
import type { ConfiguracionGeneral } from "@/types/configuracion-general"
import type { DocumentoAlcance } from "@/types/documento-alcance"
import type { Perfil } from "@/types/perfil"

const ACCION_LABEL: Record<AccionDocumentoAlcance, string> = {
  enviar: "Pedir aprobación",
  aprobar: "Aprobar",
  rechazar: "Rechazar",
  reabrir: "Reabrir",
  nueva_version: "Nueva versión",
  descargar_pdf: "Descargar PDF",
}

const SIN_CONFIRMAR =
  "No pudimos confirmar si el cambio quedó. Revisa el estado del documento antes de repetirlo."

export function DocumentoAlcanceSection({
  cotizacionId,
  perfil,
  ejecutivoId,
  config,
  requiereDocumento,
  documentoIdInicial,
  volver,
  onListaChange,
  clienteNombre,
  lineasResumen,
}: {
  cotizacionId: string
  perfil: Perfil
  /** Quien lleva la venta. */
  ejecutivoId: string
  config: ConfiguracionGeneral | null
  requiereDocumento: boolean
  documentoIdInicial?: string | null
  /** Se muestra junto a las decisiones. */
  volver?: ReactNode
  onListaChange?: (docs: DocumentoAlcance[]) => void
  clienteNombre?: string
  lineasResumen?: LineaCotizacionResumen[]
}) {
  const [docs, setDocs] = useState<DocumentoAlcance[] | null>(null)
  const [abiertoId, setAbiertoId] = useState<string | null>(documentoIdInicial ?? null)
  const [abierto, setAbierto] = useState<DocumentoAlcance | null>(null)
  const [draft, setDraft] = useState<DocumentoAlcanceDraft | null>(null)
  const [creando, setCreando] = useState(false)
  const [accionPendiente, setAccionPendiente] = useState<AccionDocumentoAlcance | null>(null)
  const [reabrirOpen, setReabrirOpen] = useState(false)
  // Último valor de la lista y del callback del padre, para leerlos al abrir un documento sin que su cambio vuelva a
  // disparar la carga (la carga misma actualiza la lista). Se sincronizan después de cada render.
  const docsRef = useRef(docs)
  const onListaChangeRef = useRef(onListaChange)
  useEffect(() => {
    docsRef.current = docs
    onListaChangeRef.current = onListaChange
  })

  function publicarLista(next: DocumentoAlcance[]) {
    setDocs(next)
    onListaChange?.(next)
  }

  async function reloadLista(preferId?: string | null) {
    const rows = ordenarVersiones(await listDocumentosAlcance(cotizacionId))
    publicarLista(rows)
    const preferido =
      (preferId && rows.find((row) => row.id === preferId)) ||
      (abiertoId && rows.find((row) => row.id === abiertoId)) ||
      (documentoIdInicial && rows.find((row) => row.id === documentoIdInicial)) ||
      rows.find((row) => generacionEnCurso(row)) ||
      documentoVigente(rows)
    setAbiertoId(preferido?.id ?? null)
    return rows
  }

  useEffect(() => {
    void reloadLista(documentoIdInicial).catch((error: unknown) => {
      toast.error(error instanceof Error ? error.message : "No se pudieron cargar los documentos de alcance.")
      // No se sabe qué hay: la cotización conserva lo que ya había leído.
      setDocs([])
    })
    // Solo al montar / cambiar de cotización.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cotizacionId])

  useEffect(() => {
    if (!abiertoId) {
      setAbierto(null)
      setDraft(null)
      return
    }
    let cancelled = false
    const cached = docsRef.current?.find((row) => row.id === abiertoId)
    if (cached) {
      setAbierto(cached)
      setDraft(draftDesdeDocumento(cached))
    }
    void getDocumentoAlcance(abiertoId)
      .then((row) => {
        if (cancelled) {
          return
        }
        setAbierto(row)
        setDraft(draftDesdeDocumento(row))
        setDocs((prev) => {
          if (!prev) {
            return prev
          }
          const next = prev.some((item) => item.id === row.id)
            ? prev.map((item) => (item.id === row.id ? row : item))
            : [...prev, row]
          onListaChangeRef.current?.(next)
          return next
        })
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          toast.error(error instanceof Error ? error.message : "No se pudo abrir el documento.")
        }
      })
    return () => {
      cancelled = true
    }
  }, [abiertoId])

  async function generar(opts?: { generarIa?: boolean }) {
    const reintento = abierto?.generacion_ia_estado === "fallido"
    setCreando(true)
    try {
      const creado = await crearDocumentoAlcance(cotizacionId, opts)
      // Al reintentar, el servidor reutiliza el documento que ya está abierto.
      setAbierto((prev) => (prev?.id === creado.id ? creado : prev))
      await reloadLista(creado.id).catch(() => toast.error(SIN_PANTALLA))
      if (opts?.generarIa === false) {
        toast.success("Documento en blanco listo. Escribe tú o usa el copiloto en cada paso.")
      } else {
        toast.success("Generando el borrador. Suele tardar entre 10 y 20 segundos.")
      }
    } catch (error) {
      const incierto = sinConfirmar(error)
      if (incierto) {
        toast.error(
          reintento
            ? SIN_CONFIRMAR
            : "No pudimos confirmar si el documento se creó. Revisa si ya aparece antes de repetirlo.",
        )
      } else {
        toast.error(error instanceof Error ? error.message : "No se pudo generar el documento.")
      }
      if (incierto || esConflicto(error)) {
        const rows = await reloadLista().catch(() => [])
        setAbierto((prev) => rows.find((row) => row.id === prev?.id) ?? prev)
      }
    } finally {
      setCreando(false)
    }
  }

  /** 409: otra petición ya cambió el documento. Se trae el estado real y se avisa. */
  async function recargarTrasConflicto(id: string, detail: string) {
    toast.error(detail)
    try {
      const row = await getDocumentoAlcance(id)
      setAbierto(row)
      setDraft(draftDesdeDocumento(row))
      await reloadLista(row.id)
    } catch {
      /* el aviso ya se mostró; la lista se recarga en la próxima acción */
    }
  }

  async function ejecutar(accion: AccionDocumentoAlcance) {
    if (!abierto) {
      return
    }
    if (accion === "reabrir") {
      setReabrirOpen(true)
      return
    }
    if (accion === "descargar_pdf") {
      setAccionPendiente(accion)
      try {
        await descargarPdfDocumentoAlcance(abierto.id)
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "No se pudo descargar el PDF.")
      } finally {
        setAccionPendiente(null)
      }
      return
    }
    setAccionPendiente(accion)
    try {
      const row =
        accion === "enviar"
          ? await enviarAprobacionDocumento(abierto.id)
          : accion === "aprobar"
            ? await aprobarDocumentoAlcance(abierto.id)
            : accion === "rechazar"
              ? await rechazarDocumentoAlcance(abierto.id)
              : await crearNuevaVersionDocumento(abierto.id)
      setAbierto(row)
      setDraft(draftDesdeDocumento(row))
      const aviso = avisoAlEjecutivo(row.aviso_enviado, perfil.id === ejecutivoId)
      if (accion === "aprobar") {
        toast.success(frases("Documento aprobado. El PDF ya está listo.", aviso))
      } else if (accion === "rechazar") {
        toast.success(frases("El documento no quedó aprobado.", aviso))
      } else if (accion === "nueva_version") {
        toast.success("Nueva versión creada a partir de esta.")
      }
      await reloadLista(row.id).catch(() => toast.error(SIN_PANTALLA))
    } catch (error) {
      if (sinConfirmar(error)) {
        await recargarTrasConflicto(abierto.id, SIN_CONFIRMAR)
        return
      }
      if (esConflicto(error)) {
        await recargarTrasConflicto(abierto.id, error.message)
        return
      }
      toast.error(error instanceof Error ? error.message : "No se pudo completar la acción.")
    } finally {
      setAccionPendiente(null)
    }
  }

  async function confirmarReabrir() {
    if (!abierto) {
      return
    }
    setAccionPendiente("reabrir")
    try {
      const row = await reabrirDocumentoAlcance(abierto.id)
      setAbierto(row)
      setDraft(draftDesdeDocumento(row))
      setReabrirOpen(false)
      toast.success("Documento reabierto. Volvió a borrador.")
      await reloadLista(row.id).catch(() => toast.error(SIN_PANTALLA))
    } catch (error) {
      if (sinConfirmar(error)) {
        setReabrirOpen(false)
        await recargarTrasConflicto(abierto.id, SIN_CONFIRMAR)
        return
      }
      if (esConflicto(error)) {
        setReabrirOpen(false)
        await recargarTrasConflicto(abierto.id, error.message)
        return
      }
      toast.error(error instanceof Error ? error.message : "No se pudo reabrir el documento.")
    } finally {
      setAccionPendiente(null)
    }
  }

  const lista = docs ?? []
  const sinDocs = docs !== null && lista.length === 0
  const puedeGenerar = lista.every((row) => !documentoUsable(row))
  const editable = documentoEditable(abierto)
  const acciones = abierto ? accionesDocumentoVisibles(perfil, abierto) : []

  return (
    <section id="documento-alcance" className="space-y-4 surface-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-section">Documento de alcance</h3>
          {requiereDocumento && !lista.some((row) => row.estado === "aprobado") ? (
            <p className="mt-1 text-kicker">
              Hace falta un Documento de Alcance aprobado para enviar esta cotización.
            </p>
          ) : (
            <p className="mt-1 text-kicker">
              Borrador para el cliente. La IA lo arma; tú lo editas y un supervisor lo aprueba.
            </p>
          )}
        </div>
        {puedeGenerar ? (
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" className="max-sm:h-11" disabled={creando} onClick={() => void generar()}>
              {creando ? <Loader2 className="size-4 animate-spin" /> : null}
              Generar con IA
            </Button>
            <Button
              type="button"
              size="sm"
              className="max-sm:h-11"
              variant="outline"
              disabled={creando}
              onClick={() => void generar({ generarIa: false })}
            >
              Empezar en blanco
            </Button>
          </div>
        ) : null}
      </div>

      {docs == null ? (
        <DocumentoAlcanceSectionSkeleton />
      ) : sinDocs ? (
        <EmptyState
          icon={ScrollText}
          title="Sin documento de alcance"
          body="Se arma con las líneas de esta cotización. La IA escribe un borrador; después lo editas."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button type="button" variant="ghost" size="sm" className="max-sm:h-11" disabled={creando} onClick={() => void generar()}>
                Generar con IA
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="max-sm:h-11"
                disabled={creando}
                onClick={() => void generar({ generarIa: false })}
              >
                Empezar en blanco
              </Button>
            </div>
          }
        />
      ) : (
        <>
          {abiertoId ? (
            <DocumentoAlcanceVersiones
              documentoId={abiertoId}
              recarga={lista.map((row) => `${row.id}:${row.estado}`).join(",")}
              onAbrir={setAbiertoId}
            />
          ) : null}

          {abierto && draft ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <DocumentoAlcanceEstadoBadge estado={abierto.estado} />
                <span className="text-kicker">
                  v{abierto.version}
                  {abierto.creado_por_nombre ? ` · ${abierto.creado_por_nombre}` : ""}
                  {` · ${formatDateTime(abierto.created_at)}`}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {acciones
                  .filter((accion) => accion !== "enviar")
                  .map((accion) => (
                  <Button
                    key={accion}
                    type="button"
                    size="sm"
                    className="max-sm:h-11"
                    variant={accion === "rechazar" || accion === "reabrir" ? "outline" : "default"}
                    disabled={accionPendiente != null}
                    onClick={() => void ejecutar(accion)}
                  >
                    {accionPendiente === accion ? <Loader2 className="size-4 animate-spin" /> : null}
                    {accionPendiente === "aprobar" && accion === "aprobar"
                      ? "Aprobando…"
                      : ACCION_LABEL[accion]}
                  </Button>
                ))}
              </div>
              {acciones.length === 0 ? (
                <p className="text-kicker">{mensajeSinAccionDocumento(abierto, perfil)}</p>
              ) : null}
              {volver}
              <DocumentoAlcanceWizard
                key={abierto.id}
                documento={abierto}
                draft={draft}
                editable={editable}
                puedeAprobar={puedeVerEquipo(perfil)}
                clienteNombre={clienteNombre ?? "tu cliente"}
                lineas={lineasResumen ?? []}
                config={config}
                onDraftChange={setDraft}
                onDocumentoChange={(row) => {
                  setAbierto(row)
                  setDocs((prev) => {
                    if (!prev) {
                      return prev
                    }
                    const next = prev.map((item) => (item.id === row.id ? row : item))
                    onListaChange?.(next)
                    return next
                  })
                }}
                onGuardado={(row) => {
                  void reloadLista(row.id).catch(() => toast.error(SIN_PANTALLA))
                }}
                onNuevaVersionTrasWord={(nueva) => {
                  setAbiertoId(nueva.id)
                  void reloadLista(nueva.id).catch(() => toast.error(SIN_PANTALLA))
                }}
                onSolicitarGeneracion={async () => {
                  if (generacionEnCurso(abierto)) {
                    return
                  }
                  if (
                    abierto.generacion_ia_estado === "fallido" &&
                    !abierto.objetivo &&
                    !abierto.alcance_funcional?.length
                  ) {
                    await generar()
                  }
                }}
              />
            </>
          ) : null}
        </>
      )}

      <Dialog open={reabrirOpen} onOpenChange={setReabrirOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reabrir documento</DialogTitle>
            <DialogDescription>
              Reabrir invalida la aprobación y el PDF fijo. El documento vuelve a borrador.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" className="max-sm:h-11" variant="outline" onClick={() => setReabrirOpen(false)}>
              Cancelar
            </Button>
            <Button
              type="button"
              className="max-sm:h-11"
              disabled={accionPendiente === "reabrir"}
              onClick={() => void confirmarReabrir()}
            >
              {accionPendiente === "reabrir" ? <Loader2 className="size-4 animate-spin" /> : null}
              Reabrir
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  )
}

