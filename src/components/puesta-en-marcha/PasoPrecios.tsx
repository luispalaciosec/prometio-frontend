import { useEffect, useRef, useState } from "react"
import { Link } from "react-router-dom"
import { toast } from "sonner"

import { CampoMontoTexto } from "@/components/campo-monto-texto"
import { MensajeError } from "@/components/marca/MensajeError"
import { ArmazonPaso } from "@/components/puesta-en-marcha/ArmazonPaso"
import { CargaPaso } from "@/components/puesta-en-marcha/CargaPaso"
import { FormTarifa, type BorradorTarifa, type ProblemasTarifa } from "@/components/puesta-en-marcha/FormTarifa"
import { SIN_RED } from "@/components/puesta-en-marcha/textos"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { pantallaActual, usePasoActual } from "@/hooks/use-paso-actual"
import { useRegional } from "@/hooks/use-regional"
import {
  MOCK_ORGANIZACION_ID,
  deleteTarifaInterna,
  getConfiguracionGeneral,
  listTarifasInternas,
  updateConfiguracionGeneral,
  upsertTarifaInterna,
} from "@/lib/config-api"
import { etiquetaCostoTarifa } from "@/lib/costo-interno"
import { claveNombre } from "@/lib/guardar-servicio-nuevo"
import { mensajeDe } from "@/lib/marca-borrador"
import { moduloActivo } from "@/lib/modulos"
import { leerMonto, mensajeMonto, textoEditableMonto } from "@/lib/monto-escrito"
import { formatNumero, regionalDesde } from "@/lib/regional"
import { cn } from "@/lib/utils"
import { useAuthStore } from "@/store/auth-store"
import type { ConfiguracionGeneral } from "@/types/configuracion-general"
import { COSTO_TARIFA_CAMPO, type TarifaInterna } from "@/types/tarifa-interna"

const PARTES = 2
const SIN_LISTA = "Tampoco pudimos leer tu lista: recarga la página para ver si quedó guardado."

export function PasoPrecios() {
  const { parte } = usePasoActual(PARTES)
  return parte === 1 ? <ImpuestoYDescuentos /> : <CostoDeRoles />
}

// ---- Parte 1: impuesto, descuentos y margen --------------------------------------------------------------------

type Porcentaje = "impuesto" | "descuento" | "margen"
type Porcentajes = Record<Porcentaje, string>
type Reglas = {
  textos: Porcentajes
  /** `null`: el servidor no lo trae y no se ofrece. */
  porCatalogo: boolean | null
}

const CAMPOS = {
  impuesto: "tasa_impuesto_pct",
  descuento: "umbral_descuento_aprobacion_pct",
  margen: "margen_agencia_default_pct",
} as const satisfies Record<Porcentaje, keyof ConfiguracionGeneral>

/** El impuesto con que nace toda empresa: es el de Ecuador y al elegir otro país no cambia. */
const IMPUESTO_DE_FABRICA = 15

const idCampo = (campo: Porcentaje) => `precios-${campo}`
const sinSigno = (texto: string) => texto.replace("%", "").trim()
const leerPorcentaje = (texto: string) => leerMonto(sinSigno(texto)).valor

function problemaDe(campo: Porcentaje, texto: string): string | null {
  const ilegible = mensajeMonto(sinSigno(texto), undefined, "porcentaje")
  if (ilegible) {
    return ilegible
  }
  const valor = leerPorcentaje(texto)
  if (campo === "margen") {
    return valor === null || valor < 0 ? "Escribe un porcentaje de 0 o más." : null
  }
  return valor === null || valor < 0 || valor > 100 ? "Escribe un porcentaje entre 0 y 100." : null
}

type EstadoReglas = {
  guardado: Reglas
  elegido: Reglas
  /** Los números guardados. Su texto puede no servir para leerlos: 33.333 se escribe «33,333», que es ambiguo. */
  valores: Record<Porcentaje, number>
  conProveedores: boolean
  comision: number
}

function reglasDe(config: ConfiguracionGeneral): Reglas {
  const reg = regionalDesde(config)
  const texto = (campo: Porcentaje) => textoEditableMonto(config[CAMPOS[campo]], reg)
  return {
    textos: { impuesto: texto("impuesto"), descuento: texto("descuento"), margen: texto("margen") },
    porCatalogo: config.aprobar_descuento_directo ?? null,
  }
}

