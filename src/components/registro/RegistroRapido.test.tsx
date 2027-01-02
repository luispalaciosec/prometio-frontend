import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { useState } from "react"
import { MemoryRouter } from "react-router-dom"
import { toast } from "sonner"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { RegistroRapido, type ObjetivoRegistro } from "@/components/registro/RegistroRapido"
import { NotaSinGuardar } from "@/components/registro/NotaSinGuardar"
import { leerBorrador } from "@/lib/borrador-nota"
import type { VentasParaElegir } from "@/lib/venta-actividad"
import { useAuthStore } from "@/store/auth-store"
import { elegirOpcion, enEspera, escribir, ETAPAS, movida, OPORTUNIDAD, pulsar, requisitos, servidor, VENDEDOR } from "@/test/mover"
import type { Registro } from "@/types/mi-dia"

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }))
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as never

const LUNES = new Date("2026-03-09T09:00:00")
const MANANA = new Date("2026-03-10T09:00:00").toISOString()
const ACTIVIDAD = {
  id: "a9", tipo: "llamada", contacto_id: "c1", contacto_nombre: "Ana Ruiz", oportunidad_id: "o1", responsable_id: "p1",
  programada_para: null, reportada_en: LUNES.toISOString(), feedback: null,
}
const SIGUIENTE = { actividad_id: "s1", tipo: "llamada", texto: "Llamar para conocer qué necesita", cuando: MANANA, ya_existia: false }
const registro = (extra: object = {}, actividad: object = {}) =>
  ({ actividad: { ...ACTIVIDAD, ...actividad }, siguiente: SIGUIENTE, etapa_movida: null, faltan: [], avance: null, ...extra }) as unknown as Registro
const pregunta = (clave: string, extra: object = {}) =>
  ({ clave, etiqueta: "Presupuesto", pregunta: "¿Cuánto piensa invertir?", tipo: "texto", opciones: [], sugerencias: ["Hasta 500", "Más de 500"], ...extra })
const AVANCE = { codigo: "demo", nombre: "Demo", condicion: "Aceptó reunirse." }

type Rutas = Parameters<typeof servidor>[0]
const onCerrar = vi.fn()
const onRegistrado = vi.fn()

function montar({
  objetivo = {}, rutas = {}, ventas, respuesta = registro(),
}: { objetivo?: Partial<ObjetivoRegistro>; rutas?: Rutas; ventas?: VentasParaElegir; respuesta?: Registro } = {}) {
  const s = servidor({
    "POST /mi-dia/registrar": () => ({ json: respuesta }),
    "PATCH /actividades/a9": (c) => ({ json: { ...ACTIVIDAD, ...c } }),
    "PATCH /actividades/s1": (c) => ({ json: c }),
    "GET /oportunidades/o1": () => ({ json: OPORTUNIDAD }),
    "PATCH /oportunidades/o1": movida,
    "GET /config/etapas-pipeline": () => ({ json: ETAPAS }),
    "GET /config/causas-perdida": () => ({ json: [{ id: "k1", nombre: "Sin respuesta" }] }),
    "GET /oportunidades/o1/requisitos": requisitos([]),
    ...rutas,
  })
  let cambiarVentas!: (v: VentasParaElegir) => void
  function Arnes() {
    const [v, setV] = useState<VentasParaElegir>(ventas)
    const [abierto, setAbierto] = useState(true)
    cambiarVentas = setV
    return abierto ? (
      <RegistroRapido
        objetivo={{ nombre: "Ana Ruiz", contactoId: "c1", oportunidadId: "o1", tipo: "llamada", ...objetivo }}
        ventas={v}
        onRegistrado={onRegistrado}
        onCerrar={() => {
          onCerrar()
          setAbierto(false)
        }}
        onFoco={() => {}}
      />
    ) : null
  }
  const vista = render(<MemoryRouter><Arnes /></MemoryRouter>)
  return {
    ...s,
    ...vista,
    enviados: () => s.de("POST", "/mi-dia/registrar").map((l) => l.cuerpo!),
    ventas: (v: VentasParaElegir) => act(async () => cambiarVentas(v)),
  }
}

const titulo = () => screen.getByRole("dialog").querySelector("h2")!.textContent
const sinRed = () => {
  throw new TypeError("Failed to fetch")
}

