import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { MiDiaPage } from "@/pages/MiDiaPage"
import { useAuthStore } from "@/store/auth-store"
import { elegirContacto, rutaContactos } from "@/test/contactos"
import { LUNES, miDia, registrada, tarea } from "@/test/mi-dia"
import { enEspera, escribir, pulsar, servidor, SUPERVISOR, VENDEDOR } from "@/test/mover"
import type { MiDia, TareaDia } from "@/types/mi-dia"
import type { Perfil } from "@/types/perfil"

const toast = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn() }))
vi.mock("sonner", () => ({ toast }))
vi.mock("@/components/bienvenida/SugerenciasCard", () => ({
  SugerenciasCard: ({ tareas, lectura }: { tareas: { contacto_id: string | null }[]; lectura: number }) => (
    <p data-testid="sugerencias" data-lectura={lectura}>{tareas.map((t) => t.contacto_id).join()}</p>
  ),
}))

type Rutas = Parameters<typeof servidor>[0]
const ANA = { ...VENDEDOR, nombre_completo: "Ana Inventada" } as Perfil
const A_MANANA = "Pasar a mañana"
const SIN_ACTUALIZAR = /^No pudimos actualizar tu día\./

/** `dias`: lo que responde cada `GET /mi-dia`; el último se repite. */
function montar(dias: Partial<MiDia>[], rutas: Rutas = {}, perfilId?: string) {
  let i = 0
  const api = servidor({
    "GET /mi-dia": () => ({ json: miDia(dias[Math.min(i++, dias.length - 1)]) }),
    "GET /inicio": () => ({ json: { dias_ventana: 7, cotizaciones_por_vencer: [] } }),
    ...rutas,
  })
  render(<MemoryRouter><MiDiaPage perfilId={perfilId} /></MemoryRouter>)
  return api
}
const titulo = () => screen.getByRole("heading", { level: 1 }).textContent
const tarjeta = async () => within(await screen.findByRole("region", { name: "Ahora" }))
const enTarjeta = async (nombre: string) => {
  const boton = (await tarjeta()).getByRole("button", { name: nombre })
  await act(async () => void fireEvent.click(boton))
}
const principales = () => document.querySelectorAll('[data-variant="default"]')
const SIN_PERSONA = { persona: null, cliente: null, telefono: null, contacto_id: null, oportunidad_id: null }
const NUEVO: Partial<TareaDia> = { clase: "cliente_nuevo", estado: "espera", tipo: "atender_lead", cuando: "2027-01-04T14:18:00Z" }

beforeEach(() => {
  vi.useFakeTimers({ now: LUNES, toFake: ["Date"] })
  useAuthStore.setState({ perfil: ANA })
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
  vi.clearAllMocks()
})

describe("el saludo", () => {
  it.each([
    ["una", { ahora: tarea(1) }, "Buenos días, Ana. Hoy te toca 1 cosa."],
    ["varias", { ahora: tarea(1), despues: [tarea(2), tarea(3)] }, "Buenos días, Ana. Hoy te tocan 3 cosas."],
    ["ninguna", {}, "Listo por hoy, Ana."],
  ])("con %s", async (_, dia, texto) => {
    montar([dia])
    await waitFor(() => expect(titulo()).toBe(texto))
  })

  it.each([
    ["2027-01-04T18:00:00Z", "Buenas tardes, Ana."],
    ["2027-01-05T01:00:00Z", "Buenas noches, Ana."],
  ])("sigue la hora de la empresa (%s)", async (ahora, texto) => {
    vi.setSystemTime(new Date(ahora))
    montar([{ ahora: tarea(1) }])
    await waitFor(() => expect(titulo()).toContain(texto))
  })

  it("dice el día y lo que ya hizo", async () => {
    montar([{ hechas_hoy: 3 }])
    expect(await screen.findByText("Lunes 4 de enero · Ya hiciste 3")).toBeTruthy()
  })
})

