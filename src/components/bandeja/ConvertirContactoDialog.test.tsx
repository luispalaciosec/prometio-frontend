import { render, screen } from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { ConvertirContactoDialog } from "@/components/bandeja/ConvertirContactoDialog"
import { setVendeAPersonas } from "@/lib/vende-a-personas-store"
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
