import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"

import { useRegional } from "@/hooks/use-regional"
import { useVendeAPersonas } from "@/hooks/use-vende-a-personas"
import { ContactoBuscador } from "@/components/contactos/ContactoBuscador"
import { ContratoLineasEditor } from "@/components/contratos/ContratoLineasEditor"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { SearchCombobox } from "@/components/ui/search-combobox"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { createContrato } from "@/lib/api/contrato-recurrente"
import { listContactos } from "@/lib/api/contacto"
import { listEmpresas } from "@/lib/api/empresa"
import { listOportunidadesLookup } from "@/lib/api/oportunidad"
import { nombreCliente } from "@/lib/cliente"
import {
  lineaBorradorVacia,
  enfocarMontoLinea,
  validarLineasBorrador,
  type ErrorMontoLinea,
  type ContratoLineaBorrador,
} from "@/lib/contrato-lineas-borrador"
import { escapeCierraLista } from "@/lib/lista-abierta"
import { oportunidadNombreLibre } from "@/lib/oportunidad-presentacion"
import type { CategoriaServicio } from "@/types/categoria-servicio"
import type { Contacto, ContactoElegido } from "@/types/contacto"
import type { ContratoRecurrenteDetalle } from "@/types/contrato-recurrente"
import type { Empresa } from "@/types/empresa"
import type { Oportunidad, OportunidadKanban } from "@/types/oportunidad"
import type { Servicio } from "@/types/servicio"

const NUEVA_OPORTUNIDAD = "__nueva__"

/** `sinConfirmar`: puede que el contrato ya exista. No se crea otro hasta comprobarlo. */
export type FalloContrato = { mensaje: string; sinConfirmar: boolean }

/** El contrato de una venta ya ganada: cliente y oportunidad quedan fijas y hay salidas sin crear nada. */
export type VentaSinContrato = {
  oportunidad: OportunidadKanban
  lineas: ContratoLineaBorrador[]
  aviso: string | null
  /** Con lo que se abre: no se pudo comprobar si ya tiene contrato. */
  fallo: FalloContrato | null
  /** Los tres devuelven lo que se muestra en el diálogo; `null` si no hay nada que mostrar o ya no está abierto. */
  onPagoUnico: () => Promise<FalloContrato | null>
  onFallo: (error: unknown) => Promise<FalloContrato | null>
  onComprobar: (actual: FalloContrato) => Promise<FalloContrato | null>
}

