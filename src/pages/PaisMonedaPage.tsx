import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { ChevronDown, Globe } from "lucide-react"
import { Link } from "react-router-dom"
import { toast } from "sonner"

import { EmptyState } from "@/components/empty-state"
import { PageHeader } from "@/components/page-header"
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

/** Foco del título tras guardar: la pantalla se vuelve a montar al cambiar los datos y el foco se perdería.
 *  Se guarda hasta cuándo vale (no un sí/no): la pantalla nueva lo lee al montar, y como leerlo no lo gasta, sobrevive
 *  al doble montaje de StrictMode; se gasta al enfocar. Si nadie lo usa, caduca solo. */
let enfocarTituloHasta = 0
const VIGENCIA_FOCO_MS = 5000

const valido = {
  texto: (v: string) => v.trim() !== "" && v.trim().length <= 30,
  moneda: (v: string) => /^[A-Z]{3}$/.test(v),
  zona: (v: string) => v !== "",
  prefijo: (v: string) => /^\d{1,4}$/.test(v),
}

function faltantes(b: Borrador): string[] {
  const falta: string[] = []
  if (!valido.texto(b.pais_nombre)) falta.push("el nombre del país")
  if (!valido.moneda(b.moneda)) falta.push("la moneda")
  if (!valido.zona(b.zona_horaria)) falta.push("la zona horaria")
  if (!valido.texto(b.nombre_impuesto)) falta.push("el nombre del impuesto")
  if (!valido.texto(b.nombre_id_fiscal)) falta.push("la identificación fiscal")
  if (!valido.prefijo(b.prefijo_telefono)) falta.push("el prefijo telefónico")
  return falta
}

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

