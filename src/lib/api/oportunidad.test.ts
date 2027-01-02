import { afterEach, expect, it, vi } from "vitest"

import {
  createOportunidad,
  desactivarOportunidad,
  etiquetaContacto,
  etiquetaEmpresa,
  getOportunidad,
  listVentasAbiertas,
  marcarSinContrato,
  moverOportunidad,
  reactivarOportunidad,
  reasignarOportunidad,
  updateOportunidad,
} from "@/lib/api/oportunidad"
import { OPORTUNIDAD, servidor, SUPERVISOR, VENDEDOR } from "@/test/mover"

afterEach(() => vi.unstubAllGlobals())

it.each([
  ["", "No tienes acceso a esta oportunidad."],
  ["  ", "No tienes acceso a esta oportunidad."],
  ["Es de otra persona.", "Es de otra persona."],
])("un 403 con el texto «%s» dice por qué no se puede", async (detail, mensaje) => {
  servidor({ "GET /oportunidades/o1": () => ({ status: 403, json: { detail } }) })
  await expect(getOportunidad("o1", VENDEDOR)).rejects.toThrow(mensaje)
})

it("una venta a una persona no inventa una empresa", async () => {
  servidor({
    "GET /oportunidades/o1": () => ({ json: { ...OPORTUNIDAD, contacto_nombre: "Ana", empresa_id: null } }),
  })
  const fila = await getOportunidad("o1", VENDEDOR)
  expect(fila.empresa).toBeNull()
  expect(fila.contacto.nombre_completo).toBe("Ana")
  expect(etiquetaEmpresa(null)).toBe("—")
})

it("las ventas abiertas de una persona se piden solo de ella", async () => {
  const pedidos: (string | null)[] = []
  servidor({
    "GET /oportunidades": (_, busqueda) => {
      pedidos.push(busqueda.get("contacto_id"))
      // Un servidor anterior no conoce el filtro y las devuelve todas.
      return { json: [OPORTUNIDAD, { ...OPORTUNIDAD, id: "o2", contacto_id: "c2" }] }
    },
  })
  expect((await listVentasAbiertas("c1")).map((venta) => venta.id)).toEqual(["o1"])
  expect(pedidos).toEqual(["c1"])
})

it("crear y editar mandan la empresa vacía como null", async () => {
  const s = servidor({
    "POST /oportunidades": () => ({ json: OPORTUNIDAD }),
    "PATCH /oportunidades/o1": () => ({ json: { ...OPORTUNIDAD, empresa_id: null } }),
  })
  await createOportunidad({ contacto_id: "c1", empresa_id: null })
  expect(s.de("POST", "/oportunidades")[0].cuerpo).toHaveProperty("empresa_id", null)
  const editada = await updateOportunidad("o1", { empresa_id: null }, VENDEDOR)
  expect(s.de("PATCH", "/oportunidades/o1")[0].cuerpo).toEqual({ empresa_id: null })
  expect(editada.empresa).toBeNull()
})

it.each([
  ["editar", "PATCH /oportunidades/o1", () => updateOportunidad("o1", { contacto_id: "n1" }, SUPERVISOR)],
  ["ganar", "PATCH /oportunidades/o1", () => moverOportunidad({ perfil: SUPERVISOR, id: "o1", etapa: "cierre_ganado" })],
  ["pago único", "POST /oportunidades/o1/sin-contrato", () => marcarSinContrato("o1", SUPERVISOR)],
  ["desactivar", "POST /oportunidades/o1/desactivar", () => desactivarOportunidad("o1", SUPERVISOR)],
  ["reactivar", "POST /oportunidades/o1/reactivar", () => reactivarOportunidad("o1", SUPERVISOR)],
  [
    "reasignar",
    "POST /oportunidades/o1/reasignar",
    () => reasignarOportunidad({ perfil: SUPERVISOR, id: "o1", nuevo_ejecutivo_id: "p2" }),
  ],
])("%s: el nombre del contacto sale de la respuesta y no se piden los contactos", async (accion, ruta, llamar) => {
  const nombre = `Nombre tras ${accion}`
  const s = servidor({ [ruta]: () => ({ json: { ...OPORTUNIDAD, contacto_id: "n1", contacto_nombre: nombre } }) })
  expect((await llamar()).contacto).toEqual({ id: "n1", nombre_completo: nombre })
  expect(etiquetaContacto("n1")).toBe(nombre)
  expect(s.de("GET", "/contactos")).toHaveLength(0)
})

it("crear anota el nombre, y uno que no se conoce nunca se muestra como código", async () => {
  servidor({ "POST /oportunidades": () => ({ json: { ...OPORTUNIDAD, contacto_id: "n2", contacto_nombre: "Eva" } }) })
  expect(etiquetaContacto("n2")).toBe("Contacto")
  await createOportunidad({ contacto_id: "n2", empresa_id: null })
  expect(etiquetaContacto("n2")).toBe("Eva")
})
