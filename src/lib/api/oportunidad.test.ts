import { afterEach, expect, it, vi } from "vitest"

import { createOportunidad, etiquetaEmpresa, getOportunidad, updateOportunidad } from "@/lib/api/oportunidad"
import { OPORTUNIDAD, servidor, VENDEDOR } from "@/test/mover"

afterEach(() => vi.unstubAllGlobals())

it.each([
  ["", "No tienes acceso a esta oportunidad."],
  ["  ", "No tienes acceso a esta oportunidad."],
  ["Es de otra persona.", "Es de otra persona."],
])("un 403 con el texto «%s» dice por qué no se puede", async (detail, mensaje) => {
  servidor({ "GET /oportunidades/o1": () => ({ status: 403, json: { detail } }) })
  await expect(getOportunidad("o1", VENDEDOR)).rejects.toThrow(mensaje)
})

const CONTACTOS = () => ({ json: [{ id: "c1", nombre_completo: "Ana" }] })

it("una venta a una persona no inventa una empresa", async () => {
  servidor({
    "GET /oportunidades/o1": () => ({ json: { ...OPORTUNIDAD, empresa_id: null } }),
    "GET /contactos": CONTACTOS,
  })
  const fila = await getOportunidad("o1", VENDEDOR)
  expect(fila.empresa).toBeNull()
  expect(fila.contacto.nombre_completo).toBe("Ana")
  expect(etiquetaEmpresa(null)).toBe("—")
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
