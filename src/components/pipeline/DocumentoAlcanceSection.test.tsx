import { act, fireEvent, render, screen, within } from "@testing-library/react"
import type { ComponentProps } from "react"
import { toast } from "sonner"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { DocumentoAlcanceSection } from "@/components/pipeline/DocumentoAlcanceSection"
import { ApiError, ErrorSinConexion } from "@/lib/api-client"
import {
  aprobarDocumentoAlcance,
  crearDocumentoAlcance,
  getDocumentoAlcance,
  listDocumentosAlcance,
  rechazarDocumentoAlcance,
  reabrirDocumentoAlcance,
} from "@/lib/api/documento-alcance"
import { SIN_PANTALLA } from "@/lib/aviso-aprobacion"
import type { DocumentoAlcance } from "@/types/documento-alcance"
import type { Perfil } from "@/types/perfil"

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), message: vi.fn() } }))
vi.mock("@/lib/api/documento-alcance", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/documento-alcance")>()),
  aprobarDocumentoAlcance: vi.fn(),
  crearDocumentoAlcance: vi.fn(),
  getDocumentoAlcance: vi.fn(),
  listDocumentosAlcance: vi.fn(),
  rechazarDocumentoAlcance: vi.fn(),
  reabrirDocumentoAlcance: vi.fn(),
}))
vi.mock("@/components/pipeline/DocumentoAlcanceVersiones", () => ({ DocumentoAlcanceVersiones: () => null }))
vi.mock("@/components/documento-alcance-wizard/DocumentoAlcanceWizard", () => ({
  DocumentoAlcanceWizard: ({
    documento,
    onGuardado,
    onNuevaVersionTrasWord,
    onSolicitarGeneracion,
  }: {
    documento: { generacion_ia_estado: string | null }
    onGuardado: (doc: unknown) => void
    onNuevaVersionTrasWord: (doc: unknown) => void
    onSolicitarGeneracion: () => Promise<void>
  }) => (
    <>
      <p>generación: {documento.generacion_ia_estado}</p>
      <button onClick={() => void onSolicitarGeneracion()}>generar de nuevo</button>
      <button onClick={() => onGuardado({ id: "d1" })}>autoguardado</button>
      <button onClick={() => onNuevaVersionTrasWord({ id: "d2" })}>word subido</button>
    </>
  ),
}))

const ADMIN = { id: "p-admin", equipo: "administrativo", rol_comercial: null } as unknown as Perfil
const doc = (cambios: Partial<DocumentoAlcance> = {}) =>
  ({ id: "d1", version: 1, estado: "aprobado", created_at: "2026-12-08T19:48:00-05:00", ...cambios }) as DocumentoAlcance

async function montar(docs: DocumentoAlcance[], props: Partial<ComponentProps<typeof DocumentoAlcanceSection>> = {}) {
  vi.mocked(listDocumentosAlcance).mockResolvedValue(docs)
  vi.mocked(getDocumentoAlcance).mockImplementation(async () => docs[0])
  render(
    <DocumentoAlcanceSection
      cotizacionId="c1"
      perfil={ADMIN}
      ejecutivoId="p-vendedor"
      config={null}
      requiereDocumento={false}
      {...props}
    />,
  )
  await act(async () => {})
}
const pulsar = (name: string) => act(async () => void fireEvent.click(screen.getAllByRole("button", { name })[0]))
const caerLista = () => vi.mocked(listDocumentosAlcance).mockRejectedValue(new Error("caído"))

beforeEach(() => vi.resetAllMocks())

it("la vuelta va después de decidir, también si ya no queda nada que decidir", async () => {
  await montar([doc({ estado: "pendiente_aprobacion" })], { volver: <a href="/equipo-hoy">Volver a Equipo hoy</a> })
  const vuelta = () => screen.getByRole("link", { name: "Volver a Equipo hoy" })
  expect(screen.getByRole("button", { name: "Aprobar" }).compareDocumentPosition(vuelta())).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  vi.mocked(aprobarDocumentoAlcance).mockResolvedValue(doc())
  await pulsar("Aprobar")
  expect(screen.queryByRole("button", { name: "Aprobar" })).toBeNull()
  expect(vuelta()).toBeTruthy()
})

describe("crear el documento", () => {
  it("si se creó y solo falla la lista, no dice que falló", async () => {
    await montar([])
    vi.mocked(crearDocumentoAlcance).mockResolvedValue(doc({ estado: "borrador" }))
    caerLista()
    await pulsar("Empezar en blanco")
    expect(toast.success).toHaveBeenCalledWith(expect.stringMatching(/^Documento en blanco listo/))
    expect(toast.error).toHaveBeenCalledExactlyOnceWith(SIN_PANTALLA)
  })

  it("si no se sabe si se creó, lo dice y vuelve a leer la lista", async () => {
    await montar([])
    vi.mocked(crearDocumentoAlcance).mockRejectedValue(new ErrorSinConexion())
    vi.mocked(listDocumentosAlcance).mockResolvedValue([doc({ estado: "borrador" })])
    vi.mocked(getDocumentoAlcance).mockResolvedValue(doc({ estado: "borrador" }))
    await pulsar("Empezar en blanco")
    expect(toast.error).toHaveBeenCalledExactlyOnceWith(
      "No pudimos confirmar si el documento se creó. Revisa si ya aparece antes de repetirlo.",
    )
    expect(screen.queryByText("Sin documento de alcance")).toBeNull()
  })
})