describe("la tarjeta de ahora", () => {
  it("dice a quién, por qué y qué falta, con una sola acción principal", async () => {
    montar([{ ahora: tarea(1, { faltan: ["Presupuesto", "Quién decide"] }), despues: [tarea(2)] }])
    const t = await tarjeta()
    expect(t.getByRole("heading", { level: 2 }).textContent).toBe("Llama a Persona 1")
    expect(t.getByText("Atrasada 2 días")).toBeTruthy()
    expect(t.getByRole("link", { name: "Empresa 1" }).getAttribute("href")).toBe("/pipeline/o1")
    expect(t.getByText("Quedaste en llamar el sábado.")).toBeTruthy()
    expect(t.getByText("Falta: Presupuesto, Quién decide")).toBeTruthy()
    expect(principales()).toHaveLength(1)
    expect(principales()[0].textContent).toBe("Llamar")
  })

  it("tras tocar Llamar, lo principal es «Ya lo hice», en el mismo lugar", async () => {
    montar([{ ahora: tarea(1) }])
    const t = await tarjeta()
    const orden = () => Array.from(document.querySelectorAll('[aria-label="Qué hacer"] > *')).map((e) => e.textContent)
    const antes = orden()
    fireEvent.click(t.getByRole("link", { name: "Llamar a Persona 1" }))
    expect(principales()).toHaveLength(1)
    expect(principales()[0].textContent).toBe("Ya lo hice")
    expect(antes).toEqual(["Llamar", "WhatsApp", "Ya lo hice", "Mañana"])
    expect(orden()).toEqual(antes)
  })

  it.each<[Partial<TareaDia>, string, string]>([
    [{ tipo: "whatsapp" }, "Escríbele a Persona 1", "WhatsApp"],
    [{ tipo: "visita" }, "Visita a Persona 1", "Ya lo hice"],
    [{ tipo: "tarea_interna" }, "Tarea con Persona 1", "Ya lo hice"],
  ])("la acción depende de la tarea", async (extra, nombre, principal) => {
    montar([{ ahora: tarea(1, extra) }])
    expect((await tarjeta()).getByRole("heading", { level: 2 }).textContent).toBe(nombre)
    expect(principales()[0].textContent).toBe(principal)
  })

  it("sin teléfono lleva a donde se escribe", async () => {
    montar([{ ahora: tarea(1, { telefono: null }) }])
    const enlace = (await tarjeta()).getByRole("link", { name: "Agregar teléfono" })
    expect(enlace.getAttribute("href")).toBe("/contactos/c1#telefono")
    expect(screen.queryByText("Llamar")).toBeNull()
    expect(principales()).toHaveLength(1)
  })

  it("sin persona ni cliente dice lo que es la tarea, y no pide un teléfono", async () => {
    const pagar = { ...SIN_PERSONA, tipo: "tarea_interna", por_que: "Pagar la licencia. Quedaste en hacer esto el sábado." } as const
    const sinTexto = { ...SIN_PERSONA, estado: "hoy", por_que: "Así lo agendaste el jueves." } as const
    montar([{ ahora: tarea(1, pagar), despues: [tarea(2, { ...pagar, estado: "hoy", por_que: "Renovar el dominio." }), tarea(3, sinTexto), tarea(4, { ...sinTexto, tipo: "tarea_interna" })] }])
    const t = await tarjeta()
    expect(t.getByRole("heading", { level: 2 }).textContent).toBe("Pagar la licencia")
    expect(t.getByText("Quedaste en hacer esto el sábado.")).toBeTruthy()
    expect(screen.getByText("Renovar el dominio")).toBeTruthy()
    expect(screen.getByText("Llamada sin contacto")).toBeTruthy()
    expect(screen.getByText("Tarea pendiente")).toBeTruthy()
    expect(screen.queryByText("Tarea sin persona")).toBeNull()
    expect(screen.queryByText("Agregar teléfono")).toBeNull()
    expect(principales()[0].textContent).toBe("Ya lo hice")
  })

  it("un cliente nuevo espera respuesta y no se pasa a mañana", async () => {
    montar([{ ahora: tarea(1, NUEVO) }])
    const t = await tarjeta()
    expect(t.getByText("Espera hace 12 min")).toBeTruthy()
    expect(t.getByRole("heading", { level: 2 }).textContent).toBe("Atiende a Persona 1")
    expect(t.queryByRole("button", { name: A_MANANA })).toBeNull()
  })

  it("al volver de llamar no cambia de tarea", async () => {
    const api = montar([{ ahora: tarea(1) }, { ahora: tarea(2) }])
    fireEvent.click((await tarjeta()).getByRole("link", { name: "Llamar a Persona 1" }))
    await act(async () => void document.dispatchEvent(new Event("visibilitychange")))
    expect(api.de("GET", "/mi-dia")).toHaveLength(1)
  })

  it("la misma persona puede salir en dos tareas", async () => {
    const consola = vi.spyOn(console, "error").mockImplementation(() => {})
    const suya = { contacto_id: "c1", persona: "Persona 1" }
    montar([{ ahora: tarea(1), despues: [tarea(2, suya), tarea(3, suya)] }])
    await screen.findByRole("heading", { level: 2, name: "Después" })
    expect(screen.getAllByText("Llama a Persona 1")).toHaveLength(3)
    expect(consola).not.toHaveBeenCalled()
    consola.mockRestore()
  })
})

