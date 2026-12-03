// Llamadas a la edge function perla-reservas (Supabase). Solo la URL pública y
// la clave publicable: las llaves de BanxPay viven en los secrets de la función.
const URL_FN = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/perla-reservas`
const CLAVE = import.meta.env.VITE_SUPABASE_ANON_KEY as string

export async function llamar<T>(action: string, datos: Record<string, unknown> = {}): Promise<{ ok: boolean; datos: T }> {
  const r = await fetch(URL_FN, {
    method: 'POST',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json', apikey: CLAVE, Authorization: `Bearer ${CLAVE}` },
    body: JSON.stringify({ action, ...datos }),
  })
  const datosR = (await r.json().catch(() => ({}))) as T
  return { ok: r.ok, datos: datosR }
}
