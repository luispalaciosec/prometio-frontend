import { render, screen } from "@testing-library/react"
import { Wallet } from "lucide-react"
import { describe, expect, it } from "vitest"

import { KpiCard } from "@/components/kpi-card"

// El ajuste de tamaño es CSS (container query, ver `.kpi-valor` en index.css) y se comprobó en un navegador; aquí se
// cuida lo que lo alimenta: cuántos caracteres tiene el valor.
describe("KpiCard", () => {
  it("le pasa al CSS el largo del valor y no toca el valor", () => {
    render(<KpiCard title="Facturado" value="$1.234.567.890" icon={Wallet} tone="primary" />)
    const valor = screen.getByText("$1.234.567.890")
    expect(valor.style.getPropertyValue("--kpi-largo")).toBe("14")
    expect(valor.className).toContain("kpi-valor")
    expect(valor.parentElement?.className).toContain("kpi-columna")
  })

  it("en TV usa su variante, y un valor que no es texto queda sin ajuste", () => {
    render(<KpiCard title="TV" value="$9.202.000" icon={Wallet} tone="primary" density="tv" />)
    expect(screen.getByText("$9.202.000").className).toContain("kpi-valor-tv")
    render(<KpiCard title="Otro" value={<b>12</b>} icon={Wallet} tone="primary" />)
    expect(screen.getByText("12").parentElement?.style.getPropertyValue("--kpi-largo")).toBe("")
  })
})
