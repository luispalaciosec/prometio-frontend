export function MensajeError({ id, children }: { id?: string; children: string }) {
  return (
    <p id={id} role="alert" className="text-kicker text-destructive">
      {children}
    </p>
  )
}
