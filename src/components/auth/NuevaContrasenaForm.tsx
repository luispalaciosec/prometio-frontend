import { useState, type FormEvent } from "react"
import { Loader2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { supabase } from "@/lib/supabase"

type NuevaContrasenaFormProps = {
  onGuardado: () => void
  textoBoton: string
  /** Prefijo de los id de los campos, para no repetirlos si hay dos formularios en la página. */
  idPrefix?: string
}

export function NuevaContrasenaForm({
  onGuardado,
  textoBoton,
  idPrefix = "nueva",
}: NuevaContrasenaFormProps) {
  const [password, setPassword] = useState("")
  const [confirmacion, setConfirmacion] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function guardar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    if (password.length < 8) {
      setError("La contraseña debe tener al menos 8 caracteres.")
      return
    }
    if (password !== confirmacion) {
      setError("Las contraseñas no coinciden.")
      return
    }

    setSubmitting(true)
    const { error: updateError } = await supabase.auth.updateUser({ password })
    setSubmitting(false)

    if (updateError) {
      setError(updateError.message)
      return
    }

    setPassword("")
    setConfirmacion("")
    onGuardado()
  }

  return (
    <form className="flex flex-col gap-4" onSubmit={(event) => void guardar(event)}>
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${idPrefix}-password`}>Contraseña</Label>
        <Input
          id={`${idPrefix}-password`}
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          className="h-9"
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${idPrefix}-confirm`}>Confirmar contraseña</Label>
        <Input
          id={`${idPrefix}-confirm`}
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          value={confirmacion}
          onChange={(event) => setConfirmacion(event.target.value)}
          className="h-9"
        />
      </div>
      {error ? (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}
      <Button type="submit" className="h-9 w-full" disabled={submitting}>
        {submitting ? <Loader2 className="animate-spin" /> : textoBoton}
      </Button>
    </form>
  )
}