export function PaisMonedaPage() {
  const modulos = useModulos()
  const ahora = useAhora()
  const raiz = useRef<HTMLDivElement>(null)
  const [recarga, setRecarga] = useState(0)
  const enviando = useRef(false)
  const enfocarAlListo = useRef(false)
  const montada = useRef(false)
  useEffect(() => {
    montada.current = true
    if (Date.now() < enfocarTituloHasta) enfocarAlListo.current = true
    return () => {
      montada.current = false
      // Al salir de verdad de la página el aviso se borra. El doble montaje de StrictMode vuelve a montar enseguida
      // (montada = true) y la pantalla nueva de la puerta ya lo leyó al montar: ninguno de los dos lo pierde.
      setTimeout(() => {
        if (!montada.current) enfocarTituloHasta = 0
      }, 0)
    }
  }, [])
  const [carga, setCarga] = useState<
    { estado: "cargando" } | { estado: "fallo" } | { estado: "listo"; catalogo: CatalogoPaises; actual: Regional; editable: boolean }
  >({ estado: "cargando" })
  const [borrador, setBorrador] = useState<Borrador | null>(null)
  const [ajustar, setAjustar] = useState(false)
  const [confirmando, setConfirmando] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const enfocarTitulo = useCallback(() => {
    const titulo = raiz.current?.querySelector("h1")
    if (titulo) {
      titulo.tabIndex = -1
      titulo.focus()
    }
  }, [])

  useEffect(() => {
    let vigente = true
    Promise.all([getConfiguracionGeneral(), getCatalogoPaises()])
      .then(([config, catalogo]) => {
        if (!vigente) return
        const actual = regionalDesde(config)
        setCarga({ estado: "listo", catalogo, actual, editable: config?.moneda_editable !== false })
        setBorrador(actual)
      })
      .catch(() => {
        if (vigente) setCarga({ estado: "fallo" })
      })
    return () => {
      vigente = false
    }
  }, [recarga])

  useEffect(() => {
    if (carga.estado === "listo" && enfocarAlListo.current) {
      enfocarAlListo.current = false
      enfocarTituloHasta = 0
      enfocarTitulo()
    }
  }, [carga.estado, enfocarAlListo, enfocarTitulo])

  const listo = carga.estado === "listo" ? carga : null
  const catalogo = listo?.catalogo
  const actual = listo?.actual
  const monedaBloqueada = listo ? !listo.editable : false

  const nombreMoneda = useCallback(
    (codigo: string) => {
      if (!codigo) return "—"
      const m = catalogo?.monedas.find((x) => x.codigo === codigo)
      return m ? `${m.nombre} (${m.codigo})` : codigo
    },
    [catalogo],
  )
  const nombreZona = useCallback(
    (zona: string) => {
      if (!zona) return "—"
      // Primero el nombre que da el país (con tildes: «Bogotá»); el catálogo global es el respaldo.
      const z = catalogo?.paises.flatMap((p) => p.zonas).find((x) => x.zona === zona) ?? catalogo?.zonas.find((x) => x.zona === zona)
      return z?.nombre ?? zona
    },
    [catalogo],
  )

  const cambios = useMemo<Cambio[]>(() => {
    if (!actual || !borrador) return []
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
    () => (catalogo?.monedas ?? []).map((m) => ({ value: m.codigo, label: `${m.nombre} (${m.codigo})` })),
    [catalogo],
  )
  const opcionesZona = useMemo<SearchComboboxOption[]>(
    () => {
      const ancladas = new Set((catalogo?.paises.find((p) => p.codigo === borrador?.pais)?.zonas ?? []).map((z) => z.zona))
      return (catalogo?.zonas ?? []).filter((z) => !ancladas.has(z.zona)).map((z) => ({ value: z.zona, label: nombreZona(z.zona) }))
    },
    [catalogo, borrador?.pais, nombreZona],
  )

  if (carga.estado !== "listo" || !catalogo || !actual || !borrador) {
    return (
      <div ref={raiz} className="max-w-3xl space-y-6">
        <PageHeader title="País y moneda" description="El país de tu empresa decide la moneda, la hora y los nombres que ves en prometIO." />
        {carga.estado === "fallo" ? (
          <EmptyState
            icon={Globe}
            title="No se pudo cargar la configuración"
            body="Revisa tu conexión e inténtalo de nuevo."
            action={
              <Button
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
        ) : (
          <div role="status" aria-label="Cargando">
            <DetailSkeleton />
          </div>
        )}
      </div>
    )
  }

  const esOtro = borrador.pais === OTRO
  const paisElegido = catalogo.paises.find((p) => p.codigo === borrador.pais)
  const falta = faltantes(borrador)
  const propuestaDeMoneda = paisElegido?.moneda
  const forzado = esOtro || (monedaBloqueada && propuestaDeMoneda !== undefined && propuestaDeMoneda !== actual.moneda)
  const abierto = ajustar || forzado
  const cambiaMoneda = borrador.moneda !== actual.moneda
  const contificoEncendido = modulos.contifico
  const bloqueaContifico = borrador.pais !== "EC" && contificoEncendido
  const puedeGuardar = cambios.length > 0 && falta.length === 0 && !bloqueaContifico

  // El ejemplo usa lo elegido; lo que todavía falta o no es válido cae a lo vigente para no romper el formato.
  const ejemplo: Regional = {
    ...borrador,
    moneda: valido.moneda(borrador.moneda) ? borrador.moneda : actual.moneda,
    zona_horaria: borrador.zona_horaria && horaEn(ahora, borrador) !== "—" ? borrador.zona_horaria : actual.zona_horaria,
  }

  const cambiar = (parcial: Partial<Borrador>) => {
    setBorrador({ ...borrador, ...parcial })
    setError(null)
  }

  const elegirPais = (codigo: string) => {
    setError(null)
    if (codigo === OTRO) {
      setBorrador(propuestaOtro(actual, monedaBloqueada))
      return
    }
    const pais = catalogo.paises.find((p) => p.codigo === codigo)
    if (pais) setBorrador(propuestaDe(pais, actual, monedaBloqueada))
  }

  const enviar = async () => {
    if (enviando.current) return
    enviando.current = true
    setConfirmando(false)
    setGuardando(true)
    setError(null)
    try {
      const respuesta = await guardarPaisMoneda({
        ...borrador,
        pais_nombre: borrador.pais_nombre.trim(),
        nombre_impuesto: borrador.nombre_impuesto.trim(),
        nombre_id_fiscal: borrador.nombre_id_fiscal.trim(),
      })
      const nuevo = regionalDesde(respuesta)
      // El toast vive fuera de la puerta que vuelve a montar las pantallas, así que sobrevive; el foco se recupera al montar.
      enfocarTituloHasta = Date.now() + VIGENCIA_FOCO_MS
      setRegional(nuevo)
      toast.success("País y moneda guardados. Todo prometIO ya usa los datos nuevos.")
      setCarga({ estado: "listo", catalogo, actual: nuevo, editable: respuesta.moneda_editable !== false })
      setBorrador(nuevo)
      setAjustar(false)
      requestAnimationFrame(() => {
        if (raiz.current?.isConnected) {
          enfocarTituloHasta = 0
          enfocarTitulo()
        }
      })
    } catch (e) {
      setError(textoDeError(e))
    } finally {
      enviando.current = false
      setGuardando(false)
    }
  }

  const alGuardar = () => {
    if (guardando) return
    if (cambiaMoneda) {
      setConfirmando(true)
    } else {
      void enviar()
    }
  }

  const impuesto = valido.texto(borrador.nombre_impuesto) ? borrador.nombre_impuesto.trim() : "impuesto"
  const idFiscal = valido.texto(borrador.nombre_id_fiscal) ? borrador.nombre_id_fiscal.trim() : "Identificación fiscal"

  return (
    <div ref={raiz} className="max-w-3xl space-y-6">
      <PageHeader title="País y moneda" description="El país de tu empresa decide la moneda, la hora y los nombres que ves en prometIO." />

      <section className="surface-card space-y-5 p-4 sm:p-5">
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

      <section className="surface-card space-y-3 p-4 sm:p-5" aria-labelledby="pais-cambios">
        <h2 id="pais-cambios" className="text-ui-medium">
          Qué va a cambiar
        </h2>
        {cambios.length === 0 ? (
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
        {falta.length > 0 && cambios.length > 0 ? (
          <p className="text-kicker text-muted-foreground">Falta completar: {falta.join(", ")}.</p>
        ) : null}
        {bloqueaContifico ? (
          <p className="text-kicker text-destructive" role="status">
            Contífico solo funciona con Ecuador. Apaga Contífico antes de cambiar de país, en{" "}
            <Link to="/configuracion/modulos" className="underline underline-offset-2">
              Módulos
            </Link>
            .
          </p>
        ) : null}
        <p className="text-kicker text-muted-foreground">
          La tasa de {impuesto} no cambia sola: revísala en{" "}
          <Link to="/configuracion/margenes" className="underline underline-offset-2">
            Márgenes e impuestos
          </Link>
          .
        </p>
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <Button type="button" disabled={!puedeGuardar} aria-disabled={guardando || undefined} aria-busy={guardando} onClick={alGuardar}>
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
      </section>

      <Dialog open={confirmando} onOpenChange={setConfirmando}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>¿Cambiar la moneda?</DialogTitle>
            <DialogDescription>
              Pasas de {nombreMoneda(actual.moneda)} a {nombreMoneda(borrador.moneda)}. Los precios que ya cargaste en el
              catálogo no se convierten: se quedan con el mismo número, ahora en la moneda nueva.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setConfirmando(false)}>
              Cancelar
            </Button>
            <Button onClick={() => void enviar()}>Guardar y cambiar la moneda</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
