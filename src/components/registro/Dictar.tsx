import { useEffect, useId, useRef, useState } from "react"
import { Mic, Square } from "lucide-react"

import { MensajeError } from "@/components/marca/MensajeError"
import { Button } from "@/components/ui/button"
import { localeEmpresa } from "@/lib/regional"

/** Lo que usamos del reconocimiento de voz del navegador: TypeScript no lo trae. */
type Reconocedor = {
  lang: string
  interimResults: boolean
  start: () => void
  stop: () => void
  abort: () => void
  onresult: ((evento: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: ((evento: { error: string }) => void) | null
  onend: (() => void) | null
}

function reconocimiento(): (new () => Reconocedor) | undefined {
  // Si el sitio no permite el micrófono, el botón fallaría siempre.
  const politica = (document as { featurePolicy?: { allowsFeature: (nombre: string) => boolean } }).featurePolicy
  if (politica && !politica.allowsFeature("microphone")) {
    return undefined
  }
  const w = window as { SpeechRecognition?: new () => Reconocedor; webkitSpeechRecognition?: new () => Reconocedor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition
}

function motivo(error: string): string | null {
  if (error === "aborted") {
    return null
  }
  if (error === "not-allowed" || error === "service-not-allowed") {
    return "Tu navegador no tiene permiso para usar el micrófono. Dáselo o escribe la nota."
  }
  return error === "no-speech" ? "No se oyó nada. Intenta de nuevo." : "No se pudo dictar. Escribe la nota."
}

/** Agrega al texto lo que la persona dice. Lo que se ve es lo que se guarda. Sin soporte no se dibuja. */
export function Dictar({ valor, onValor }: { valor: string; onValor: (valor: string) => void }) {
  const id = useId()
  const [Reconocimiento] = useState(() => reconocimiento())
  const [escuchando, setEscuchando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const activo = useRef<Reconocedor | null>(null)
  const actual = useRef({ valor, onValor })
  useEffect(() => {
    actual.current = { valor, onValor }
  })
  useEffect(() => () => activo.current?.abort(), [])

  if (!Reconocimiento) {
    return null
  }

  function empezar(nuevo: Reconocedor) {
    let base = actual.current.valor
    let escrito = base
    /** Cuántas frases ya están en `base`. */
    let desde = 0
    let oidas = 0
    nuevo.lang = localeEmpresa()
    nuevo.interimResults = true
    nuevo.onresult = ({ results }) => {
      // Se corrigió a mano mientras dictaba: se sigue a partir de eso.
      if (actual.current.valor !== escrito) {
        base = actual.current.valor
        desde = oidas
      }
      oidas = results.length
      const dicho = Array.from(results).slice(desde).map((frase) => frase[0].transcript).join("").trim()
      escrito = [base.trimEnd(), dicho].filter(Boolean).join(" ")
      actual.current.valor = escrito
      actual.current.onValor(escrito)
    }
    nuevo.onerror = ({ error: codigo }) => setError(motivo(codigo))
    nuevo.onend = () => {
      activo.current = null
      setEscuchando(false)
    }
    setError(null)
    try {
      nuevo.start()
      activo.current = nuevo
      setEscuchando(true)
    } catch {
      setError(motivo(""))
    }
  }

  const Icono = escuchando ? Square : Mic
  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-2.5">
        <Button
          type="button"
          variant={escuchando ? "secondary" : "outline"}
          className="size-11 shrink-0 p-0 sm:size-9"
          aria-label="Dictar la nota"
          aria-pressed={escuchando}
          aria-describedby={`${id}-ayuda`}
          onClick={() => (activo.current ? activo.current.stop() : empezar(new Reconocimiento()))}
        >
          <Icono className="size-4" strokeWidth={1.75} aria-hidden />
        </Button>
        <p id={`${id}-ayuda`} className="text-kicker text-pretty">
          {escuchando ? "Te escucho. Toca para terminar." : "Lo escribe tu navegador. prometIO no guarda el audio."}
        </p>
      </div>
      {error ? <MensajeError>{error}</MensajeError> : null}
    </div>
  )
}
