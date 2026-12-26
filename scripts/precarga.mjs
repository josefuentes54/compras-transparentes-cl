// Next, al compilar en Windows, guarda la precarga de cada sección en carpetas (__next.compras/__PAGE__.txt),
// pero el navegador la pide con puntos (__next.compras.__PAGE__.txt). Corre solo después de `npm run build`.
import { readdirSync, renameSync, rmSync } from "node:fs";
import { join, relative, sep } from "node:path";

const SALIDA = "out";
let movidos = 0;

function aplanar(pagina, carpeta) {
  for (const f of readdirSync(carpeta, { withFileTypes: true })) {
    const ruta = join(carpeta, f.name);
    if (f.isDirectory()) {
      aplanar(pagina, ruta);
    } else {
      renameSync(ruta, join(pagina, relative(pagina, ruta).split(sep).join(".")));
      movidos++;
    }
  }
}

function recorrer(carpeta) {
  for (const f of readdirSync(carpeta, { withFileTypes: true })) {
    if (!f.isDirectory() || f.name === "_next" || (carpeta === SALIDA && f.name === "data")) continue;
    const ruta = join(carpeta, f.name);
    if (f.name.startsWith("__next.")) {
      aplanar(carpeta, ruta);
      rmSync(ruta, { recursive: true });
    } else {
      recorrer(ruta);
    }
  }
}

recorrer(SALIDA);
console.log(`Precarga: ${movidos} archivos con el nombre corregido`);
