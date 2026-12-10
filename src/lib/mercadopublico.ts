const BASE = "https://api.mercadopublico.cl/servicios/v1/publico/licitaciones.json";
const TIMEOUT_MS = 10_000;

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

async function consultar<T>(params: Record<string, string>): Promise<Respuesta<T>> {
  const url = `${BASE}?${new URLSearchParams({ ticket: ticket(), ...params })}`;

  let res: Response;
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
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
  return consultar<LicitacionItem>(estado ? { fecha, estado } : { fecha });
}

export async function getLicitacionDetalle(
  codigo: string
): Promise<LicitacionDetalle | null> {
  const { Listado } = await consultar<LicitacionDetalle>({ codigo });
  return Listado[0] ?? null;
}

/** Respuesta 502 en JSON para las rutas; registra solo el mensaje, sin datos de la petición. */
export function respuestaError(ruta: string, e: unknown): Response {
  console.error(`[${ruta}]`, e instanceof Error ? e.message : "Error desconocido");
  return Response.json(
    { error: "No se pudo consultar Mercado Público" },
    { status: 502 }
  );
}
