/**
 * Logo de la organización. Sobre oscuro usa logo_url_oscuro (o el claro si no hay).
 * Si no hay ninguno, el mark fijo de prometIO.
 */
import { cn } from "@/lib/utils"
import { useOrgStore } from "@/store/org-store"

export function PrometioLogo({
  onDark = false,
  unaLinea = false,
  className,
}: {
  onDark?: boolean
  /** Recorta con puntos suspensivos un nombre que no quepa. */
  unaLinea?: boolean
  className?: string
}) {
  const org = useOrgStore((state) => state.organizacion)
  const wordmark = org?.nombre || "prometIO"
  const src = onDark ? (org?.logo_url_oscuro ?? org?.logo_url) : org?.logo_url

  return (
    <span className={`inline-flex items-center gap-2 ${className ?? ""}`}>
      {src ? (
        <img
          src={src}
          alt=""
          className="h-7 w-auto max-w-28 shrink-0 object-contain"
        />
      ) : (
        <svg
          viewBox="0 0 28 28"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="size-7 shrink-0"
          aria-hidden
        >
          <rect width="28" height="28" rx="7" className="fill-primary" />
          <path
            d="M8 18.5c3.2-6 8.8-6 12 0"
            className="stroke-highlight"
            strokeWidth="2.2"
            strokeLinecap="round"
            fill="none"
          />
          <circle cx="14" cy="11" r="2.2" className="fill-primary-foreground" />
        </svg>
      )}
      <span
        title={unaLinea ? wordmark : undefined}
        className={cn(
          "font-heading text-base font-semibold tracking-tight",
          onDark ? "text-white" : "text-foreground",
          unaLinea && "min-w-0 truncate",
        )}
      >
        {wordmark === "prometIO" ? (
          <>
            promet<span className="text-primary">IO</span>
          </>
        ) : (
          wordmark
        )}
      </span>
    </span>
  )
}
