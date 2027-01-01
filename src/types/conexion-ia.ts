export type ProgramaIa = "claude" | "chatgpt"

/** Lo que pide un programa y con qué cuenta se está viendo. */
export type SolicitudConexionIa = {
  programa: ProgramaIa
  /** Nombre de quien tiene la sesión. */
  persona: string
  vence_en: string
  /** La persona la empezó en Cuenta antes de pedirla. Ausente (servidor anterior) = no. */
  iniciada?: boolean
}

/** El permiso para empezar una conexión con un programa: dura unos minutos y sirve una sola vez. */
export type InicioIa = {
  programa: ProgramaIa
  vence_en: string
  // Lo que sigue no viene del servidor: solo sirve en la pantalla.
  /** Recién empezado aquí: todavía quedan los 15 minutos completos. */
  recien?: boolean
  /** Desde cuándo (en milisegundos) el servidor ya no lo manda: pudo terminar o estar a punto de aparecer la conexión. */
  ausente_desde?: number
  /** Cómo acabó sin que apareciera la conexión: pasó su hora, o terminó antes y no se sabe por qué. */
  fin?: "vencido" | "terminado"
}

export type DecisionConexionIa = {
  /** Dirección de regreso al programa. Antes de abrirla, `regresoAlPrograma()`. */
  ir_a: string
}

/** Una conexión abierta: el permiso que una persona le dio a su Claude o su ChatGPT. */
export type ConexionIa = {
  id: string
  programa: ProgramaIa
  creada_en: string
  /** `null`: todavía no consultó nada. */
  ultimo_uso_en: string | null
}

/** Con el nombre de su dueño: solo la recibe quien administra. */
export type ConexionIaDeEquipo = ConexionIa & { persona: string }

export type EstadoConexionIa<C extends ConexionIa = ConexionIa> = {
  /** El interruptor de la empresa. Apagado, las conexiones quedan en pausa. */
  encendida: boolean
  puede_conectar: boolean
  /** Lo que se pega en Claude o ChatGPT. */
  direccion: string
  conexiones: C[]
  /** Los vigentes de quien consulta. */
  inicios?: InicioIa[]
}
