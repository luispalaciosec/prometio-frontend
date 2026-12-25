import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import { ExportarBoton } from "@/components/exportar/ExportarBoton"
import { apiFetch } from "@/lib/api-client"
import type { OpcionesExportacion } from "@/types/exportar"

vi.mock("@/lib/api-client", async (original) => ({
  ...(await original<typeof import("@/lib/api-client")>()),
  apiFetch: vi.fn(),
}))

const opciones = (...etapas: string[]): OpcionesExportacion => {
  const entidad = {
    titulo: "Oportunidades",
    columnas: [{ clave: "nombre", titulo: "Nombre", tipo: "texto" as const }],
    agrupables: [],
    sumables: [],
    filtros: [
      {
        nombre: "etapa",
        tipo: "enum" as const,
        titulo: "Etapa",
        opciones: etapas.map((etiqueta) => ({ valor: etiqueta.toLowerCase(), etiqueta })),
      },
    ],
  }
  return {
    entidades: { oportunidades: entidad, cotizaciones: entidad, contratos: entidad },
    limites: { xlsx: 5000, pdf: 1500 },
    filas_vista_previa: 15,
  }
}

let pedidos: { resolve: (data: OpcionesExportacion) => void; reject: (error: Error) => void }[]
let vistas: string[]

beforeAll(() => {
  Element.prototype.hasPointerCapture ??= () => false
  Element.prototype.releasePointerCapture ??= () => {}
  Element.prototype.scrollIntoView ??= () => {}
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
})

beforeEach(() => {
  pedidos = []
  vistas = []
  window.localStorage.clear()
  vi.mocked(apiFetch).mockImplementation((ruta: string) => {
    if (ruta === "/exportar/opciones") {
      return new Promise<OpcionesExportacion>((resolve, reject) => pedidos.push({ resolve, reject })) as Promise<never>
    }
    vistas.push(ruta)
    return new Promise<never>(() => {})
  })
})

const montar = (etapa = "") => render(<ExportarBoton recurso="oportunidades" filtrosIniciales={{ etapa }} />)
const abrir = () => fireEvent.click(screen.getByRole("button", { name: "Exportar" }))
const cerrar = () => fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" })
const responder = (i: number, ...etapas: string[]) => act(async () => pedidos[i].resolve(opciones(...etapas)))
async function etapasOfrecidas() {
  fireEvent.pointerDown(screen.getByRole("combobox", { name: "Etapa" }), { button: 0, ctrlKey: false, pointerType: "mouse" })
  return (await screen.findAllByRole("option")).map((o) => o.textContent)
}

describe("Exportar: las etapas son las de ahora", () => {
  it("cada vez que se abre pide las opciones: una etapa nueva aparece sin recargar la página", async () => {
    montar()
    abrir()
    await responder(0, "Potencial")
    cerrar()
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    abrir()
    expect(pedidos).toHaveLength(2)
    await responder(1, "Potencial", "Piloto")
    expect(await etapasOfrecidas()).toEqual(["Todos", "Potencial", "Piloto"])
  })

  it("al cerrar y abrir rápido, la respuesta vieja que llega tarde no gana", async () => {
    montar()
    abrir()
    cerrar()
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    abrir()
    expect(pedidos).toHaveLength(2)
    await responder(1, "Piloto")
    await responder(0, "Potencial")
    expect(await etapasOfrecidas()).toEqual(["Todos", "Piloto"])
  })

  it("la respuesta vieja que llega antes tampoco se muestra", async () => {
    montar()
    abrir()
    cerrar()
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    abrir()
    await responder(0, "Potencial")
    expect(screen.getByText("Cargando opciones…")).toBeTruthy()
  })

  it("si la etapa filtrada en la pantalla ya no existe, no se manda y se avisa", async () => {
    montar("potencial")
    abrir()
    await responder(0, "Piloto")
    expect(screen.getByRole("combobox", { name: "Etapa" }).textContent).toBe("Todos")
    expect(screen.getByRole("status").textContent).toContain("«Etapa»")
    await waitFor(() => expect(vistas).toHaveLength(1))
    expect(vistas[0]).not.toContain("etapa=")
  })

  it("si la etapa filtrada sigue, se conserva sin aviso", async () => {
    montar("potencial")
    abrir()
    await responder(0, "Potencial")
    expect(screen.getByRole("combobox", { name: "Etapa" }).textContent).toBe("Potencial")
    expect(screen.queryByRole("status")).toBeNull()
    await waitFor(() => expect(vistas).toHaveLength(1))
    expect(vistas[0]).toContain("etapa=potencial")
  })
})

it("avisa del filtro de la pantalla que no se puede exportar", async () => {
  render(<ExportarBoton recurso="oportunidades" filtrosIniciales={{}} filtroSinExportar="Sin contrato" />)
  abrir()
  await responder(0, "Potencial")
  expect(screen.getByText("Se exporta sin el filtro «Sin contrato».")).toBeTruthy()
})
