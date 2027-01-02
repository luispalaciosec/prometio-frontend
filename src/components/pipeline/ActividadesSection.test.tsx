import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { toast } from "sonner"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { ActividadesSection } from "@/components/pipeline/ActividadesSection"
import { formatDateTime } from "@/lib/datetime-local"
import { NotaSinGuardar } from "@/components/registro/NotaSinGuardar"
import { guardarBorrador } from "@/lib/borrador-nota"
import { useAuthStore } from "@/store/auth-store"
import { enEspera, escribir, OPORTUNIDAD, pulsar, servidor, SUPERVISOR, VENDEDOR } from "@/test/mover"

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

// jsdom no lo trae y los botones de opción lo usan.
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as never

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const SIN_RED = "No hay conexión. Lo que escribiste sigue aquí: intenta de nuevo."
const PENDIENTE = {
  id: "a1", tipo: "llamada", contacto_id: "c1", oportunidad_id: null, responsable_id: "p1",
  programada_para: "2030-01-01T14:00:00Z", reportada_en: null, feedback: null,
}
const venta = (id: string, extra: object = {}) => ({ ...OPORTUNIDAD, id, nombre: `Venta ${id}`, ...extra })
const eco = (cuerpo: object | null) => ({ json: { ...PENDIENTE, ...cuerpo } })
const sinRed = () => {
  throw new TypeError("Failed to fetch")
}

type Rutas = Parameters<typeof servidor>[0]

async function montar({
  rutas = {}, ventas = [] as object[], actividades = [] as object[], oportunidadId = null as string | null,
} = {}) {
  const s = servidor({
    "GET /actividades": () => ({ json: actividades }),
    "GET /oportunidades": () => ({ json: ventas }),
    "POST /actividades": eco,
    "PATCH /actividades/a1": eco,
    "POST /mi-dia/registrar": () => ({ json: REGISTRO }),
    ...(rutas as Rutas),
  })
  render(<ActividadesSection oportunidadId={oportunidadId} contactoId="c1" contactoNombre="Ana Ruiz" listarPor="contacto" />)
  await screen.findByText(actividades.length ? "Llamada" : "Nada programado")
  return {
    ...s,
    creadas: () => s.de("POST", "/actividades").map((l) => l.cuerpo!),
    rapidas: () => s.de("POST", "/mi-dia/registrar").map((l) => l.cuerpo!),
    editadas: () => s.de("PATCH", "/actividades/a1").map((l) => l.cuerpo!),
  }
}

const abrir = async () => {
  await pulsar("Registrar con detalles")
  await waitFor(() => expect(screen.queryByText("Buscando sus ventas…")).toBeNull())
}
const enviar = (campo = "Qué pasó") =>
  act(async () => void fireEvent.submit(screen.getByLabelText(campo).closest("form")!))
const campo = (nombre: string) => screen.getByLabelText(nombre) as HTMLInputElement

const REGISTRO = {
  actividad: { ...PENDIENTE, reportada_en: "2026-01-01T14:00:00Z" },
  siguiente: null, etapa_movida: null, faltan: [], avance: null,
}

beforeEach(() => {
  vi.clearAllMocks()
  window.sessionStorage.clear()
  useAuthStore.setState({ perfil: VENDEDOR })
})
afterEach(() => vi.unstubAllGlobals())

describe("guardar se nota", () => {
  it("registrar algo hecho", async () => {
    const s = await montar()
    await abrir()
    escribir("Qué pasó", "Pidió precios.")
    await pulsar("Guardar")
    expect(toast.success).toHaveBeenCalledWith("Listo, quedó registrado.")
    expect(s.creadas()).toHaveLength(1)
    expect(s.creadas()[0]).toMatchObject({ contacto_id: "c1", feedback: "Pidió precios." })
    expect(screen.queryByLabelText("Qué pasó")).toBeNull()
  })

  it("programar dice para cuándo", async () => {
    const s = await montar()
    await pulsar("Programar")
    escribir("Cuándo será", "2030-02-03T10:30")
    await enviar("Cuándo será")
    const iso = new Date("2030-02-03T10:30").toISOString()
    expect(s.creadas()[0]).toMatchObject({ programada_para: iso, reportada_en: null })
    expect(toast.success).toHaveBeenCalledWith(`Listo, quedó agendado para ${formatDateTime(iso).replace(/\.$/, "")}.`)
  })

  it("editar", async () => {
    await montar({ actividades: [PENDIENTE] })
    await pulsar("Editar")
    await pulsar("Guardar")
    expect(toast.success).toHaveBeenCalledWith("Cambios guardados.")
  })

  it("si la lista no se puede actualizar después, no parece que falló el guardado", async () => {
    let caida = false
    await montar({ rutas: { "GET /actividades": () => (caida ? sinRed() : { json: [] }) } })
    await abrir()
    caida = true
    await pulsar("Guardar")
    expect(toast.success).toHaveBeenCalledWith("Listo, quedó registrado.")
    expect(toast.error).toHaveBeenCalledWith("Ya quedó, pero la pantalla no se actualizó. Recarga la página.")
  })

  it("nadie lee «reportar»", async () => {
    await montar({ actividades: [PENDIENTE, { ...PENDIENTE, id: "a2", reportada_en: "2026-01-01T14:00:00Z" }].slice(1) })
    await abrir()
    expect(document.body.textContent).not.toMatch(/report/i)
  })
})

