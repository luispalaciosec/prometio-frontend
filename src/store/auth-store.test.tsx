import { act, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { useModulos } from "@/hooks/use-modulos"
import { usePilares } from "@/hooks/use-pilares"
import { useUsaPilares } from "@/hooks/use-usa-pilares"
import { listPilares } from "@/lib/api/pilar"
import { leerConfigGeneralCompartida } from "@/lib/config-general-compartida"
import { leerVendeAPersonas, setVendeAPersonas } from "@/lib/vende-a-personas-store"
import { leerSnapshotPilares, reiniciarPilares } from "@/lib/pilares-store"
import { useAuthStore } from "@/store/auth-store"

vi.mock("@/lib/supabase", () => ({ supabase: { auth: { signOut: vi.fn(async () => {}) } } }))
vi.mock("@/lib/api/pilar", async (original) => ({
  ...(await original<typeof import("@/lib/api/pilar")>()),
  listPilares: vi.fn(),
}))
vi.mock("@/lib/config-general-compartida", () => ({
  leerConfigGeneralCompartida: vi.fn(),
  descartarLecturaCompartida: vi.fn(),
}))

function Pantalla() {
  useModulos()
  useUsaPilares()
  const { activos } = usePilares()
  return <p>pilares: {activos.length}</p>
}

/** Como `ProtectedRoute`: sin sesión, la pantalla deja de existir. */
function Puerta() {
  const session = useAuthStore((state) => state.session)
  return session ? <Pantalla /> : <p>sin sesión</p>
}

describe("cierre de sesión", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    reiniciarPilares()
    vi.mocked(listPilares).mockResolvedValue([{ id: "1", clave: "marca", nombre: "Marca", orden: 1, activo: true }])
    vi.mocked(leerConfigGeneralCompartida).mockResolvedValue(null)
    useAuthStore.setState({ session: {} as never, loading: false })
  })

  it("olvida los pilares y ninguna pantalla que estaba montada los vuelve a pedir", async () => {
    render(<Puerta />)
    await screen.findByText("pilares: 1")
    setVendeAPersonas(true)
    await waitFor(() => expect(leerConfigGeneralCompartida).toHaveBeenCalled())
    vi.mocked(listPilares).mockClear()
    vi.mocked(leerConfigGeneralCompartida).mockClear()

    await act(() => useAuthStore.getState().signOut())

    expect(screen.getByText("sin sesión")).toBeTruthy()
    expect(listPilares).not.toHaveBeenCalled()
    expect(leerConfigGeneralCompartida).not.toHaveBeenCalled()
    expect(leerSnapshotPilares().pilares).toBeNull()
    expect(leerVendeAPersonas()).toBe(false)
  })
})
