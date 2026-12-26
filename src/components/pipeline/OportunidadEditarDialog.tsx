import { useEffect, useMemo, useState } from "react"

import { ContactoBuscador } from "@/components/contactos/ContactoBuscador"
import { CampoPropioInput } from "@/components/pipeline/CamposPropios"
import { CategoriaInteresPicker } from "@/components/pipeline/CategoriaInteresPicker"
import { EmpresaCampo } from "@/components/pipeline/EmpresaCampo"
import { CampoMontoTexto } from "@/components/campo-monto-texto"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useVendeAPersonas } from "@/hooks/use-vende-a-personas"
import { FECHA_A_MEDIAS, fechaAMedias, leerCampo, textoEditableCampo } from "@/lib/campos-propios"
import { escapeCierraLista } from "@/lib/lista-abierta"
import { leerMonto, mensajeMonto, textoEditableMonto } from "@/lib/monto-escrito"
import type { CategoriaServicio } from "@/types/categoria-servicio"
import type { Contacto, ContactoElegido } from "@/types/contacto"
import type { Empresa } from "@/types/empresa"
import type { OportunidadKanban, OportunidadUpdate } from "@/types/oportunidad"
import type { CampoOportunidad, PropiedadesCustom } from "@/types/requisitos"

type Draft = {
  nombre: string
  contacto: ContactoElegido | null
  empresa_id: string
  valor_referencial: string
  categoria_interes_id: string | null
  /** Texto de los campos propios por clave. */
  propios: Record<string, string>
}

function draftDesde(oportunidad: OportunidadKanban): Draft {
  return {
    nombre: oportunidad.nombre ?? "",
    contacto: oportunidad.contacto,
    empresa_id: oportunidad.empresa_id ?? "",
    valor_referencial:
      oportunidad.valor_referencial != null ? textoEditableMonto(oportunidad.valor_referencial) : "",
    categoria_interes_id: oportunidad.categoria_interes_id,
    propios: textosPropios(oportunidad),
  }
}

function textosPropios(oportunidad: OportunidadKanban): Record<string, string> {
  return Object.fromEntries(
    Object.entries(oportunidad.propiedades_custom ?? {}).map(([clave, valor]) => [clave, textoEditableCampo(valor)]),
  )
}

