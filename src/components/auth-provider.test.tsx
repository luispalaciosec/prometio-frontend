import { act, render, screen, waitFor } from "@testing-library/react"
import { toast } from "sonner"
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import { AuthProvider } from "@/components/auth-provider"
import { usePilares } from "@/hooks/use-pilares"
import { guardarBorrador, leerBorrador } from "@/lib/borrador-nota"
import { listPilares } from "@/lib/api/pilar"
import { leerDestinoDeSesion } from "@/lib/destino"
import { leerSnapshotPilares, reiniciarPilares } from "@/lib/pilares-store"
import { getOrganizacion } from "@/lib/api/organizacion"
import { fetchPerfil } from "@/lib/perfil-api"
import { abrirReporte, anotarError, ultimoError, useReporteProblema } from "@/lib/reporte-problema-store"
import { AVISO_SESION, SESION_TERMINADA } from "@/lib/sesion-api"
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

  it("si en otra pestaña entró otra persona, la pantalla anterior se va antes de usar el acceso nuevo", async () => {
    await entrar()
    await screen.findByText("pilares: 1")
    anotarError("Error de la persona anterior")
    abrirReporte()
    const { sesion } = useReporteProblema.getState()
    vi.mocked(fetchPerfil).mockReturnValue(new Promise(() => {}))
    const pasos: unknown[] = []
    const dejar = useAuthStore.subscribe(({ session, loading }) =>
      pasos.push([session?.user.id ?? null, loading, screen.queryByText(/pilares/) !== null]),
    )
    await act(async () => oyente("SIGNED_IN", { user: { id: "otra" } }))
    dejar()

    const conAcceso = pasos.findIndex((paso) => (paso as unknown[])[0] === "otra")
    expect(pasos.slice(0, conAcceso).some((paso) => (paso as unknown[])[0] === null)).toBe(true)
    // Al llegar el acceso nuevo ya se espera y la pantalla de antes no está.
    expect(pasos[conAcceso]).toEqual(["otra", true, false])
    expect(useAuthStore.getState()).toMatchObject({ perfil: null, loading: true, user: { id: "otra" } })
    expect(ultimoError()).toBeNull()
    expect(useReporteProblema.getState()).toEqual({ abierto: false, sesion: sesion + 1 })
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

  describe("Supabase cierra la sesión sin que haya una petición", () => {
    const access_token = `x.${btoa(JSON.stringify({ session_id: "s1" }))}.x`
    let aviso: ReturnType<typeof vi.spyOn>
    const esperar = () => act(async () => void (await vi.advanceTimersByTimeAsync(1_000)))

    // Las pruebas de arriba cierran sesión con el reloj real: sus avisos, a los 300 ms, caerían dentro de estas.
    beforeAll(() => new Promise((resolve) => setTimeout(resolve, 350)))

    beforeEach(async () => {
      aviso = vi.spyOn(toast, "error")
      window.sessionStorage.clear()
      window.localStorage.clear()
      window.history.replaceState(null, "", "/pipeline/op-1?vista=notas")
      await act(async () => oyente("SIGNED_IN", { access_token, user: { id: "u" } }))
      vi.useFakeTimers()
    })
    afterEach(() => void vi.useRealTimers())

    const callado = () => {
      expect(aviso).not.toHaveBeenCalled()
      expect(leerDestinoDeSesion("u")).toBeNull()
    }

    it("avisa una vez y guarda dónde estaba", async () => {
      await salir()
      window.history.replaceState(null, "", "/login")
      await esperar()
      expect(aviso).toHaveBeenCalledExactlyOnceWith(SESION_TERMINADA, expect.objectContaining({ id: AVISO_SESION }))
      expect(leerDestinoDeSesion("u")).toBe("/pipeline/op-1?vista=notas")
    })

    it("salir a propósito en esta pestaña no avisa, y deja la marca para las demás", async () => {
      vi.mocked(supabase.auth.signOut).mockImplementation(async () => {
        expect(window.localStorage.getItem("prometio-salida")).toBe("s1")
        oyente("SIGNED_OUT", null)
        return { error: null }
      })
      await act(() => useAuthStore.getState().signOut())
      await esperar()
      callado()
    })

    it("salir a propósito en otra pestaña tampoco, aunque la marca llegue un poco después", async () => {
      await salir()
      window.localStorage.setItem("prometio-salida", "s1")
      await esperar()
      callado()
    })

    it("las notas a medio escribir se borran si salió en otra pestaña, y siguen si la sesión terminó sola", async () => {
      guardarBorrador("u", "c1", "Pidió precios.")
      await salir()
      await esperar()
      expect(leerBorrador("u", "c1")).toBe("Pidió precios.")
      await entrar()
      window.localStorage.setItem("prometio-salida", "s1")
      await salir()
      await esperar()
      expect(leerBorrador("u", "c1")).toBeNull()
    })

    it("la marca de una sesión anterior no calla el aviso de la siguiente", async () => {
      window.localStorage.setItem("prometio-salida", "s0")
      await salir()
      await esperar()
      expect(aviso).toHaveBeenCalledTimes(1)
    })

    it("si alguien ya entró, no avisa", async () => {
      await salir()
      await entrar()
      await esperar()
      callado()
    })

    it("abrir la app sin sesión no avisa", async () => {
      await salir()
      await esperar()
      aviso.mockClear()
      window.sessionStorage.clear()
      await act(async () => oyente("INITIAL_SESSION", null))
      await esperar()
      callado()
    })
  })
})
