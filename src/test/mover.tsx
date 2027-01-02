import { act, fireEvent, render, screen } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { vi } from "vitest"

import { MoverAMenu } from "@/components/pipeline/MoverAMenu"
import { useMoverOportunidad } from "@/hooks/use-mover-oportunidad"
import type { CategoriaServicio } from "@/types/categoria-servicio"
import type { CausaPerdida } from "@/types/causa-perdida"
import type { EtapaPipeline } from "@/types/etapa-pipeline"
import type { OportunidadKanban } from "@/types/oportunidad"
import type { Perfil } from "@/types/perfil"
import type { Faltante } from "@/types/requisitos"
import type { Servicio } from "@/types/servicio"

type Respuesta = { status?: number; json: unknown }
type Llamada = { metodo: string; ruta: string; cuerpo: Record<string, unknown> | null }

type Ruta = (cuerpo: Llamada["cuerpo"], busqueda: URLSearchParams) => Respuesta | Promise<Respuesta>

/** `fetch` de mentira: `rutas["PATCH /oportunidades/o1"]` da la respuesta; lo que no está responde `[]`. */
export function servidor(rutas: Record<string, Ruta>) {
  const llamadas: Llamada[] = []
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit = {}) => {
      const { pathname, searchParams } = new URL(url, "http://x")
      const ruta = pathname.replace("/api-backend", "")
      const metodo = init.method ?? "GET"
      const cuerpo = init.body ? JSON.parse(String(init.body)) : null
      llamadas.push({ metodo, ruta, cuerpo })
      const { status = 200, json } = (await rutas[`${metodo} ${ruta}`]?.(cuerpo, searchParams)) ?? { json: [] }
      return new Response(JSON.stringify(json), { status })
    }),
  )
  return {
    llamadas,
    de: (metodo: string, ruta: string) => llamadas.filter((l) => l.metodo === metodo && l.ruta === ruta),
  }
}

export const etapa = (codigo: string, nombre: string, orden: number) =>
  ({ id: codigo, codigo, nombre, orden }) as EtapaPipeline

export const ETAPAS = [
  etapa("inicio", "Inicio", 1),
  etapa("demo", "Demo", 2),
  etapa("cierre_ganado", "Cliente", 90),
  etapa("cierre_perdido", "Descartada", 91),
]

export const OPORTUNIDAD = {
  id: "o1",
  nombre: "Venta de prueba",
  contacto_id: "c1",
  contacto_nombre: "Contacto de prueba",
  empresa_id: "e1",
  ejecutivo_id: "p1",
  etapa: "inicio",
  valor_referencial: null,
  valor_cotizado: null,
  servicios_ids: [],
  propiedades_custom: {},
  lead_score: 0,
  activo: true,
  fecha_ultima_actividad: null,
  created_at: "2026-01-01T00:00:00Z",
  contacto: { id: "c1", nombre_completo: "Contacto de prueba" },
  empresa: { id: "e1", nombre: "Empresa de prueba" },
  ejecutivo: { id: "p1", nombre_completo: "Persona de prueba" },
} as unknown as OportunidadKanban

export const VENDEDOR = {
  id: "p1",
  organizacion_id: "o",
  nombre_completo: "Persona de prueba",
  equipo: "ventas",
  rol_ventas: "vendedor",
  activo: true,
} as Perfil
export const SUPERVISOR = { ...VENDEDOR, rol_ventas: "supervisor" } as Perfil

export const falta = (clave: string, etiqueta: string, extra: Partial<Faltante> = {}): Faltante => ({
  clave,
  etiqueta,
  nivel: "avisa",
  tipo: clave.startsWith("campo:") ? "campo" : "dato",
  etapa: "inicio",
  hechos: null,
  minimo: null,
  ...extra,
})

// jsdom no lo tiene.
Element.prototype.scrollIntoView ??= () => {}

/** Uno se cobra cada mes; el otro, una vez. */
export const SERVICIOS = [
  { id: "s1", nombre: "Soporte", modelo_cobro: "fee_recurrente", estado: "activo" },
  { id: "s2", nombre: "Logotipo", modelo_cobro: "fee_fijo", estado: "activo" },
] as Servicio[]

