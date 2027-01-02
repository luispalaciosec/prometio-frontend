import { act, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"

import { AnotarAlgo } from "@/components/mi-dia/AnotarAlgo"
import { escribir, pulsar, servidor, VENDEDOR } from "@/test/mover"

globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as never
afterEach(() => vi.unstubAllGlobals())

it("alguien nuevo cuya respuesta se perdió no se crea dos veces; lo corregido después se guarda", async () => {
  let guardada: Record<string, unknown> | null = null
  const s = servidor({
    "POST /contactos": (c) => {
      if (!guardada) {
        guardada = c
        throw new TypeError("Failed to fetch")
      }
      return { json: guardada }
    },
  })
  const onElegir = vi.fn()
  render(<AnotarAlgo perfil={VENDEDOR} onElegir={onElegir} onCerrar={() => {}} onFoco={() => {}} />)
  await pulsar("Es alguien nuevo")
  escribir("Nombre", "Rosa")
  await pulsar("Seguir")
  expect(screen.getByRole("alert")).toBeTruthy()
  escribir("Nombre", "Rosa Nueva")
  await pulsar("Seguir")
  const [uno, dos] = s.de("POST", "/contactos").map((l) => l.cuerpo!.id)
  expect(uno).toMatch(/^[0-9a-f-]{36}$/)
  expect(dos).toBe(uno)
  expect(s.de("PATCH", `/contactos/${uno}`)[0].cuerpo).toMatchObject({ nombre_completo: "Rosa Nueva" })
  expect(onElegir).toHaveBeenCalledOnce()
})

it("si nadie coincide, lo escrito pasa a ser su nombre", async () => {
  const s = servidor({ "GET /contactos": () => ({ json: [] }), "POST /contactos": (c) => ({ json: c }) })
  const onElegir = vi.fn()
  render(<AnotarAlgo perfil={VENDEDOR} onElegir={onElegir} onCerrar={() => {}} onFoco={() => {}} />)
  act(() => screen.getByRole("combobox", { name: "Contacto" }).focus())
  escribir("Contacto", "Gabriela Nueva")
  fireEvent.click(await screen.findByRole("button", { name: "Es alguien nuevo: «Gabriela Nueva»" }))
  expect((screen.getByLabelText("Nombre") as HTMLInputElement).value).toBe("Gabriela Nueva")
  await pulsar("Seguir")
  expect(s.de("POST", "/contactos")[0].cuerpo).toMatchObject({ nombre_completo: "Gabriela Nueva" })
  expect(onElegir).toHaveBeenCalledOnce()
})