function ImpuestoYDescuentos() {
  const { nombre_impuesto, pais, pais_nombre } = useRegional()
  const [estado, setEstado] = useState<EstadoReglas | null>(null)
  const [problemas, setProblemas] = useState<Partial<Porcentajes>>({})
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
        const reglas = reglasDe(config)
        setEstado({
          guardado: reglas,
          elegido: reglas,
          valores: {
            impuesto: config.tasa_impuesto_pct,
            descuento: config.umbral_descuento_aprobacion_pct,
            margen: config.margen_agencia_default_pct,
          },
          conProveedores: moduloActivo(config, "proveedores"),
          comision: config.comision_agencia_default_min_pct ?? 0,
        })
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

  const { guardado, elegido, valores, conProveedores, comision } = estado
  const visibles: Porcentaje[] = conProveedores ? ["impuesto", "descuento", "margen"] : ["impuesto", "descuento"]
  const cambiados = visibles.filter((campo) => elegido.textos[campo] !== guardado.textos[campo])
  const cambioCatalogo = elegido.porCatalogo !== guardado.porCatalogo
  const actual = (campo: Porcentaje) =>
    cambiados.includes(campo) ? leerPorcentaje(elegido.textos[campo]) : valores[campo]
  const margen = actual("margen")
  // Solo avisa: hay otros países con 15 %.
  const impuestoDeFabrica = pais !== "EC" && actual("impuesto") === IMPUESTO_DE_FABRICA
  // Sin proveedores, el límite solo se revisa contra el precio del catálogo.
  const seControla = conProveedores || elegido.porCatalogo === true

  function escribir(campo: Porcentaje, texto: string) {
    setEstado((prev) => prev && { ...prev, elegido: { ...prev.elegido, textos: { ...prev.elegido.textos, [campo]: texto } } })
    setProblemas((prev) => ({ ...prev, [campo]: undefined }))
  }

  async function guardar(): Promise<void | false> {
    const encontrados: Partial<Porcentajes> = {}
    // Solo lo que cambió: lo que ya estaba guardado no impide seguir.
    for (const campo of cambiados) {
      const problema = problemaDe(campo, elegido.textos[campo])
      if (problema) {
        encontrados[campo] = problema
      }
    }
    setProblemas(encontrados)
    const primero = cambiados.find((campo) => encontrados[campo])
    if (primero) {
      document.getElementById(idCampo(primero))?.focus()
      return false
    }
    if (cambiados.length === 0 && !cambioCatalogo) {
      return
    }
    const nuevos = { ...valores }
    for (const campo of cambiados) {
      nuevos[campo] = leerPorcentaje(elegido.textos[campo]) ?? valores[campo]
    }
    await updateConfiguracionGeneral({
      ...Object.fromEntries(cambiados.map((campo) => [CAMPOS[campo], nuevos[campo]])),
      ...(cambioCatalogo && elegido.porCatalogo !== null ? { aprobar_descuento_directo: elegido.porCatalogo } : {}),
    })
    setEstado((prev) => prev && { ...prev, guardado: elegido, valores: nuevos })
  }

  const campo = (clave: Porcentaje, etiqueta: string, ayuda: string, aviso: string | null = null) => (
    <div className="flex flex-col gap-2 [&>input]:max-w-40">
      <Label htmlFor={idCampo(clave)} className="leading-snug">
        {etiqueta}
      </Label>
      <CampoMontoTexto
        id={idCampo(clave)}
        value={elegido.textos[clave]}
        onChange={(texto) => escribir(clave, texto)}
        mensaje={problemas[clave] ?? null}
        describedBy={`${aviso ? `${idCampo(clave)}-aviso ` : ""}${idCampo(clave)}-ayuda`}
        required
      />
      {aviso ? (
        <p id={`${idCampo(clave)}-aviso`} className="max-w-[65ch] rounded-md bg-warning/15 px-3 py-2 text-ui text-pretty">
          {aviso}
        </p>
      ) : null}
      <p id={`${idCampo(clave)}-ayuda`} className="max-w-[65ch] text-pretty text-kicker">
        {ayuda}
      </p>
    </div>
  )

  return (
    <ArmazonPaso
      titulo="Tus precios"
      ayuda="Con esto prometIO calcula tus cotizaciones y avisa cuando un descuento necesita permiso."
      sinCambios={
        impuestoDeFabrica
          ? `se suma un 15\u00a0% de ${nombre_impuesto} a cada cotización y se usan los demás porcentajes que ves aquí.`
          : "se usan los porcentajes que ves aquí."
      }
      alContinuar={guardar}
      parte={1}
      partes={PARTES}
      sinGuardar={cambiados.length > 0 || cambioCatalogo}
    >
      <div className="space-y-6">
        {campo(
          "impuesto",
          `${nombre_impuesto} (%)`,
          "Se suma al final de cada cotización. Si no cobras impuesto, escribe 0.",
          impuestoDeFabrica
            ? `Este 15\u00a0% viene puesto de fábrica y es el de Ecuador. Escribe el ${nombre_impuesto} que cobras en ${pais_nombre}.`
            : null,
        )}
        {campo(
          "descuento",
          "Descuento máximo sin pedir permiso (%)",
          seControla
            ? "Si una cotización baja más que esto, la aprueba quien tenga «Vende y aprueba descuentos» o «Administra» (se elige en «Tu equipo»)."
            : "Ahora no se usa: enciende la opción de abajo para que cuente.",
        )}
        {elegido.porCatalogo !== null ? (
          <div className="flex items-start gap-3">
            <Switch
              id="precios-catalogo"
              className="mt-0.5"
              checked={elegido.porCatalogo}
              aria-describedby="precios-catalogo-ayuda"
              onCheckedChange={(valor) =>
                setEstado((prev) => prev && { ...prev, elegido: { ...prev.elegido, porCatalogo: valor } })
              }
            />
            <div className="min-w-0 flex-1 space-y-1">
              <Label htmlFor="precios-catalogo" className="text-ui-medium leading-snug">
                Pedir permiso para bajar el precio de tus servicios
              </Label>
              <p id="precios-catalogo-ayuda" className="max-w-[65ch] text-pretty text-kicker">
                Usa el mismo porcentaje. Los trabajos a medida no se controlan, porque no tienen un precio guardado.
              </p>
            </div>
          </div>
        ) : null}
        {conProveedores ? (
          <section aria-labelledby="precios-compras" className="space-y-4 border-t border-border pt-6">
            <h3 id="precios-compras" className="text-section">
              Lo que compras a otros
            </h3>
            {campo("margen", "Margen sobre lo que te cuesta (%)", "Es tu ganancia. Se puede cambiar en cada cotización.")}
            <p className="text-ui">
              {margen !== null && margen >= 0
                ? `Si algo te cuesta 100, lo vendes en ${formatNumero(Math.round(10000 + margen * 100) / 100)}.${
                    comision > 0 ? ` Además se suma tu comisión de ${formatNumero(comision)}\u00a0%.` : ""
                  }`
                : null}
            </p>
            <p className="max-w-[65ch] text-kicker">
              {comision > 0 ? "La comisión se cambia en" : "Si quieres sumar además una comisión (un porcentaje extra sobre ese precio), se configura en"}{" "}
              <Link
                to="/configuracion/margenes"
                className="text-foreground underline underline-offset-4 hover:no-underline"
              >
                Márgenes e impuestos
              </Link>
              .
            </p>
          </section>
        ) : null}
      </div>
    </ArmazonPaso>
  )
}

