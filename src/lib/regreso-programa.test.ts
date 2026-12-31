import { describe, expect, it } from "vitest"

import { regresoAlPrograma } from "@/lib/regreso-programa"

describe("regresoAlPrograma", () => {
  it.each([
    "https://claude.ai/api/mcp/auth_callback?code=a&state=b",
    "https://claude.com/api/mcp/auth_callback?error=access_denied",
    "https://chatgpt.com/connector/oauth/abc?code=a",
  ])("acepta %s", (url) => {
    expect(regresoAlPrograma(url)).toBe(url)
  })

  it.each([
    "http://claude.ai/x",
    "https://claude.ai:8443/x",
    "https://ana@claude.ai/x",
    "https://ana:clave@claude.ai/x",
    "https://claude.ai@otro.com/x",
    "https://claude.ai.otro.com/x",
    "https://otro.com/claude.ai",
    "https://www.claude.ai/x",
    "https://claude.ai./x",
    "https://otroclaude.ai/x",
    "https://сlaude.ai/x", // «с» cirílica
    "https://chat.openai.com/x",
    "javascript:alert(1)//claude.ai",
    "data:text/html,claude.ai",
    "//claude.ai/x",
    "/pipeline",
    "",
    undefined,
    null,
  ])("rechaza %s", (url) => {
    expect(regresoAlPrograma(url)).toBeNull()
  })
})
