import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"

export function EstadoCard({
  titulo,
  descripcion,
  activo,
  activoLabel,
  inactivoLabel,
  fallo = false,
}: {
  titulo: string
  descripcion: string
  activo: boolean | null
  activoLabel: string
  inactivoLabel: string
  /** La consulta del estado falló: no se sabe si está activo. */
  fallo?: boolean
}) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-section">{titulo}</CardTitle>
        <CardDescription className="text-kicker">{descripcion}</CardDescription>
      </CardHeader>
      <CardContent>
        {fallo ? (
          <p className="text-kicker">No se pudo comprobar</p>
        ) : activo == null ? (
          <span className="inline-block h-5 w-28 animate-pulse rounded-full bg-muted" aria-hidden />
        ) : activo ? (
          <Badge variant="success">{activoLabel}</Badge>
        ) : (
          <Badge variant="warning">{inactivoLabel}</Badge>
        )}
      </CardContent>
    </Card>
  )
}