describe("no se duplica", () => {
  it("dos toques son una petición, y mientras tanto dice «Guardando…»", async () => {
    const guardado = enEspera()
    const s = await montar({ rutas: { "POST /actividades": () => guardado.respuesta } })
    await abrir()
    const formulario = campo("Qué pasó").closest("form")!
    await act(async () => {
      fireEvent.submit(formulario)
      fireEvent.submit(formulario)
    })
    expect(screen.getByRole("button", { name: "Guardando…" }).getAttribute("aria-disabled")).toBe("true")
    await guardado.llega({ json: PENDIENTE })
    expect(s.creadas()).toHaveLength(1)
  })

  it.each([
    ["sin conexión", sinRed, SIN_RED],
    ["con un fallo nuestro", () => ({ status: 500, json: {} }), "Algo falló de nuestro lado. Intenta de nuevo; si sigue, avísanos."],
  ])("%s conserva lo escrito y repite con el mismo id", async (_, fallo, mensaje) => {
    let intentos = 0
    const s = await montar({
      rutas: { "POST /actividades": (c: object) => (++intentos === 1 ? fallo() : eco(c)) },
    })
    await abrir()
    escribir("Qué pasó", "Pidió precios.")
    await pulsar("Guardar")
    expect(toast.error).toHaveBeenCalledWith(mensaje)
    expect(toast.success).not.toHaveBeenCalled()
    expect(campo("Qué pasó").value).toBe("Pidió precios.")
    await pulsar("Guardar")
    const [primera, segunda] = s.creadas()
    expect(primera.id).toMatch(UUID)
    expect(segunda.id).toBe(primera.id)
    expect(toast.success).toHaveBeenCalledWith("Listo, quedó registrado.")
    expect(s.editadas()).toHaveLength(0)
  })

  it("si cambió el texto antes de repetir y el primero sí se guardó, queda lo último que escribió", async () => {
    let guardada: object | null = null
    const s = await montar({
      rutas: {
        "POST /actividades": (c: object) => {
          if (guardada) return { json: guardada }
          guardada = { ...PENDIENTE, ...c, id: "a1" }
          return sinRed()
        },
      },
    })
    await abrir()
    escribir("Qué pasó", "Pidió")
    await pulsar("Guardar")
    escribir("Qué pasó", "Pidió precios.")
    await pulsar("Guardar")
    expect(s.editadas()).toEqual([expect.objectContaining({ feedback: "Pidió precios." })])
    expect(toast.success).toHaveBeenCalledTimes(1)
  })

  it("si se cancela tras un fallo sin respuesta, la lista muestra si se guardó", async () => {
    let guardada = false
    await montar({
      rutas: {
        "GET /actividades": () => ({ json: guardada ? [PENDIENTE] : [] }),
        "POST /actividades": () => {
          guardada = true
          return sinRed()
        },
      },
    })
    await abrir()
    await pulsar("Guardar")
    await pulsar("Cancelar")
    expect(await screen.findByRole("button", { name: "Ya lo hice" })).toBeTruthy()
  })

  it.each([
    ["abrir otro formulario", "Programar"],
    ["el mismo botón", "Registrar con detalles"],
  ])("si tras un fallo sin respuesta se descarta con %s, también", async (_, boton) => {
    let guardada = false
    const s = await montar({
      rutas: {
        "GET /actividades": () => ({ json: guardada ? [PENDIENTE] : [] }),
        "POST /actividades": () => {
          guardada = true
          return sinRed()
        },
      },
    })
    await abrir()
    await pulsar("Guardar")
    await pulsar(boton)
    expect(await screen.findByRole("button", { name: "Ya lo hice" })).toBeTruthy()
    expect(s.de("GET", "/actividades")).toHaveLength(2)
  })

  it("descartar uno que no se envió no vuelve a pedir la lista", async () => {
    const s = await montar()
    await abrir()
    await pulsar("Programar")
    expect(s.de("GET", "/actividades")).toHaveLength(1)
  })

  it("cerrar y abrir usa otro id, y guardar también", async () => {
    let intentos = 0
    const s = await montar({
      rutas: { "POST /actividades": (c: object) => (++intentos === 1 ? sinRed() : eco(c)) },
    })
    await abrir()
    await pulsar("Guardar")
    await pulsar("Cancelar")
    await abrir()
    await pulsar("Guardar")
    await abrir()
    await pulsar("Guardar")
    expect(new Set(s.creadas().map((c) => c.id)).size).toBe(3)
  })

  it("si ya estaba guardada y pasó a otra persona, lo dice, cierra y actualiza", async () => {
    const s = await montar({
      rutas: { "POST /actividades": () => ({ status: 409, json: { detail: "Ese registro ya existe." } }) },
    })
    await abrir()
    await pulsar("Guardar")
    expect(toast.success).toHaveBeenCalledWith("Esta actividad ya estaba guardada.")
    expect(toast.error).not.toHaveBeenCalled()
    expect(screen.queryByLabelText("Qué pasó")).toBeNull()
    expect(s.de("GET", "/actividades")).toHaveLength(2)
  })
})

