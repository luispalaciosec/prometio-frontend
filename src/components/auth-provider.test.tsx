import { act, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { AuthProvider } from "@/components/auth-provider"
import { usePilares } from "@/hooks/use-pilares"
import { listPilares } from "@/lib/api/pilar"
import { leerSnapshotPilares, reiniciarPilares } from "@/lib/pilares-store"
import { getOrganizacion } from "@/lib/api/organizacion"
import { fetchPerfil } from "@/lib/perfil-api"
import { supabase } from "@/lib/supabase"
import { useAuthStore } from "@/store/auth-store"
import { useOrgStore } from "@/store/org-store"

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

describe("AuthProvider: respuestas que llegan tarde", () => {
  let oyente!: (evento: string, sesion: unknown) => void

  beforeEach(() => {
    vi.clearAllMocks()
    reiniciarPilares()
    useAuthStore.setState({ session: null, user: null, perfil: null, loading: true })
    useOrgStore.getState().setOrganizacion(null)
    vi.mocked(listPilares).mockResolvedValue([{ id: "1", clave: "marca", nombre: "Marca", orden: 1, activo: true }])
    vi.mocked(fetchPerfil).mockResolvedValue({ id: "p" } as never)
    vi.mocked(getOrganizacion).mockRejectedValue(new Error("sin"))
    vi.mocked(supabase.auth.onAuthStateChange).mockImplementation(((cb: typeof oyente) => {
      oyente = cb
      return { data: { subscription: { unsubscribe: vi.fn() } } }
    }) as never)
    render(
      <AuthProvider>
        <Puerta />
      </AuthProvider>,
    )
  })

  const entrar = () => act(async () => oyente("SIGNED_IN", { user: { id: "u" } }))
  const salir = () => act(async () => oyente("SIGNED_OUT", null))

  it("un perfil que llega después de cerrar sesión no se guarda", async () => {
    let llegar!: (perfil: unknown) => void
    vi.mocked(fetchPerfil).mockReturnValue(new Promise((resolve) => (llegar = resolve as never)))
    await entrar()
    await salir()
    await act(async () => llegar({ id: "p" }))
    expect(useAuthStore.getState().perfil).toBeNull()
    expect(getOrganizacion).not.toHaveBeenCalled()
  })

  it.each(["responde", "falla"])("una empresa que %s después de cerrar sesión no toca nada", async (como) => {
    let responder!: () => void
    vi.mocked(getOrganizacion).mockReturnValue(
      new Promise((resolve, reject) => {
        responder = () => (como === "responde" ? resolve({ id: "o" } as never) : reject(new Error("tarde")))
      }),
    )
    await entrar()
    await salir()
    const marca = { id: "otra" } as never
    useOrgStore.getState().setOrganizacion(marca)
    await act(async () => responder())
    expect(useOrgStore.getState().organizacion).toBe(marca)
  })

  it("TOKEN_REFRESHED no limpia nada", async () => {
    await entrar()
    await screen.findByText("pilares: 1")
    vi.mocked(listPilares).mockClear()
    await act(async () => oyente("TOKEN_REFRESHED", { user: { id: "u" } }))
    expect(useAuthStore.getState().perfil).toMatchObject({ id: "p" })
    expect(leerSnapshotPilares().pilares).toHaveLength(1)
    expect(listPilares).not.toHaveBeenCalled()
    expect(screen.getByText("pilares: 1")).toBeTruthy()
  })

  it("al renovar el acceso no vuelve a leer el perfil ni la empresa: sin red, la pantalla se perdería", async () => {
    await entrar()
    vi.mocked(fetchPerfil).mockClear().mockResolvedValue(null)
    vi.mocked(getOrganizacion).mockClear()
    await act(async () => oyente("TOKEN_REFRESHED", { access_token: "nuevo", user: { id: "u" } }))
    expect(useAuthStore.getState().session?.access_token).toBe("nuevo")
    expect(useAuthStore.getState().perfil).toMatchObject({ id: "p" })
    expect(fetchPerfil).not.toHaveBeenCalled()
    expect(getOrganizacion).not.toHaveBeenCalled()
  })

  it("al entrar espera el perfil: las rutas por equipo mandarían a Inicio sin él", async () => {
    await salir()
    expect(useAuthStore.getState().loading).toBe(false)
    let llegar!: (perfil: unknown) => void
    vi.mocked(fetchPerfil).mockReturnValue(new Promise((resolve) => (llegar = resolve as never)))
    await entrar()
    expect(useAuthStore.getState().loading).toBe(true)
    await act(async () => llegar({ id: "p" }))
    expect(useAuthStore.getState()).toMatchObject({ loading: false, perfil: { id: "p" } })
  })

  describe("al volver a la pestaña, si no se pudo releer", () => {
    const volver = (id = "u") => act(async () => oyente("SIGNED_IN", { user: { id } }))

    beforeEach(async () => {
      vi.mocked(fetchPerfil).mockResolvedValue({ id: "u" } as never)
      vi.mocked(getOrganizacion).mockResolvedValue({ id: "o" } as never)
      await entrar()
      vi.mocked(fetchPerfil).mockResolvedValue(null)
      vi.mocked(getOrganizacion).mockRejectedValue(new Error("sin red"))
    })

    it("la misma persona conserva su perfil y su empresa: sin perfil, la pantalla la manda a Inicio", async () => {
      const perfiles: unknown[] = []
      const dejar = useAuthStore.subscribe((estado) => perfiles.push(estado.perfil))
      await volver()
      dejar()
      expect(fetchPerfil).toHaveBeenCalledTimes(2)
      expect(perfiles).not.toContain(null)
      expect(useAuthStore.getState()).toMatchObject({ perfil: { id: "u" }, loading: false })
      expect(useOrgStore.getState().organizacion).toMatchObject({ id: "o" })
    })

    it("otra persona nunca se queda con el perfil ni la empresa de la anterior", async () => {
      await volver("otra")
      await volver("otra")
      expect(useAuthStore.getState().perfil).toBeNull()
      expect(useOrgStore.getState().organizacion).toBeNull()
    })
  })
})
