import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import type { ReactNode } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { PipelineBoard } from "@/components/pipeline/PipelineBoard"
import type { EtapaPipeline } from "@/types/etapa-pipeline"
import type { OportunidadKanban } from "@/types/oportunidad"
import type { CampoOportunidad } from "@/types/requisitos"

type Soltar = (event: { active: { id: string }; over: { id: string } | null }) => void
const dnd = vi.hoisted(() => ({ soltar: null as unknown }))

// jsdom no mide cajas: se captura `onDragEnd` y se le pasa el destino a mano.
vi.mock("@dnd-kit/core", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@dnd-kit/core")>()),
  DndContext: ({ children, onDragEnd }: { children: ReactNode; onDragEnd: Soltar }) => {
    dnd.soltar = onDragEnd
    return <>{children}</>
  },
}))

const soltar = (id: string, sobre: string) =>
  act(() => (dnd.soltar as Soltar)({ active: { id }, over: { id: sobre } }))

const etapa = (codigo: string, nombre: string, orden: number, extra: Partial<EtapaPipeline> = {}) =>
  ({ id: codigo, codigo, nombre, orden, ...extra }) as EtapaPipeline

const oportunidad = (id: string, codigo: string) =>
  ({
    id,
    nombre: `Deal ${id}`,
    etapa: codigo,
    valor_referencial: 100,
    valor_cotizado: null,
    lead_score: 0,
    contacto: { id: "c", nombre_completo: "Contacto" },
    empresa: { id: "e", nombre: "Empresa" },
    ejecutivo: { id: "p", nombre_completo: "Ejecutivo" },
    created_at: "2026-01-01T00:00:00Z",
    fecha_ultima_actividad: null,
  }) as unknown as OportunidadKanban

const onMover = vi.fn()
const onAbrir = vi.fn()

function montar(etapas: EtapaPipeline[], items: OportunidadKanban[], enCurso?: Record<string, string>) {
  render(
    <PipelineBoard
      etapas={etapas}
      items={items}
      onMover={onMover}
      enCurso={enCurso}
      onAbrir={onAbrir}
      mostrarEjecutivo={false}
      onVerCerradas={vi.fn()}
    />,
  )
}

const titulos = () => screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)
const columna = (nombre: string) => screen.getByRole("heading", { name: nombre }).closest("section")!