// ---- Parte 2: cuánto cuesta cada puesto ------------------------------------------------------------------------

const ID_ROLES = "tus-roles"
const NUEVA = "tarifa-nueva"
const VACIA: BorradorTarifa = { rol: "", modelo: "por_hora", costo: "" }
const idCorregir = (tarifa: TarifaInterna) => `${tarifa.id}-corregir`

function borradorDe(tarifa: TarifaInterna): BorradorTarifa {
  const costo = tarifa[COSTO_TARIFA_CAMPO[tarifa.modelo]]
  return { rol: tarifa.nombre_rol, modelo: tarifa.modelo, costo: costo === null ? "" : textoEditableMonto(costo) }
}

const iguales = (a: BorradorTarifa, b: BorradorTarifa) =>
  a.rol === b.rol && a.modelo === b.modelo && a.costo === b.costo

/** El costo escrito. Si no se tocó, el guardado: su texto puede leerse de dos formas (20.125 es «20,125»). */
function costoDe(borrador: BorradorTarifa, original: TarifaInterna | undefined): number | null {
  if (original) {
    const antes = borradorDe(original)
    if (antes.costo === borrador.costo && antes.modelo === borrador.modelo) {
      return original[COSTO_TARIFA_CAMPO[original.modelo]]
    }
  }
  return leerMonto(borrador.costo).valor
}