const FALLO_500 = "Algo falló de nuestro lado. Intenta de nuevo; si sigue, avísanos."

describe.each([
  ["un 500", () => ({ status: 500, json: {} }), FALLO_500],
  ["sin conexión", sinRed, SIN_RED],
])("tocar otra cosa mientras se guarda, y luego %s", (_, fallo, mensaje) => {
  const OTRA_FILA = { ...PENDIENTE, id: "a2", tipo: "whatsapp", programada_para: "2030-01-02T14:00:00Z" }

  /** La primera petición espera a `falla()`; las siguientes se guardan. */
  function primeraEnEspera() {
    const espera = enEspera()
    let intentos = 0
    return {
      ruta: async (c: object | null) => {
        if (++intentos > 1) return eco(c)
        await espera.respuesta
        return fallo()
      },
      falla: () => espera.llega({ json: null }),
    }
  }
  const fila = (i: number) => within(screen.getAllByRole("button", { name: "Borrar" })[i].closest("li")!)
  const tocar = (boton: HTMLElement) => act(async () => void fireEvent.click(boton))

  it.each([
    ["el mismo botón", () => pulsar("Registrar con detalles"), null],
    ["«Programar»", () => pulsar("Programar"), "Cuándo será"],
    ["otra fila", () => tocar(fila(1).getByRole("button", { name: "Editar" })), "Cuándo será"],
  ])("en un alta, %s: sigue con su texto, su id y el error", async (_, otraCosa, abierto) => {
    const post = primeraEnEspera()
    const s = await montar({ actividades: [PENDIENTE, OTRA_FILA], rutas: { "POST /actividades": post.ruta } })
    await abrir()
    escribir("Qué pasó", "Pidió precios.")
    const texto = campo("Qué pasó")
    await pulsar("Guardar")
    await otraCosa()
    await post.falla()
    expect(texto.isConnected).toBe(true)
    expect(texto.value).toBe("Pidió precios.")
    const formulario = within(texto.closest("form")!)
    expect(formulario.getByText(mensaje)).toBeTruthy()
    if (abierto) expect(screen.getByLabelText(abierto)).toBeTruthy()
    await tocar(formulario.getByRole("button", { name: "Guardar" }))
    const [primera, segunda] = s.creadas()
    expect(segunda).toMatchObject({ id: primera.id, feedback: "Pidió precios." })
    expect(texto.isConnected).toBe(false)
    if (abierto) expect(screen.getByLabelText(abierto)).toBeTruthy()
  })

  it.each([
    ["un alta", () => pulsar("Programar")],
    // La que se edita no muestra sus botones: la otra queda primera.
    ["otra fila", () => tocar(fila(0).getByRole("button", { name: "Editar" }))],
  ])("al editar una pendiente, %s: sigue con su texto", async (_, otraCosa) => {
    const patch = primeraEnEspera()
    await montar({ actividades: [PENDIENTE, OTRA_FILA], rutas: { "PATCH /actividades/a1": patch.ruta } })
    await tocar(fila(0).getByRole("button", { name: "Editar" }))
    escribir("Qué pasó", "Aceptó.")
    const texto = campo("Qué pasó")
    await pulsar("Guardar")
    await otraCosa()
    await patch.falla()
    expect(texto.isConnected).toBe(true)
    expect(texto.value).toBe("Aceptó.")
    expect(within(texto.closest("form")!).getByText(mensaje)).toBeTruthy()
    expect(screen.queryByRole("dialog")).toBeNull()
  })
})

