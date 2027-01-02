import { describe, expect, it, vi } from "vitest"

import { listPerfiles } from "@/lib/perfil-api"
import { SIN_CONEXION } from "@/lib/sesion-api"

const select = vi.hoisted(() => vi.fn())
vi.mock("@/lib/supabase", () => ({ supabase: { from: () => ({ select }) } }))

describe("listPerfiles", () => {
  it.each([
    ["sin red", 0, "TypeError: Failed to fetch", SIN_CONEXION],
    ["con un rechazo", 401, "JWT expired", "No se pudieron cargar las personas del equipo."],
  ])("%s no muestra el texto en inglés de Supabase", async (_caso, status, message, esperado) => {
    select.mockResolvedValue({ data: null, error: { message }, status })
    await expect(listPerfiles()).rejects.toThrow(esperado)
  })
})
