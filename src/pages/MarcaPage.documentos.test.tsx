import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { ApiError } from "@/lib/api-client"
import { MarcaPage } from "@/pages/MarcaPage"
import type { Organizacion } from "@/types/organizacion"

/** Lo que responde un backend anterior a la hoja membretada. */
const orgAnterior = {
  id: "o1",
  nombre: "Empresa",
  logo_url: null,
  logo_url_oscuro: null,
  color_primario: "#112233",
  color_secundario: null,
  color_terciario: null,
  color_cuaternario: null,
  sitio_web_url: null,
  email: "hola@example.com",
  telefono: null,
  formulario_radio_bordes_px: 8,
  formulario_tipografia: "sistema",
  formulario_tema: "claro",
  formulario_subtitulo: null,
  formulario_ancho_max_rem: 40,
  formulario_titulo: null,
  formulario_texto_boton: "Enviar",
  formulario_texto_exito: "Listo",
  formulario_redirect_url: null,
  created_at: "",
} as Organizacion

const org: Organizacion = {
  ...orgAnterior,
  documentos_tipografia: "sistema",
  hoja_modo: "ninguna",
  hoja_tamano: "a4",
  hoja_margen_superior_cm: 4,
  hoja_margen_inferior_cm: 2.6,
  tiene_hoja: false,
}
const orgConHoja: Organizacion = { ...org, hoja_modo: "propia", tiene_hoja: true }

const api = vi.hoisted(() => ({
  getOrganizacion: vi.fn(),
  updateOrganizacion: vi.fn(),
  uploadLogoOrganizacion: vi.fn(),
  uploadLogoOscuroOrganizacion: vi.fn(),
  uploadHojaOrganizacion: vi.fn(),
  getHojaOrganizacion: vi.fn(),
  deleteHojaOrganizacion: vi.fn(),
  getVistaPreviaMarca: vi.fn(),
}))
vi.mock("@/lib/api/organizacion", () => api)

const crear = vi.fn()
const liberar = vi.fn()
const pdf = () => new Blob(["%PDF"], { type: "application/pdf" })
const archivo = (bytes = 10) => new File([new Uint8Array(bytes)], "hoja.pdf", { type: "application/pdf" })

/** `visor`: pantalla ancha con mouse (el PDF va incrustado) o teléfono. */
function pantalla(visor: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: visor,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia
}

async function montar(fila: Organizacion = org) {
  api.getOrganizacion.mockResolvedValue(fila)
  const vista = render(<MarcaPage />)
  await waitFor(() => expect((screen.getByLabelText("Nombre de la empresa") as HTMLInputElement).value).toBe("Empresa"))
  return vista
}

const opcion = (nombre: string) => screen.getByRole("radio", { name: nombre })
const guardar = () => fireEvent.click(screen.getByRole("button", { name: "Guardar" }))
const subir = (file = archivo()) =>
  fireEvent.change(screen.getByLabelText(/^(Subir|Reemplazar) tu hoja$/), { target: { files: [file] } })
const pedirVista = () => fireEvent.click(screen.getByRole("button", { name: /^(Ver ejemplo|Actualizar ejemplo)$/ }))

beforeEach(() => {
  vi.resetAllMocks()
  let n = 0
  crear.mockImplementation(() => `blob:${++n}`)
  URL.createObjectURL = crear
  URL.revokeObjectURL = liberar
  Object.defineProperty(navigator, "pdfViewerEnabled", { value: true, configurable: true })
  pantalla(true)
  api.updateOrganizacion.mockResolvedValue(org)
  api.getHojaOrganizacion.mockResolvedValue(new Blob(["x"], { type: "image/jpeg" }))
  api.getVistaPreviaMarca.mockImplementation(() => Promise.resolve(pdf()))
})

