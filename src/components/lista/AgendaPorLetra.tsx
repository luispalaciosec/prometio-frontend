import { useRef, type ReactNode } from "react"

/** Una lista por letra, con el índice para saltar a cada una. `children` pinta los `<li>` de un grupo. */
export function AgendaPorLetra<G extends { letra: string }>({
  grupos,
  children,
}: {
  grupos: G[]
  children: (grupo: G) => ReactNode
}) {
  const titulos = useRef(new Map<string, HTMLHeadingElement>())

  function irA(letra: string) {
    const titulo = titulos.current.get(letra)
    // El título es fijo mientras se recorre su letra: se desplaza hasta su sección, no hasta él.
    titulo?.parentElement?.scrollIntoView({ block: "start" })
    titulo?.focus({ preventScroll: true })
  }

  return (
    <div className="flex flex-col md:flex-row-reverse md:items-start md:gap-4">
      <nav
        aria-label="Ir a una letra"
        className="sticky top-0 z-20 -mx-4 flex gap-1 overflow-x-auto [scrollbar-width:none] bg-background px-4 py-2 md:top-4 md:mx-0 md:max-h-[calc(100svh-2rem-var(--alto-barra,0px))] md:flex-col md:gap-0 md:overflow-y-auto md:p-0"
      >
        {grupos.map(({ letra }) => (
          <button
            key={letra}
            type="button"
            aria-label={letra === "#" ? "Otros" : letra}
            onClick={() => irA(letra)}
            className="flex size-9 shrink-0 items-center justify-center rounded-md text-ui-medium text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/30 md:h-6 md:w-8 md:text-[12px]"
          >
            {letra}
          </button>
        ))}
      </nav>
      <div className="min-w-0 flex-1">
        {grupos.map((grupo) => (
          <section
            key={grupo.letra}
            aria-label={grupo.letra === "#" ? "Otros" : `Letra ${grupo.letra}`}
            className="scroll-mt-13 pb-4 md:scroll-mt-0"
          >
            <h2
              ref={(nodo) => {
                if (nodo) titulos.current.set(grupo.letra, nodo)
                else titulos.current.delete(grupo.letra)
              }}
              tabIndex={-1}
              className="sticky top-13 z-10 bg-background py-1.5 text-section outline-none md:top-0"
            >
              {grupo.letra}
            </h2>
            <ul className="surface-card divide-y divide-border">{children(grupo)}</ul>
          </section>
        ))}
      </div>
    </div>
  )
}
