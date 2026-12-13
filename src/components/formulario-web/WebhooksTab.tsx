import { Link } from "react-router-dom"

export function WebhooksTab() {
  return (
    <p className="max-w-prose text-kicker">
      Los webhooks ahora se configuran en{" "}
      <Link to="/configuracion/webhooks" className="underline underline-offset-2">
        Configuración → Webhooks
      </Link>
      .
    </p>
  )
}
