import { cleanup, configure } from "@testing-library/react"
import { afterEach } from "vitest"

// Con la máquina ocupada, el primer montaje de la app tarda más que el segundo que se espera por defecto.
configure({ asyncUtilTimeout: 4000 })

// Sin los globales de Vitest, Testing Library no desmonta solo entre tests.
afterEach(() => {
  cleanup()
})
