/** En el celular, los controles de un diálogo miden al menos 44 px; en escritorio conservan su tamaño. */
export const CONTROLES_CELULAR =
  "max-sm:[&_button]:min-h-11 max-sm:[&_input]:min-h-11 max-sm:[&_[data-slot=dialog-close]]:min-w-11"

/** Las opciones de una lista desplegable, que se dibujan fuera del diálogo. */
export const OPCIONES_CELULAR = "max-sm:[&_[role=option]]:min-h-11"
