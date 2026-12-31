const HOSTS = ["claude.ai", "claude.com", "chatgpt.com"]

/** La dirección ya normalizada, solo si es de Claude o ChatGPT: https, sin usuario ni puerto. */
export function regresoAlPrograma(raw: unknown): string | null {
  if (typeof raw !== "string") return null
  try {
    const url = new URL(raw)
    const propia = url.protocol === "https:" && !url.username && !url.password && !url.port && HOSTS.includes(url.hostname)
    return propia ? url.href : null
  } catch {
    return null
  }
}

/** Sale de prometIO. Reemplaza la entrada del historial: «atrás» no debe volver a una solicitud ya respondida. */
export function abrirPrograma(url: string) {
  window.location.replace(url)
}
