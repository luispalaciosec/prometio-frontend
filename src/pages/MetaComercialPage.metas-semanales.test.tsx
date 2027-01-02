import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { MetaComercialPage } from "@/pages/MetaComercialPage"
import { useAuthStore } from "@/store/auth-store"
import { enEspera, ETAPAS, pulsar, servidor, SUPERVISOR } from "@/test/mover"
import type { MetaSemanal } from "@/types/equipo-hoy"
import type { Perfil } from "@/types/perfil"

const toast = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn() }))
vi.mock("sonner", () => ({ toast }))
const PERSONAS = [
  { id: "v2", nombre_completo: "Beto Ríos", equipo: "ventas", activo: true },
  { id: "v1", nombre_completo: "Ana Ruiz", equipo: "ventas", activo: true },
  { id: "v3", nombre_completo: "Carla Retirada", equipo: "ventas", activo: false },
]
vi.mock("@/lib/perfil-api", () => ({ fetchPerfil: vi.fn(), listPerfiles: async () => PERSONAS }))

const ADMIN = { ...SUPERVISOR, equipo: "administrativo", rol_ventas: null } as Perfil
type Rutas = Parameters<typeof servidor>[0]

async function montar(rutas: Rutas = {}, perfil = ADMIN) {
  useAuthStore.setState({ perfil })
  const api = servidor({
    "GET /config/etapas-pipeline": () => ({ json: ETAPAS }),
    "GET /metas-semanales": () => ({ json: [{ perfil_id: "v1", etapa: "demo", meta: 5 }] satisfies MetaSemanal[] }),
    "PUT /metas-semanales": (cuerpo) => ({ json: cuerpo }),
    ...rutas,
  })
  const vista = render(<MetaComercialPage />)
  await act(async () => {})
  return { ...api, ...vista, puestas: () => api.de("PUT", "/metas-semanales").map((l) => l.cuerpo) }
}
const casilla = (nombre: string) => screen.findByRole<HTMLInputElement>("textbox", { name: nombre })
const poner = (campo: HTMLInputElement, value: string) => fireEvent.change(campo, { target: { value } })
const salir = (campo: HTMLInputElement) => act(async () => void fireEvent.blur(campo))

beforeEach(() => vi.clearAllMocks())
afterEach(() => vi.unstubAllGlobals())

it("muestra a cada persona activa con cada etapa, sin la de perdidas", async () => {
  await montar()
  expect((await casilla("Ana Ruiz, Demo")).value).toBe("5")
  expect(screen.getAllByRole("textbox").map((c) => c.getAttribute("aria-label"))).toEqual([
    "Ana Ruiz, Inicio", "Ana Ruiz, Demo", "Ana Ruiz, Cliente", "Beto Ríos, Inicio", "Beto Ríos, Demo", "Beto Ríos, Cliente",
  ])
})

it("un supervisor no ve la tabla ni se piden las metas", async () => {
  const api = await montar({}, SUPERVISOR)
  expect(screen.queryByText("Metas por semana de cada persona")).toBeNull()
  expect(api.de("GET", "/metas-semanales")).toHaveLength(0)
})

it("guarda al salir y lo confirma; sin cambios no guarda", async () => {
  const api = await montar()
  const campo = await casilla("Ana Ruiz, Inicio")
  await salir(campo)
  expect(api.puestas()).toEqual([])
  poner(campo, "12")
  await salir(campo)
  expect(api.puestas()).toEqual([{ perfil_id: "v1", etapa: "inicio", meta: 12 }])
  expect(await screen.findByText("Guardado")).toBeTruthy()
  expect(screen.getByRole("status").textContent).toBe("Ana Ruiz, Inicio: meta de 12 guardada.")
})

it("vacía la quita", async () => {
  const api = await montar()
  const campo = await casilla("Ana Ruiz, Demo")
  poner(campo, " ")
  await salir(campo)
  expect(api.puestas()).toEqual([{ perfil_id: "v1", etapa: "demo", meta: null }])
  expect(screen.getByRole("status").textContent).toBe("Ana Ruiz, Demo: sin meta.")
})

it.each(["0", "-3", "2,5", "diez", "10000"])("«%s» no se manda, se explica y queda escrito", async (texto) => {
  const api = await montar()
  const campo = await casilla("Ana Ruiz, Inicio")
  poner(campo, texto)
  await salir(campo)
  expect(api.puestas()).toEqual([])
  expect(campo.value).toBe(texto)
  expect(campo.getAttribute("aria-invalid")).toBe("true")
  expect(screen.getByRole("alert").textContent).toContain("Inicio: Escribe un número entero del 1 al 9.999 o deja la casilla vacía.")
})

