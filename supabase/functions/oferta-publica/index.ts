// Función `oferta-publica`: la ÚNICA puerta de la liga de oferta (se despliega sin verificación de JWT). Valida clave, vigencia y revocación;
// una clave inexistente, vencida o revocada responde igual. Nunca devuelve costo ni datos de otros envíos.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { leerSolicitud, vigente, vistaPublica } from "./acceso.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" } });
const NO_DISPONIBLE = "Esta liga no está disponible. Pide una nueva a quien te la envió.";

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const s = leerSolicitud(await req.json().catch(() => null));
  if (!s) return json({ error: NO_DISPONIBLE }, 404);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  const { data: envio, error } = await db.from("degasa_oferta_envios").select("*").eq("clave", s.clave).maybeSingle();
  if (error) return json({ error: "Servicio no disponible; reintenta en unos minutos." }, 503);
  if (!envio || !vigente(envio)) return json({ error: NO_DISPONIBLE }, 404);

  if (s.accion === "responder") {
    const r = await db.rpc("degasa_responder_envio", { p_clave: s.clave, p_respuestas: s.respuestas, p_comentario: s.comentario });
    if (r.error) return json({ error: "No se pudo guardar tu respuesta; reintenta." }, 500);
  } else if (!envio.abierto_en) {
    await db.from("degasa_oferta_envios").update({ abierto_en: new Date().toISOString() }).eq("id", envio.id);
  }
  const lineas = await db.from("degasa_oferta_envio_lineas").select("*").eq("envio_id", envio.id).order("cliente").order("material");
  if (lineas.error) return json({ error: "Servicio no disponible; reintenta en unos minutos." }, 503);
  return json(vistaPublica(envio, lineas.data));
});
