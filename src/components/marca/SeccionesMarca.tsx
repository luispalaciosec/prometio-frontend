import type { ReactNode } from "react"

import { SeccionColores } from "@/components/marca/SeccionColores"
import { SeccionHoja } from "@/components/marca/SeccionHoja"
import { SeccionLogos } from "@/components/marca/SeccionLogos"
import { SeccionTipografia } from "@/components/marca/SeccionTipografia"
import { VistaPreviaDocumento } from "@/components/marca/VistaPreviaDocumento"
import type { Nivel } from "@/components/marca/nivel"
import type { Marca } from "@/hooks/use-marca"

/** Logos, colores, tipografía, hoja y vista previa. `children` va entre los logos y los colores. */
export function SeccionesMarca({
  marca,
  nivel,
  children,
}: {
  marca: Marca
  nivel?: Nivel
  children?: ReactNode
}) {
  const { org, borrador, conDocumentos, logo, hoja, vista, cambiar } = marca
  return (
    <div className="space-y-8">
      <SeccionLogos
        nivel={nivel}
        ocupado={marca.ocupado}
        subiendo={logo.subiendo}
        error={logo.error}
        onSubir={(cual, file) => void logo.subir(cual, file)}
      />
      {children}
      <SeccionColores
        nivel={nivel}
        valores={borrador}
        conMuestra={!conDocumentos}
        error={marca.errorCampo}
        onChange={cambiar}
      />
      {conDocumentos ? (
        <>
          <SeccionTipografia
            nivel={nivel}
            valor={borrador.tipografia}
            error={marca.errorTipografia}
            onChange={(value) => cambiar("tipografia", value)}
          />
          <SeccionHoja
            nivel={nivel}
            valores={borrador}
            guardada={hoja.tieneHoja ? { tamano: org?.hoja_tamano ?? "a4", enUso: org?.hoja_modo === "propia" } : null}
            imagen={hoja.imagen}
            errorImagen={hoja.errorImagen}
            ocupada={hoja.ocupada}
            bloqueada={marca.guardando || logo.subiendo != null}
            error={hoja.error}
            revisados={hoja.revisada}
            onChange={cambiar}
            onSubir={(file) => void hoja.subir(file)}
            onQuitar={() => void hoja.quitar()}
          />
          <VistaPreviaDocumento
            nivel={nivel}
            url={vista.mostrada?.url ?? null}
            desactualizada={vista.mostrada?.clave !== vista.clave}
            cargando={vista.pidiendo === vista.clave}
            error={vista.error}
            onPedir={vista.pedir}
          />
        </>
      ) : null}
    </div>
  )
}
