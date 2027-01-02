import path from "node:path"
import { fileURLToPath } from "node:url"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vitest/config"

const __dirname = path.dirname(fileURLToPath(import.meta.url))

// Config propia de los tests: sin Tailwind ni el proxy del servidor de desarrollo.
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.{ts,tsx}"],
    setupFiles: ["src/test/setup.ts"],
    restoreMocks: true,
    // Las pruebas de la barra del celular aplican sus reglas de verdad.
    css: { include: [/barra-celular\.css/] },
    // Varias pruebas montan la app entera; con la máquina ocupada pasan de los 5 s por defecto.
    testTimeout: 15_000,
  },
})
