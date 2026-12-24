import { useId, useMemo, useState } from "react";
import { sinTildes, type Dimension, type Indice } from "./datos";
import s from "./explorador.module.css";

type Opcion = { dim: Dimension; id: number; nombre: string; tipo: string; clave: string };
type Props = {
  /** null mientras carga. */
  indice: Indice | null;
  empresas: Record<string, string> | null;
  alElegir: (dim: Dimension, id: number, nombre: string) => void;
  /** Texto con que parte; si viene, el buscador se abre solo. */
  inicial?: string;
  alEnfocar?: () => void;
  /** Busca solo en esta lista. */
  solo?: Dimension;
  etiqueta?: string;
};

export function Buscador({ indice, empresas, alElegir, inicial = "", alEnfocar, solo, etiqueta }: Props) {
  const [q, setQ] = useState(inicial);
  const [abierto, setAbierto] = useState(inicial !== "");
  const [activo, setActivo] = useState(0);
  const idLista = useId();

  const opciones = useMemo(() => {
    if (!indice) return [];
    const opcion = (dim: Dimension, tipo: string, nombre: string, id: number): Opcion =>
      ({ dim, id, nombre, tipo, clave: sinTildes(nombre) });
    const crear = (dim: Dimension, tipo: string, nombres: string[]) => nombres.map((nombre, id) => opcion(dim, tipo, nombre, id));
    return [
      ...crear("rubro", "Rubro", indice.rubros),
      ...crear("region", "Región", indice.regiones),
      ...crear("org", "Organismo", indice.organismos.map((o) => o[0])),
      ...Object.entries(empresas ?? {}).map(([id, nombre]) => opcion("emp", "Empresa", nombre, Number(id))),
    ].filter((o) => o.nombre && (!solo || o.dim === solo));
  }, [indice, empresas, solo]);

  const palabras = sinTildes(q).split(/\s+/).filter(Boolean);
  const largo = palabras.join("").length;
  const resultados =
    largo < 2
      ? []
      : opciones
          .filter((o) => palabras.every((p) => o.clave.includes(p)))
          // Las empresas al final: quien escribe una comuna suele buscar su municipalidad.
          .sort((a, b) =>
            Number(a.dim === "emp") - Number(b.dim === "emp") ||
            Number(b.clave.startsWith(palabras[0])) - Number(a.clave.startsWith(palabras[0])) ||
            (a.dim === "org" && b.dim === "org"
              ? Number(b.clave.startsWith("municipalidad")) - Number(a.clave.startsWith("municipalidad")) || a.clave.localeCompare(b.clave)
              : 0))
          .slice(0, 8);
  const visible = abierto && largo >= 2;

  function elegir(o: Opcion) {
    alElegir(o.dim, o.id, o.nombre);
    setQ("");
    setAbierto(false);
  }

  return (
    <div className={s.buscador}>
      <input
        type="search"
        role="combobox"
        aria-label={etiqueta ?? "Buscar organismo, empresa, rubro o región"}
        aria-expanded={visible}
        aria-controls={idLista}
        aria-activedescendant={visible && resultados[activo] ? `${idLista}-${activo}` : undefined}
        placeholder={etiqueta ?? "Busca tu municipalidad, un hospital, una empresa…"}
        autoComplete="off"
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setActivo(0);
          setAbierto(true);
        }}
        autoFocus={inicial !== ""}
        onFocus={(e) => {
          e.target.setSelectionRange(q.length, q.length);
          setAbierto(true);
          alEnfocar?.();
        }}
        onBlur={() => setAbierto(false)}
        onKeyDown={(e) => {
          if (e.key === "Escape") setAbierto(false);
          if (e.key === "Enter" && resultados[activo]) elegir(resultados[activo]);
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            const paso = e.key === "ArrowDown" ? 1 : -1;
            setActivo((a) => (a + paso + resultados.length) % Math.max(resultados.length, 1));
          }
        }}
      />
      {visible && (
        <ul id={idLista} role="listbox" className={s.resultados}>
          {resultados.map((o, i) => (
            <li
              key={`${o.dim}${o.id}`}
              id={`${idLista}-${i}`}
              role="option"
              aria-selected={i === activo}
              onPointerDown={(e) => {
                e.preventDefault();
                elegir(o);
              }}
            >
              <span>{o.nombre}</span>
              <small>{o.tipo}</small>
            </li>
          ))}
          {!resultados.length && <li className={s.sinResultados}>{indice ? "Nada con ese nombre. Prueba con menos palabras." : "Cargando la lista…"}</li>}
        </ul>
      )}
    </div>
  );
}
