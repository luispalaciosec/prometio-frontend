import { beforeEach, describe, expect, it, vi } from "vitest"

import {
  claveNombre,
  filaDePropuesta,
  filaVacia,
  guardarServicioNuevo,
  problemasDeFila,
  type FilaServicio,
} from "@/lib/guardar-servicio-nuevo"
import { ApiError } from "@/lib/api-client"
import type { CategoriaServicio } from "@/types/categoria-servicio"

const apiFetch = vi.hoisted(() => vi.fn())
// Entero y no sobre el original: este carga la sesión, que llega a config-api antes de que el doble esté listo.
vi.mock("@/lib/api-client", () => ({
  apiFetch,
  ApiError: class extends Error {
    status: number
    constructor(status: number, message: string) {
      super(message)
      this.status = status
    }
  },
}))

type Cuerpo = Record<string, unknown>
const cuerpos = (metodo: string, ruta: string): Cuerpo[] =>
  apiFetch.mock.calls
    .filter(([path, init]) => path === ruta && (init as RequestInit | undefined)?.method === metodo)
    .map(([, init]) => JSON.parse(String((init as RequestInit).body)) as Cuerpo)

const fila = (cambios: Partial<FilaServicio> = {}): FilaServicio => ({
  ...filaVacia("fee_fijo"),
  nombre: "Cocina a medida",
  ...cambios,
})
const categoria = (id: string, nombre: string): CategoriaServicio =>
  ({ id, organizacion_id: "org-1", nombre, pilar: null })

let fallaAlActivar: number
let enServidor: CategoriaServicio[]

beforeEach(() => {
  fallaAlActivar = 0
  enServidor = []
  apiFetch.mockReset()
  apiFetch.mockImplementation(async (path: string, init?: RequestInit) => {
    const cuerpo = init?.body ? (JSON.parse(String(init.body)) as Cuerpo) : {}
    if (path === "/config/categorias-servicio") {
      return init?.method === "POST" ? categoria("cat-nueva", String(cuerpo.nombre)) : enServidor
    }
    if (path === "/servicios") return { id: "s1", ...cuerpo, estado: "borrador" }
    if (cuerpo.estado === "activo" && fallaAlActivar-- > 0) throw new ApiError(503, "No se pudo activar.")
    return { id: "s1", ...cuerpo }
  })
})

