import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom"

import { AppShell } from "@/components/app-shell"
import { AuthProvider } from "@/components/auth-provider"
import {
  AdminRoute,
  GuestRoute,
  KioskRoute,
  MarketingRoute,
  ProtectedRoute,
  ProveedoresRoute,
  SupervisorRoute,
  VentasRoute,
} from "@/components/auth-routes"
import { ServicioWizardPage } from "@/components/servicio-wizard/ServicioWizardPage"
import { ServiciosConfigLayout } from "@/components/servicios-config-layout"
import { TemaPerfilSync } from "@/components/tema-perfil-sync"
import { ThemeProvider } from "@/components/theme-provider"
import { Toaster } from "@/components/ui/sonner"
import { AuthCallbackPage } from "@/pages/AuthCallbackPage"
import { InvitacionPage } from "@/pages/InvitacionPage"
import { RestablecerPage } from "@/pages/RestablecerPage"
import { BasecampCallbackPage } from "@/pages/BasecampCallbackPage"
import { AlertasPage } from "@/pages/AlertasPage"
import { ActividadesPage } from "@/pages/ActividadesPage"
import { ResumenPage } from "@/pages/ResumenPage"
import { AtribucionPage } from "@/pages/AtribucionPage"
import { AuditoriaPage } from "@/pages/AuditoriaPage"
import { CumpleanosPage } from "@/pages/CumpleanosPage"
import { LeadsPorAtenderPage } from "@/pages/LeadsPorAtenderPage"
import { BandejaPage } from "@/pages/BandejaPage"
import { CategoriasServicioPage } from "@/pages/CategoriasServicioPage"
import { ContificoProductosPage } from "@/pages/ContificoProductosPage"
import { useUsaPilares } from "@/hooks/use-usa-pilares"
import { CausasPerdidaPage } from "@/pages/CausasPerdidaPage"
import { CalendarioPage } from "@/pages/CalendarioPage"
import { ConfiguracionPage } from "@/pages/ConfiguracionPage"
import { ConectoresPage } from "@/pages/ConectoresPage"
import { ContactoPage } from "@/pages/ContactoPage"
import { ContratoPage } from "@/pages/ContratoPage"
import { ContratosLayout } from "@/components/contratos/ContratosLayout"
import { ContratosPage } from "@/pages/ContratosPage"
import { ProyeccionContratosPage } from "@/pages/ProyeccionContratosPage"
import { RenovacionesPage } from "@/pages/RenovacionesPage"
import { ContactosPage } from "@/pages/ContactosPage"
import { CotizacionPage } from "@/pages/CotizacionPage"
import { CotizacionesPage } from "@/pages/CotizacionesPage"
import { DashboardPage } from "@/pages/DashboardPage"
import { EmpresaPage } from "@/pages/EmpresaPage"
import { EmpresasPage } from "@/pages/EmpresasPage"
import { EtapasConfigPage } from "@/pages/EtapasConfigPage"
import { FacturasPage } from "@/pages/FacturasPage"
import { HomePage } from "@/pages/HomePage"
import { LoginPage } from "@/pages/LoginPage"
import { MarcaPage } from "@/pages/MarcaPage"
import { ModulosConfigPage } from "@/pages/ModulosConfigPage"
import { MargenesConfigPage } from "@/pages/MargenesConfigPage"
import { ParametrosGeneralesPage } from "@/pages/ParametrosGeneralesPage"
import { AsignacionLeadsPage } from "@/pages/AsignacionLeadsPage"
import { MetaComercialPage } from "@/pages/MetaComercialPage"
import { PipelinePage } from "@/pages/PipelinePage"
import { ProveedoresPage } from "@/pages/ProveedoresPage"
import { OportunidadPage } from "@/pages/OportunidadPage"
import { SaludPage } from "@/pages/SaludPage"
import { SeoPage } from "@/pages/SeoPage"
import { ServiciosPage } from "@/pages/ServiciosPage"
import { TarifasInternasPage } from "@/pages/TarifasInternasPage"
import { TimelinePage } from "@/pages/TimelinePage"
import { CuentaPage } from "@/pages/CuentaPage"
import { UsuariosPage } from "@/pages/UsuariosPage"
import { FormularioWebPage } from "@/pages/FormularioWebPage"
import { WebhooksPage } from "@/pages/WebhooksPage"
import { LinkedInCriteriosPage } from "@/pages/LinkedInCriteriosPage"
import { ProspeccionLinkedInLayout } from "@/components/prospeccion/ProspeccionLinkedInLayout"
import { ProspeccionLinkedInPage } from "@/pages/ProspeccionLinkedInPage"
import { ProspeccionLinkedInRendimientoPage } from "@/pages/ProspeccionLinkedInRendimientoPage"
import { TiposDocumentoPage } from "@/pages/TiposDocumentoPage"
import { TvPanelPage } from "@/pages/TvPanelPage"