beforeEach(() => {
  vi.clearAllMocks()
  window.sessionStorage.clear()
  vi.useFakeTimers({ toFake: ["Date"], now: LUNES })
  useAuthStore.setState({ perfil: VENDEDOR })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe("registrar", () => {
  it("dos toques bastan", async () => {
    const s = montar({ objetivo: { actividadId: "a9" } })
    expect(titulo()).toBe("¿Cómo te fue con Ana?")
    await pulsar("Le interesa")
    expect(s.enviados()).toEqual([
      { id: expect.any(String), actividad_id: "a9", contacto_id: "c1", oportunidad_id: "o1", tipo: "llamada", resultado: "le_interesa" },
    ])
    expect(onRegistrado).toHaveBeenCalledExactlyOnceWith(registro())
    expect(titulo()).toBe("Listo, quedó registrado")
    expect(s.llamadas.filter((l) => l.metodo !== "GET")).toHaveLength(1)
    expect(document.body.textContent).toContain("Lo que sigue, ya en tu agenda:")
    expect(document.body.textContent).toContain("Llamar para conocer qué necesita")
    expect(screen.getByText(/^Ana Ruiz · mañana, 9:00/)).toBeTruthy()
    // Sin esperar a nadie: cerrar aquí no pierde nada ni pregunta.
    await pulsar("Listo")
    expect(onCerrar).toHaveBeenCalledOnce()
    expect(s.llamadas.filter((l) => l.metodo !== "GET")).toHaveLength(1)
  })

  it.each([
    ["sin conexión", sinRed, /No hay conexión/],
    ["con un fallo nuestro", () => ({ status: 500, json: {} }), /Algo falló de nuestro lado/],
  ])("reintenta con el mismo id: %s", async (_, fallo, mensaje) => {
    let intentos = 0
    const s = montar({ rutas: { "POST /mi-dia/registrar": () => (++intentos === 1 ? fallo() : { json: registro() }) } })
    await pulsar("Pidió tiempo")
    expect(screen.getByRole("alert").textContent).toMatch(mensaje)
    expect(titulo()).toBe("¿Cómo te fue con Ana?")
    await pulsar("Pidió tiempo")
    const [uno, dos] = s.enviados()
    expect(dos).toEqual(uno)
    expect(titulo()).toBe("Listo, quedó registrado")
  })

  it("doble toque no envía dos veces, ni otra respuesta mientras se guarda", async () => {
    const espera = enEspera()
    const s = montar({ rutas: { "POST /mi-dia/registrar": () => espera.respuesta } })
    const boton = screen.getByRole("button", { name: "Le interesa" })
    await act(async () => {
      fireEvent.click(boton)
      fireEvent.click(boton)
      fireEvent.click(screen.getByRole("button", { name: "No contestó" }))
    })
    expect(screen.getByRole("button", { name: "Guardando…" })).toBe(boton)
    // Mientras se guarda no se cierra: si falla, tiene que poder decirlo.
    await act(async () => void fireEvent.keyDown(boton, { key: "Escape" }))
    await pulsar("Cancelar")
    expect(onCerrar).not.toHaveBeenCalled()
    await espera.llega({ json: registro() })
    expect(s.enviados()).toHaveLength(1)
  })

  it("cambiar respuesta usa el mismo id", async () => {
    const s = montar()
    await pulsar("Le interesa")
    escribir(/^Nota/, "Pidió precios.")
    await pulsar("Cambiar respuesta")
    expect(titulo()).toBe("¿Cómo te fue con Ana?")
    await pulsar("Pidió tiempo")
    const [uno, dos] = s.enviados()
    expect(dos).toEqual({ ...uno, resultado: "pidio_tiempo" })
    expect((screen.getByLabelText(/^Nota/) as HTMLTextAreaElement).value).toBe("Pidió precios.")
  })

  it("si el cambio falla, al volver sigue valiendo la primera", async () => {
    let intentos = 0
    montar({
      rutas: { "POST /mi-dia/registrar": () => (++intentos === 1 ? { json: registro() } : { status: 409, json: { detail: "No se pudo." } }) },
    })
    await pulsar("Le interesa")
    await pulsar("Cambiar respuesta")
    await pulsar("No le interesa")
    await pulsar("Volver")
    expect(titulo()).toBe("Listo, quedó registrado")
  })

  it("al volver sin cambiarla no se envía nada", async () => {
    const s = montar()
    await pulsar("Le interesa")
    await pulsar("Cambiar respuesta")
    await pulsar("Volver")
    expect(titulo()).toBe("Listo, quedó registrado")
    expect(s.enviados()).toHaveLength(1)
  })

  it("no asistió en una reunión", async () => {
    const s = montar({ objetivo: { tipo: "visita" } })
    expect(screen.queryByRole("button", { name: "No contestó" })).toBeNull()
    await elegirOpcion("Por dónde", "Correo")
    expect(screen.queryByRole("button", { name: "No asistió" })).toBeNull()
    await elegirOpcion("Por dónde", "Videollamada")
    await pulsar("No asistió")
    expect(s.enviados()[0]).toMatchObject({ tipo: "videollamada", resultado: "no_contesto" })
  })

  it("un cliente nuevo se registra como llamada; una tarea interna conserva su tipo", async () => {
    const s = montar({ objetivo: { actividadId: "a9", tipo: "atender_lead" } })
    await pulsar("No contestó")
    expect(s.enviados()[0].tipo).toBe("llamada")
    s.unmount()
    const t = montar({ objetivo: { actividadId: "a9", tipo: "tarea_interna" } })
    await pulsar("Le interesa")
    expect(t.enviados()[0]).not.toHaveProperty("tipo")
  })

  it("409 de la 0121 se explica y no cierra", async () => {
    montar({
      rutas: { "POST /mi-dia/registrar": () => ({ status: 409, json: { detail: "Falta aplicar la migración 0121." } }) },
    })
    await pulsar("Le interesa")
    expect(screen.getByRole("alert").textContent).toBe("Falta aplicar la migración 0121.")
    expect(titulo()).toBe("¿Cómo te fue con Ana?")
    expect(onCerrar).not.toHaveBeenCalled()
  })

  it("sin nombre no dice con quién", () => {
    montar({ objetivo: { nombre: "" } })
    expect(titulo()).toBe("¿Cómo te fue?")
  })

  it("si la pantalla se va mientras se guarda, el fallo se dice igual", async () => {
    const espera = enEspera()
    const s = montar({ rutas: { "POST /mi-dia/registrar": () => espera.respuesta } })
    await pulsar("Le interesa")
    s.unmount()
    await espera.llega({ status: 500, json: {} })
    expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/Algo falló/))
  })
})

