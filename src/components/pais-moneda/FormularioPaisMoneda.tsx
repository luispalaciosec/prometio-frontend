import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type RefObject } from "react"
import { ChevronDown, Globe } from "lucide-react"
import { Link } from "react-router-dom"

import { EmptyState } from "@/components/empty-state"
import { DetailSkeleton } from "@/components/skeleton"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { SearchCombobox, type SearchComboboxOption } from "@/components/ui/search-combobox"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useModulos } from "@/hooks/use-modulos"
import { rutaPaso } from "@/hooks/use-paso-actual"
import { ApiError } from "@/lib/api-client"
import {
  getCatalogoPaises,
  guardarPaisMoneda,
  type CatalogoPaises,
  type PaisCatalogo,
} from "@/lib/api/paises"
import { getConfiguracionGeneral } from "@/lib/config-api"
import { formatMoney, localeEmpresa, regionalDesde, type Regional } from "@/lib/regional"
import { setRegional } from "@/lib/regional-store"
import { cn } from "@/lib/utils"

const OTRO = "OTRO"
const MONTO_EJEMPLO = 1234.56
const MOTIVO_MONEDA_BLOQUEADA = "La moneda no se puede cambiar si ya hay cotizaciones enviadas, contratos o ventas ganadas."

type Borrador = Regional

const valido = {
  texto: (v: string) => v.trim() !== "" && v.trim().length <= 30,
  moneda: (v: string) => /^[A-Z]{3}$/.test(v),
  zona: (v: string) => v !== "",
  prefijo: (v: string) => /^\d{1,4}$/.test(v),
}

/** Lo que falta o no es válido, en el orden de la pantalla, con el `id` de su control. */
function faltantes(b: Borrador): { id: string; nombre: string }[] {
  return [
    { id: "pais-nombre", nombre: "el nombre del país", bien: valido.texto(b.pais_nombre) },
    { id: "pais-moneda", nombre: "la moneda", bien: valido.moneda(b.moneda) },
    { id: "pais-zona", nombre: "la zona horaria", bien: valido.zona(b.zona_horaria) },
    { id: "pais-impuesto", nombre: "el nombre del impuesto", bien: valido.texto(b.nombre_impuesto) },
    { id: "pais-id-fiscal", nombre: "la identificación fiscal", bien: valido.texto(b.nombre_id_fiscal) },
    { id: "pais-prefijo", nombre: "el prefijo telefónico", bien: valido.prefijo(b.prefijo_telefono) },
  ].filter((campo) => !campo.bien)
}

const textoFaltantes = (falta: { nombre: string }[]) => `Falta completar: ${falta.map((f) => f.nombre).join(", ")}.`

function propuestaDe(pais: PaisCatalogo, actual: Regional, monedaBloqueada: boolean): Borrador {
  const zonaActual = pais.zonas.find((z) => z.zona === actual.zona_horaria)
  return {
    pais: pais.codigo,
    pais_nombre: pais.nombre,
    moneda: monedaBloqueada ? actual.moneda : pais.moneda,
    zona_horaria: zonaActual?.zona ?? pais.zonas[0]?.zona ?? "",
    formato_numeros: pais.formato_numeros,
    nombre_impuesto: pais.nombre_impuesto,
    nombre_id_fiscal: pais.nombre_id_fiscal,
    prefijo_telefono: pais.prefijo_telefono,
  }
}

function propuestaOtro(actual: Regional, monedaBloqueada: boolean): Borrador {
  return {
    pais: OTRO,
    pais_nombre: "",
    moneda: monedaBloqueada ? actual.moneda : "",
    zona_horaria: "",
    formato_numeros: "coma",
    nombre_impuesto: "",
    nombre_id_fiscal: "",
    prefijo_telefono: "",
  }
}

function textoDeError(error: unknown): string {
  if (error instanceof ApiError) {
    return error.detail || error.message
  }
  return error instanceof Error ? error.message : "No se pudo guardar. Intenta de nuevo."
}

