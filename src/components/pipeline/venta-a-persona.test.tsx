import { render, screen } from "@testing-library/react"
import type { ReactElement } from "react"
import { describe, expect, it, vi } from "vitest"

import { LeadScoreDesglosePanel } from "@/components/pipeline/LeadScoreDesglosePanel"
import { OportunidadCard } from "@/components/pipeline/OportunidadCard"
import { OportunidadDetalle } from "@/components/pipeline/OportunidadDetalle"
import { PipelineLista } from "@/components/pipeline/PipelineLista"
import { ReasignarOportunidadDialog } from "@/components/pipeline/ReasignarOportunidadDialog"
import { ETAPAS, OPORTUNIDAD } from "@/test/mover"
import type { OportunidadKanban } from "@/types/oportunidad"

const PERSONA = "Contacto de prueba"
const dePersona = { ...OPORTUNIDAD, empresa_id: null, empresa: null } as OportunidadKanban
const nada = () => {}

const VISTAS: [string, (o: OportunidadKanban) => ReactElement][] = [
  [
    "la tarjeta",
    (o) => <OportunidadCard oportunidad={o} etapas={ETAPAS} mostrarEjecutivo={false} onMover={nada} onAbrir={nada} />,
  ],
  ["la lista", (o) => <PipelineLista items={[o]} etapas={ETAPAS} mostrarEjecutivo={false} onAbrir={nada} />],
  [
    "el detalle",
    (o) => (
      <OportunidadDetalle
        oportunidad={o}
        etapaNombre="Inicio"
        servicios={[]}
        causaPrincipal={null}
        causaSecundaria={null}
        puedeAjustarProbabilidad={false}
        onGuardarProbabilidad={vi.fn()}
      />
    ),
  ],
  [
    "reasignar",
    (o) => <ReasignarOportunidadDialog open oportunidad={o} perfiles={[]} onConfirm={nada} onCancel={nada} />,
  ],
]

describe("venta a una persona, sin empresa", () => {
  it.each(VISTAS)("%s muestra a la persona una sola vez, con o sin nombre propio", (_, vista) => {
    const { unmount } = render(vista(dePersona))
    expect(screen.getAllByText(new RegExp(PERSONA))).toHaveLength(1)
    unmount()
    render(vista({ ...dePersona, nombre: null }))
    expect(screen.getAllByText(new RegExp(PERSONA))).toHaveLength(1)
  })

  it.each(VISTAS)("%s de una venta a empresa muestra a los dos, como siempre", (_, vista) => {
    render(vista(OPORTUNIDAD))
    expect(screen.getByText(new RegExp(PERSONA))).toBeTruthy()
    expect(screen.getByText(/Empresa de prueba/)).toBeTruthy()
  })

  it("el puntaje dice que la empresa no aplica", () => {
    render(
      <LeadScoreDesglosePanel
        score={70}
        desglose={{ frescura: 20, seguimiento: 10, primera_respuesta: 8, tamano_deal: 10, fit_empresa: null }}
      />,
    )
    expect(screen.getByText("Fit de empresa").nextElementSibling?.textContent).toBe("No aplica")
    expect(screen.queryByText(/Bandeja —/)).toBeNull()
  })
})