/** Una tarea interna no es una conversación: se termina, sin decir cómo le fue a nadie. */
describe("una tarea que solo se termina", () => {
  const TAREA = { actividadId: "a9", tipo: "tarea_interna", termina: "Enviar la cotización" } as const
  const hecha = (extra: object = {}) => registro(extra, { tipo: "tarea_interna", feedback: "Ya quedó.", resultado: null })
  const nota = () => screen.getByLabelText(/^Nota/) as HTMLTextAreaElement

  it("dice la tarea y basta «Ya quedó»", async () => {
    const s = montar({ objetivo: TAREA, respuesta: hecha({ avance: AVANCE, faltan: [pregunta("presupuesto")] }) })
    expect(titulo()).toBe("Enviar la cotización")
    expect(document.body.textContent).not.toContain("¿Cómo te fue")
    for (const nombre of ["Le interesa", "Pidió tiempo", "No contestó", "No le interesa"]) {
      expect(screen.queryByRole("button", { name: nombre })).toBeNull()
    }
    await pulsar("Ya quedó")
    expect(s.enviados()).toEqual([{ id: expect.any(String), actividad_id: "a9", contacto_id: "c1", oportunidad_id: "o1" }])
    expect(onRegistrado).toHaveBeenCalledOnce()
    expect(titulo()).toBe("Listo, quedó registrado")
    expect(document.body.textContent).toContain("Llamar para conocer qué necesita")
    // No hay otra respuesta que elegir, y lo que puso el servidor no es una nota suya.
    expect(screen.queryByRole("button", { name: "Cambiar respuesta" })).toBeNull()
    expect(nota().value).toBe("")
    await pulsar("Listo")
    expect(onCerrar).toHaveBeenCalledOnce()
    expect(s.llamadas.filter((l) => l.metodo !== "GET")).toHaveLength(1)
  })

  it("la nota reemplaza a la del servidor", async () => {
    const s = montar({ objetivo: TAREA, respuesta: hecha() })
    await pulsar("Ya quedó")
    escribir(/^Nota/, "La mandé por correo.")
    await pulsar("Listo")
    expect(s.de("PATCH", "/actividades/a9")[0].cuerpo).toEqual({ feedback: "La mandé por correo." })
  })

  it("sin nada que siga también termina", async () => {
    montar({ objetivo: { ...TAREA, nombre: "", contactoId: undefined, oportunidadId: undefined }, respuesta: hecha({ siguiente: null }) })
    await pulsar("Ya quedó")
    expect(titulo()).toBe("Listo, quedó registrado")
    expect(document.body.textContent).not.toContain("Lo que sigue")
  })

  it("no pregunta para qué venta ni espera a la lista", async () => {
    const suelta = { ...TAREA, oportunidadId: undefined }
    const s = montar({ objetivo: suelta, ventas: null, respuesta: hecha() })
    await pulsar("Ya quedó")
    expect(s.enviados()).toHaveLength(1)
    s.unmount()
    montar({ objetivo: suelta, ventas: [{ id: "o1", nombre: "Web" }, { id: "o2", nombre: "Redes" }] })
    expect(titulo()).toBe("Enviar la cotización")
  })

  it("doble toque envía una vez y no se cierra a medias", async () => {
    const espera = enEspera()
    const s = montar({ objetivo: TAREA, rutas: { "POST /mi-dia/registrar": () => espera.respuesta } })
    const boton = screen.getByRole("button", { name: "Ya quedó" })
    await act(async () => {
      fireEvent.click(boton)
      fireEvent.click(boton)
    })
    await pulsar("Cancelar")
    expect(onCerrar).not.toHaveBeenCalled()
    await espera.llega({ json: hecha() })
    expect(s.enviados()).toHaveLength(1)
  })

  it.each([
    ["sin conexión", sinRed, /No hay conexión/],
    ["con un fallo nuestro", () => ({ status: 500, json: {} }), /Algo falló de nuestro lado/],
  ])("si se pierde la respuesta, repite con el mismo id: %s", async (_, fallo, mensaje) => {
    let intentos = 0
    const s = montar({
      objetivo: TAREA,
      rutas: { "POST /mi-dia/registrar": () => (++intentos === 1 ? fallo() : { json: hecha() }) },
    })
    await pulsar("Ya quedó")
    expect(screen.getByRole("alert").textContent).toMatch(mensaje)
    expect(titulo()).toBe("Enviar la cotización")
    await pulsar("Ya quedó")
    const [uno, dos] = s.enviados()
    expect(dos).toEqual(uno)
    expect(titulo()).toBe("Listo, quedó registrado")
  })

  it("si el servidor pide la respuesta, la pregunta con el mismo id", async () => {
    const s = montar({
      objetivo: { ...TAREA, tipo: "llamada" },
      rutas: {
        "POST /mi-dia/registrar": (c) =>
          c?.resultado ? { json: registro() } : { status: 422, json: { detail: "Elige cómo te fue." } },
      },
    })
    await pulsar("Ya quedó")
    expect(titulo()).toBe("¿Cómo te fue con Ana?")
    await pulsar("Le interesa")
    const [uno, dos] = s.enviados()
    expect(dos).toMatchObject({ id: uno.id, tipo: "llamada", resultado: "le_interesa" })
    expect(titulo()).toBe("Listo, quedó registrado")
  })
})

