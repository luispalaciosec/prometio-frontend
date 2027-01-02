import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import { ApiError } from "@/lib/api-client"
import { listPerfilesAdmin } from "@/lib/api/perfil-admin"
import {
  actualizarCampoOportunidad,
  crearCampoOportunidad,
  eliminarCampoOportunidad,
  guardarReglaEtapa,
  listCamposOportunidad,
  listReglasEtapa,
} from "@/lib/api/requisitos"
import {
  aplicarMetodo,
  getConfiguracionGeneral,
  listEtapasPipeline,
  quitarEtapaPipeline,
  updateEtapaPipeline,
  updateParametrosGenerales,
  usoEtapaPipeline,
} from "@/lib/config-api"
import { EtapasConfigPage } from "@/pages/EtapasConfigPage"
import type { ConfiguracionGeneral } from "@/types/configuracion-general"
import type { EtapaPipeline } from "@/types/etapa-pipeline"
import type { PerfilListado } from "@/types/perfil"
import type { CampoOportunidad, ReglaEtapa } from "@/types/requisitos"

vi.mock("@/lib/config-api", () => ({
  aplicarMetodo: vi.fn(),
  crearEtapaPipeline: vi.fn(),
  getConfiguracionGeneral: vi.fn(),
  listEtapasPipeline: vi.fn(),
  ordenarEtapasPipeline: vi.fn(),
  quitarEtapaPipeline: vi.fn(),
  updateEtapaPipeline: vi.fn(),
  updateParametrosGenerales: vi.fn(),
  usoEtapaPipeline: vi.fn(),
}))
vi.mock("@/lib/api/requisitos", () => ({
  actualizarCampoOportunidad: vi.fn(),
  crearCampoOportunidad: vi.fn(),
  eliminarCampoOportunidad: vi.fn(),
  guardarReglaEtapa: vi.fn(),
  listCamposOportunidad: vi.fn(),
  listReglasEtapa: vi.fn(),
}))
vi.mock("@/lib/api/perfil-admin", () => ({ listPerfilesAdmin: vi.fn() }))
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn() }))
vi.mock("sonner", () => ({ toast }))

const APAGADA: Partial<EtapaPipeline> = {
  nivel_proxima_actividad: "no",
  nivel_datos: "no",
  datos_obligatorios: [],
  tarea_activa: false,
  tarea_tipo: null,
  tarea_texto: null,
  tarea_plazo_horas: null,
  pasar_a_perfil_id: null,
}
const etapa = (codigo: string, nombre: string, orden: number, extra: Partial<EtapaPipeline> = {}): EtapaPipeline => ({
  id: `id-${codigo}`,
  organizacion_id: "o",
  codigo,
  nombre,
  orden,
  probabilidad_cierre_default_pct: orden * 10,
  umbral_alerta_horas: null,
  exige_proxima_actividad: false,
  max_dias_en_etapa: null,
  activa: true,
  tono: "temprana",
  ...APAGADA,
  ...extra,
})
const A = etapa("a", "Potencial", 1)
const B = etapa("b", "Contactado", 2)
const C = etapa("c", "Propuesta", 3)
const CIERRES = [
  etapa("cierre_ganado", "Ganado", 90, { tono: "ganado" }),
  etapa("cierre_perdido", "Perdido", 91, { tono: "perdido" }),
]
const GENERAL = {
  multiplicador_escalamiento_supervisor: 2,
  lead_horario_inicio: 8,
  lead_horario_fin: 18,
  horas_habiles: false,
  resumen_diario: false,
  contrato_al_ganar: false,
  seguimiento_dias: [],
  intentos_nivel: "no",
  intentos_whatsapp: 3,
  intentos_llamada: 1,
  intentos_email: 1,
  intentos_dias: 5,
} as unknown as ConfiguracionGeneral
const REGLAS: ReglaEtapa[] = [
  { evento: "reunion_agendada", etapa_destino: null },
  { evento: "reunion_realizada", etapa_destino: null },
  { evento: "cotizacion_creada", etapa_destino: null },
  { evento: "cotizacion_enviada", etapa_destino: null },
]
const campo = (clave: string, etiqueta: string, extra: Partial<CampoOportunidad> = {}): CampoOportunidad => ({
  id: `id-${clave}`,
  clave,
  etiqueta,
  tipo: "texto",
  opciones: [],
  orden: 1,
  activo: true,
  ...extra,
})
const URGENCIA = campo("urgencia", "Urgencia")
const VIEJO = campo("viejo", "Dato viejo", { activo: false })
const persona = (id: string, nombre_completo: string, extra: Partial<PerfilListado> = {}): PerfilListado => ({
  id,
  nombre_completo,
  equipo: "ventas",
  rol_ventas: "vendedor",
  activo: true,
  ...extra,
})

beforeAll(() => {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as never
  Element.prototype.hasPointerCapture ??= () => false
  Element.prototype.releasePointerCapture ??= () => {}
  Element.prototype.scrollIntoView ??= () => {}
})

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(listEtapasPipeline).mockResolvedValue([A, B, C, ...CIERRES])
  vi.mocked(getConfiguracionGeneral).mockResolvedValue(GENERAL)
  vi.mocked(usoEtapaPipeline).mockResolvedValue({ oportunidades: 3, usada: true })
  vi.mocked(listCamposOportunidad).mockResolvedValue([URGENCIA, VIEJO])
  vi.mocked(listReglasEtapa).mockResolvedValue(REGLAS)
  vi.mocked(listPerfilesAdmin).mockResolvedValue([
    persona("p1", "Ana Vera"),
    persona("p2", "Beto Mora", { equipo: "administrativo" }),
    persona("p3", "Carla Paz", { equipo: "marketing" }),
    persona("p4", "Dora Ruiz", { activo: false }),
  ])
})

async function montar() {
  render(
    <MemoryRouter>
      <EtapasConfigPage />
    </MemoryRouter>,
  )
  await screen.findByRole("button", { name: /^\d+\D*Potencial/ })
  await act(async () => {})
}
const abrirEtapa = (nombre: string) =>
  fireEvent.click(screen.getByRole("button", { name: new RegExp(`^\\d+\\D*${nombre}`) }))
