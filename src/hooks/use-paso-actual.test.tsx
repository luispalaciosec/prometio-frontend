import { act, render } from "@testing-library/react"
import { Fragment, useEffect, useState } from "react"
import { MemoryRouter } from "react-router-dom"
import { expect, it, vi } from "vitest"

import { alDejarPantalla, olvidarPantalla, pantallaActual, usePasoActual } from "@/hooks/use-paso-actual"

let ir: ReturnType<typeof usePasoActual>["ir"]
let remontar: () => void

function Pagina() {
  const paso = usePasoActual()
  useEffect(() => {
    ir = paso.ir
  })
  useEffect(() => olvidarPantalla, [])
  return null
}
function App() {
  const [n, setN] = useState(0)
  useEffect(() => {
    remontar = () => setN((x) => x + 1)
  }, [])
  return (
    <Fragment key={n}>
      <Pagina />
    </Fragment>
  )
}

it("avisa al dejar la pantalla, no cuando la app se vuelve a montar en ella", async () => {
  render(
    <MemoryRouter initialEntries={["/puesta-en-marcha?paso=marca"]}>
      <App />
    </MemoryRouter>,
  )
  const avisar = vi.fn()
  alDejarPantalla(avisar)
  await act(async () => remontar())
  expect(pantallaActual()).toBe("paso=marca")
  expect(avisar).not.toHaveBeenCalled()
  await act(async () => ir("meta"))
  expect(avisar).toHaveBeenCalledTimes(1)
  await act(async () => ir("marca"))
  expect(avisar).toHaveBeenCalledTimes(1)
})
