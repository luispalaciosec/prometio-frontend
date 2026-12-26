import { afterEach, expect, it, vi } from "vitest"

import { getOportunidad } from "@/lib/api/oportunidad"
import { servidor, VENDEDOR } from "@/test/mover"

afterEach(() => vi.unstubAllGlobals())

it.each([
  ["", "No tienes acceso a esta oportunidad."],
  ["  ", "No tienes acceso a esta oportunidad."],
  ["Es de otra persona.", "Es de otra persona."],
])("un 403 con el texto «%s» dice por qué no se puede", async (detail, mensaje) => {
  servidor({ "GET /oportunidades/o1": () => ({ status: 403, json: { detail } }) })
  await expect(getOportunidad("o1", VENDEDOR)).rejects.toThrow(mensaje)
})