describe("para qué venta", () => {
  const DOS = [{ id: "o1", nombre: "Web" }, { id: "o2", nombre: "Redes" }]
  const suelta = { oportunidadId: undefined }

  it("con varias pregunta primero, y va a la elegida", async () => {
    const s = montar({ objetivo: suelta, ventas: DOS })
    expect(titulo()).toBe("¿Para qué venta?")
    await pulsar("Redes")
    expect(titulo()).toBe("¿Cómo te fue con Ana?")
    expect(screen.getByText(/Para la venta Redes/)).toBeTruthy()
    await pulsar("Le interesa")
    expect(s.enviados()[0].oportunidad_id).toBe("o2")
  })

  it("«Ninguna en especial» no manda venta", async () => {
    const s = montar({ objetivo: suelta, ventas: DOS })
    await pulsar("Ninguna en especial")
    await pulsar("Le interesa")
    expect(s.enviados()[0]).not.toHaveProperty("oportunidad_id")
  })

  it.each([
    ["con una sola, va a esa", [DOS[0]], "o1"],
    ["sin ninguna decide el servidor", [], undefined],
    ["si no se pudieron leer, también", undefined, undefined],
  ])("%s, sin preguntar", async (_, ventas, esperada) => {
    const s = montar({ objetivo: suelta, ventas })
    await pulsar("Le interesa")
    expect(s.enviados()[0].oportunidad_id).toBe(esperada)
  })

  it("los cuatro botones no esperan a la lista; lo tocado se envía al elegir la venta", async () => {
    const s = montar({ objetivo: suelta, ventas: null })
    await pulsar("Pidió tiempo")
    expect(s.enviados()).toHaveLength(0)
    await s.ventas(DOS)
    expect(titulo()).toBe("¿Para qué venta?")
    await pulsar("Redes")
    expect(s.enviados()).toEqual([expect.objectContaining({ oportunidad_id: "o2", resultado: "pidio_tiempo" })])
    expect(titulo()).toBe("Listo, quedó registrado")
  })

  it("lo tocado antes de la lista se envía solo si no hay que elegir", async () => {
    const s = montar({ objetivo: suelta, ventas: null })
    await pulsar("Pidió tiempo")
    await s.ventas([DOS[0]])
    expect(s.enviados()).toEqual([expect.objectContaining({ oportunidad_id: "o1", resultado: "pidio_tiempo" })])
  })
})

describe("lo que sigue", () => {
  it("ya tienes una cita no dice que creó otra", async () => {
    montar({ respuesta: registro({ siguiente: { ...SIGUIENTE, texto: "Reunión de diseño", ya_existia: true } }) })
    await pulsar("Le interesa")
    expect(screen.getByText("Ya tienes:")).toBeTruthy()
    expect(screen.getByText("Reunión de diseño")).toBeTruthy()
    expect(screen.getByText(/^Ana Ruiz · mañana, 9:00/)).toBeTruthy()
    expect(document.body.textContent).not.toContain("Lo que sigue, ya en tu agenda")
  })

  it.each([
    [-2, /^Ana Ruiz · Atrasada 2 días$/],
    [-0.1, /^Ana Ruiz · Ya pasó la hora$/],
  ])("lo que ya tenía de hace %s días se dice atrasado, no como algo por venir", async (dias, texto) => {
    const cuando = new Date(Date.now() + dias * 86_400_000).toISOString()
    montar({ respuesta: registro({ siguiente: { ...SIGUIENTE, cuando, ya_existia: true } }) })
    await pulsar("Le interesa")
    expect(screen.getByText(texto)).toBeTruthy()
  })

  it("si no quedó nada agendado no dice que sí", async () => {
    montar({ respuesta: registro({ siguiente: null }) })
    await pulsar("Pidió tiempo")
    expect(document.body.textContent).not.toMatch(/en tu agenda|Ya tienes/)
    expect(screen.queryByRole("button", { name: "Cambiar fecha" })).toBeNull()
  })

  it("dice si la venta pasó de etapa", async () => {
    montar({ respuesta: registro({ etapa_movida: { codigo: "demo", nombre: "Demo" } }) })
    await pulsar("Le interesa")
    expect(screen.getByRole("status").textContent).toBe("Pasó a Demo.")
  })

  it("«Listo» guarda la nota en lo registrado y la fecha en lo que sigue", async () => {
    const s = montar()
    await pulsar("Le interesa")
    escribir(/^Nota/, "Pidió precios.")
    await pulsar("Cambiar fecha")
    escribir("Cuándo será", "2026-03-12T15:30")
    await pulsar("Listo")
    expect(s.de("PATCH", "/actividades/a9").map((l) => l.cuerpo)).toEqual([{ feedback: "Pidió precios." }])
    expect(s.de("PATCH", "/actividades/s1").map((l) => l.cuerpo)).toEqual([
      { programada_para: new Date("2026-03-12T15:30").toISOString() },
    ])
    expect(onCerrar).toHaveBeenCalledOnce()
    expect(leerBorrador("p1", "a9")).toBeNull()
  })

  it("si la nota no se guarda, sigue ahí y se puede repetir", async () => {
    let caida = true
    const s = montar({ rutas: { "PATCH /actividades/a9": (c) => (caida ? sinRed() : { json: c }) } })
    await pulsar("Le interesa")
    escribir(/^Nota/, "Pidió precios.")
    await pulsar("Listo")
    expect(screen.getByRole("alert").textContent).toMatch(/No hay conexión/)
    expect((screen.getByLabelText(/^Nota/) as HTMLTextAreaElement).value).toBe("Pidió precios.")
    caida = false
    await pulsar("Listo")
    expect(s.de("PATCH", "/actividades/a9")).toHaveLength(2)
    expect(onCerrar).toHaveBeenCalledOnce()
  })

  it("una fecha vacía se pide, sin guardar", async () => {
    const s = montar()
    await pulsar("Le interesa")
    await pulsar("Cambiar fecha")
    escribir("Cuándo será", "")
    await pulsar("Listo")
    expect(screen.getByText("Elige qué día y a qué hora.")).toBeTruthy()
    expect(document.activeElement).toBe(screen.getByLabelText("Cuándo será"))
    expect(s.de("PATCH", "/actividades/s1")).toHaveLength(0)
  })

  it("cerrar con una nota escrita pregunta; salir la descarta", async () => {
    const s = montar()
    await pulsar("Le interesa")
    escribir(/^Nota/, "Pidió precios.")
    await act(async () => void fireEvent.keyDown(screen.getByLabelText(/^Nota/), { key: "Escape" }))
    expect(screen.getByRole("dialog", { name: "¿Salir sin guardar?" })).toBeTruthy()
    expect(onCerrar).not.toHaveBeenCalled()
    await pulsar("Salir")
    await waitFor(() => expect(onCerrar).toHaveBeenCalledOnce())
    expect(leerBorrador("p1", "a9")).toBeNull()
    expect(s.de("PATCH", "/actividades/a9")).toHaveLength(0)
  })

  it("el foco va al título de cada paso", async () => {
    montar({ respuesta: registro({ faltan: [pregunta("plata")] }) })
    const enfocado = () => document.activeElement?.tagName === "H2" && document.activeElement.textContent
    await waitFor(() => expect(enfocado()).toBe("¿Cómo te fue con Ana?"))
    await pulsar("Le interesa")
    expect(enfocado()).toBe("Listo, quedó registrado")
    await pulsar("Seguir")
    expect(enfocado()).toBe("¿Cuánto piensa invertir?")
  })
})

