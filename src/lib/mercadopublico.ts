const BASE = "https://api.mercadopublico.cl/servicios/v1/publico/licitaciones.json";
const TIMEOUT_MS = 10_000;
// La API rechaza con 429 (Codigo 10500, "peticiones simultáneas") las
// llamadas muy seguidas, aunque vayan de a una. Medido el 2026-12-10: con
// ~1 s entre inicios falla 1 de cada 3; con 2 s, 1 de 21 (la salva el
// reintento). Todas pasan por una cola que deja este espacio entre el
// inicio de una llamada y el de la siguiente.
const ESPACIO_MS = 2_000;
const ESPERA_REINTENTO_MS = 3_000;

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

const dormir = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

let cola: Promise<unknown> = Promise.resolve();
let ultimaLlamada = 0;

/** Ejecuta `fn` cuando le toque: de a una y con ESPACIO_MS entre inicios. */
function enCola<T>(fn: () => Promise<T>): Promise<T> {
  const turno = cola.then(async () => {
    const espera = ultimaLlamada + ESPACIO_MS - Date.now();
    if (espera > 0) await dormir(espera);
    ultimaLlamada = Date.now();
    return fn();
  });
  cola = turno.catch(() => {});
  return turno;
}

async function pedir(url: string): Promise<Response> {
  try {
    // La caché va en las rutas (unstable_cache), no por llamada.
    return await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS), cache: "no-store" });
  } catch (e) {
    const timeout = e instanceof Error && e.name === "TimeoutError";
    throw new MercadoPublicoError(timeout ? "Tiempo de espera agotado" : "Error de red");
  }
}

async function consultar<T>(params: Record<string, string>): Promise<Respuesta<T>> {
  const url = `${BASE}?${new URLSearchParams({ ticket: ticket(), ...params })}`;

  let res = await enCola(() => pedir(url));
  if (res.status === 429) {
    await dormir(ESPERA_REINTENTO_MS);
    res = await enCola(() => pedir(url));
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
