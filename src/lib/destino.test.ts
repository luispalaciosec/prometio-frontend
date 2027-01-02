import { beforeEach, describe, expect, it, vi } from "vitest"

import {
  borrarDestino,
  borrarDestinoDeSesion,
  destinoSeguro,
  guardarDestino,
  guardarDestinoDeSesion,
  leerDestino,
  leerDestinoDeSesion,
  regresoA,
  regresoDesdeEstado,
  RUTAS_CON_REGRESO,
} from "@/lib/destino"

const PERMITIR = "/permitir-asistente?solicitud=abc-123"

beforeEach(() => {
  window.sessionStorage.clear()
})

describe("destinoSeguro", () => {
  it.each(["/", "/cuenta", PERMITIR, "/permitir-asistente?solicitud=a%2Fb"])("deja pasar la ruta propia %s", (ruta) => {
    expect(destinoSeguro(ruta)).toBe(ruta)
  })

  it.each([
    null,
    "",
    "cuenta",
    " /cuenta",
    "//evil.com",
    "/\\evil.com",
    "\\\\evil.com",
    "/cuenta\\..",
    "https://evil.com",
    "javascript:alert(1)",
    "/ir?a=https://evil.com",
    "/\t/evil.com",
    "/\n/evil.com",
    "/\r/evil.com",
    "/cuenta\u0000",
    "/cuenta\u007f",
    "/cuenta\u0085",
    "/..//evil.com",
    "/.//evil.com",
    "/%2e%2e//evil.com",
  ])("manda a Inicio ante %j", (ruta) => {
    expect(destinoSeguro(ruta)).toBe("/")
  })

  it.each(["%2F%2Fevil.com", "%2F%5Cevil.com", "%2F%09%2Fevil.com", "%2F%0A%2Fevil.com"])(
    "manda a Inicio cuando llega codificado en la URL (%s)",
    (codificado) => {
      expect(destinoSeguro(new URLSearchParams(`next=${codificado}`).get("next"))).toBe("/")
    },
  )
})

describe("rutas con regreso", () => {
  it("solo incluye la pantalla de permiso del asistente", () => {
    expect(RUTAS_CON_REGRESO).toEqual(["/permitir-asistente"])
  })

  it("acepta la pantalla de permiso con su solicitud", () => {
    expect(regresoA(PERMITIR)).toBe(PERMITIR)
    expect(regresoA("/permitir-asistente/?solicitud=1")).toBe("/permitir-asistente/?solicitud=1")
  })

  it.each([
    null,
    undefined,
    "/",
    "/pipeline",
    "/permitir-asistente-otro",
    "/permitir-asistente/../pipeline",
    "//evil.com/permitir-asistente",
  ])("no guarda %j", (ruta) => {
    expect(regresoA(ruta)).toBeNull()
  })

  it.each([null, undefined, "x", {}, { volverA: 4 }, { volverA: "//evil.com" }, { volverA: "/pipeline" }])(
    "ignora un estado de navegación sin destino válido (%j)",
    (estado) => {
      expect(regresoDesdeEstado(estado)).toBeNull()
    },
  )

  it("lee el destino del estado de navegación", () => {
    expect(regresoDesdeEstado({ volverA: PERMITIR })).toBe(PERMITIR)
  })
})

describe("destino guardado", () => {
  it("se guarda, se lee y se borra", () => {
    guardarDestino(PERMITIR)
    expect(leerDestino()).toBe(PERMITIR)
    borrarDestino()
    expect(leerDestino()).toBeNull()
    expect(window.sessionStorage.length).toBe(0)
  })

  it("guardar sin destino borra el anterior", () => {
    guardarDestino(PERMITIR)
    guardarDestino(null)
    expect(window.sessionStorage.length).toBe(0)
  })

  it("no devuelve un valor manipulado", () => {
    window.sessionStorage.setItem("prometio-destino", "//evil.com")
    expect(leerDestino()).toBeNull()
  })

  it("no falla si sessionStorage no está disponible", () => {
    const falla = () => {
      throw new Error("bloqueado")
    }
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(falla)
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(falla)
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(falla)

    expect(() => guardarDestino(PERMITIR)).not.toThrow()
    expect(() => borrarDestino()).not.toThrow()
    expect(leerDestino()).toBeNull()
  })
})

describe("dónde estaba al terminar la sesión", () => {
  it("vale cualquier pantalla propia y no se mezcla con el otro destino", () => {
    guardarDestinoDeSesion("/pipeline/op-1?vista=notas#x", "u1")
    expect(leerDestinoDeSesion("u1")).toBe("/pipeline/op-1?vista=notas#x")
    expect(leerDestino()).toBeNull()
    borrarDestino()
    expect(leerDestinoDeSesion("u1")).not.toBeNull()
    borrarDestinoDeSesion()
    expect(leerDestinoDeSesion("u1")).toBeNull()
  })

  it.each(["/", "/login", "/auth/callback?code=1", "/restablecer", "//evil.com", "/\\evil.com"])(
    "%j no se guarda ni pisa lo que había",
    (ruta) => {
      guardarDestinoDeSesion("/contactos", "u1")
      guardarDestinoDeSesion(ruta, "u1")
      expect(leerDestinoDeSesion("u1")).toBe("/contactos")
    },
  )

  it("no devuelve un valor manipulado", () => {
    window.sessionStorage.setItem("prometio-destino-sesion", "u1 //evil.com")
    expect(leerDestinoDeSesion("u1")).toBeNull()
  })

  it("si entra otra persona se ignora y se borra", () => {
    guardarDestinoDeSesion("/pipeline/op-1", "u1")
    expect(leerDestinoDeSesion("u2")).toBeNull()
    expect(window.sessionStorage.length).toBe(0)
  })
})