describe("la nota a medio escribir", () => {
  const conNota = async (opciones: Parameters<typeof montar>[0] = {}) => {
    const s = montar(opciones)
    await pulsar("Le interesa")
    escribir(/^Nota/, "Pidió precios.")
    return s
  }
  const aviso = () => render(<MemoryRouter><NotaSinGuardar /></MemoryRouter>)
  const TEXTO = "Tienes una nota sin guardar de Ana Ruiz"

  it.each([
    ["una pendiente, que ya no está en la lista", { actividadId: "a9" }],
    ["un contacto", {}],
  ])("al volver se ofrece y se guarda en lo registrado: %s", async (_, objetivo) => {
    const s = await conNota({ objetivo })
    s.unmount()
    aviso()
    expect(screen.getByText(TEXTO)).toBeTruthy()
    expect(screen.getByText("Pidió precios.")).toBeTruthy()
    await pulsar("Guardar")
    expect(s.de("PATCH", "/actividades/a9").map((l) => l.cuerpo)).toEqual([{ feedback: "Pidió precios." }])
    expect(s.enviados()).toHaveLength(1)
    expect(screen.queryByText(TEXTO)).toBeNull()
    expect(window.sessionStorage.length).toBe(0)
  })

  it("corregir una ya guardada y salir con «atrás» no deja las dos versiones", async () => {
    const s = montar({
      respuesta: registro({}, { feedback: "Pidió 500" }),
      rutas: { "GET /actividades/a9": () => ({ json: { ...ACTIVIDAD, feedback: "Pidió 500" } }) },
    })
    await pulsar("Le interesa")
    escribir(/^Nota/, "Pidió 5.000")
    s.unmount()
    aviso()
    await pulsar("Guardar")
    expect(s.de("PATCH", "/actividades/a9").map((l) => l.cuerpo)).toEqual([{ feedback: "Pidió 5.000" }])
  })

  it("si no se guarda, sigue ahí; «Descartar» la borra sin enviar nada", async () => {
    const s = await conNota({ rutas: { "PATCH /actividades/a9": sinRed } })
    s.unmount()
    aviso()
    await pulsar("Guardar")
    expect(screen.getByRole("alert").textContent).toMatch(/No hay conexión/)
    expect(screen.getByText(TEXTO)).toBeTruthy()
    await pulsar("Descartar")
    expect(screen.queryByText(TEXTO)).toBeNull()
    expect(s.de("PATCH", "/actividades/a9")).toHaveLength(1)
    expect(window.sessionStorage.length).toBe(0)
  })

  it("no se avisa mientras se escribe ni después de guardarla", async () => {
    aviso()
    await conNota()
    expect(screen.queryByText(TEXTO)).toBeNull()
    await pulsar("Listo")
    expect(screen.queryByText(TEXTO)).toBeNull()
  })

  it("nunca a otra persona", async () => {
    const s = await conNota()
    s.unmount()
    useAuthStore.setState({ perfil: { ...VENDEDOR, id: "p2" } })
    aviso()
    expect(screen.queryByText(/nota sin guardar/)).toBeNull()
    expect(document.body.textContent).not.toContain("Pidió precios.")
  })

  it("un registro nuevo de la misma persona empieza sin ella", async () => {
    const s = await conNota()
    s.unmount()
    montar({ respuesta: registro({}, { id: "a10" }) })
    await pulsar("Le interesa")
    expect((screen.getByLabelText(/^Nota/) as HTMLTextAreaElement).value).toBe("")
  })
})

