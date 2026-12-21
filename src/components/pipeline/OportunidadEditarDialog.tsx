import { useEffect, useMemo, useState } from "react"

import { CategoriaInteresPicker } from "@/components/pipeline/CategoriaInteresPicker"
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { leerMonto, mensajeMonto, textoEditableMonto } from "@/lib/monto-escrito"
import type { CategoriaServicio } from "@/types/categoria-servicio"
import type { Contacto } from "@/types/contacto"
import type { Empresa } from "@/types/empresa"
import type { OportunidadKanban, OportunidadUpdate } from "@/types/oportunidad"

type Draft = {
  nombre: string
  contacto_id: string
  empresa_id: string
  valor_referencial: string
  categoria_interes_id: string | null
}

function draftDesde(oportunidad: OportunidadKanban): Draft {
  return {
    nombre: oportunidad.nombre ?? "",
    contacto_id: oportunidad.contacto_id,
    empresa_id: oportunidad.empresa_id,
    valor_referencial:
      oportunidad.valor_referencial != null ? textoEditableMonto(oportunidad.valor_referencial) : "",
    categoria_interes_id: oportunidad.categoria_interes_id,
  }
}

export function OportunidadEditarDialog({
  open,
  enviando,
  oportunidad,
  contactos,
  empresas,
  categorias,
  onConfirm,
  onCancel,
}: {
  open: boolean
  enviando: boolean
  oportunidad: OportunidadKanban | null
  contactos: Contacto[]
  empresas: Empresa[]
  categorias: CategoriaServicio[]
  onConfirm: (input: OportunidadUpdate) => void
  onCancel: () => void
}) {
  const [draft, setDraft] = useState<Draft>({
    nombre: "",
    contacto_id: "",
    empresa_id: "",
    valor_referencial: "",
    categoria_interes_id: null,
  })
  const [errorValor, setErrorValor] = useState<string | null>(null)
  const contactosOpciones = useMemo(() => {
    if (!oportunidad || contactos.some((row) => row.id === oportunidad.contacto_id)) {
      return contactos
    }
    return [
      { id: oportunidad.contacto_id, nombre_completo: oportunidad.contacto.nombre_completo },
      ...contactos,
    ]
  }, [contactos, oportunidad])
  const empresasOpciones = useMemo(() => {
    if (!oportunidad || empresas.some((row) => row.id === oportunidad.empresa_id)) {
      return empresas
    }
    return [{ id: oportunidad.empresa_id, nombre: oportunidad.empresa.nombre }, ...empresas]
  }, [empresas, oportunidad])

  useEffect(() => {
    if (open && oportunidad) {
      setDraft(draftDesde(oportunidad))
      setErrorValor(null)
    }
  }, [open, oportunidad])

  function elegirContacto(contactoId: string) {
    const contacto = contactos.find((row) => row.id === contactoId)
    setDraft((prev) => ({
      ...prev,
      contacto_id: contactoId,
      empresa_id: contacto?.empresa_id ?? prev.empresa_id,
    }))
  }

  const puedeGuardar =
    draft.contacto_id !== "" && draft.empresa_id !== "" && !enviando

  function confirmar() {
    if (!puedeGuardar) {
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
    onConfirm({
      nombre: draft.nombre.trim() ? draft.nombre.trim() : null,
      contacto_id: draft.contacto_id,
      empresa_id: draft.empresa_id,
      valor_referencial: valor,
      categoria_interes_id: draft.categoria_interes_id,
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
      <DialogContent className="rounded-2xl shadow-modal sm:max-w-lg">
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
            <Select value={draft.contacto_id || undefined} onValueChange={elegirContacto}>
              <SelectTrigger id="opp-edit-contacto">
                <SelectValue placeholder="Elige un contacto" />
              </SelectTrigger>
              <SelectContent>
                {contactosOpciones.map((row) => (
                  <SelectItem key={row.id} value={row.id}>
                    {row.nombre_completo}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="opp-edit-empresa">Empresa</Label>
            <Select
              value={draft.empresa_id || undefined}
              onValueChange={(value) => setDraft((prev) => ({ ...prev, empresa_id: value }))}
            >
              <SelectTrigger id="opp-edit-empresa">
                <SelectValue placeholder="Elige una empresa" />
              </SelectTrigger>
              <SelectContent>
                {empresasOpciones.map((row) => (
                  <SelectItem key={row.id} value={row.id}>
                    {row.nombre}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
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