const ejemploNumeros = (formato: "coma" | "punto") => (formato === "coma" ? "1.234,56" : "1,234.56")

function useAhora(): Date {
  const [ahora, setAhora] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setAhora(new Date()), 30_000)
    return () => clearInterval(id)
  }, [])
  return ahora
}

function horaEn(ahora: Date, reg: Regional): string {
  try {
    return new Intl.DateTimeFormat(localeEmpresa(reg), {
      timeZone: reg.zona_horaria,
      hour: "2-digit",
      minute: "2-digit",
    }).format(ahora)
  } catch {
    return "—"
  }
}

type Cambio = { campo: string; antes: string; despues: string }

/** Para guardar desde fuera: el asistente tiene su propio botón. */
export type ControlPaisMoneda = {
  /** Sin cambios no envía nada. Rechaza si falla el servidor. `false` si se canceló la pregunta o si
   *  falta algo: en ese caso ya lo explica el formulario, con el foco puesto ahí. */
  guardar: () => Promise<void | false>
}

type Props = {
  /** Corre justo antes de publicar los datos nuevos, que vuelven a montar toda la app (`RegionalGate`). */
  alGuardar?: () => void
  /** Con `control` no hay botón ni avisos propios de guardado: los pone quien lo usa. Vacío mientras carga. */
  control?: RefObject<ControlPaisMoneda | null>
  alCambiar?: (hayCambios: boolean) => void
}

/** País, moneda y lo que depende de ellos. No es un `<form>`: puede ir dentro de uno. */
export function FormularioPaisMoneda(props: Props) {
  const [recarga, setRecarga] = useState(0)
  const [carga, setCarga] = useState<{ estado: "cargando" } | { estado: "fallo" } | ({ estado: "listo" } & Datos)>({
    estado: "cargando",
  })

  useEffect(() => {
    let vigente = true
    Promise.all([getConfiguracionGeneral(), getCatalogoPaises()])
      .then(([config, catalogo]) => {
        if (!vigente) return
        setCarga({ estado: "listo", catalogo, actual: regionalDesde(config), editable: config?.moneda_editable !== false })
      })
      .catch(() => {
        if (vigente) setCarga({ estado: "fallo" })
      })
    return () => {
      vigente = false
    }
  }, [recarga])

  if (carga.estado === "fallo") {
    return (
      <EmptyState
        icon={Globe}
        title="No se pudo cargar la configuración"
        body="Revisa tu conexión e inténtalo de nuevo."
        action={
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              setCarga({ estado: "cargando" })
              setRecarga((n) => n + 1)
            }}
          >
            Reintentar
          </Button>
        }
      />
    )
  }
  if (carga.estado === "cargando") {
    return (
      <div role="status" aria-label="Cargando">
        <DetailSkeleton />
      </div>
    )
  }
  return <Campos {...props} catalogo={carga.catalogo} actual={carga.actual} editable={carga.editable} />
}

type Datos = { catalogo: CatalogoPaises; actual: Regional; editable: boolean }

