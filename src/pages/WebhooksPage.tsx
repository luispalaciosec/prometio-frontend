import { useEffect, useState } from "react"
import { Webhook } from "lucide-react"
import { toast } from "sonner"

import { CopyBlock } from "@/components/conectores/CopyBlock"
import { EmptyState } from "@/components/empty-state"
import { PageHeader } from "@/components/page-header"
import { TableSkeleton } from "@/components/skeleton"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  createOrganizacionWebhook,
  deleteOrganizacionWebhook,
  rotarSecretoOrganizacionWebhook,
  listEventosWebhook,
  listOrganizacionWebhooks,
  updateOrganizacionWebhook,
} from "@/lib/api/formulario-config"
import { esUrlHttps, MENSAJE_URL_HTTPS } from "@/lib/url-https"
import {
  EVENTO_WEBHOOK_FORMULARIO,
  type EventoWebhook,
  type EventoWebhookInfo,
  type OrganizacionWebhook,
} from "@/types/organizacion-webhook"

type Draft = {
  id?: string
  evento: EventoWebhook
  url: string
  activo: boolean
}

function draftVacio(): Draft {
  return { evento: EVENTO_WEBHOOK_FORMULARIO, url: "", activo: true }
}

export function WebhooksPage() {
  const [eventos, setEventos] = useState<EventoWebhookInfo[]>([])
  const [rows, setRows] = useState<OrganizacionWebhook[] | null>(null)
  const [errorCarga, setErrorCarga] = useState(false)
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<Draft>(() => draftVacio())
  const [guardando, setGuardando] = useState(false)
  const [secretoNuevo, setSecretoNuevo] = useState<string | null>(null)
  const [rotarId, setRotarId] = useState<string | null>(null)
  const [rotando, setRotando] = useState(false)

  async function reload() {
    try {
      setRows(await listOrganizacionWebhooks())
      setErrorCarga(false)
    } catch {
      toast.error("No se pudieron cargar los webhooks.")
      setErrorCarga(true)
    }
  }

  useEffect(() => {
    void reload()
    listEventosWebhook()
      .then(setEventos)
      .catch(() => toast.error("No se pudo cargar el catálogo de eventos."))
  }, [])

  const infoPorClave = new Map(eventos.map((evento) => [evento.clave as string, evento]))
  const eventoSeleccionado = infoPorClave.get(draft.evento)

  function abrirNuevo() {
    setDraft(draftVacio())
    setOpen(true)
  }

  async function save() {
    const url = draft.url.trim()
    if (!url) {
      toast.error("La URL es obligatoria.")
      return
    }
    if (!esUrlHttps(url)) {
      toast.error(MENSAJE_URL_HTTPS)
      return
    }

    setGuardando(true)
    try {
      if (draft.id) {
        await updateOrganizacionWebhook(draft.id, { url, activo: draft.activo })
        toast.success("Webhook actualizado.")
        setOpen(false)
      } else {
        const created = await createOrganizacionWebhook({
          evento: draft.evento,
          url,
          activo: draft.activo,
        })
        setOpen(false)
        if (created.secreto) {
          setSecretoNuevo(created.secreto)
        }
        toast.success("Webhook creado.")
      }
      await reload()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo guardar el webhook.")
    } finally {
      setGuardando(false)
    }
  }

  async function rotar() {
    if (!rotarId) {
      return
    }
    setRotando(true)
    try {
      const fila = await rotarSecretoOrganizacionWebhook(rotarId)
      setRotarId(null)
      if (fila.secreto) {
        setSecretoNuevo(fila.secreto)
      }
      toast.success("Secreto rotado. El anterior ya no es válido.")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo rotar el secreto.")
    } finally {
      setRotando(false)
    }
  }

  async function remove(id: string) {
    try {
      await deleteOrganizacionWebhook(id)
      toast.success("Webhook eliminado.")
      await reload()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo eliminar el webhook.")
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Webhooks"
        description="Avisos salientes (POST) a otras herramientas cuando ocurre algo en prometIO."
        action={
          <Button type="button" onClick={abrirNuevo}>
            Nuevo webhook
          </Button>
        }
      />
      <p className="max-w-prose text-kicker">
        Cada envío va firmado con HMAC en{" "}
        <span className="font-mono text-micro">X-Prometio-Signature</span>{" "}
        (<span className="font-mono text-micro">sha256=…</span>) con el secreto generado al crear el webhook.
      </p>

      {rows == null && errorCarga ? (
        <div role="alert" className="flex items-center gap-3 text-kicker">
          <span>No se pudieron cargar los webhooks.</span>
          <Button type="button" variant="ghost" size="sm" onClick={() => void reload()}>
            Reintentar
          </Button>
        </div>
      ) : rows == null ? (
        <TableSkeleton />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={Webhook}
          title="Sin webhooks"
          body="Agrega una URL para recibir un aviso cuando ocurra uno de los eventos disponibles."
          action={
            <Button type="button" variant="ghost" size="sm" onClick={abrirNuevo}>
              Nuevo webhook
            </Button>
          }
        />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>URL</TableHead>
              <TableHead>Evento</TableHead>
              <TableHead>Activo</TableHead>
              <TableHead className="w-40 text-right" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell className="max-w-xs truncate text-ui-medium">{row.url}</TableCell>
                <TableCell className="text-ui">
                  {infoPorClave.get(row.evento)?.nombre ?? row.evento}
                  <span className="block font-mono text-kicker text-muted-foreground">{row.evento}</span>
                </TableCell>
                <TableCell>
                  <Badge variant={row.activo ? "success" : "outline"}>
                    {row.activo ? "Sí" : "No"}
                  </Badge>
                </TableCell>
                <TableCell className="text-right">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setDraft({ id: row.id, evento: row.evento, url: row.url, activo: row.activo })
                      setOpen(true)
                    }}
                  >
                    Editar
                  </Button>
                  <Button type="button" variant="ghost" size="sm" onClick={() => setRotarId(row.id)}>
                    Rotar secreto
                  </Button>
                  <Button type="button" variant="ghost" size="sm" onClick={() => void remove(row.id)}>
                    Eliminar
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{draft.id ? "Editar webhook" : "Nuevo webhook"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor="webhook-evento">Evento</Label>
              {draft.id ? (
                <p className="text-ui">{eventoSeleccionado?.nombre ?? draft.evento}</p>
              ) : (
                <Select
                  value={draft.evento}
                  onValueChange={(evento) => setDraft((prev) => ({ ...prev, evento: evento as EventoWebhook }))}
                >
                  <SelectTrigger id="webhook-evento" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {eventos.map((evento) => (
                      <SelectItem key={evento.clave} value={evento.clave}>
                        {evento.nombre}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              {eventoSeleccionado ? (
                <p className="text-kicker text-muted-foreground">{eventoSeleccionado.descripcion}</p>
              ) : null}
              <p className="font-mono text-kicker text-muted-foreground">{draft.evento}</p>
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="webhook-url">URL de destino</Label>
              <Input
                id="webhook-url"
                value={draft.url}
                onChange={(event) => setDraft((prev) => ({ ...prev, url: event.target.value }))}
                placeholder="https://hooks.zapier.com/…"
                aria-invalid={draft.url.trim() !== "" && !esUrlHttps(draft.url)}
              />
              <p className="text-kicker text-muted-foreground">Solo https://.</p>
            </div>
            <label className="flex items-center gap-2 text-kicker">
              <Checkbox
                checked={draft.activo}
                onCheckedChange={(checked) =>
                  setDraft((prev) => ({ ...prev, activo: checked === true }))
                }
              />
              Activo
            </label>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button type="button" disabled={guardando} onClick={() => void save()}>
              {guardando ? "Guardando…" : "Guardar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={secretoNuevo != null} onOpenChange={(next) => !next && setSecretoNuevo(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Secreto del webhook</DialogTitle>
          </DialogHeader>
          <p className="text-kicker text-muted-foreground">
            {secretoNuevo
              ? "Cópialo ahora: no se vuelve a mostrar. El receptor lo usa para verificar el HMAC-SHA256 del cuerpo en la cabecera X-Prometio-Signature (sha256=<hex>). Si lo pierdes, usa «Rotar secreto»."
              : null}
          </p>
          {secretoNuevo ? <CopyBlock label="Secreto HMAC" value={secretoNuevo} /> : null}
          <DialogFooter>
            <Button type="button" onClick={() => setSecretoNuevo(null)}>
              Entendido
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={rotarId != null} onOpenChange={(next) => !next && !rotando && setRotarId(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Rotar secreto</DialogTitle>
          </DialogHeader>
          <p className="text-kicker">
            Se genera un secreto nuevo y el actual deja de valer al instante. Hasta que actualices el receptor, va a
            rechazar los envíos de este webhook.
          </p>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={rotando} onClick={() => setRotarId(null)}>
              Cancelar
            </Button>
            <Button type="button" disabled={rotando} onClick={() => void rotar()}>
              Rotar secreto
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