describe("calificar", () => {
  const con = (extra: object, rutas: Rutas = {}) => montar({ respuesta: registro(extra), rutas })
  const hastaLaPregunta = async () => {
    await pulsar("Le interesa")
    await pulsar("Seguir")
  }

  it("pregunta solo la primera que falta, y la guarda en la venta", async () => {
    const s = con(
      { faltan: [pregunta("plata"), pregunta("urge", { pregunta: "¿Para cuándo?" })] },
      { "GET /mi-dia/ventas/o1/avance": () => ({ json: { faltan: [pregunta("urge")], avance: null } }) },
    )
    await hastaLaPregunta()
    expect(titulo()).toBe("¿Cuánto piensa invertir?")
    await pulsar("Hasta 500")
    expect(s.de("PATCH", "/oportunidades/o1").map((l) => l.cuerpo)).toEqual([{ propiedades_custom: { plata: "Hasta 500" } }])
    expect(s.de("GET", "/mi-dia/ventas/o1/avance")).toHaveLength(1)
    // Una por registro: la otra, la próxima vez.
    expect(onCerrar).toHaveBeenCalledOnce()
  })

  it("si con eso ya puede avanzar, lo ofrece", async () => {
    con({ faltan: [pregunta("plata")] }, { "GET /mi-dia/ventas/o1/avance": () => ({ json: { faltan: [], avance: AVANCE } }) })
    await hastaLaPregunta()
    escribir("Presupuesto", "Unos mil")
    await pulsar("Guardar")
    expect(titulo()).toBe("Para pasar a Demo: Aceptó reunirse. ¿Ya pasó?")
  })

  it("sin pregunta escrita usa el nombre del dato, y una lista se responde tocando", async () => {
    const s = con({ faltan: [pregunta("plan", { pregunta: null, tipo: "lista", opciones: ["A", "B"], sugerencias: [] })] })
    await hastaLaPregunta()
    expect(titulo()).toBe("¿Presupuesto?")
    await pulsar("B")
    expect(s.de("PATCH", "/oportunidades/o1")[0].cuerpo).toEqual({ propiedades_custom: { plan: "B" } })
  })

  it("un número se guarda como número; mal escrito, se explica", async () => {
    const s = con({ faltan: [pregunta("monto", { tipo: "numero", sugerencias: [] })] })
    await hastaLaPregunta()
    escribir("Presupuesto", "mucho")
    await pulsar("Guardar")
    expect(s.de("PATCH", "/oportunidades/o1")).toHaveLength(0)
    escribir("Presupuesto", "500")
    await pulsar("Guardar")
    expect(s.de("PATCH", "/oportunidades/o1")[0].cuerpo).toEqual({ propiedades_custom: { monto: 500 } })
  })

  it.each(["No sé aún", "Ahora no"])("«%s» no guarda nada", async (boton) => {
    const s = con({ faltan: [pregunta("plata")] })
    await hastaLaPregunta()
    await pulsar(boton)
    expect(s.de("PATCH", "/oportunidades/o1")).toHaveLength(0)
    expect(onCerrar).toHaveBeenCalledOnce()
  })

  it("si no se guarda, la pregunta sigue con su error", async () => {
    con({ faltan: [pregunta("plata")] }, { "PATCH /oportunidades/o1": sinRed })
    await hastaLaPregunta()
    await pulsar("Hasta 500")
    expect(screen.getByRole("alert").textContent).toMatch(/No hay conexión/)
    expect(titulo()).toBe("¿Cuánto piensa invertir?")
  })

  it("no ofrece avanzar tras no contestó", async () => {
    con({ avance: AVANCE, faltan: [pregunta("plata")] })
    await pulsar("No contestó")
    await pulsar("Listo")
    expect(onCerrar).toHaveBeenCalledOnce()
  })
})

describe("avanzar", () => {
  const ofrecer = async (avance: object = AVANCE, rutas: Rutas = {}) => {
    const s = montar({ respuesta: registro({ avance }), rutas })
    await pulsar("Le interesa")
    await pulsar("Seguir")
    return s
  }

  it("«Sí, pasar» la mueve por el camino de siempre y cierra", async () => {
    const s = await ofrecer()
    await pulsar("Sí, pasar")
    await waitFor(() => expect(onCerrar).toHaveBeenCalledOnce())
    expect(s.de("GET", "/oportunidades/o1/requisitos")).toHaveLength(1)
    expect(s.de("PATCH", "/oportunidades/o1")[0].cuerpo).toMatchObject({ etapa: "demo" })
    expect(toast.success).toHaveBeenCalledWith("«Venta de prueba» ahora está en Demo.")
  })

  it("sin condición lo dice de otra forma; «Todavía no» no mueve nada", async () => {
    const s = await ofrecer({ ...AVANCE, condicion: null })
    expect(titulo()).toBe("Ya tienes lo que hacía falta. ¿Pasa a Demo?")
    await pulsar("Todavía no")
    expect(s.de("PATCH", "/oportunidades/o1")).toHaveLength(0)
    expect(onCerrar).toHaveBeenCalledOnce()
  })

  it("si no se pudo abrir, lo dice y se puede repetir", async () => {
    await ofrecer(AVANCE, { "GET /oportunidades/o1": sinRed })
    await pulsar("Sí, pasar")
    expect(screen.getByRole("alert").textContent).toMatch(/No hay conexión/)
    expect(screen.getByRole("button", { name: "Sí, pasar" })).toBeTruthy()
  })
})

