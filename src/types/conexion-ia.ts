export type ProgramaIa = "claude" | "chatgpt"

/** Lo que pide un programa y con qué cuenta se está viendo. */
export type SolicitudConexionIa = {
  programa: ProgramaIa
  /** Nombre de quien tiene la sesión. */
  persona: string
  vence_en: string
}

export type DecisionConexionIa = {
  /** Dirección de regreso al programa. Antes de abrirla, `regresoAlPrograma()`. */
  ir_a: string
}
