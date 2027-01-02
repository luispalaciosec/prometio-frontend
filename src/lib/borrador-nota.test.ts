import { beforeEach, describe, expect, it } from "vitest"

import { borrarBorrador, borrarBorradores, guardarBorrador, leerBorrador, notasPendientes, usarNota } from "@/lib/borrador-nota"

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

  it("solo ofrece las de algo registrado, a quien las escribió y cuando ya no se escriben", () => {
    guardarBorrador("p1", "detalles:c1", "Del formulario.")
    const soltar = usarNota("a1")
    guardarBorrador("p1", "a1", "Pidió precios.", "Ana")
    expect(notasPendientes("p1")).toEqual([])
    soltar()
    expect(notasPendientes("p1")).toEqual([{ actividadId: "a1", nombre: "Ana", texto: "Pidió precios." }])
    expect(notasPendientes("p2")).toEqual([])
    // Editarla desde la lista sigue siendo la misma nota; guardarla ahí la quita.
    guardarBorrador("p1", "a1", "Pidió precios y fecha.")
    expect(notasPendientes("p1")[0].nombre).toBe("Ana")
    borrarBorrador("p1", "a1")
    expect(notasPendientes("p1")).toEqual([])
    expect(leerBorrador("p1", "detalles:c1")).toBe("Del formulario.")
  })

  it("recuerda el texto del que partió, el primero", () => {
    const partio = () => notasPendientes("p1")[0].partio
    guardarBorrador("p1", "a1", "Pidió 5", "Ana", "Pidió 500")
    guardarBorrador("p1", "a1", "Pidió 5.000", "Ana", "Otro texto")
    expect(partio()).toBe("Pidió 500")
    borrarBorrador("p1", "a1")
    guardarBorrador("p1", "a1", "x", "Ana", "")
    expect(partio()).toBe("")
  })

  it("una guardada antes sin ese dato no lo inventa", () => {
    guardarBorrador("p1", "a1", "Pidió 5", "Ana")
    guardarBorrador("p1", "a1", "Pidió 5.000", "Ana", "Otro texto")
    expect(notasPendientes("p1")[0].partio).toBeUndefined()
  })
})
