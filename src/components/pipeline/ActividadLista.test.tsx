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
    editando={() => false}
    onEditar={nada}
    onReportar={nada}
    onBorrar={nada}
    onGuardarEdicion={nada}
    onCancelar={nada}
  />
)

afterEach(() => vi.unstubAllGlobals())

it("una tarea automática dice que la creó el sistema; una manual, no. Las dos dicen para qué son", () => {
  const { rerender } = render(lista([automatica]))
  expect(screen.getByText(TEXTO)).toBeTruthy()
  expect(screen.getByText(/La creó el sistema/)).toBeTruthy()
  rerender(lista([manual]))
  expect(screen.queryByText(/La creó el sistema/)).toBeNull()
  expect(screen.getByText("Nota de otra tarea.")).toBeTruthy()
})

it("lo ya registrado dice cómo fue; en una reunión, «No asistió»", () => {
  const hecha = { ...manual, tipo: "llamada", reportada_en: "2026-01-01T14:00:00Z", resultado: "no_contesto" } as Actividad
  const { rerender } = render(lista([hecha]))
  expect(screen.getByText(/No contestó/)).toBeTruthy()
  rerender(lista([{ ...hecha, tipo: "visita" }]))
  expect(screen.getByText(/No asistió/)).toBeTruthy()
})

it("también en lo hecho de la agenda", async () => {
  useAuthStore.setState({ perfil: VENDEDOR })
  servidor({ "GET /actividades": () => ({ json: [manual, automatica].map((a) => ({ ...a, reportada_en: new Date().toISOString() })) }) })
  render(
    <MemoryRouter initialEntries={["/agenda/actividades?tab=todas"]}>
      <ActividadesPage />
    </MemoryRouter>,
  )
  expect(await screen.findByText(TEXTO)).toBeTruthy()
  expect(screen.getAllByText("La creó el sistema")).toHaveLength(1)
})
