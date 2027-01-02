import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { ReportarProblemaDialog } from "@/components/ReportarProblemaDialog"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { ApiError, ErrorSinConexion, SIN_CONEXION } from "@/lib/api-client"
import { abrirReporte, anotarError, reiniciarReporte } from "@/lib/reporte-problema-store"

const apiFetch = vi.hoisted(() => vi.fn())
vi.mock("@/lib/supabase", () => ({ supabase: { auth: {} } }))
vi.mock("@/lib/api-client", async (original) => ({
  ...(await original<typeof import("@/lib/api-client")>()),
  apiFetch,
}))

const NO_SALIO = "No se pudo enviar tu aviso. Copia el texto y mándaselo a quien administra prometIO."
const campo = () => screen.getByLabelText<HTMLTextAreaElement>("¿Qué no te funciona?")
const enviar = () => screen.getByRole<HTMLButtonElement>("button", { name: "Enviar" })
const escribir = (texto: string) => fireEvent.change(campo(), { target: { value: texto } })

beforeEach(() => {
  apiFetch.mockReset()
  apiFetch.mockResolvedValue(undefined)
  reiniciarReporte()
  window.history.replaceState(null, "", "/contactos/c1?q=Ana#notas")
  render(<ReportarProblemaDialog />)
})

const abrir = () => act(() => abrirReporte())

