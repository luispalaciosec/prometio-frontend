import { afterEach, describe, expect, it, vi } from "vitest"

import {
  deleteHojaOrganizacion,
  getHojaOrganizacion,
  getVistaPreviaMarca,
  uploadHojaOrganizacion,
} from "@/lib/api/organizacion"

function responder(respuesta: Response) {
  const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(respuesta)
  vi.stubGlobal("fetch", fetchMock)
  return () => {
    const [url, init] = fetchMock.mock.calls[0]
    return { ruta: String(url).replace(/^.*\/organizacion/, "/organizacion"), init: init ?? {} }
  }
}

describe("API de la hoja membretada", () => {
  afterEach(() => vi.unstubAllGlobals())

  it("sube la hoja como archivo", async () => {
    const llamada = responder(Response.json({ id: "o1" }))
    const file = new File(["x"], "hoja.png", { type: "image/png" })
    await uploadHojaOrganizacion(file)
    expect(llamada().ruta).toBe("/organizacion/hoja")
    expect(llamada().init.method).toBe("POST")
    expect((llamada().init.body as FormData).get("file")).toBeInstanceOf(File)
  })

  it("la quita y la lee", async () => {
    let llamada = responder(Response.json({ id: "o1" }))
    await deleteHojaOrganizacion()
    expect(llamada().init.method).toBe("DELETE")
    llamada = responder(new Response("jpg"))
    expect(await (await getHojaOrganizacion()).text()).toBe("jpg")
    expect(llamada().ruta).toBe("/organizacion/hoja")
  })

  it("la vista previa manda el borrador en JSON y devuelve el PDF", async () => {
    const llamada = responder(new Response("%PDF"))
    const borrador = { hoja_modo: "automatica", documentos_tipografia: "inter" } as const
    const pdf = await getVistaPreviaMarca(borrador)
    expect(await pdf.text()).toBe("%PDF")
    expect(pdf.type).toBe("application/pdf") // el servidor simulado respondió text/plain
    expect(llamada().ruta).toBe("/organizacion/marca/vista-previa")
    expect(llamada().init.method).toBe("POST")
    expect(JSON.parse(String(llamada().init.body))).toEqual(borrador)
    expect(new Headers(llamada().init.headers).get("Content-Type")).toBe("application/json")
  })
})