it.each([
  [409, "Falta aplicar la migración 0121."],
  [422, "Cada persona puede tener hasta tres metas."],
])("si el servidor responde %s lo dice, conserva lo escrito y se puede repetir", async (status, detail) => {
  let falla = true
  const api = await montar({ "PUT /metas-semanales": (c) => (falla ? { status, json: { detail } } : { json: c }) })
  const campo = await casilla("Beto Ríos, Demo")
  poner(campo, "7")
  await salir(campo)
  expect(screen.getByRole("alert").textContent).toContain(`Demo: ${detail}`)
  expect(screen.getByText("Sin guardar")).toBeTruthy()
  expect(campo.value).toBe("7")
  falla = false
  await pulsar("Intentar de nuevo")
  expect(api.puestas()).toHaveLength(2)
  expect(screen.queryByRole("alert")).toBeNull()
  expect(document.activeElement).toBe(campo)
})

it("volver a lo que había después de un error no manda nada", async () => {
  const api = await montar({ "PUT /metas-semanales": () => ({ status: 422, json: { detail: "No." } }) })
  const campo = await casilla("Beto Ríos, Demo")
  poner(campo, "7")
  await salir(campo)
  poner(campo, "")
  await salir(campo)
  expect(api.puestas()).toHaveLength(1)
  expect(screen.queryByText("Sin guardar")).toBeNull()
})

it("Enter guarda, y salir después no repite", async () => {
  const api = await montar()
  const campo = await casilla("Ana Ruiz, Inicio")
  poner(campo, "3")
  await act(async () => void fireEvent.keyDown(campo, { key: "Enter" }))
  await salir(campo)
  expect(api.puestas()).toHaveLength(1)
})

it("pasando rápido de una a otra se guardan todas, y las de una persona en orden", async () => {
  const primera = enEspera()
  let i = 0
  const api = await montar({ "PUT /metas-semanales": (c) => (i++ ? { json: c } : primera.respuesta) })
  const demo = await casilla("Ana Ruiz, Demo")
  const inicio = await casilla("Ana Ruiz, Inicio")
  const deBeto = await casilla("Beto Ríos, Inicio")
  poner(demo, "")
  await salir(demo)
  poner(inicio, "2")
  await salir(inicio)
  poner(deBeto, "4")
  await salir(deBeto)
  // Quitar una y poner otra no puede llegar al revés: pasaría por una cuarta meta.
  expect(api.puestas().map((c) => c?.etapa + String(c?.perfil_id))).toEqual(["demov1", "iniciov2"])
  await primera.llega({ json: {} })
  await waitFor(() => expect(api.puestas()).toHaveLength(3))
  expect(api.puestas()[2]).toEqual({ perfil_id: "v1", etapa: "inicio", meta: 2 })
})

it("lo que se escribe mientras se guarda no se pierde", async () => {
  const primera = enEspera()
  let i = 0
  const api = await montar({ "PUT /metas-semanales": (c) => (i++ ? { json: c } : primera.respuesta) })
  const campo = await casilla("Ana Ruiz, Inicio")
  poner(campo, "1")
  await act(async () => void fireEvent.keyDown(campo, { key: "Enter" }))
  poner(campo, "15")
  await primera.llega({ json: {} })
  expect(campo.value).toBe("15")
  expect(screen.queryByText("Guardado")).toBeNull()
  await salir(campo)
  expect(api.puestas().map((c) => c?.meta)).toEqual([1, 15])
})

it("irse de la pantalla sin salir de la casilla también guarda, y avisa si no pudo", async () => {
  const api = await montar({ "PUT /metas-semanales": () => ({ status: 422, json: { detail: "No se puede." } }) })
  poner(await casilla("Ana Ruiz, Inicio"), "8")
  await act(async () => api.unmount())
  expect(api.puestas()).toEqual([{ perfil_id: "v1", etapa: "inicio", meta: 8 }])
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith("No se guardó la meta de Ana Ruiz, Inicio: No se puede."))
})

it("si no cargan lo dice, sin tumbar las metas de dinero, y se puede repetir", async () => {
  let i = 0
  await montar({ "GET /metas-semanales": () => (i++ ? { json: [] } : { status: 500, json: { detail: "x" } }) })
  expect(await screen.findByText("No pudimos cargar las metas por semana.")).toBeTruthy()
  expect(screen.getByText("Sin metas")).toBeTruthy()
  await pulsar("Intentar de nuevo")
  expect(await casilla("Ana Ruiz, Inicio")).toBeTruthy()
})
