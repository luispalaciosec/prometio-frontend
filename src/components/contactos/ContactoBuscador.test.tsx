import { act, fireEvent, render, screen } from "@testing-library/react"
import { useState } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { ContactoBuscador } from "@/components/contactos/ContactoBuscador"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { listContactos } from "@/lib/api/contacto"
import { ApiError } from "@/lib/api-client"
import { escapeCierraLista } from "@/lib/lista-abierta"
import type { Contacto, ContactoElegido } from "@/types/contacto"

vi.mock("@/lib/api/contacto", () => ({ listContactos: vi.fn() }))

const persona = (id: string, nombre_completo: string, extra: Partial<Contacto> = {}) =>
  ({ id, nombre_completo, email_trabajo: null, telefono_movil: null, empresa_id: null, ...extra }) as Contacto
const ANAS = [
  persona("a1", "Ana Ruiz", { email_trabajo: "ana@uno.test", telefono_movil: "0991" }),
  persona("a2", "Ana Ruiz", { telefono_movil: "0992", empresa_id: "e1" }),
]
const VEINTE = Array.from({ length: 20 }, (_, i) => persona(`v${i}`, `Persona ${String(i).padStart(2, "0")}`))

const onElegir = vi.fn()
function Campo({
  inicial = null,
  ...resto
}: {
  inicial?: ContactoElegido | null
  opcionTodos?: string
  incluirInactivos?: boolean
  onNuevo?: (nombre: string) => void
}) {
  const [elegido, setElegido] = useState(inicial)
  return (
    <>
      <label htmlFor="c">Contacto</label>
      <ContactoBuscador
        id="c"
        elegido={elegido}
        onElegir={(contacto) => {
          onElegir(contacto)
          setElegido(contacto)
        }}
        {...resto}
      />
      <button type="button">Siguiente</button>
    </>
  )
}

/** Cada llamada queda esperando: la prueba decide cuándo y en qué orden responde. */
function pendientes() {
  const lista: { q?: string; llega: (filas: Contacto[]) => Promise<void>; falla: (e: unknown) => Promise<void> }[] = []
  vi.mocked(listContactos).mockImplementation(
    ({ q } = {}) =>
      new Promise((resolve, reject) =>
        lista.push({
          q,
          llega: (filas) => act(async () => resolve(filas)),
          falla: (e) => act(async () => reject(e)),
        }),
      ),
  )
  return lista
}
const campo = () => screen.getByRole("combobox", { name: "Contacto" }) as HTMLInputElement
const pasar = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)))
const abrir = async () => {
  act(() => campo().focus())
  await pasar(0)
}
const escribir = (value: string) => fireEvent.change(campo(), { target: { value } })
const tecla = (key: string, shiftKey = false) =>
  act(async () => void fireEvent.keyDown(document.activeElement!, { key, shiftKey }))
const activa = () => document.getElementById(campo().getAttribute("aria-activedescendant") ?? "")?.textContent
const reabrir = async (nombre: string) => {
  fireEvent.click(screen.getByRole("button", { name: `Contacto: ${nombre}` }))
  await pasar(50)
}
const opciones = () => screen.queryAllByRole("option").map((o) => o.textContent)
const estado = () => screen.getByRole("status").textContent

beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers()
  Element.prototype.scrollIntoView = vi.fn()
})
afterEach(() => vi.useRealTimers())