describe("Algo no me funciona", () => {
  it("cerrado no muestra nada; abierto dice qué se envía", () => {
    expect(screen.queryByRole("dialog")).toBeNull()
    abrir()
    expect(screen.getByRole("dialog").textContent).toContain(
      "Se envía con tu nombre, la pantalla donde estás, tu navegador y el último error. No incluye fotos ni datos de tus clientes.",
    )
  })

  it("no deja enviar con menos de 5 caracteres, sin contar espacios, y dice por qué", () => {
    abrir()
    escribir(" no  ")
    expect(enviar().disabled).toBe(true)
    expect(screen.getByText("Escribe al menos 5 caracteres para enviarlo.")).toBeTruthy()
    escribir("No abre")
    expect(enviar().disabled).toBe(false)
    expect(screen.queryByText("Escribe al menos 5 caracteres para enviarlo.")).toBeNull()
  })

  it("envía el texto, la pantalla sin parámetros, el navegador y el último error", async () => {
    anotarError("POST /cotizaciones · 500 · Algo falló")
    abrir()
    escribir("  No abre la cotización  ")
    let terminar!: () => void
    apiFetch.mockReturnValue(new Promise<void>((listo) => (terminar = listo)))
    fireEvent.click(enviar())
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Enviando…" }).disabled).toBe(true)
    await act(async () => terminar())
    expect(screen.getByRole("status").textContent).toBe("Recibido. Ya le llegó a quien administra prometIO.")

    const [ruta, init] = apiFetch.mock.calls[0]
    expect([ruta, init.method]).toEqual(["/reportes-problema", "POST"])
    expect(JSON.parse(init.body)).toEqual({
      texto: "No abre la cotización",
      pantalla: "/contactos/c1",
      navegador: navigator.userAgent.slice(0, 300),
      ultimo_error: "POST /cotizaciones · 500 · Algo falló",
    })
  })

  it("sin errores previos no manda el campo, y al volver a abrir empieza de cero", async () => {
    abrir()
    escribir("No abre")
    fireEvent.click(enviar())
    fireEvent.click(await screen.findByRole("button", { name: "Listo" }))
    expect(JSON.parse(apiFetch.mock.calls[0][1].body)).not.toHaveProperty("ultimo_error")
    abrir()
    expect(campo().value).toBe("")
  })

  it.each([
    ["el correo no sale", new ApiError(503, NO_SALIO), NO_SALIO],
    ["no hay red", new ErrorSinConexion(), SIN_CONEXION],
    [
      "ya mandó varios",
      new ApiError(429, "Ya enviaste varios avisos. Espera unos minutos.", 600, "Prueba de nuevo en 600 s."),
      "Ya enviaste varios avisos. Espera unos minutos.",
    ],
  ])("si %s, el texto sigue ahí y se puede copiar", async (_caso, error, mensaje) => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } })
    apiFetch.mockRejectedValue(error)
    abrir()
    escribir("No abre la cotización")
    fireEvent.click(enviar())
    expect((await screen.findByRole("alert")).textContent).toBe(mensaje)
    expect(campo().value).toBe("No abre la cotización")
    expect(enviar().disabled).toBe(false)
    fireEvent.click(screen.getByRole("button", { name: "Copiar texto" }))
    await screen.findByRole("button", { name: "Copiado" })
    expect(writeText).toHaveBeenCalledWith("No abre la cotización")
    Reflect.deleteProperty(navigator, "clipboard")
  })

  it("cerrarlo sin enviar conserva el texto; cerrar la sesión lo borra", async () => {
    abrir()
    escribir("No abre la cotización")
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    abrir()
    expect(campo().value).toBe("No abre la cotización")
    act(() => reiniciarReporte())
    expect(screen.queryByRole("dialog")).toBeNull()
    abrir()
    expect(campo().value).toBe("")
  })

  it("al cerrar, el foco vuelve a lo que lo abrió", async () => {
    const boton = document.body.appendChild(document.createElement("button"))
    boton.focus()
    abrir()
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }))
    await waitFor(() => expect(document.activeElement).toBe(boton))
    boton.remove()
  })

  describe("si lo que lo abrió ya no está (el aviso con «Avisar»)", () => {
    const abrirDesdeAviso = () => {
      const avisos = document.body.appendChild(document.createElement("ol"))
      avisos.setAttribute("data-sonner-toaster", "")
      const boton = avisos.appendChild(document.createElement("button"))
      act(() => boton.focus())
      abrir()
      return avisos
    }
    const cancelar = () => fireEvent.click(screen.getByRole("button", { name: "Cancelar" }))

    it.each([
      ["vuelve al campo donde estaba", false],
      ["si ese campo ya no está, va al diálogo", true],
    ])("con otro diálogo abierto debajo, %s", async (_caso, quitado) => {
      const debajo = (conCampo: boolean) => (
        <Dialog open>
          <DialogContent aria-describedby={undefined} showCloseButton={false}>
            <DialogTitle>Nueva venta</DialogTitle>
            {conCampo ? <input aria-label="Valor" /> : null}
          </DialogContent>
        </Dialog>
      )
      const { rerender } = render(debajo(true))
      const dialogo = screen.getByRole("dialog", { name: "Nueva venta" })
      const campoValor = screen.getByLabelText("Valor")
      abrirDesdeAviso().remove()
      if (quitado) rerender(debajo(false))
      cancelar()
      await waitFor(() => expect(document.activeElement).toBe(quitado ? dialogo : campoValor))
    })

    it("sin otro diálogo va al menú, también si el aviso todavía se está yendo", async () => {
      const menu = document.body.appendChild(document.createElement("button"))
      menu.setAttribute("aria-label", "Abrir menú")
      const avisos = abrirDesdeAviso()
      cancelar()
      await waitFor(() => expect(document.activeElement).toBe(menu))
      avisos.remove()
      menu.remove()
    })

    it("en el computador, sin botón de menú, va al enlace que abre este diálogo", async () => {
      const menu = document.body.appendChild(document.createElement("button"))
      menu.setAttribute("aria-label", "Abrir menú")
      // Oculto: el navegador ignora `focus()`; jsdom no, así que se imita.
      menu.focus = () => {}
      const enlace = document.body.appendChild(document.createElement("button"))
      enlace.setAttribute("data-abre-reporte", "")
      abrirDesdeAviso().remove()
      cancelar()
      await waitFor(() => expect(document.activeElement).toBe(enlace))
      menu.remove()
      enlace.remove()
    })
  })
})
