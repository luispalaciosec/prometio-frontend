import { act, fireEvent, screen } from "@testing-library/react"

import { normalizarParaBusqueda } from "@/lib/lista-filtros"

type Fila = { nombre_completo: string; email_trabajo?: string | null; telefono_movil?: string | null }

/** `GET /contactos` como lo hace el servidor: `q` sin tildes en nombre, correo y teléfono, y `limite`. */
export const rutaContactos = (filas: Fila[]) => (_: unknown, busqueda: URLSearchParams) => {
  const q = normalizarParaBusqueda(busqueda.get("q") ?? "")
  const limite = Number(busqueda.get("limite")) || filas.length
  return {
    json: filas
      .filter((f) => [f.nombre_completo, f.email_trabajo, f.telefono_movil].some((d) => normalizarParaBusqueda(d ?? "").includes(q)))
      .slice(0, limite),
  }
}

/** El campo de `ContactoBuscador`: escribible si no hay nadie elegido; si lo hay, un botón con su nombre. */
export const campoContacto = () =>
  screen.queryByRole("combobox", { name: "Contacto" }) ?? screen.getByRole("button", { name: /^Contacto: / })

/** Abre el buscador (también con alguien ya elegido) y elige por nombre, sin escribir. */
export async function elegirContacto(nombre: string) {
  const campo = campoContacto()
  if (campo.tagName === "BUTTON") {
    fireEvent.click(campo)
  }
  act(() => screen.getByRole("combobox", { name: "Contacto" }).focus())
  const opcion = await screen.findByRole("option", { name: new RegExp(`^${nombre}`) })
  await act(async () => void fireEvent.click(opcion))
}