describe("registrar", () => {
  it("las sugerencias saben qué se ve en el día y se vuelven a leer al registrar", async () => {
    montar([{ ahora: tarea(1), despues: [tarea(2)], manana: [tarea(3, { estado: "manana" })] }, { ahora: tarea(2) }], {
      "POST /mi-dia/registrar": () => ({ json: registrada() }),
    })
    await tarjeta()
    const ideas = () => screen.getByTestId("sugerencias")
    expect(ideas().textContent).toBe("c1,c2,c3")
    const antes = ideas().dataset.lectura
    await enTarjeta("Ya lo hice")
    await pulsar("No contestó")
    await pulsar("Listo")
    await waitFor(() => expect(ideas().dataset.lectura).not.toBe(antes))
  })

  it("en dos toques: quita la tarea, trae la siguiente y el foco va a ella", async () => {
    const api = montar([{ ahora: tarea(1), despues: [tarea(2)] }, { ahora: tarea(2), hechas_hoy: 1 }], {
      "POST /mi-dia/registrar": () => ({ json: registrada() }),
    })
    await enTarjeta("Ya lo hice")
    await pulsar("No contestó")
    expect(api.de("POST", "/mi-dia/registrar")[0].cuerpo).toMatchObject({
      actividad_id: "a1", contacto_id: "c1", oportunidad_id: "o1", tipo: "llamada", resultado: "no_contesto",
    })
    await pulsar("Listo")
    const siguiente = await screen.findByRole("heading", { level: 2, name: "Llama a Persona 2" })
    expect(screen.queryByText("Llama a Persona 1")).toBeNull()
    await waitFor(() => expect(document.activeElement).toBe(siguiente))
    expect(titulo()).toBe("Buenos días, Ana. Hoy te toca 1 cosa.")
  })

  it.each<[string, Partial<TareaDia>, string]>([
    ["interna con una persona", { por_que: "Enviar la cotización. Quedaste en hacer esto el sábado." }, "Ya lo hice"],
    ["interna sin nadie", { ...SIN_PERSONA, por_que: "Pagar la licencia." }, "Ya lo hice"],
    ["sin nadie, de otro tipo", { ...SIN_PERSONA, tipo: "llamada", por_que: "Pedir el local." }, "Ya lo hice"],
  ])("una tarea %s no pregunta cómo te fue", async (_, extra, boton) => {
    const api = montar([{ ahora: tarea(1, { tipo: "tarea_interna", ...extra }) }, {}], {
      "POST /mi-dia/registrar": () => ({ json: registrada() }),
    })
    await enTarjeta(boton)
    const dialogo = within(screen.getByRole("dialog"))
    expect(dialogo.getByRole("heading", { level: 2 }).textContent).toBe(extra.por_que!.split(".")[0])
    await pulsar("Ya quedó")
    expect(api.de("POST", "/mi-dia/registrar")[0].cuerpo).not.toHaveProperty("resultado")
    await pulsar("Listo")
    expect(await screen.findByText("No te queda nada pendiente")).toBeTruthy()
  })

  it("una interna tampoco pregunta si antes tocó Llamar", async () => {
    montar([{ ahora: tarea(1, { tipo: "tarea_interna", por_que: "Enviar la cotización." }) }])
    fireEvent.click((await tarjeta()).getByRole("link", { name: "Llamar a Persona 1" }))
    await enTarjeta("Ya lo hice")
    expect(screen.getByRole("button", { name: "Ya quedó" })).toBeTruthy()
  })

  it("si tocó WhatsApp, queda como WhatsApp", async () => {
    const api = montar([{ ahora: tarea(1) }], { "POST /mi-dia/registrar": () => ({ json: registrada() }) })
    fireEvent.click((await tarjeta()).getByRole("link", { name: "WhatsApp de Persona 1" }))
    await enTarjeta("Ya lo hice")
    await pulsar("Le interesa")
    expect(api.de("POST", "/mi-dia/registrar")[0].cuerpo).toMatchObject({ tipo: "whatsapp" })
  })

  it("si después no se puede volver a leer, igual la quita y lo dice", async () => {
    let veces = 0
    montar([], {
      "GET /mi-dia": () => (veces++ ? { status: 500, json: {} } : { json: miDia({ ahora: tarea(1), despues: [tarea(2)] }) }),
      "POST /mi-dia/registrar": () => ({ json: registrada() }),
    })
    await enTarjeta("Ya lo hice")
    await pulsar("No contestó")
    await pulsar("Listo")
    expect(await screen.findByRole("heading", { level: 2, name: "Llama a Persona 2" })).toBeTruthy()
    expect(screen.getByText(SIN_ACTUALIZAR)).toBeTruthy()
  })

  it("desde «Después» también", async () => {
    const api = montar([{ ahora: tarea(1), despues: [tarea(2)] }], { "POST /mi-dia/registrar": () => ({ json: registrada() }) })
    await screen.findByRole("heading", { level: 2, name: "Después" })
    await pulsar("Ya lo hice: Llama a Persona 2")
    await pulsar("No contestó")
    expect(api.de("POST", "/mi-dia/registrar")[0].cuerpo).toMatchObject({ actividad_id: "a2" })
  })
})

