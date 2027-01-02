import { act, fireEvent, render, screen } from "@testing-library/react"
import { beforeEach, afterEach, expect, it, vi } from "vitest"

import { NotaSinGuardar } from "@/components/registro/NotaSinGuardar"
import { guardarBorrador, notasPendientes } from "@/lib/borrador-nota"
import { useAuthStore } from "@/store/auth-store"
import { pulsar, servidor, VENDEDOR } from "@/test/mover"

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

type Rutas = Parameters<typeof servidor>[0]
const NOTA = "Pidió precios."

function montar(actual: string | null, rutas: Rutas = {}, conNota = true) {
  let feedback = actual
  if (conNota) guardarBorrador("p1", "a1", NOTA, "Ana")
  const s = servidor({
    "GET /actividades/a1": () => ({ json: { id: "a1", feedback } }),
    "PATCH /actividades/a1": (c) => {
      feedback = c!.feedback as string
      return { json: { id: "a1", feedback } }
    },
    ...rutas,
  })
  render(<NotaSinGuardar />)
  return { ...s, guardado: () => feedback, enviados: () => s.de("PATCH", "/actividades/a1").map((l) => l.cuerpo) }
}
const quedan = () => notasPendientes("p1").map((n) => n.nombre)
const tocar = (nombre: string) =>
  act(async () => void fireEvent.click(screen.getByRole("button", { name: nombre }), { detail: 1 }))
const pasa = (ms: number) => act(() => new Promise((listo) => setTimeout(listo, ms)))

beforeEach(() => {
  window.sessionStorage.clear()
  useAuthStore.setState({ perfil: VENDEDOR })
})
afterEach(() => vi.unstubAllGlobals())

it("un toque doble en «Descartar» borra solo la nota que se veía", async () => {
  guardarBorrador("p1", "a2", "Quiere reunirse.", "Beto")
  montar(null)
  await pasa(600)
  await tocar("Descartar")
  await tocar("Descartar")
  expect(quedan()).toHaveLength(1)
  await pasa(600)
  await tocar("Descartar")
  expect(quedan()).toHaveLength(0)
})

it.each([
  ["sin texto", null, NOTA],
  ["con el mismo texto", NOTA, NOTA],
  ["con otro texto, quedan los dos", "Llamar en abril.", `Llamar en abril.\n${NOTA}`],
  ["si la nota ya lo trae, no se repite", "Pidió", NOTA],
  ["una palabra que solo empieza igual no es el mismo texto", "Pid", `Pid\n${NOTA}`],
])("guardar %s", async (_, antes, queda) => {
  const s = montar(antes)
  await pulsar("Guardar")
  expect(s.guardado()).toBe(queda)
  expect(quedan()).toEqual([])
})

it.each([
  ["si sigue como estaba, la reemplaza", "Pidió 500", "Pidió 5.000"],
  ["si la cambiaron en otro lado, quedan las dos", "Llamar en abril.", "Llamar en abril.\nPidió 5.000"],
  ["si ya se había guardado, no se repite", "Pidió 5.000", "Pidió 5.000"],
])("una nota corregida: %s", async (_, actual, queda) => {
  guardarBorrador("p1", "a1", "Pidió 5.000", "Ana", "Pidió 500")
  const s = montar(actual, {}, false)
  await pulsar("Guardar")
  expect(s.guardado()).toBe(queda)
})

it("si se guardó y se perdió la respuesta, repetir no lo duplica", async () => {
  let servidorTiene = "Llamar en abril."
  let intentos = 0
  montar(null, {
    "GET /actividades/a1": () => ({ json: { id: "a1", feedback: servidorTiene } }),
    "PATCH /actividades/a1": (c) => {
      servidorTiene = c!.feedback as string
      if (++intentos === 1) throw new TypeError("Failed to fetch")
      return { json: { id: "a1", feedback: servidorTiene } }
    },
  })
  await pulsar("Guardar")
  expect(quedan()).toEqual(["Ana"])
  await pulsar("Guardar")
  expect(servidorTiene).toBe(`Llamar en abril.\n${NOTA}`)
  expect(quedan()).toEqual([])
})

it("si no se pudo leer lo que tiene, no guarda nada encima", async () => {
  const s = montar("Llamar en abril.", { "GET /actividades/a1": () => ({ status: 500, json: {} }) })
  await pulsar("Guardar")
  expect(s.enviados()).toEqual([])
  expect(screen.getByRole("alert")).toBeTruthy()
  expect(quedan()).toEqual(["Ana"])
})

it.each(["GET", "PATCH"])("si el registro ya no existe (%s), lo dice y solo deja descartarla", async (metodo) => {
  montar(null, { [`${metodo} /actividades/a1`]: () => ({ status: 404, json: { detail: "no" } }) })
  await pasa(600)
  await tocar("Guardar")
  expect(screen.getByRole("alert").textContent).toBe("Ese registro ya no existe.")
  expect(screen.queryByRole("button", { name: "Guardar" })).toBeNull()
  // «Descartar» quedó donde estaba «Guardar»: el segundo toque no cuenta.
  await tocar("Descartar")
  expect(quedan()).toEqual(["Ana"])
  await pulsar("Descartar")
  expect(quedan()).toEqual([])
})
