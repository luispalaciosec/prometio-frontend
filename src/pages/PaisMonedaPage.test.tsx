import { StrictMode } from "react"
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { MemoryRouter, Route, Routes } from "react-router-dom"
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import { AdminRoute } from "@/components/auth-routes"
import { RegionalGate } from "@/components/regional-gate"
import { ApiError } from "@/lib/api-client"
import { getCatalogoPaises, guardarPaisMoneda, type CatalogoPaises } from "@/lib/api/paises"
import { getConfiguracionGeneral } from "@/lib/config-api"
import { reiniciarModulos } from "@/lib/modulos-store"
import { formatMoney } from "@/lib/regional"
import { leerRegional } from "@/lib/regional-store"
import { PaisMonedaPage } from "@/pages/PaisMonedaPage"
import { useAuthStore } from "@/store/auth-store"
import { sinRegional } from "@/test/regional"
import type { ConfiguracionGeneral } from "@/types/configuracion-general"
import type { Perfil } from "@/types/perfil"

vi.mock("@/lib/api/paises", () => ({ getCatalogoPaises: vi.fn(), guardarPaisMoneda: vi.fn() }))
vi.mock("@/lib/config-api", () => ({ getConfiguracionGeneral: vi.fn() }))
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock("sonner", () => ({ toast }))

const Z = (zona: string, nombre: string) => ({ zona, nombre })

const CATALOGO: CatalogoPaises = {
  paises: [
    {
      codigo: "EC", nombre: "Ecuador", moneda: "USD", zonas: [Z("America/Guayaquil", "Guayaquil"), Z("Pacific/Galapagos", "Galápagos")],
      formato_numeros: "coma", nombre_impuesto: "IVA", nombre_id_fiscal: "RUC", prefijo_telefono: "593",
    },
    {
      codigo: "CO", nombre: "Colombia", moneda: "COP", zonas: [Z("America/Bogota", "Bogotá")],
      formato_numeros: "coma", nombre_impuesto: "IVA", nombre_id_fiscal: "NIT", prefijo_telefono: "57",
    },
    {
      codigo: "PE", nombre: "Perú", moneda: "PEN", zonas: [Z("America/Lima", "Lima")],
      formato_numeros: "punto", nombre_impuesto: "IGV", nombre_id_fiscal: "RUC", prefijo_telefono: "51",
    },
  ],
  monedas: [
    { codigo: "USD", nombre: "Dólar estadounidense", simbolo: "$", decimales: 2 },
    { codigo: "COP", nombre: "Peso colombiano", simbolo: "$", decimales: 0 },
    { codigo: "PEN", nombre: "Sol peruano", simbolo: "S/", decimales: 2 },
    { codigo: "JPY", nombre: "Yen japonés", simbolo: "JPY", decimales: 2 },
  ],
  zonas: [
    Z("America/Guayaquil", "Guayaquil"), Z("America/Bogota", "Bogota"), Z("America/Lima", "Lima"),
    Z("Pacific/Galapagos", "Galapagos"), Z("Asia/Tokyo", "Tokio"),
  ],
}

const EC_CFG = {
  pais: "EC", pais_nombre: "Ecuador", moneda: "USD", zona_horaria: "America/Guayaquil", formato_numeros: "coma",
  nombre_impuesto: "IVA", nombre_id_fiscal: "RUC", prefijo_telefono: "593", moneda_editable: true, modulo_contifico: false,
}
const cfg = (extra: Partial<ConfiguracionGeneral> = {}) => ({ ...EC_CFG, ...extra }) as ConfiguracionGeneral

beforeAll(() => {
  Element.prototype.hasPointerCapture ??= () => false
  Element.prototype.releasePointerCapture ??= () => {}
  Element.prototype.scrollIntoView ??= () => {}
})