describe("«Mañana»", () => {
  const MARTES = { programada_para: "2027-01-05T15:00:00Z" }

  it("la pasa, dice a qué día y se puede deshacer con su fecha de antes", async () => {
    const api = montar([{ ahora: tarea(1), despues: [tarea(2)] }, { ahora: tarea(2) }, { ahora: tarea(1) }], {
      "POST /mi-dia/actividades/a1/manana": () => ({ json: MARTES }),
    })
    await enTarjeta(A_MANANA)
    expect(await screen.findByText("Llama a Persona 2")).toBeTruthy()
    const [mensaje, opciones] = toast.success.mock.calls[0]
    expect(mensaje).toBe("Pasó al martes.")
    expect(opciones.action.label).toBe("Deshacer")
    expect(opciones.duration).toBeGreaterThanOrEqual(8000)
    await act(async () => opciones.action.onClick())
    expect(api.de("PATCH", "/actividades/a1")[0].cuerpo).toEqual({ programada_para: "2027-01-02T15:00:00Z" })
    expect(await screen.findByText("Llama a Persona 1")).toBeTruthy()
  })

  it("un viernes dice el lunes, en el botón y en la lista", async () => {
    montar([{
      fecha: "2027-01-08", ahora: tarea(1, { cuando: "2027-01-07T15:00:00Z" }),
      manana: [tarea(3, { estado: "manana", cuando: "2027-01-11T15:00:00Z" })],
    }])
    expect((await tarjeta()).getByRole("button", { name: "Pasar al lunes" }).textContent).toBe("Pasar al lunes")
    expect(screen.getByRole("heading", { level: 2, name: "Lunes" })).toBeTruthy()
    expect(screen.queryByText("Mañana")).toBeNull()
  })

  it("un toque doble no mueve dos, ni mientras llega la lista ni justo después", async () => {
    const espera = enEspera()
    let veces = 0
    const api = montar([], {
      "GET /mi-dia": () => (veces++ ? espera.respuesta : { json: miDia({ ahora: tarea(1), despues: [tarea(2)] }) }),
      "POST /mi-dia/actividades/a1/manana": () => ({ json: MARTES }),
      "POST /mi-dia/actividades/a2/manana": () => ({ json: MARTES }),
    })
    const tocar = async (nombre = A_MANANA) => {
      const boton = (await tarjeta()).getByRole("button", { name: nombre })
      // Con el dedo: `fireEvent` a secas cuenta como teclado.
      await act(async () => void fireEvent.click(boton, { detail: 1 }))
    }
    await tarjeta()
    await act(async () => new Promise((listo) => setTimeout(listo, 450)))
    await tocar()
    await tocar("Pasando…")
    await espera.llega({ json: miDia({ ahora: tarea(2) }) })
    await screen.findByText("Llama a Persona 2")
    await tocar()
    expect(api.llamadas.filter((l) => l.ruta.endsWith("/manana"))).toHaveLength(1)
  })

  it("si falla, lo dice ahí y la tarea sigue", async () => {
    montar([{ ahora: tarea(1) }], {
      "POST /mi-dia/actividades/a1/manana": () => ({ status: 422, json: { detail: "Elige qué día y a qué hora." } }),
    })
    await enTarjeta(A_MANANA)
    expect((await tarjeta()).getByRole("alert").textContent).toBe("Elige qué día y a qué hora.")
  })

  describe("a la tercera", () => {
    const rutas: Rutas = {
      "POST /mi-dia/actividades/a1/manana": () => ({ json: MARTES }),
      "DELETE /actividades/a1": () => ({ json: null }),
    }

    it("pregunta antes y la puede pasar", async () => {
      const api = montar([{ ahora: tarea(1, { pospuesta_veces: 2 }) }, {}], rutas)
      await enTarjeta(A_MANANA)
      expect(screen.getByRole("dialog", { name: "¿Todavía vale la pena?" })).toBeTruthy()
      expect(api.de("POST", "/mi-dia/actividades/a1/manana")).toHaveLength(0)
      await pulsar(A_MANANA)
      expect(api.de("POST", "/mi-dia/actividades/a1/manana")).toHaveLength(1)
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    })

    it("un toque doble en «Ya no hace falta» no la borra", async () => {
      const api = montar([{ ahora: tarea(1, { pospuesta_veces: 2 }) }, {}], rutas)
      await enTarjeta(A_MANANA)
      await act(async () => new Promise((listo) => setTimeout(listo, 450)))
      const tocar = (nombre: string) =>
        act(async () => void fireEvent.click(screen.getByRole("button", { name: nombre }), { detail: 1 }))
      await tocar("Ya no hace falta")
      await tocar("Borrar")
      expect(api.de("DELETE", "/actividades/a1")).toHaveLength(0)
    })

    it("o borrarla, con confirmación", async () => {
      const api = montar([{ ahora: tarea(1, { pospuesta_veces: 3 }) }, {}], rutas)
      await enTarjeta(A_MANANA)
      await pulsar("Ya no hace falta")
      expect(api.de("DELETE", "/actividades/a1")).toHaveLength(0)
      await pulsar("Borrar")
      expect(api.de("DELETE", "/actividades/a1")).toHaveLength(1)
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
      expect(await screen.findByText("No te queda nada pendiente")).toBeTruthy()
    })
  })
})