export function ContratoNuevoDialog({
  open,
  servicios,
  categorias,
  venta,
  onCreated,
  onCancel,
}: {
  open: boolean
  servicios: Servicio[]
  categorias: CategoriaServicio[]
  venta?: VentaSinContrato
  onCreated: (contrato: ContratoRecurrenteDetalle) => void
  onCancel: () => void
}) {
  const { nombre_impuesto: impuesto } = useRegional()
  const [empresas, setEmpresas] = useState<Pick<Empresa, "id" | "nombre">[]>(
    venta?.oportunidad.empresa ? [venta.oportunidad.empresa] : [],
  )
  const [oportunidades, setOportunidades] = useState<Oportunidad[]>(venta ? [venta.oportunidad] : [])
  const [contactos, setContactos] = useState<ContactoElegido[]>([])
  const [empresaId, setEmpresaId] = useState(venta?.oportunidad.empresa_id ?? "")
  const [contacto, setContacto] = useState<ContactoElegido | null>(venta?.oportunidad.contacto ?? null)
  const contactoId = contacto?.id ?? ""
  const [oportunidadId, setOportunidadId] = useState(venta?.oportunidad.id ?? NUEVA_OPORTUNIDAD)
  const [nombre, setNombre] = useState(
    venta ? (oportunidadNombreLibre(venta.oportunidad.nombre) ?? nombreCliente(venta.oportunidad)) : "",
  )
  const [fechaInicio, setFechaInicio] = useState("")
  const [fechaFin, setFechaFin] = useState("")
  const [notas, setNotas] = useState("")
  const [lineas, setLineas] = useState<ContratoLineaBorrador[]>(() => venta?.lineas ?? [lineaBorradorVacia()])
  const [enviando, setEnviando] = useState(false)
  const [errorMonto, setErrorMonto] = useState<ErrorMontoLinea | null>(null)
  const [fallo, setFallo] = useState<FalloContrato | null>(venta?.fallo ?? null)
  const pie = useRef<HTMLDivElement>(null)
  const deVenta = venta !== undefined
  const deVentaAPersona = deVenta && !venta.oportunidad.empresa_id
  const empresaOpcional = useVendeAPersonas() && !deVenta
  const sinEmpresa = !empresaId
  /** Sin empresa puede ser cualquier persona: se busca en el servidor. Con empresa basta la lista de los suyos. */
  const buscaContacto = sinEmpresa && empresaOpcional
  const enfocarContacto = useRef(false)

  useEffect(() => {
    if (!open || deVenta) {
      return
    }
    let cancelled = false
    void Promise.all([listEmpresas(), listOportunidadesLookup()])
      .then(([empresasRows, oportunidadesRows]) => {
        if (!cancelled) {
          setEmpresas(empresasRows)
          setOportunidades(oportunidadesRows)
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          toast.error(error instanceof Error ? error.message : "No se pudieron cargar las empresas.")
        }
      })
    return () => {
      cancelled = true
    }
  }, [open, deVenta])

  useEffect(() => {
    if (!open || !empresaId) {
      setContactos([])
      return
    }
    let cancelled = false
    void listContactos({ empresa_id: empresaId })
      .then((rows) => {
        if (!cancelled) {
          setContactos(rows)
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          toast.error(error instanceof Error ? error.message : "No se pudieron cargar los contactos.")
        }
      })
    return () => {
      cancelled = true
    }
  }, [empresaId, open])

  // Al proponer la empresa, el buscador da paso a la lista de esa empresa: el foco sigue en «Contacto».
  useEffect(() => {
    if (enfocarContacto.current) {
      enfocarContacto.current = false
      document.getElementById("contrato-contacto")?.focus()
    }
  }, [empresaId])

  useEffect(() => {
    if (fallo) {
      pie.current?.scrollIntoView({ block: "nearest" })
    }
  }, [fallo])

  // El contacto de la venta puede no estar asociado a la empresa.
  const contactosVisibles =
    venta && !contactos.some((row) => row.id === venta.oportunidad.contacto_id)
      ? [venta.oportunidad.contacto, ...contactos]
      : contactos
  const oportunidadesCliente = oportunidades.filter((row) =>
    sinEmpresa ? !row.empresa_id && row.contacto_id === contactoId : row.empresa_id === empresaId,
  )

  function elegirEmpresa(id: string) {
    if (id !== empresaId) {
      setEmpresaId(id)
      // Al quitarla vendiendo a personas, se le vende a quien ya estaba elegido.
      if (id || !empresaOpcional) {
        setContactos([])
        setContacto(null)
      }
      setOportunidadId(NUEVA_OPORTUNIDAD)
    }
  }

  function elegirPersona(persona: Contacto | null) {
    setContacto(persona)
    // Las oportunidades que se ofrecen son las de la persona.
    setOportunidadId(NUEVA_OPORTUNIDAD)
    // Se propone la empresa del contacto, a la vista: quien le vende a la persona la quita.
    if (persona?.empresa_id && empresas.some((row) => row.id === persona.empresa_id)) {
      setEmpresaId(persona.empresa_id)
      setContactos([persona])
      enfocarContacto.current = true
    }
  }

  function reset() {
    setEmpresaId("")
    setContacto(null)
    setOportunidadId(NUEVA_OPORTUNIDAD)
    setNombre("")
    setFechaInicio("")
    setFechaFin("")
    setNotas("")
    setLineas([lineaBorradorVacia()])
    setErrorMonto(null)
  }

  function cerrar() {
    if (venta) {
      if (!enviando) {
        onCancel()
      }
      return
    }
    reset()
    onCancel()
  }

  async function resolver(accion: () => Promise<FalloContrato | null>) {
    setEnviando(true)
    setFallo(await accion())
    setEnviando(false)
  }

  async function pagoUnico(deLaVenta: VentaSinContrato) {
    const nuevo = await deLaVenta.onPagoUnico()
    // Que esto falle no aclara si el contrato ya existe: sigue bloqueado hasta comprobarlo.
    return nuevo && { ...nuevo, sinConfirmar: nuevo.sinConfirmar || Boolean(fallo?.sinConfirmar) }
  }

  async function guardar() {
    if (fallo?.sinConfirmar) {
      return
    }
    const faltaEmpresa = sinEmpresa && !deVentaAPersona && !empresaOpcional
    if (faltaEmpresa || !contactoId) {
      toast.error(empresaOpcional ? "Elige el contacto." : "Elige la empresa y el contacto.")
      return
    }
    if (!nombre.trim()) {
      toast.error("Pon un nombre al contrato.")
      return
    }
    if (!fechaInicio || !fechaFin) {
      toast.error("Elige fecha de inicio y de fin.")
      return
    }
    if (fechaFin < fechaInicio) {
      toast.error("La fecha de fin no puede ser anterior a la de inicio.")
      return
    }
    const validadas = validarLineasBorrador(lineas)
    if ("error" in validadas) {
      if (validadas.key) {
        setErrorMonto({ key: validadas.key, mensaje: validadas.error })
        enfocarMontoLinea(validadas.key)
      } else {
        toast.error(validadas.error)
      }
      return
    }
    setFallo(null)
    setEnviando(true)
    try {
      const contrato = await createContrato({
        empresa_id: empresaId || null,
        contacto_id: contactoId,
        oportunidad_id: oportunidadId === NUEVA_OPORTUNIDAD ? null : oportunidadId,
        nombre,
        fecha_inicio: fechaInicio,
        fecha_fin: fechaFin,
        notas,
        lineas: validadas.lineas,
      })
      if (!venta) {
        reset()
      }
      onCreated(contrato)
    } catch (error) {
      if (venta) {
        setFallo(await venta.onFallo(error))
        return
      }
      toast.error(error instanceof Error ? error.message : "No se pudo crear el contrato.")
    } finally {
      setEnviando(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          cerrar()
        }
      }}
    >
      <DialogContent
        className="max-h-[90svh] overflow-y-auto sm:max-w-2xl"
        onOpenAutoFocus={(event) => {
          if (empresaOpcional) {
            // Enfocar «Empresa» abre su lista, que tapa el contacto: lo único obligatorio.
            event.preventDefault()
            ;(event.currentTarget as HTMLElement).focus()
          }
        }}
        onEscapeKeyDown={escapeCierraLista}
      >
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            void guardar()
          }}
        >
          <DialogHeader>
            <DialogTitle className="pr-8">
              {venta ? "Crear el contrato de la venta" : "Nuevo contrato de servicio recurrente"}
            </DialogTitle>
            <DialogDescription>
              {venta ? "La venta ya está ganada. Si no se cobra cada mes, elige «Es un pago único». " : null}
              Cada mes de vigencia genera una cotización en «Por facturar» con estas líneas. Montos
              sin {impuesto}.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            {deVentaAPersona ? null : (
              <div className="sm:col-span-2">
                <SearchCombobox
                  id="contrato-empresa"
                  label={empresaOpcional ? "Empresa (opcional)" : "Empresa"}
                  placeholder="Buscar empresa"
                  value={empresaId}
                  onChange={elegirEmpresa}
                  options={empresas.map((row) => ({ value: row.id, label: row.nombre }))}
                  fieldLabel="Empresa"
                  keepFocusAfterChoose
                  disabled={enviando || deVenta}
                />
              </div>
            )}
            <div className="flex flex-col gap-2">
              <Label htmlFor="contrato-contacto">Contacto</Label>
              {buscaContacto ? (
                <ContactoBuscador
                  id="contrato-contacto"
                  elegido={contacto}
                  onElegir={elegirPersona}
                  disabled={enviando}
                />
              ) : (
                <Select
                  value={contactoId || undefined}
                  onValueChange={(id) => setContacto(contactosVisibles.find((row) => row.id === id) ?? null)}
                  disabled={enviando || sinEmpresa}
                >
                  <SelectTrigger id="contrato-contacto">
                    <SelectValue
                      placeholder={
                        sinEmpresa
                          ? "Primero elige la empresa"
                          : contactosVisibles.length === 0
                            ? "La empresa no tiene contactos"
                            : "Elige un contacto"
                      }
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {contactosVisibles.map((row) => (
                      <SelectItem key={row.id} value={row.id}>
                        {row.nombre_completo}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="contrato-oportunidad">Oportunidad</Label>
              <Select
                value={oportunidadId}
                onValueChange={setOportunidadId}
                disabled={enviando || deVenta || (sinEmpresa && !contactoId)}
              >
                <SelectTrigger id="contrato-oportunidad">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NUEVA_OPORTUNIDAD}>Crear una oportunidad ganada</SelectItem>
                  {oportunidadesCliente.map((row) => (
                    <SelectItem key={row.id} value={row.id}>
                      {row.nombre ?? "Oportunidad sin nombre"}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-2 sm:col-span-2">
              <Label htmlFor="contrato-nombre">Nombre del contrato</Label>
              <Input
                id="contrato-nombre"
                value={nombre}
                onChange={(event) => setNombre(event.target.value)}
                placeholder="Soporte mensual 2027"
                disabled={enviando}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="contrato-inicio">Inicio</Label>
              <Input
                id="contrato-inicio"
                type="date"
                value={fechaInicio}
                onChange={(event) => setFechaInicio(event.target.value)}
                disabled={enviando}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="contrato-fin">Fin</Label>
              <Input
                id="contrato-fin"
                type="date"
                value={fechaFin}
                min={fechaInicio || undefined}
                onChange={(event) => setFechaFin(event.target.value)}
                disabled={enviando}
              />
            </div>
            <div className="flex flex-col gap-2 sm:col-span-2">
              <Label htmlFor="contrato-notas">Notas (opcional)</Label>
              <Textarea
                id="contrato-notas"
                value={notas}
                onChange={(event) => setNotas(event.target.value)}
                rows={2}
                disabled={enviando}
              />
            </div>
          </div>
          <div className="space-y-2">
            <p className="text-ui-medium">Líneas</p>
            {venta?.aviso ? <p className="text-kicker text-warning">{venta.aviso}</p> : null}
            <ContratoLineasEditor
              lineas={lineas}
              onChange={(siguientes) => {
                setLineas(siguientes)
                setErrorMonto(null)
              }}
              errorMonto={errorMonto}
              servicios={servicios}
              categorias={categorias}
              disabled={enviando}
            />
          </div>
          <div ref={pie} className="grid scroll-mb-4 gap-4">
            {fallo ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p role="alert" className="text-kicker text-destructive">
                  {fallo.mensaje}
                </p>
                {venta && fallo.sinConfirmar ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={enviando}
                    onClick={() => void resolver(() => venta.onComprobar(fallo))}
                  >
                    Comprobar otra vez
                  </Button>
                ) : null}
              </div>
            ) : null}
            <DialogFooter>
              <Button type="button" variant="outline" disabled={deVenta && enviando} onClick={cerrar}>
                {venta ? "Después" : "Cancelar"}
              </Button>
              {venta ? (
                <Button
                  type="button"
                  variant="outline"
                  disabled={enviando}
                  onClick={() => void resolver(() => pagoUnico(venta))}
                >
                  Es un pago único
                </Button>
              ) : null}
              <Button type="submit" disabled={enviando || fallo?.sinConfirmar}>
                Crear contrato
              </Button>
            </DialogFooter>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
