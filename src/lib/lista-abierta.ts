/**
 * Para `onEscapeKeyDown` de un diálogo: con la lista de un `SearchCombobox` abierta, Escape cierra la lista y no el
 * diálogo.
 */
export function escapeCierraLista(event: KeyboardEvent) {
  if ((event.target as HTMLElement).closest("[data-lista-abierta]")) {
    event.preventDefault()
  }
}
