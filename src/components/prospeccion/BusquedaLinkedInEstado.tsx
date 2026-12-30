import { useId, type RefObject } from "react"
import { CircleAlert, CircleCheck, Loader2, X } from "lucide-react"

import { Button } from "@/components/ui/button"
import type { ResumenBusqueda } from "@/hooks/use-busqueda-linkedin"
import type { ProspeccionLinkedinAvance } from "@/types/prospeccion-linkedin"

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`
const conPunto = (texto: string) => (/[.!?]$/.test(texto) ? texto : `${texto}.`)

function lineaDeAvance(avance: ProspeccionLinkedinAvance | null, empresa: string | null): string {
  if (avance?.fase === "revision") {
    if (!avance.total) {
      return "Revisando perfiles"
    }
    const guardados = avance.leads_nuevos
      ? ` · ${plural(avance.leads_nuevos, "lead guardado", "leads guardados")}`
      : ""
    return `Revisando perfiles: ${avance.revisados} de ${avance.total}${guardados}`
  }
  const nombre = avance?.buscando ?? empresa
  if (!nombre) {
    return "Empezando la búsqueda…"
  }
  if (avance ? avance.tipo === "empresa" : empresa) {
    return `Buscando personas en “${nombre}”`
  }
  const paso = avance?.paso && avance.pasos ? ` (${avance.paso} de ${avance.pasos})` : ""
  return `Buscando “${nombre}”${paso}`
}

function tituloDeResumen(resumen: ResumenBusqueda): string {
  if (resumen.sinConfirmar) {
    return "No se pudo confirmar que la búsqueda empezó."
  }
  if (resumen.estado === "fallida") {
    return "La búsqueda no se completó."
  }
  return resumen.leads_nuevos > 0
    ? `${plural(resumen.leads_nuevos, "lead nuevo", "leads nuevos")}.`
    : "La búsqueda terminó sin leads nuevos."
}

const motivoDeFalla = (resumen: ResumenBusqueda) =>
  conPunto(resumen.mensaje?.trim() || "Inténtalo de nuevo en unos minutos")

/** La barra mientras se busca y el resumen que queda al terminar. */
export function BusquedaLinkedInEstado({
  zonaRef,
  buscando,
  avance,
  empresa,
  resumen,
  miNombre,
  filtrados,
  onQuitarFiltros,
  onCerrar,
}: {
  /** Siempre en la página: recibe el foco cuando el botón pulsado se deshabilita o desaparece. */
  zonaRef: RefObject<HTMLDivElement>
  buscando: boolean
  /** `null` hasta la primera lectura de la búsqueda recién pedida. */
  avance: ProspeccionLinkedinAvance | null
  /** La empresa recién pedida, para nombrarla antes de esa lectura. */
  empresa: string | null
  resumen: ResumenBusqueda | null
  miNombre: string | undefined
  /** Leads de esta búsqueda a la vista con los filtros puestos; `null` si no se sabe, `undefined` si no hay nada que decir. */
  filtrados: number | null | undefined
  onQuitarFiltros: () => void
  onCerrar: () => void
}) {
  const tituloId = useId()
  const linea = lineaDeAvance(avance, empresa)
  const quien = (buscando ? avance : resumen)?.iniciada_por
  const otraPersona = quien && quien !== miNombre ? quien : null

  // Lo que se lee en voz alta cambia por fase, no con cada perfil.
  let anuncio = ""
  if (buscando) {
    anuncio = avance?.fase === "revision" ? "Revisando los perfiles encontrados" : linea
  } else if (resumen) {
    anuncio = tituloDeResumen(resumen)
    if (resumen.estado === "fallida") {
      anuncio += ` ${motivoDeFalla(resumen)}`
    }
  }

  const fallida = resumen?.estado === "fallida"
  const Icono = fallida ? CircleAlert : CircleCheck
  const hayOcultos =
    resumen != null &&
    resumen.leads_nuevos > 0 &&
    filtrados !== undefined &&
    (filtrados === null || filtrados < resumen.leads_nuevos)

  return (
    <div ref={zonaRef} tabIndex={-1} role="group" aria-label="Búsqueda en LinkedIn" className="outline-none">
      <p role="status" className="sr-only">
        {anuncio}
      </p>

      {buscando ? (
        <section aria-labelledby={tituloId} className="surface-card mb-6 p-4">
          <h2 id={tituloId} className="flex items-center gap-2 text-section">
            <Loader2
              className="size-4 shrink-0 animate-spin text-primary motion-reduce:animate-none"
              strokeWidth={1.75}
              aria-hidden
            />
            Buscando en LinkedIn
          </h2>
          <progress
            className="barra-avance mt-3"
            aria-labelledby={tituloId}
            max={100}
            value={avance?.porcentaje || undefined}
          />
          <p className="mt-3 text-ui break-words tabular-nums">{linea}</p>
          <p className="mt-1 text-kicker break-words">
            {otraPersona ? `La inició ${otraPersona}. ` : ""}
            Suele tardar unos minutos. Puedes salir de esta pantalla: la búsqueda sigue.
          </p>
        </section>
      ) : resumen ? (
        <section aria-labelledby={tituloId} className="surface-card mb-6 flex items-start gap-3 p-4">
          <Icono
            className={fallida ? "mt-0.5 size-5 shrink-0 text-destructive" : "mt-0.5 size-5 shrink-0 text-success"}
            strokeWidth={1.75}
            aria-hidden
          />
          <div className="min-w-0 flex-1 space-y-1">
            <h2 id={tituloId} className="text-section">
              {tituloDeResumen(resumen)}
            </h2>
            {fallida ? (
              <p className="text-ui break-words">{motivoDeFalla(resumen)}</p>
            ) : null}
            {hayOcultos ? (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <p className="text-ui">
                  {filtrados === null
                    ? "Tienes filtros puestos: puede que no los veas todos."
                    : `Con tus filtros ves ${filtrados}.`}
                </p>
                <Button type="button" variant="outline" size="sm" onClick={onQuitarFiltros}>
                  Quitar filtros
                </Button>
              </div>
            ) : null}
            {!fallida && resumen.mensaje ? (
              <p className="text-kicker break-words">{resumen.mensaje}</p>
            ) : null}
            {otraPersona ? <p className="text-kicker break-words">La inició {otraPersona}.</p> : null}
          </div>
          <Button type="button" variant="ghost" size="icon" aria-label="Cerrar resumen" onClick={onCerrar}>
            <X strokeWidth={1.75} aria-hidden />
          </Button>
        </section>
      ) : null}
    </div>
  )
}
