/** ¿Se puede mover el foco? Sí, si sigue en lo que se pulsó (`id`) o se perdió; si la persona ya está en otro sitio, no. */
export function focoLibre(id: string): boolean {
  const conFoco = document.activeElement
  return !conFoco || conFoco === document.body || conFoco.id === id
}