describe("MarcaPage: guardar", () => {
  it("manda solo lo que cambió", async () => {
    await montar()
    fireEvent.click(opcion("Poppins"))
    guardar()
    await waitFor(() => expect(api.updateOrganizacion).toHaveBeenCalledWith({ documentos_tipografia: "poppins" }))
  })

  it("sin cambios no llama al backend", async () => {
    await montar()
    guardar()
    expect(api.updateOrganizacion).not.toHaveBeenCalled()
  })

  it("los márgenes viajan solo con la hoja propia y si cambiaron", async () => {
    await montar(orgConHoja)
    fireEvent.change(screen.getByLabelText("Margen de arriba (cm)"), { target: { value: "5.5" } })
    guardar()
    await waitFor(() => expect(api.updateOrganizacion).toHaveBeenCalledWith({ hoja_margen_superior_cm: 5.5 }))
  })

  it("un margen a medio escribir no estorba si se deja de usar la hoja propia", async () => {
    await montar(orgConHoja)
    fireEvent.change(screen.getByLabelText("Margen de arriba (cm)"), { target: { value: "99" } })
    fireEvent.click(opcion("Automática"))
    expect(screen.queryByLabelText("Margen de arriba (cm)")).toBeNull()
    guardar()
    await waitFor(() => expect(api.updateOrganizacion).toHaveBeenCalledWith({ hoja_modo: "automatica" }))
  })

  it.each([
    ["Margen de arriba (cm)", "12.5", "Escribe un número entre 1 y 12."],
    ["Margen de abajo (cm)", "", "Escribe un número entre 1 y 10."],
  ])("%s fuera de rango no se guarda y lo dice", async (campo, value, mensaje) => {
    await montar(orgConHoja)
    fireEvent.change(screen.getByLabelText(campo), { target: { value } })
    guardar()
    expect(screen.getByText(mensaje)).toBeTruthy()
    expect(document.activeElement).toBe(screen.getByLabelText(campo))
    expect(api.updateOrganizacion).not.toHaveBeenCalled()
  })

  it("«La mía» sin hoja no se guarda y lo explica junto al control", async () => {
    await montar()
    fireEvent.click(opcion("La mía"))
    guardar()
    const seccion = screen.getByRole("region", { name: "Hoja membretada" })
    expect(within(seccion).getByRole("alert").textContent).toContain("Sube tu hoja")
    expect(document.activeElement).toBe(screen.getByLabelText("Subir tu hoja"))
    expect(api.updateOrganizacion).not.toHaveBeenCalled()
  })

  it("el error del servidor sobre la hoja sale en su sección y conserva el borrador", async () => {
    api.updateOrganizacion.mockRejectedValue(new ApiError(409, "Falta aplicar la migración 0112."))
    await montar()
    fireEvent.click(opcion("Automática"))
    guardar()
    const seccion = screen.getByRole("region", { name: "Hoja membretada" })
    expect(await within(seccion).findByText("Falta aplicar la migración 0112.")).toBeTruthy()
    expect(opcion("Automática").getAttribute("aria-checked")).toBe("true")
  })
})

