import { act, fireEvent, render, screen } from "@testing-library/react"
import { useState } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { Dictar } from "@/components/registro/Dictar"
import { ECUADOR, setRegional } from "@/lib/regional-store"

class Falso {
  static ultimo: Falso
  lang = ""
  continuous = false
  interimResults = false
  onresult: ((e: unknown) => void) | null = null
  onerror: ((e: unknown) => void) | null = null
  onend: (() => void) | null = null
  start = vi.fn()
  stop = vi.fn(() => this.onend?.())
  abort = vi.fn()
  constructor() {
    Falso.ultimo = this
  }
}
const oye = (...partes: string[]) =>
  act(async () => Falso.ultimo.onresult?.({ results: partes.map((transcript) => [{ transcript }]) }))

function Campo({ inicial = "" }) {
  const [valor, setValor] = useState(inicial)
  return (
    <>
      <textarea aria-label="Nota" value={valor} onChange={(e) => setValor(e.target.value)} />
      <Dictar valor={valor} onValor={setValor} />
    </>
  )
}
const nota = () => (screen.getByLabelText("Nota") as HTMLTextAreaElement).value
const boton = () => screen.getByRole("button", { name: "Dictar la nota" })

afterEach(() => {
  vi.unstubAllGlobals()
  Reflect.deleteProperty(document, "featurePolicy")
  setRegional(ECUADOR)
})

describe("dictar", () => {
  it("sin dictado no hay botón", () => {
    const { container } = render(<Dictar valor="" onValor={() => {}} />)
    expect(container.textContent).toBe("")
  })

  it("si el sitio no permite el micrófono, tampoco", () => {
    vi.stubGlobal("webkitSpeechRecognition", Falso)
    Object.defineProperty(document, "featurePolicy", { configurable: true, value: { allowsFeature: () => false } })
    render(<Campo />)
    expect(screen.queryByRole("button")).toBeNull()
  })

  it("escribe lo que oye después de lo que ya había, en el idioma de la empresa", async () => {
    vi.stubGlobal("webkitSpeechRecognition", Falso)
    setRegional({ ...ECUADOR, pais: "MX" })
    render(<Campo inicial="Llamó." />)
    expect(screen.getByText("Lo escribe tu navegador. prometIO no guarda el audio.")).toBeTruthy()
    fireEvent.click(boton())
    expect(Falso.ultimo.lang).toBe("es-MX")
    await oye("pidió")
    await oye("pidió precios")
    expect(nota()).toBe("Llamó. pidió precios")
    expect(boton().getAttribute("aria-pressed")).toBe("true")
    fireEvent.click(boton())
    expect(Falso.ultimo.stop).toHaveBeenCalledOnce()
    expect(boton().getAttribute("aria-pressed")).toBe("false")
  })

  it("lo que se corrige a mano mientras dicta no se pierde", async () => {
    vi.stubGlobal("SpeechRecognition", Falso)
    render(<Campo />)
    fireEvent.click(boton())
    await oye("pidió presios")
    fireEvent.change(screen.getByLabelText("Nota"), { target: { value: "Pidió precios" } })
    await oye("pidió presios", " hoy")
    expect(nota()).toBe("Pidió precios hoy")
  })

  it("sin permiso lo explica", async () => {
    vi.stubGlobal("SpeechRecognition", Falso)
    render(<Campo />)
    fireEvent.click(boton())
    await act(async () => {
      Falso.ultimo.onerror?.({ error: "not-allowed" })
      Falso.ultimo.onend?.()
    })
    expect(screen.getByRole("alert").textContent).toMatch(/permiso/)
  })

  it("al cerrar deja de escuchar", () => {
    vi.stubGlobal("SpeechRecognition", Falso)
    const { unmount } = render(<Campo />)
    fireEvent.click(boton())
    unmount()
    expect(Falso.ultimo.abort).toHaveBeenCalledOnce()
  })
})
