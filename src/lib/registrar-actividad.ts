import { crearActividadUnaVez } from "@/lib/api/actividad"
import { formatDateTime } from "@/lib/datetime-local"

export const QUEDO_REGISTRADO = "Listo, quedó registrado."
export const SIN_ACTUALIZAR = "Ya quedó, pero la lista no se pudo actualizar. Recarga la página."

/** Crea la actividad y devuelve lo que se le dice a la persona. */
export async function registrarActividad(input: Parameters<typeof crearActividadUnaVez>[0]): Promise<string> {
  if ((await crearActividadUnaVez(input)) === "ya-estaba") {
    return "Esta actividad ya estaba guardada."
  }
  return input.reportada_en || !input.programada_para
    ? QUEDO_REGISTRADO
    : // La hora ya puede acabar en punto («9:00 a. m.»).
      `Listo, quedó agendado para ${formatDateTime(input.programada_para).replace(/\.$/, "")}.`
}