describe("las de antes", () => {
  const abrir = async (rutas: Rutas = {}, antiguas = [tarea(8), tarea(9, { en_calendario: true })]) => {
    const api = montar([{ antiguas: 2 }, { antiguas: 0 }], {
      "GET /mi-dia/antiguas": () => ({ json: antiguas }),
      ...rutas,
    })
    expect(await screen.findByText("Tienes 2 de antes.")).toBeTruthy()
    await pulsar("Repásalas")
    await screen.findByText("1 de 2")
    return api
  }

  it("de una en una: pasarla y borrar la siguiente, que avisa de Google Calendar", async () => {
    const api = await abrir({
      "POST /mi-dia/actividades/a8/manana": () => ({ json: { programada_para: "2027-01-05T15:00:00Z" } }),
      "DELETE /actividades/a9": () => ({ json: null }),
    })
    const dialogo = within(screen.getByRole("dialog"))
    expect(dialogo.getByText("Llama a Persona 8")).toBeTruthy()
    expect(dialogo.queryByText("Llama a Persona 9")).toBeNull()
    await pulsar("Pasar a mañana")
    expect(dialogo.getByText("2 de 2")).toBeTruthy()
    expect(dialogo.getByText("Pasó al martes.")).toBeTruthy()
    await pulsar("Ya no hace falta")
    expect(screen.getByText(/Bórrala también en tu Google Calendar\./)).toBeTruthy()
    expect(api.de("DELETE", "/actividades/a9")).toHaveLength(0)
    await pulsar("Borrar")
    expect(api.de("DELETE", "/actividades/a9")).toHaveLength(1)
    expect(dialogo.getByText("No queda nada de antes")).toBeTruthy()
    await pulsar("Cerrar")
    await waitFor(() => expect(screen.queryByText("Tienes 2 de antes.")).toBeNull())
  })

  it("la que no está en el calendario no lo menciona", async () => {
    await abrir()
    await pulsar("Ya no hace falta")
    expect(screen.queryByText(/Google Calendar/)).toBeNull()
  })

  it("«Ya lo hice» la registra y sigue con la otra", async () => {
    const api = await abrir({ "POST /mi-dia/registrar": () => ({ json: registrada() }) })
    await pulsar("Ya lo hice")
    await pulsar("No contestó")
    await pulsar("Listo")
    expect(api.de("POST", "/mi-dia/registrar")[0].cuerpo).toMatchObject({ actividad_id: "a8" })
    expect(await screen.findByText("Llama a Persona 9")).toBeTruthy()
  })

  it("un cliente nuevo no se pasa de día: ni se borra: se registra o se deja para después", async () => {
    await abrir({}, [tarea(8, NUEVO), tarea(9)])
    expect(screen.queryByRole("button", { name: "Pasar a mañana" })).toBeNull()
    expect(screen.queryByRole("button", { name: "Ya no hace falta" })).toBeNull()
    await pulsar("Dejar para después")
    expect(screen.getByText("Llama a Persona 9")).toBeTruthy()
    expect(screen.getByRole("button", { name: "Pasar a mañana" })).toBeTruthy()
  })

  it("también si el cliente nuevo llega con otro tipo de tarea", async () => {
    await abrir({}, [tarea(8, { ...NUEVO, tipo: "llamada" }), tarea(9)])
    expect(screen.getByText(/^Espera hace/)).toBeTruthy()
    expect(screen.queryByRole("button", { name: "Pasar a mañana" })).toBeNull()
    expect(screen.getByRole("button", { name: "Ya lo hice" })).toBeTruthy()
    expect(screen.getByRole("button", { name: "Dejar para después" })).toBeTruthy()
  })

  it("si ya la completaron en otro lado, sigue con lo que queda", async () => {
    let veces = 0
    await abrir({
      "GET /mi-dia/antiguas": () => ({ json: veces++ ? [tarea(9)] : [tarea(8), tarea(9)] }),
      "POST /mi-dia/actividades/a8/manana": () => ({ status: 409, json: { detail: "Esa actividad ya estaba registrada." } }),
    })
    await pulsar(A_MANANA)
    expect(await screen.findByText("Llama a Persona 9")).toBeTruthy()
    expect(screen.getByRole("status").textContent).toBe("Esa actividad ya estaba registrada.")
  })
})

describe("«Anotar algo que hice»", () => {
  const PEDRO = { id: "c7", nombre_completo: "Pedro Inventado", email_trabajo: null, telefono_movil: null }

  it("con alguien que ya existe sigue directo a cómo le fue", async () => {
    const api = montar([{}], {
      "GET /contactos": rutaContactos([PEDRO]),
      "POST /mi-dia/registrar": () => ({ json: registrada() }),
    })
    await pulsar("Anotar algo que hice")
    await elegirContacto("Pedro Inventado")
    expect(await screen.findByRole("dialog", { name: "¿Cómo te fue con Pedro?" })).toBeTruthy()
    await pulsar("Le interesa")
    expect(api.de("POST", "/mi-dia/registrar")[0].cuerpo).toMatchObject({ contacto_id: "c7" })
  })

  it("ofrece a quienes atendió hace poco, sin repetir", async () => {
    const hecha = (id: string, c: string, contacto_nombre: string, reportada_en: string) =>
      ({ id, contacto_id: c, contacto_nombre, reportada_en })
    montar([{}], {
      "GET /actividades": () => ({
        json: [
          hecha("1", "c1", "Persona 1", "2027-01-02T15:00:00Z"),
          hecha("2", "c2", "Persona 2", "2027-01-03T15:00:00Z"),
          hecha("3", "c1", "Persona 1", "2027-01-01T15:00:00Z"),
        ],
      }),
    })
    await pulsar("Anotar algo que hice")
    const lista = within(await screen.findByRole("list", { name: "Recientes" }))
    expect(lista.getAllByRole("button").map((b) => b.textContent)).toEqual(["Persona 2", "Persona 1"])
    await pulsar("Persona 2")
    expect(await screen.findByRole("dialog", { name: "¿Cómo te fue con Persona?" })).toBeTruthy()
  })

  it("con una persona nueva la crea ahí, una sola vez", async () => {
    const espera = enEspera()
    const api = montar([{}], { "POST /contactos": () => espera.respuesta })
    await pulsar("Anotar algo que hice")
    await pulsar("Es alguien nuevo")
    await pulsar("Seguir")
    expect(screen.getByRole("alert").textContent).toBe("Escribe su nombre.")
    escribir("Nombre", "Marta Nueva")
    escribir(/^Teléfono/, "0987654321")
    await pulsar("Seguir")
    await pulsar("Guardando…")
    await espera.llega({ status: 201, json: { id: "c5", nombre_completo: "Marta Nueva" } })
    expect(api.de("POST", "/contactos")).toHaveLength(1)
    expect(api.de("POST", "/contactos")[0].cuerpo).toMatchObject({ nombre_completo: "Marta Nueva", telefono_movil: "0987654321" })
    expect(await screen.findByRole("dialog", { name: "¿Cómo te fue con Marta?" })).toBeTruthy()
  })

  it("está mientras carga", async () => {
    montar([], { "GET /mi-dia": () => enEspera().respuesta })
    await pulsar("Anotar algo que hice")
    expect(screen.getByRole("dialog", { name: "¿Con quién fue?" })).toBeTruthy()
  })
})

