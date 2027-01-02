import { act, fireEvent, render, screen } from "@testing-library/react"
import { useState } from "react"
import { toast } from "sonner"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { DocumentoAlcanceDraft } from "@/components/pipeline/DocumentoAlcanceEditor"
import { ApiError, ErrorSinConexion } from "@/lib/api-client"
import {
  auditarDocumentoAlcance,
  enviarAprobacionDocumento,
  getDocumentoAlcance,
  regenerarSeccionDocumento,
  updateDocumentoAlcance,
} from "@/lib/api/documento-alcance"
import { draftDesdeDocumento } from "@/lib/documento-alcance-draft"
import type { DocumentoAlcance } from "@/types/documento-alcance"
import { DocumentoAlcanceWizard } from "./DocumentoAlcanceWizard"

// Tiptap no corre bien en jsdom: un textarea con la misma interfaz alcanza para probar el autoguardado.
vi.mock("@/components/pipeline/DocumentoAlcanceRichText", () => ({
  DocumentoAlcanceRichText: ({
    label,
    value,
    onChange,
  }: {
    label: string
    value: string | null
    onChange: (next: string | null) => void
  }) => <textarea aria-label={label} value={value ?? ""} onChange={(e) => onChange(e.target.value || null)} />,
}))

vi.mock("@/lib/api/documento-alcance", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/documento-alcance")>()),
  updateDocumentoAlcance: vi.fn(),
  getDocumentoAlcance: vi.fn(),
  auditarDocumentoAlcance: vi.fn(),
  regenerarSeccionDocumento: vi.fn(),
  enviarAprobacionDocumento: vi.fn(),
}))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), message: vi.fn() } }))

const DOC = {
  id: "doc-1",
  organizacion_id: "org-1",
  cotizacion_id: "cot-1",
  version: 1,
  documento_raiz_id: null,
  objetivo: "Objetivo guardado",
  alcance_funcional: [],
  alcance_tecnico_incluido: null,
  alcance_tecnico_no_incluido: null,
  metodologia: null,
  tiempos: null,
  modelo_inversion: null,
  supuestos: null,
  entregables: [],
  condiciones_pago_texto: null,
  exclusiones_texto: null,
  consideraciones_texto: null,
  por_que_nosotros_texto: null,
  estado: "borrador",
  generacion_ia_estado: null,
  generacion_ia_error: null,
  aprobado_por: null,
  aprobado_en: null,
  pdf_url: null,
  docx_subido_url: null,
  resumen_cambios: null,
  auditoria_ia: null,
  auditoria_ia_en: null,
  creado_por: null,
  creado_por_nombre: null,
  created_at: "2026-12-08T19:48:00-05:00",
} as DocumentoAlcance

/** Como DocumentoAlcanceSection: el padre tiene el borrador y lo vuelve a fijar al abrir (caché y después la API). */
function Contenedor({ inicial }: { inicial: DocumentoAlcanceDraft }) {
  const [draft, setDraft] = useState(inicial)
  return (
    <>
      <button type="button" onClick={() => setDraft(draftDesdeDocumento(DOC))}>
        recargar desde API
      </button>
      <DocumentoAlcanceWizard
        documento={DOC}
        draft={draft}
        onDraftChange={setDraft}
        onDocumentoChange={() => {}}
        clienteNombre="Empresa Prueba"
        lineas={[]}
        config={null}
        editable
      />
    </>
  )
}

/** «Por qué nosotros» vive en el paso «Condiciones»: objetivo → alcance → entregables → condiciones. */
function irACondiciones() {
  for (let i = 0; i < 3; i++) {
    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }))
  }
}

