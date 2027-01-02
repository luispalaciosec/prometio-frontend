import { useEffect, useState } from "react"

import { ContactoBuscador } from "@/components/contactos/ContactoBuscador"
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
import { escapeCierraLista } from "@/lib/lista-abierta"
import { leerMonto, mensajeMonto } from "@/lib/monto-escrito"
import { CONTROLES_CELULAR } from "@/lib/controles-celular"
import type { CategoriaServicio } from "@/types/categoria-servicio"
import type { Contacto } from "@/types/contacto"
import type { Empresa } from "@/types/empresa"
import type { OportunidadCreate } from "@/types/oportunidad"

type Draft = {
  nombre: string
  contacto: Contacto | null
  empresa_id: string
  valor_referencial: string
  categoria_interes_id: string | null
}

const VACIO: Draft = {
  nombre: "",
  contacto: null,
  empresa_id: "",
  valor_referencial: "",
  categoria_interes_id: null,
}

export function OportunidadAltaDialog({
  open,
  enviando,
  sinContactos,
  contactoInicial = null,
  empresas,
  categorias,
  onConfirm,
  onCancel,
}: {
  open: boolean
  enviando: boolean
  /** Todavía no hay ninguno registrado. */
  sinContactos: boolean
  /** La persona ya puesta, con su empresa. */
  contactoInicial?: Contacto | null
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
      setDraft({ ...VACIO, contacto: contactoInicial, empresa_id: contactoInicial?.empresa_id ?? "" })
      setErrorValor(null)
    }
  }, [open, contactoInicial])

  function elegirContacto(contacto: Contacto | null) {
    setDraft((prev) => {
      // Vendiendo a personas, la empresa que trajo el contacto anterior no se le queda al nuevo; la elegida a mano, sí.
      const heredada = sinEmpresa && prev.empresa_id === prev.contacto?.empresa_id
      return {
        ...prev,
        contacto,
        empresa_id: contacto?.empresa_id ?? (heredada ? "" : prev.empresa_id),
      }
    })
  }

  const falta = [
    draft.contacto ? null : "el contacto",
    sinEmpresa || draft.empresa_id ? null : "la empresa",
  ].filter(Boolean)
  const puedeCrear = falta.length === 0 && !enviando

  function confirmar() {
    if (!puedeCrear || !draft.contacto) {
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
      contacto_id: draft.contacto.id,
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
      <DialogContent className={`rounded-2xl shadow-modal ${CONTROLES_CELULAR} sm:max-w-lg`} onEscapeKeyDown={escapeCierraLista}>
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
              Ayuda a distinguir varias ventas del mismo contacto o empresa.
            </p>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="opp-contacto">Contacto</Label>
            <ContactoBuscador
              id="opp-contacto"
              elegido={draft.contacto}
              onElegir={elegirContacto}
              disabled={enviando}
            />
            {sinContactos ? (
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
        {falta.length > 0 ? (
          <p id="opp-falta" className="text-ui">
            Para crearla, elige {falta.join(" y ")}.
          </p>
        ) : null}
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
          <Button
            type="button"
            disabled={!puedeCrear}
            aria-describedby={falta.length > 0 ? "opp-falta" : undefined}
            onClick={confirmar}
          >
            {enviando ? "Creando…" : "Crear"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
