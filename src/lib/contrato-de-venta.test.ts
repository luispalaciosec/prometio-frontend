import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { lineasDeVenta } from "@/lib/contrato-de-venta"
import { COTIZACION_GANADA, OPORTUNIDAD, servidor, SERVICIOS } from "@/test/mover"
import { sinRegional } from "@/test/regional"
import type { Servicio } from "@/types/servicio"

beforeEach(() => sinRegional())
afterEach(() => vi.unstubAllGlobals())

async function linea({ ciclo, ...extra }: { ciclo?: string; cantidad?: number; unidad?: string; unidad_plural?: string }) {
  const [base] = COTIZACION_GANADA.lineas
  servidor({ "GET /cotizaciones": () => ({ json: [{ ...COTIZACION_GANADA, lineas: [{ ...base, ...extra }] }] }) })
  const servicio = {
    ...SERVICIOS[0],
    config_fee: ciclo === undefined ? null : { monto: 1, duracion_minima: 1, ciclo_renovacion: ciclo },
  } as Servicio
  return (await lineasDeVenta(OPORTUNIDAD, [servicio])).lineas[0]
}

it.each([undefined, "", "Mensual", "Cada mes", "1 mes", "MENSUAL, 1 mes", "Pagos mensuales"])(
  "con el ciclo «%s» el monto es el total de la línea",
  async (ciclo) => {
    expect(await linea({ ciclo })).toMatchObject({
      monto: "301",
      origen: "2 × $150,50 en COT-1. Revisa que sea lo que se cobra cada mes.",
    })
  },
)

it.each(["Anual", "bimensual", "trimestral", "cada 3 meses", "mensual por 12 meses", "único", "Anual, pago mensual", "Mensual, renovación cada año", "quincenal o mensual", "trimestral (cobro cada mes)", "semanal/mensual"])(
  "con el ciclo «%s» queda vacío y dice por qué",
  async (ciclo) => {
    expect(await linea({ ciclo })).toMatchObject({
      monto: "",
      origen: `En COT-1 es 2 × $150,50 y el ciclo del servicio es «${ciclo}». Escribe lo que se cobra cada mes.`,
    })
  },
)

it.each([
  ["día", "días"],
  ["semana", "semanas"],
  ["hora", "horas"],
  ["quincena", "quincenas"],
  ["mes", "meses"],
  ["bimestre", "bimestres"],
  ["trimestre", "trimestres"],
  ["semestre", "semestres"],
  ["Año", "Años"],
  ["mes de soporte", "meses de soporte"],
])("por %s queda vacío y dice por qué", async (unidad, unidad_plural) => {
  expect(await linea({ ciclo: "mensual", unidad, unidad_plural })).toMatchObject({
    monto: "",
    origen: `En COT-1 es 2 ${unidad_plural} × $150,50. Escribe lo que se cobra cada mes.`,
  })
})

it("con otra unidad usa el total y la nombra", async () => {
  expect(await linea({ unidad: "licencia", unidad_plural: "licencias" })).toMatchObject({
    monto: "301",
    origen: "2 licencias × $150,50 en COT-1. Revisa que sea lo que se cobra cada mes.",
  })
})

it("sin cotización, o si no se pudieron leer, lo dice", async () => {
  servidor({})
  const venta = { ...OPORTUNIDAD, servicios_ids: ["s1"] }
  expect((await lineasDeVenta(venta, SERVICIOS)).lineas[0].origen).toBe(
    "Ninguna cotización aprobada lo incluye. Escribe lo que se cobra cada mes.",
  )
  servidor({ "GET /cotizaciones": () => ({ status: 500, json: {} }) })
  expect((await lineasDeVenta(venta, SERVICIOS)).lineas[0].origen).toBe(
    "No se pudieron leer las cotizaciones. Escribe lo que se cobra cada mes.",
  )
})