describe("DocumentoAlcanceWizard — autoguardado", () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.mocked(updateDocumentoAlcance).mockReset().mockResolvedValue(DOC)
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it("abrir el documento no lo guarda, aunque el padre vuelva a fijar el borrador", async () => {
    render(<Contenedor inicial={draftDesdeDocumento(DOC)} />)
    fireEvent.click(screen.getByText("recargar desde API"))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000)
    })
    expect(updateDocumentoAlcance).not.toHaveBeenCalled()
  })

  it("una edición real se guarda una sola vez, después de la pausa", async () => {
    render(<Contenedor inicial={draftDesdeDocumento(DOC)} />)
    fireEvent.change(screen.getByLabelText("Objetivo"), { target: { value: "Objetivo nuevo" } })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000)
    })
    expect(updateDocumentoAlcance).toHaveBeenCalledTimes(1)
    expect(vi.mocked(updateDocumentoAlcance).mock.calls[0][1]).toMatchObject({ objetivo: "Objetivo nuevo" })
  })

  it("guardar y vaciar «Por qué nosotros» manda el nombre nuevo (null al vaciar)", async () => {
    const conTexto = { ...DOC, por_que_nosotros_texto: "Texto guardado" } as DocumentoAlcance
    render(<Contenedor inicial={draftDesdeDocumento(conTexto)} />)
    irACondiciones()
    const campo = screen.getByLabelText("Por qué nosotros")
    fireEvent.change(campo, { target: { value: "Texto nuevo" } })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000)
    })
    const primero = vi.mocked(updateDocumentoAlcance).mock.calls[0][1] as Record<string, unknown>
    expect(primero.por_que_nosotros_texto).toBe("Texto nuevo")
    expect("por_que_geeks_texto" in primero).toBe(false)

    fireEvent.change(campo, { target: { value: "" } })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000)
    })
    const ultimo = vi.mocked(updateDocumentoAlcance).mock.calls.at(-1)![1] as Record<string, unknown>
    expect(ultimo.por_que_nosotros_texto).toBeNull()
    expect("por_que_geeks_texto" in ultimo).toBe(false)
  })

  it("regenerar «Por qué nosotros» pide el nombre nuevo y aplica la propuesta con ese mismo nombre", async () => {
    vi.mocked(regenerarSeccionDocumento).mockReset().mockResolvedValue({
      seccion: "por_que_nosotros_texto",
      valor: "Propuesta de la IA",
    })
    render(<Contenedor inicial={draftDesdeDocumento(DOC)} />)
    irACondiciones()
    fireEvent.focus(screen.getByLabelText("Por qué nosotros"))
    fireEvent.click(screen.getByRole("button", { name: "Más corto" }))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(regenerarSeccionDocumento).toHaveBeenCalledWith("doc-1", {
      seccion: "por_que_nosotros_texto",
      instruccion: "Más corto",
    })
    fireEvent.click(screen.getByRole("button", { name: "Usar esta" }))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000)
    })
    const enviado = vi.mocked(updateDocumentoAlcance).mock.calls.at(-1)![1] as Record<string, unknown>
    expect(enviado.por_que_nosotros_texto).toBe("Propuesta de la IA")
    expect("por_que_geeks_texto" in enviado).toBe(false)
  })
})

describe("DocumentoAlcanceWizard — pedir aprobación", () => {
  const PENDIENTE = { ...DOC, estado: "pendiente_aprobacion" } as DocumentoAlcance

  function montar(inicial = DOC, puedeAprobar = false) {
    function Padre() {
      const [doc, setDoc] = useState(inicial)
      const [draft, setDraft] = useState(draftDesdeDocumento(inicial))
      return (
        <DocumentoAlcanceWizard
          documento={doc}
          draft={draft}
          onDraftChange={setDraft}
          onDocumentoChange={setDoc}
          clienteNombre="Empresa Prueba"
          lineas={[]}
          config={null}
          editable={doc.estado === "borrador"}
          puedeAprobar={puedeAprobar}
        />
      )
    }
    render(<Padre />)
    while (!screen.queryByRole("button", { name: "Descargar Word" })) {
      fireEvent.click(screen.getByRole("button", { name: "Siguiente" }))
    }
  }
  const enviar = () =>
    act(async () => void fireEvent.click(screen.getByRole("button", { name: "Pedir aprobación" })))

  beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(updateDocumentoAlcance).mockResolvedValue(DOC)
    vi.mocked(auditarDocumentoAlcance).mockResolvedValue({ resumen: "", advertencias: [], auditado_en: "2027-01-01" })
  })

  it.each([
    [true, false, "Le avisamos por correo a quien aprueba."],
    [false, false, "Pídele a tu supervisor que lo revise."],
    [false, true, "Tú puedes aprobarlo aquí mismo."],
  ])("dice si hubo aviso (%s, aprueba: %s)", async (aviso_enviado, puedeAprobar, frase) => {
    vi.mocked(enviarAprobacionDocumento).mockResolvedValue({ ...PENDIENTE, aviso_enviado })
    montar(DOC, puedeAprobar)
    await enviar()
    expect(toast.success).toHaveBeenCalledWith(`Quedó esperando aprobación. ${frase}`)
    expect(document.body.textContent).toContain(frase)
    expect(document.body.textContent).not.toContain("recibe el aviso")
  })

  it("al abrir uno que ya espera no afirma que hubo aviso", () => {
    montar(PENDIENTE)
    expect(document.body.textContent).toContain("Quedó esperando aprobación")
    expect(document.body.textContent).not.toMatch(/avisamos|recibe el aviso/)
  })

  it("vacío: muestra lo que pide el servidor", async () => {
    vi.mocked(enviarAprobacionDocumento).mockRejectedValue(
      new ApiError(422, "Escribe al menos el objetivo y el alcance."),
    )
    montar()
    await enviar()
    expect(toast.error).toHaveBeenCalledWith("Escribe al menos el objetivo y el alcance.")
    expect(screen.getByRole("alert").textContent).toBe("Escribe al menos el objetivo y el alcance.")
  })

  it("si no se guardó lo último, no lo manda a aprobar", async () => {
    vi.mocked(updateDocumentoAlcance).mockRejectedValue(new ErrorSinConexion())
    montar()
    await enviar()
    expect(enviarAprobacionDocumento).not.toHaveBeenCalled()
    expect(toast.success).not.toHaveBeenCalled()
    expect(toast.error).toHaveBeenCalledTimes(1)
  })

  it("dos toques lo mandan una vez", async () => {
    vi.mocked(enviarAprobacionDocumento).mockReturnValue(new Promise<never>(() => {}))
    montar()
    const boton = screen.getByRole("button", { name: "Pedir aprobación" })
    await act(async () => {
      boton.click()
      boton.click()
    })
    expect(enviarAprobacionDocumento).toHaveBeenCalledTimes(1)
  })

  it("sin respuesta pero quedó: lo dice sin inventar el aviso", async () => {
    vi.mocked(enviarAprobacionDocumento).mockRejectedValue(new ErrorSinConexion())
    vi.mocked(getDocumentoAlcance).mockResolvedValue(PENDIENTE)
    montar()
    await enviar()
    expect(toast.success).toHaveBeenCalledWith("Quedó esperando aprobación.")
    expect(toast.error).not.toHaveBeenCalled()
  })
})

