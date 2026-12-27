import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { ApiError } from "@/lib/api-client"
import { reiniciarModulos, setModulos } from "@/lib/modulos-store"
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

const SIN_MOSTRAR = "El ejemplo no incluye tus últimos cambios. Actualízalo para verlos."
const SIN_GUARDAR = "Tienes cambios sin guardar."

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
  reiniciarModulos()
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

describe("MarcaPage: carga, orden y barra de guardar", () => {
  it("si la marca no carga, no muestra el formulario en blanco y deja reintentar", async () => {
    api.getOrganizacion.mockRejectedValueOnce(new Error("Failed to fetch"))
    render(<MarcaPage />)
    expect(await screen.findByText("No se pudo cargar tu marca")).toBeTruthy()
    expect(screen.getByText("Revisa tu conexión e inténtalo de nuevo.")).toBeTruthy()
    expect(screen.queryByLabelText("Nombre de la empresa")).toBeNull()
    expect(screen.queryByRole("button", { name: "Guardar" })).toBeNull()
    api.getOrganizacion.mockResolvedValue(org)
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }))
    expect(await screen.findByDisplayValue("Empresa")).toBeTruthy()
    expect(screen.queryByText("No se pudo cargar tu marca")).toBeNull()
  })

  it("las secciones van en orden y Guardar queda al final, fuera de ellas", async () => {
    await montar()
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
      "Logo", "Empresa", "Contacto", "Colores", "Tipografía de los documentos", "Hoja membretada",
      "Vista previa de tus documentos",
    ])
    const boton = screen.getByRole("button", { name: "Guardar" })
    expect(boton.closest("section")).toBeNull()
    expect(boton.closest(".sticky")?.nextElementSibling).toBeNull()
  })

  it("avisa de los cambios sin guardar mientras los haya", async () => {
    api.updateOrganizacion.mockResolvedValue({ ...org, telefono: "099" })
    await montar()
    expect(screen.queryByText(SIN_GUARDAR)).toBeNull()
    fireEvent.change(screen.getByLabelText("Teléfono"), { target: { value: "099" } })
    expect(screen.getByText(SIN_GUARDAR).closest('[role="status"]')).toBeTruthy()
    fireEvent.change(screen.getByLabelText("Teléfono"), { target: { value: "" } })
    expect(screen.queryByText(SIN_GUARDAR)).toBeNull()
    fireEvent.change(screen.getByLabelText("Teléfono"), { target: { value: "099" } })
    guardar()
    await waitFor(() => expect(screen.queryByText(SIN_GUARDAR)).toBeNull())
  })

  it("el mismo color en minúsculas (así lo da el selector) no es un cambio", async () => {
    await montar({ ...org, color_primario: "#05729F" })
    fireEvent.change(screen.getByLabelText("Color primario"), { target: { value: "#05729f" } })
    expect(screen.queryByText(SIN_GUARDAR)).toBeNull()
    fireEvent.change(screen.getByLabelText("Color primario"), { target: { value: "#05729e" } })
    expect(screen.getByText(SIN_GUARDAR)).toBeTruthy()
  })
})

