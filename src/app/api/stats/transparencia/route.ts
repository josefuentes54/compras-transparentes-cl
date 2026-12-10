import {
  getLicitacionesByFecha,
  fechaDDMMYYYY,
  respuestaError,
} from "@/lib/mercadopublico";
import { NextResponse } from "next/server";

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

export async function GET() {
  try {
    const semana = await Promise.all(
      Array.from({ length: 7 }, (_, i) => fetchDia(6 - i))
    );

    const hoy = semana[semana.length - 1];

    return NextResponse.json({ hoy, semana });
  } catch (e) {
    return respuestaError("api/stats/transparencia", e);
  }
}
