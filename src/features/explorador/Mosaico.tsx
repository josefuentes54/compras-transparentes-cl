import { useEffect, useRef, useState } from "react";
import { entero, pesos, porcentaje, type Suma } from "./datos";
import s from "./explorador.module.css";

export type Item = { id: number; nombre: string } & Suma;
type Caja = { item: Item; x: number; y: number; w: number; h: number };

const OTROS = -99;

/** Treemap "squarified": reparte el área en proporción al monto con cajas lo más cuadradas posible. */
function repartir(items: Item[], ancho: number, alto: number): Caja[] {
  const total = items.reduce((a, i) => a + i.monto, 0);
  if (!total || !ancho) return [];
  const escala = (ancho * alto) / total;
  const cajas: Caja[] = [];
  let x = 0, y = 0, w = ancho, h = alto, i = 0;
  while (i < items.length) {
    const lado = Math.min(w, h);
    let suma = 0, peor = Infinity, fin = i;
    while (fin < items.length) {
      const nueva = suma + items[fin].monto * escala;
      const mayor = items[i].monto * escala;
      const menor = items[fin].monto * escala;
      const razon = Math.max((lado * lado * mayor) / (nueva * nueva), (nueva * nueva) / (lado * lado * menor));
      if (razon > peor) break;
      peor = razon;
      suma = nueva;
      fin++;
    }
    const grosor = suma / lado;
    let avance = 0;
    for (; i < fin; i++) {
      const largo = (items[i].monto * escala) / grosor;
      cajas.push(
        w >= h
          ? { item: items[i], x, y: y + avance, w: grosor, h: largo }
          : { item: items[i], x: x + avance, y, w: largo, h: grosor }
      );
      avance += largo;
    }
    if (w >= h) {
      x += grosor;
      w -= grosor;
    } else {
      y += grosor;
      h -= grosor;
    }
  }
  return cajas;
}

/** Ancho de la palabra más larga, medido con la fuente de la caja: si no cabe, se omite el nombre en vez de partirlo. */
function palabraMasAncha(nombre: string, lienzo: CanvasRenderingContext2D | null): number {
  return lienzo ? Math.max(...nombre.split(" ").map((p) => lienzo.measureText(p).width)) : Infinity;
}

type Props = { items: Item[]; total: number; alElegir?: (id: number) => void; alVerLista: () => void };

export function Mosaico({ items, total, alElegir, alVerLista }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [ancho, setAncho] = useState(0);
  const [lienzo, setLienzo] = useState<CanvasRenderingContext2D | null>(null);
  const [foco, setFoco] = useState<Caja | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ob = new ResizeObserver(([e]) => setAncho(e.contentRect.width));
    ob.observe(el);
    let vigente = true;
    document.fonts.ready.then(() => {
      const ctx = document.createElement("canvas").getContext("2d");
      if (!vigente || !ctx) return;
      ctx.font = `500 14px ${getComputedStyle(el).fontFamily}`;
      setLienzo(ctx);
    });
    return () => {
      vigente = false;
      ob.disconnect();
    };
  }, []);

  const angosto = ancho < 600;
  const alto = angosto ? 460 : 440;
  const max = angosto ? 11 : 21;
  const conMonto = items.filter((i) => i.monto > 0);
  const resto = conMonto.length > max + 1 ? conMonto.slice(max) : [];
  const visibles = resto.length ? conMonto.slice(0, max) : conMonto;
  const cajas = repartir(
    resto.length
      ? [...visibles, {
          id: OTROS,
          nombre: `Otros ${resto.length}, ver en lista`,
          monto: resto.reduce((a, i) => a + i.monto, 0),
          ordenes: resto.reduce((a, i) => a + i.ordenes, 0),
        }].sort((a, b) => b.monto - a.monto)
      : visibles,
    ancho,
    alto
  );
  const mayor = visibles[0]?.monto ?? 1;

  return (
    <div ref={ref} className={s.mosaico} style={{ height: alto }} onPointerLeave={() => setFoco(null)}>
      {cajas.map((c) => {
        const otros = c.item.id === OTROS;
        const nivel = otros ? "otros" : c.item.monto > mayor * 0.55 ? 1 : c.item.monto > mayor * 0.28 ? 2 : c.item.monto > mayor * 0.12 ? 3 : 4;
        const cabe = c.w > 44 && c.h > 30;
        return (
          <button
            key={c.item.id}
            type="button"
            className={s.caja}
            data-nivel={nivel}
            disabled={!otros && !alElegir}
            style={{ transform: `translate(${c.x}px, ${c.y}px)`, width: c.w, height: c.h }}
            onClick={() => (otros ? alVerLista() : alElegir?.(c.item.id))}
            onPointerEnter={() => setFoco(c)}
            onFocus={() => setFoco(c)}
            onBlur={() => setFoco(null)}
            aria-label={`${c.item.nombre}: ${pesos(c.item.monto)}, ${porcentaje(c.item.monto, total)}`}
          >
            {cabe && (
              <span className={s.cajaTexto}>
                {c.h > 50 && palabraMasAncha(c.item.nombre, lienzo) <= c.w - 24 && (
                  <span className={s.cajaNombre} style={{ WebkitLineClamp: Math.max(1, Math.floor((c.h - 36) / 17)) }}>
                    {c.item.nombre}
                  </span>
                )}
                <span className={s.cajaPct}>{porcentaje(c.item.monto, total)}</span>
              </span>
            )}
          </button>
        );
      })}
      {foco && (
        <div
          className={s.globo}
          aria-hidden
          style={{
            left: Math.min(Math.max(foco.x + foco.w / 2, 125), Math.max(ancho - 125, 125)),
            top: foco.y > 90 ? foco.y - 8 : foco.y + Math.min(foco.h, 80) + 8,
            transform: `translate(-50%, ${foco.y > 90 ? "-100%" : "0"})`,
          }}
        >
          <strong>{foco.item.nombre}</strong>
          <span>{pesos(foco.item.monto)}</span>
          <span>{entero(foco.item.ordenes)} órdenes de compra</span>
        </div>
      )}
    </div>
  );
}
