import { render, screen } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { afterEach, expect, it, vi } from "vitest"

import { ActividadLista } from "@/components/pipeline/ActividadLista"
import { ActividadesPage } from "@/pages/ActividadesPage"
import { useAuthStore } from "@/store/auth-store"
import { servidor, VENDEDOR } from "@/test/mover"
import type { Actividad } from "@/types/actividad"

const TEXTO = "Seguimiento a los 30 días de la venta."
const manual = {
  id: "a1",
  tipo: "tarea_interna",
  responsable_id: "p1",
  programada_para: "2030-01-01T14:00:00Z",
  reportada_en: null,
  feedback: null,
  comentario: "Nota de otra tarea.",
} as Actividad
const automatica = { ...manual, id: "a2", comentario: TEXTO, automatica: "seguimiento" } as Actividad

const nada = async () => {}
const lista = (actividades: Actividad[]) => (
  <ActividadLista
    actividades={actividades}
    formularioDe={() => undefined}
    onEditar={nada}
    onReportar={nada}
    onBorrar={nada}
    onGuardarEdicion={nada}
    onConfirmarReporte={nada}
    onCancelar={nada}
  />
)

afterEach(() => vi.unstubAllGlobals())

it("una tarea automática muestra su texto y que la creó el sistema; una manual, no", () => {
  const { rerender } = render(lista([automatica]))
  expect(screen.getByText(TEXTO)).toBeTruthy()
  expect(screen.getByText(/La creó el sistema/)).toBeTruthy()
  rerender(lista([manual]))
  expect(screen.queryByText(/La creó el sistema/)).toBeNull()
  expect(screen.queryByText("Nota de otra tarea.")).toBeNull()
})

it("también en la agenda", async () => {
  useAuthStore.setState({ perfil: VENDEDOR })
  servidor({ "GET /actividades": () => ({ json: [manual, automatica] }) })
  render(
    <MemoryRouter initialEntries={["/agenda/actividades?tab=todas"]}>
      <ActividadesPage />
    </MemoryRouter>,
  )
  expect(await screen.findByText(TEXTO)).toBeTruthy()
  expect(screen.getAllByText("La creó el sistema")).toHaveLength(1)
})
