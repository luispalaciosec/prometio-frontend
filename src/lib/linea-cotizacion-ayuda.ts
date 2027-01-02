export const AYUDA_DESCRIPCION_MEDIDA =
  "La primera línea es el nombre del servicio. Escribe cada punto en su propia línea con «- » y los subtítulos terminados en «:». El PDF respeta ese orden."

export const textoGuardarLinea = (modo: "alta" | "edicion", ocupado: boolean) =>
  modo === "alta" ? (ocupado ? "Agregando…" : "Agregar línea") : ocupado ? "Guardando…" : "Guardar"
