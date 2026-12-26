import { useEffect, useState } from "react"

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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useVendeAPersonas } from "@/hooks/use-vende-a-personas"
import { leerMonto, mensajeMonto } from "@/lib/monto-escrito"
import type { CategoriaServicio } from "@/types/categoria-servicio"
import type { Contacto } from "@/types/contacto"
import type { Empresa } from "@/types/empresa"
import type { OportunidadCreate } from "@/types/oportunidad"

type Draft = {
  nombre: string
  contacto_id: string
  empresa_id: string
  valor_referencial: string
  categoria_interes_id: string | null
}

const VACIO: Draft = {
  nombre: "",
  contacto_id: "",
  empresa_id: "",
  valor_referencial: "",
  categoria_interes_id: null,
}

export function OportunidadAltaDialog({
  open,
  enviando,
  contactos,
  empresas,
  categorias,
  onConfirm,
  onCancel,
}: {
  open: boolean
  enviando: boolean
  contactos: Contacto[]
  empresas: Empresa[]
  categorias: CategoriaServicio[]
  onConfirm: (input: OportunidadCreate) => void
  onCancel: () => void
}) {
  const sinEmpresa = useVendeAPersonas()
  const [draft, setDraft] = useState<Draft>(VACIO)
  const [errorValor, setErrorValor] = useState<string | null>(null)

  useEffect(() => {
    if (open) {
      setDraft(VACIO)
      setErrorValor(null)
    }
  }, [open])

  function elegirContacto(contactoId: string) {
    const empresaDe = (id: string) => contactos.find((row) => row.id === id)?.empresa_id ?? null
    setDraft((prev) => {
      // Vendiendo a personas, la empresa que trajo el contacto anterior no se le queda al nuevo; la elegida a mano, sí.
      const heredada = sinEmpresa && prev.empresa_id === empresaDe(prev.contacto_id)
      return {
        ...prev,
        contacto_id: contactoId,
        empresa_id: empresaDe(contactoId) ?? (heredada ? "" : prev.empresa_id),
      }
    })
  }

  const puedeCrear =
    draft.contacto_id !== "" && (sinEmpresa || draft.empresa_id !== "") && !enviando

  function confirmar() {
    if (!puedeCrear) {
      return
    }
    const texto = draft.valor_referencial.trim()
    let valor: number | null = null
    if (texto !== "") {
      const leido = leerMonto(texto)
      if (leido.valor === null) {
        // Ambiguo o mal escrito: no se adivina; se dice cómo escribirlo y el foco vuelve al campo.
        setErrorValor(mensajeMonto(texto))
        document.getElementById("opp-valor")?.focus()
        return
      }
      valor = leido.valor
    }
    onConfirm({
      nombre: draft.nombre.trim() ? draft.nombre.trim() : null,
      contacto_id: draft.contacto_id,
      empresa_id: draft.empresa_id || null,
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
          setDraft(VACIO)
          onCancel()
        }
      }}
    >
      <DialogContent className="rounded-2xl shadow-modal sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Nueva oportunidad</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="flex flex-col gap-2">
            <Label htmlFor="opp-nombre">Nombre</Label>
            <Input
              id="opp-nombre"
              value={draft.nombre}
              onChange={(event) => setDraft((prev) => ({ ...prev, nombre: event.target.value }))}
              placeholder="Opcional — ej. Renovación del contrato anual"
              disabled={enviando}
            />
            <p className="text-xs text-muted-foreground">
              Ayuda a distinguir varios deals del mismo contacto o empresa.
            </p>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="opp-contacto">Contacto</Label>
            <Select value={draft.contacto_id || undefined} onValueChange={elegirContacto}>
              <SelectTrigger id="opp-contacto">
                <SelectValue placeholder="Elige un contacto" />
              </SelectTrigger>
              <SelectContent>
                {contactos.map((row) => (
                  <SelectItem key={row.id} value={row.id}>
                    {row.nombre_completo}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {contactos.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Primero crea un contacto. La oportunidad entra en la primera etapa de tu proceso.
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">
                Entra en la primera etapa de tu proceso, a tu nombre. El valor es estimado hasta que haya
                cotización.
              </p>
            )}
          </div>
          <EmpresaCampo
            id="opp-empresa"
            value={draft.empresa_id}
            empresas={empresas}
            opcional={sinEmpresa}
            onChange={(empresa_id) => setDraft((prev) => ({ ...prev, empresa_id }))}
          />
          <div className="flex flex-col gap-2">
            <Label htmlFor="opp-valor">Valor estimado</Label>
            <CampoMontoTexto
              id="opp-valor"
              value={draft.valor_referencial}
              onChange={(valor_referencial) => {
                setDraft((prev) => ({ ...prev, valor_referencial }))
                setErrorValor(null)
              }}
              mensaje={errorValor}
              placeholder="Opcional"
            />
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
            <p className="text-xs text-muted-foreground">
              Clasificación liviana — sin costos ni catálogo. El servicio concreto se elige al cotizar.
            </p>
          </div>
        </div>
        <DialogFooter className="rounded-b-2xl">
          <Button
            type="button"
            variant="outline"
            disabled={enviando}
            onClick={() => {
              setDraft(VACIO)
              onCancel()
            }}
          >
            Cancelar
          </Button>
          <Button type="button" disabled={!puedeCrear} onClick={confirmar}>
            {enviando ? "Creando…" : "Crear"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