describe("MarcaPage: errores de un campo", () => {
  it.each([
    ["Nombre de la empresa", "  ", "Escribe el nombre de la empresa."],
    ["Email", "hola@", "El email de la empresa no es válido."],
    ["Color primario", "azul", "El color primario no es válido."],
    ["Color cuaternario", "#12", "El color cuaternario no es válido."],
  ])("%s inválido: foco, error enlazado y se borra solo al editar ese campo", async (label, value, mensaje) => {
    await montar()
    const campo = screen.getByLabelText(label)
    const ayuda = campo.getAttribute("aria-describedby")
    fireEvent.change(campo, { target: { value } })
    guardar()
    expect(api.updateOrganizacion).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(campo)
    expect(campo.getAttribute("aria-invalid")).toBe("true")
    const alerta = screen.getByRole("alert")
    expect(alerta.textContent).toContain(mensaje)
    const enlazados = campo.getAttribute("aria-describedby")?.split(" ") ?? []
    expect(enlazados).toContain(alerta.id)
    if (ayuda) {
      expect(enlazados).toContain(ayuda)
    }
    fireEvent.change(screen.getByLabelText("Teléfono"), { target: { value: "099" } })
    expect(screen.queryByRole("alert")).toBeTruthy()
    fireEvent.change(campo, { target: { value: "otro" } })
    expect(screen.queryByRole("alert")).toBeNull()
    expect(campo.getAttribute("aria-invalid")).toBeNull()
  })

  it("subir un logo: lo anuncia, y el error sale bajo su campo", async () => {
    let fallar: (e: Error) => void = () => {}
    api.uploadLogoOscuroOrganizacion.mockImplementation(() => new Promise((_, reject) => (fallar = reject)))
    await montar()
    const campo = screen.getByLabelText("Logo para fondos oscuros")
    const seccion = screen.getByRole("region", { name: "Logo" })
    const estados = within(seccion).getAllByRole("status")
    expect(estados.map((e) => e.textContent)).toEqual(["", ""])
    fireEvent.change(campo, { target: { files: [new File(["x"], "l.png")] } })
    expect(estados.map((e) => e.textContent)).toEqual(["", "Subiendo tu logo…"])
    await act(async () => fallar(new ApiError(422, "El logo no puede superar 2 MB.")))
    expect(estados.map((e) => e.textContent)).toEqual(["", ""])
    const alerta = within(seccion).getByRole("alert")
    expect(alerta.textContent).toBe("El logo no puede superar 2 MB.")
    expect(campo.getAttribute("aria-describedby")?.split(" ")).toContain(alerta.id)
    expect(within(seccion).getAllByText(/Se guarda al subirlo\./)).toHaveLength(2)
  })

  it("el rechazo de la hoja queda justo bajo la ayuda del archivo y enlazado", async () => {
    api.uploadHojaOrganizacion.mockRejectedValue(new ApiError(422, "El PDF tiene clave."))
    await montar()
    fireEvent.click(opcion("La mía"))
    subir()
    const alerta = await screen.findByText("El PDF tiene clave.")
    expect(alerta.previousElementSibling?.id).toBe("marca-hoja-ayuda")
    expect(screen.getByLabelText("Subir tu hoja").getAttribute("aria-describedby")?.split(" ")).toContain(alerta.id)
  })

  it("los márgenes salen solo cuando ya hay hoja", async () => {
    api.uploadHojaOrganizacion.mockResolvedValue({ ...org, tiene_hoja: true })
    await montar()
    fireEvent.click(opcion("La mía"))
    expect(screen.queryByLabelText("Margen de arriba (cm)")).toBeNull()
    subir()
    expect(await screen.findByLabelText("Margen de arriba (cm)")).toBeTruthy()
  })
})

describe("MarcaPage: textos y enlaces", () => {
  it("los enlaces a la apariencia abren otra pestaña y no pierden el borrador", async () => {
    await montar()
    const enlaces = screen.getAllByRole("link", { name: /^su apariencia ?\(en otra pestaña\)$/ })
    expect(enlaces).toHaveLength(2)
    for (const enlace of enlaces) {
      expect(enlace.getAttribute("target")).toBe("_blank")
      expect(enlace.getAttribute("rel")).toBe("noopener")
    }
  })

  it("Contífico se menciona solo con su módulo encendido", async () => {
    await montar()
    const ruc = screen.getByLabelText("RUC de la empresa")
    const ayuda = screen.getByText("Se compara con la cuenta de Contífico.")
    expect(ruc.getAttribute("aria-describedby")).toBe(ayuda.id)
    act(() => setModulos({ contifico: false }))
    expect(document.body.textContent).not.toContain("Contífico")
    expect(ruc.getAttribute("aria-describedby")).toBeNull()
  })

  it("cada selector de color dice qué elige", async () => {
    await montar()
    for (const color of ["primario", "secundario", "terciario", "cuaternario"]) {
      expect(screen.queryByLabelText(`Color ${color}`)?.id).toBe(`marca-${color}`)
    }
    expect(screen.getByLabelText("Elegir color primario").getAttribute("type")).toBe("color")
  })
})