it("si no carga, lo dice, deja anotar y se puede intentar de nuevo", async () => {
  let caida = true
  montar([], { "GET /mi-dia": () => (caida ? { status: 500, json: {} } : { json: miDia({ ahora: tarea(1) }) }) })
  expect(await screen.findByText("No pudimos cargar tu día")).toBeTruthy()
  expect(titulo()).toBe("Buenos días, Ana.")
  expect(screen.getByRole("button", { name: "Anotar algo que hice" })).toBeTruthy()
  caida = false
  await pulsar("Intentar de nuevo")
  expect(await screen.findByText("Llama a Persona 1")).toBeTruthy()
  expect(screen.queryByText("No pudimos cargar tu día")).toBeNull()
  expect(document.activeElement).not.toBe(document.body)
})

it("sin pendientes propone la venta sin próximo paso", async () => {
  montar([{
    propuesta: tarea(4, { clase: "sin_proximo_paso", estado: "sugerida", actividad_id: null, persona: "Pablo Cruz", cliente: "Grupo Lema" }),
  }])
  expect(await screen.findByText("¿Tienes un rato? Pablo Cruz, de Grupo Lema, no tiene próximo paso.")).toBeTruthy()
  expect(screen.getByRole("link", { name: "Ver a Pablo" }).getAttribute("href")).toBe("/pipeline/o4")
})

describe("la meta y la semana", () => {
  it("salen solo si hay datos", async () => {
    montar([{}])
    await screen.findByText("No te queda nada pendiente")
    expect(screen.queryByText(/^Tu meta/)).toBeNull()
    expect(screen.queryByText("Tu semana")).toBeNull()
  })

  it("dicen cuánto va", async () => {
    montar([{
      meta: { meta: 8000, cerrado: 4200, fecha_inicio: "2027-01-01", fecha_fin: "2027-01-31" },
      semana: [{ codigo: "x", nombre: "Reunión", tono: "media", entradas: 2, meta: 5 }],
    }])
    expect(await screen.findByRole("progressbar", { name: "Tu meta de enero" })).toBeTruthy()
    expect(screen.getByText(/^\$4\.200.* de \$8\.000/)).toBeTruthy()
    expect(screen.getByRole("progressbar", { name: "Reunión" })).toBeTruthy()
    expect(screen.getByText("2 de 5")).toBeTruthy()
  })
})

describe("el día de otra persona", () => {
  it("se ve y no se toca", async () => {
    useAuthStore.setState({ perfil: SUPERVISOR })
    const api = montar(
      [{ perfil_id: "p2", nombre: "Carla Inventada", propio: false, ahora: tarea(1), despues: [tarea(2)], manana: [tarea(3)], antiguas: 4, hechas_hoy: 2 }],
      {},
      "p2",
    )
    await waitFor(() => expect(titulo()).toBe("El día de Carla Inventada"))
    expect(screen.getByText("Lunes 4 de enero · Le faltan 2 · Ya hizo 2")).toBeTruthy()
    expect(screen.getByText("Llama a Persona 1")).toBeTruthy()
    expect(screen.getByText("Tiene 4 de antes.")).toBeTruthy()
    expect(screen.queryAllByRole("button")).toHaveLength(0)
    expect(screen.queryByText("Llamar")).toBeNull()
    expect(screen.queryByTestId("sugerencias")).toBeNull()
    expect(screen.queryByRole("link", { name: "Ver cómo va tu equipo" })).toBeNull()
    expect(api.llamadas.map((l) => `${l.metodo} ${l.ruta}`)).toEqual(["GET /mi-dia"])
  })

  const sugerida = (i: number) => tarea(i, { clase: "sin_proximo_paso", estado: "sugerida", actividad_id: null })
  it.each<[string, Partial<MiDia>, string]>([
    [
      "aparte de lo agendado",
      { ahora: tarea(1), despues: [tarea(2), sugerida(3), sugerida(4), sugerida(5)], hechas_hoy: 3 },
      "Lunes 4 de enero · Le faltan 2 · 3 sugerencias · Ya hizo 3",
    ],
    ["solas", { ahora: sugerida(3) }, "Lunes 4 de enero · 1 sugerencia"],
  ])("las sugerencias se cuentan %s", async (_, dia, texto) => {
    useAuthStore.setState({ perfil: SUPERVISOR })
    montar([{ perfil_id: "p2", nombre: "Carla Inventada", propio: false, ...dia }], {}, "p2")
    expect(await screen.findByText(texto)).toBeTruthy()
  })

  it("con el propio id es la pantalla de siempre", async () => {
    montar([{ ahora: tarea(1) }], {}, "p1")
    expect(await screen.findByRole("button", { name: "Ya lo hice" })).toBeTruthy()
  })
})

it.each([
  ["supervisión", SUPERVISOR, "/equipo-hoy"],
  ["administración", { ...VENDEDOR, equipo: "administrativo", rol_ventas: null } as Perfil, "/equipo-hoy"],
  ["un vendedor", VENDEDOR, undefined],
])("el camino a «Equipo hoy», para %s", async (_, perfil, destino) => {
  useAuthStore.setState({ perfil })
  montar([{ ahora: tarea(1) }])
  await tarjeta()
  expect(screen.queryByRole("link", { name: "Ver cómo va tu equipo" })?.getAttribute("href")).toBe(destino)
  expect(principales()).toHaveLength(1)
})

