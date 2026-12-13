/** Site key pública de respaldo (la de la primera instancia) — misma constante que `public/widget/prometio-form.js`. */
export const HCAPTCHA_SITE_KEY_RESPALDO = "0f7cabfa-c2ba-414e-ade0-2b2472222c96"

export const FORMULARIO_UTM_KEYS = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_content",
  "utm_term",
  "fclid",
  "fbclid",
  "gclid",
  "wbraid",
  "gbraid",
  "ttclid",
] as const

function apiBase(): string {
  const fromEnv = import.meta.env.VITE_API_URL?.replace(/\/$/, "")
  if (fromEnv) {
    return fromEnv
  }
  if (import.meta.env.DEV) {
    return "/api-backend"
  }
  throw new Error("Falta VITE_API_URL.")
}

export function formularioPostUrl(): string {
  return `${apiBase()}/formulario`
}

export function formularioMarcaUrl(): string {
  return `${apiBase()}/formulario/marca`
}

export type MarcaPublica = { nombre?: string | null; hcaptcha_site_key?: string }

/** Marca pública del formulario (sin sesión). Si falla, devuelve `{}` para que cada uso caiga a su valor de respaldo. */
export async function getMarcaPublica(): Promise<MarcaPublica> {
  try {
    const response = await fetch(formularioMarcaUrl())
    if (!response.ok) {
      return {}
    }
    const data = (await response.json()) as MarcaPublica
    return { nombre: data.nombre ?? null, hcaptcha_site_key: data.hcaptcha_site_key || undefined }
  } catch {
    return {}
  }
}

export function formularioCamposPublicUrl(): string {
  return `${apiBase()}/formulario/campos`
}

export function widgetScriptUrl(origin = typeof window !== "undefined" ? window.location.origin : ""): string {
  return `${origin}/widget/prometio-form.js`
}

export function formularioDemoUrl(origin = typeof window !== "undefined" ? window.location.origin : ""): string {
  return `${origin}/formulario-demo?api=${encodeURIComponent(formularioPostUrl())}`
}

export function buildSnippet(origin = typeof window !== "undefined" ? window.location.origin : ""): string {
  return `<script src="${widgetScriptUrl(origin)}"></script>
<prometio-formulario api="${formularioPostUrl()}"></prometio-formulario>`
}

export function dominioDe(url: string): string {
  try {
    return new URL(url).host
  } catch {
    return url
  }
}