describe("no le interesa", () => {
  const SIN_SIGUIENTE = registro({ siguiente: null, venta_abierta: true })

  it("ofrece cerrar la venta, con la causa de siempre", async () => {
    const s = montar({ respuesta: SIN_SIGUIENTE })
    await pulsar("No le interesa")
    expect(titulo()).toBe("Listo, quedó registrado. ¿Cerramos la venta?")
    await pulsar("Cerrar la venta")
    const perder = (await screen.findAllByRole("dialog")).at(-1)!
    await act(async () => void fireEvent.click(within(perder).getByRole("button", { name: "Cancelar" })))
    await waitFor(() => expect(screen.getByRole("button", { name: "Cerrar la venta" })).toBeTruthy())
    expect(onCerrar).not.toHaveBeenCalled()
    await pulsar("Seguir intentando")
    expect(onCerrar).toHaveBeenCalledOnce()
    expect(s.de("PATCH", "/oportunidades/o1")).toHaveLength(0)
  })

  it("la nota escrita se guarda antes de cerrarla", async () => {
    const s = montar({ respuesta: SIN_SIGUIENTE })
    await pulsar("No le interesa")
    escribir(/^Nota/, "Ya compró en otro lado.")
    await pulsar("Seguir intentando")
    expect(s.de("PATCH", "/actividades/a9")[0].cuerpo).toEqual({ feedback: "Ya compró en otro lado." })
  })

  it("sin venta no hay nada que cerrar", async () => {
    montar({ respuesta: registro({ siguiente: null }, { oportunidad_id: null }) })
    await pulsar("No le interesa")
    expect(titulo()).toBe("Listo, quedó registrado")
    expect(screen.queryByRole("button", { name: "Cerrar la venta" })).toBeNull()
  })
})

describe("crear su venta", () => {
  const SIN_VENTA = registro({}, { oportunidad_id: null })
  const rutas: Rutas = {
    "GET /contactos/c1": () => ({ json: { id: "c1", nombre_completo: "Ana Ruiz", empresa_id: "e1" } }),
    "GET /empresas": () => ({ json: [{ id: "e1", nombre: "Empresa de prueba" }] }),
    "POST /oportunidades": () => ({ json: { ...OPORTUNIDAD, id: "o7" } }),
  }

  it("con la persona ya puesta, y une lo registrado a la venta nueva", async () => {
    const s = montar({ objetivo: { oportunidadId: undefined }, respuesta: SIN_VENTA, rutas })
    await pulsar("Le interesa")
    await pulsar("Crear su venta")
    await pulsar("Crear")
    expect(s.de("POST", "/oportunidades")[0].cuerpo).toMatchObject({ contacto_id: "c1", empresa_id: "e1" })
    expect(s.de("PATCH", "/actividades/a9")[0].cuerpo).toEqual({ oportunidad_id: "o7" })
    expect(s.de("PATCH", "/actividades/s1")[0].cuerpo).toEqual({ oportunidad_id: "o7" })
    await waitFor(() => expect(onCerrar).toHaveBeenCalledOnce())
  })

  it("si se perdió la respuesta, repetir no crea otra", async () => {
    let creada = false
    const s = montar({
      objetivo: { oportunidadId: undefined },
      respuesta: SIN_VENTA,
      rutas: {
        ...rutas,
        "GET /oportunidades": () => ({ json: creada ? [{ ...OPORTUNIDAD, id: "o7" }] : [] }),
        "POST /oportunidades": () => {
          creada = true
          return sinRed()
        },
      },
    })
    await pulsar("Le interesa")
    await pulsar("Crear su venta")
    await pulsar("Crear")
    await pulsar("Crear")
    expect(s.de("POST", "/oportunidades")).toHaveLength(1)
    expect(s.de("PATCH", "/actividades/a9")[0].cuerpo).toEqual({ oportunidad_id: "o7" })
  })

  it("solo se ofrece si le interesa y no tiene venta", async () => {
    montar()
    await pulsar("Le interesa")
    expect(screen.queryByRole("button", { name: "Crear su venta" })).toBeNull()
  })
})

describe("toques dobles de verdad", () => {
  const tocar = (nombre: string, detail = 1) =>
    act(async () => void fireEvent.click(screen.getByRole("button", { name: nombre }), { detail }))
  const pasa = (ms: number) => act(() => new Promise((listo) => setTimeout(listo, ms)))

  it("el segundo toque de quien lo abrió no responde nada; después sí", async () => {
    const s = montar()
    await tocar("No contestó")
    expect(s.enviados()).toHaveLength(0)
    await pasa(600)
    await tocar("Le interesa")
    expect(s.enviados()).toHaveLength(1)
    // Recién cambió de paso: tampoco vale.
    await tocar("Listo")
    expect(onCerrar).not.toHaveBeenCalled()
    await pasa(600)
    await tocar("Listo")
    expect(onCerrar).toHaveBeenCalledOnce()
  })

  it("con el teclado no hay que esperar", async () => {
    const s = montar()
    await tocar("Le interesa", 0)
    expect(s.enviados()).toHaveLength(1)
  })
})