const volver = () => act(async () => void document.dispatchEvent(new Event("visibilitychange")))
const llamarA = async (persona: string) => fireEvent.click(await screen.findByRole("link", { name: `Llamar a ${persona}` }))

describe("al volver a la pestaña", () => {
  it("después de llamar y al día siguiente, sí se actualiza", async () => {
    const api = montar([{ ahora: tarea(1) }, { fecha: "2027-01-05", ahora: tarea(2) }])
    await llamarA("Persona 1")
    vi.setSystemTime(new Date("2027-01-05T14:30:00Z"))
    await volver()
    expect(api.de("GET", "/mi-dia")).toHaveLength(2)
    expect(await screen.findByText("Llama a Persona 2")).toBeTruthy()
  })

  it("si la que se llamó ya no está para anotar, se actualiza", async () => {
    const api = montar([{ ahora: tarea(1) }, { ahora: tarea(2) }], {
      "POST /mi-dia/actividades/a1/manana": () => ({ json: { programada_para: "2027-01-05T15:00:00Z" } }),
    })
    await llamarA("Persona 1")
    await enTarjeta(A_MANANA)
    await screen.findByText("Llama a Persona 2")
    await volver()
    expect(api.de("GET", "/mi-dia")).toHaveLength(3)
  })

  it("si se llamó a alguien de mañana, también", async () => {
    const api = montar([{ ahora: tarea(1), manana: [tarea(3, { estado: "manana", cuando: "2027-01-05T15:00:00Z" })] }])
    await llamarA("Persona 3")
    await volver()
    expect(api.de("GET", "/mi-dia")).toHaveLength(2)
  })
})

describe("mientras está abierta", () => {
  beforeEach(() => void vi.useFakeTimers({ now: LUNES, toFake: ["Date", "setInterval", "clearInterval"] }))
  const minuto = () => act(async () => void (await vi.advanceTimersByTimeAsync(61_000)))

  it("un cliente nuevo aparece solo, sin cambiar la tarjeta ni mover el foco", async () => {
    const nueva = { ahora: tarea(5, NUEVO), despues: [tarea(1), tarea(2)] }
    const api = montar([{ ahora: tarea(1), despues: [tarea(2)] }, nueva])
    const boton = (await tarjeta()).getByRole("button", { name: "Ya lo hice" })
    boton.focus()
    await minuto()
    expect(api.de("GET", "/mi-dia")).toHaveLength(2)
    expect(await screen.findByRole("button", { name: "Ya lo hice: Atiende a Persona 5" })).toBeTruthy()
    expect((await tarjeta()).getByText("Llama a Persona 1")).toBeTruthy()
    expect(document.activeElement).toBe(boton)
    expect(titulo()).toContain("3 cosas")
    expect(api.de("GET", "/inicio")).toHaveLength(1)
    await volver()
    expect(await (await tarjeta()).findByText("Atiende a Persona 5")).toBeTruthy()
  })

  it("no lee con algo abierto, tras llamar ni mientras se escribe", async () => {
    const api = montar([{ ahora: tarea(1, { pospuesta_veces: 2 }) }])
    await enTarjeta(A_MANANA)
    await minuto()
    await pulsar("Cancelar")
    await pulsar("Anotar algo que hice")
    await minuto()
    await pulsar("Cancelar")
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    const campo = document.body.appendChild(document.createElement("textarea"))
    campo.focus()
    await minuto()
    campo.remove()
    expect(api.de("GET", "/mi-dia")).toHaveLength(1)
    await llamarA("Persona 1")
    await minuto()
    expect(api.de("GET", "/mi-dia")).toHaveLength(1)
  })

  it("lo que llega cuando ya se abrió algo no cambia la pantalla", async () => {
    const espera = enEspera()
    let veces = 0
    montar([], { "GET /mi-dia": () => (veces++ ? espera.respuesta : { json: miDia({ ahora: tarea(1) }) }) })
    await tarjeta()
    await minuto()
    await pulsar("Anotar algo que hice")
    await espera.llega({ json: miDia({ ahora: tarea(1), despues: [tarea(2)] }) })
    expect(screen.queryByText("Llama a Persona 2")).toBeNull()
  })

  it("si la tarea de la tarjeta ya no está, pasa a la siguiente y no la cuenta", async () => {
    montar([{ ahora: tarea(1), despues: [tarea(2)] }, { ahora: tarea(2) }])
    ;(await tarjeta()).getByRole("button", { name: "Ya lo hice" }).focus()
    await minuto()
    const siguiente = await (await tarjeta()).findByText("Llama a Persona 2")
    expect(screen.queryByText("Llama a Persona 1")).toBeNull()
    expect(titulo()).toContain("1 cosa.")
    expect(document.activeElement).toBe(siguiente)
  })

  it("al cambiar el día, manda el orden del día nuevo", async () => {
    montar([{ ahora: tarea(1) }, { fecha: "2027-01-05", ahora: tarea(5), despues: [tarea(1)] }])
    await tarjeta()
    await minuto()
    expect(await (await tarjeta()).findByText("Llama a Persona 5")).toBeTruthy()
  })

  it("con una lectura en curso no pide otra ni la descarta, hasta los dos minutos", async () => {
    const lenta = enEspera()
    let veces = 0
    const api = montar([], {
      "GET /mi-dia": () => (veces++ === 1 ? lenta.respuesta : { json: miDia({ ahora: tarea(1) }) }),
    })
    await tarjeta()
    await volver()
    await minuto()
    expect(api.de("GET", "/mi-dia")).toHaveLength(2)
    await lenta.llega({ json: miDia({ ahora: tarea(2) }) })
    expect(await screen.findByText("Llama a Persona 2")).toBeTruthy()
  })

  it("una lectura que no responde no frena las demás para siempre", async () => {
    let veces = 0
    const api = montar([], {
      "GET /mi-dia": () => (veces++ === 1 ? enEspera().respuesta : { json: miDia({ ahora: tarea(1) }) }),
    })
    await tarjeta()
    await minuto()
    await minuto()
    expect(api.de("GET", "/mi-dia")).toHaveLength(2)
    await minuto()
    await minuto()
    expect(api.de("GET", "/mi-dia").length).toBeGreaterThanOrEqual(3)
  })

  it("con la pestaña escondida no lee", async () => {
    const api = montar([{ ahora: tarea(1) }])
    await tarjeta()
    const visible = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden")
    await minuto()
    visible.mockRestore()
    expect(api.de("GET", "/mi-dia")).toHaveLength(1)
  })
})

