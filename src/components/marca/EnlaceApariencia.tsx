/** En otra pestaña: salir de la pantalla perdería lo que aún no se guarda. */
export function EnlaceApariencia() {
  return (
    <a
      href="/configuracion/formulario-web?tab=apariencia"
      target="_blank"
      rel="noopener"
      className="underline underline-offset-4"
    >
      su apariencia
      <span className="sr-only"> (en otra pestaña)</span>
    </a>
  )
}
