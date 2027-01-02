import { act, createEvent, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"

import { ConfirmarDialog } from "@/components/conectores/ConfirmarDialog"

const onConfirmar = vi.fn(async () => {})
const onCerrar = vi.fn()
afterEach(() => vi.clearAllMocks())

const montar = () =>
  render(
    <ConfirmarDialog
      open destructivo titulo="¿Borrar?" descripcion="No se puede recuperar." boton="Borrar" botonOcupado="Borrando…"
      onConfirmar={onConfirmar} onCerrar={onCerrar} onFoco={() => {}}
    />,
  )
/** `detail`: 1 con el dedo o el ratón; 0 con el teclado. */
const tocar = (nombre: string, detail: number) =>
  act(async () => {
    const boton = screen.getByRole("button", { name: nombre })
    const evento = createEvent.click(boton, { detail })
    // En jsdom los dos relojes no empiezan a la vez; en el navegador, sí.
    Object.defineProperty(evento, "timeStamp", { value: performance.now() })
    fireEvent(boton, evento)
  })
const esperar = (ms: number) => act(async () => new Promise((listo) => setTimeout(listo, ms)))

it("el segundo toque de un toque doble, recién abierto, no confirma ni cancela", async () => {
  montar()
  await tocar("Borrar", 1)
  await esperar(100)
  await tocar("Borrar", 1)
  await tocar("Cancelar", 1)
  expect(onConfirmar).not.toHaveBeenCalled()
  expect(onCerrar).not.toHaveBeenCalled()
})

it("un toque normal confirma", async () => {
  montar()
  await esperar(500)
  await tocar("Borrar", 1)
  expect(onConfirmar).toHaveBeenCalledTimes(1)
})

it("el teclado no espera", async () => {
  montar()
  await tocar("Borrar", 0)
  expect(onConfirmar).toHaveBeenCalledTimes(1)
})
