const BASE = "https://api.mercadopublico.cl/servicios/v1/publico/licitaciones.json";
const TIMEOUT_MS = 10_000;
// Caché de Next (solo guarda respuestas 200). Las URL llevan la fecha o el
// código, así que la clave cambia sola de un día a otro.
const CACHE_LISTADO_S = 60 * 60; // 1 h
const CACHE_DETALLE_S = 60 * 60 * 24; // 24 h

export type LicitacionItem = {
  CodigoExterno: string;
  Nombre: string;
  CodigoEstado: number;
  FechaCierre: string | null;
};

export type LicitacionDetalle = {
  CodigoExterno: string;
  Nombre: string;
  Estado: string;
  Tipo: string;
  MontoEstimado: number | null;
  VisibilidadMonto: number;
  Comprador: { NombreOrganismo: string; RegionUnidad: string };
  Items: {
    Listado: Array<{
      Categoria: string;
      CodigoCategoria: string;
      NombreProducto: string;
    }>;
  };
};

type Respuesta<T> = { Cantidad: number; Listado: T[] };

/** Error de la API. El mensaje nunca incluye la URL, porque lleva el ticket. */
export class MercadoPublicoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MercadoPublicoError";
  }
}

function ticket(): string {
  const t = process.env.MERCADO_PUBLICO_TICKET;
  if (!t) throw new MercadoPublicoError("Falta MERCADO_PUBLICO_TICKET");
  return t;
}

async function consultar<T>(
  params: Record<string, string>,
  revalidate: number
): Promise<Respuesta<T>> {
  const url = `${BASE}?${new URLSearchParams({ ticket: ticket(), ...params })}`;

  let res: Response;
  try {
    res = await fetch(url, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
      next: { revalidate },
    });
  } catch (e) {
    const timeout = e instanceof Error && e.name === "TimeoutError";
    throw new MercadoPublicoError(timeout ? "Tiempo de espera agotado" : "Error de red");
  }
  if (!res.ok) throw new MercadoPublicoError(`HTTP ${res.status}`);

  const json: unknown = await res.json().catch(() => null);
  const listado = (json as { Listado?: unknown } | null)?.Listado;
  if (!Array.isArray(listado)) throw new MercadoPublicoError("Respuesta inesperada");

  const cantidad = (json as { Cantidad?: unknown }).Cantidad;
  return {
    Cantidad: typeof cantidad === "number" ? cantidad : listado.length,
    Listado: listado as T[],
  };
}

export function fechaDDMMYYYY(daysAgo = 0): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  return dd + mm + d.getFullYear();
}

export function getLicitacionesByFecha(
  fecha: string,
  estado?: string
): Promise<Respuesta<LicitacionItem>> {
  return consultar<LicitacionItem>(
    estado ? { fecha, estado } : { fecha },
    CACHE_LISTADO_S
  );
}

export async function getLicitacionDetalle(
  codigo: string
): Promise<LicitacionDetalle | null> {
  const { Listado } = await consultar<LicitacionDetalle>({ codigo }, CACHE_DETALLE_S);
  return Listado[0] ?? null;
}

/** Como Promise.all(items.map(fn)), pero con a lo más `limite` llamadas a la vez. */
export async function mapConLimite<T, R>(
  items: T[],
  limite: number,
  fn: (item: T) => Promise<R>
): Promise<R[]> {
  const resultados = new Array<R>(items.length);
  let siguiente = 0;
  async function trabajador() {
    while (siguiente < items.length) {
      const i = siguiente++;
      resultados[i] = await fn(items[i]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limite, items.length) }, trabajador));
  return resultados;
}

/** Respuesta 502 en JSON para las rutas; registra solo el mensaje, sin datos de la petición. */
export function respuestaError(ruta: string, e: unknown): Response {
  console.error(`[${ruta}]`, e instanceof Error ? e.message : "Error desconocido");
  return Response.json(
    { error: "No se pudo consultar Mercado Público" },
    { status: 502 }
  );
}
