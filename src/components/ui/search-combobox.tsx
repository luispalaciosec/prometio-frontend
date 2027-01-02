import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react"
import { Check, Search, X } from "lucide-react"
import { flushSync } from "react-dom"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import {
  compareTextoLocale,
  coincideTexto,
  normalizarParaBusqueda,
} from "@/lib/lista-filtros"

export type SearchComboboxOption = {
  value: string
  label: string
  /** Segunda línea, para distinguir opciones que se llaman igual. */
  detalle?: string
}

/** La búsqueda la hace el servidor: `options` son sus resultados para el texto actual, ya en orden. */
export type BusquedaRemota = {
  /** El texto escrito mientras la lista está abierta; `null` al cerrarla. */
  onTexto: (texto: string | null) => void
  /** El valor elegido, aunque no esté en los resultados. */
  elegida: SearchComboboxOption | null
  buscando: boolean
  error: string | null
  onReintentar: () => void
  /** Aviso fijo al pie de los resultados (p. ej. que hay más). */
  pie?: string | null
}

function indicesCoincidencia(
  original: string,
  query: string,
): { start: number; end: number } | null {
  const needle = normalizarParaBusqueda(query.trim())
  if (!needle) {
    return null
  }
  let norm = ""
  const map: number[] = []
  for (let i = 0; i < original.length; i++) {
    const part = normalizarParaBusqueda(original[i] ?? "")
    for (let j = 0; j < part.length; j++) {
      norm += part[j]
      map.push(i)
    }
  }
  const idx = norm.indexOf(needle)
  if (idx === -1) {
    return null
  }
  return {
    start: map[idx] ?? 0,
    end: (map[idx + needle.length - 1] ?? 0) + 1,
  }
}

export function ResaltarCoincidencia({ texto, query }: { texto: string; query: string }) {
  const range = indicesCoincidencia(texto, query)
  if (!range) {
    return texto
  }
  const { start, end } = range
  return (
    <>
      {texto.slice(0, start)}
      <mark className="rounded-sm bg-primary/15 text-foreground">{texto.slice(start, end)}</mark>
      {texto.slice(end)}
    </>
  )
}

