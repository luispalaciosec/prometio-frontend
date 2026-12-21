import { ExternalLink } from "lucide-react"
import { useSearchParams } from "react-router-dom"

import { AparienciaTab } from "@/components/formulario-web/AparienciaTab"
import { CamposTab } from "@/components/formulario-web/CamposTab"
import { EmbedTab } from "@/components/formulario-web/EmbedTab"
import { MedicionTab } from "@/components/formulario-web/MedicionTab"
import { WebhooksTab } from "@/components/formulario-web/WebhooksTab"
import { PageHeader } from "@/components/page-header"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useModulo } from "@/hooks/use-modulos"
import { formularioDemoUrl } from "@/lib/formulario-web-urls"

const TAB_IDS = ["embed", "campos", "apariencia", "webhooks", "medicion"] as const
type TabId = (typeof TAB_IDS)[number]

function esTabId(value: string | null): value is TabId {
  return TAB_IDS.includes(value as TabId)
}

export function FormularioWebPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const conMedicion = useModulo("medicion_ads")
  const tabParam = searchParams.get("tab")
  // Una pestaña oculta (enlace viejo) cae en la primera visible.
  const tab = esTabId(tabParam) && (conMedicion || tabParam !== "medicion") ? tabParam : "embed"

  function setTab(next: string) {
    if (!esTabId(next) || (next === "medicion" && !conMedicion)) {
      return
    }
    setSearchParams(next === "embed" ? {} : { tab: next }, { replace: true })
  }

  return (
    <>
      <PageHeader
        title="Formulario web"
        description={
          conMedicion
            ? "Widget público: snippet, campos, look & feel y medición."
            : "Widget público: snippet, campos y look & feel."
        }
        action={
          <Button type="button" variant="outline" asChild>
            <a href={formularioDemoUrl()} target="_blank" rel="noreferrer">
              Abrir demo
              <ExternalLink className="ml-2 size-4" strokeWidth={1.75} />
            </a>
          </Button>
        }
      />
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="h-auto flex-wrap">
          <TabsTrigger value="embed">Embed</TabsTrigger>
          <TabsTrigger value="campos">Campos</TabsTrigger>
          <TabsTrigger value="apariencia">Look & feel</TabsTrigger>
          <TabsTrigger value="webhooks">Webhooks</TabsTrigger>
          {conMedicion ? <TabsTrigger value="medicion">Medición</TabsTrigger> : null}
        </TabsList>
        <TabsContent value="embed">
          <EmbedTab />
        </TabsContent>
        <TabsContent value="campos">
          <CamposTab />
        </TabsContent>
        <TabsContent value="apariencia">
          <AparienciaTab />
        </TabsContent>
        <TabsContent value="webhooks">
          <WebhooksTab />
        </TabsContent>
        {conMedicion ? (
          <TabsContent value="medicion">
            <MedicionTab />
          </TabsContent>
        ) : null}
      </Tabs>
    </>
  )
}
