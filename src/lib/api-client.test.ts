import { afterEach, describe, expect, it, vi } from "vitest"

import { ApiError, apiFetch } from "@/lib/api-client"

const responde = (estado: number, cuerpo: string) =>
  vi.stubGlobal("fetch", vi.fn(async () => new Response(cuerpo, { status: estado })))

const errorDe = async () => {
  const error = await apiFetch("/x").catch((e: unknown) => e)
  expect(error).toBeInstanceOf(ApiError)
  return error as ApiError
}

describe("ApiError.explicado", () => {
  afterEach(() => vi.unstubAllGlobals())

  it("es cierto cuando el servidor explica el motivo en un texto", async () => {
    responde(422, JSON.stringify({ detail: "Ya existe." }))
    const error = await errorDe()
    expect([error.explicado, error.detail]).toEqual([true, "Ya existe."])
  })

  it.each([
    ["una lista de validación", JSON.stringify({ detail: [{ msg: "Field required" }] })],
    ["un cuerpo sin JSON", "<html>Bad gateway</html>"],
    ["un JSON sin motivo", "{}"],
  ])("no lo es con %s", async (_caso, cuerpo) => {
    responde(422, cuerpo)
    expect((await errorDe()).explicado).toBe(false)
  })
})
