import { puedeVerEquipo } from "@/lib/pipeline-acceso"
import type { AccionCotizacion } from "@/lib/cotizacion-transiciones"
import type { Cotizacion } from "@/types/cotizacion"
import type { Perfil } from "@/types/perfil"

/** El cambio se guardó y solo falló volver a leer. */
export const SIN_PANTALLA = "Ya quedó, pero la pantalla no se actualizó. Recarga la página."

export const frases = (...partes: (string | null)[]) => partes.filter(Boolean).join(" ")

/**
 * Qué sigue después de pedir una aprobación. `aviso` es si salió el correo: sin él no se afirma nada. También viene en
 * falso si nadie más puede aprobar, así que a quien puede decidir no se le manda a buscar a su supervisor.
 */
export function quienAprueba(
  aviso: boolean | null | undefined,
  puedeAprobar: boolean,
  pronombre: "la" | "lo",
): string | null {
  if (aviso == null) {
    return null
  }
  if (aviso) {
    return "Le avisamos por correo a quien aprueba."
  }
  return puedeAprobar
    ? `Tú puedes aprobar${pronombre} aquí mismo.`
    : `Pídele a tu supervisor que ${pronombre} revise.`
}

export const quedoEsperando = (aviso: boolean | null | undefined, puedeAprobar: boolean, pronombre: "la" | "lo") =>
  frases("Quedó esperando aprobación.", quienAprueba(aviso, puedeAprobar, pronombre))

/** Después de decidir: si salió el correo a quien lleva la venta o hay que avisarle. */
export function avisoAlEjecutivo(aviso: boolean | null | undefined, esSuya: boolean): string | null {
  if (aviso == null || esSuya) {
    return null
  }
  return aviso ? "Le avisamos por correo a quien lleva la venta." : "Avísale a quien lleva la venta."
}

/** Lo que pasó de verdad: lo decide el estado que devolvió el servidor, no el botón. */
export function mensajeTransicion(
  accion: AccionCotizacion,
  fila: Pick<Cotizacion, "estado" | "aviso_enviado">,
  perfil: Perfil,
  ejecutivoId: string,
): string {
  const esSuya = perfil.id === ejecutivoId
  const aviso = avisoAlEjecutivo(fila.aviso_enviado, esSuya)
  switch (fila.estado) {
    case "preparacion":
      return quedoEsperando(fila.aviso_enviado, puedeVerEquipo(perfil), "la")
    case "enviada":
      return accion === "aprobar_preparacion"
        ? frases("Aprobada.", esSuya ? "Ya se la puedes mandar a tu cliente." : aviso)
        : "Quedó marcada como enviada."
    case "rechazada":
      return accion === "rechazar_preparacion"
        ? frases("No quedó aprobada.", aviso)
        : "Anotado: tu cliente no la aceptó."
    case "aprobada":
      return "Anotado: tu cliente la aceptó."
    case "vencida":
      return "Anotado: la cotización venció."
    case "por_facturar":
      return "Quedó por facturar."
    case "facturado":
      return "Quedó facturada."
    case "borrador":
      return "La cotización está en borrador."
  }
}