describe("volver a generar un borrador que falló", () => {
  const FALLIDO = doc({ estado: "borrador", generacion_ia_estado: "fallido" })
  // El servidor reutiliza el mismo documento.
  const PENDIENTE = doc({ estado: "borrador", generacion_ia_estado: "pendiente" })

  it("el documento abierto pasa a generarse, aunque falle la lista", async () => {
    await montar([FALLIDO])
    vi.mocked(crearDocumentoAlcance).mockResolvedValue(PENDIENTE)
    caerLista()
    await pulsar("generar de nuevo")
    expect(screen.getByText("generación: pendiente")).toBeTruthy()
  })

  it.each([
    ["sin respuesta", new ErrorSinConexion()],
    ["ya se estaba generando", new ApiError(409, "Ya existe un documento sin resolver.")],
  ])("%s: muestra cómo quedó de verdad", async (_, error) => {
    await montar([FALLIDO])
    vi.mocked(crearDocumentoAlcance).mockRejectedValue(error)
    vi.mocked(listDocumentosAlcance).mockResolvedValue([PENDIENTE])
    await pulsar("generar de nuevo")
    expect(toast.success).not.toHaveBeenCalled()
    expect(screen.getByText("generación: pendiente")).toBeTruthy()
  })

  it("si el servidor lo rechaza, lo dice y sigue fallido", async () => {
    await montar([FALLIDO])
    vi.mocked(crearDocumentoAlcance).mockRejectedValue(new ApiError(429, "Espera un momento."))
    await pulsar("generar de nuevo")
    expect(toast.error).toHaveBeenCalledExactlyOnceWith("Espera un momento.")
    expect(screen.getByText("generación: fallido")).toBeTruthy()
  })
})

describe("reabrir el documento", () => {
  const reabrir = async () => {
    await pulsar("Reabrir")
    await act(
      async () => void fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Reabrir" })),
    )
  }

  it("si quedó y solo falla la lista, no dice que falló", async () => {
    await montar([doc()])
    vi.mocked(reabrirDocumentoAlcance).mockResolvedValue(doc({ estado: "borrador" }))
    caerLista()
    await reabrir()
    expect(toast.success).toHaveBeenCalledWith("Documento reabierto. Volvió a borrador.")
    expect(toast.error).toHaveBeenCalledExactlyOnceWith(SIN_PANTALLA)
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it("si no se sabe si quedó, vuelve a leer el documento", async () => {
    await montar([doc()])
    vi.mocked(reabrirDocumentoAlcance).mockRejectedValue(new ErrorSinConexion())
    vi.mocked(getDocumentoAlcance).mockClear()
    await reabrir()
    expect(toast.error).toHaveBeenCalledExactlyOnceWith(
      "No pudimos confirmar si el cambio quedó. Revisa el estado del documento antes de repetirlo.",
    )
    expect(getDocumentoAlcance).toHaveBeenCalledWith("d1")
    expect(screen.queryByRole("dialog")).toBeNull()
  })
})

describe("decidir y guardar", () => {
  it.each([
    [true, "p-vendedor", "Documento aprobado. El PDF ya está listo. Le avisamos por correo a quien lleva la venta."],
    [false, "p-vendedor", "Documento aprobado. El PDF ya está listo. Avísale a quien lleva la venta."],
    [null, "p-vendedor", "Documento aprobado. El PDF ya está listo."],
    [false, "p-admin", "Documento aprobado. El PDF ya está listo."],
  ])("al aprobar dice si hubo aviso (%s, lleva la venta: %s)", async (aviso_enviado, ejecutivoId, mensaje) => {
    await montar([doc({ estado: "pendiente_aprobacion" })], { ejecutivoId })
    vi.mocked(aprobarDocumentoAlcance).mockResolvedValue(doc({ aviso_enviado }))
    await pulsar("Aprobar")
    expect(toast.success).toHaveBeenCalledWith(mensaje)
  })

  it("al rechazar sin correo pide avisar", async () => {
    await montar([doc({ estado: "pendiente_aprobacion" })])
    vi.mocked(rechazarDocumentoAlcance).mockResolvedValue(doc({ estado: "rechazado", aviso_enviado: false }))
    await pulsar("Rechazar")
    expect(toast.success).toHaveBeenCalledWith("El documento no quedó aprobado. Avísale a quien lleva la venta.")
  })

  it.each(["autoguardado", "word subido"])("%s: si solo falla la lista, lo dice", async (accion) => {
    await montar([doc({ estado: "borrador" })])
    caerLista()
    await pulsar(accion)
    expect(toast.error).toHaveBeenCalledWith(SIN_PANTALLA)
  })
})