function Campos({ catalogo, alGuardar, control, alCambiar, ...inicial }: Props & Datos) {
  const modulos = useModulos()
  const ahora = useAhora()
  const enviando = useRef(false)
  /** Quien espera la respuesta del diálogo. */
  const respuesta = useRef<((si: boolean) => void) | null>(null)
  const [{ actual, editable }, setVigente] = useState({ actual: inicial.actual, editable: inicial.editable })
  const [borrador, setBorrador] = useState<Borrador>(actual)
  const [ajustar, setAjustar] = useState(false)
  const [confirmando, setConfirmando] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const monedaBloqueada = !editable
  const enAsistente = control !== undefined
  const Titulo = enAsistente ? "h3" : "h2"
  /** En el asistente: se intentó seguir con algo sin completar, así que lo que falta pasa de indicación a error. */
  const [revisado, setRevisado] = useState(false)

  const nombreMoneda = useCallback(
    (codigo: string) => {
      if (!codigo) return "—"
      const m = catalogo.monedas.find((x) => x.codigo === codigo)
      return m ? `${m.nombre} (${m.codigo})` : codigo
    },
    [catalogo],
  )
  const nombreZona = useCallback(
    (zona: string) => {
      if (!zona) return "—"
      // Primero el nombre que da el país (con tildes: «Bogotá»); el catálogo global es el respaldo.
      const z = catalogo.paises.flatMap((p) => p.zonas).find((x) => x.zona === zona) ?? catalogo.zonas.find((x) => x.zona === zona)
      return z?.nombre ?? zona
    },
    [catalogo],
  )

  const cambios = useMemo<Cambio[]>(() => {
    const vacio = (v: string) => (v.trim() === "" ? "(vacío)" : v)
    const filas: Cambio[] = []
    if (actual.pais !== borrador.pais || actual.pais_nombre !== borrador.pais_nombre) {
      filas.push({ campo: "País", antes: actual.pais_nombre, despues: vacio(borrador.pais_nombre) })
    }
    if (actual.moneda !== borrador.moneda) {
      filas.push({ campo: "Moneda", antes: nombreMoneda(actual.moneda), despues: borrador.moneda ? nombreMoneda(borrador.moneda) : "(vacío)" })
    }
    if (actual.zona_horaria !== borrador.zona_horaria) {
      filas.push({ campo: "Zona horaria", antes: nombreZona(actual.zona_horaria), despues: borrador.zona_horaria ? nombreZona(borrador.zona_horaria) : "(vacío)" })
    }
    if (actual.formato_numeros !== borrador.formato_numeros) {
      filas.push({ campo: "Formato de números", antes: ejemploNumeros(actual.formato_numeros), despues: ejemploNumeros(borrador.formato_numeros) })
    }
    if (actual.nombre_impuesto !== borrador.nombre_impuesto) {
      filas.push({ campo: "Nombre del impuesto", antes: actual.nombre_impuesto, despues: vacio(borrador.nombre_impuesto) })
    }
    if (actual.nombre_id_fiscal !== borrador.nombre_id_fiscal) {
      filas.push({ campo: "Identificación fiscal", antes: actual.nombre_id_fiscal, despues: vacio(borrador.nombre_id_fiscal) })
    }
    if (actual.prefijo_telefono !== borrador.prefijo_telefono) {
      filas.push({
        campo: "Prefijo telefónico",
        antes: `+${actual.prefijo_telefono}`,
        despues: borrador.prefijo_telefono ? `+${borrador.prefijo_telefono}` : "(vacío)",
      })
    }
    return filas
  }, [actual, borrador, nombreMoneda, nombreZona])

  const opcionesMoneda = useMemo<SearchComboboxOption[]>(
    () => catalogo.monedas.map((m) => ({ value: m.codigo, label: `${m.nombre} (${m.codigo})` })),
    [catalogo],
  )
  const opcionesZona = useMemo<SearchComboboxOption[]>(
    () => {
      const ancladas = new Set((catalogo.paises.find((p) => p.codigo === borrador.pais)?.zonas ?? []).map((z) => z.zona))
      return catalogo.zonas.filter((z) => !ancladas.has(z.zona)).map((z) => ({ value: z.zona, label: nombreZona(z.zona) }))
    },
    [catalogo, borrador.pais, nombreZona],
  )

  const esOtro = borrador.pais === OTRO
  const paisElegido = catalogo.paises.find((p) => p.codigo === borrador.pais)
  const falta = faltantes(borrador)
  const propuestaDeMoneda = paisElegido?.moneda
  const forzado = esOtro || (monedaBloqueada && propuestaDeMoneda !== undefined && propuestaDeMoneda !== actual.moneda)
  const abierto = ajustar || forzado
  const cambiaMoneda = borrador.moneda !== actual.moneda
  const contificoEncendido = modulos.contifico
  const bloqueaContifico = borrador.pais !== "EC" && contificoEncendido
  const hayCambios = cambios.length > 0
  const puedeGuardar = hayCambios && falta.length === 0 && !bloqueaContifico

  // El ejemplo usa lo elegido; lo que todavía falta o no es válido cae a lo vigente para no romper el formato.
  const ejemplo: Regional = {
    ...borrador,
    moneda: valido.moneda(borrador.moneda) ? borrador.moneda : actual.moneda,
    zona_horaria: borrador.zona_horaria && horaEn(ahora, borrador) !== "—" ? borrador.zona_horaria : actual.zona_horaria,
  }

  const cambiar = (parcial: Partial<Borrador>) => {
    setBorrador({ ...borrador, ...parcial })
    setError(null)
    setRevisado(false)
  }

  const elegirPais = (codigo: string) => {
    setError(null)
    setRevisado(false)
    if (codigo === OTRO) {
      setBorrador(propuestaOtro(actual, monedaBloqueada))
      return
    }
    const pais = catalogo.paises.find((p) => p.codigo === codigo)
    if (pais) setBorrador(propuestaDe(pais, actual, monedaBloqueada))
  }

  const preguntar = (alResponder: (si: boolean) => void) => {
    respuesta.current = alResponder
    setConfirmando(true)
  }
  const responder = (si: boolean) => {
    setConfirmando(false)
    const alResponder = respuesta.current
    respuesta.current = null
    alResponder?.(si)
  }

  const guardarCambios = async () => {
    const fila = await guardarPaisMoneda({
      ...borrador,
      pais_nombre: borrador.pais_nombre.trim(),
      nombre_impuesto: borrador.nombre_impuesto.trim(),
      nombre_id_fiscal: borrador.nombre_id_fiscal.trim(),
    })
    const nuevo = regionalDesde(fila)
    alGuardar?.()
    setRegional(nuevo)
    setVigente({ actual: nuevo, editable: fila.moneda_editable !== false })
    setBorrador(nuevo)
    setAjustar(false)
  }

  const enviar = async () => {
    if (enviando.current) return
    enviando.current = true
    setGuardando(true)
    setError(null)
    try {
      await guardarCambios()
    } catch (e) {
      setError(textoDeError(e))
    } finally {
      enviando.current = false
      setGuardando(false)
    }
  }

  const alPulsarGuardar = () => {
    if (guardando) return
    if (cambiaMoneda) {
      preguntar((si) => {
        if (si) void enviar()
      })
    } else {
      void enviar()
    }
  }

  const guardarDesdeFuera = async (): Promise<void | false> => {
    if (!hayCambios) return
    if (bloqueaContifico) {
      document.getElementById("pais-contifico")?.focus()
      return false
    }
    if (falta.length > 0) {
      setAjustar(true)
      setRevisado(true)
      requestAnimationFrame(() => document.getElementById(falta[0].id)?.focus())
      return false
    }
    if (cambiaMoneda && !(await new Promise<boolean>(preguntar))) return false
    await guardarCambios()
  }
  useImperativeHandle(control, () => ({ guardar: guardarDesdeFuera }))

  useEffect(() => alCambiar?.(hayCambios), [hayCambios, alCambiar])

  // Si la pantalla se va con la pregunta abierta, quien espera no se queda esperando.
  useEffect(() => () => respuesta.current?.(false), [])

  const impuesto = valido.texto(borrador.nombre_impuesto) ? borrador.nombre_impuesto.trim() : "impuesto"
  const idFiscal = valido.texto(borrador.nombre_id_fiscal) ? borrador.nombre_id_fiscal.trim() : "Identificación fiscal"

  return (
    <div className="space-y-6">
      <section className={cn("space-y-5", !enAsistente && "surface-card p-4 sm:p-5")}>
        <div className="space-y-2">
          <Label htmlFor="pais-select">País</Label>
          <Select value={borrador.pais} onValueChange={elegirPais}>
            <SelectTrigger id="pais-select">
              <SelectValue placeholder="Elige un país" />
            </SelectTrigger>
            <SelectContent>
              {catalogo.paises.map((p) => (
                <SelectItem key={p.codigo} value={p.codigo}>
                  {p.nombre}
                </SelectItem>
              ))}
              <SelectItem value={OTRO}>Otro país</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div role="group" aria-label="Así se verá" className="rounded-xl bg-muted/50 p-4">
          <p className="text-kicker text-muted-foreground">Así se verá</p>
          <dl className="mt-2 grid gap-3 sm:grid-cols-2">
            <div>
              <dt className="text-micro text-muted-foreground">Un monto</dt>
              <dd className="text-ui-medium">{formatMoney(MONTO_EJEMPLO, ejemplo)}</dd>
            </div>
            <div>
              <dt className="text-micro text-muted-foreground">Hora ahora ({nombreZona(ejemplo.zona_horaria)})</dt>
              <dd className="text-ui-medium">{horaEn(ahora, ejemplo)}</dd>
            </div>
            <div>
              <dt className="text-micro text-muted-foreground">En una cotización</dt>
              <dd className="text-ui-medium">{`Subtotal sin ${impuesto}`}</dd>
            </div>
            <div>
              <dt className="text-micro text-muted-foreground">En una empresa o contacto</dt>
              <dd className="text-ui-medium">{idFiscal}</dd>
            </div>
          </dl>
        </div>

        <div>
          {forzado ? null : (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-expanded={abierto}
              aria-controls="pais-ajustes"
              onClick={() => setAjustar(!abierto)}
            >
              Ajustar los detalles
              <ChevronDown
                className={cn("size-4 transition-transform duration-150", abierto && "rotate-180")}
                strokeWidth={1.75}
                aria-hidden
              />
            </Button>
          )}
        </div>

        {abierto ? (
          <div id="pais-ajustes" className="grid gap-4 sm:grid-cols-2">
            {esOtro ? (
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="pais-nombre">Nombre del país</Label>
                <Input
                  id="pais-nombre"
                  maxLength={30}
                  value={borrador.pais_nombre}
                  onChange={(e) => cambiar({ pais_nombre: e.target.value })}
                />
              </div>
            ) : null}
            <div className="space-y-2">
              <SearchCombobox
                id="pais-moneda"
                label="Moneda"
                fieldLabel="Moneda"
                describedBy={monedaBloqueada ? "pais-moneda-motivo" : undefined}
                keepFocusAfterChoose
                placeholder="Busca una moneda"
                value={borrador.moneda}
                onChange={(valor) => cambiar({ moneda: valor })}
                options={opcionesMoneda}
                disabled={monedaBloqueada}
              />
              {monedaBloqueada ? (
                <p id="pais-moneda-motivo" className="text-kicker text-muted-foreground">
                  {MOTIVO_MONEDA_BLOQUEADA}
                </p>
              ) : null}
            </div>
            <SearchCombobox
              id="pais-zona"
              label="Zona horaria"
              fieldLabel="Zona horaria"
              keepFocusAfterChoose
              placeholder="Busca una ciudad"
              value={borrador.zona_horaria}
              onChange={(valor) => cambiar({ zona_horaria: valor })}
              options={opcionesZona}
              pinnedOptions={paisElegido?.zonas.map((z) => ({ value: z.zona, label: z.nombre })) ?? []}
            />
            <div className="space-y-2">
              <Label htmlFor="pais-formato">Formato de números</Label>
              <Select
                value={borrador.formato_numeros}
                onValueChange={(v) => cambiar({ formato_numeros: v === "punto" ? "punto" : "coma" })}
              >
                <SelectTrigger id="pais-formato">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="coma">1.234,56</SelectItem>
                  <SelectItem value="punto">1,234.56</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="pais-impuesto">Nombre del impuesto</Label>
              <Input
                id="pais-impuesto"
                maxLength={30}
                value={borrador.nombre_impuesto}
                onChange={(e) => cambiar({ nombre_impuesto: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="pais-id-fiscal">Identificación fiscal</Label>
              <Input
                id="pais-id-fiscal"
                maxLength={30}
                value={borrador.nombre_id_fiscal}
                onChange={(e) => cambiar({ nombre_id_fiscal: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="pais-prefijo">Prefijo telefónico</Label>
              <Input
                id="pais-prefijo"
                inputMode="numeric"
                maxLength={4}
                value={borrador.prefijo_telefono}
                onChange={(e) => cambiar({ prefijo_telefono: e.target.value.replace(/\D/g, "") })}
              />
            </div>
          </div>
        ) : null}
      </section>

      {enAsistente && !hayCambios ? null : (
        <section className={cn("space-y-3", !enAsistente && "surface-card p-4 sm:p-5")} aria-labelledby="pais-cambios">
          <Titulo id="pais-cambios" className="text-ui-medium">
            Qué va a cambiar
          </Titulo>
          {!hayCambios ? (
            <p className="text-kicker text-muted-foreground">No hay cambios para guardar.</p>
          ) : (
            <ul aria-label="Qué va a cambiar" className="divide-y divide-border">
              {cambios.map((c) => (
                <li key={c.campo} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-2 text-ui">
                  <span className="min-w-40 text-muted-foreground">{c.campo}</span>
                  <span>
                    {c.antes} <span aria-label="pasa a">→</span> <strong className="font-medium">{c.despues}</strong>
                  </span>
                </li>
              ))}
            </ul>
          )}
          {falta.length > 0 && hayCambios ? (
            <p
              key={revisado ? "error" : "aviso"}
              role={revisado ? "alert" : undefined}
              className={cn("text-kicker", revisado ? "text-destructive" : "text-muted-foreground")}
            >
              {textoFaltantes(falta)}
            </p>
          ) : null}
          {bloqueaContifico ? (
            <p
              id="pais-contifico"
              tabIndex={-1}
              className="text-kicker text-destructive outline-none"
              role="status"
            >
              Contífico solo funciona con Ecuador. Apaga Contífico antes de cambiar de país, en{" "}
              <Link to="/configuracion/modulos" className="underline underline-offset-2">
                Módulos
              </Link>
              .
            </p>
          ) : null}
          {enAsistente ? null : (
            <>
              <p className="text-kicker text-muted-foreground">
                La tasa de {impuesto} no cambia sola: revísala en{" "}
                <Link to="/configuracion/margenes" className="underline underline-offset-2">
                  Márgenes e impuestos
                </Link>
                .
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Button type="button" disabled={!puedeGuardar} aria-disabled={guardando || undefined} aria-busy={guardando} onClick={alPulsarGuardar}>
                  Guardar cambios
                </Button>
                {guardando ? (
                  <p role="status" className="text-micro text-muted-foreground">
                    Guardando…
                  </p>
                ) : null}
                {error ? (
                  <p role="alert" className="text-kicker text-destructive">
                    {error}
                  </p>
                ) : null}
              </div>
            </>
          )}
        </section>
      )}

      {enAsistente && (actual.pais !== "EC" || borrador.pais !== "EC") ? (
        <p className="text-kicker text-muted-foreground">
          La tasa de {impuesto} no cambia sola: se revisa en{" "}
          <Link to={rutaPaso("precios")} className="underline underline-offset-2">
            Tus precios
          </Link>
          .
        </p>
      ) : null}

      <Dialog open={confirmando} onOpenChange={(abierto) => !abierto && responder(false)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>¿Cambiar la moneda?</DialogTitle>
            <DialogDescription>
              Pasas de {nombreMoneda(actual.moneda)} a {nombreMoneda(borrador.moneda)}. Los precios que ya cargaste en el
              catálogo no se convierten: se quedan con el mismo número, ahora en la moneda nueva.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => responder(false)}>
              Cancelar
            </Button>
            <Button type="button" onClick={() => responder(true)}>Guardar y cambiar la moneda</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