function montar() {
  return render(
    <MemoryRouter initialEntries={["/configuracion/pais"]}>
      <Routes>
        <Route path="/configuracion/pais" element={<AdminRoute><PaisMonedaPage /></AdminRoute>} />
        <Route path="/" element={<p>inicio</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

async function elegirPais(nombre: string) {
  const select = await screen.findByRole("combobox", { name: "País" })
  fireEvent.pointerDown(select, { button: 0, ctrlKey: false, pointerType: "mouse" })
  fireEvent.click(await screen.findByRole("option", { name: nombre }))
}

const guardar = () => screen.getByRole("button", { name: "Guardar cambios" }) as HTMLButtonElement

describe("PaisMonedaPage", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    sinRegional()
    reiniciarModulos()
    useAuthStore.setState({ perfil: { equipo: "administrativo" } as Perfil, loading: false })
    vi.mocked(getConfiguracionGeneral).mockResolvedValue(cfg())
    vi.mocked(getCatalogoPaises).mockResolvedValue(CATALOGO)
    vi.mocked(guardarPaisMoneda).mockImplementation(async (r) => cfg({ ...r }))
  })

  it("un vendedor no ve la página", async () => {
    useAuthStore.setState({ perfil: { equipo: "ventas" } as Perfil, loading: false })
    montar()
    await screen.findByText("inicio")
    expect(screen.queryByRole("combobox", { name: "País" })).toBeNull()
  })

  it("muestra el estado de carga y, si falla, permite reintentar", async () => {
    vi.mocked(getCatalogoPaises).mockRejectedValueOnce(new Error("x"))
    montar()
    expect(screen.getByRole("status", { name: "Cargando" })).toBeTruthy()
    fireEvent.click(await screen.findByRole("button", { name: "Reintentar" }))
    expect(await screen.findByRole("combobox", { name: "País" })).toBeTruthy()
  })

  it("con el país actual no hay nada que guardar", async () => {
    montar()
    await screen.findByRole("combobox", { name: "País" })
    expect(guardar().disabled).toBe(true)
    expect(screen.getByText("No hay cambios para guardar.")).toBeTruthy()
  })

  it("elegir Colombia muestra el ejemplo en vivo y los cambios antes de guardar, sin tocar el resto de la app", async () => {
    montar()
    await elegirPais("Colombia")
    const ejemplo = screen.getByRole("group", { name: "Así se verá" })
    expect(within(ejemplo).getByText("$1.235")).toBeTruthy()
    expect(within(ejemplo).getByText("Subtotal sin IVA")).toBeTruthy()
    expect(within(ejemplo).getByText("NIT")).toBeTruthy()
    const cambios = screen.getByRole("list", { name: "Qué va a cambiar" })
    expect(within(cambios).getByText("Moneda").parentElement?.textContent).toContain("Dólar estadounidense (USD)")
    expect(within(cambios).getByText("Moneda").parentElement?.textContent).toContain("Peso colombiano (COP)")
    expect(within(cambios).getByText("Identificación fiscal").parentElement?.textContent).toContain("RUC")
    expect(within(cambios).queryByText("Nombre del impuesto")).toBeNull() // IVA → IVA no cambia
    expect(guardar().disabled).toBe(false)
    expect(formatMoney(1234.56)).toBe("$1.234,56") // el resto de la app sigue en Ecuador
    expect(leerRegional().pais).toBe("EC")
  })

  it("guardar manda un solo PATCH con los ocho datos y actualiza la app al instante", async () => {
    montar()
    await elegirPais("Colombia")
    fireEvent.click(guardar())
    fireEvent.click(await screen.findByRole("button", { name: "Guardar y cambiar la moneda" }))
    await waitFor(() => expect(guardarPaisMoneda).toHaveBeenCalledTimes(1))
    expect(guardarPaisMoneda).toHaveBeenCalledWith({
      pais: "CO", pais_nombre: "Colombia", moneda: "COP", zona_horaria: "America/Bogota", formato_numeros: "coma",
      nombre_impuesto: "IVA", nombre_id_fiscal: "NIT", prefijo_telefono: "57",
    })
    await waitFor(() => expect(leerRegional().pais).toBe("CO"))
    expect(toast.success).toHaveBeenCalled()
  })

  it("un cambio de moneda pide confirmar y avisa que los precios del catálogo no se convierten", async () => {
    montar()
    await elegirPais("Colombia")
    fireEvent.click(guardar())
    const dialogo = await screen.findByRole("dialog")
    expect(within(dialogo).getByText(/no se convierten/)).toBeTruthy()
    expect(guardarPaisMoneda).not.toHaveBeenCalled()
    fireEvent.click(within(dialogo).getByRole("button", { name: "Cancelar" }))
    expect(guardarPaisMoneda).not.toHaveBeenCalled()
  })

  it("sin cambio de moneda guarda sin pedir confirmación", async () => {
    montar()
    await elegirPais("Perú") // la moneda se vuelve a poner a mano en USD: sin cambio de moneda no hay diálogo
    fireEvent.click(screen.getByRole("button", { name: "Ajustar los detalles" }))
    fireEvent.click(screen.getByRole("button", { name: /Sol peruano/ }))
    fireEvent.click(await screen.findByRole("option", { name: /Dólar estadounidense/ }))
    fireEvent.click(guardar())
    expect(screen.queryByRole("dialog")).toBeNull()
    await waitFor(() => expect(guardarPaisMoneda).toHaveBeenCalledTimes(1))
    expect(vi.mocked(guardarPaisMoneda).mock.calls[0][0].moneda).toBe("USD")
  })

  it("con la moneda bloqueada la conserva, dice el motivo y deja cambiar lo demás", async () => {
    vi.mocked(getConfiguracionGeneral).mockResolvedValue(cfg({ moneda_editable: false }))
    montar()
    await elegirPais("Colombia")
    expect(screen.getByText(/ya hay cotizaciones enviadas, contratos o ventas ganadas/i)).toBeTruthy()
    const botonMoneda = screen.getByRole("button", { name: /Moneda/ }) as HTMLButtonElement
    expect(botonMoneda.disabled).toBe(true)
    expect(document.getElementById(botonMoneda.getAttribute("aria-describedby") ?? "")?.textContent).toMatch(/no se puede cambiar/)
    fireEvent.click(guardar())
    expect(screen.queryByRole("dialog")).toBeNull()
    await waitFor(() => expect(guardarPaisMoneda).toHaveBeenCalled())
    expect(vi.mocked(guardarPaisMoneda).mock.calls[0][0]).toMatchObject({ pais: "CO", moneda: "USD", nombre_id_fiscal: "NIT" })
  })

  it("«Otro» pide el nombre del país y ofrece búsqueda de zonas y monedas", async () => {
    montar()
    await elegirPais("Otro país")
    expect(guardar().disabled).toBe(true)
    fireEvent.change(screen.getByLabelText("Nombre del país"), { target: { value: "Japón" } })
    const zona = screen.getByRole("combobox", { name: "Zona horaria" })
    fireEvent.change(zona, { target: { value: "tok" } })
    fireEvent.click(await screen.findByRole("option", { name: /Tokio/ }))
    const moneda = screen.getByRole("combobox", { name: "Moneda" })
    fireEvent.change(moneda, { target: { value: "yen" } })
    fireEvent.click(await screen.findByRole("option", { name: /Yen japonés/ }))
    fireEvent.change(screen.getByLabelText("Nombre del impuesto"), { target: { value: "IVA" } })
    fireEvent.change(screen.getByLabelText("Identificación fiscal"), { target: { value: "RUC" } })
    fireEvent.change(screen.getByLabelText("Prefijo telefónico"), { target: { value: "81" } })
    expect(guardar().disabled).toBe(false)
  })

  it("un error del servidor sale junto al botón y no pierde lo elegido", async () => {
    vi.mocked(guardarPaisMoneda).mockRejectedValue(new ApiError(503, "No se pudo comprobar. Intenta de nuevo."))
    montar()
    await elegirPais("Colombia")
    fireEvent.click(guardar())
    fireEvent.click(await screen.findByRole("button", { name: "Guardar y cambiar la moneda" }))
    expect((await screen.findByRole("alert")).textContent).toContain("No se pudo comprobar. Intenta de nuevo.")
    expect(within(screen.getByRole("group", { name: "Así se verá" })).getByText("$1.235")).toBeTruthy()
    expect(leerRegional().pais).toBe("EC")
  })

  it("con Contífico encendido y otro país avisa, con enlace a Módulos, y no deja guardar", async () => {
    vi.mocked(getConfiguracionGeneral).mockResolvedValue(cfg({ modulo_contifico: true }))
    montar()
    await elegirPais("Colombia")
    const aviso = await screen.findByText(/Apaga Contífico/)
    expect(aviso.closest("p, div")?.querySelector("a")?.getAttribute("href")).toBe("/configuracion/modulos")
    expect(guardar().disabled).toBe(true)
  })

  it("recuerda revisar la tasa del impuesto, con enlace a Márgenes e impuestos", async () => {
    montar()
    await screen.findByRole("combobox", { name: "País" })
    const enlace = screen.getByRole("link", { name: "Márgenes e impuestos" })
    expect(enlace.getAttribute("href")).toBe("/configuracion/margenes")
  })

  it("tras guardar, el foco queda en el título", async () => {
    montar()
    await elegirPais("Colombia")
    fireEvent.click(guardar())
    await act(async () => {
      fireEvent.click(await screen.findByRole("button", { name: "Guardar y cambiar la moneda" }))
    })
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("heading", { level: 1 })))
  })

  it("la lista de zonas de un país muestra una sola opción por zona", async () => {
    montar()
    await elegirPais("Colombia")
    fireEvent.click(screen.getByRole("button", { name: "Ajustar los detalles" }))
    fireEvent.click(screen.getByRole("button", { name: /Zona horaria: Bogotá/ }))
    const opciones = await screen.findAllByRole("option", { name: "Bogotá" })
    expect(opciones).toHaveLength(1)
    const ids = screen.getAllByRole("option").map((o) => o.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it("el botón del selector anuncia su campo y el foco se queda ahí tras elegir", async () => {
    montar()
    await elegirPais("Perú")
    fireEvent.click(screen.getByRole("button", { name: "Ajustar los detalles" }))
    fireEvent.click(screen.getByRole("button", { name: /Moneda: Sol peruano/ }))
    fireEvent.click(await screen.findByRole("option", { name: /Dólar estadounidense/ }))
    const boton = screen.getByRole("button", { name: /Moneda: Dólar estadounidense/ })
    await waitFor(() => expect(document.activeElement).toBe(boton))
  })

  it("dos clics rápidos en confirmar mandan un solo PATCH", async () => {
    let resolver!: (c: ConfiguracionGeneral) => void
    vi.mocked(guardarPaisMoneda).mockReturnValue(new Promise((r) => (resolver = r)))
    montar()
    await elegirPais("Colombia")
    fireEvent.click(guardar())
    const confirmar = await screen.findByRole("button", { name: "Guardar y cambiar la moneda" })
    act(() => {
      confirmar.click()
      confirmar.click()
    })
    expect(guardarPaisMoneda).toHaveBeenCalledTimes(1)
    await act(async () => resolver(cfg()))
  })

  it("tras un error al guardar, el foco queda en el botón Guardar y no cae al documento", async () => {
    vi.mocked(guardarPaisMoneda).mockRejectedValue(new ApiError(422, "Regla incumplida."))
    montar()
    await elegirPais("Perú")
    fireEvent.click(screen.getByRole("button", { name: "Ajustar los detalles" }))
    fireEvent.click(screen.getByRole("button", { name: /Moneda: Sol peruano/ }))
    fireEvent.click(await screen.findByRole("option", { name: /Dólar estadounidense/ }))
    guardar().focus()
    fireEvent.click(guardar())
    await screen.findByRole("alert")
    expect(document.activeElement).toBe(guardar())
    expect(guardar().getAttribute("aria-disabled")).not.toBe("true")
  })

  it("con el panel forzado abierto (Otro) no hay botón Ajustar", async () => {
    montar()
    await elegirPais("Otro país")
    expect(screen.queryByRole("button", { name: "Ajustar los detalles" })).toBeNull()
  })

  it("«Otro» se guarda con los nombres sin espacios sobrantes y el payload exacto", async () => {
    montar()
    await elegirPais("Otro país")
    fireEvent.change(screen.getByLabelText("Nombre del país"), { target: { value: "  Japón " } })
    fireEvent.change(screen.getByRole("combobox", { name: "Zona horaria" }), { target: { value: "tok" } })
    fireEvent.click(await screen.findByRole("option", { name: /Tokio/ }))
    fireEvent.change(screen.getByRole("combobox", { name: "Moneda" }), { target: { value: "yen" } })
    fireEvent.click(await screen.findByRole("option", { name: /Yen japonés/ }))
    fireEvent.change(screen.getByLabelText("Nombre del impuesto"), { target: { value: " IVA " } })
    fireEvent.change(screen.getByLabelText("Identificación fiscal"), { target: { value: " RUC " } })
    fireEvent.change(screen.getByLabelText("Prefijo telefónico"), { target: { value: "81" } })
    fireEvent.click(guardar())
    fireEvent.click(await screen.findByRole("button", { name: "Guardar y cambiar la moneda" }))
    await waitFor(() => expect(guardarPaisMoneda).toHaveBeenCalledTimes(1))
    expect(guardarPaisMoneda).toHaveBeenCalledWith({
      pais: "OTRO", pais_nombre: "Japón", moneda: "JPY", zona_horaria: "Asia/Tokyo", formato_numeros: "coma",
      nombre_impuesto: "IVA", nombre_id_fiscal: "RUC", prefijo_telefono: "81",
    })
  })

  it("volver al país de origen deja sin cambios, y de «Otro» a un país de la lista propone todo de nuevo", async () => {
    montar()
    await elegirPais("Colombia")
    await elegirPais("Ecuador")
    expect(screen.getByText("No hay cambios para guardar.")).toBeTruthy()
    expect(guardar().disabled).toBe(true)
    await elegirPais("Otro país")
    await elegirPais("Perú")
    const cambios = screen.getByRole("list", { name: "Qué va a cambiar" })
    expect(within(cambios).getByText("Moneda").parentElement?.textContent).toContain("Sol peruano (PEN)")
    expect(within(cambios).getByText("Nombre del impuesto").parentElement?.textContent).toContain("IGV")
    expect(guardar().disabled).toBe(false)
  })

  it("dentro de la puerta real: guardar deja el aviso, la pantalla con lo nuevo y el foco en el título", async () => {
    let guardada = cfg()
    vi.mocked(getConfiguracionGeneral).mockImplementation(async () => guardada)
    vi.mocked(guardarPaisMoneda).mockImplementation(async (r) => (guardada = cfg({ ...r })))
    useAuthStore.setState({ perfil: { equipo: "administrativo", organizacion_id: "org-1" } as Perfil, loading: false })
    render(
      <MemoryRouter initialEntries={["/configuracion/pais"]}>
        <RegionalGate>
          <Routes>
            <Route path="/configuracion/pais" element={<AdminRoute><PaisMonedaPage /></AdminRoute>} />
          </Routes>
        </RegionalGate>
      </MemoryRouter>,
    )
    await elegirPais("Colombia")
    fireEvent.click(guardar())
    fireEvent.click(await screen.findByRole("button", { name: "Guardar y cambiar la moneda" }))
    await waitFor(() => expect(toast.success).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(screen.getByRole("combobox", { name: "País" }).textContent).toContain("Colombia"))
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("heading", { level: 1 })))
    expect(guardar().disabled).toBe(true)
  })

  it("la zona sale con el nombre del país (Bogotá) en el ejemplo y en la lista de cambios, aunque el catálogo global no lleve tilde", async () => {
    montar()
    await elegirPais("Colombia")
    const ejemplo = screen.getByRole("group", { name: "Así se verá" })
    expect(within(ejemplo).getByText(/Hora ahora \(Bogotá\)/)).toBeTruthy()
    const cambios = screen.getByRole("list", { name: "Qué va a cambiar" })
    expect(within(cambios).getByText("Zona horaria").parentElement?.textContent).toContain("Bogotá")
    expect(within(cambios).getByText("Zona horaria").parentElement?.textContent).not.toContain("Bogota,")
  })

  it("la lista de zonas ofrece el nombre con tilde cuando un país lo define", async () => {
    montar()
    await elegirPais("Perú")
    fireEvent.click(screen.getByRole("button", { name: "Ajustar los detalles" }))
    fireEvent.click(screen.getByRole("button", { name: /Zona horaria: Lima/ }))
    expect(await screen.findByRole("option", { name: "Bogotá" })).toBeTruthy()
    expect(screen.queryByRole("option", { name: "Bogota" })).toBeNull()
    expect(screen.getByRole("option", { name: "Galápagos" })).toBeTruthy()
  })

  it("«Ajustar los detalles» es un botón con chevron que gira al abrirse", async () => {
    montar()
    await elegirPais("Colombia")
    const boton = screen.getByRole("button", { name: "Ajustar los detalles" })
    const chevron = boton.querySelector("svg")
    expect(chevron).not.toBeNull()
    expect(boton.getAttribute("aria-expanded")).toBe("false")
    expect(chevron?.getAttribute("class")).not.toContain("rotate-180")
    fireEvent.click(boton)
    expect(boton.getAttribute("aria-expanded")).toBe("true")
    expect(chevron?.getAttribute("class")).toContain("rotate-180")
  })

  it("dentro de StrictMode y de la puerta real, el foco queda en el título tras guardar", async () => {
    let guardada = cfg()
    vi.mocked(getConfiguracionGeneral).mockImplementation(async () => guardada)
    vi.mocked(guardarPaisMoneda).mockImplementation(async (r) => (guardada = cfg({ ...r })))
    useAuthStore.setState({ perfil: { equipo: "administrativo", organizacion_id: "org-1" } as Perfil, loading: false })
    render(
      <StrictMode>
        <MemoryRouter initialEntries={["/configuracion/pais"]}>
          <RegionalGate>
            <Routes>
              <Route path="/configuracion/pais" element={<AdminRoute><PaisMonedaPage /></AdminRoute>} />
            </Routes>
          </RegionalGate>
        </MemoryRouter>
      </StrictMode>,
    )
    await elegirPais("Colombia")
    fireEvent.click(guardar())
    fireEvent.click(await screen.findByRole("button", { name: "Guardar y cambiar la moneda" }))
    await waitFor(() => expect(toast.success).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(screen.getByRole("combobox", { name: "País" }).textContent).toContain("Colombia"))
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("heading", { level: 1 })))
  })
})