it("si falla, el foco sigue en el botón", async () => {
  await montar({ rutas: { "POST /actividades": sinRed } })
  await abrir()
  const boton = screen.getByRole("button", { name: "Guardar" })
  boton.focus()
  await pulsar("Guardar")
  expect(document.activeElement).toBe(boton)
  expect((boton as HTMLButtonElement).disabled).toBe(false)
})

describe("sin fecha", () => {
  const FALTA = "Elige qué día y a qué hora."

  it.each([
    ["programar", "Programar", "Cuándo será"],
    ["registrar", "Registrar con detalles", "Cuándo fue"],
  ])("al %s, el error va junto al campo y el foco ahí", async (_, boton, nombre) => {
    const s = await montar()
    await pulsar(boton)
    await waitFor(() => expect(screen.queryByText("Buscando sus ventas…")).toBeNull())
    escribir(nombre, "")
    await enviar(nombre)
    expect(document.activeElement).toBe(campo(nombre))
    expect(campo(nombre).getAttribute("aria-invalid")).toBe("true")
    expect(document.getElementById(campo(nombre).getAttribute("aria-describedby")!)?.textContent).toBe(FALTA)
    expect(toast.error).not.toHaveBeenCalled()
    expect(s.creadas()).toHaveLength(0)
    escribir(nombre, "2026-01-01T10:00")
    expect(screen.queryByText(FALTA)).toBeNull()
  })
})

