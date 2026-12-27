import { useEffect, useRef, useState } from "react"
import { Link } from "react-router-dom"

import { CampoMontoTexto } from "@/components/campo-monto-texto"
import { ArmazonPaso } from "@/components/puesta-en-marcha/ArmazonPaso"
import { CargaPaso } from "@/components/puesta-en-marcha/CargaPaso"
import { Label } from "@/components/ui/label"
import { usePasoActual } from "@/hooks/use-paso-actual"
import { ApiError } from "@/lib/api-client"
import { createMetaComercial, listMetasComerciales, updateMetaComercial } from "@/lib/api/meta-comercial"
import { getConfiguracionGeneral, updateParametrosGenerales } from "@/lib/config-api"
import { esMetaVigente, rangoMensual } from "@/lib/meta-comercial"
import { moduloActivo } from "@/lib/modulos"
import { leerMonto, mensajeMonto, textoEditableMonto } from "@/lib/monto-escrito"
import { formatMoney, hoyEmpresa, localeEmpresa, regionalDesde, type Regional } from "@/lib/regional"
import type { MetaComercial } from "@/types/meta-comercial"

const PARTES = 2
const CAMBIO_AL_GUARDAR = "Cambiaste algo mientras se guardaba. Continúa otra vez para guardarlo."

export function PasoMeta() {
  const { parte } = usePasoActual(PARTES)
  return parte === 1 ? <CuantoVender /> : <VentaGrande />
}

// ---- Parte 1: la meta del mes ----------------------------------------------------------------------------------

const ID_META = "meta-monto"

/**
 * La meta mensual de toda la empresa que cubre `hoy`: es la que cuenta para el paso y la que se edita. `hoy` se fija
 * al cargar, para que el mes que se muestra, el que se busca y el que se guarda sean el mismo aunque cambie mientras.
 */
function metaDelDia(filas: MetaComercial[], hoy: string): MetaComercial | null {
  return filas.find((m) => m.periodo_tipo === "mensual" && m.perfil_id === null && esMetaVigente(m, hoy)) ?? null
}

const leerMetas = () => listMetasComerciales({ periodo_tipo: "mensual" })

/**
 * Deja la meta en `monto`. El servidor acepta dos metas del mismo mes, así que siempre se mira antes de crear, y otra
 * vez si se pierde la respuesta: pudo quedar creada.
 */
async function guardarMeta(monto: number, hoy: string): Promise<void> {
  const actual = metaDelDia(await leerMetas(), hoy)
  if (actual) {
    if (actual.monto !== monto) {
      await updateMetaComercial(actual.id, monto)
    }
    return
  }
  try {
    await createMetaComercial({
      perfil_id: null,
      periodo_tipo: "mensual",
      ...rangoMensual(hoy.slice(0, 7)),
      monto,
    })
  } catch (error) {
    if (error instanceof ApiError && error.status < 500) {
      throw error
    }
    let creada: MetaComercial | null
    try {
      creada = metaDelDia(await leerMetas(), hoy)
    } catch {
      throw new Error("No pudimos confirmar si tu meta quedó guardada. Continúa otra vez: primero miramos si ya está.")
    }
    if (creada?.monto !== monto) {
      throw error
    }
  }
}

/** `siguiente`: 0 es el mes de `hoy`; 1, el que viene. */
function nombreDelMes(hoy: string, reg: Regional, siguiente = 0): string {
  const [anio, mes] = hoy.split("-").map(Number)
  return new Date(anio, mes - 1 + siguiente, 1).toLocaleDateString(localeEmpresa(reg), { month: "long" })
}

