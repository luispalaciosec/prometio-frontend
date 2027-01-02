import { useEffect, useState } from "react"

import { FALTA_FECHA, leerFecha } from "@/lib/actividad-formulario"
import { updateActividad } from "@/lib/api/actividad"
import { borrarBorrador, guardarBorrador, leerBorrador, notaEscrita, usarNota } from "@/lib/borrador-nota"
import { toDatetimeLocalValue } from "@/lib/datetime-local"
import type { Registro } from "@/types/mi-dia"
import type { Perfil } from "@/types/perfil"

/** `valor` nulo: no se está cambiando. */
type Momento = { valor: string | null; error: string | null }
const SIN_CAMBIAR: Momento = { valor: null, error: null }

/** Lo que se escribe después de registrar: la nota, cuándo será lo que sigue y qué día fue lo registrado. */
export function useEscrito({
  perfil,
  nombre,
  registro,
  onRegistro,
  idFecha,
  idFue,
}: {
  perfil: Perfil | null
  /** De la persona: para ofrecerle la nota si se queda a medias. */
  nombre: string
  registro: Registro | null
  onRegistro: (registro: Registro) => void
  /** Los campos en pantalla, para llevar el foco al que esté mal. */
  idFecha: string
  idFue: string
}) {
  const [nota, setNota] = useState("")
  const [notaGuardada, setNotaGuardada] = useState("")
  const [fecha, setFecha] = useState(SIN_CAMBIAR)
  const [fue, setFue] = useState(SIN_CAMBIAR)

  const siguiente = registro?.siguiente ?? null
  const fechaAntes = toDatetimeLocalValue(siguiente?.cuando ?? null)
  const fueAntes = toDatetimeLocalValue(registro?.actividad.reportada_en ?? null)
  const cambiaFecha = fecha.valor !== null && fecha.valor !== fechaAntes
  const cambiaFue = fue.valor !== null && fue.valor !== fueAntes
  const actividadId = registro?.actividad.id

  useEffect(() => (actividadId ? usarNota(actividadId) : undefined), [actividadId])

  /** Con cada respuesta guardada. La nota solo se lee la primera vez. */
  function recibir({ actividad }: Registro) {
    if (!registro) {
      const guardada = notaEscrita(actividad.feedback)
      setNotaGuardada(guardada)
      setNota((perfil && leerBorrador(perfil.id, actividad.id)) ?? guardada)
    }
    setFecha(SIN_CAMBIAR)
    setFue(SIN_CAMBIAR)
  }

  function escribirNota(texto: string) {
    setNota(texto)
    if (perfil && actividadId) {
      guardarBorrador(perfil.id, actividadId, texto === notaGuardada ? "" : texto, nombre, notaGuardada)
    }
  }

  function leer(id: string, { valor }: Momento, poner: (momento: Momento) => void, yaPaso: boolean): string | null {
    const campo = document.getElementById(id) as HTMLInputElement | null
    const cuando = campo?.validity.badInput ? null : leerFecha(valor ?? "")
    const error = !cuando
      ? FALTA_FECHA
      : yaPaso && new Date(cuando).getTime() > Date.now()
        ? "Elige un momento que ya pasó."
        : null
    if (error) {
      poner({ valor, error })
      campo?.focus()
      return null
    }
    return cuando
  }

  /** Guarda lo que cambió. `false`: una fecha está mal y no se guardó nada. */
  async function guardar(): Promise<boolean> {
    if (!perfil || !registro) {
      return false
    }
    const reportada_en = cambiaFue ? leer(idFue, fue, setFue, true) : undefined
    const programada_para = cambiaFecha ? leer(idFecha, fecha, setFecha, false) : undefined
    if (reportada_en === null || programada_para === null) {
      return false
    }
    let nuevo = registro
    if (nota !== notaGuardada || reportada_en) {
      await updateActividad({
        perfil,
        id: registro.actividad.id,
        ...(nota !== notaGuardada ? { feedback: nota } : {}),
        ...(reportada_en ? { reportada_en } : {}),
      })
      setNotaGuardada(nota)
      borrarBorrador(perfil.id, registro.actividad.id)
      if (reportada_en) {
        nuevo = { ...nuevo, actividad: { ...nuevo.actividad, reportada_en } }
        onRegistro(nuevo)
      }
    }
    setFue(SIN_CAMBIAR)
    if (siguiente && programada_para) {
      await updateActividad({ perfil, id: siguiente.actividad_id, programada_para })
      onRegistro({ ...nuevo, siguiente: { ...siguiente, cuando: programada_para } })
    }
    setFecha(SIN_CAMBIAR)
    return true
  }

  /** El botón que lo abre desaparece: el foco sigue en el campo. */
  const abrir = (id: string, valor: string, poner: (momento: Momento) => void) => () => {
    poner({ valor, error: null })
    requestAnimationFrame(() => document.getElementById(id)?.focus())
  }
  const cambiar = (poner: (momento: Momento) => void) => (valor: string) => poner({ valor, error: null })

  return {
    hayAlgo: registro !== null && (nota !== notaGuardada || cambiaFecha || cambiaFue),
    nota,
    escribirNota,
    fecha: { ...fecha, abrir: abrir(idFecha, fechaAntes, setFecha), cambiar: cambiar(setFecha) },
    fue: { ...fue, abrir: abrir(idFue, fueAntes, setFue), cambiar: cambiar(setFue) },
    recibir,
    guardar,
    descartar: () => perfil && actividadId && borrarBorrador(perfil.id, actividadId),
  }
}

export type Escrito = ReturnType<typeof useEscrito>