const seccion = (titulo: string) => screen.getByRole("button", { name: new RegExp(`^${titulo}`) })
const grupo = (name: string | RegExp) => within(screen.getByRole("group", { name }))
const opciones = (name: string | RegExp) => within(screen.getByRole("radiogroup", { name }))
const marcar = (grupoDe: string | RegExp, opcion: string) =>
  fireEvent.click(opciones(grupoDe).getByRole("radio", { name: opcion }))
const marcado = (grupoDe: string | RegExp) =>
  opciones(grupoDe).getAllByRole("radio").find((r) => r.getAttribute("aria-checked") === "true")?.getAttribute("value")
const escribir = (etiqueta: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(etiqueta), { target: { value } })
const valor = (etiqueta: string | RegExp) => (screen.getByLabelText(etiqueta) as HTMLInputElement).value
const pulsar = async (name: string | RegExp) => {
  await act(async () => fireEvent.click(screen.getByRole("button", { name })))
}
async function elegir(combo: string | RegExp, opcion: string) {
  fireEvent.pointerDown(screen.getByRole("combobox", { name: combo }), { button: 0, ctrlKey: false, pointerType: "mouse" })
  fireEvent.click(await screen.findByRole("option", { name: opcion }))
}
const descripcion = (el: HTMLElement) =>
  (el.getAttribute("aria-describedby") ?? "").split(" ").map((id) => document.getElementById(id)?.textContent).join(" ")

const DATOS = "Datos antes de avanzar"
const PROXIMA = "Próxima actividad con fecha"

