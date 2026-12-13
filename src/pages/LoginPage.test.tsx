import { render, screen } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { LoginPage } from "@/pages/LoginPage"

const getMarcaPublica = vi.hoisted(() => vi.fn())

vi.mock("@/lib/formulario-web-urls", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/formulario-web-urls")>()),
  getMarcaPublica,
}))

vi.mock("@/components/mode-toggle", () => ({ ModeToggle: () => null }))

function renderLogin() {
  return render(
    <MemoryRouter>
      <LoginPage />
    </MemoryRouter>,
  )
}

describe("LoginPage: texto con el nombre de la empresa", () => {
  beforeEach(() => {
    getMarcaPublica.mockReset()
    window.localStorage.clear()
  })

  it("nombra a la empresa cuando la marca pública trae el nombre", async () => {
    getMarcaPublica.mockResolvedValue({ nombre: "Stackio" })
    renderLogin()
    expect(await screen.findByText("Accede con tu correo de Stackio o con Google.")).toBeTruthy()
  })

  it("usa el texto neutro si la marca no trae nombre", async () => {
    getMarcaPublica.mockResolvedValue({})
    renderLogin()
    expect(await screen.findByText("Accede con tu correo o con Google.")).toBeTruthy()
  })

  it("usa el texto neutro si la llamada falla", async () => {
    getMarcaPublica.mockRejectedValue(new Error("red"))
    renderLogin()
    expect(await screen.findByText("Accede con tu correo o con Google.")).toBeTruthy()
  })

  it("pinta de inmediato el nombre cacheado, sin esperar la petición", () => {
    window.localStorage.setItem("prometio-marca-nombre", "Geeks Ecuador")
    getMarcaPublica.mockReturnValue(new Promise(() => {}))
    renderLogin()
    expect(screen.getByText("Accede con tu correo de Geeks Ecuador o con Google.")).toBeTruthy()
  })
})
