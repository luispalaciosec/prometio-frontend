/** A quién se le vende: la empresa o, si no hay, la persona. */
export function nombreCliente(o: {
  empresa: { nombre: string } | null
  contacto: { nombre_completo: string } | null
}): string {
  return o.empresa?.nombre ?? o.contacto?.nombre_completo ?? "Sin nombre"
}
