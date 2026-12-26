import { localeEmpresa } from "@/lib/regional"

/** ISO → valor de `<input type="datetime-local">` (hora local). */
export function toDatetimeLocalValue(iso: string | null): string {
  if (!iso) {
    return ""
  }
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) {
    return ""
  }
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** Vacío → null. Valor local → ISO. */
export function fromDatetimeLocalValue(raw: string): string | null {
  const trimmed = raw.trim()
  if (trimmed === "") {
    return null
  }
  const date = new Date(trimmed)
  if (Number.isNaN(date.getTime())) {
    throw new Error("fecha inválida")
  }
  return date.toISOString()
}

/** Fecha `YYYY-MM-DD` sin correr el día por zona horaria. */
export function formatDateOnly(isoDate: string | null | undefined): string {
  if (!isoDate) {
    return "—"
  }
  const [year, month, day] = isoDate.slice(0, 10).split("-").map(Number)
  if (!year || !month || !day) {
    return "—"
  }
  return new Date(year, month - 1, day).toLocaleDateString(localeEmpresa(), { dateStyle: "medium" })
}

/** «14–20 de diciembre de 2026»: dos días `YYYY-MM-DD`, sin repetir el mes ni el año que comparten. */
export function formatRangoDias(desde: string, hasta: string): string {
  return new Intl.DateTimeFormat(localeEmpresa(), {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).formatRange(new Date(`${desde}T00:00:00Z`), new Date(`${hasta}T00:00:00Z`))
}

export function formatDateTime(iso: string | null): string {
  if (!iso) {
    return "—"
  }
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) {
    return "—"
  }
  return date.toLocaleString(localeEmpresa(), {
    dateStyle: "short",
    timeStyle: "short",
  })
}

export function formatTimeOnly(iso: string | null): string {
  if (!iso) {
    return "—"
  }
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) {
    return "—"
  }
  return date.toLocaleTimeString(localeEmpresa(), { timeStyle: "short" })
}
