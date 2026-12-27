import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { useState } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { SearchCombobox } from "@/components/ui/search-combobox"

const crear = vi.fn()

function Campo() {
  const [value, setValue] = useState("")
  return (
    <>
      <SearchCombobox
        id="proveedor"
        label="Proveedor"
        placeholder="Buscar"
        value={value}
        onChange={setValue}
        options={[{ value: "a", label: "Imprenta" }]}
        onCreateNew={crear}
        createNewLabel={(q) => `Crear proveedor «${q}»`}
      />
      <button type="button">Siguiente</button>
    </>
  )
}

const campo = () => screen.getByRole("combobox", { name: "Proveedor" }) as HTMLInputElement
const lista = () => screen.queryByRole("listbox")
const botonCrear = () => screen.getByRole("button", { name: "Crear proveedor «Nuevo»" })

/** jsdom no mueve el foco con Tab: se avisa la tecla y, si el destino sigue ahí, se enfoca. */
function tab(destino: () => HTMLElement) {
  fireEvent.keyDown(document.activeElement!, { key: "Tab" })
  const boton = destino()
  boton.focus()
  expect(document.activeElement).toBe(boton)
}

describe("SearchCombobox con teclado", () => {
  beforeEach(() => {
    crear.mockClear()
    render(<Campo />)
    fireEvent.focus(campo())
    campo().focus()
  })
  const buscar = (texto: string) => fireEvent.change(campo(), { target: { value: texto } })

  it("sin coincidencias, Tab llega al botón de crear y el texto sigue", () => {
    buscar("Nuevo")
    tab(botonCrear)
    expect(campo().value).toBe("Nuevo")
    // Enter y espacio en un botón nativo llegan como clic.
    fireEvent.click(botonCrear())
    expect(crear).toHaveBeenCalledWith("Nuevo")
    expect(lista()).toBeNull()
  })

  it("otro Tab, hacia fuera, cierra la lista sin crear nada", async () => {
    buscar("Nuevo")
    tab(botonCrear)
    fireEvent.keyDown(document.activeElement!, { key: "Tab" })
    fireEvent.blur(document.activeElement!, { relatedTarget: screen.getByRole("button", { name: "Siguiente" }) })
    // Sigue ahí hasta que el foco llega: quitar el botón antes lo haría caer al diálogo.
    expect(botonCrear()).toBeTruthy()
    await waitFor(() => expect(lista()).toBeNull())
    expect(campo().value).toBe("")
    expect(crear).not.toHaveBeenCalled()
  })

  it("con coincidencias, Tab cierra la lista", () => {
    buscar("Impr")
    fireEvent.keyDown(campo(), { key: "Tab" })
    expect(lista()).toBeNull()
  })

  it("con el ratón, elegir una opción y crear siguen funcionando", () => {
    buscar("Nuevo")
    // `mousedown` cancelado: el campo no pierde el foco antes del clic.
    expect(fireEvent.mouseDown(botonCrear())).toBe(false)
    fireEvent.click(botonCrear())
    expect(crear).toHaveBeenCalledWith("Nuevo")
    fireEvent.focus(campo())
    const opcion = screen.getByRole("option", { name: "Imprenta" })
    expect(fireEvent.mouseDown(opcion)).toBe(false)
    fireEvent.click(opcion)
    expect(screen.getByRole("button", { name: "Imprenta" })).toBeTruthy()
  })
})
