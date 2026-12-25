import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { BrowserRouter, Link, Route, Routes } from "react-router-dom"
import { beforeEach, describe, expect, it } from "vitest"

import { AvisoSalida } from "@/components/aviso-salida"

function montar(activo: boolean) {
  return render(
    <BrowserRouter>
      <Routes>
        <Route
          path="/editar"
          element={
            <>
              <p>editor</p>
              <Link to="/otra?x=1">Otra</Link>
              <AvisoSalida activo={activo} />
            </>
          }
        />
        <Route path="/otra" element={<p>otra pantalla</p>} />
        <Route path="/antes" element={<Link to="/editar">Editar</Link>} />
      </Routes>
    </BrowserRouter>,
  )
}

const recargar = () => {
  const evento = new Event("beforeunload", { cancelable: true })
  window.dispatchEvent(evento)
  return evento.defaultPrevented
}

describe("AvisoSalida", () => {
  beforeEach(() => window.history.replaceState(null, "", "/editar"))

  it("sin cambios deja salir", async () => {
    montar(false)
    expect(recargar()).toBe(false)
    fireEvent.click(screen.getByText("Otra"))
    expect(await screen.findByText("otra pantalla")).toBeTruthy()
  })

  it("con cambios pregunta: quedarse o salir a donde se iba", async () => {
    montar(true)
    expect(recargar()).toBe(true)
    fireEvent.click(screen.getByText("Otra"))
    fireEvent.click(await screen.findByRole("button", { name: "Seguir editando" }))
    expect(screen.getByText("editor")).toBeTruthy()
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())

    fireEvent.click(screen.getByText("Otra"))
    fireEvent.click(await screen.findByRole("button", { name: "Salir sin guardar" }))
    expect(await screen.findByText("otra pantalla")).toBeTruthy()
    expect(window.location.search).toBe("?x=1")
  })

  it("el botón Atrás del navegador también pregunta", async () => {
    window.history.replaceState(null, "", "/antes")
    montar(true)
    fireEvent.click(screen.getByText("Editar"))
    await screen.findByText("editor")

    await act(async () => window.history.back())
    expect(await screen.findByRole("dialog")).toBeTruthy()
    expect(screen.getByText("editor")).toBeTruthy()
    await waitFor(() => expect(window.location.pathname).toBe("/editar"))

    fireEvent.click(screen.getByRole("button", { name: "Salir sin guardar" }))
    expect(await screen.findByText("Editar")).toBeTruthy()
  })
})
