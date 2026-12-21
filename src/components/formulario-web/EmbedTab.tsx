import { ExternalLink } from "lucide-react"
import { Link } from "react-router-dom"
import { useEffect, useMemo, useState } from "react"

import { useModulo } from "@/hooks/use-modulos"
import { CopyBlock } from "@/components/conectores/CopyBlock"
import { EstadoCard } from "@/components/formulario-web/EstadoCard"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { getFormularioMeta } from "@/lib/api/formulario-config"
import {
  FORMULARIO_UTM_KEYS,
  HCAPTCHA_SITE_KEY_RESPALDO,
  buildSnippet,
  dominioDe,
  formularioCamposPublicUrl,
  formularioDemoUrl,
  formularioMarcaUrl,
  formularioPostUrl,
  getMarcaPublica,
  widgetScriptUrl,
} from "@/lib/formulario-web-urls"

export function EmbedTab() {
  const conMedicion = useModulo("medicion_ads")
  const urls = useMemo(
    () => ({
      widget: widgetScriptUrl(),
      post: formularioPostUrl(),
      marca: formularioMarcaUrl(),
      campos: formularioCamposPublicUrl(),
      demo: formularioDemoUrl(),
      snippet: buildSnippet(),
    }),
    [],
  )

  const [siteKey, setSiteKey] = useState(HCAPTCHA_SITE_KEY_RESPALDO)
  useEffect(() => {
    let activo = true
    getMarcaPublica()
      .then((marca) => {
        if (activo) {
          setSiteKey(marca.hcaptcha_site_key ?? HCAPTCHA_SITE_KEY_RESPALDO)
        }
      })
      .catch(() => {})
    return () => {
      activo = false
    }
  }, [])

  // Sin la pestaña Medición, este es el único sitio donde se ve si el captcha puede verificar envíos.
  // `undefined` = cargando; `null` = no se pudo leer.
  const [captchaListo, setCaptchaListo] = useState<boolean | null | undefined>(undefined)
  useEffect(() => {
    if (conMedicion) {
      return
    }
    let activo = true
    getFormularioMeta()
      .then((meta) => {
        if (activo) {
          setCaptchaListo(meta.hcaptcha_secret_configurado)
        }
      })
      .catch(() => {
        if (activo) {
          setCaptchaListo(null)
        }
      })
    return () => {
      activo = false
    }
  }, [conMedicion])

  return (
    <div className="max-w-2xl space-y-8">
      <section className="space-y-3">
        <h2 className="text-section">Snippet</h2>
        <p className="text-kicker">
          Pega esto en la landing del cliente. El script se sirve desde este mismo frontend; el POST va al
          backend configurado en <span className="font-mono text-micro">VITE_API_URL</span>.
        </p>
        <CopyBlock label="HTML para embeber" value={urls.snippet} multiline />
      </section>

      <section className="space-y-3">
        <h2 className="text-section">Probar en vivo</h2>
        <p className="text-kicker">
          Página pública con el mismo embed y panel UTM. Ábrela en otra pestaña para validar campos, estilos
          y captcha sin sesión.
        </p>
        <Button type="button" variant="outline" asChild>
          <a href={urls.demo} target="_blank" rel="noreferrer">
            Abrir /formulario-demo
            <ExternalLink className="ml-2 size-4" strokeWidth={1.75} />
          </a>
        </Button>
      </section>

      <section className="space-y-3">
        <h2 className="text-section">Endpoints públicos</h2>
        <p className="text-kicker">
          El widget no lleva token. Deriva marca y campos a partir del atributo{" "}
          <span className="font-mono text-micro">api</span> del custom element.
        </p>
        <dl className="space-y-3 surface-card p-4">
          <EndpointRow label="Widget (script CDN)" url={urls.widget} />
          <EndpointRow label="POST alta de contacto" url={urls.post} />
          <EndpointRow label="GET marca + estilos" url={urls.marca} />
          <EndpointRow label="GET campos activos" url={urls.campos} />
        </dl>
      </section>

      <section className="space-y-3">
        <h2 className="text-section">UTM y click IDs</h2>
        <p className="text-kicker">
          El script lee estos parámetros en <strong>cualquier página del sitio donde esté instalado</strong> (no solo en
          la del formulario) y recuerda el primer y el último anuncio de la persona durante 90 días en su navegador.
          Al enviar, manda ambos junto con las cookies <span className="font-mono text-micro">_fbp</span>/
          <span className="font-mono text-micro">_fbc</span>. Instala el script en todas las páginas, no solo en la del
          formulario: si solo está ahí, la atribución se pierde cuando la persona navega antes de llenarlo.
        </p>
        <ul className="divide-y divide-border surface-card">
          {FORMULARIO_UTM_KEYS.map((key) => (
            <li key={key} className="flex items-center justify-between gap-3 px-4 py-3">
              <span className="font-mono text-ui">{key}</span>
              <Badge variant="outline">Opcional</Badge>
            </li>
          ))}
        </ul>
        <p className="text-kicker">
          Ejemplo de prueba:{" "}
          <span className="font-mono text-micro">
            /formulario-demo?utm_source=google&amp;utm_medium=cpc&amp;utm_campaign=prueba
          </span>
        </p>
      </section>

      <section className="space-y-3 surface-card p-4">
        <h2 className="text-section">hCaptcha</h2>
        <p className="text-kicker">
          {conMedicion ? (
            <>
              Site key pública embebida en el widget. El secret key y el estado de Meta/GA4 están en{" "}
              <Link
                to="/configuracion/formulario-web?tab=medicion"
                className="text-ui-medium underline-offset-4 hover:underline"
              >
                Medición
              </Link>
              .
            </>
          ) : (
            "Site key pública embebida en el widget."
          )}
        </p>
        <p className="break-all font-mono text-ui">{siteKey}</p>
        {conMedicion ? null : (
          <EstadoCard
            titulo="Verificación del servidor"
            descripcion="Sin la clave secreta, el formulario rechaza todos los envíos."
            activo={captchaListo ?? null}
            fallo={captchaListo === null}
            activoLabel="Activa"
            inactivoLabel="No configurada — el formulario rechaza los envíos"
          />
        )}
      </section>
    </div>
  )
}

function EndpointRow({ label, url }: { label: string; url: string }) {
  return (
    <div>
      <dt className="text-kicker">{label}</dt>
      <dd className="text-ui-medium">{dominioDe(url)}</dd>
      <dd className="break-all text-kicker">{url}</dd>
    </div>
  )
}
