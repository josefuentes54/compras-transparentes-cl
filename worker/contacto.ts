/** Formulario de contacto: valida el mensaje y lo envía por correo. No guarda nada. */

type Correo = { from: { email: string; name: string }; to: string; replyTo: string; subject: string; text: string };
export type EntornoContacto = {
  CORREO: { send(correo: Correo): Promise<unknown> };
  LIMITE: { limit(opciones: { key: string }): Promise<{ success: boolean }> };
  DESTINO?: string;
};

const REMITENTE = { email: "formulario@stoasolutions.cl", name: "Compras Transparentes" };
const CORREO_VALIDO = /^[^\s@<>"',;]{1,64}@[^\s@<>"',;]{1,190}\.[a-z]{2,}$/i;
const LARGO_MAXIMO = 20_000;
const FALLA = "No pudimos enviar tu mensaje. Escríbenos a contacto@stoasolutions.cl.";

const responder = (status: number, error?: string) =>
  Response.json(error ? { error } : { ok: true }, { status, headers: { "Cache-Control": "no-store" } });

export async function contacto(request: Request, env: EntornoContacto): Promise<Response> {
  if (request.method !== "POST") return responder(405, "Método no permitido.");
  // Solo desde el formulario de esta misma página.
  if (request.headers.get("Origin") !== new URL(request.url).origin) return responder(403, "Origen no permitido.");

  const crudo = await request.text();
  if (crudo.length > LARGO_MAXIMO) return responder(413, "El mensaje es demasiado largo.");
  let datos: Record<string, unknown>;
  try {
    datos = Object(JSON.parse(crudo));
  } catch {
    return responder(400, "No pudimos leer el formulario.");
  }
  const campo = (nombre: string, largo: number) => String(datos[nombre] ?? "").trim().slice(0, largo);

  // Casilla que las personas no ven: si viene llena es un robot, y se le responde como si hubiera resultado.
  if (campo("sitio", 200)) return responder(200);

  const nombre = campo("nombre", 100).replace(/\s+/g, " ");
  const correo = campo("correo", 160);
  const mensaje = campo("mensaje", 4000);
  if (!CORREO_VALIDO.test(correo)) return responder(400, "Revisa tu correo: parece incompleto.");
  if (mensaje.length < 10) return responder(400, "Cuéntanos un poco más en el mensaje.");

  const { success } = await env.LIMITE.limit({ key: request.headers.get("CF-Connecting-IP") ?? "" });
  if (!success) return responder(429, "Enviaste varios mensajes seguidos. Espera un minuto y vuelve a intentarlo.");

  if (!env.DESTINO) {
    console.error("Falta el secreto DESTINO");
    return responder(500, FALLA);
  }
  try {
    await env.CORREO.send({
      from: REMITENTE,
      to: env.DESTINO,
      replyTo: correo,
      subject: `Compras Transparentes: mensaje de ${nombre || correo}`,
      text: `${mensaje}\n\n—\n${nombre || "Sin nombre"}\n${correo}\n\nEnviado desde comprastransparentes.cl/contacto. Al responder este correo le contestas directamente.`,
    });
  } catch (e) {
    console.error("No se pudo enviar el correo:", e instanceof Error ? e.message : "error desconocido");
    return responder(502, FALLA);
  }
  return responder(200);
}