/** Cotización aprobada con una línea de cada servicio. */
export const COTIZACION_GANADA = {
  id: "q1",
  numero: "COT-1",
  oportunidad_id: "o1",
  estado: "aprobada",
  created_at: "2026-02-01T00:00:00Z",
  subtotal_cotizacion: 1801,
  total_cotizacion: 2071.15,
  lineas: [
    { id: "l1", servicio_id: "s1", descripcion: "Soporte de prueba", cantidad: 2, subtotal_con_comision: 150.5, total_linea: 173.08 },
    { id: "l2", servicio_id: "s2", descripcion: "Logotipo nuevo", cantidad: 1, subtotal_con_comision: 1500, total_linea: 1725 },
  ],
}

export const requisitos = (faltantes: Faltante[], puede_exceptuar = false) => () => ({
  json: {
    nivel: faltantes.some((f) => f.nivel === "bloquea") ? "bloquea" : faltantes.length ? "avisa" : "no",
    puede_exceptuar,
    faltantes,
  },
})

export const movida = (cuerpo: Llamada["cuerpo"]) => ({ json: { ...OPORTUNIDAD, etapa: cuerpo?.etapa } })

export const onMovida = vi.fn(async () => {})
export const onRecargar = vi.fn(async () => {})

/** Una respuesta del servidor que llega cuando la prueba quiere. */
export function enEspera() {
  let llegar!: (respuesta: Respuesta) => void
  const respuesta = new Promise<Respuesta>((resolve) => (llegar = resolve))
  return { respuesta, llega: (r: Respuesta) => act(async () => llegar(r)) }
}

export const OTRA = { ...OPORTUNIDAD, id: "o2", nombre: "Otra venta", contacto_id: "c2" } as OportunidadKanban

export function montarMover({
  oportunidad = OPORTUNIDAD,
  otras = [] as OportunidadKanban[],
  perfil = VENDEDOR,
  ruta = "/",
  enTablero = false,
} = {}) {
  function Arnes() {
    const { mover, dialogos, enCurso } = useMoverOportunidad({
      perfil,
      etapas: ETAPAS,
      causas: [
        { id: "k1", nombre: "Sin respuesta" },
        { id: "k2", nombre: "Otro perfil" },
      ] as CausaPerdida[],
      categorias: [{ id: "cat1", nombre: "Categoría de prueba" }] as CategoriaServicio[],
      servicios: SERVICIOS,
      onMovida,
      onRecargar,
      enTablero,
    })
    return (
      <>
        {[oportunidad, ...otras].map((row, i) => (
          <MoverAMenu
            key={row.id}
            id={row.id}
            etapaActual={row.etapa}
            etapas={ETAPAS}
            ocupada={row.id in enCurso}
            onMover={(destino) => mover(row, destino, true)}
            trigger={<button type="button">{i ? `Mover ${row.nombre}` : "Mover"}</button>}
          />
        ))}
        {dialogos}
      </>
    )
  }
  return render(
    <MemoryRouter initialEntries={[ruta]}>
      <Arnes />
    </MemoryRouter>,
  )
}

/** Por teclado, como lo haría una persona sin ratón. */
export async function elegirEtapa(nombre: string, disparador = "Mover") {
  const boton = screen.getByRole("button", { name: disparador })
  boton.focus()
  fireEvent.keyDown(boton, { key: "Enter" })
  const item = await screen.findByRole("menuitemradio", { name: nombre })
  await act(async () => void fireEvent.keyDown(item, { key: "Enter" }))
  // Al cerrarse, el menú devuelve el foco un instante después: abrir otro antes lo cerraría.
  await act(async () => new Promise((resolve) => setTimeout(resolve)))
}

/** Radix Select en jsdom: se abre y se elige con el teclado. */
export async function elegirOpcion(campo: string, opcion: string) {
  fireEvent.keyDown(screen.getByRole("combobox", { name: campo }), { key: "Enter" })
  const item = await screen.findByRole("option", { name: opcion })
  await act(async () => void fireEvent.keyDown(item, { key: "Enter" }))
}

export const pulsar = (nombre: string) =>
  act(async () => void fireEvent.click(screen.getByRole("button", { name: nombre })))
export const escribir = (campo: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(campo), { target: { value } })
