/** Cómo desplazar la página: sin animación si la persona pidió menos movimiento. */
export const desplazamiento = (): ScrollBehavior =>
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth"