/** `original`: la que se está corrigiendo. */
function problemasDe(borrador: BorradorTarifa, tarifas: TarifaInterna[], original?: TarifaInterna): ProblemasTarifa {
  const { rol, costo } = borrador
  const problemas: ProblemasTarifa = {}
  if (!rol.trim()) {
    problemas.rol = "Escribe el puesto."
  } else if (rol !== original?.nombre_rol) {
    const clave = claveNombre(rol)
    if (tarifas.some((t) => t.id !== original?.id && claveNombre(t.nombre_rol) === clave)) {
      problemas.rol = "Ya tienes un puesto con ese nombre."
    }
  }
  const valor = costoDe(borrador, original)
  const ilegible = mensajeMonto(costo)
  if (!costo.trim()) {
    problemas.costo = "Escribe cuánto te cuesta."
  } else if (valor === null && ilegible) {
    problemas.costo = ilegible
  } else if ((valor ?? 0) < 0) {
    problemas.costo = "El costo no puede ser menor que 0."
  }
  return problemas
}

function CostoDeRoles() {
  const organizacionId = useAuthStore((state) => state.perfil?.organizacion_id)
  const [tarifas, setTarifas] = useState<TarifaInterna[] | null>(null)
  const [falloCarga, setFalloCarga] = useState(false)
  const [intento, setIntento] = useState(0)

  const [nueva, setNueva] = useState(VACIA)
  /** Las que se están corrigiendo, por `id`. */
  const [ediciones, setEdiciones] = useState<Record<string, BorradorTarifa>>({})
  // Los dos van por `id` de la tarifa, o `NUEVA`.
  const [problemas, setProblemas] = useState<Record<string, ProblemasTarifa>>({})
  const [errores, setErrores] = useState<Record<string, string>>({})
  /** Lo que se está guardando o quitando: de uno en uno. */
  const [ocupada, setOcupada] = useState<string | null>(null)

  const montado = useRef(true)
  const sigueAqui = () => montado.current && pantallaActual() !== null
  /** `id` de lo que recibe el foco cuando ya esté pintado. */
  const porEnfocar = useRef<string | null>(null)

  useEffect(() => {
    montado.current = true
    return () => {
      montado.current = false
    }
  }, [])

  useEffect(() => {
    // Mientras guarda, los campos están bloqueados y no aceptan el foco.
    if (porEnfocar.current && !ocupada) {
      document.getElementById(porEnfocar.current)?.focus()
      porEnfocar.current = null
    }
  })

  useEffect(() => {
    let vigente = true
    listTarifasInternas()
      .then((filas) => vigente && setTarifas(filas))
      .catch(() => vigente && setFalloCarga(true))
    return () => {
      vigente = false
    }
  }, [intento])

  if (!tarifas) {
    return (
      <CargaPaso
        fallo={falloCarga}
        alReintentar={() => {
          setFalloCarga(false)
          setIntento((n) => n + 1)
        }}
      />
    )
  }

  const hayNueva = nueva.rol.trim() !== "" || nueva.costo.trim() !== ""
  const corregidas = tarifas.filter((t) => ediciones[t.id] && !iguales(ediciones[t.id], borradorDe(t)))

  function cambiar(clave: string, cambios: Partial<BorradorTarifa>) {
    if (clave === NUEVA) {
      setNueva((prev) => ({ ...prev, ...cambios }))
    } else {
      setEdiciones((prev) => ({ ...prev, [clave]: { ...prev[clave], ...cambios } }))
    }
    // Lo que se corrige deja de marcarse. El costo cambia de sentido con la forma de pago.
    setProblemas((prev) => {
      const quedan = { ...prev[clave] }
      if ("rol" in cambios) delete quedan.rol
      if ("costo" in cambios || "modelo" in cambios) delete quedan.costo
      return { ...prev, [clave]: quedan }
    })
  }

  function cerrarEdicion(id: string) {
    setEdiciones((prev) => Object.fromEntries(Object.entries(prev).filter(([clave]) => clave !== id)))
    setProblemas((prev) => ({ ...prev, [id]: {} }))
    setErrores((prev) => ({ ...prev, [id]: "" }))
  }

  /** Mueve el foco solo si se quedó en lo que desaparece o se vacía; si la persona ya está en otro campo, sigue ahí. */
  function enfocarSiSigue(botones: string[], destino: string) {
    const conFoco = document.activeElement
    if (!conFoco || conFoco === document.body || botones.includes(conFoco.id)) {
      porEnfocar.current = destino
    }
  }

  /**
   * Corre una escritura. Si falla vuelve a leer: pudo guardarse sin que llegara la respuesta, y entonces no hay nada
   * que repetir. `quedo` dice si lo leído ya es lo que se pidió; `alQuedar` limpia la pantalla.
   */
  async function escribir(
    clave: string,
    nombre: string,
    { mandar, quedo, alQuedar }: {
      mandar: () => Promise<(antes: TarifaInterna[]) => TarifaInterna[]>
      quedo: (actuales: TarifaInterna[]) => boolean
      alQuedar: () => void
    },
  ) {
    setOcupada(clave)
    setErrores((prev) => ({ ...prev, [clave]: "" }))
    try {
      const aplicar = await mandar()
      setTarifas((prev) => prev && aplicar(prev))
      alQuedar()
    } catch (error) {
      const actuales = await listTarifasInternas().catch(() => null)
      if (actuales) {
        setTarifas(actuales)
      }
      if (actuales && quedo(actuales)) {
        alQuedar()
      } else {
        const motivo = mensajeDe(error, SIN_RED) + (actuales ? "" : ` ${SIN_LISTA}`)
        setErrores((prev) => ({ ...prev, [clave]: motivo }))
        if (!sigueAqui()) {
          toast.error(`${nombre}: ${motivo}`)
        }
      }
    } finally {
      setOcupada(null)
    }
  }

  async function guardar(clave: string, borrador: BorradorTarifa) {
    if (ocupada || !tarifas) {
      return
    }
    const original = tarifas.find((t) => t.id === clave)
    const encontrados = problemasDe(borrador, tarifas, original)
    setProblemas((prev) => ({ ...prev, [clave]: encontrados }))
    const [primero] = Object.keys(encontrados)
    if (primero) {
      document.getElementById(`${clave}-${primero}`)?.focus()
      return
    }
    const rol = borrador.rol.trim()
    const costo = costoDe(borrador, original)
    const campo = COSTO_TARIFA_CAMPO[borrador.modelo]
    const conocidas = new Set(tarifas.map((t) => t.id))
    await escribir(clave, rol, {
      mandar: async () => {
        const guardada = await upsertTarifaInterna({
          id: original?.id,
          organizacion_id: organizacionId ?? MOCK_ORGANIZACION_ID,
          nombre_rol: rol,
          modelo: borrador.modelo,
          costo_hora: campo === "costo_hora" ? costo : null,
          costo_mensual: campo === "costo_mensual" ? costo : null,
          costo_evento: campo === "costo_evento" ? costo : null,
        })
        return (antes) => (original ? antes.map((t) => (t.id === clave ? guardada : t)) : [...antes, guardada])
      },
      quedo: (actuales) =>
        actuales.some(
          (t) =>
            (original ? t.id === clave : !conocidas.has(t.id)) &&
            t.nombre_rol === rol &&
            t.modelo === borrador.modelo &&
            t[campo] === costo,
        ),
      alQuedar: () => {
        if (original) {
          cerrarEdicion(clave)
          enfocarSiSigue([`${clave}-guardar`], idCorregir(original))
        } else {
          setNueva({ ...VACIA, modelo: borrador.modelo })
          enfocarSiSigue([`${NUEVA}-guardar`], `${NUEVA}-rol`)
        }
      },
    })
  }

  async function quitar(tarifa: TarifaInterna) {
    if (ocupada) {
      return
    }
    await escribir(tarifa.id, tarifa.nombre_rol, {
      mandar: async () => {
        await deleteTarifaInterna(tarifa.id)
        return (antes) => antes.filter((t) => t.id !== tarifa.id)
      },
      quedo: (actuales) => actuales.every((t) => t.id !== tarifa.id),
      alQuedar: () => enfocarSiSigue([`${tarifa.id}-quitar`], ID_ROLES),
    })
  }

  async function continuar() {
    if (ocupada) {
      throw new Error("Espera a que termine de guardarse.")
    }
    const pendiente = corregidas[0]?.id ?? (hayNueva ? NUEVA : null)
    if (pendiente) {
      document.getElementById(`${pendiente}-guardar`)?.focus()
      throw new Error("Tienes un puesto sin guardar. Guárdalo o borra lo que escribiste para continuar.")
    }
  }

  const claseOcupado = cn(ocupada && "cursor-default opacity-50")
  return (
    <ArmazonPaso
      titulo="Cuánto te cuesta cada puesto de trabajo"
      ayuda="Es opcional y no cambia el precio que ve tu cliente. Un puesto es un tipo de trabajo, como recepción o técnico. Con su costo puedes calcular cuánto te cuesta cada servicio. No escribas nombres de personas."
      sinCambios="tus puestos quedan como están. Puedes agregarlos cuando quieras en Configuración."
      textoContinuar="Continuar"
      alContinuar={continuar}
      parte={2}
      partes={PARTES}
      sinGuardar={hayNueva || corregidas.length > 0}
    >
      <section aria-labelledby={ID_ROLES}>
        <h3 id={ID_ROLES} tabIndex={-1} className="scroll-mt-4 text-section outline-none">
          Tus puestos
        </h3>
        {tarifas.length === 0 ? (
          <p className="mt-1 text-kicker">Todavía no tienes ninguno.</p>
        ) : (
          <ul className="mt-2 divide-y divide-border border-y border-border">
            {tarifas.map((tarifa) => (
              <li key={tarifa.id} className="py-3">
                {ediciones[tarifa.id] ? (
                  <FormTarifa
                    clave={tarifa.id}
                    titulo={`Corregir ${tarifa.nombre_rol}`}
                    borrador={ediciones[tarifa.id]}
                    problemas={problemas[tarifa.id] ?? {}}
                    error={errores[tarifa.id] || null}
                    guardando={ocupada === tarifa.id}
                    ocupado={ocupada !== null}
                    textoGuardar="Guardar"
                    onChange={(cambios) => cambiar(tarifa.id, cambios)}
                    onGuardar={() => void guardar(tarifa.id, ediciones[tarifa.id])}
                    onCancelar={() => {
                      cerrarEdicion(tarifa.id)
                      porEnfocar.current = idCorregir(tarifa)
                    }}
                  />
                ) : (
                  <>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                      <div className="min-w-0 flex-1 basis-40">
                        <p className="text-ui-medium break-words">{tarifa.nombre_rol}</p>
                        <p className="text-kicker tabular-nums">{etiquetaCostoTarifa(tarifa)}</p>
                      </div>
                      <div className="flex gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          id={idCorregir(tarifa)}
                          aria-label={`Corregir ${tarifa.nombre_rol}`}
                          aria-disabled={ocupada !== null}
                          className={claseOcupado}
                          onClick={() => {
                            if (!ocupada) {
                              setErrores((prev) => ({ ...prev, [tarifa.id]: "" }))
                              setEdiciones((prev) => ({ ...prev, [tarifa.id]: borradorDe(tarifa) }))
                              porEnfocar.current = `${tarifa.id}-rol`
                            }
                          }}
                        >
                          Corregir
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          id={`${tarifa.id}-quitar`}
                          aria-label={`Quitar ${tarifa.nombre_rol}`}
                          aria-disabled={ocupada !== null}
                          className={claseOcupado}
                          onClick={() => void quitar(tarifa)}
                        >
                          {ocupada === tarifa.id ? "Quitando…" : "Quitar"}
                        </Button>
                      </div>
                    </div>
                    {errores[tarifa.id] ? (
                      <div className="mt-2">
                        <MensajeError>{errores[tarifa.id]}</MensajeError>
                      </div>
                    ) : null}
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
      <section aria-labelledby="agregar-rol" className="mt-6">
        <h3 id="agregar-rol" className="mb-4 text-section">
          Agregar un puesto
        </h3>
        <FormTarifa
          clave={NUEVA}
          titulo="Agregar un puesto"
          borrador={nueva}
          problemas={problemas[NUEVA] ?? {}}
          error={errores[NUEVA] || null}
          guardando={ocupada === NUEVA}
          ocupado={ocupada !== null}
          textoGuardar="Agregar este puesto"
          onChange={(cambios) => cambiar(NUEVA, cambios)}
          onGuardar={() => void guardar(NUEVA, nueva)}
        />
      </section>
    </ArmazonPaso>
  )
}