describe("reglas de cada etapa", () => {
  it("al inicio todo está apagado", async () => {
    await montar()
    abrirEtapa("Potencial")
    expect(marcado(DATOS)).toBe("no")
    expect(marcado(PROXIMA)).toBe("no")
    expect(screen.queryByRole("checkbox", { name: "Correo" })).toBeNull()
    expect(screen.getByRole("checkbox", { name: "Crear una tarea al entrar" }).getAttribute("aria-checked")).toBe("false")
    expect(screen.queryByLabelText("Qué hay que hacer")).toBeNull()
    expect(screen.getByRole("combobox", { name: "Pasar la venta a" }).textContent).toBe("Nadie: sigue con quien la tiene")
    expect(seccion("Al perder una venta").textContent).toContain("No pide intentos")
    for (const titulo of ["Mover de etapa sola", "Al ganar una venta", "Resumen diario"]) {
      expect(seccion(titulo).textContent).toContain("Apagado")
      expect(seccion(titulo).getAttribute("aria-expanded")).toBe("false")
    }
    expect(seccion("Cómo se cuentan las horas").textContent).toContain("Horas corridas")
  })

  it("sin la 0114 en la respuesta no se muestra nada de esto", async () => {
    const sinClaves = (e: EtapaPipeline) =>
      Object.fromEntries(Object.entries(e).filter(([clave]) => !(clave in APAGADA))) as EtapaPipeline
    vi.mocked(listEtapasPipeline).mockResolvedValue([A, B, C, ...CIERRES].map(sinClaves))
    vi.mocked(getConfiguracionGeneral).mockResolvedValue({ multiplicador_escalamiento_supervisor: 2 } as ConfiguracionGeneral)
    await montar()
    abrirEtapa("Potencial")
    expect(screen.queryByText("Automatiza")).toBeNull()
    expect(screen.queryByRole("radiogroup")).toBeNull()
    expect(screen.queryByText("Reglas y automatismos")).toBeNull()
    expect(screen.getByRole("checkbox", { name: "Pedir siempre una próxima actividad con fecha" })).toBeTruthy()
    expect(listCamposOportunidad).not.toHaveBeenCalled()
    expect(listReglasEtapa).not.toHaveBeenCalled()
  })

  it("Obliga: nivel y datos, con los campos propios activos; pide al menos uno", async () => {
    await montar()
    abrirEtapa("Potencial")
    marcar(DATOS, "Bloquea")
    expect(descripcion(opciones(DATOS).getByRole("radio", { name: "Bloquea" }))).toMatch(/Ganar una venta nunca se bloquea/)
    expect(screen.queryByRole("checkbox", { name: /Dato viejo/ })).toBeNull()
    await pulsar("Guardar")
    expect(updateEtapaPipeline).not.toHaveBeenCalled()
    expect(screen.getByText("Elige al menos un dato o marca «No».")).toBeTruthy()
    expect(document.activeElement).toBe(screen.getByRole("checkbox", { name: "Valor estimado" }))
    fireEvent.click(screen.getByRole("checkbox", { name: "Correo" }))
    fireEvent.click(screen.getByRole("checkbox", { name: "Urgencia" }))
    expect(screen.queryByText("Elige al menos un dato o marca «No».")).toBeNull()
    await pulsar("Guardar")
    expect(updateEtapaPipeline).toHaveBeenCalledWith("id-a", {
      nivel_datos: "bloquea",
      datos_obligatorios: ["correo", "campo:urgencia"],
    })
    expect(screen.queryByText("Tienes cambios sin guardar.")).toBeNull()
  })

  it("marcar y desmarcar un dato no deja cambios", async () => {
    vi.mocked(listEtapasPipeline).mockResolvedValue([
      etapa("a", "Potencial", 1, { nivel_datos: "avisa", datos_obligatorios: ["correo", "valor"] }), B, ...CIERRES,
    ])
    await montar()
    abrirEtapa("Potencial")
    fireEvent.click(screen.getByRole("checkbox", { name: "Correo" }))
    expect(screen.getByText("Tienes cambios sin guardar.")).toBeTruthy()
    fireEvent.click(screen.getByRole("checkbox", { name: "Correo" }))
    expect(screen.queryByText("Tienes cambios sin guardar.")).toBeNull()
  })

  it("volver a «No» deja de pedir los datos: si no, su campo no se podría borrar", async () => {
    vi.mocked(listEtapasPipeline).mockResolvedValue([
      etapa("a", "Potencial", 1, { nivel_datos: "avisa", datos_obligatorios: ["campo:urgencia"] }), B, ...CIERRES,
    ])
    await montar()
    abrirEtapa("Potencial")
    marcar(DATOS, "No")
    await pulsar("Guardar")
    expect(updateEtapaPipeline).toHaveBeenCalledWith("id-a", { nivel_datos: "no", datos_obligatorios: [] })
  })

  it("un dato pedido de un campo inactivo dice «campo desactivado» y se puede quitar", async () => {
    vi.mocked(listEtapasPipeline).mockResolvedValue([
      etapa("a", "Potencial", 1, { nivel_datos: "avisa", datos_obligatorios: ["correo", "campo:viejo"] }), B, ...CIERRES,
    ])
    await montar()
    abrirEtapa("Potencial")
    const casilla = screen.getByRole("checkbox", { name: "Dato viejo (campo desactivado)" })
    expect(casilla.getAttribute("aria-checked")).toBe("true")
    fireEvent.click(casilla)
    await pulsar("Guardar")
    expect(updateEtapaPipeline).toHaveBeenCalledWith("id-a", { datos_obligatorios: ["correo"] })
  })

  it("próxima actividad: «Avisa» es aparecer en Alertas; reemplaza la casilla de antes", async () => {
    await montar()
    abrirEtapa("Potencial")
    expect(screen.queryByRole("checkbox", { name: /próxima actividad/ })).toBeNull()
    expect(descripcion(opciones(PROXIMA).getByRole("radio", { name: "Avisa" }))).toMatch(/aparece en Alertas.*no interrumpe/)
    marcar(PROXIMA, "Avisa")
    await pulsar("Guardar")
    expect(updateEtapaPipeline).toHaveBeenCalledWith("id-a", { nivel_proxima_actividad: "avisa" })
    expect(screen.getByRole("button", { name: /^\d+\D*Potencial/ }).textContent).toContain("Pide próxima actividad")
  })

  it("Automatiza: la tarea exige tipo, texto y plazo, con el error junto a su campo", async () => {
    await montar()
    abrirEtapa("Potencial")
    const casilla = screen.getByRole("checkbox", { name: "Crear una tarea al entrar" })
    expect(descripcion(casilla)).toMatch(/Al ganar o perder.*se borran.*las que creó una persona se conservan/)
    fireEvent.click(casilla)
    escribir("Plazo (horas)", "0")
    await pulsar("Guardar")
    expect(updateEtapaPipeline).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(screen.getByRole("combobox", { name: "Tipo de tarea" }))
    expect(descripcion(screen.getByLabelText("Qué hay que hacer"))).toContain("Escribe qué hay que hacer.")
    expect(descripcion(screen.getByLabelText("Plazo (horas)"))).toContain("de 1 a 2160")
    await elegir("Tipo de tarea", "Llamada")
    escribir("Qué hay que hacer", " Llamar hoy ")
    escribir("Plazo (horas)", "24")
    await pulsar("Guardar")
    expect(updateEtapaPipeline).toHaveBeenCalledWith("id-a", {
      tarea_activa: true,
      tarea_tipo: "llamada",
      tarea_texto: "Llamar hoy",
      tarea_plazo_horas: 24,
    })
  })

  it("apagar la tarea no valida ni envía lo que quedó a medias", async () => {
    vi.mocked(listEtapasPipeline).mockResolvedValue([
      etapa("a", "Potencial", 1, { tarea_activa: true, tarea_tipo: "email", tarea_texto: "Escribir", tarea_plazo_horas: 4 }),
      B, ...CIERRES,
    ])
    await montar()
    abrirEtapa("Potencial")
    escribir("Plazo (horas)", "")
    fireEvent.click(screen.getByRole("checkbox", { name: "Crear una tarea al entrar" }))
    await pulsar("Guardar")
    expect(updateEtapaPipeline).toHaveBeenCalledWith("id-a", { tarea_activa: false })
    expect(screen.queryByText("Tienes cambios sin guardar.")).toBeNull()
  })

  it("traspaso: solo personas activas de ventas o administrativo, con sus avisos junto a la opción", async () => {
    await montar()
    abrirEtapa("Potencial")
    const combo = () => screen.getByRole("combobox", { name: "Pasar la venta a" })
    expect(descripcion(combo())).toMatch(/al crear la oportunidad.*reparto de leads/)
    expect(descripcion(combo())).not.toMatch(/Google Calendar/)
    fireEvent.pointerDown(combo(), { button: 0, ctrlKey: false, pointerType: "mouse" })
    expect((await screen.findAllByRole("option")).map((o) => o.textContent)).toEqual([
      "Nadie: sigue con quien la tiene", "Ana Vera", "Beto Mora",
    ])
    fireEvent.click(screen.getByRole("option", { name: "Ana Vera" }))
    expect(descripcion(combo())).toMatch(/dejará de verla/)
    expect(descripcion(combo())).toMatch(/Google Calendar de quien la creó/)
    await pulsar("Guardar")
    expect(updateEtapaPipeline).toHaveBeenCalledWith("id-a", { pasar_a_perfil_id: "p1" })
    await elegir("Pasar la venta a", "Nadie: sigue con quien la tiene")
    await pulsar("Guardar")
    expect(updateEtapaPipeline).toHaveBeenLastCalledWith("id-a", { pasar_a_perfil_id: null })
  })

  it("si la persona elegida ya no está activa, lo dice", async () => {
    vi.mocked(listEtapasPipeline).mockResolvedValue([etapa("a", "Potencial", 1, { pasar_a_perfil_id: "p4" }), B, ...CIERRES])
    await montar()
    abrirEtapa("Potencial")
    const combo = screen.getByRole("combobox", { name: "Pasar la venta a" })
    expect(combo.textContent).toBe("Dora Ruiz (no disponible)")
    expect(descripcion(combo)).toMatch(/no se pasa a nadie/)
  })
})

