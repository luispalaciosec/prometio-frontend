import { useEffect, useRef, useState } from "react"

import { useMoverOportunidad } from "@/hooks/use-mover-oportunidad"
import type { cargarMovimiento } from "@/lib/registro"
import type { Perfil } from "@/types/perfil"

/** Mueve la venta una vez, con los diálogos de siempre (qué falta, causa de la pérdida), y dice si se movió. */
export function MoverVenta({
  datos: { oportunidad, ...catalogos },
  perfil,
  etapa,
  onFin,
}: {
  datos: Awaited<ReturnType<typeof cargarMovimiento>>
  perfil: Perfil
  etapa: string
  onFin: (movida: boolean) => void
}) {
  const movida = useRef(false)
  const pedido = useRef(false)
  const [empezo, setEmpezo] = useState(false)
  const { mover, dialogos, enCurso } = useMoverOportunidad({
    perfil,
    ...catalogos,
    onMovida: async () => {
      movida.current = true
    },
    onRecargar: async () => {},
  })

  useEffect(() => {
    if (!pedido.current) {
      pedido.current = true
      void mover(oportunidad, etapa, true).finally(() => setEmpezo(true))
    }
  })

  const termino = empezo && !dialogos && Object.keys(enCurso).length === 0
  const fin = useRef(onFin)
  useEffect(() => {
    fin.current = onFin
  })
  useEffect(() => {
    if (termino) {
      fin.current(movida.current)
    }
  }, [termino])

  return dialogos
}