describe("corregir", () => {
  it("la fecha cambiada se guarda antes de cambiar la respuesta", async () => {
    const s = montar()
    await pulsar("Le interesa")
    await pulsar("Cambiar fecha")
    escribir("Cuándo será", "2026-03-12T15:30")
    await pulsar("Cambiar respuesta")
    await pulsar("Pidió tiempo")
    const orden = s.llamadas.filter((l) => l.metodo !== "GET").map((l) => `${l.metodo} ${l.ruta}`)
    expect(orden).toEqual(["POST /mi-dia/registrar", "PATCH /actividades/s1", "POST /mi-dia/registrar"])
    expect(s.de("PATCH", "/actividades/s1")[0].cuerpo).toEqual({ programada_para: new Date("2026-03-12T15:30").toISOString() })
  })

  it("también se corrige por dónde fue; si se vuelve sin responder, no cambia", async () => {
    const s = montar()
    await pulsar("Le interesa")
    await pulsar("Cambiar respuesta")
    await elegirOpcion("Por dónde", "WhatsApp")
    await pulsar("Volver")
    await pulsar("Cambiar respuesta")
    expect(screen.getByLabelText("Por dónde").textContent).toBe("Llamada")
    await elegirOpcion("Por dónde", "WhatsApp")
    await pulsar("Le interesa")
    expect(s.enviados().map((c) => c.tipo)).toEqual(["llamada", "whatsapp"])
  })

  it("si el cambio se quedó sin respuesta, pide repetirlo en vez de volver", async () => {
    let intentos = 0
    const s = montar({ rutas: { "POST /mi-dia/registrar": () => (++intentos === 2 ? sinRed() : { json: registro() }) } })
    await pulsar("Le interesa")
    await pulsar("Cambiar respuesta")
    await pulsar("Pidió tiempo")
    expect(screen.queryByRole("button", { name: "Volver" })).toBeNull()
    expect(screen.getByRole("alert").textContent).toMatch(/No sabemos si se cambió/)
    await pulsar("Pidió tiempo")
    expect(s.enviados()).toHaveLength(3)
    expect(titulo()).toBe("Listo, quedó registrado")
    await pulsar("Cambiar respuesta")
    expect(screen.getByRole("button", { name: "Volver" })).toBeTruthy()
  })

  it("«Fue otro día» corrige cuándo pasó; en el futuro no", async () => {
    const s = montar({ objetivo: { actividadId: "a9" } })
    await pulsar("Le interesa")
    await pulsar("Fue otro día")
    escribir("Cuándo fue", "2026-03-10T15:30")
    await pulsar("Listo")
    expect(screen.getByText("Elige un momento que ya pasó.")).toBeTruthy()
    expect(document.activeElement).toBe(screen.getByLabelText("Cuándo fue"))
    escribir("Cuándo fue", "2026-03-06T15:30")
    await pulsar("Listo")
    expect(s.de("PATCH", "/actividades/a9").map((l) => l.cuerpo)).toEqual([
      { reportada_en: new Date("2026-03-06T15:30").toISOString() },
    ])
    expect(onCerrar).toHaveBeenCalledOnce()
  })
})

describe("revisión: otros casos", () => {
  it("tras «Pidió tiempo», responder lo último que faltaba sí ofrece avanzar", async () => {
    montar({
      respuesta: registro({ faltan: [pregunta("plata")] }),
      rutas: { "GET /mi-dia/ventas/o1/avance": () => ({ json: { faltan: [], avance: AVANCE } }) },
    })
    await pulsar("Pidió tiempo")
    await pulsar("Seguir")
    await pulsar("Hasta 500")
    expect(titulo()).toBe("Para pasar a Demo: Aceptó reunirse. ¿Ya pasó?")
  })

  it.each([
    ["ganada, perdida o de otra persona", false],
    ["sin saberlo", undefined],
  ])("no ofrece cerrar una venta %s", async (_, venta_abierta) => {
    montar({ respuesta: registro({ siguiente: null, venta_abierta }) })
    await pulsar("No le interesa")
    expect(titulo()).toBe("Listo, quedó registrado")
    expect(screen.queryByRole("button", { name: "Cerrar la venta" })).toBeNull()
  })

  it.each([
    [false, "Lo que sigue, en la agenda de Luz Prueba:"],
    [true, "Luz Prueba ya tiene:"],
  ])("dice de quién es lo que sigue (ya existía: %s)", async (ya_existia, texto) => {
    montar({ respuesta: registro({ siguiente: { ...SIGUIENTE, ya_existia, responsable: "Luz Prueba" } }) })
    await pulsar("Le interesa")
    expect(screen.getByText(texto)).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/tu agenda|Ya tienes/)
  })

  it("mientras solo espera la lista de ventas, se puede salir", async () => {
    const s = montar({ objetivo: { oportunidadId: undefined }, ventas: null })
    await pulsar("Pidió tiempo")
    expect(screen.getByRole("button", { name: "Un momento…" })).toBeTruthy()
    await pulsar("Cancelar")
    expect(onCerrar).toHaveBeenCalledOnce()
    expect(s.enviados()).toHaveLength(0)
  })
})