describe("para qué venta", () => {
  const DOS = [venta("o1"), venta("o2")]

  it("con varias hay que elegir, y van solo las abiertas de ese contacto", async () => {
    const s = await montar({
      ventas: [
        ...DOS, venta("o3", { contacto_id: "c9" }), venta("o4", { etapa: "cierre_ganado" }),
        venta("o5", { etapa: "cierre_perdido" }), venta("o6", { activo: false }),
      ],
    })
    await abrir()
    const grupo = screen.getByRole("radiogroup", { name: "¿Para qué venta?" })
    expect(within(grupo).getAllByRole("radio").map((r) => r.closest("label")?.textContent)).toEqual([
      "Venta o1", "Venta o2", "Ninguna en especial",
    ])
    await pulsar("Guardar")
    expect(s.creadas()).toHaveLength(0)
    expect(screen.getByText("Elige para qué venta fue.")).toBeTruthy()
    expect(document.activeElement).toBe(within(grupo).getAllByRole("radio")[0])
    fireEvent.click(screen.getByRole("radio", { name: "Venta o2" }))
    expect(screen.queryByText("Elige para qué venta fue.")).toBeNull()
    await pulsar("Guardar")
    expect(s.creadas()[0].oportunidad_id).toBe("o2")
    expect(s.creadas()[0]).not.toHaveProperty("sin_oportunidad")
  })

  it("«Ninguna en especial» manda sin_oportunidad", async () => {
    const s = await montar({ ventas: DOS })
    await abrir()
    fireEvent.click(screen.getByRole("radio", { name: "Ninguna en especial" }))
    await pulsar("Guardar")
    expect(s.creadas()[0]).toMatchObject({ oportunidad_id: null, sin_oportunidad: true })
  })

  it("con una, la dice y la manda", async () => {
    const s = await montar({ ventas: [venta("o1")] })
    await abrir()
    expect(screen.getByText("Se guarda para la venta Venta o1.")).toBeTruthy()
    expect(screen.queryByRole("radiogroup")).toBeNull()
    await pulsar("Guardar")
    expect(s.creadas()[0].oportunidad_id).toBe("o1")
  })

  it("dos con el mismo nombre se distinguen por la fecha", async () => {
    await montar({
      ventas: [
        venta("o1", { nombre: "Web", created_at: "2026-01-05T17:00:00Z" }),
        venta("o2", { nombre: "Web", created_at: "2026-02-06T17:00:00Z" }),
        venta("o3", { nombre: null, categoria_interes_nombre: null, created_at: "2026-03-07T17:00:00Z" }),
      ],
    })
    await abrir()
    const nombres = screen.getAllByRole("radio").map((r) => r.closest("label")?.textContent)
    expect(new Set(nombres).size).toBe(4)
    expect(nombres[0]).toMatch(/^Web, del 5/)
    expect(nombres[2]).toMatch(/^sin nombre, del 7/)
  })

  it.each([
    ["sin ninguna", {}],
    ["si no se pudieron leer", { "GET /oportunidades": () => ({ status: 500, json: {} }) }],
  ])("%s no pregunta y decide el servidor", async (_, rutas) => {
    const s = await montar({ rutas })
    await abrir()
    expect(document.body.textContent).not.toMatch(/para qué venta|Se guarda para/i)
    await pulsar("Guardar")
    expect(s.creadas()[0].oportunidad_id).toBeNull()
    expect(s.creadas()[0]).not.toHaveProperty("sin_oportunidad")
    expect(toast.error).not.toHaveBeenCalled()
  })

  it("mientras las busca no deja guardar sin saber", async () => {
    const lectura = enEspera()
    const s = await montar({ rutas: { "GET /oportunidades": () => lectura.respuesta } })
    await pulsar("Registrar con detalles")
    expect(screen.getByText("Buscando sus ventas…")).toBeTruthy()
    await enviar()
    expect(s.creadas()).toHaveLength(0)
    await lectura.llega({ json: DOS })
    expect(screen.getByRole("radiogroup")).toBeTruthy()
  })

  it("si se llegó desde una de ellas, ya viene elegida", async () => {
    const s = await montar({ ventas: DOS, oportunidadId: "o2" })
    await abrir()
    await pulsar("Guardar")
    expect(s.creadas()[0].oportunidad_id).toBe("o2")
  })

  it("programar no pregunta ni busca ventas", async () => {
    const s = await montar({ ventas: DOS })
    await pulsar("Programar")
    expect(screen.queryByRole("radiogroup")).toBeNull()
    expect(s.de("GET", "/oportunidades")).toHaveLength(0)
  })

  it("al completarla editándola, también; si solo la edita, no", async () => {
    const s = await montar({ ventas: DOS, actividades: [PENDIENTE] })
    await pulsar("Editar")
    expect(screen.queryByText("¿Para qué venta?")).toBeNull()
    escribir("Cuándo fue", "2026-01-01T10:00")
    fireEvent.click(await screen.findByRole("radio", { name: "Ninguna en especial" }))
    await pulsar("Guardar")
    expect(s.editadas()[0]).toMatchObject({ sin_oportunidad: true })
  })
})

