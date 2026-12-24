/** Entrega /data/* desde R2 y recibe el formulario de contacto; el resto son archivos estáticos que no pasan por aquí. */
import { contacto, type EntornoContacto } from "./contacto";

type Objeto = { body?: ReadableStream; httpEtag: string };
type Entorno = EntornoContacto & { DATOS: { get(clave: string, opciones: { onlyIf: Headers }): Promise<Objeto | null> } };

const worker = {
  async fetch(request: Request, env: Entorno): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/api/contacto") return contacto(request, env);
    // El bucket guarda también el estado de la tarea diaria: solo data/ es público.
    if (!/^\/data\/[\w/-]+\.json$/.test(url.pathname)) return new Response("No encontrado", { status: 404 });
    if (request.method !== "GET" && request.method !== "HEAD") return new Response(null, { status: 405 });

    const objeto = await env.DATOS.get(url.pathname.slice(1), { onlyIf: request.headers });
    if (!objeto) return new Response("No encontrado", { status: 404 });

    const headers = new Headers({
      "Content-Type": "application/json; charset=utf-8",
      "Content-Encoding": "gzip",
      ETag: objeto.httpEtag,
      // Con ?v= la dirección cambia en cada actualización; sin ella (catalogo.json) siempre se revalida.
      "Cache-Control": url.searchParams.has("v") ? "public, max-age=604800" : "no-cache",
    });
    if (!objeto.body) return new Response(null, { status: 304, headers });
    // Los archivos ya están comprimidos en R2: "manual" evita comprimirlos otra vez.
    return new Response(objeto.body, { headers, encodeBody: "manual" } as ResponseInit);
  },
};

export default worker;
