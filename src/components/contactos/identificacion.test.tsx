import { act, fireEvent, render, screen } from "@testing-library/react"
import { MemoryRouter, Route, Routes } from "react-router-dom"
import { toast } from "sonner"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { ContactoAltaDialog } from "@/components/contactos/ContactoAltaDialog"
import { createContacto } from "@/lib/api/contacto"
import { setVendeAPersonas } from "@/lib/vende-a-personas-store"
import { ContactoPage } from "@/pages/ContactoPage"
import { escribir, pulsar, servidor } from "@/test/mover"

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }))
vi.mock("@/components/contactos/ContactoRecorrido", () => ({ ContactoRecorrido: () => null }))
vi.mock("@/components/pipeline/ActividadesSection", () => ({ ActividadesSection: () => null }))

const AYUDA = "Sale en sus cotizaciones cuando compra como persona."
const FALTA = "Falta aplicar la migración 0116."
const CONTACTO = { id: "c1", nombre_completo: "Ana", etapa_ciclo_vida: "contacto", elegible_marketing: true, activo: true }
const nada = () => {}
const campo = () => screen.queryByLabelText("Identificación") as HTMLInputElement | null

beforeEach(() => vi.clearAllMocks())
afterEach(() => vi.unstubAllGlobals())

async function ficha(extra: object = {}, patch?: Parameters<typeof servidor>[0][string]) {
  const s = servidor({
    "GET /contactos/c1": () => ({ json: { ...CONTACTO, ...extra } }),
    "PATCH /contactos/c1": patch ?? ((cuerpo) => ({ json: { ...CONTACTO, ...extra, ...cuerpo } })),
  })
  render(
    <MemoryRouter initialEntries={["/contactos/c1"]}>
      <Routes>
        <Route path="/contactos/:id" element={<ContactoPage />} />
      </Routes>
    </MemoryRouter>,
  )
  await screen.findByLabelText("Nombre completo")
  return { cuerpo: () => s.de("PATCH", "/contactos/c1").at(-1)!.cuerpo! }
}

describe("Identificación del contacto", () => {
  it("encendido: se ve con su ayuda, y se guarda sin espacios", async () => {
    setVendeAPersonas(true)
    const s = await ficha({ identificacion_fiscal: null })
    expect(campo()!.maxLength).toBe(40)
    expect(document.getElementById(campo()!.getAttribute("aria-describedby")!)?.textContent).toBe(AYUDA)
    escribir("Identificación", " 0912345678 ")
    await pulsar("Guardar")
    expect(s.cuerpo().identificacion_fiscal).toBe("0912345678")
    expect(campo()!.value).toBe("0912345678")
  })

  it("apagado y sin valor: ni se ve ni se envía", async () => {
    setVendeAPersonas(false)
    const s = await ficha()
    expect(campo()).toBeNull()
    await pulsar("Guardar")
    expect(s.cuerpo()).not.toHaveProperty("identificacion_fiscal")
  })

  it("apagado pero con valor: se ve y se puede vaciar", async () => {
    setVendeAPersonas(false)
    const s = await ficha({ identificacion_fiscal: "0912345678" })
    expect(campo()!.value).toBe("0912345678")
    escribir("Identificación", "")
    await pulsar("Guardar")
    expect(s.cuerpo().identificacion_fiscal).toBeNull()
  })

  it("sin tocarla no se envía", async () => {
    setVendeAPersonas(true)
    const s = await ficha({ identificacion_fiscal: "0912345678" })
    await pulsar("Guardar")
    expect(s.cuerpo()).not.toHaveProperty("identificacion_fiscal")
  })

  it("sin la migración muestra el mensaje del servidor y conserva lo escrito", async () => {
    setVendeAPersonas(true)
    await ficha({}, () => ({ status: 409, json: { detail: FALTA } }))
    escribir("Identificación", "0912345678")
    await pulsar("Guardar")
    expect(toast.error).toHaveBeenCalledWith(FALTA)
    expect(campo()!.value).toBe("0912345678")
  })

  it("en el alta aparece solo encendido", () => {
    setVendeAPersonas(false)
    const onConfirm = vi.fn()
    render(<ContactoAltaDialog open enviando={false} empresas={[]} onConfirm={onConfirm} onCancel={nada} />)
    expect(campo()).toBeNull()
    act(() => setVendeAPersonas(true))
    expect(screen.getByText(AYUDA)).toBeTruthy()
    escribir("Nombre completo", "Ana")
    escribir("Identificación", "0912345678")
    fireEvent.click(screen.getByRole("button", { name: "Crear" }))
    expect(onConfirm).toHaveBeenCalledWith(expect.objectContaining({ identificacion_fiscal: "0912345678" }))
  })

  it("al crear va solo si se escribió", async () => {
    const s = servidor({ "POST /contactos": () => ({ json: CONTACTO }) })
    await createContacto({ nombre_completo: "Ana", identificacion_fiscal: "  " })
    await createContacto({ nombre_completo: "Ana", identificacion_fiscal: " 09 " })
    const [vacia, escrita] = s.de("POST", "/contactos").map((l) => l.cuerpo!)
    expect(vacia).not.toHaveProperty("identificacion_fiscal")
    expect(escrita.identificacion_fiscal).toBe("09")
  })
})
