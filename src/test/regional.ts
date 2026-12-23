import { act } from "@testing-library/react"

import { reiniciarRegional, setRegional } from "@/lib/regional-store"
import type { Regional } from "@/lib/regional"

// Los mismos datos que el catálogo del backend (app/core/paises.py), para probar sin servidor.
export const PRUEBA_PERU: Regional = {
  pais: "PE",
  pais_nombre: "Perú",
  moneda: "PEN",
  zona_horaria: "America/Lima",
  formato_numeros: "punto",
  nombre_impuesto: "IGV",
  nombre_id_fiscal: "RUC",
  prefijo_telefono: "51",
}

export const PRUEBA_COLOMBIA: Regional = {
  pais: "CO",
  pais_nombre: "Colombia",
  moneda: "COP",
  zona_horaria: "America/Bogota",
  formato_numeros: "coma",
  nombre_impuesto: "IVA",
  nombre_id_fiscal: "NIT",
  prefijo_telefono: "57",
}

export const PRUEBA_ESPANA: Regional = {
  pais: "ES",
  pais_nombre: "España",
  moneda: "EUR",
  zona_horaria: "Europe/Madrid",
  formato_numeros: "coma",
  nombre_impuesto: "IVA",
  nombre_id_fiscal: "NIF",
  prefijo_telefono: "34",
}

export const PRUEBA_CHILE: Regional = {
  pais: "CL",
  pais_nombre: "Chile",
  moneda: "CLP",
  zona_horaria: "America/Santiago",
  formato_numeros: "coma",
  nombre_impuesto: "IVA",
  nombre_id_fiscal: "RUT",
  prefijo_telefono: "56",
}

export const PRUEBA_JAPON: Regional = {
  pais: "OTRO",
  pais_nombre: "Japón",
  moneda: "JPY",
  zona_horaria: "Asia/Tokyo",
  formato_numeros: "coma",
  nombre_impuesto: "IVA",
  nombre_id_fiscal: "RUC",
  prefijo_telefono: "81",
}

/** Pruebas: deja los datos de la empresa como si el servidor ya hubiera respondido con estos. */
export function usarRegional(regional: Regional) {
  reiniciarRegional()
  act(() => setRegional(regional))
}

/** Pruebas: vuelve a «sin saber todavía» (formatea como Ecuador) y borra lo guardado en el navegador. */
export function sinRegional() {
  reiniciarRegional()
}
