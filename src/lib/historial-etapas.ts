/** "menos de un día", "1 día", "12 días". Con `minimo` (carga inicial) el número es un piso, no un dato exacto. */
export function formatDiasEnEtapa(dias: number, minimo = false): string {
  if (dias < 1) {
    return minimo ? "al menos unas horas" : "menos de un día"
  }
  const n = minimo ? Math.floor(dias) : Math.round(dias)
  const texto = `${n} ${n === 1 ? "día" : "días"}`
  return minimo ? `al menos ${texto}` : texto
}
