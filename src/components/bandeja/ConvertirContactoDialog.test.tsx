import { fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { ConvertirContactoDialog } from "@/components/bandeja/ConvertirContactoDialog"
import { setVendeAPersonas } from "@/lib/vende-a-personas-store"
import { rutaContactos } from "@/test/contactos"
import { servidor } from "@/test/mover"

beforeEach(() => void servidor({}))
afterEach(() => vi.unstubAllGlobals())

const nada = () => {}
const montar = () =>
  render(
    <ConvertirContactoDialog
      open
      conversacion={null}
      duplicadoId={null}
      enviando={false}
      error={null}
      onSubmit={nada}
      onCancel={nada}
    />,
  )

it("apagado: la oportunidad depende de elegir empresa", () => {
  setVendeAPersonas(false)
  montar()
  expect(screen.getByText(/^Opcional\. Si la eliges, se crea una oportunidad/)).toBeTruthy()
})

it("encendido: no dice que sin empresa no hay oportunidad", () => {
  setVendeAPersonas(true)
  montar()
  expect(screen.queryByText(/Si la eliges/)).toBeNull()
  expect(screen.getByText(/^Opcional\. Con o sin empresa, se crea una oportunidad/)).toBeTruthy()
})

it("vincular a uno existente: pide 20 y, si llegan todos, invita a afinar", async () => {
  const s = servidor({
    "GET /contactos": rutaContactos(Array.from({ length: 1200 }, (_, i) => ({ id: `c${i}`, nombre_completo: `Ana ${i}` }))),
  })
  montar()
  fireEvent.click(screen.getAllByRole("radio")[1])
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "ana" } })
  expect(await screen.findByText("Escribe más para afinar.", {}, { timeout: 5000 })).toBeTruthy()
  expect(screen.getAllByRole("listitem")).toHaveLength(20)
  expect(s.de("GET", "/contactos")).toHaveLength(1)
})
