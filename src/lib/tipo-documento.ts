/** "PDF" o "DOCX" según la extensión de la URL de la plantilla (ignora `?v=`); null si no se reconoce. */
export function formatoPlantilla(url: string): string | null {
  let ruta = url
  try {
    ruta = new URL(url).pathname
  } catch {
    ruta = url.split("?")[0] ?? url
  }
  const extension = ruta.split(".").pop()?.toLowerCase()
  if (extension === "pdf") {
    return "PDF"
  }
  if (extension === "docx") {
    return "DOCX"
  }
  return null
}
