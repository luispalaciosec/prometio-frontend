import { useEffect, useState } from "react"

import { ArmazonPaso } from "@/components/puesta-en-marcha/ArmazonPaso"
import { CargaPaso } from "@/components/puesta-en-marcha/CargaPaso"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { usePuestaEnMarcha } from "@/hooks/use-puesta-en-marcha"
import { useRegional } from "@/hooks/use-regional"
import { getConfiguracionGeneral, updateParametrosGenerales } from "@/lib/config-api"
import { campoModulo, MODULOS, modulosDesde, type ClaveModulo, type EstadoModulos } from "@/lib/modulos"
import { setModulos } from "@/lib/modulos-store"
import { propuestaPorUso } from "@/lib/propuesta-por-uso"
import { setVendeAPersonas } from "@/lib/vende-a-personas-store"
import type { ParametrosGeneralesUpdate } from "@/types/configuracion-general"

type Clave = ClaveModulo | "personas"
type Encendidos = EstadoModulos & { personas: boolean }

/** En el orden en que se preguntan: primero lo que cambia cómo se vende. */
const PREGUNTAS: Record<Clave, { pregunta: string; ayuda: string }> = {
  personas: {
    pregunta: "¿Le vendes a personas, sin una empresa de por medio?",
    ayuda: "Podrás registrar una venta a una persona sin anotar ninguna empresa.",
  },
  proveedores: {
    pregunta: "¿Compras a otros lo que vendes o subcontratas parte del trabajo?",
    ayuda: "Anotas lo que te cuesta y prometIO le suma tu ganancia en la cotización.",
  },
  linkedin: {
    pregunta: "¿Buscas clientes en LinkedIn?",
    ayuda: "Encuentra personas en LinkedIn y completa los datos de tus contactos.",
  },
  medicion_ads: {
    pregunta: "¿Quieres saber qué anuncios te traen clientes por tu página web?",
    ayuda: "Avisa a Meta y a Google Analytics cuando alguien llena tu formulario.",
  },
  atribucion: {
    pregunta: "¿Quieres comparar lo que gastas en anuncios con los clientes que te traen?",
    ayuda: "Ves cuánto te cuesta conseguir cada cliente nuevo.",
  },
  seo: {
    pregunta: "¿Quieres revisar cómo aparece una página web en Google?",
    ayuda: "La tuya o la de un cliente: prometIO prepara un informe con lo que se puede mejorar.",
  },
  contifico: {
    pregunta: "¿Facturas con Contífico?",
    ayuda: "Ves tus facturas en prometIO y mides tus metas con lo facturado.",
  },
  medios: {
    pregunta: "¿Compras publicidad para tus clientes y la incluyes en tus facturas?",
    ayuda: "Separa ese dinero de lo que de verdad vende tu empresa.",
  },
  tv: {
    pregunta: "¿Quieres mostrar tus ventas en una pantalla de la oficina?",
    ayuda: "Un panel grande con el avance del equipo, para dejarlo siempre a la vista.",
  },
  salud: {
    pregunta: "¿Quieres vigilar que prometIO siga conectado con tus otros programas?",
    ayuda: "Una pantalla que muestra si cada conexión funciona. Suele usarla quien instaló prometIO.",
  },
}
const CLAVES = Object.keys(PREGUNTAS) as Clave[]

export function PasoModulos() {
  const { pais } = useRegional()
  const { datos } = usePuestaEnMarcha()
  // `guardado`: lo que dice el servidor. `inicial`: con lo que llegó marcado, propuesta incluida.
  const [estado, setEstado] = useState<{
    guardado: Encendidos
    inicial: Encendidos
    elegido: Encendidos
    conPropuesta: boolean
  } | null>(null)
  const [fallo, setFallo] = useState(false)
  const [intento, setIntento] = useState(0)
  const confirmado = datos?.pasos.find((p) => p.clave === "modulos")?.estado === "listo"
  const respuestas = confirmado ? null : (datos?.respuestas ?? null)

  useEffect(() => {
    let vigente = true
    getConfiguracionGeneral()
      .then((config) => {
        if (!vigente) {
          return
        }
        const guardado = { ...modulosDesde(config), personas: config?.vende_a_personas === true }
        const propuesta = respuestas && propuestaPorUso(respuestas)
        const claves: Clave[] = propuesta
          ? [...propuesta.modulos, ...(propuesta.vendeAPersonas ? (["personas"] as const) : [])]
          : []
        // Solo suma: lo que ya estaba encendido no se apaga por una respuesta.
        const inicial = { ...guardado, ...Object.fromEntries(claves.map((clave) => [clave, true])) }
        setEstado({ guardado, inicial, elegido: inicial, conPropuesta: claves.length > 0 })
      })
      .catch(() => vigente && setFallo(true))
    return () => {
      vigente = false
    }
    // La propuesta se arma una vez, al entrar: confirmar o una lectura posterior no cambia lo que está marcado.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intento])

  if (!estado) {
    return (
      <CargaPaso
        fallo={fallo}
        alReintentar={() => {
          setFallo(false)
          setIntento((n) => n + 1)
        }}
      />
    )
  }

  const { guardado, inicial, elegido, conPropuesta } = estado
  const visibles = CLAVES.filter((clave) => {
    if (clave === "contifico") {
      return pais === "EC"
    }
    return clave !== "medios" || (pais === "EC" && elegido.contifico)
  })
  const difieren = (a: Encendidos) => visibles.filter((clave) => elegido[clave] !== a[clave])

  async function guardar() {
    const cambios = difieren(guardado)
    if (cambios.length > 0) {
      const cuerpo: ParametrosGeneralesUpdate = Object.fromEntries(
        cambios.map((clave) => [clave === "personas" ? "vende_a_personas" : campoModulo(clave), elegido[clave]]),
      )
      await updateParametrosGenerales(cuerpo)
    }
    // Lo que no se ve no se envía: queda como estaba.
    const final = { ...guardado, ...Object.fromEntries(cambios.map((clave) => [clave, elegido[clave]])) }
    setEstado((prev) => prev && { ...prev, guardado: final, inicial: final })
    setModulos(Object.fromEntries(MODULOS.map(({ clave }) => [clave, final[clave]])))
    setVendeAPersonas(final.personas)
  }

  return (
    <ArmazonPaso
      titulo="Qué usas"
      ayuda={
        conPropuesta
          ? "Te marcamos esto por lo que nos contaste. Cambia lo que quieras."
          : "Enciende solo lo que tu empresa usa. Lo demás no aparece en el menú."
      }
      sinCambios="queda encendido lo que ves marcado. Puedes cambiarlo cuando quieras en Configuración."
      alContinuar={guardar}
      sinGuardar={difieren(inicial).length > 0}
    >
      <div className="divide-y divide-border border-y border-border">
        {visibles.map((clave) => {
          const id = `usa-${clave}`
          return (
            <div key={clave} className="flex items-start gap-3 py-4">
              <Switch
                id={id}
                className="mt-0.5"
                checked={elegido[clave]}
                aria-describedby={`${id}-ayuda`}
                onCheckedChange={(valor) =>
                  setEstado((prev) => prev && { ...prev, elegido: { ...prev.elegido, [clave]: valor } })
                }
              />
              <div className="min-w-0 flex-1 space-y-1">
                <Label htmlFor={id} className="text-ui-medium leading-snug">
                  {PREGUNTAS[clave].pregunta}
                </Label>
                <p id={`${id}-ayuda`} className="text-pretty text-kicker">
                  {PREGUNTAS[clave].ayuda}
                </p>
              </div>
            </div>
          )
        })}
      </div>
    </ArmazonPaso>
  )
}
