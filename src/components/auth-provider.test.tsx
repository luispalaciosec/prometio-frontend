import { act, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { AuthProvider } from "@/components/auth-provider"
import { usePilares } from "@/hooks/use-pilares"
import { listPilares } from "@/lib/api/pilar"
import { leerSnapshotPilares, reiniciarPilares } from "@/lib/pilares-store"
import { fetchPerfil } from "@/lib/perfil-api"
import { supabase } from "@/lib/supabase"
import { useAuthStore } from "@/store/auth-store"

vi.mock("@/lib/supabase", () => ({
  supabase: { auth: { onAuthStateChange: vi.fn(), signOut: vi.fn() } },
}))
vi.mock("@/lib/perfil-api", () => ({ fetchPerfil: vi.fn() }))
vi.mock("@/lib/api/organizacion", () => ({ getOrganizacion: vi.fn().mockRejectedValue(new Error("sin")) }))
vi.mock("@/lib/api/pilar", async (original) => ({
  ...(await original<typeof import("@/lib/api/pilar")>()),
  listPilares: vi.fn(),
}))

function Puerta() {
  const session = useAuthStore((state) => state.session)
  return session ? <Pantalla /> : <p>sin sesión</p>
}

function Pantalla() {
  const { activos } = usePilares()
  return <p>pilares: {activos.length}</p>
}

describe("AuthProvider: sesión vencida o cerrada en otra pestaña", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    reiniciarPilares()
    useAuthStore.setState({ session: null, user: null, perfil: null, loading: true })
    vi.mocked(listPilares).mockResolvedValue([{ id: "1", clave: "marca", nombre: "Marca", orden: 1, activo: true }])
    vi.mocked(fetchPerfil).mockResolvedValue({ id: "p" } as never)
  })

  it("olvida los almacenes sin que las pantallas vuelvan a pedir, y sin llamar a signOut", async () => {
    let oyente!: (evento: string, sesion: unknown) => void
    vi.mocked(supabase.auth.onAuthStateChange).mockImplementation(((cb: typeof oyente) => {
      oyente = cb
      return { data: { subscription: { unsubscribe: vi.fn() } } }
    }) as never)
    render(
      <AuthProvider>
        <Puerta />
      </AuthProvider>,
    )
    await act(async () => oyente("INITIAL_SESSION", { user: { id: "u" } }))
    await screen.findByText("pilares: 1")
    vi.mocked(listPilares).mockClear()

    await act(async () => oyente("SIGNED_OUT", null))

    await waitFor(() => expect(screen.getByText("sin sesión")).toBeTruthy())
    expect(leerSnapshotPilares().pilares).toBeNull()
    expect(listPilares).not.toHaveBeenCalled()
    expect(useAuthStore.getState()).toMatchObject({ perfil: null, loading: false })
    expect(supabase.auth.signOut).not.toHaveBeenCalled()
  })
})
