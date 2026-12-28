import { useRouter } from "next/navigation";
import { useMemo } from "react";
import { Barras } from "./Barras";
import { entero, pesos, useVarios, type FilaSerie, type Indice } from "./datos";
import { enlaceComparar } from "./filtros";
import { HABITANTES } from "./poblacion";
import s from "./inicio.module.css";

/** La población es la del Censo 2024: dividir por ella las compras de años lejanos engañaría. */
export const DESDE = 2022;
const PARECIDAS = 5;

export const habitantesDe = (org: number, anio: number): number | undefined => (anio >= DESDE ? HABITANTES[org] : undefined);

/** "Municipalidad de la Reina" pasa a "La Reina". */
export function comuna(nombre: string): string {
  const corto = nombre.replace(/^(i\.\s*|ilustre )?mun?icipalidad (de )?(la comuna de )?/i, "");
  return corto.charAt(0).toUpperCase() + corto.slice(1);
}

export const SALVEDAD = "En algunas comunas, una corporación municipal compra aparte lo de salud y educación, y eso no está sumado aquí. Una obra grande también puede subir mucho un solo año.";

/** Compras por habitante de una municipalidad, junto a las comunas de población más parecida. */
export function PorHabitante({ indice, org, anio, hasta }: { indice: Indice; org: number; anio: number; hasta: string | null }) {
  const router = useRouter();
  const propios = HABITANTES[org];
  const grupo = useMemo(() => {
    const otras = Object.keys(HABITANTES).map(Number).filter((o) => o !== org)
      .sort((a, b) => Math.abs(HABITANTES[a] - propios) - Math.abs(HABITANTES[b] - propios));
    return [org, ...otras.slice(0, PARECIDAS)];
  }, [org, propios]);
  const { dato, error } = useVarios<FilaSerie[]>(grupo.map((o) => `anual/org/${o}.json`));
  if (error) return null;

  const items = grupo.map((o, i) => {
    const monto = (dato?.[i] ?? []).reduce((a, f) => (f[0] === anio ? a + f[7] : a), 0);
    return { id: o, nombre: `${comuna(indice.organismos[o][0])} (${entero(HABITANTES[o])} habitantes)`, monto: monto / HABITANTES[o], ordenes: 0 };
    // Mientras cargan se muestran sin su cifra: así el resto de la ficha no se corre al llegar.
  }).filter((i) => !dato || i.monto > 0).sort((a, b) => b.monto - a.monto);
  const propio = items.find((i) => i.id === org);
  if (!propio) return null;

  return (
    <section className={s.bloque} aria-busy={!dato}>
      <h2>{dato ? pesos(Math.round(propio.monto)) : "…"} por habitante</h2>
      <p className={s.texto}>
        Lo que compró en {anio}{hasta && `, hasta el ${hasta}`}, repartido entre quienes viven en la comuna. Abajo, las
        comunas con población más parecida: toca una para compararlas.
      </p>
      <Barras items={items} total={0} elegido={org} valor={(v) => (dato ? pesos(Math.round(v)) : "…")}
        alElegir={(o) => {
          if (o === org) return;
          router.push(enlaceComparar(org, o, anio));
        }} />
      <p className={s.fuente}>
        Población del <a href="https://censo2024.ine.gob.cl/">Censo 2024</a> del INE. {SALVEDAD}
      </p>
    </section>
  );
}