it("si no se puede actualizar lo dice arriba de la tarjeta, sin quitarla, y se puede intentar de nuevo", async () => {
  let veces = 0
  montar([], {
    "GET /mi-dia": () => (veces++ === 1 ? { status: 500, json: {} } : { json: miDia({ ahora: tarea(veces > 2 ? 2 : 1) }) }),
  })
  await tarjeta()
  await volver()
  const aviso = await screen.findByText(SIN_ACTUALIZAR)
  const region = screen.getByRole("region", { name: "Ahora" })
  expect(aviso.compareDocumentPosition(region) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  expect(screen.getByText("Llama a Persona 1")).toBeTruthy()
  await pulsar("Intentar de nuevo")
  const siguiente = await screen.findByText("Llama a Persona 2")
  expect(screen.queryByText(SIN_ACTUALIZAR)).toBeNull()
  await waitFor(() => expect(document.activeElement).toBe(siguiente))
})

it.each([
  [409, "Esa actividad ya estaba registrada."],
  [403, "Esa actividad es de otra persona."],
])("si ya la completaron o se la pasaron a alguien (%s), lo dice y se actualiza", async (status, detail) => {
  montar([{ ahora: tarea(1) }, { ahora: tarea(2) }], {
    "POST /mi-dia/actividades/a1/manana": () => ({ status, json: { detail } }),
  })
  await enTarjeta(A_MANANA)
  expect(await screen.findByText("Llama a Persona 2")).toBeTruthy()
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith(detail))
})

it("un viernes, lo del sábado dice que es el sábado", async () => {
  const otra = (i: number, cuando: string) => tarea(i, { estado: "manana", tipo: "visita", cuando })
  montar([{ fecha: "2027-01-08", manana: [otra(3, "2027-01-09T15:00:00Z"), otra(4, "2027-01-11T15:00:00Z")] }])
  expect(await screen.findByText("Sábado, 10:00")).toBeTruthy()
  expect(screen.getByText("10:00")).toBeTruthy()
})

it("con solo antiguas, lo principal es repasarlas", async () => {
  montar([{ antiguas: 3, propuesta: tarea(4, { clase: "sin_proximo_paso" }) }])
  const t = await tarjeta()
  expect(t.getByRole("heading", { level: 2 }).textContent).toBe("Nada más para hoy")
  expect(t.getByText("Tienes 3 de antes.")).toBeTruthy()
  expect(Array.from(principales()).map((e) => e.textContent)).toEqual(["Repásalas"])
  expect(screen.queryByText("No te queda nada pendiente")).toBeNull()
  expect(screen.getAllByText(/de antes/)).toHaveLength(1)
})

it("en «Después», una tarea interna o sin persona dice qué es", async () => {
  montar([{
    ahora: tarea(1),
    despues: [
      tarea(2, { ...SIN_PERSONA, por_que: "Enviar el contrato firmado." }),
      tarea(3, { tipo: "tarea_interna", por_que: "Preparar la propuesta." }),
      tarea(4, { por_que: "Quedaste en llamar hoy." }),
    ],
  }])
  expect(await screen.findByText("Enviar el contrato firmado")).toBeTruthy()
  expect(screen.getByText("Preparar la propuesta.")).toBeTruthy()
  expect(screen.queryByText("Quedaste en llamar hoy.")).toBeNull()
})

it("abajo siguen las cotizaciones por vencer y las sugerencias; lo atrasado no se repite", async () => {
  const vencida = { id: "a7", tipo: "llamada", contacto_id: "c7", contacto_nombre: "Vieja 7", oportunidad_id: null, programada_para: "2026-12-01T15:00:00Z" }
  montar([{ ahora: tarea(1) }], {
    "GET /inicio": () => ({
      json: { dias_ventana: 7, cotizaciones_por_vencer: [{}, {}], actividades_vencidas: { total: 1, filas: [vencida] } },
    }),
  })
  expect((await screen.findByRole("link", { name: /2 cotizaciones por vencer/ })).getAttribute("href")).toBe("/cotizaciones")
  expect(screen.queryByText("Te quedó pendiente")).toBeNull()
  expect(screen.queryByText("Vieja 7")).toBeNull()
  expect(screen.getByTestId("sugerencias")).toBeTruthy()
})
