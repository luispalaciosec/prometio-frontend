import type { Servicio } from "@/types/servicio"

export type WizardPaso = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8

export function pasosVisibles(
  draft: Pick<Servicio, "modelo_cobro" | "tiene_fases">,
  /** `false`: el paso de márgenes no tiene nada que pedir y se salta. */
  conPasoPrecio = true,
): WizardPaso[] {
  const pasos: WizardPaso[] = [1, 2, 3]
  if (draft.modelo_cobro === "fee_fijo" || draft.modelo_cobro === "fee_recurrente") {
    pasos.push(4)
  }
  if (draft.tiene_fases) {
    pasos.push(5)
  }
  if (conPasoPrecio) {
    pasos.push(6)
  }
  pasos.push(7, 8)
  return pasos
}

/** El paso 6 cambia de nombre cuando no hay márgenes que poner. */
export function tituloPaso(paso: WizardPaso, conProveedores: boolean, modelo?: Servicio["modelo_cobro"]): string {
  if (paso !== 6 || conProveedores) {
    return PASO_TITULO[paso]
  }
  // Por unidad, el precio ya se pidió en el modelo de cobro: aquí solo queda Contífico.
  return modelo === "por_unidad" ? "Producto en Contífico" : "Precio de catálogo"
}

export const PASO_TITULO: Record<WizardPaso, string> = {
  1: "Datos básicos",
  2: "Modelo de cobro",
  3: "Equipo y costeo",
  4: "Configuración de fee",
  5: "Fases",
  6: "Márgenes por defecto",
  7: "Documentos requeridos",
  8: "Revisión y publicación",
}
