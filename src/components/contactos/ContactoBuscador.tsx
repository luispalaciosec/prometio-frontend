import { useEffect, useMemo, useState } from "react"

import { SearchCombobox } from "@/components/ui/search-combobox"
import { listContactos } from "@/lib/api/contacto"
import { ApiError } from "@/lib/api-client"
import { coincideTexto } from "@/lib/lista-filtros"
import { LIMITE_BUSQUEDA_CONTACTOS, type Contacto, type ContactoElegido } from "@/types/contacto"

const TODOS = "todos"
const NINGUNO: Contacto[] = []

type Respuesta = { q: string; filas: Contacto[]; error: string | null }

/** El dato por el que se encontró; si no fue por uno de estos, el correo o, sin él, el teléfono. */
function detalleDe({ email_trabajo, telefono_movil }: Contacto, q: string): string | undefined {
  const datos = [email_trabajo, telefono_movil].filter((dato): dato is string => Boolean(dato))
  return (q ? datos.find((dato) => coincideTexto(q, dato)) : undefined) ?? datos[0]
}

/** Elige un contacto buscándolo en el servidor: sirve con miles. */
export function ContactoBuscador({
  id,
  elegido,
  onElegir,
  disabled,
  opcionTodos,
  incluirInactivos = false,
}: {
  id: string
  elegido: ContactoElegido | null
  /** El contacto completo, o `null` al quitarlo. */
  onElegir: (contacto: Contacto | null) => void
  disabled?: boolean
  /** Para un filtro: la opción de no filtrar, primera en la lista. */
  opcionTodos?: string
  incluirInactivos?: boolean
}) {
  /** `null` = lista cerrada. */
  const [texto, setTexto] = useState<string | null>(null)
  const [intento, setIntento] = useState(0)
  const [respuesta, setRespuesta] = useState<Respuesta | null>(null)
  const q = texto === null ? null : texto.trim()

  useEffect(() => {
    if (q === null) {
      return
    }
    // Al escribir algo más, al cerrar o al reintentar, lo que llegue de este pedido ya no cuenta.
    let vigente = true
    const responder = (filas: Contacto[], error: string | null) => {
      if (vigente) {
        setRespuesta({ q, filas, error })
      }
    }
    const espera = window.setTimeout(
      () => {
        listContactos({ q, limite: LIMITE_BUSQUEDA_CONTACTOS, incluir_inactivos: incluirInactivos }).then(
          (filas) => responder(filas, null),
          (error: unknown) =>
            responder([], error instanceof ApiError ? error.message : "No se pudieron buscar los contactos."),
        )
      },
      q ? 300 : 0,
    )
    return () => {
      vigente = false
      window.clearTimeout(espera)
      setRespuesta(null)
    }
  }, [q, intento, incluirInactivos])

  // Los resultados de otro texto no se muestran: Enter elegiría a quien no se buscó.
  const actual = respuesta?.q === q ? respuesta : null
  const filas = actual?.filas ?? NINGUNO
  const options = useMemo(
    () => filas.map((row) => ({ value: row.id, label: row.nombre_completo, detalle: detalleDe(row, q ?? "") })),
    [filas, q],
  )
  const vacio = opcionTodos ? TODOS : ""

  return (
    <SearchCombobox
      id={id}
      fieldLabel="Contacto"
      placeholder={opcionTodos ?? "Buscar contacto"}
      value={elegido?.id ?? vacio}
      clearSelectionValue={vacio}
      onChange={(value) => {
        // Volver a elegir a la misma persona no cambia nada (p. ej. la empresa que ya se le quitó).
        if (value !== elegido?.id) {
          onElegir(filas.find((row) => row.id === value) ?? null)
        }
      }}
      options={options}
      pinnedOptions={opcionTodos ? [{ value: TODOS, label: opcionTodos }] : undefined}
      emptyQueryMessage={(buscado) =>
        buscado ? `Ningún contacto coincide con «${buscado}»` : "Todavía no hay contactos"
      }
      keepFocusAfterChoose
      disabled={disabled}
      remota={{
        onTexto: setTexto,
        elegida: elegido && { value: elegido.id, label: elegido.nombre_completo },
        buscando: actual === null,
        error: actual?.error ?? null,
        onReintentar: () => setIntento((n) => n + 1),
        pie: filas.length >= LIMITE_BUSQUEDA_CONTACTOS ? "Escribe más para afinar" : null,
      }}
    />
  )
}
