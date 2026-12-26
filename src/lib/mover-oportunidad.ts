/** Mover falló después de guardar el contacto o la actividad: se dice qué quedó y qué no. */
export function conLoGuardado(guardado: string, mensaje: string): string {
  return guardado ? `Quedó guardado: ${guardado}. La oportunidad no se movió: ${mensaje}` : mensaje
}