describe("ContactoBuscador", () => {
  it("no pide nada hasta abrirse; al abrir pide los primeros 20", async () => {
    vi.mocked(listContactos).mockResolvedValue(VEINTE)
    render(<Campo />)
    await pasar(1000)
    expect(listContactos).not.toHaveBeenCalled()
    await abrir()
    expect(listContactos).toHaveBeenCalledExactlyOnceWith({ q: "", limite: 20, incluir_inactivos: false })
    expect(opciones()).toHaveLength(20)
    expect(screen.getByText("Escribe más para afinar")).toBeTruthy()
    expect(estado()).toBe("20 resultados. Escribe más para afinar")
  })

  it("al escribir espera 300 ms desde la última letra y pide una sola vez", async () => {
    vi.mocked(listContactos).mockResolvedValue(ANAS)
    render(<Campo />)
    await abrir()
    escribir("a")
    await pasar(200)
    escribir("an")
    await pasar(299)
    expect(listContactos).toHaveBeenCalledTimes(1)
    await pasar(1)
    expect(listContactos).toHaveBeenCalledTimes(2)
    expect(listContactos).toHaveBeenLastCalledWith(expect.objectContaining({ q: "an" }))
    expect(screen.queryByText("Escribe más para afinar")).toBeNull()
  })

  it("una respuesta vieja que llega tarde no reemplaza a la nueva", async () => {
    const pedidos = pendientes()
    render(<Campo />)
    await abrir()
    escribir("be")
    await pasar(300)
    escribir("ana")
    await pasar(300)
    expect(pedidos.map((p) => p.q)).toEqual(["", "be", "ana"])
    await pedidos[2].llega([ANAS[0]])
    await pedidos[1].llega([persona("b", "Beto")])
    await pedidos[0].falla(new Error("tarde"))
    expect(opciones()).toEqual(["Ana Ruizana@uno.test"])
  })

  it("mientras busca no deja los resultados del texto anterior: Enter no elige a otra persona", async () => {
    const pedidos = pendientes()
    render(<Campo />)
    await abrir()
    expect(screen.getByText("Buscando…")).toBeTruthy()
    await pedidos[0].llega([persona("b", "Beto")])
    escribir("ana")
    expect(opciones()).toEqual([])
    expect(screen.getByText("Buscando…")).toBeTruthy()
    await tecla("Enter")
    expect(onElegir).not.toHaveBeenCalled()
  })

  it("dos personas con el mismo nombre se distinguen, y entrega el contacto completo", async () => {
    vi.mocked(listContactos).mockResolvedValue(ANAS)
    render(<Campo />)
    await abrir()
    expect(opciones()).toEqual(["Ana Ruizana@uno.test", "Ana Ruiz0992"])
    await tecla("ArrowDown")
    await tecla("Enter")
    expect(onElegir).toHaveBeenCalledExactlyOnceWith(ANAS[1])
    const elegido = screen.getByRole("button", { name: "Contacto: Ana Ruiz" })
    expect(document.activeElement).toBe(elegido)
  })

  it("si se encontró por el teléfono, muestra el teléfono", async () => {
    vi.mocked(listContactos).mockResolvedValue([ANAS[0]])
    render(<Campo />)
    await abrir()
    escribir("0991")
    await pasar(300)
    expect(opciones()).toEqual(["Ana Ruiz0991"])
  })

  it("respeta el orden del servidor y no vuelve a filtrar lo que devolvió", async () => {
    vi.mocked(listContactos).mockResolvedValue([persona("z", "Zoe"), persona("b", "Beto")])
    render(<Campo />)
    await abrir()
    escribir("xyz")
    await pasar(300)
    expect(opciones()).toEqual(["Zoe", "Beto"])
  })

  it("sin resultados lo dice, con y sin texto", async () => {
    vi.mocked(listContactos).mockResolvedValue([])
    render(<Campo />)
    await abrir()
    expect(estado()).toBe("Todavía no hay contactos")
    escribir("nadie")
    await pasar(300)
    expect(estado()).toBe("Ningún contacto coincide con «nadie»")
  })

  describe("si también puede ser alguien nuevo", () => {
    const onNuevo = vi.fn()
    const nuevo = (name = "Es alguien nuevo") => screen.queryByRole("button", { name })
    const CON_NOMBRE = "Es alguien nuevo: «Gabriela Nueva»"

    it("sin nadie que coincida lo ofrece en el resultado, con el nombre escrito, y es el único botón", async () => {
      vi.mocked(listContactos).mockResolvedValue([])
      render(<Campo onNuevo={onNuevo} />)
      await abrir()
      escribir(" Gabriela Nueva ")
      expect(screen.getByRole("listbox").textContent).not.toContain("Es alguien nuevo")
      await pasar(300)
      expect(screen.getByRole("listbox").contains(nuevo(CON_NOMBRE))).toBe(true)
      expect(screen.getAllByRole("button", { name: /^Es alguien nuevo/ })).toHaveLength(1)
      fireEvent.mouseDown(nuevo(CON_NOMBRE)!)
      fireEvent.click(nuevo(CON_NOMBRE)!)
      expect(onNuevo).toHaveBeenCalledExactlyOnceWith("Gabriela Nueva")
    })

    it("mientras busca, o si alguien coincide, el botón de abajo también lleva el nombre", async () => {
      vi.mocked(listContactos).mockResolvedValue(ANAS)
      render(<Campo onNuevo={onNuevo} />)
      fireEvent.click(nuevo()!)
      expect(onNuevo).toHaveBeenLastCalledWith("")
      await abrir()
      escribir("Ana Nueva")
      fireEvent.mouseDown(nuevo("Es alguien nuevo: «Ana Nueva»")!)
      fireEvent.click(nuevo("Es alguien nuevo: «Ana Nueva»")!)
      expect(onNuevo).toHaveBeenLastCalledWith("Ana Nueva")
    })

    it("si la búsqueda falla no dice que no existe, y se puede seguir", async () => {
      vi.mocked(listContactos).mockRejectedValue(new Error("x"))
      render(<Campo onNuevo={onNuevo} />)
      await abrir()
      escribir("Eva")
      await pasar(300)
      expect(screen.getByRole("listbox").textContent).not.toContain("Es alguien nuevo")
      expect(nuevo("Es alguien nuevo: «Eva»")).toBeTruthy()
    })

    it("la lista no flota: un toque en otro botón llega antes de que se cierre", async () => {
      vi.mocked(listContactos).mockResolvedValue(ANAS)
      render(<Campo onNuevo={onNuevo} />)
      await abrir()
      expect(screen.getByRole("listbox").className).not.toMatch(/absolute/)
      const siguiente = screen.getByRole("button", { name: "Siguiente" })
      fireEvent.mouseDown(siguiente)
      expect(screen.getByRole("listbox")).toBeTruthy()
      fireEvent.click(siguiente)
      expect(screen.queryByRole("listbox")).toBeNull()
    })

    it("con alguien elegido no se ofrece, y quien no lo pide sigue igual", async () => {
      vi.mocked(listContactos).mockResolvedValue([])
      const { unmount } = render(<Campo inicial={ANAS[0]} onNuevo={onNuevo} />)
      expect(nuevo()).toBeNull()
      unmount()
      render(<Campo />)
      await abrir()
      escribir("nadie")
      await pasar(300)
      expect(screen.queryByRole("button", { name: /alguien nuevo/ })).toBeNull()
      expect(screen.getByRole("listbox").className).toMatch(/absolute/)
    })
  })

  it("si falla, Tab llega a «Reintentar» y al usarlo el foco vuelve al campo", async () => {
    vi.mocked(listContactos)
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockRejectedValueOnce(new ApiError(503, "Intenta en un momento."))
      .mockResolvedValue(ANAS)
    render(<Campo />)
    await abrir()
    expect(estado()).toBe("No se pudieron buscar los contactos.")
    await tecla("Tab")
    const boton = screen.getByRole("button", { name: "Reintentar" })
    act(() => boton.focus())
    fireEvent.click(boton)
    expect(document.activeElement).toBe(campo())
    await pasar(0)
    expect(estado()).toBe("Intenta en un momento.")
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }))
    await pasar(0)
    expect(opciones()).toHaveLength(2)
  })

  it("quien ya estaba elegido se ve aunque no salga en la búsqueda, y Escape lo conserva", async () => {
    vi.mocked(listContactos).mockResolvedValue(ANAS)
    render(<Campo inicial={{ id: "viejo", nombre_completo: "Persona Inactiva" }} />)
    const elegido = () => screen.getByRole("button", { name: "Contacto: Persona Inactiva" })
    expect(listContactos).not.toHaveBeenCalled()
    fireEvent.click(elegido())
    await pasar(50)
    expect(document.activeElement).toBe(campo())
    await tecla("Escape")
    expect(document.activeElement).toBe(elegido())
    expect(onElegir).not.toHaveBeenCalled()
  })

  it("al quitarlo avisa con null y el foco queda en el campo, sin abrir la lista", async () => {
    render(<Campo inicial={{ id: "x", nombre_completo: "Ana" }} />)
    fireEvent.click(screen.getByRole("button", { name: "Quitar selección" }))
    expect(onElegir).toHaveBeenCalledExactlyOnceWith(null)
    expect(document.activeElement).toBe(campo())
    expect(screen.queryByRole("listbox")).toBeNull()
  })

  it("como filtro: «Todos» va primero sin texto, no se ofrece al buscar y quita el filtro", async () => {
    vi.mocked(listContactos).mockResolvedValue(ANAS)
    render(<Campo inicial={ANAS[0]} opcionTodos="Todos" incluirInactivos />)
    fireEvent.click(screen.getByRole("button", { name: "Contacto: Ana Ruiz" }))
    await pasar(50)
    expect(listContactos).toHaveBeenLastCalledWith({ q: "", limite: 20, incluir_inactivos: true })
    expect(opciones()[0]).toBe("Todos")
    escribir("to")
    expect(opciones()).toEqual([])
    escribir("")
    // Con alguien elegido no hay que quitar el filtro por accidente: «Todos» se elige con las flechas.
    await tecla("ArrowDown")
    await tecla("ArrowUp")
    await tecla("Enter")
    expect(onElegir).toHaveBeenCalledExactlyOnceWith(null)
    expect(campo().placeholder).toBe("Todos")
  })

  it.each([
    ["Tab", false, "Quitar selección"],
    ["Shift+Tab", true, "Contacto: Ana Ruiz"],
  ])("con alguien elegido y la lista abierta, %s sale desde el campo y no desde el inicio", async (_, shift, desde) => {
    vi.mocked(listContactos).mockResolvedValue(ANAS)
    render(<Campo inicial={ANAS[0]} />)
    await reabrir("Ana Ruiz")
    // El navegador mueve el foco desde quien lo tenga al terminar la tecla: el primero o el último botón del campo.
    expect(fireEvent.keyDown(campo(), { key: "Tab", shiftKey: shift })).toBe(true)
    expect(document.activeElement).toBe(screen.getByRole("button", { name: desde }))
    expect(screen.queryByRole("listbox")).toBeNull()
    expect(onElegir).not.toHaveBeenCalled()
  })

  it("al reabrir, la activa y marcada es la elegida: Enter no cambia nada", async () => {
    vi.mocked(listContactos).mockResolvedValue(ANAS)
    render(<Campo inicial={ANAS[1]} />)
    await reabrir("Ana Ruiz")
    expect(activa()).toBe("Ana Ruiz0992")
    const marcadas = screen.getAllByRole("option").filter((o) => o.querySelector("svg"))
    expect(marcadas.map((o) => o.textContent)).toEqual(["Ana Ruiz0992"])
    await tecla("Enter")
    expect(onElegir).not.toHaveBeenCalled()
    expect(screen.queryByRole("listbox")).toBeNull()
  })

  it("si la elegida no está entre los resultados, ninguna queda activa hasta usar las flechas", async () => {
    vi.mocked(listContactos).mockResolvedValue(ANAS)
    render(<Campo inicial={{ id: "viejo", nombre_completo: "Persona Inactiva" }} />)
    await reabrir("Persona Inactiva")
    expect(activa()).toBeUndefined()
    await tecla("Enter")
    expect(onElegir).not.toHaveBeenCalled()
    await tecla("ArrowDown")
    expect(activa()).toBe("Ana Ruizana@uno.test")
    await tecla("Enter")
    expect(onElegir).toHaveBeenCalledExactlyOnceWith(ANAS[0])
  })

  it("al escribir con alguien elegido, la activa vuelve a ser la primera", async () => {
    vi.mocked(listContactos).mockResolvedValue(ANAS)
    render(<Campo inicial={ANAS[1]} />)
    await reabrir("Ana Ruiz")
    escribir("ana")
    await pasar(300)
    expect(activa()).toBe("Ana Ruizana@uno.test")
  })

  it("como filtro, un Enter doble no lo quita, ni mientras busca ni con los resultados", async () => {
    const pedidos = pendientes()
    render(<Campo inicial={ANAS[1]} opcionTodos="Todos" />)
    await reabrir("Ana Ruiz")
    await tecla("Enter")
    expect(onElegir).not.toHaveBeenCalled()
    await pedidos.at(-1)!.llega(ANAS)
    await tecla("Enter")
    expect(onElegir).not.toHaveBeenCalled()
    expect(screen.getByRole("button", { name: "Contacto: Ana Ruiz" })).toBeTruthy()
  })

  it("dentro de un diálogo, Escape cierra primero la lista, también desde «Reintentar»", async () => {
    vi.mocked(listContactos).mockRejectedValue(new Error("x"))
    const cerrar = vi.fn()
    render(
      <Dialog open onOpenChange={cerrar}>
        <DialogContent onEscapeKeyDown={escapeCierraLista} aria-describedby={undefined}>
          <DialogTitle>Prueba</DialogTitle>
          <Campo />
        </DialogContent>
      </Dialog>,
    )
    await abrir()
    act(() => screen.getByRole("button", { name: "Reintentar" }).focus())
    await tecla("Escape")
    expect(screen.queryByRole("listbox")).toBeNull()
    expect(cerrar).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(campo())
    await tecla("Escape")
    expect(cerrar).toHaveBeenCalledTimes(1)
  })
})