export function OportunidadEditarDialog({
  open,
  enviando,
  oportunidad,
  empresas,
  categorias,
  campos = [],
  onConfirm,
  onCancel,
}: {
  open: boolean
  enviando: boolean
  oportunidad: OportunidadKanban | null
  empresas: Empresa[]
  categorias: CategoriaServicio[]
  /** Campos propios de la empresa: solo se editan los activos. */
  campos?: CampoOportunidad[]
  onConfirm: (input: OportunidadUpdate) => void
  onCancel: () => void
}) {
  const vendeAPersonas = useVendeAPersonas()
  // Una que ya no tiene empresa se sigue pudiendo guardar así, aunque ya no se venda a personas.
  const sinEmpresa = vendeAPersonas || (oportunidad != null && oportunidad.empresa_id == null)
  const [draft, setDraft] = useState<Draft>({
    nombre: "",
    contacto: null,
    empresa_id: "",
    valor_referencial: "",
    categoria_interes_id: null,
    propios: {},
  })
  const [errorValor, setErrorValor] = useState<string | null>(null)
  const [erroresPropios, setErroresPropios] = useState<Record<string, string>>({})
  const activos = campos.filter((campo) => campo.activo)
  const empresasOpciones = useMemo(() => {
    const actual = oportunidad?.empresa
    if (!actual || empresas.some((row) => row.id === actual.id)) {
      return empresas
    }
    return [actual, ...empresas]
  }, [empresas, oportunidad])

  // Si la ficha se recarga con el diálogo abierto, no pisa lo que se está escribiendo.
  const oportunidadId = oportunidad?.id
  useEffect(() => {
    if (open && oportunidad) {
      setDraft(draftDesde(oportunidad))
      setErrorValor(null)
      setErroresPropios({})
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, oportunidadId])

  function elegirContacto(contacto: Contacto | null) {
    setDraft((prev) => ({
      ...prev,
      contacto,
      empresa_id: contacto?.empresa_id ?? prev.empresa_id,
    }))
  }

  const puedeGuardar =
    draft.contacto !== null && (sinEmpresa || draft.empresa_id !== "") && !enviando

  function confirmar() {
    if (!puedeGuardar || !draft.contacto) {
      return
    }
    const texto = draft.valor_referencial.trim()
    // Sin tocar el campo se envía el número guardado: un monto con tres decimales (5.125) no se puede releer del texto.
    const original = oportunidad?.valor_referencial ?? null
    const originalTexto = original != null ? textoEditableMonto(original) : null
    let valor: number | null = null
    if (texto !== "") {
      const leido = original != null && texto === originalTexto ? { valor: original } : leerMonto(texto)
      if (leido.valor === null) {
        // Ambiguo o mal escrito: no se adivina; se dice cómo escribirlo y el foco vuelve al campo.
        setErrorValor(mensajeMonto(texto))
        document.getElementById("opp-edit-valor")?.focus()
        return
      }
      valor = leido.valor
    }
    // Solo lo que cambió: lo que no se tocó no se vuelve a validar, y un servidor anterior no recibe la clave.
    const originales = oportunidad ? textosPropios(oportunidad) : {}
    const propios: PropiedadesCustom = {}
    const errores: Record<string, string> = {}
    for (const campo of activos) {
      if (fechaAMedias(`opp-edit-campo-${campo.clave}`)) {
        errores[campo.clave] = FECHA_A_MEDIAS
        continue
      }
      const escrito = draft.propios[campo.clave] ?? ""
      if (escrito === (originales[campo.clave] ?? "")) {
        continue
      }
      const leido = leerCampo(campo, escrito)
      if (leido.error) {
        errores[campo.clave] = leido.error
      }
      propios[campo.clave] = leido.valor
    }
    setErroresPropios(errores)
    const primero = activos.find((campo) => errores[campo.clave])
    if (primero) {
      document.getElementById(`opp-edit-campo-${primero.clave}`)?.focus()
      return
    }
    onConfirm({
      nombre: draft.nombre.trim() ? draft.nombre.trim() : null,
      contacto_id: draft.contacto.id,
      empresa_id: draft.empresa_id || null,
      valor_referencial: valor,
      categoria_interes_id: draft.categoria_interes_id,
      ...(Object.keys(propios).length > 0 ? { propiedades_custom: propios } : {}),
    })
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          if (enviando) {
            return
          }
          onCancel()
        }
      }}
    >
      <DialogContent
        className="max-h-[90svh] overflow-y-auto rounded-2xl shadow-modal sm:max-w-lg"
        onEscapeKeyDown={escapeCierraLista}
      >
        <DialogHeader>
          <DialogTitle>Editar oportunidad</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="flex flex-col gap-2">
            <Label htmlFor="opp-edit-nombre">Nombre</Label>
            <Input
              id="opp-edit-nombre"
              value={draft.nombre}
              onChange={(event) => setDraft((prev) => ({ ...prev, nombre: event.target.value }))}
              placeholder="Opcional — ej. Renovación anual"
              disabled={enviando}
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="opp-edit-contacto">Contacto</Label>
            <ContactoBuscador
              id="opp-edit-contacto"
              elegido={draft.contacto}
              onElegir={elegirContacto}
              disabled={enviando}
            />
          </div>
          <EmpresaCampo
            id="opp-edit-empresa"
            value={draft.empresa_id}
            empresas={empresasOpciones}
            opcional={sinEmpresa}
            onChange={(empresa_id) => setDraft((prev) => ({ ...prev, empresa_id }))}
          />
          <div className="flex flex-col gap-2">
            <Label htmlFor="opp-edit-valor">Valor estimado</Label>
            <CampoMontoTexto
              id="opp-edit-valor"
              value={draft.valor_referencial}
              onChange={(valor_referencial) => {
                setDraft((prev) => ({ ...prev, valor_referencial }))
                setErrorValor(null)
              }}
              mensaje={errorValor}
              placeholder="Opcional"
            />
            {oportunidad?.valor_cotizado != null ? (
              <p className="text-xs text-muted-foreground">
                El pipeline muestra el valor cotizado. Esto solo cambia el estimado.
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">
                Se muestra como estimado hasta que haya una cotización en firme.
              </p>
            )}
          </div>
          <div className="flex flex-col gap-2">
            <Label>Interés comercial</Label>
            <CategoriaInteresPicker
              categorias={categorias}
              value={draft.categoria_interes_id}
              onChange={(categoria_interes_id) =>
                setDraft((prev) => ({ ...prev, categoria_interes_id }))
              }
              disabled={enviando}
            />
          </div>
          {activos.map((campo) => (
            <div key={campo.clave} className="flex flex-col gap-2">
              <Label htmlFor={`opp-edit-campo-${campo.clave}`}>{campo.etiqueta}</Label>
              <CampoPropioInput
                campo={campo}
                id={`opp-edit-campo-${campo.clave}`}
                value={draft.propios[campo.clave] ?? ""}
                onChange={(texto) => {
                  setDraft((prev) => ({ ...prev, propios: { ...prev.propios, [campo.clave]: texto } }))
                  setErroresPropios((prev) => ({ ...prev, [campo.clave]: "" }))
                }}
                error={erroresPropios[campo.clave] || null}
                disabled={enviando}
              />
            </div>
          ))}
        </div>
        <DialogFooter className="rounded-b-2xl">
          <Button type="button" variant="outline" disabled={enviando} onClick={onCancel}>
            Cancelar
          </Button>
          <Button type="button" disabled={!puedeGuardar} onClick={confirmar}>
            {enviando ? "Guardando…" : "Guardar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
