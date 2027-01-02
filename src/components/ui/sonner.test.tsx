import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { toast } from "sonner"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { Toaster } from "@/components/ui/sonner"
import { FALLO_NUESTRO } from "@/lib/api-client"
import { reiniciarReporte, useReporteProblema } from "@/lib/reporte-problema-store"
import { AVISO_SESION, SESION_TERMINADA } from "@/lib/sesion-api"

vi.mock("@/components/theme-context", () => ({ useTheme: () => ({ theme: "light" }) }))
vi.mock("@/lib/supabase", () => ({ supabase: { auth: {} } }))

// jsdom no la trae y Sonner la usa al tocar un aviso.
Element.prototype.setPointerCapture ??= () => {}

beforeEach(() => {
  toast.getToasts().forEach((aviso) => toast.dismiss(aviso.id))
  reiniciarReporte()
})

describe("Toaster", () => {
  it("un fallo nuestro trae «Avisar», que abre el aviso", async () => {
    render(<Toaster />)
    act(() => void toast.error(FALLO_NUESTRO))
    fireEvent.click(await screen.findByRole("button", { name: "Avisar" }))
    expect(useReporteProblema.getState().abierto).toBe(true)
  })

  it("los demás avisos no lo llevan", async () => {
    render(<Toaster />)
    act(() => void toast.error("Falta el valor."))
    await screen.findByText("Falta el valor.")
    expect(screen.queryByRole("button", { name: "Avisar" })).toBeNull()
  })

  it("de «Tu sesión terminó» queda uno solo, aunque cada pantalla muestre su error", async () => {
    render(<Toaster />)
    act(() => {
      toast.error(SESION_TERMINADA, { id: AVISO_SESION })
      toast.error(SESION_TERMINADA)
      toast.error(SESION_TERMINADA)
    })
    await screen.findAllByText(SESION_TERMINADA)
    await waitFor(() => expect(screen.getAllByText(SESION_TERMINADA)).toHaveLength(1))
  })

  it("tocar un aviso no cierra el diálogo donde la persona está escribiendo", async () => {
    const cerrar = vi.fn()
    render(
      <>
        <Dialog open onOpenChange={cerrar}>
          <DialogContent aria-describedby={undefined}>
            <DialogTitle>Nueva venta</DialogTitle>
          </DialogContent>
        </Dialog>
        <Toaster />
      </>,
    )
    act(() => void toast.error("Falta el valor."))
    const aviso = await screen.findByText("Falta el valor.")
    // Radix escucha los toques de fuera, y decide si cierra, un turno después.
    const unTurno = () => act(() => new Promise((listo) => setTimeout(listo, 20)))
    await unTurno()
    fireEvent.pointerDown(aviso)
    fireEvent.click(aviso)
    await unTurno()
    expect(cerrar).not.toHaveBeenCalled()
    fireEvent.pointerDown(document.body)
    fireEvent.click(document.body)
    await unTurno()
    expect(cerrar).toHaveBeenCalledWith(false)
  })
})