function CuantoVender() {
  const [estado, setEstado] = useState<{ reg: Regional; hoy: string; conContifico: boolean } | null>(null)
  /** `valor`: el número guardado; su texto puede leerse de dos formas (20.125 es «20,125»). */
  const [guardado, setGuardado] = useState<{ texto: string; valor: number | null }>({ texto: "", valor: null })
  const [texto, setTexto] = useState("")
  const ultimo = useRef("")
  const [problema, setProblema] = useState<string | null>(null)
  const [fallo, setFallo] = useState(false)
  const [intento, setIntento] = useState(0)

  useEffect(() => {
    let vigente = true
    Promise.all([leerMetas(), getConfiguracionGeneral()])
      .then(([filas, config]) => {
        if (!vigente) {
          return
        }
        if (!config) {
          setFallo(true)
          return
        }
        const reg = regionalDesde(config)
        const hoy = hoyEmpresa(reg)
        const meta = metaDelDia(filas, hoy)
        const inicial = meta ? textoEditableMonto(meta.monto, reg) : ""
        ultimo.current = inicial
        setGuardado({ texto: inicial, valor: meta?.monto ?? null })
        setTexto(inicial)
        setEstado({ reg, hoy, conContifico: moduloActivo(config, "contifico") })
      })
      .catch(() => vigente && setFallo(true))
    return () => {
      vigente = false
    }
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

  const { reg, hoy, conContifico } = estado
  const mes = nombreDelMes(hoy, reg)

  async function guardar(): Promise<void | false> {
    const sinTocar = texto === guardado.texto
    const valor = sinTocar ? guardado.valor : leerMonto(texto, reg).valor
    if (valor === null || valor <= 0) {
      setProblema((valor === null && mensajeMonto(texto, reg)) || "El monto tiene que ser un número mayor a cero.")
      document.getElementById(ID_META)?.focus()
      return false
    }
    if (sinTocar) {
      return
    }
    await guardarMeta(valor, hoy)
    setGuardado({ texto, valor })
    if (ultimo.current !== texto) {
      throw new Error(CAMBIO_AL_GUARDAR)
    }
  }

  return (
    <ArmazonPaso
      titulo="Tu meta"
      ayuda={`Escribe cuánto quieres vender en ${mes}. En Bienvenida verás cuánto llevas.`}
      sinCambios={guardado.valor ? `tu meta de ${mes} queda como está.` : "no se guarda ninguna meta. Escribe un monto o pulsa «Lo hago después»."}
      alContinuar={guardar}
      parte={1}
      partes={PARTES}
      sinGuardar={texto !== guardado.texto}
    >
      <div className="flex flex-col gap-2 [&>input]:max-w-56">
        <Label htmlFor={ID_META} className="leading-snug">
          {`Meta de ${mes} para toda la empresa (${reg.moneda})`}
        </Label>
        <CampoMontoTexto
          id={ID_META}
          value={texto}
          onChange={(valor) => {
            ultimo.current = valor
            setTexto(valor)
            setProblema(null)
          }}
          mensaje={problema}
          describedBy={`${ID_META}-ayuda`}
          required
        />
        <p id={`${ID_META}-ayuda`} className="max-w-[65ch] text-pretty text-kicker">
          {conContifico
            ? `Se compara con lo que facturas en Contífico durante el mes, sin ${reg.nombre_impuesto}.`
            : `Se compara con tus ventas ganadas del mes, sin ${reg.nombre_impuesto}.`}
        </p>
        <p className="max-w-[65ch] text-pretty text-kicker">
          {`Vale solo para ${mes}. La de ${nombreDelMes(hoy, reg, 1)} la pones en `}
          <Link
            to="/configuracion/meta-comercial"
            className="text-foreground underline underline-offset-4 hover:no-underline"
          >
            Meta comercial
          </Link>
          .
        </p>
      </div>
    </ArmazonPaso>
  )
}

// ---- Parte 2: venta mediana y grande ---------------------------------------------------------------------------

type Tamano = "medio" | "alto"
type Textos = Record<Tamano, string>
const ID_TAMANO: Record<Tamano, string> = { medio: "meta-mediana", alto: "meta-grande" }

function VentaGrande() {
  const [reg, setReg] = useState<Regional | null>(null)
  const [guardado, setGuardado] = useState<{ textos: Textos; valores: Record<Tamano, number | null> }>({
    textos: { medio: "", alto: "" },
    valores: { medio: null, alto: null },
  })
  const [textos, setTextos] = useState<Textos>({ medio: "", alto: "" })
  const ultimo = useRef(textos)
  const [problemas, setProblemas] = useState<Partial<Textos>>({})
  const [fallo, setFallo] = useState(false)
  const [intento, setIntento] = useState(0)

  useEffect(() => {
    let vigente = true
    getConfiguracionGeneral()
      .then((config) => {
        if (!vigente) {
          return
        }
        if (!config) {
          setFallo(true)
          return
        }
        const regional = regionalDesde(config)
        const valores = { medio: config.score_monto_medio ?? null, alto: config.score_monto_alto ?? null }
        const escrito = (valor: number | null) => (valor === null ? "" : textoEditableMonto(valor, regional))
        const iniciales = { medio: escrito(valores.medio), alto: escrito(valores.alto) }
        ultimo.current = iniciales
        setGuardado({ textos: iniciales, valores })
        setTextos(iniciales)
        setReg(regional)
      })
      .catch(() => vigente && setFallo(true))
    return () => {
      vigente = false
    }
  }, [intento])

  if (!reg) {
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

  const regional = reg
  const cambio = textos.medio !== guardado.textos.medio || textos.alto !== guardado.textos.alto

  function escribir(campo: Tamano, texto: string) {
    ultimo.current = { ...ultimo.current, [campo]: texto }
    setTextos(ultimo.current)
    // El problema es de la pareja: al corregir uno, el mensaje del otro también deja de valer.
    setProblemas({})
  }

  async function guardar(): Promise<void | false> {
    if (!cambio) {
      return
    }
    const leer = (campo: Tamano) =>
      textos[campo] === guardado.textos[campo] ? guardado.valores[campo] : leerMonto(textos[campo], regional).valor
    const valores = { medio: leer("medio"), alto: leer("alto") }
    const encontrados: Partial<Textos> = {}
    for (const campo of ["medio", "alto"] as const) {
      const ilegible = valores[campo] === null ? mensajeMonto(textos[campo], regional) : null
      if (ilegible) {
        encontrados[campo] = ilegible
      }
    }
    if (!encontrados.medio && !encontrados.alto) {
      if ((valores.medio === null) !== (valores.alto === null)) {
        encontrados[valores.medio === null ? "medio" : "alto"] = "Escribe los dos montos o deja los dos vacíos."
      } else if (
        valores.medio !== null &&
        valores.alto !== null &&
        (valores.medio <= 0 || valores.medio >= valores.alto)
      ) {
        encontrados.medio = "La venta mediana tiene que ser mayor que 0 y menor que la venta grande."
      }
    }
    setProblemas(encontrados)
    const primero = encontrados.medio ? "medio" : encontrados.alto ? "alto" : null
    if (primero) {
      document.getElementById(ID_TAMANO[primero])?.focus()
      return false
    }
    await updateParametrosGenerales({ score_monto_medio: valores.medio, score_monto_alto: valores.alto })
    setGuardado({ textos, valores })
    if (ultimo.current.medio !== textos.medio || ultimo.current.alto !== textos.alto) {
      throw new Error(CAMBIO_AL_GUARDAR)
    }
  }

  const campo = (clave: Tamano, etiqueta: string) => (
    <div className="flex min-w-0 flex-col gap-2 [&>input]:max-w-56">
      <Label htmlFor={ID_TAMANO[clave]} className="leading-snug">
        {`${etiqueta} (${regional.moneda})`}
      </Label>
      <CampoMontoTexto
        id={ID_TAMANO[clave]}
        value={textos[clave]}
        onChange={(texto) => escribir(clave, texto)}
        mensaje={problemas[clave] ?? null}
        describedBy="meta-tamano-ayuda"
      />
    </div>
  )

  return (
    <ArmazonPaso
      titulo="Qué es una venta grande para ti"
      ayuda="Es opcional. prometIO da un puntaje a cada venta para que sepas cuál atender primero, y las más grandes suman más."
      sinCambios={guardado.valores.medio === null ? "los dos montos quedan vacíos." : "quedan los montos que ves aquí."}
      alContinuar={guardar}
      parte={2}
      partes={PARTES}
      sinGuardar={cambio}
    >
      <div className="grid items-start gap-4 sm:grid-cols-2">
        {campo("medio", "Venta mediana desde")}
        {campo("alto", "Venta grande desde")}
      </div>
      <p id="meta-tamano-ayuda" className="mt-3 max-w-[65ch] text-pretty text-kicker">
        {regional.moneda === "USD"
          ? `Con los dos vacíos se usan ${formatMoney(500, regional)} y ${formatMoney(2000, regional)}.`
          : "Con los dos vacíos, el tamaño de la venta no cuenta. Si quieres que cuente, escribe cuánto es para ti una venta mediana y una grande."}
      </p>
    </ArmazonPaso>
  )
}
