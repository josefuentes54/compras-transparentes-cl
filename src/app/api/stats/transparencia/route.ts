import {
  getLicitacionesByFecha,
  fechaDDMMYYYY,
  respuestaError,
} from "@/lib/mercadopublico";
import { unstable_cache } from "next/cache";
import { NextResponse } from "next/server";

// 21 llamadas a ~1 s cada una: se recalcula como mucho una vez por hora.
const CACHE_S = 60 * 60;

const DIAS_ES = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

// Si una consulta falla, falla la ruta: mostrar 0 como si fuera un dato real engaña.
async function fetchDia(daysAgo: number) {
  const fecha = fechaDDMMYYYY(daysAgo);
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  const dia = DIAS_ES[d.getDay()];

  const [total, publicadas, desiertas] = await Promise.all([
    getLicitacionesByFecha(fecha),
    getLicitacionesByFecha(fecha, "publicada"),
    getLicitacionesByFecha(fecha, "desierta"),
  ]);

  return {
    dia,
    fecha,
    total: total.Cantidad,
    publicadas: publicadas.Cantidad,
    desiertas: desiertas.Cantidad,
  };
}

// La fecha de hoy va en la clave: al cambiar el día se calcula de nuevo.
const semanaConCache = unstable_cache(
  // El argumento solo sirve para la clave de la caché.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  async (_hoy: string) => {
    const semana = await Promise.all(
      Array.from({ length: 7 }, (_, i) => fetchDia(6 - i))
    );
    return { hoy: semana[semana.length - 1], semana };
  },
  ["api-stats-transparencia"],
  { revalidate: CACHE_S }
);

export async function GET() {
  try {
    return NextResponse.json(await semanaConCache(fechaDDMMYYYY(0)));
  } catch (e) {
    return respuestaError("api/stats/transparencia", e);
  }
}