export function SearchCombobox({
  id,
  label,
  placeholder,
  value,
  onChange,
  options,
  pinnedOptions = [],
  disabled,
  emptyQueryMessage,
  onCreateNew,
  createNewLabel,
  showClearSelection = true,
  clearSelectionValue = "",
  fieldLabel,
  describedBy,
  invalid,
  required,
  keepFocusAfterChoose = false,
  enLinea = false,
  remota,
}: {
  id: string
  label?: ReactNode
  placeholder: string
  value: string
  onChange: (value: string) => void
  options: SearchComboboxOption[]
  pinnedOptions?: SearchComboboxOption[]
  disabled?: boolean
  /** Mensaje cuando hay query y cero resultados (usar «…» con el término). */
  emptyQueryMessage?: (query: string) => string
  onCreateNew?: (query: string) => void
  createNewLabel?: (query: string) => string
  /** Si false, no se muestra chip con X (p. ej. valor por defecto equivalente a vacío). */
  showClearSelection?: boolean
  clearSelectionValue?: string
  /** Texto plano del campo: el botón del valor elegido lo anuncia («Moneda: Dólar»). */
  fieldLabel?: string
  /** `id` del texto que describe el campo (p. ej. por qué está bloqueado). */
  describedBy?: string
  /** El valor elegido (o su ausencia) no pasó la validación. */
  invalid?: boolean
  required?: boolean
  /** Tras elegir, el foco vuelve al botón del valor elegido en vez de perderse. */
  keepFocusAfterChoose?: boolean
  /** La lista empuja lo de abajo en vez de flotar encima: para un diálogo con botones justo debajo. */
  enLinea?: boolean
  remota?: BusquedaRemota
}) {
  const listId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const chipRef = useRef<HTMLButtonElement>(null)
  const refocusChip = useRef(false)
  const sinAbrir = useRef(false)
  const esRemota = remota != null

  const sortedOptions = useMemo(
    () => (esRemota ? options : [...options].sort((a, b) => compareTextoLocale(a.label, b.label))),
    [options, esRemota],
  )

  const selected = useMemo(() => {
    const all = [...pinnedOptions, ...sortedOptions]
    return all.find((row) => row.value === value) ?? null
  }, [pinnedOptions, sortedOptions, value])
  const elegida = selected ?? (remota?.elegida?.value === value ? remota.elegida : null)

  const hasSelection =
    showClearSelection && value !== clearSelectionValue && elegida != null

  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  /** `null` = nadie la ha movido con las flechas ni el puntero. */
  const [movida, setMovida] = useState<number | null>(null)

  const filteredPinned = useMemo(() => {
    if (!query.trim()) {
      return pinnedOptions
    }
    // Con búsqueda remota, mientras llegan los resultados sería la única: Enter la elegiría sin querer.
    return esRemota ? [] : pinnedOptions.filter((row) => coincideTexto(query, row.label))
  }, [pinnedOptions, query, esRemota])

  const filteredOptions = useMemo(
    () => (esRemota ? sortedOptions : sortedOptions.filter((row) => coincideTexto(query, row.label))),
    [sortedOptions, query, esRemota],
  )

  const flatList = useMemo(
    () => [...filteredPinned, ...filteredOptions],
    [filteredPinned, filteredOptions],
  )

  // Remota y sin texto, parte de la elegida; si no está en los resultados, de ninguna: Enter no cambia nada.
  const activeIndex =
    movida ?? (esRemota && hasSelection && !query.trim() ? flatList.findIndex((row) => row.value === value) : 0)

  const ofreceCrear = flatList.length === 0 && query.trim() !== "" && onCreateNew != null
  /** Hay un botón dentro de la lista: Tab va a él en vez de cerrarla. */
  const conBoton = ofreceCrear || Boolean(remota?.error)

  const sinResultados =
    emptyQueryMessage?.(query.trim()) ??
    (query.trim() ? `Ninguno coincide con «${query.trim()}»` : "Escribe para buscar")
  let aviso = flatList.length === 0 ? sinResultados : null
  if (remota) {
    aviso = remota.error ?? (remota.buscando ? "Buscando…" : options.length === 0 ? sinResultados : null)
  }

  const onTexto = useRef(remota?.onTexto)
  useEffect(() => {
    onTexto.current = remota?.onTexto
  })
  useEffect(() => {
    onTexto.current?.(open ? query : null)
  }, [open, query])

  useEffect(() => {
    setMovida(null)
  }, [query, open])

  // La elegida puede quedar más abajo de lo que se ve al abrir.
  const partidaId = esRemota && open && movida === null && activeIndex > 0 ? `${listId}-opt-${value}` : null
  useEffect(() => {
    if (partidaId) {
      document.getElementById(partidaId)?.scrollIntoView({ block: "nearest" })
    }
  }, [partidaId])

  useEffect(() => {
    if (!open) {
      return
    }
    function alTocarFuera(event: MouseEvent) {
      // Por el recorrido: lo que se tocó dentro puede haberse quitado ya.
      if (rootRef.current && !event.composedPath().includes(rootRef.current)) {
        setOpen(false)
        setQuery("")
      }
    }
    // En línea, cerrarla sube lo de abajo: al apretar, el botón se iría de debajo del dedo.
    const evento = enLinea ? "click" : "mousedown"
    document.addEventListener(evento, alTocarFuera)
    return () => document.removeEventListener(evento, alTocarFuera)
  }, [open, enLinea])

  useEffect(() => {
    if (refocusChip.current && !open) {
      refocusChip.current = false
      sinAbrir.current = true
      ;(chipRef.current ?? inputRef.current)?.focus()
      sinAbrir.current = false
    }
  })

  const choose = useCallback(
    (next: string) => {
      refocusChip.current = keepFocusAfterChoose
      onChange(next)
      setOpen(false)
      setQuery("")
    },
    [onChange, keepFocusAfterChoose],
  )

  function activar(index: number) {
    setMovida(index)
    const row = flatList[index]
    if (esRemota && row) {
      document.getElementById(`${listId}-opt-${row.value}`)?.scrollIntoView({ block: "nearest" })
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      event.preventDefault()
      // Con algo elegido el campo da paso a su nombre: el foco va con él.
      refocusChip.current = esRemota && open
      setOpen(false)
      setQuery("")
      return
    }
    if (event.key === "Tab") {
      // El foco pasa a otro campo: abierta, la lista lo taparía. Con «Crear…» a la vista, Tab va a ese botón.
      if (!conBoton && !enLinea) {
        const cerrar = () => {
          setOpen(false)
          setQuery("")
        }
        if (esRemota && open && hasSelection) {
          // El campo da paso al nombre elegido y desaparece. Ya cerrada, el foco pasa a su primer o último botón, y
          // desde ahí el navegador sigue al campo anterior o al siguiente.
          flushSync(cerrar)
          const botones = rootRef.current?.querySelectorAll("button")
          botones?.[event.shiftKey ? 0 : botones.length - 1]?.focus()
        } else {
          cerrar()
        }
      }
      return
    }
    if (event.key === "ArrowDown") {
      event.preventDefault()
      if (!open) {
        setOpen(true)
        return
      }
      activar(Math.min(activeIndex + 1, Math.max(flatList.length - 1, 0)))
      return
    }
    if (event.key === "ArrowUp") {
      event.preventDefault()
      activar(Math.max(activeIndex - 1, 0))
      return
    }
    if (event.key === "Enter") {
      event.preventDefault()
      const row = flatList[activeIndex]
      if (row) {
        choose(row.value)
      }
    }
  }

  function abrir() {
    if (disabled) {
      return
    }
    setOpen(true)
    requestAnimationFrame(() => inputRef.current?.focus())
  }

  return (
    <div
      ref={rootRef}
      data-lista-abierta={open || undefined}
      className="relative flex flex-col gap-2"
      onBlur={(event) => {
        if (conBoton && !enLinea && event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) {
          // Después de que el foco llegue: quitar antes el botón que lo tenía lo haría caer al diálogo.
          setTimeout(() => {
            setOpen(false)
            setQuery("")
          })
        }
      }}
    >
      {label ? (
        <label htmlFor={id} className="text-kicker font-medium leading-none">
          {label}
        </label>
      ) : null}

      <div className="relative">
      {hasSelection && !open ? (
        <div
          className={cn(
            "flex h-9 min-h-9 items-center gap-2 rounded-lg border border-input bg-background px-3 shadow-raised",
            // El foco del valor elegido se marca en el recuadro, no en un anillo dentro de él.
            "has-[[aria-haspopup]:focus-visible]:border-ring has-[[aria-haspopup]:focus-visible]:ring-3 has-[[aria-haspopup]:focus-visible]:ring-ring/30",
            disabled && "opacity-50",
          )}
        >
          <button
            ref={chipRef}
            id={esRemota ? id : undefined}
            type="button"
            disabled={disabled}
            aria-label={fieldLabel ? `${fieldLabel}: ${elegida?.label}` : undefined}
            aria-describedby={describedBy}
            className="min-w-0 flex-1 truncate text-left text-ui text-foreground outline-hidden"
            onClick={abrir}
            aria-haspopup="listbox"
            aria-expanded={open}
            aria-controls={listId}
          >
            {elegida?.label}
          </button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-7 shrink-0"
            disabled={disabled}
            aria-label="Quitar selección"
            onClick={() => {
              refocusChip.current = esRemota
              onChange(clearSelectionValue)
            }}
          >
            <X className="size-4" strokeWidth={1.75} />
          </Button>
        </div>
      ) : (
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            strokeWidth={1.75}
            aria-hidden
          />
          <input
            ref={inputRef}
            id={id}
            type="search"
            role="combobox"
            autoComplete="off"
            disabled={disabled}
            placeholder={placeholder}
            value={query}
            aria-expanded={open}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-invalid={invalid || undefined}
            aria-required={required || undefined}
            aria-describedby={describedBy}
            aria-activedescendant={
              open && flatList[activeIndex]
                ? `${listId}-opt-${flatList[activeIndex]?.value}`
                : undefined
            }
            className={cn(
              "h-9 w-full rounded-lg border border-input bg-background py-1 pr-3 pl-9 text-ui shadow-raised outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20",
            )}
            onFocus={() => {
              if (!sinAbrir.current) {
                setOpen(true)
              }
            }}
            onClick={esRemota ? () => setOpen(true) : undefined}
            onChange={(event) => {
              setQuery(event.target.value)
              setOpen(true)
            }}
            onKeyDown={onKeyDown}
          />
        </div>
      )}

      {open ? (
        <ul
          id={listId}
          role="listbox"
          className={cn(
            "mt-1 max-h-60 w-full overflow-y-auto rounded-lg border border-border bg-popover py-1 shadow-raised",
            !enLinea && "absolute top-full z-50",
          )}
        >
          {flatList.map((row, index) => {
            const pinned = index < filteredPinned.length
            return (
              <li
                key={row.value}
                id={`${listId}-opt-${row.value}`}
                role="option"
                aria-selected={value === row.value}
                className={cn(
                  "cursor-pointer px-3 py-2.5 text-ui md:py-2",
                  index === activeIndex && "bg-muted",
                  // Que el aviso del pie no tape la opción activa.
                  remota?.pie && "scroll-mb-10",
                  pinned && "border-b border-border font-medium",
                  esRemota && "relative pr-8",
                )}
                onMouseEnter={() => setMovida(index)}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(row.value)}
              >
                <ResaltarCoincidencia texto={row.label} query={query} />
                {esRemota && value === row.value ? (
                  <Check className="absolute top-1/2 right-2 size-4 -translate-y-1/2" strokeWidth={1.75} aria-hidden />
                ) : null}
                {row.detalle ? (
                  <div className="truncate text-kicker text-muted-foreground">
                    <ResaltarCoincidencia texto={row.detalle} query={query} />
                  </div>
                ) : null}
              </li>
            )
          })}
          {aviso ? (
            <li
              // Sin `cn`: toma `text-kicker` por un color y lo quitaría.
              className={`px-3 py-2 text-kicker ${remota?.error ? "text-destructive" : "text-muted-foreground"}`}
              role="presentation"
            >
              {aviso}
            </li>
          ) : null}
          {remota?.error ? (
            <li className="px-2 pb-1" role="presentation">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-9 w-full justify-start px-1 text-kicker"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  remota.onReintentar()
                  // El botón desaparece mientras se busca.
                  inputRef.current?.focus()
                }}
                onKeyDown={(event) => {
                  if (event.key === "Escape") {
                    refocusChip.current = true
                    setOpen(false)
                    setQuery("")
                  }
                }}
              >
                Reintentar
              </Button>
            </li>
          ) : null}
          {remota?.pie ? (
            <li
              className="sticky -bottom-1 border-t border-border bg-popover px-3 py-2 text-kicker text-muted-foreground"
              role="presentation"
            >
              {remota.pie}
            </li>
          ) : null}
          {ofreceCrear ? (
            <li className="border-t border-border px-2 py-2" role="presentation">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                // Sin `cn`: toma `text-kicker` por un color.
                className={`h-auto min-h-9 w-full justify-start text-left whitespace-normal wrap-anywhere ${enLinea ? "text-ui-medium" : "text-kicker"}`}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  onCreateNew(query.trim())
                  setOpen(false)
                  setQuery("")
                }}
              >
                {createNewLabel?.(query.trim()) ?? `Crear «${query.trim()}»`}
              </Button>
            </li>
          ) : null}
        </ul>
      ) : null}
      </div>
      {remota ? (
        <span role="status" className="sr-only">
          {!open || (remota.buscando && !remota.error)
            ? ""
            : (aviso ?? [options.length === 1 ? "1 resultado" : `${options.length} resultados`, remota.pie].filter(Boolean).join(". "))}
        </span>
      ) : null}
    </div>
  )
}