describe("el registro en dos toques", () => {
  const DOS = [venta("o1"), venta("o2")]
  const titulo = () => screen.getByRole("dialog").querySelector("h2")!.textContent

  it("lo escrito en el formulario largo no aparece en su nota", async () => {
    await montar()
    await abrir()
    escribir("Qué pasó", "Texto del formulario largo.")
    await pulsar("Registrar algo hecho")
    await pulsar("No contestó")
    expect((screen.getByLabelText(/^Nota/) as HTMLTextAreaElement).value).toBe("")
    expect(campo("Qué pasó").value).toBe("Texto del formulario largo.")
  })

  it("«Registrar algo hecho»: una respuesta lo guarda, la lista se actualiza al cerrar y el foco vuelve", async () => {
    const s = await montar()
    const boton = screen.getByRole("button", { name: "Registrar algo hecho" })
    await pulsar("Registrar algo hecho")
    expect(titulo()).toBe("¿Cómo te fue con Ana?")
    await pulsar("Le interesa")
    expect(s.rapidas()).toEqual([expect.objectContaining({ contacto_id: "c1", tipo: "llamada", resultado: "le_interesa" })])
    expect(s.de("GET", "/actividades")).toHaveLength(1)
    await pulsar("Listo")
    await waitFor(() => expect(s.de("GET", "/actividades")).toHaveLength(2))
    await waitFor(() => expect(document.activeElement).toBe(boton))
  })

  it("«Ya lo hice» completa esa; al irse la fila, el foco va al título", async () => {
    let hecha = false
    const s = await montar({
      actividades: [PENDIENTE],
      rutas: {
        "GET /actividades": () => ({ json: hecha ? [REGISTRO.actividad] : [PENDIENTE] }),
        "POST /mi-dia/registrar": () => {
          hecha = true
          return { json: REGISTRO }
        },
      },
    })
    await pulsar("Ya lo hice")
    await pulsar("No contestó")
    expect(s.rapidas()[0]).toMatchObject({ actividad_id: "a1", contacto_id: "c1", tipo: "llamada" })
    await pulsar("Listo")
    await waitFor(() => expect(screen.queryByRole("button", { name: "Ya lo hice" })).toBeNull())
    expect(document.activeElement?.textContent).toBe("Actividades")
  })

  it("sin venta y con varias abiertas, pregunta para cuál; si ya tiene, no", async () => {
    const s = await montar({ ventas: DOS, actividades: [PENDIENTE] })
    await pulsar("Ya lo hice")
    expect(titulo()).toBe("¿Para qué venta?")
    await pulsar("Venta o2")
    await pulsar("Pidió tiempo")
    expect(s.rapidas()[0].oportunidad_id).toBe("o2")
  })

  it("si la pendiente ya tiene venta, no pregunta", async () => {
    const s = await montar({ ventas: DOS, actividades: [{ ...PENDIENTE, oportunidad_id: "o1" }] })
    await pulsar("Ya lo hice")
    expect(titulo()).toBe("¿Cómo te fue con Ana?")
    expect(s.de("GET", "/oportunidades")).toHaveLength(0)
    await pulsar("Pidió tiempo")
    expect(s.rapidas()[0].oportunidad_id).toBe("o1")
  })

  it("quien dirige, al completar la de otra persona, solo ve las ventas de esa persona", async () => {
    useAuthStore.setState({ perfil: SUPERVISOR })
    const s = await montar({
      ventas: [venta("o1", { ejecutivo_id: "p2" }), venta("o2", { ejecutivo_id: "p3" })],
      actividades: [{ ...PENDIENTE, responsable_id: "p2" }],
    })
    await pulsar("Ya lo hice")
    await pulsar("Pidió tiempo")
    expect(s.rapidas()[0].oportunidad_id).toBe("o1")
  })

  it("cerrar tras un envío sin respuesta muestra si se guardó, sin decir que quedó", async () => {
    let caida = false
    const s = await montar({
      actividades: [PENDIENTE],
      rutas: {
        "GET /actividades": () => (caida ? sinRed() : { json: [PENDIENTE] }),
        "POST /mi-dia/registrar": () => {
          caida = true
          return sinRed()
        },
      },
    })
    await pulsar("Ya lo hice")
    await pulsar("Le interesa")
    await pulsar("Cancelar")
    await waitFor(() => expect(s.de("GET", "/actividades")).toHaveLength(2))
    expect(toast.error).not.toHaveBeenCalled()
  })
})

describe("el formulario largo no pierde lo escrito", () => {
  it.each([
    ["un alta", "Registrar con detalles"],
    ["una edición", "Editar"],
  ])("%s: al volver sigue ahí, también si la sesión terminó; guardarlo lo olvida", async (_, boton) => {
    await montar({ actividades: [PENDIENTE] })
    await pulsar(boton)
    escribir("Qué pasó", "Pidió precios.")
    cleanup()
    await montar({ actividades: [PENDIENTE] })
    await pulsar(boton)
    expect(campo("Qué pasó").value).toBe("Pidió precios.")
    await waitFor(() => expect(screen.queryByText("Buscando sus ventas…")).toBeNull())
    await pulsar("Guardar")
    await pulsar(boton)
    expect(campo("Qué pasó").value).toBe("")
  })

  it("salir sin guardar también lo olvida, y otra persona no lo ve", async () => {
    await montar()
    await abrir()
    escribir("Qué pasó", "Pidió precios.")
    cleanup()
    useAuthStore.setState({ perfil: { ...VENDEDOR, id: "p2" } })
    await montar()
    await abrir()
    expect(campo("Qué pasó").value).toBe("")
    escribir("Qué pasó", "Otra nota.")
    await pulsar("Cancelar")
    await pulsar("Salir")
    await waitFor(() => expect(screen.queryByLabelText("Qué pasó")).toBeNull())
    await abrir()
    expect(campo("Qué pasó").value).toBe("")
  })
})