describe("DocumentoAlcanceWizard — generar el borrador", () => {
  const VACIO = { ...DOC, objetivo: null } as DocumentoAlcance
  const GENERANDO = { ...VACIO, generacion_ia_estado: "generando" } as DocumentoAlcance
  const FALLIDO = { ...VACIO, generacion_ia_estado: "fallido", generacion_ia_error: "No se pudo." } as DocumentoAlcance
  const COMPLETADO = { ...DOC, generacion_ia_estado: "completado" } as DocumentoAlcance

  function montar(inicial: DocumentoAlcance, onSolicitarGeneracion?: () => Promise<void>) {
    function Padre() {
      const [doc, setDoc] = useState(inicial)
      const [draft, setDraft] = useState(draftDesdeDocumento(inicial))
      return (
        <DocumentoAlcanceWizard
          documento={doc}
          draft={draft}
          onDraftChange={setDraft}
          onDocumentoChange={setDoc}
          clienteNombre="Empresa Prueba"
          lineas={[]}
          config={null}
          editable
          onSolicitarGeneracion={onSolicitarGeneracion}
        />
      )
    }
    render(<Padre />)
  }
  const esperar = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)))
  const generar = () => screen.queryByRole("button", { name: "Generar borrador con IA" })

  beforeEach(() => {
    vi.useFakeTimers()
    vi.resetAllMocks()
    vi.stubGlobal("matchMedia", () => ({ matches: true }))
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it("si falla, dice qué pasó y deja intentarlo de nuevo", async () => {
    vi.mocked(getDocumentoAlcance).mockResolvedValue(FALLIDO)
    montar(GENERANDO)
    await esperar(2500)
    expect(toast.success).not.toHaveBeenCalled()
    expect(toast.error).toHaveBeenCalledTimes(1)
    expect(screen.getByRole("alert").textContent).toBe(
      "No se pudo generar el borrador con IA. Puedes intentarlo de nuevo o empezar en blanco.",
    )
    expect(generar()).toBeTruthy()
  })

  it("si termina, lo dice una vez", async () => {
    vi.mocked(getDocumentoAlcance).mockResolvedValue(COMPLETADO)
    montar(GENERANDO)
    await esperar(2500)
    expect(toast.success).toHaveBeenCalledTimes(1)
    expect(screen.getByLabelText("Objetivo")).toBeTruthy()
  })

  it("una lectura que falla no es un borrador fallido: sigue esperando", async () => {
    vi.mocked(getDocumentoAlcance).mockRejectedValueOnce(new ErrorSinConexion()).mockResolvedValue(COMPLETADO)
    montar(GENERANDO)
    await esperar(2500)
    expect(toast.success).not.toHaveBeenCalled()
    expect(toast.error).not.toHaveBeenCalled()
    expect(generar()).toBeNull()
    await esperar(2500)
    expect(toast.success).toHaveBeenCalledTimes(1)
  })

  it("si el nuevo intento no llegó a empezar, no dice «Borrador listo»", async () => {
    montar(FALLIDO, async () => {})
    await act(async () => generar()!.click())
    expect(toast.success).not.toHaveBeenCalled()
    expect(generar()).toBeTruthy()
  })

  it("dos toques piden un solo borrador", async () => {
    const pedir = vi.fn(() => new Promise<void>(() => {}))
    montar(FALLIDO, pedir)
    const boton = generar()!
    await act(async () => {
      boton.click()
      boton.click()
    })
    expect(pedir).toHaveBeenCalledTimes(1)
    expect(boton.hasAttribute("disabled")).toBe(true)
  })
})