describe("campos propios", () => {
  it("agrega uno de lista, valida sus opciones y lo ofrece en las etapas", async () => {
    vi.mocked(crearCampoOportunidad).mockResolvedValue(campo("zona", "Zona", { tipo: "lista", opciones: ["Norte", "Sur"] }))
    await montar()
    expect(seccion("Campos propios").textContent).toContain("1 campo")
    fireEvent.click(seccion("Campos propios"))
    await pulsar("Agregar campo")
    escribir("Nombre del campo", " Zona ")
    await elegir("Tipo de respuesta", "Lista de opciones")
    escribir("Opciones", "Norte\nnorte")
    await pulsar("Agregar")
    expect(crearCampoOportunidad).not.toHaveBeenCalled()
    expect(descripcion(screen.getByLabelText("Opciones"))).toMatch(/de 2 a 30 opciones distintas/)
    escribir("Opciones", "Norte\n\n Sur ")
    await pulsar("Agregar")
    expect(crearCampoOportunidad).toHaveBeenCalledWith({ etiqueta: "Zona", tipo: "lista", opciones: ["Norte", "Sur"] })
    expect(updateEtapaPipeline).not.toHaveBeenCalled()
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    abrirEtapa("Potencial")
    marcar(DATOS, "Avisa")
    expect(screen.getByRole("checkbox", { name: "Zona" })).toBeTruthy()
  })

  it("borrar uno que una etapa pide muestra el texto del servidor; desactivarlo sí se puede", async () => {
    const texto = "Una etapa pide este campo: quítalo de ahí primero."
    vi.mocked(eliminarCampoOportunidad).mockRejectedValue(new ApiError(409, texto))
    vi.mocked(actualizarCampoOportunidad).mockResolvedValue({ ...URGENCIA, activo: false })
    await montar()
    fireEvent.click(seccion("Campos propios"))
    await pulsar("Borrar Urgencia")
    await pulsar("Borrar campo")
    expect(within(screen.getByRole("dialog")).getByRole("alert").textContent).toBe(texto)
    await pulsar("Cancelar")
    await pulsar("Desactivar Urgencia")
    expect(actualizarCampoOportunidad).toHaveBeenCalledWith("id-urgencia", { activo: false })
    expect(screen.getByRole("button", { name: "Activar Urgencia" })).toBeTruthy()
  })

  it("editar cambia solo lo que se tocó, y el rechazo queda en el diálogo", async () => {
    vi.mocked(actualizarCampoOportunidad).mockRejectedValue(new ApiError(409, "Ya existe un campo con ese nombre."))
    await montar()
    fireEvent.click(seccion("Campos propios"))
    await pulsar("Editar Urgencia")
    escribir("Nombre del campo", "Prisa")
    await act(async () => fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Guardar" })))
    expect(actualizarCampoOportunidad).toHaveBeenCalledWith("id-urgencia", { etiqueta: "Prisa" })
    expect(screen.getByText("Ya existe un campo con ese nombre.")).toBeTruthy()
    expect(valor("Nombre del campo")).toBe("Prisa")
  })

  const dialogo = () => within(screen.getByRole("dialog"))
  const guardar = () => act(async () => fireEvent.click(dialogo().getByRole("button", { name: /^(Guardar|Agregar)$/ })))
  /** Lo que se ve en la vista previa: está fuera del árbol accesible a propósito. */
  const vista = () => screen.getByRole("dialog").querySelector<HTMLElement>("[inert]")!
  const abrirCampo = async (guardado: CampoOportunidad) => {
    vi.mocked(listCamposOportunidad).mockResolvedValue([guardado])
    vi.mocked(actualizarCampoOportunidad).mockResolvedValue(guardado)
    await montar()
    fireEvent.click(seccion("Campos propios"))
    await pulsar(`Editar ${guardado.etiqueta}`)
  }

  it("guarda la pregunta y las respuestas, y muestra cómo las verá el vendedor", async () => {
    await abrirCampo(campo("decide", "Quién decide", { pregunta: null, sugerencias: [] }))
    expect(vista().textContent).toContain("¿Quién decide?")
    escribir("Pregunta para el vendedor", " ¿Quién toma la decisión? ")
    escribir("Respuestas para tocar", "La persona\n\n Su jefe ")
    expect(within(vista()).getByText("¿Quién toma la decisión?")).toBeTruthy()
    expect(within(vista()).getByText("Su jefe")).toBeTruthy()
    expect(within(vista()).getByText("No sé aún")).toBeTruthy()
    await guardar()
    expect(actualizarCampoOportunidad).toHaveBeenCalledWith("id-decide", {
      pregunta: "¿Quién toma la decisión?",
      sugerencias: ["La persona", "Su jefe"],
    })
  })

  it("sin tocarlas no viajan; vacías, se borran", async () => {
    await abrirCampo(campo("decide", "Quién decide", { pregunta: "¿Quién firma?", sugerencias: ["Ella"] }))
    escribir("Nombre del campo", "Quién firma")
    await guardar()
    expect(actualizarCampoOportunidad).toHaveBeenLastCalledWith("id-decide", { etiqueta: "Quién firma" })
    await pulsar("Editar Quién decide")
    escribir("Pregunta para el vendedor", " ")
    escribir("Respuestas para tocar", "")
    await guardar()
    expect(actualizarCampoOportunidad).toHaveBeenLastCalledWith("id-decide", { pregunta: null, sugerencias: [] })
  })

  it.each([
    ["Respuestas para tocar", "1\n2\n3\n4\n5\n6\n7", /hasta 6 respuestas distintas/],
    ["Respuestas para tocar", "Sí\nsí", /hasta 6 respuestas distintas/],
    ["Respuestas para tocar", "x".repeat(101), /100 caracteres como máximo/],
    ["Pregunta para el vendedor", "x".repeat(121), /120 caracteres como máximo/],
  ])("%s: no guarda lo que no cabe y lo dice junto al campo", async (etiqueta, texto, error) => {
    await abrirCampo(campo("decide", "Quién decide", { pregunta: null, sugerencias: [] }))
    escribir(etiqueta, texto)
    await guardar()
    expect(actualizarCampoOportunidad).not.toHaveBeenCalled()
    expect(descripcion(screen.getByLabelText(etiqueta))).toMatch(error)
    expect(document.activeElement).toBe(screen.getByLabelText(etiqueta))
  })

  it("la muestra pone una sola vez lo repetido", async () => {
    const consola = vi.spyOn(console, "error").mockImplementation(() => {})
    await abrirCampo(campo("decide", "Quién decide", { pregunta: null, sugerencias: [] }))
    escribir("Respuestas para tocar", "Ella\nella\nElla\nSu jefe")
    expect(within(vista()).getAllByText(/^ella$/i)).toHaveLength(1)
    expect(within(vista()).getByText("Su jefe")).toBeTruthy()
    expect(consola).not.toHaveBeenCalled()
    consola.mockRestore()
  })

  it("las respuestas para tocar son solo de los campos de texto", async () => {
    await abrirCampo(campo("monto", "Presupuesto", { tipo: "numero", pregunta: null, sugerencias: [] }))
    expect(screen.queryByLabelText("Respuestas para tocar")).toBeNull()
    expect(screen.getByLabelText("Pregunta para el vendedor")).toBeTruthy()
  })

  it("un campo nuevo lleva su pregunta y sus respuestas, no las escritas antes de cambiar el tipo", async () => {
    vi.mocked(crearCampoOportunidad).mockResolvedValue(URGENCIA)
    await montar()
    fireEvent.click(seccion("Campos propios"))
    await pulsar("Agregar campo")
    escribir("Nombre del campo", "Para cuándo")
    escribir("Pregunta para el vendedor", "¿Para cuándo lo necesita?")
    escribir("Respuestas para tocar", "Ya\nEste mes")
    await guardar()
    expect(crearCampoOportunidad).toHaveBeenLastCalledWith({
      etiqueta: "Para cuándo",
      tipo: "texto",
      pregunta: "¿Para cuándo lo necesita?",
      sugerencias: ["Ya", "Este mes"],
    })
    await pulsar("Agregar campo")
    escribir("Nombre del campo", "Fecha límite")
    escribir("Respuestas para tocar", "Ya")
    expect(within(vista()).getByText("Ya")).toBeTruthy()
    await elegir("Tipo de respuesta", "Fecha")
    // La muestra tampoco: prometería botones que no se guardan.
    expect(within(vista()).queryByText("Ya")).toBeNull()
    await guardar()
    expect(crearCampoOportunidad).toHaveBeenLastCalledWith({ etiqueta: "Fecha límite", tipo: "fecha" })
  })

  it("con 20 activos no deja agregar ni activar, y dice por qué", async () => {
    vi.mocked(listCamposOportunidad).mockResolvedValue([
      ...Array.from({ length: 20 }, (_, i) => campo(`c${i}`, `Campo ${i}`)), VIEJO,
    ])
    await montar()
    fireEvent.click(seccion("Campos propios"))
    for (const nombre of ["Agregar campo", "Activar Dato viejo"]) {
      const boton = screen.getByRole("button", { name: nombre })
      expect(boton.getAttribute("aria-disabled")).toBe("true")
      expect(descripcion(boton)).toMatch(/20 campos activos, el máximo/)
    }
    await pulsar("Activar Dato viejo")
    expect(actualizarCampoOportunidad).not.toHaveBeenCalled()
  })
})

describe("reglas de toda la empresa", () => {
  it("al perder: nivel e intentos; todo en cero no vale", async () => {
    await montar()
    fireEvent.click(seccion("Al perder una venta"))
    expect(screen.queryByLabelText("Llamadas")).toBeNull()
    marcar("Intentos de contacto", "Bloquea")
    expect(valor("Mensajes de WhatsApp")).toBe("3")
    for (const c of ["Mensajes de WhatsApp", "Llamadas", "Correos", "Días distintos"]) {
      escribir(c, "0")
    }
    fireEvent.click(seccion("Al perder una venta"))
    await pulsar("Guardar")
    expect(updateParametrosGenerales).not.toHaveBeenCalled()
    expect(screen.getByText("Pide al menos un intento o un día de contacto.")).toBeTruthy()
    expect(document.activeElement).toBe(screen.getByLabelText("Mensajes de WhatsApp"))
    escribir("Mensajes de WhatsApp", "4")
    escribir("Días distintos", "1,5")
    await pulsar("Guardar")
    expect(descripcion(screen.getByLabelText("Días distintos"))).toContain("número entero")
    escribir("Días distintos", "2")
    await pulsar("Guardar")
    expect(updateParametrosGenerales).toHaveBeenCalledWith({
      intentos_nivel: "bloquea", intentos_whatsapp: 4, intentos_llamada: 0, intentos_email: 0, intentos_dias: 2,
    })
    expect(seccion("Al perder una venta").textContent).toContain("Bloquea")
  })

  it("mover sola: una regla por evento, hacia una etapa abierta o «No mover»", async () => {
    vi.mocked(listReglasEtapa).mockResolvedValue([REGLAS[0], { evento: "reunion_realizada", etapa_destino: "b" }, REGLAS[2], REGLAS[3]])
    await montar()
    expect(seccion("Mover de etapa sola").textContent).toContain("1 de 4")
    fireEvent.click(seccion("Mover de etapa sola"))
    expect(screen.getAllByRole("combobox")).toHaveLength(4)
    await elegir("Cuando se envía una cotización", "Propuesta")
    await elegir("Cuando se realiza una reunión", "No mover")
    await pulsar("Guardar")
    expect(vi.mocked(guardarReglaEtapa).mock.calls).toEqual([["reunion_realizada", null], ["cotizacion_enviada", "c"]])
    expect(screen.queryByText("Tienes cambios sin guardar.")).toBeNull()
    expect(updateParametrosGenerales).not.toHaveBeenCalled()
  })

  it("al quitar la etapa de una regla: pasa a la que la reemplaza, o «No mover» con una nota", async () => {
    vi.mocked(listReglasEtapa).mockResolvedValue([
      { evento: "reunion_agendada", etapa_destino: "b" }, REGLAS[1], REGLAS[2], REGLAS[3],
    ])
    vi.mocked(usoEtapaPipeline).mockResolvedValue({ oportunidades: 0, usada: false })
    vi.mocked(quitarEtapaPipeline).mockResolvedValue({ movidas: 0 })
    await montar()
    abrirEtapa("Contactado")
    await pulsar("Quitar Contactado")
    vi.mocked(listEtapasPipeline).mockResolvedValue([A, C, ...CIERRES])
    await pulsar("Quitar etapa")
    fireEvent.click(seccion("Mover de etapa sola"))
    const combo = screen.getByRole("combobox", { name: "Cuando se agenda una reunión" })
    expect(combo.textContent).toBe("No mover")
    expect(descripcion(combo)).toMatch(/etapa.*ya no existe/)
    await pulsar("Guardar")
    expect(guardarReglaEtapa).not.toHaveBeenCalled()
  })

  it("si la etapa quitada tenía reemplazo, la regla la sigue", async () => {
    vi.mocked(listReglasEtapa).mockResolvedValue([
      { evento: "reunion_agendada", etapa_destino: "b" }, REGLAS[1], REGLAS[2], REGLAS[3],
    ])
    vi.mocked(quitarEtapaPipeline).mockResolvedValue({ movidas: 3 })
    await montar()
    abrirEtapa("Contactado")
    await pulsar("Quitar Contactado")
    await elegir("Pasan a", "Propuesta")
    vi.mocked(listEtapasPipeline).mockResolvedValue([A, C, ...CIERRES])
    await pulsar("Quitar etapa")
    fireEvent.click(seccion("Mover de etapa sola"))
    expect(screen.getByRole("combobox", { name: "Cuando se agenda una reunión" }).textContent).toBe("Propuesta")
  })

  it("al ganar: contrato y cliente, y días de seguimiento", async () => {
    await montar()
    fireEvent.click(seccion("Al ganar una venta"))
    fireEvent.click(screen.getByRole("checkbox", { name: "Pasar el contacto a cliente y pedir el contrato" }))
    const dias = "Días de seguimiento"
    for (const [malo, error] of [["30, x", /días enteros/], ["30 30", /una sola vez/], ["1,2,3,4,5,6,7", /6 como máximo/]] as const) {
      escribir(dias, malo)
      await pulsar("Guardar")
      expect(descripcion(screen.getByLabelText(dias))).toMatch(error)
    }
    expect(updateParametrosGenerales).not.toHaveBeenCalled()
    escribir(dias, "90, 30 60")
    await pulsar("Guardar")
    expect(updateParametrosGenerales).toHaveBeenCalledWith({ contrato_al_ganar: true, seguimiento_dias: [30, 60, 90] })
    expect(valor(dias)).toBe("30, 60, 90")
    expect(screen.queryByText("Tienes cambios sin guardar.")).toBeNull()
  })

  it("resumen diario: dice cuándo sale y avisa si el horario no lo deja salir", async () => {
    await montar()
    fireEvent.click(seccion("Resumen diario"))
    const casilla = () => screen.getByRole("checkbox", { name: "Enviar un resumen diario por correo" })
    expect(descripcion(casilla())).toMatch(/8:00.*un solo correo por persona/)
    expect(screen.queryByText(/no saldría/)).toBeNull()
    fireEvent.click(casilla())
    await pulsar("Guardar")
    expect(updateParametrosGenerales).toHaveBeenCalledWith({ resumen_diario: true })
  })

  it("con el horario de leads terminando a las 8 o antes, el resumen no saldría", async () => {
    vi.mocked(getConfiguracionGeneral).mockResolvedValue({ ...GENERAL, lead_horario_inicio: 0, lead_horario_fin: 8 })
    await montar()
    fireEvent.click(seccion("Resumen diario"))
    expect(screen.getByText(/no saldría/)).toBeTruthy()
  })

  it("horas: corridas o hábiles, con aviso de que los límites no se convierten", async () => {
    await montar()
    fireEvent.click(seccion("Cómo se cuentan las horas"))
    expect(screen.getByText(/no se convierten/)).toBeTruthy()
    marcar("Horas sin actividad", "Horas hábiles")
    await pulsar("Guardar")
    expect(updateParametrosGenerales).toHaveBeenCalledWith({ horas_habiles: true })
    expect(seccion("Cómo se cuentan las horas").textContent).toContain("Horas hábiles")
  })

  it("sugerir pasar de etapa: dice que nunca la mueve sola, y se guarda", async () => {
    vi.mocked(getConfiguracionGeneral).mockResolvedValue({ ...GENERAL, sugerir_avance: false })
    await montar()
    expect(seccion("Sugerir pasar de etapa").textContent).toContain("Apagado")
    fireEvent.click(seccion("Sugerir pasar de etapa"))
    const casilla = screen.getByRole("checkbox")
    expect(descripcion(casilla)).toContain(
      "Después de una buena conversación, prometIO pregunta si la venta ya puede avanzar. Nunca la mueve sola.",
    )
    fireEvent.click(casilla)
    await pulsar("Guardar")
    expect(updateParametrosGenerales).toHaveBeenCalledWith({ sugerir_avance: true })
    expect(seccion("Sugerir pasar de etapa").textContent).toContain("Encendido")
  })

  it("con un servidor que no la conoce, la sugerencia no se ofrece", async () => {
    await montar()
    expect(screen.queryByRole("button", { name: /^Sugerir pasar de etapa/ })).toBeNull()
  })

  it("si falta la migración muestra el texto del servidor y conserva lo escrito", async () => {
    vi.mocked(updateParametrosGenerales).mockRejectedValue(new ApiError(409, "Falta aplicar la migración 0114."))
    await montar()
    fireEvent.click(seccion("Resumen diario"))
    fireEvent.click(screen.getByRole("checkbox"))
    await pulsar("Guardar")
    expect(toast.error).toHaveBeenCalledWith(expect.stringContaining("Falta aplicar la migración 0114."))
    expect(screen.getByRole("checkbox").getAttribute("aria-checked")).toBe("true")
    expect(seccion("Resumen diario").textContent).toContain("Sin guardar")
    const salir = new Event("beforeunload", { cancelable: true })
    window.dispatchEvent(salir)
    expect(salir.defaultPrevented).toBe(true)
  })

  it("deshacer un cambio mientras se guarda queda sin guardar", async () => {
    let resolver!: (v: ConfiguracionGeneral) => void
    vi.mocked(updateParametrosGenerales).mockReturnValueOnce(new Promise((r) => { resolver = r }))
    await montar()
    fireEvent.click(seccion("Resumen diario"))
    fireEvent.click(screen.getByRole("checkbox"))
    await pulsar("Guardar")
    fireEvent.click(screen.getByRole("checkbox"))
    await act(async () => resolver(GENERAL))
    expect(screen.getByRole("checkbox").getAttribute("aria-checked")).toBe("false")
    expect(screen.getByText("Tienes cambios sin guardar.")).toBeTruthy()
  })

  it("deshacer una regla mientras se guarda no se pierde aunque haya que releer las etapas", async () => {
    vi.mocked(updateEtapaPipeline).mockRejectedValue(new ApiError(409, "Cambió mientras tanto."))
    let resolver!: (v: ReglaEtapa) => void
    vi.mocked(guardarReglaEtapa).mockReturnValueOnce(new Promise((r) => { resolver = r }))
    await montar()
    abrirEtapa("Potencial")
    marcar(PROXIMA, "Avisa")
    fireEvent.click(seccion("Mover de etapa sola"))
    await elegir("Cuando se agenda una reunión", "Propuesta")
    await pulsar("Guardar")
    await elegir("Cuando se agenda una reunión", "No mover")
    await act(async () => resolver({ evento: "reunion_agendada", etapa_destino: "c" }))
    expect(screen.getByRole("combobox", { name: "Cuando se agenda una reunión" }).textContent).toBe("No mover")
    expect(seccion("Mover de etapa sola").textContent).toContain("Sin guardar")
  })

  it("aplicar el método vuelve a leer campos, reglas, horas y la sugerencia", async () => {
    vi.mocked(getConfiguracionGeneral).mockResolvedValue({ ...GENERAL, sugerir_avance: false })
    vi.mocked(usoEtapaPipeline).mockResolvedValue({ oportunidades: 0, usada: false })
    vi.mocked(aplicarMetodo).mockResolvedValue([B, C, ...CIERRES])
    await montar()
    vi.mocked(getConfiguracionGeneral).mockResolvedValue({ ...GENERAL, horas_habiles: true, sugerir_avance: true })
    vi.mocked(listCamposOportunidad).mockResolvedValue([URGENCIA, campo("dolor", "Qué le duele")])
    await pulsar("Usar el método recomendado")
    expect(screen.getByRole("dialog").textContent).toMatch(/campos propios.*horas hábiles.*«Sugerir pasar de etapa»/)
    await pulsar("Reemplazar mis etapas")
    expect(seccion("Campos propios").textContent).toContain("2 campos")
    expect(seccion("Cómo se cuentan las horas").textContent).toContain("Horas hábiles")
    expect(seccion("Sugerir pasar de etapa").textContent).toContain("Encendido")
    expect(listReglasEtapa).toHaveBeenCalledTimes(2)
  })
})

it("el grupo Automatiza va entre Controla y Mide", async () => {
  await montar()
  abrirEtapa("Potencial")
  expect(grupo("Automatiza").getByRole("checkbox")).toBeTruthy()
  expect(within(screen.getByRole("region", { name: "Potencial" })).getAllByRole("heading", { level: 4 }).map((h) => h.textContent))
    .toEqual(["Define", "Obliga", "Controla", "Automatiza", "Mide"])
})

describe("correcciones de la ronda 1", () => {
  it("«Bloquea» dice que un supervisor o administrativo puede continuar con un motivo", async () => {
    await montar()
    abrirEtapa("Potencial")
    fireEvent.click(seccion("Al perder una venta"))
    for (const nombre of [DATOS, PROXIMA, "Intentos de contacto"]) {
      expect(descripcion(opciones(nombre).getByRole("radio", { name: "Bloquea" }))).toMatch(
        /salvo que un supervisor o administrativo escriba el motivo/,
      )
    }
  })

  it("con horas hábiles, el aviso sin actividad lo dice en la fila y en el campo", async () => {
    vi.mocked(getConfiguracionGeneral).mockResolvedValue({ ...GENERAL, horas_habiles: true })
    vi.mocked(listEtapasPipeline).mockResolvedValue([etapa("a", "Potencial", 1, { umbral_alerta_horas: 24 }), B, ...CIERRES])
    await montar()
    expect(screen.getByRole("button", { name: /^\d+\D*Potencial/ }).textContent).toContain("Avisa a las 24 horas hábiles sin actividad")
    abrirEtapa("Potencial")
    expect(valor("Aviso sin actividad (horas hábiles)")).toBe("24")
    fireEvent.click(seccion("Cómo se cuentan las horas"))
    expect(screen.getByText(/plazo de las tareas y el máximo de días.*siempre corridos/)).toBeTruthy()
    marcar("Horas sin actividad", "Horas corridas")
    expect(valor("Aviso sin actividad (horas)")).toBe("24")
  })

  it("próxima actividad en «Bloquea» con tarea al entrar: avisa que ahí no bloquea", async () => {
    await montar()
    abrirEtapa("Potencial")
    marcar(PROXIMA, "Bloquea")
    expect(screen.queryByText(/Aquí no bloquea/)).toBeNull()
    fireEvent.click(screen.getByRole("checkbox", { name: "Crear una tarea al entrar" }))
    expect(screen.getByText(/Aquí no bloquea.*cuenta como próxima actividad/)).toBeTruthy()
  })

  it("apagar una opción conserva lo escrito sin contarlo como cambio, y guardar lo descarta", async () => {
    await montar()
    abrirEtapa("Potencial")
    fireEvent.click(seccion("Al perder una venta"))
    marcar(DATOS, "Avisa")
    fireEvent.click(screen.getByRole("checkbox", { name: "Correo" }))
    const tarea = () => screen.getByRole("checkbox", { name: "Crear una tarea al entrar" })
    fireEvent.click(tarea())
    escribir("Qué hay que hacer", "Llamar")
    marcar("Intentos de contacto", "Avisa")
    escribir("Llamadas", "7")

    marcar(DATOS, "No")
    fireEvent.click(tarea())
    marcar("Intentos de contacto", "No")
    expect(screen.queryByText("Tienes cambios sin guardar.")).toBeNull()
    expect(screen.queryByText("Sin guardar")).toBeNull()

    marcar(DATOS, "Avisa")
    fireEvent.click(tarea())
    marcar("Intentos de contacto", "Avisa")
    expect(screen.getByRole("checkbox", { name: "Correo" }).getAttribute("aria-checked")).toBe("true")
    expect(valor("Qué hay que hacer")).toBe("Llamar")
    expect(valor("Llamadas")).toBe("7")

    marcar(DATOS, "No")
    fireEvent.click(tarea())
    marcar("Intentos de contacto", "No")
    await pulsar("Guardar")
    expect(updateEtapaPipeline).not.toHaveBeenCalled()
    expect(updateParametrosGenerales).not.toHaveBeenCalled()
    expect(toast.success).toHaveBeenCalledWith("No hay cambios que guardar.")
    marcar(DATOS, "Avisa")
    fireEvent.click(tarea())
    marcar("Intentos de contacto", "Avisa")
    expect(screen.getByRole("checkbox", { name: "Correo" }).getAttribute("aria-checked")).toBe("false")
    expect(valor("Qué hay que hacer")).toBe("")
    expect(valor("Llamadas")).toBe("1")
  })

  it("al elegir «No» con datos guardados dice que la lista se borra al guardar", async () => {
    vi.mocked(listEtapasPipeline).mockResolvedValue([
      etapa("a", "Potencial", 1, { nivel_datos: "avisa", datos_obligatorios: ["correo"] }), B, ...CIERRES,
    ])
    await montar()
    abrirEtapa("Potencial")
    marcar(DATOS, "No")
    expect(screen.getByText("Al guardar se borra la lista de datos.")).toBeTruthy()
    await pulsar("Guardar")
    expect(screen.queryByText("Al guardar se borra la lista de datos.")).toBeNull()
  })

  it("un solo día de seguimiento va en singular", async () => {
    vi.mocked(getConfiguracionGeneral).mockResolvedValue({ ...GENERAL, seguimiento_dias: [1] })
    await montar()
    expect(seccion("Al ganar una venta").textContent).toContain("Seguimiento a 1 día")
  })

  it("una regla sin guardar sigue a la etapa que reemplaza a la quitada", async () => {
    vi.mocked(quitarEtapaPipeline).mockResolvedValue({ movidas: 3 })
    await montar()
    fireEvent.click(seccion("Mover de etapa sola"))
    await elegir("Cuando se agenda una reunión", "Contactado")
    abrirEtapa("Contactado")
    await pulsar("Quitar Contactado")
    await elegir("Pasan a", "Propuesta")
    vi.mocked(listEtapasPipeline).mockResolvedValue([A, C, ...CIERRES])
    await pulsar("Quitar etapa")
    expect(screen.getByRole("combobox", { name: "Cuando se agenda una reunión" }).textContent).toBe("Propuesta")
    await pulsar("Guardar")
    expect(guardarReglaEtapa).toHaveBeenCalledWith("reunion_agendada", "c")
  })

  it("si la persona del traspaso se desactivó, el error va a su campo y se releen las personas", async () => {
    const texto = "Elige una persona activa de ventas o administrativo."
    vi.mocked(updateEtapaPipeline).mockRejectedValue(new ApiError(422, texto))
    await montar()
    abrirEtapa("Potencial")
    await elegir("Pasar la venta a", "Ana Vera")
    vi.mocked(listPerfilesAdmin).mockResolvedValue([persona("p1", "Ana Vera", { activo: false }), persona("p2", "Beto Mora")])
    await pulsar("Guardar")
    const combo = screen.getByRole("combobox", { name: "Pasar la venta a" })
    expect(descripcion(combo)).toContain(texto)
    expect(combo.textContent).toBe("Ana Vera (no disponible)")
    expect(document.activeElement).toBe(combo)
  })

  it("si un dato pedido se desactivó, el error va a la lista y se releen los campos", async () => {
    vi.mocked(updateEtapaPipeline).mockRejectedValue(
      new ApiError(422, "Ese dato no existe o el campo está desactivado. Actualiza la pantalla."),
    )
    await montar()
    abrirEtapa("Potencial")
    marcar(DATOS, "Avisa")
    fireEvent.click(screen.getByRole("checkbox", { name: "Urgencia" }))
    vi.mocked(listCamposOportunidad).mockResolvedValue([{ ...URGENCIA, activo: false }, VIEJO])
    await pulsar("Guardar")
    expect(screen.getByText(/ya no existe o está desactivado: quítalo de la lista/)).toBeTruthy()
    expect(screen.getByRole("checkbox", { name: "Urgencia (campo desactivado)" }).getAttribute("aria-checked")).toBe("true")
  })

  it.each([
    ["Una etapa pide este campo: quítalo de ahí primero.", true],
    ["Ya hay ventas con este dato.", false],
  ])("borrar un campo recién desmarcado pide guardar la etapa solo si ella lo impide: %s", async (texto, pide) => {
    vi.mocked(listEtapasPipeline).mockResolvedValue([
      etapa("a", "Potencial", 1, { nivel_datos: "avisa", datos_obligatorios: ["correo", "campo:urgencia"] }), B, ...CIERRES,
    ])
    vi.mocked(eliminarCampoOportunidad).mockRejectedValue(
      new ApiError(409, texto),
    )
    await montar()
    abrirEtapa("Potencial")
    fireEvent.click(screen.getByRole("checkbox", { name: "Urgencia" }))
    fireEvent.click(seccion("Campos propios"))
    await pulsar("Borrar Urgencia")
    await pulsar("Borrar campo")
    expect(within(screen.getByRole("dialog")).getByRole("alert").textContent!.includes("Guarda primero")).toBe(pide)
  })

  it("el diálogo del método dice qué pasa con «Mover de etapa sola»", async () => {
    vi.mocked(usoEtapaPipeline).mockResolvedValue({ oportunidades: 0, usada: false })
    await montar()
    await pulsar("Usar el método recomendado")
    expect(screen.getByRole("dialog").textContent).toMatch(/«Mover de etapa sola» se apaga donde la etapa elegida no esté en el método/)
  })
})