describe("borrar", () => {
  it("pregunta antes, y cancelar no borra", async () => {
    const s = await montar({ actividades: [PENDIENTE] })
    await pulsar("Borrar")
    const dialogo = within(await screen.findByRole("dialog", { name: "¿Borrar esta actividad?" }))
    expect(s.de("DELETE", "/actividades/a1")).toHaveLength(0)
    await act(async () => void fireEvent.click(dialogo.getByRole("button", { name: "Cancelar" })))
    expect(s.de("DELETE", "/actividades/a1")).toHaveLength(0)
  })

  it.each([
    ["confirma", () => ({ json: null })],
    ["si un intento anterior ya la había borrado, también", () => ({ status: 404, json: { detail: "No existe." } })],
  ])("%s", async (_, respuesta) => {
    const s = await montar({ actividades: [PENDIENTE], rutas: { "DELETE /actividades/a1": respuesta } })
    await pulsar("Borrar")
    const dialogo = within(await screen.findByRole("dialog"))
    await act(async () => void fireEvent.click(dialogo.getByRole("button", { name: "Borrar" })))
    expect(s.de("DELETE", "/actividades/a1")).toHaveLength(1)
    expect(toast.success).toHaveBeenCalledWith("Actividad borrada.")
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
  })

  it("si falla, el diálogo lo dice y sigue abierto", async () => {
    await montar({
      actividades: [PENDIENTE],
      rutas: { "DELETE /actividades/a1": () => ({ status: 403, json: { detail: "Esta actividad no te pertenece" } }) },
    })
    await pulsar("Borrar")
    const dialogo = within(await screen.findByRole("dialog"))
    await act(async () => void fireEvent.click(dialogo.getByRole("button", { name: "Borrar" })))
    expect(dialogo.getByRole("alert").textContent).toBe("Esta actividad no te pertenece")
    expect(toast.success).not.toHaveBeenCalled()
  })
})

describe("la nota que se guarda desde el aviso", () => {
  const HECHA = { ...PENDIENTE, reportada_en: "2026-01-01T14:00:00Z", feedback: null as string | null }

  it.each([
    ["con la lista al día", false],
    ["aunque la lista no se pueda volver a leer", true],
  ])("aparece al editar esa actividad, %s", async (_, sinLista) => {
    guardarBorrador("p1", "a1", "Nota valiosa.", "Ana Ruiz")
    let feedback: string | null = null
    let lecturas = 0
    const s = await montar({
      actividades: [HECHA],
      rutas: {
        "GET /actividades": () => (++lecturas > 1 && sinLista ? { status: 500, json: {} } : { json: [{ ...HECHA, feedback }] }),
        "GET /actividades/a1": () => ({ json: { ...HECHA, feedback } }),
        "PATCH /actividades/a1": (c) => {
          feedback = c!.feedback as string
          return { json: { ...HECHA, feedback } }
        },
      },
    })
    render(<NotaSinGuardar />)
    await pulsar("Guardar")
    expect(s.de("GET", "/actividades")).toHaveLength(2)
    expect(toast.error).not.toHaveBeenCalled()
    await pulsar("Editar")
    expect(campo("Qué pasó").value).toBe("Nota valiosa.")
    await pulsar("Guardar")
    expect(feedback).toBe("Nota valiosa.")
  })
})

describe("«Cancelar» con algo escrito", () => {
  it.each([
    ["registrar", "Registrar con detalles", "Qué pasó", "Pidió precios."],
    ["programar", "Programar", "Cuándo será", "2030-02-03T10:30"],
    ["editar", "Editar", "Qué pasó", "Pidió precios."],
  ])("al %s pregunta antes", async (_caso, boton, nombre, valor) => {
    await montar({ actividades: [PENDIENTE] })
    await pulsar(boton)
    escribir(nombre, valor)
    await pulsar("Cancelar")
    await pulsar("Seguir escribiendo")
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(campo(nombre).value).toBe(valor)
    await pulsar("Cancelar")
    await pulsar("Salir")
    await waitFor(() => expect(screen.queryByLabelText(nombre)).toBeNull())
  })

  it("sin nada escrito cierra de una vez", async () => {
    await montar()
    await abrir()
    await pulsar("Cancelar")
    expect(screen.queryByLabelText("Qué pasó")).toBeNull()
  })
})