describe("guardarServicioNuevo", () => {
  it("crea la categoría y el servicio, y lo activa", async () => {
    const contexto = { categorias: [] as CategoriaServicio[], conPilares: false }
    const guardado = await guardarServicioNuevo(
      fila({ nombre: "  Cocina a medida ", categoria: " Cocinas ", precio: "1500,50", descripcion: " Con montaje. " }),
      contexto,
    )
    expect(guardado).toMatchObject({ id: "s1", estado: "activo" })
    expect(cuerpos("POST", "/config/categorias-servicio")).toEqual([{ nombre: "Cocinas" }])
    expect(cuerpos("POST", "/servicios")).toEqual([
      expect.objectContaining({
        nombre: "Cocina a medida",
        descripcion: "Con montaje.",
        categoria_id: "cat-nueva",
        modelo_cobro: "fee_fijo",
        precio_base_cliente: 1500.5,
        // Sin márgenes propios: hereda los que se elijan en «Tus precios».
        margen_default_pct: null,
        comision_sugerida_min_pct: null,
      }),
    ])
    expect(cuerpos("POST", "/servicios")[0]).not.toHaveProperty("pilar")
    expect(cuerpos("PATCH", "/servicios/s1")).toEqual([{ estado: "activo" }])
  })

  it("usa la categoría que ya existe aunque se escriba distinto", async () => {
    await guardarServicioNuevo(fila({ categoria: "diseno  GRAFICO" }), {
      categorias: [categoria("c1", "Diseño gráfico")],
      conPilares: false,
    })
    expect(cuerpos("POST", "/config/categorias-servicio")).toEqual([])
    expect(cuerpos("POST", "/servicios")[0].categoria_id).toBe("c1")
  })

  it("si falla al activar, el reintento no lo crea de nuevo y lleva lo que se corrigió", async () => {
    fallaAlActivar = 1
    const contexto = { categorias: [] as CategoriaServicio[], conPilares: false }
    const f = fila({ categoria: "Cocinas" })
    await expect(guardarServicioNuevo(f, contexto)).rejects.toThrow("No se pudo activar.")
    expect(f.creado).toMatchObject({ id: "s1", estado: "borrador" })
    await guardarServicioNuevo({ ...f, precio: "200" }, contexto)
    expect(cuerpos("POST", "/servicios")).toHaveLength(1)
    expect(cuerpos("POST", "/config/categorias-servicio")).toHaveLength(1)
    const parches = cuerpos("PATCH", "/servicios/s1")
    expect(parches).toHaveLength(3)
    expect(parches[1].precio_base_cliente).toBe(200)
    expect(parches[2]).toEqual({ estado: "activo" })
  })

  it("si otra persona creó la categoría mientras tanto, usa esa", async () => {
    const normal = apiFetch.getMockImplementation()!
    enServidor = [categoria("c9", "Cocinas")]
    apiFetch.mockImplementation((path: string, init?: RequestInit) =>
      path === "/config/categorias-servicio" && init?.method === "POST"
        ? Promise.reject(new ApiError(409, "Ya existe una categoría con ese nombre."))
        : normal(path, init),
    )
    await guardarServicioNuevo(fila({ categoria: "Cocinas" }), { categorias: [], conPilares: false })
    expect(cuerpos("POST", "/servicios")[0].categoria_id).toBe("c9")
  })

  it("con pilares, la categoría nueva y el servicio llevan el elegido", async () => {
    await guardarServicioNuevo(fila({ categoria: "Cocinas", pilar: "obra" }), { categorias: [], conPilares: true })
    expect(cuerpos("POST", "/config/categorias-servicio")).toEqual([{ nombre: "Cocinas", pilar: "obra" }])
    expect(cuerpos("POST", "/servicios")[0].pilar).toBe("obra")
  })

  it("por unidad manda las dos palabras; al pasar a otra forma de cobro no las manda", async () => {
    const unidad = { unidad: " silla ", unidad_plural: "sillas", precio: "40" }
    await guardarServicioNuevo(fila({ ...unidad, modelo_cobro: "por_unidad" }), { categorias: [], conPilares: false })
    await guardarServicioNuevo(fila({ ...unidad, modelo_cobro: "por_hora" }), { categorias: [], conPilares: false })
    const [porUnidad, porHora] = cuerpos("POST", "/servicios")
    expect(porUnidad).toMatchObject({ unidad: "silla", unidad_plural: "sillas", precio_base_cliente: 40 })
    expect(porHora).not.toHaveProperty("unidad")
  })
})

describe("problemasDeFila", () => {
  const opciones = { nombresUsados: [claveNombre("Asesoría")], exigePilar: false }

  it("solo el nombre es obligatorio", () => {
    expect(problemasDeFila(fila(), opciones)).toEqual({})
    expect(problemasDeFila(fila({ nombre: " " }), opciones)).toEqual({ nombre: "Escribe el nombre del servicio." })
  })

  it("no deja repetir un servicio que ya existe", () => {
    expect(problemasDeFila(fila({ nombre: "ASESORIA" }), opciones).nombre).toMatch(/Ya tienes un servicio/)
  })

  it("por unidad pide unidad, plural y precio", () => {
    expect(Object.keys(problemasDeFila(fila({ modelo_cobro: "por_unidad" }), opciones))).toEqual([
      "unidad", "unidad_plural", "precio",
    ])
  })

  it("recurrente admite las dos palabras o ninguna", () => {
    const f = fila({ modelo_cobro: "fee_recurrente" })
    expect(problemasDeFila(f, opciones)).toEqual({})
    expect(Object.keys(problemasDeFila({ ...f, unidad: "sede" }, opciones))).toEqual(["unidad_plural"])
  })

  it.each(["abc", "1.500", "-5"])("no acepta el precio «%s»", (precio) => {
    expect(problemasDeFila(fila({ precio }), opciones).precio).toBeTruthy()
  })

  it("exige pilar si hay alguno que elegir", () => {
    expect(problemasDeFila(fila(), { ...opciones, exigePilar: true })).toEqual({ pilar: "Elige un pilar." })
  })
})

it("la propuesta llega a la fila con su forma de cobro y sin precio ni pilar", () => {
  expect(
    filaDePropuesta({
      nombre: "Soporte", descripcion: null, categoria: "Servicios", modelo_cobro: "por_unidad",
      unidad: "visita", unidad_plural: "visitas",
    }),
  ).toMatchObject({
    nombre: "Soporte", descripcion: "", categoria: "Servicios", modelo_cobro: "por_unidad", unidad: "visita",
    unidad_plural: "visitas", precio: "", pilar: "",
  })
})
