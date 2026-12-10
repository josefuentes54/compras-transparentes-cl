import {
  getLicitacionesByFecha,
  getLicitacionDetalle,
  fechaDDMMYYYY,
  mapConLimite,
  MercadoPublicoError,
  respuestaError,
} from "@/lib/mercadopublico";
import { NextResponse } from "next/server";

const MUESTRA = 50;
const SIMULTANEAS = 5;

function topCategoria(cat: string): string {
  return cat?.split("/")?.[0]?.trim() || "Sin categoría";
}

export async function GET() {
  try {
    const fecha = fechaDDMMYYYY(1);
    const lista = await getLicitacionesByFecha(fecha, "publicada");
    const codigos = lista.Listado.slice(0, MUESTRA).map((l) => l.CodigoExterno);

    // Un detalle que falla no invalida la muestra; si fallan todos, sí.
    const detalles = (
      await mapConLimite(codigos, SIMULTANEAS, (c) =>
        getLicitacionDetalle(c).catch(() => null)
      )
    ).filter((d) => d !== null);
    if (codigos.length > 0 && detalles.length === 0) {
      throw new MercadoPublicoError("Fallaron todos los detalles de la muestra");
    }

    const map: Record<
      string,
      { count: number; montoSum: number; montoCount: number }
    > = {};

    for (const d of detalles) {
      const cat = topCategoria(d.Items?.Listado?.[0]?.Categoria ?? "");
      if (!map[cat]) map[cat] = { count: 0, montoSum: 0, montoCount: 0 };
      map[cat].count++;
      if (d.MontoEstimado && d.VisibilidadMonto === 1) {
        map[cat].montoSum += d.MontoEstimado;
        map[cat].montoCount++;
      }
    }

    const rubros = Object.entries(map)
      .map(([nombre, s]) => ({
        nombre,
        count: s.count,
        pct: Math.round((s.count / detalles.length) * 100),
        montoPromedio:
          s.montoCount > 0 ? Math.round(s.montoSum / s.montoCount) : null,
      }))
      .sort((a, b) => b.count - a.count);

    return NextResponse.json({
      totalDia: lista.Cantidad,
      muestra: detalles.length,
      fecha,
      rubros,
    });
  } catch (e) {
    return respuestaError("api/stats/mirubro", e);
  }
}
