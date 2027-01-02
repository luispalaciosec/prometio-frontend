import { act, createEvent, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { useToqueDoble } from "@/hooks/use-toque-doble"

const alTocar = vi.fn()
let ahora = 0
let cuadros: Map<number, FrameRequestCallback>

function Paso({ paso }: { paso: string }) {
  return (
    <div {...useToqueDoble(paso)}>
      <button onClick={alTocar}>Responder</button>
    </div>
  )
}

/** El navegador dibuja un cuadro. */
const cuadro = (en: number) =>
  act(async () => {
    ahora = en
    const pendientes = [...cuadros.values()]
    cuadros.clear()
    pendientes.forEach((cuadro) => cuadro(en))
  })

/** Un toque hecho en `hecho`; con el teléfono ocupado, la página se entera en `atendido`. */
function tocar(hecho: number, { atendido = hecho, detail = 1 } = {}) {
  ahora = atendido
  const boton = screen.getByRole("button")
  const evento = createEvent.click(boton, { detail })
  Object.defineProperty(evento, "timeStamp", { value: hecho })
  fireEvent(boton, evento)
  return alTocar.mock.calls.length
}

beforeEach(() => {
  alTocar.mockClear()
  ahora = 10
  cuadros = new Map()
  let n = 0
  vi.spyOn(performance, "now").mockImplementation(() => ahora)
  vi.stubGlobal("requestAnimationFrame", (f: FrameRequestCallback) => (cuadros.set(++n, f), n))
  vi.stubGlobal("cancelAnimationFrame", (id: number) => cuadros.delete(id))
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it("cuenta desde que se ve, no desde que se monta: un teléfono lento tarda en dibujarlo", async () => {
  render(<Paso paso="uno" />)
  expect(tocar(900)).toBe(0)
  await cuadro(1000)
  expect(tocar(1010)).toBe(0)
  await cuadro(1100)
  expect(tocar(1499)).toBe(0)
  expect(tocar(1501)).toBe(1)
})

it("un toque que esperó en la cola cuenta por cuándo se hizo", async () => {
  render(<Paso paso="uno" />)
  await cuadro(100)
  await cuadro(200)
  expect(tocar(150, { atendido: 5000 })).toBe(0)
})

it("empieza de nuevo cuando cambia lo que se ve, aunque el paso anterior no llegara a dibujarse", async () => {
  const { rerender } = render(<Paso paso="uno" />)
  await cuadro(100)
  rerender(<Paso paso="dos" />)
  await cuadro(3000)
  expect(tocar(3500)).toBe(0)
  await cuadro(4000)
  expect(tocar(4300)).toBe(0)
  expect(tocar(4500)).toBe(1)
  rerender(<Paso paso="dos" />)
  expect(tocar(4600)).toBe(2)
})

it("el teclado no espera", () => {
  render(<Paso paso="uno" />)
  expect(tocar(20, { detail: 0 })).toBe(1)
})
