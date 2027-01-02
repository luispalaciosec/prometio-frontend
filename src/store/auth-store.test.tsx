import { act, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { useModulos } from "@/hooks/use-modulos"
import { usePilares } from "@/hooks/use-pilares"
import { useUsaPilares } from "@/hooks/use-usa-pilares"
import { listPilares } from "@/lib/api/pilar"
import { guardarBorrador, leerBorrador } from "@/lib/borrador-nota"
import { leerConfigGeneralCompartida } from "@/lib/config-general-compartida"
import { leerVendeAPersonas, setVendeAPersonas } from "@/lib/vende-a-personas-store"
import { leerSnapshotPilares, reiniciarPilares } from "@/lib/pilares-store"
import { supabase } from "@/lib/supabase"
import { limpiarSesion, useAuthStore } from "@/store/auth-store"

vi.mock("@/lib/supabase", () => ({ supabase: { auth: { signOut: vi.fn(async () => ({ error: null })) } } }))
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

describe("cerrar sesión sin conexión", () => {
  const sesion = (id: string, version = 1) =>
    ({ access_token: `x.${btoa(JSON.stringify({ session_id: id, version }))}.x`, user: { id } }) as never
  const sinRed = new Error("Failed to fetch")
  /** Lo que Supabase tiene guardado en el navegador: con eso se entra al recargar. */
  let guardada: unknown

  /** Como auth-js 2.120: «global» que falla conserva la sesión; «local» la quita antes de avisar al servidor. */
  function supabaseSinRed(como: "responde" | "lanza", alPedirGlobal?: () => void) {
    vi.mocked(supabase.auth.signOut).mockImplementation((async ({ scope } = { scope: "global" }) => {
      if (scope === "local") {
        guardada = null
        useAuthStore.setState({ session: null, user: null })
        return { error: sinRed }
      }
      alPedirGlobal?.()
      if (como === "lanza") throw sinRed
      return { error: sinRed }
    }) as never)
  }

  beforeEach(() => {
    vi.clearAllMocks()
    guardada = sesion("ana")
    useAuthStore.setState({ session: guardada as never, user: { id: "ana" } as never, loading: false })
  })

  it.each(["responde", "lanza"] as const)("si «global» %s con un fallo, la sesión no queda guardada", async (como) => {
    supabaseSinRed(como)
    await useAuthStore.getState().signOut()
    expect(guardada).toBeNull()
    expect(useAuthStore.getState().session).toBeNull()
  })

  it("renovar el acceso mientras tanto no impide cerrarla", async () => {
    supabaseSinRed("responde", () => {
      guardada = sesion("ana", 2)
      useAuthStore.setState({ session: guardada as never })
    })
    await useAuthStore.getState().signOut()
    expect(guardada).toBeNull()
  })

  it("si entró otra persona mientras tanto, su sesión no se toca", async () => {
    const deOtra = sesion("beto")
    supabaseSinRed("responde", () => {
      guardada = deOtra
      useAuthStore.setState({ session: deOtra })
    })
    await useAuthStore.getState().signOut()
    expect(guardada).toBe(deOtra)
    expect(useAuthStore.getState().session).toBe(deOtra)
  })
})

describe("las notas a medio escribir", () => {
  const notas = () => window.sessionStorage.getItem("prometio-notas")

  beforeEach(() => {
    vi.clearAllMocks()
    useAuthStore.getState().setSession(null)
    useAuthStore.getState().setSession({ user: { id: "p1" } } as never)
    useAuthStore.getState().setPerfil({ id: "p1" } as never)
    guardarBorrador("p1", "c1", "Pidió precios.")
  })

  it("se borran al cerrar sesión, también lo que se escribió mientras se cerraba", async () => {
    vi.mocked(supabase.auth.signOut).mockImplementation((async () => {
      expect(notas()).toBeNull()
      guardarBorrador("p1", "c1", "Algo más.")
      return { error: null }
    }) as never)
    await useAuthStore.getState().signOut()
    expect(notas()).toBeNull()
  })

  it("siguen si la sesión terminó sola y entra la misma persona", () => {
    limpiarSesion()
    useAuthStore.getState().setPerfil({ id: "p1" } as never)
    expect(leerBorrador("p1", "c1")).toBe("Pidió precios.")
  })

  it("se borran si entra otra persona", () => {
    limpiarSesion()
    useAuthStore.getState().setPerfil({ id: "p2" } as never)
    expect(notas()).toBeNull()
  })
})