describe("PipelineBoard con etapas de la empresa", () => {
  beforeEach(() => vi.clearAllMocks())

  const propias = [
    etapa("detectado", "Detectado", 1),
    etapa("demo_hecha", "Demo hecha", 2),
    etapa("cierre_perdido", "Perdido", 3),
  ]

  it("mueve a una etapa propia", () => {
    montar(propias, [oportunidad("o1", "detectado"), oportunidad("o2", "demo_hecha")])
    soltar("o1", "demo_hecha")
    soltar("o1", "o2")
    soltar("o1", "cierre_perdido")
    expect(onMover.mock.calls).toEqual([
      ["o1", "demo_hecha"],
      ["o1", "demo_hecha"],
      ["o1", "cierre_perdido"],
    ])
  })

  it("intentar arrastrar la que se está moviendo no abre su ficha", () => {
    montar(propias, [oportunidad("o1", "detectado"), oportunidad("o2", "detectado")], { o1: "detectado" })
    fireEvent.click(screen.getByText("Deal o1"))
    expect(onAbrir).not.toHaveBeenCalled()
    fireEvent.click(screen.getByText("Deal o2"))
    expect(onAbrir).toHaveBeenCalledWith("o2")
  })

  it("no mueve a un destino que no está entre las etapas recibidas", () => {
    montar(propias, [oportunidad("o1", "detectado")])
    soltar("o1", "propuesta")
    expect(onMover).not.toHaveBeenCalled()
  })

  it("muestra Sin etapa: se puede sacar de ahí, no soltar ahí", () => {
    montar(propias, [oportunidad("o1", "detectado"), oportunidad("h1", "quitada"), oportunidad("h2", "otra")])
    expect(titulos()).toEqual(["Sin etapa", "Detectado", "Demo hecha", "Perdido"])
    expect(within(columna("Sin etapa")).getByText("Deal h1")).toBeTruthy()
    expect(within(columna("Sin etapa")).getByText("Deal h2")).toBeTruthy()

    soltar("o1", "__sin_etapa__")
    soltar("o1", "h1")
    soltar("h1", "h2")
    soltar("h1", "__sin_etapa__")
    expect(onMover).not.toHaveBeenCalled()

    soltar("h1", "demo_hecha")
    expect(onMover).toHaveBeenCalledWith("h1", "demo_hecha")
  })

  it("sin etapas cargadas no inventa la columna Sin etapa", () => {
    montar([], [oportunidad("o1", "detectado")])
    expect(screen.queryByText("Sin etapa")).toBeNull()
  })

  it("las 9 de Geeks se ven igual (backend sin tono)", () => {
    const geeks = [
      ["clasificacion", "Clasificación", "text-primary"],
      ["descubrimiento", "Descubrimiento", "text-primary"],
      ["presentacion_inicial", "Presentación inicial", "text-primary"],
      ["propuesta", "Propuesta", "text-warning"],
      ["evaluacion", "Evaluación", "text-warning"],
      ["negociacion", "Negociación", "text-warning"],
      ["contratacion", "Contratación", "text-warning"],
      ["cierre_ganado", "Ganado", "text-success"],
      ["cierre_perdido", "Perdido", "text-destructive"],
    ]
    montar(
      geeks.map(([codigo, nombre], i) => etapa(codigo, nombre, i + 1)),
      geeks.map(([codigo], i) => oportunidad(`g${i}`, codigo)),
    )
    expect(titulos()).toEqual(geeks.map(([, nombre]) => nombre))
    for (const [, nombre, clase] of geeks) {
      expect(screen.getByRole("heading", { name: nombre }).className).toContain(clase)
    }
  })

  it("tono del servidor: manda sobre el código", () => {
    montar([etapa("demo_hecha", "Demo hecha", 1, { tono: "media" })], [])
    expect(screen.getByRole("heading", { name: "Demo hecha" }).className).toContain("text-warning")
  })
})

describe("lo que le falta a cada venta", () => {
  const campo = (clave: string, etiqueta: string, activo = true) =>
    ({ id: clave, clave, etiqueta, tipo: "texto", opciones: [], orden: 1, activo }) as CampoOportunidad
  const campos = [campo("decide", "quién decide"), campo("plazo", "para cuándo"), campo("monto", "presupuesto"), campo("viejo", "dato viejo", false)]
  const pide = (nivel_datos: "no" | "avisa") =>
    etapa("demo", "Demo", 1, { nivel_datos, datos_obligatorios: ["valor", "campo:decide", "campo:plazo", "campo:viejo", "campo:monto"] })

  function ver(propiedades_custom: Record<string, unknown>, deEtapa = pide("avisa")) {
    const venta = { ...oportunidad("o1", "demo"), propiedades_custom } as OportunidadKanban
    render(
      <PipelineBoard etapas={[deEtapa]} items={[venta]} campos={campos} onMover={onMover} onAbrir={onAbrir} mostrarEjecutivo={false} onVerCerradas={vi.fn()} />,
    )
    return screen.queryByText(/^Falta:/)?.textContent
  }

  it("uno: lo nombra", () => {
    expect(ver({ plazo: "Este mes", monto: 0, decide: " " })).toBe("Falta: quién decide")
  })
  it("varios: el primero que pide la etapa y cuántos más", () => {
    expect(ver({})).toBe("Falta: quién decide y 2 más")
  })
  it("ninguno, o una etapa que no pide datos: nada", () => {
    expect(ver({ plazo: "Ya", monto: 5, decide: "Ella" })).toBeUndefined()
    cleanup()
    expect(ver({}, pide("no"))).toBeUndefined()
  })
})
