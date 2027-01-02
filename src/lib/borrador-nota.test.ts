import { beforeEach, describe, expect, it } from "vitest"

import { borrarBorrador, borrarBorradores, guardarBorrador, leerBorrador } from "@/lib/borrador-nota"

beforeEach(() => window.sessionStorage.clear())

describe("borrador de la nota", () => {
  it("se guarda por persona y por a quién se refiere", () => {
    guardarBorrador("p1", "c1", "Pidió precios.")
    guardarBorrador("p1", "c2", "Otra.")
    expect(leerBorrador("p1", "c1")).toBe("Pidió precios.")
    expect(leerBorrador("p1", "c3")).toBeNull()
    borrarBorrador("p1", "c1")
    expect(leerBorrador("p1", "c1")).toBeNull()
    expect(leerBorrador("p1", "c2")).toBe("Otra.")
  })

  it("no la muestra a otra persona, y se borra al preguntar por ella", () => {
    guardarBorrador("p1", "c1", "Pidió precios.")
    expect(leerBorrador("p2", "c1")).toBeNull()
    expect(window.sessionStorage.length).toBe(0)
    expect(leerBorrador("p1", "c1")).toBeNull()
  })

  it("vacía no deja nada guardado", () => {
    guardarBorrador("p1", "c1", "x")
    guardarBorrador("p1", "c1", "  ")
    expect(window.sessionStorage.length).toBe(0)
  })

  it("un dato dañado no rompe nada", () => {
    window.sessionStorage.setItem("prometio-notas", "{mal")
    expect(leerBorrador("p1", "c1")).toBeNull()
    guardarBorrador("p1", "c1", "x")
    expect(leerBorrador("p1", "c1")).toBe("x")
    borrarBorradores()
    expect(window.sessionStorage.length).toBe(0)
  })
})
