import { fireEvent, render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { OportunidadDetalle } from "@/components/pipeline/OportunidadDetalle"
import { OportunidadEditarDialog } from "@/components/pipeline/OportunidadEditarDialog"
import { elegirOpcion, escribir, OPORTUNIDAD } from "@/test/mover"
import { sinRegional } from "@/test/regional"
import type { CampoOportunidad } from "@/types/requisitos"

const campo = (clave: string, etiqueta: string, tipo: CampoOportunidad["tipo"], extra = {}): CampoOportunidad => ({
  id: clave, clave, etiqueta, tipo, opciones: [], orden: 1, activo: true, ...extra,
})
const CAMPOS = [
  campo("dolor", "Qué le duele", "texto"),
  campo("cupo", "Cupo", "numero"),
  campo("limite", "Fecha límite", "fecha"),
  campo("urgencia", "Urgencia", "lista", { opciones: ["Alta", "Baja"] }),
  campo("viejo", "Campo viejo", "texto", { activo: false }),
  campo("vacio", "Campo viejo vacío", "texto", { activo: false }),
]
const oportunidad = {
  ...OPORTUNIDAD,
  propiedades_custom: { dolor: "Pierde tiempo", cupo: 1500.5, limite: "2030-02-01", viejo: "Dato anterior" },
}

beforeEach(() => sinRegional())

describe("campos propios en la ficha", () => {
  it("muestra los activos y los desactivados que tienen valor", () => {
    render(
      <OportunidadDetalle
        oportunidad={oportunidad}
        etapaNombre="Inicio"
        campos={CAMPOS}
        servicios={[]}
        causaPrincipal={null}
        causaSecundaria={null}
        puedeAjustarProbabilidad={false}
        onGuardarProbabilidad={vi.fn()}
      />,
    )
    const valor = (etiqueta: string) => screen.getByText(etiqueta).closest("div")!.querySelector("dd")!.textContent
    expect(valor("Qué le duele")).toBe("Pierde tiempo")
    expect(valor("Cupo")).toBe("1.500,5")
    expect(valor("Fecha límite")).toContain("2030")
    expect(valor("Urgencia")).toBe("Sin definir")
    expect(valor("Campo viejo")).toBe("Dato anterior")
    expect(screen.queryByText("Campo viejo vacío")).toBeNull()
  })

  function editar() {
    const onConfirm = vi.fn()
    render(
      <OportunidadEditarDialog
        open
        enviando={false}
        oportunidad={oportunidad}
        campos={CAMPOS}
        contactos={[]}
        empresas={[]}
        categorias={[]}
        onConfirm={onConfirm}
        onCancel={() => {}}
      />,
    )
    return onConfirm
  }
  const guardar = () => fireEvent.click(screen.getByRole("button", { name: "Guardar" }))

  it("edita los activos y manda solo lo que cambió; vaciar borra", async () => {
    const onConfirm = editar()
    expect(screen.queryByLabelText("Campo viejo")).toBeNull()
    escribir("Qué le duele", "")
    escribir("Cupo", "20")
    await elegirOpcion("Urgencia", "Baja")
    guardar()
    expect(onConfirm.mock.calls[0][0].propiedades_custom).toEqual({ dolor: null, cupo: 20, urgencia: "Baja" })
  })

  it("sin cambios no manda campos propios (servidor anterior o sin la migración)", () => {
    const onConfirm = editar()
    guardar()
    expect(onConfirm.mock.calls[0][0]).not.toHaveProperty("propiedades_custom")
  })

  it("una fecha a medio escribir no borra la guardada", () => {
    const onConfirm = editar()
    escribir("Fecha límite", "")
    Object.defineProperty(screen.getByLabelText("Fecha límite"), "validity", { value: { badInput: true } })
    guardar()
    expect(onConfirm).not.toHaveBeenCalled()
    expect(screen.getByLabelText("Fecha límite").getAttribute("aria-invalid")).toBe("true")
  })

  it("un número que no se entiende no se guarda", () => {
    const onConfirm = editar()
    escribir("Cupo", "muchos")
    guardar()
    expect(onConfirm).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(screen.getByLabelText("Cupo"))
  })
})
