import { render, screen } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { expect, it } from "vitest"

import { TeQuedoPendiente } from "@/components/bienvenida/TeQuedoPendiente"
import { formatDateTime } from "@/lib/datetime-local"

const vencida = (i: number, extra: object = {}) => ({
  id: `a${i}`, tipo: "llamada", contacto_id: `c${i}`, contacto_nombre: `Persona ${i}`, oportunidad_id: null,
  responsable_id: "p1", programada_para: `2026-03-0${i}T15:00:00Z`, reportada_en: null, ...extra,
})
const montar = (filas: object[]) =>
  render(<MemoryRouter><TeQuedoPendiente vencidas={{ total: filas.length, filas } as never} /></MemoryRouter>)

it("dice con quién, qué y cuándo tocaba, hasta 5", () => {
  montar(Array.from({ length: 8 }, (_, i) => vencida(9 - i)))
  const items = screen.getAllByRole("listitem")
  expect(items).toHaveLength(5)
  expect(items[0].textContent).toContain("Persona 9")
  expect(items[0].textContent).toContain("Llamada")
  expect(items[0].textContent).toContain(`Tocaba: ${formatDateTime("2026-03-09T15:00:00Z")}`)
  // Sin número: el total no cuenta los clientes nuevos, que en Actividades sí salen.
  expect(screen.getByRole("link", { name: "Ver todo lo pendiente" }).getAttribute("href")).toBe("/agenda/actividades")
})

it("lleva a la venta; sin venta, al contacto", () => {
  montar([vencida(2, { oportunidad_id: "o1" }), vencida(1)])
  expect(screen.getByRole("link", { name: /Persona 2/ }).getAttribute("href")).toBe("/pipeline/o1")
  expect(screen.getByRole("link", { name: /Persona 1/ }).getAttribute("href")).toBe("/contactos/c1")
})

it("sin nada pendiente no aparece", () => {
  const { container } = montar([])
  expect(container.textContent).toBe("")
})
