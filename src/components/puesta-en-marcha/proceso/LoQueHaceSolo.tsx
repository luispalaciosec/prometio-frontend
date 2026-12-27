import { useEffect, useState } from "react"
import { Link } from "react-router-dom"

import { CasillaConAyuda } from "@/components/etapas/CampoEtapa"
import { ArmazonPaso } from "@/components/puesta-en-marcha/ArmazonPaso"
import { CargaPaso } from "@/components/puesta-en-marcha/CargaPaso"
import { rutaPaso } from "@/hooks/use-paso-actual"
import { usePuestaEnMarcha } from "@/hooks/use-puesta-en-marcha"
import { getConfiguracionGeneral, updateParametrosGenerales } from "@/lib/config-api"
import { propuestaPorUso } from "@/lib/propuesta-por-uso"

type Casillas = { resumen_diario: boolean; contrato_al_ganar: boolean }
const CLAVES = ["resumen_diario", "contrato_al_ganar"] as const

/** Los textos de Configuración → Etapas (`AutomatismosEmpresa`). Allá la sección ya dice «al ganar»; aquí, la etiqueta. */
const TEXTOS: Record<(typeof CLAVES)[number], { etiqueta: string; ayuda: string }> = {
  resumen_diario: {
    etiqueta: "Enviar un resumen diario por correo",
    ayuda:
      "De lunes a viernes a partir de las 8:00, un solo correo por persona con lo que tiene que atender. Si no hay nada, no se envía.",
  },
  contrato_al_ganar: {
    etiqueta: "Al ganar una venta, marcar a la persona como cliente y pedir el contrato",
    ayuda:
      "El contrato se pide solo si la venta incluye un servicio recurrente: queda pendiente de completar.",
  },
}

export function LoQueHaceSolo({
  partes,
  sinPropuesta,
  alGuardar,
}: {
  partes: number
  /** Esta parte ya se guardó: se muestra lo guardado aunque el paso siga sin confirmar. */
  sinPropuesta: boolean
  alGuardar: () => void
}) {
  const { datos } = usePuestaEnMarcha()
  const confirmado = datos?.pasos.find((p) => p.clave === "proceso")?.estado === "listo"
  const respuestas = confirmado || sinPropuesta ? null : datos?.respuestas
  const [estado, setEstado] = useState<{
    guardado: Casillas
    inicial: Casillas
    elegido: Casillas
    conPropuesta: boolean
    /** Hora en que termina la atención a clientes nuevos. */
    fin: number
  } | null>(null)
  const [fallo, setFallo] = useState(false)
  const [intento, setIntento] = useState(0)

  useEffect(() => {
    let vigente = true
    getConfiguracionGeneral()
      .then((config) => {
        if (!vigente) {
          return
        }
        const guardado = {
          resumen_diario: config?.resumen_diario === true,
          contrato_al_ganar: config?.contrato_al_ganar === true,
        }
        const propuesta = respuestas ? propuestaPorUso(respuestas) : null
        // Solo suma: lo que ya estaba encendido no se apaga por una respuesta.
        const inicial = {
          resumen_diario: guardado.resumen_diario || propuesta?.resumenDiario === true,
          contrato_al_ganar: guardado.contrato_al_ganar || propuesta?.contratoAlGanar === true,
        }
        setEstado({
          guardado,
          inicial,
          elegido: inicial,
          conPropuesta: CLAVES.some((clave) => inicial[clave] !== guardado[clave]),
          fin: config?.lead_horario_fin ?? 18,
        })
      })
      .catch(() => vigente && setFallo(true))
    return () => {
      vigente = false
    }
    // La propuesta se arma una vez, al entrar: una lectura posterior no cambia lo que está marcado.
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

  const { guardado, inicial, elegido, conPropuesta, fin } = estado

  async function guardar() {
    const cambios = Object.fromEntries(
      CLAVES.filter((clave) => elegido[clave] !== guardado[clave]).map((clave) => [clave, elegido[clave]]),
    )
    if (Object.keys(cambios).length > 0) {
      await updateParametrosGenerales(cambios)
    }
    setEstado((prev) => prev && { ...prev, guardado: elegido, inicial: elegido })
    alGuardar()
  }

  return (
    <ArmazonPaso
      titulo="Qué quieres que prometIO haga solo"
      ayuda={
        conPropuesta
          ? "Te marcamos esto por lo que nos contaste. Cambia lo que quieras."
          : "Marca lo que prometIO puede hacer por ti sin que nadie se acuerde."
      }
      sinCambios="queda encendido lo que ves marcado."
      alContinuar={guardar}
      parte={3}
      partes={partes}
      sinGuardar={CLAVES.some((clave) => elegido[clave] !== inicial[clave])}
    >
      <div className="space-y-5">
        {CLAVES.map((clave) => (
          <div key={clave} className="space-y-3">
            <CasillaConAyuda
              id={`solo-${clave}`}
              etiqueta={TEXTOS[clave].etiqueta}
              ayuda={TEXTOS[clave].ayuda}
              marcada={elegido[clave]}
              onCambiar={(valor) =>
                setEstado((prev) => prev && { ...prev, elegido: { ...prev.elegido, [clave]: valor } })
              }
            />
            {clave === "resumen_diario" && elegido.resumen_diario && fin <= 8 ? (
              <p className="rounded-md bg-warning/15 px-3 py-2 text-ui">
                {`Así no saldría: tu horario de atención a clientes nuevos termina a las ${fin}:00 y el resumen sale entre las 8:00 y esa hora. Cámbialo en el paso `}
                <Link to={rutaPaso("leads")} className="underline underline-offset-4 hover:no-underline">
                  Tus clientes nuevos
                </Link>
                .
              </p>
            ) : null}
          </div>
        ))}
      </div>
    </ArmazonPaso>
  )
}