describe("MarcaPage: hoja propia", () => {
  it("subirla la elige en el borrador, conserva lo demás y no guarda", async () => {
    api.uploadHojaOrganizacion.mockResolvedValue({ ...org, tiene_hoja: true, hoja_tamano: "carta" })
    await montar()
    fireEvent.change(screen.getByLabelText("Teléfono"), { target: { value: "099" } })
    fireEvent.click(opcion("La mía"))
    subir()
    expect(screen.getByText(/medio minuto/)).toBeTruthy()
    expect((screen.getByRole("button", { name: "Guardar" }) as HTMLButtonElement).disabled).toBe(true)
    expect(await screen.findByLabelText("Reemplazar tu hoja")).toBeTruthy()
    expect(opcion("La mía").getAttribute("aria-checked")).toBe("true")
    expect((screen.getByLabelText("Teléfono") as HTMLInputElement).value).toBe("099")
    expect(api.updateOrganizacion).not.toHaveBeenCalled()
    guardar()
    await waitFor(() => expect(api.updateOrganizacion).toHaveBeenCalledWith({ telefono: "099", hoja_modo: "propia" }))
  })

  it("un error de subida sale en la sección y conserva lo demás", async () => {
    api.uploadHojaOrganizacion.mockRejectedValue(new ApiError(422, "El PDF tiene clave. Quítasela y súbelo otra vez."))
    await montar()
    fireEvent.click(opcion("Outfit"))
    fireEvent.change(screen.getByLabelText("Color primario", { selector: "#marca-primario" }), {
      target: { value: "#abcdef" },
    })
    fireEvent.click(opcion("La mía"))
    subir()
    const seccion = screen.getByRole("region", { name: "Hoja membretada" })
    expect(await within(seccion).findByText("El PDF tiene clave. Quítasela y súbelo otra vez.")).toBeTruthy()
    expect(opcion("Outfit").getAttribute("aria-checked")).toBe("true")
    expect(opcion("La mía").getAttribute("aria-checked")).toBe("true")
    expect(screen.getAllByDisplayValue("#abcdef")).toHaveLength(2) // el campo y el selector de color
  })

  it("un archivo de más de 5 MB se rechaza sin subirlo", async () => {
    await montar()
    fireEvent.click(opcion("La mía"))
    subir(archivo(5 * 1024 * 1024 + 1))
    expect(await screen.findByText("La hoja no puede superar 5 MB.")).toBeTruthy()
    expect(api.uploadHojaOrganizacion).not.toHaveBeenCalled()
  })

  it("quitarla pide confirmación", async () => {
    api.deleteHojaOrganizacion.mockResolvedValue(org)
    await montar(orgConHoja)
    fireEvent.click(screen.getByRole("button", { name: "Quitar hoja" }))
    let dialogo = await screen.findByRole("dialog")
    fireEvent.click(within(dialogo).getByRole("button", { name: "Cancelar" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(api.deleteHojaOrganizacion).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole("button", { name: "Quitar hoja" }))
    dialogo = await screen.findByRole("dialog")
    fireEvent.click(within(dialogo).getByRole("button", { name: "Quitar hoja" }))
    await waitFor(() => expect(opcion("Sin hoja").getAttribute("aria-checked")).toBe("true"))
    expect(api.deleteHojaOrganizacion).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(document.activeElement?.textContent).toBe("Hoja membretada"))
  })

  it("muestra la hoja guardada y libera la imagen al salir", async () => {
    const { unmount, container } = await montar(orgConHoja)
    await waitFor(() => expect(container.querySelector('img[src="blob:1"]')).toBeTruthy())
    unmount()
    expect(liberar).toHaveBeenCalledWith("blob:1")
  })
})

describe("MarcaPage: vista previa", () => {
  const visor = () => screen.queryByTitle("Vista previa de la cotización de ejemplo") as HTMLIFrameElement | null

  it("no se pide sola; con el botón manda el borrador", async () => {
    await montar()
    fireEvent.click(opcion("DM Sans"))
    fireEvent.click(opcion("Automática"))
    expect(api.getVistaPreviaMarca).not.toHaveBeenCalled()
    pedirVista()
    await waitFor(() => expect(visor()?.getAttribute("src")).toContain("blob:1"))
    expect(api.getVistaPreviaMarca.mock.calls[0][0]).toEqual({
      color_primario: "#112233",
      color_secundario: null,
      documentos_tipografia: "dm_sans",
      hoja_modo: "automatica",
    })
    expect(api.updateOrganizacion).not.toHaveBeenCalled()
  })

  it("avisa si quedó vieja, y al pedir otra libera la anterior; al salir, la última", async () => {
    const { unmount } = await montar()
    pedirVista()
    await waitFor(() => expect(visor()).toBeTruthy())
    expect(screen.queryByText("Hay cambios sin mostrar")).toBeNull()
    fireEvent.click(opcion("Inter"))
    expect(screen.getByText("Hay cambios sin mostrar")).toBeTruthy()
    pedirVista()
    await waitFor(() => expect(visor()?.getAttribute("src")).toContain("blob:2"))
    expect(screen.queryByText("Hay cambios sin mostrar")).toBeNull()
    expect(liberar.mock.calls).toEqual([["blob:1"]])
    unmount()
    expect(liberar.mock.calls).toEqual([["blob:1"], ["blob:2"]])
  })

  it("descarta una respuesta vieja que llega después de una nueva", async () => {
    const respuestas: ((b: Blob) => void)[] = []
    api.getVistaPreviaMarca.mockImplementation(() => new Promise<Blob>((resolve) => respuestas.push(resolve)))
    await montar()
    pedirVista()
    fireEvent.click(opcion("Inter"))
    pedirVista()
    expect(respuestas).toHaveLength(2)
    const nueva = pdf()
    await act(async () => respuestas[1](nueva))
    await act(async () => respuestas[0](pdf()))
    expect(crear.mock.calls).toEqual([[nueva]])
    expect(screen.queryByText("Hay cambios sin mostrar")).toBeNull()
  })

  it("una respuesta que llega con la pantalla cerrada no deja nada en memoria", async () => {
    let responder: (b: Blob) => void = () => {}
    api.getVistaPreviaMarca.mockImplementation(() => new Promise<Blob>((resolve) => (responder = resolve)))
    const { unmount } = await montar()
    pedirVista()
    unmount()
    await act(async () => responder(pdf()))
    expect(crear).not.toHaveBeenCalled()
  })

  it("el error del servidor sale en la sección", async () => {
    api.getVistaPreviaMarca.mockRejectedValue(new ApiError(503, "No se pudo cargar tu hoja membretada. Intenta de nuevo."))
    await montar()
    pedirVista()
    const seccion = screen.getByRole("region", { name: "Vista previa de tus documentos" })
    expect(await within(seccion).findByText("No se pudo cargar tu hoja membretada. Intenta de nuevo.")).toBeTruthy()
  })

  it("con «La mía» sin hoja no se pide y lo explica", async () => {
    await montar()
    fireEvent.click(opcion("La mía"))
    pedirVista()
    const seccion = screen.getByRole("region", { name: "Vista previa de tus documentos" })
    expect(within(seccion).getByRole("alert").textContent).toContain("Sube tu hoja")
    expect(api.getVistaPreviaMarca).not.toHaveBeenCalled()
  })

  it("en el teléfono no se incrusta: se abre aparte", async () => {
    pantalla(false)
    await montar()
    pedirVista()
    const enlace = await screen.findByRole("link", { name: /Abrir el PDF/ })
    expect(enlace.getAttribute("href")).toBe("blob:1")
    expect(enlace.getAttribute("target")).toBe("_blank")
    expect(visor()).toBeNull()
  })
})

describe("MarcaPage: lo que no cambia", () => {
  it("con un backend sin los campos nuevos queda la pantalla de hoy", async () => {
    await montar(orgAnterior)
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
      "Logo", "Colores", "Vista previa entregables", "Contacto", "Empresa",
    ])
    expect(screen.queryByRole("radio")).toBeNull()
    expect(api.getHojaOrganizacion).not.toHaveBeenCalled()
    fireEvent.change(screen.getByLabelText("Teléfono"), { target: { value: "099" } })
    guardar()
    await waitFor(() => expect(api.updateOrganizacion).toHaveBeenCalledWith({ telefono: "099" }))
  })

  it("los logos no ofrecen SVG", async () => {
    await montar()
    for (const nombre of ["Logo claro", "Logo oscuro"]) {
      expect((screen.getByLabelText(nombre) as HTMLInputElement).accept).toBe("image/png,image/jpeg,image/webp")
    }
    expect(screen.getByText(/PNG, JPG o WebP hasta 2 MB/)).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/svg/i)
  })

  it("subir un logo no borra lo que aún no se guardó", async () => {
    api.uploadLogoOrganizacion.mockResolvedValue({ ...org, logo_url: "https://example.com/l.png" })
    await montar()
    fireEvent.click(opcion("Inter"))
    fireEvent.change(screen.getByLabelText("Logo claro"), { target: { files: [new File(["x"], "l.png")] } })
    await waitFor(() => expect(document.querySelector('img[src="https://example.com/l.png"]')).toBeTruthy())
    expect(opcion("Inter").getAttribute("aria-checked")).toBe("true")
  })
})
