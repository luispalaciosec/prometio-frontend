import { act, fireEvent, render, screen } from "@testing-library/react"
import { useState } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { DocumentoAlcanceDraft } from "@/components/pipeline/DocumentoAlcanceEditor"
import { updateDocumentoAlcance } from "@/lib/api/documento-alcance"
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
    onChange: (next: string) => void
  }) => <textarea aria-label={label} value={value ?? ""} onChange={(e) => onChange(e.target.value)} />,
}))

vi.mock("@/lib/api/documento-alcance", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/documento-alcance")>()),
  updateDocumentoAlcance: vi.fn(),
  getDocumentoAlcance: vi.fn(),
  auditarDocumentoAlcance: vi.fn(),
}))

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
  por_que_geeks_texto: null,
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
})
