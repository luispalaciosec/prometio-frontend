/** Quita comentarios conservando los saltos de línea (los números de línea de los hallazgos siguen siendo los reales). */
export function sinComentarios(codigo: string): string {
  let salida = ""
  let i = 0
  const n = codigo.length
  let comilla: string | null = null
  while (i < n) {
    const c = codigo[i]
    const siguiente = codigo[i + 1]
    if (comilla) {
      salida += c
      if (c === "\\") {
        salida += siguiente ?? ""
        i += 2
        continue
      }
      if (c === comilla) comilla = null
      i++
      continue
    }
    if (c === "/" && siguiente === "*") {
      const fin = codigo.indexOf("*/", i + 2)
      const bloque = codigo.slice(i, fin === -1 ? n : fin + 2)
      salida += bloque.replace(/[^\n]/g, "")
      i += bloque.length
      continue
    }
    if (c === "/" && siguiente === "/" && codigo[i - 1] !== ":") {
      while (i < n && codigo[i] !== "\n") i++
      continue
    }
    if (c === "<" && codigo.startsWith("<!--", i)) {
      const fin = codigo.indexOf("-->", i + 4)
      const bloque = codigo.slice(i, fin === -1 ? n : fin + 3)
      salida += bloque.replace(/[^\n]/g, "")
      i += bloque.length
      continue
    }
    // Comillas de cadenas; el apóstrofo suelto en texto JSX («L'») no abre cadena porque exigimos que cierre en la misma línea.
    if (c === '"' || c === "`" || c === "'") {
      const finLinea = c === "`" ? n : codigo.indexOf("\n", i)
      const cierre = codigo.indexOf(c, i + 1)
      if (cierre !== -1 && (c === "`" || cierre < (finLinea === -1 ? n : finLinea))) comilla = c
    }
    salida += c
    i++
  }
  return salida
}