describe("MarcaPage: mientras se guarda y al corregir", () => {
  it("lo que se escribe después de enviar se conserva y queda por guardar", async () => {
    let responder: (o: Organizacion) => void = () => {}
    api.updateOrganizacion.mockImplementationOnce(() => new Promise<Organizacion>((resolve) => (responder = resolve)))
    await montar()
    fireEvent.change(screen.getByLabelText("Teléfono"), { target: { value: "099" } })
    guardar()
    fireEvent.change(screen.getByLabelText("Teléfono"), { target: { value: "0991" } })
    fireEvent.change(screen.getByLabelText("Sitio web"), { target: { value: "https://a.example" } })
    await act(async () => responder({ ...org, telefono: "099", email: "nuevo@example.com" }))
    expect((screen.getByLabelText("Teléfono") as HTMLInputElement).value).toBe("0991")
    expect((screen.getByLabelText("Email") as HTMLInputElement).value).toBe("nuevo@example.com")
    guardar()
    await waitFor(() =>
      expect(api.updateOrganizacion).toHaveBeenLastCalledWith({ telefono: "0991", sitio_web_url: "https://a.example" }),
    )
  })

  it("el error de la hoja se va al elegir otra opción", async () => {
    api.updateOrganizacion.mockRejectedValue(new ApiError(409, "Falta aplicar la migración 0112."))
    await montar()
    fireEvent.click(opcion("Automática"))
    guardar()
    const seccion = screen.getByRole("region", { name: "Hoja membretada" })
    await within(seccion).findByRole("alert")
    fireEvent.change(screen.getByLabelText("Teléfono"), { target: { value: "099" } })
    expect(within(seccion).queryByRole("alert")).toBeTruthy()
    fireEvent.click(opcion("Sin hoja"))
    expect(within(seccion).queryByRole("alert")).toBeNull()
  })

  it("el error de la tipografía sale en su sección, sin depender del texto, y se va al cambiarla", async () => {
    api.updateOrganizacion.mockRejectedValue(new ApiError(409, "Mensaje cualquiera."))
    await montar()
    fireEvent.click(opcion("Inter"))
    guardar()
    const seccion = screen.getByRole("region", { name: "Tipografía de los documentos" })
    expect((await within(seccion).findByRole("alert")).textContent).toBe("Mensaje cualquiera.")
    fireEvent.click(opcion("Poppins"))
    expect(within(seccion).queryByRole("alert")).toBeNull()
  })

  it("un error que puede ser de otro campo no se le achaca a la hoja", async () => {
    api.updateOrganizacion.mockRejectedValue(new ApiError(409, "La hoja de datos 0112 no existe."))
    await montar()
    fireEvent.click(opcion("Automática"))
    fireEvent.change(screen.getByLabelText("Descripción del negocio"), { target: { value: "algo" } })
    guardar()
    await waitFor(() => expect((screen.getByRole("button", { name: "Guardar" }) as HTMLButtonElement).disabled).toBe(false))
    expect(screen.queryByRole("alert")).toBeNull()
  })

  it("tras intentar guardar, corregir un margen quita su error y no el del otro", async () => {
    await montar(orgConHoja)
    fireEvent.change(screen.getByLabelText("Margen de arriba (cm)"), { target: { value: "99" } })
    fireEvent.change(screen.getByLabelText("Margen de abajo (cm)"), { target: { value: "99" } })
    guardar()
    expect(screen.getAllByRole("alert")).toHaveLength(2)
    fireEvent.change(screen.getByLabelText("Margen de arriba (cm)"), { target: { value: "98" } })
    expect(screen.getAllByRole("alert").map((a) => a.textContent)).toEqual(["Escribe un número entre 1 y 10."])
  })

  it("«La mía» sin hoja vuelve a ser una indicación si se cambia de opción y se regresa", async () => {
    await montar()
    fireEvent.click(opcion("La mía"))
    guardar()
    expect(screen.getByRole("alert")).toBeTruthy()
    fireEvent.click(opcion("Automática"))
    fireEvent.click(opcion("La mía"))
    expect(screen.queryByRole("alert")).toBeNull()
  })

  it("la zona que anuncia el estado de la hoja existe siempre", async () => {
    await montar()
    const seccion = screen.getByRole("region", { name: "Hoja membretada" })
    const estado = within(seccion).getByRole("status")
    expect(estado.textContent).toBe("")
    expect(estado.className).not.toContain("hidden")
    api.uploadHojaOrganizacion.mockResolvedValue({ ...org, tiene_hoja: true })
    fireEvent.click(opcion("La mía"))
    subir()
    expect(within(seccion).getByRole("status")).toBe(estado)
    expect(estado.textContent).toContain("medio minuto")
    await waitFor(() => expect(estado.textContent).toContain("Tu hoja está lista"))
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

  it("lleva el nombre y el contacto que aún no se guardan, y solo los que cambiaron", async () => {
    await montar()
    pedirVista()
    await waitFor(() => expect(visor()).toBeTruthy())
    const cambios = [
      ["Nombre de la empresa", " Otra "],
      ["Email", ""],
      ["Teléfono", "099"],
      ["Sitio web", "https://otra.example"],
    ]
    for (const [campo, value] of cambios) {
      const antes = (screen.getByLabelText(campo) as HTMLInputElement).value
      fireEvent.change(screen.getByLabelText(campo), { target: { value } })
      expect(screen.getByText(SIN_MOSTRAR)).toBeTruthy()
      fireEvent.change(screen.getByLabelText(campo), { target: { value: antes } })
      expect(screen.queryByText(SIN_MOSTRAR)).toBeNull()
    }
    cambios.forEach(([campo, value]) => fireEvent.change(screen.getByLabelText(campo), { target: { value } }))
    pedirVista()
    await waitFor(() => expect(visor()?.getAttribute("src")).toContain("blob:2"))
    expect(api.getVistaPreviaMarca.mock.calls[0][0]).not.toHaveProperty("nombre")
    expect(api.getVistaPreviaMarca.mock.calls[1][0]).toEqual({
      color_primario: "#112233",
      color_secundario: null,
      documentos_tipografia: "sistema",
      hoja_modo: "ninguna",
      nombre: "Otra",
      email: null,
      telefono: "099",
      sitio_web_url: "https://otra.example",
    })
  })

  it("guardar lo que ya se ve no la da por vieja", async () => {
    api.updateOrganizacion.mockResolvedValue({ ...org, nombre: "Otra" })
    await montar()
    fireEvent.change(screen.getByLabelText("Nombre de la empresa"), { target: { value: "Otra" } })
    pedirVista()
    await waitFor(() => expect(visor()).toBeTruthy())
    guardar()
    await waitFor(() => expect((screen.getByRole("button", { name: "Guardar" }) as HTMLButtonElement).disabled).toBe(false))
    expect(api.updateOrganizacion).toHaveBeenCalledWith({ nombre: "Otra" })
    expect(screen.queryByText(SIN_MOSTRAR)).toBeNull()
  })

  it.each([
    ["Nombre de la empresa", "  ", "Escribe el nombre de la empresa."],
    ["Email", "hola@", "El email de la empresa no es válido."],
  ])("con %s inválido no se pide y lo explica", async (campo, value, mensaje) => {
    await montar()
    fireEvent.change(screen.getByLabelText(campo), { target: { value } })
    pedirVista()
    const seccion = screen.getByRole("region", { name: "Vista previa de tus documentos" })
    expect(within(seccion).getByRole("alert").textContent).toBe(mensaje)
    expect(api.getVistaPreviaMarca).not.toHaveBeenCalled()
  })

  it("avisa si quedó vieja, y al pedir otra libera la anterior; al salir, la última", async () => {
    const { unmount } = await montar()
    pedirVista()
    await waitFor(() => expect(visor()).toBeTruthy())
    expect(screen.queryByText(SIN_MOSTRAR)).toBeNull()
    fireEvent.click(opcion("Inter"))
    expect(screen.getByText(SIN_MOSTRAR)).toBeTruthy()
    pedirVista()
    await waitFor(() => expect(visor()?.getAttribute("src")).toContain("blob:2"))
    expect(screen.queryByText(SIN_MOSTRAR)).toBeNull()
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
    expect(screen.queryByText(SIN_MOSTRAR)).toBeNull()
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
      "Logo", "Empresa", "Contacto", "Colores", "Vista previa de tus colores",
    ])
    expect(screen.queryByRole("radio")).toBeNull()
    expect(api.getHojaOrganizacion).not.toHaveBeenCalled()
    fireEvent.change(screen.getByLabelText("Teléfono"), { target: { value: "099" } })
    guardar()
    await waitFor(() => expect(api.updateOrganizacion).toHaveBeenCalledWith({ telefono: "099" }))
  })

  it("con la vista previa en PDF ya no sale la muestra antigua", async () => {
    await montar()
    expect(screen.queryByText("Aceptar cotización")).toBeNull()
  })

  it("los textos no usan jerga", async () => {
    await montar(orgConHoja)
    expect(document.body.textContent).not.toMatch(/theme|stripe|tiñen|look|sidebar|header|entregable|widget|\bhex\b/i)
  })

  it("los logos no ofrecen SVG", async () => {
    await montar()
    for (const nombre of ["Logo para fondos claros", "Logo para fondos oscuros"]) {
      expect((screen.getByLabelText(nombre) as HTMLInputElement).accept).toBe("image/png,image/jpeg,image/webp")
    }
    expect(screen.getAllByText(/PNG, JPG o WebP hasta 2 MB/)).toHaveLength(2)
    expect(document.body.textContent).not.toMatch(/svg/i)
  })

  it("subir un logo no borra lo que aún no se guardó", async () => {
    api.uploadLogoOrganizacion.mockResolvedValue({ ...org, logo_url: "https://example.com/l.png" })
    await montar()
    fireEvent.click(opcion("Inter"))
    fireEvent.change(screen.getByLabelText("Logo para fondos claros"), { target: { files: [new File(["x"], "l.png")] } })
    await waitFor(() => expect(document.querySelector('img[src="https://example.com/l.png"]')).toBeTruthy())
    expect(opcion("Inter").getAttribute("aria-checked")).toBe("true")
  })
})

describe("MarcaPage: «Ver ejemplo» con teclado", () => {
  it("conserva el foco mientras prepara el PDF y no lo pide dos veces", async () => {
    let responder!: (blob: Blob) => void
    api.getVistaPreviaMarca.mockImplementation(() => new Promise<Blob>((resolve) => (responder = resolve)))
    await montar()
    const boton = screen.getByRole("button", { name: "Ver ejemplo" })
    boton.focus()
    fireEvent.click(boton)
    const preparando = screen.getByRole("button", { name: "Preparando ejemplo…" })
    expect((preparando as HTMLButtonElement).disabled).toBe(false)
    expect(preparando.getAttribute("aria-disabled")).toBe("true")
    fireEvent.click(preparando)
    expect(api.getVistaPreviaMarca).toHaveBeenCalledTimes(1)
    await act(async () => responder(pdf()))
    expect(document.activeElement).toBe(await screen.findByRole("button", { name: "Actualizar ejemplo" }))
  })
})