/** Sin pilares no hay nada que mapear: se vuelve a Configuración. */
function ContificoProductosSoloConPilares() {
  return useUsaPilares() ? <ContificoProductosPage /> : <Navigate to="/configuracion" replace />
}

export default function App() {
  return (
    <ThemeProvider defaultTheme="light" storageKey="prometio-theme">
      <AuthProvider>
        <TemaPerfilSync />
        <BrowserRouter>
          <Routes>
            <Route path="/auth/callback" element={<AuthCallbackPage />} />
            <Route path="/auth/invitacion" element={<InvitacionPage />} />
            <Route path="/restablecer" element={<RestablecerPage />} />
            <Route path="/auth/basecamp/callback" element={<BasecampCallbackPage />} />
            <Route
              path="/login"
              element={
                <GuestRoute>
                  <LoginPage />
                </GuestRoute>
              }
            />
            <Route
              element={
                <ProtectedRoute>
                  <AppShell />
                </ProtectedRoute>
              }
            >
              <Route path="/" element={<HomePage />} />
              <Route
                path="/resumen"
                element={
                  <VentasRoute>
                    <ResumenPage />
                  </VentasRoute>
                }
              />
              <Route
                path="/leads"
                element={
                  <VentasRoute>
                    <LeadsPorAtenderPage />
                  </VentasRoute>
                }
              />
              <Route path="/cuenta" element={<CuentaPage />} />
              <Route
                path="/pipeline"
                element={
                  <VentasRoute>
                    <PipelinePage />
                  </VentasRoute>
                }
              />
              <Route
                path="/pipeline/:id"
                element={
                  <VentasRoute>
                    <OportunidadPage />
                  </VentasRoute>
                }
              />
              <Route
                path="/bandeja"
                element={
                  <VentasRoute>
                    <BandejaPage />
                  </VentasRoute>
                }
              />
              <Route
                path="/bandeja/:id"
                element={
                  <VentasRoute>
                    <BandejaPage />
                  </VentasRoute>
                }
              />
              <Route
                path="/empresas"
                element={
                  <VentasRoute>
                    <EmpresasPage />
                  </VentasRoute>
                }
              />
              <Route
                path="/empresas/:id"
                element={
                  <VentasRoute>
                    <EmpresaPage />
                  </VentasRoute>
                }
              />
              <Route
                path="/prospeccion-linkedin"
                element={
                  <VentasRoute>
                    <ProspeccionLinkedInLayout />
                  </VentasRoute>
                }
              >
                <Route index element={<ProspeccionLinkedInPage />} />
                <Route path="rendimiento" element={<ProspeccionLinkedInRendimientoPage />} />
                <Route
                  path="configuracion"
                  element={
                    <AdminRoute>
                      <LinkedInCriteriosPage sinEncabezado />
                    </AdminRoute>
                  }
                />
              </Route>
              <Route
                path="/contactos"
                element={
                  <VentasRoute>
                    <ContactosPage />
                  </VentasRoute>
                }
              />
              <Route
                path="/contactos/:id"
                element={
                  <VentasRoute>
                    <ContactoPage />
                  </VentasRoute>
                }
              />
              <Route
                path="/cotizaciones"
                element={
                  <VentasRoute>
                    <CotizacionesPage />
                  </VentasRoute>
                }
              />
              <Route
                path="/cotizaciones/:id"
                element={
                  <VentasRoute>
                    <CotizacionPage />
                  </VentasRoute>
                }
              />
              <Route
                path="/contratos"
                element={
                  <VentasRoute>
                    <ContratosLayout />
                  </VentasRoute>
                }
              >
                <Route index element={<ContratosPage />} />
                <Route path="renovaciones" element={<RenovacionesPage />} />
                <Route path="proyeccion" element={<ProyeccionContratosPage />} />
              </Route>
              <Route
                path="/contratos/:id"
                element={
                  <VentasRoute>
                    <ContratoPage />
                  </VentasRoute>
                }
              />
              <Route
                path="/facturas"
                element={
                  <VentasRoute>
                    <FacturasPage />
                  </VentasRoute>
                }
              />
              <Route
                path="/proveedores"
                element={
                  <ProveedoresRoute>
                    <ProveedoresPage />
                  </ProveedoresRoute>
                }
              />
              <Route path="/configuracion/proveedores" element={<Navigate to="/proveedores" replace />} />
              <Route
                path="/alertas"
                element={
                  <VentasRoute>
                    <AlertasPage />
                  </VentasRoute>
                }
              />
              <Route
                path="/dashboard"
                element={
                  <VentasRoute>
                    <DashboardPage />
                  </VentasRoute>
                }
              />
              <Route
                path="/agenda/actividades"
                element={
                  <VentasRoute>
                    <ActividadesPage />
                  </VentasRoute>
                }
              />
              <Route
                path="/agenda/calendario"
                element={
                  <VentasRoute>
                    <CalendarioPage />
                  </VentasRoute>
                }
              />
              <Route
                path="/agenda/timeline"
                element={
                  <VentasRoute>
                    <TimelinePage />
                  </VentasRoute>
                }
              />
              <Route
                path="/cumpleanos"
                element={
                  <VentasRoute>
                    <CumpleanosPage />
                  </VentasRoute>
                }
              />
              <Route
                path="/atribucion"
                element={
                  <MarketingRoute>
                    <AtribucionPage />
                  </MarketingRoute>
                }
              />
              <Route
                path="/seo"
                element={
                  <MarketingRoute>
                    <SeoPage />
                  </MarketingRoute>
                }
              />
              <Route
                path="/salud"
                element={
                  <AdminRoute>
                    <SaludPage />
                  </AdminRoute>
                }
              />
              <Route
                path="/auditoria"
                element={
                  <AdminRoute>
                    <AuditoriaPage />
                  </AdminRoute>
                }
              />
              <Route
                path="/usuarios"
                element={
                  <AdminRoute>
                    <UsuariosPage />
                  </AdminRoute>
                }
              />
              <Route
                path="/configuracion"
                element={
                  <AdminRoute>
                    <ConfiguracionPage />
                  </AdminRoute>
                }
              />
              <Route
                path="/configuracion/servicios"
                element={
                  <AdminRoute>
                    <ServiciosConfigLayout />
                  </AdminRoute>
                }
              >
                <Route index element={<ServiciosPage />} />
                <Route path="categorias" element={<CategoriasServicioPage />} />
              </Route>
              <Route
                path="/configuracion/servicios/nuevo"
                element={
                  <AdminRoute>
                    <ServicioWizardPage />
                  </AdminRoute>
                }
              />
              <Route
                path="/configuracion/servicios/:id"
                element={
                  <AdminRoute>
                    <ServicioWizardPage />
                  </AdminRoute>
                }
              />
              <Route
                path="/configuracion/tarifas-internas"
                element={
                  <AdminRoute>
                    <TarifasInternasPage />
                  </AdminRoute>
                }
              />
              <Route
                path="/configuracion/causas-perdida"
                element={
                  <AdminRoute>
                    <CausasPerdidaPage />
                  </AdminRoute>
                }
              />
              <Route
                path="/configuracion/tipos-documento"
                element={
                  <AdminRoute>
                    <TiposDocumentoPage />
                  </AdminRoute>
                }
              />
              <Route
                path="/configuracion/contifico-productos"
                element={
                  <AdminRoute>
                    <ContificoProductosSoloConPilares />
                  </AdminRoute>
                }
              />
              <Route
                path="/configuracion/etapas"
                element={
                  <AdminRoute>
                    <EtapasConfigPage />
                  </AdminRoute>
                }
              />
              <Route
                path="/configuracion/margenes"
                element={
                  <AdminRoute>
                    <MargenesConfigPage />
                  </AdminRoute>
                }
              />
              <Route
                path="/configuracion/parametros"
                element={
                  <AdminRoute>
                    <ParametrosGeneralesPage />
                  </AdminRoute>
                }
              />
              <Route
                path="/configuracion/asignacion-leads"
                element={
                  <SupervisorRoute>
                    <AsignacionLeadsPage />
                  </SupervisorRoute>
                }
              />
              <Route
                path="/configuracion/meta-comercial"
                element={
                  <SupervisorRoute>
                    <MetaComercialPage />
                  </SupervisorRoute>
                }
              />
              <Route
                path="/configuracion/conectores"
                element={
                  <AdminRoute>
                    <ConectoresPage />
                  </AdminRoute>
                }
              />
              <Route
                path="/configuracion/formulario-web"
                element={
                  <AdminRoute>
                    <FormularioWebPage />
                  </AdminRoute>
                }
              />
              <Route
                path="/configuracion/webhooks"
                element={
                  <AdminRoute>
                    <WebhooksPage />
                  </AdminRoute>
                }
              />
              <Route
                path="/configuracion/linkedin-criterios"
                element={<Navigate to="/prospeccion-linkedin/configuracion" replace />}
              />
              <Route
                path="/configuracion/modulos"
                element={
                  <AdminRoute>
                    <ModulosConfigPage />
                  </AdminRoute>
                }
              />
              <Route
                path="/configuracion/marca"
                element={
                  <AdminRoute>
                    <MarcaPage />
                  </AdminRoute>
                }
              />
            </Route>
            <Route
              path="/tv"
              element={
                <KioskRoute>
                  <TvPanelPage />
                </KioskRoute>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
        <Toaster />
      </AuthProvider>
    </ThemeProvider>
  )
}
