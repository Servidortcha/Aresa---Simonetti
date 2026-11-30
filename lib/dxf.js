// ============================================================
// lib/dxf.js
// Parser liviano de DXF (formato ASCII) para previsualizar los
// archivos de corte láser sin instalar dependencias.
//
// Soporta: LINE, LWPOLYLINE (con bulges), POLYLINE/VERTEX,
// CIRCLE, ARC, ELLIPSE y SPLINE (aproximada por sus puntos de
// control). Ignora textos, cotas, sombreados e INSERT (bloques).
//
// Devuelve todo convertido a polilíneas en coordenadas del plano,
// más el bounding box y el factor para pasar a milímetros.
// ============================================================

const FACTOR_MM = {
  0: 1, // sin unidades: se asume mm
  1: 25.4, // pulgadas
  2: 304.8, // pies
  4: 1, // milímetros
  5: 10, // centímetros
  6: 1000, // metros
};

function tokenizar(texto) {
  const lineas = String(texto || "").split(/\r\n|\n|\r/);
  const tokens = [];
  for (let i = 0; i + 1 < lineas.length; i += 2) {
    const code = Number.parseInt(String(lineas[i]).trim(), 10);
    if (!Number.isFinite(code)) continue;
    tokens.push({ code, value: String(lineas[i + 1] ?? "").trim() });
  }
  return tokens;
}

function num(v) {
  const n = Number.parseFloat(v);
  return Number.isFinite(n) ? n : 0;
}

// Arco entre dos puntos a partir del "bulge" de una polilínea.
// bulge = tan(ángulo incluido / 4); positivo = antihorario.
function puntosBulge(p1, p2, bulge) {
  const theta = 4 * Math.atan(bulge);
  if (Math.abs(theta) < 1e-9) return [p2];

  const dx = p2[0] - p1[0];
  const dy = p2[1] - p1[1];
  const c = Math.hypot(dx, dy);
  if (c < 1e-9) return [p2];

  const r = c / (2 * Math.sin(Math.abs(theta) / 2));
  const a = (c / 2) * ((1 - bulge * bulge) / (2 * bulge));
  const mx = (p1[0] + p2[0]) / 2;
  const my = (p1[1] + p2[1]) / 2;
  const nx = -dy / c;
  const ny = dx / c;
  const cx = mx + nx * a;
  const cy = my + ny * a;

  const inicio = Math.atan2(p1[1] - cy, p1[0] - cx);
  const pasos = Math.max(4, Math.ceil((Math.abs(theta) / (2 * Math.PI)) * 64));
  const puntos = [];
  for (let i = 1; i <= pasos; i++) {
    const ang = inicio + theta * (i / pasos);
    puntos.push([cx + r * Math.cos(ang), cy + r * Math.sin(ang)]);
  }
  return puntos;
}

function puntosArco(cx, cy, r, inicio, fin) {
  let delta = fin - inicio;
  while (delta <= 0) delta += 2 * Math.PI;
  const pasos = Math.max(6, Math.ceil((delta / (2 * Math.PI)) * 72));
  const puntos = [];
  for (let i = 0; i <= pasos; i++) {
    const ang = inicio + delta * (i / pasos);
    puntos.push([cx + r * Math.cos(ang), cy + r * Math.sin(ang)]);
  }
  return puntos;
}

function puntosCirculo(cx, cy, r) {
  return puntosArco(cx, cy, r, 0, 2 * Math.PI - 1e-6);
}

function poliDesdeVertices(vertices, cerrada) {
  const puntos = [];
  for (let i = 0; i < vertices.length; i++) {
    const v = vertices[i];
    puntos.push([v.x, v.y]);
    const siguiente = vertices[i + 1] || (cerrada ? vertices[0] : null);
    if (siguiente && v.bulge) {
      const arco = puntosBulge([v.x, v.y], [siguiente.x, siguiente.y], v.bulge);
      // El último punto del arco es el siguiente vértice: no duplicarlo.
      puntos.push(...arco.slice(0, -1));
    }
  }
  if (cerrada && puntos.length > 2) puntos.push(puntos[0]);
  return puntos;
}

export function parsearDxf(texto) {
  const tokens = tokenizar(texto);
  const polilineas = [];
  const ignoradas = new Set();
  let insunits = 0;
  let enEntidades = false;

  let i = 0;
  while (i < tokens.length) {
    const t = tokens[i];

    if (t.code === 9 && t.value === "$INSUNITS") {
      const sig = tokens[i + 1];
      if (sig && sig.code === 70) insunits = num(sig.value);
      i += 2;
      continue;
    }

    if (t.code === 2 && (t.value === "ENTITIES" || t.value === "HEADER")) {
      enEntidades = t.value === "ENTITIES";
      i += 1;
      continue;
    }
    if (t.code === 0 && t.value === "ENDSEC") {
      enEntidades = false;
      i += 1;
      continue;
    }

    if (t.code !== 0 || !enEntidades) {
      i += 1;
      continue;
    }

    const tipo = t.value;
    i += 1;

    // Consumimos los pares de la entidad hasta el próximo código 0.
    const pares = [];
    while (i < tokens.length && tokens[i].code !== 0) {
      pares.push(tokens[i]);
      i += 1;
    }

    const primero = (code, def = 0) => {
      const p = pares.find((x) => x.code === code);
      return p ? num(p.value) : def;
    };

    if (tipo === "LINE") {
      polilineas.push({
        cerrada: false,
        puntos: [
          [primero(10), primero(20)],
          [primero(11), primero(21)],
        ],
      });
    } else if (tipo === "LWPOLYLINE" || tipo === "POLYLINE") {
      const cerrada = (primero(70) & 1) === 1;
      const vertices = [];
      let actual = null;
      for (const p of pares) {
        if (p.code === 10) {
          actual = { x: num(p.value), y: 0, bulge: 0 };
          vertices.push(actual);
        } else if (p.code === 20 && actual) {
          actual.y = num(p.value);
        } else if (p.code === 42 && actual) {
          actual.bulge = num(p.value);
        }
      }
      // En POLYLINE los vértices vienen como entidades VERTEX separadas:
      // si no leímos ninguno acá, se procesan más abajo.
      if (vertices.length) {
        const puntos = poliDesdeVertices(vertices, cerrada);
        if (puntos.length > 1) polilineas.push({ puntos, cerrada });
      } else if (tipo === "POLYLINE") {
        polilineas.push({ puntos: [], cerrada, pendiente: true });
      }
    } else if (tipo === "VERTEX") {
      const x = primero(10);
      const y = primero(20);
      const bulge = primero(42);
      const abierta = [...polilineas].reverse().find((p) => p.pendiente);
      if (abierta) {
        abierta.vertices = abierta.vertices || [];
        abierta.vertices.push({ x, y, bulge });
      }
    } else if (tipo === "SEQEND") {
      const abierta = [...polilineas].reverse().find((p) => p.pendiente);
      if (abierta) {
        abierta.puntos = poliDesdeVertices(abierta.vertices || [], abierta.cerrada);
        delete abierta.pendiente;
      }
    } else if (tipo === "CIRCLE") {
      polilineas.push({
        puntos: puntosCirculo(primero(10), primero(20), primero(40)),
        cerrada: true,
      });
    } else if (tipo === "ARC") {
      polilineas.push({
        puntos: puntosArco(
          primero(10),
          primero(20),
          primero(40),
          (primero(50) * Math.PI) / 180,
          (primero(51) * Math.PI) / 180
        ),
        cerrada: false,
      });
    } else if (tipo === "ELLIPSE") {
      const cx = primero(10);
      const cy = primero(20);
      const ex = primero(11);
      const ey = primero(21);
      const ratio = primero(40, 1);
      const mayor = Math.hypot(ex, ey);
      const rot = Math.atan2(ey, ex);
      const ini = primero(41, 0);
      const fin = primero(42, 2 * Math.PI);
      const pasos = 64;
      const puntos = [];
      for (let k = 0; k <= pasos; k++) {
        const u = ini + (fin - ini) * (k / pasos);
        const x = mayor * Math.cos(u);
        const y = mayor * ratio * Math.sin(u);
        puntos.push([cx + x * Math.cos(rot) - y * Math.sin(rot), cy + x * Math.sin(rot) + y * Math.cos(rot)]);
      }
      polilineas.push({ puntos, cerrada: false });
    } else if (tipo === "SPLINE") {
      const puntos = [];
      let actual = null;
      for (const p of pares) {
        if (p.code === 10) {
          actual = [num(p.value), 0];
          puntos.push(actual);
        } else if (p.code === 20 && actual) {
          actual[1] = num(p.value);
        }
      }
      if (puntos.length > 1) polilineas.push({ puntos, cerrada: false });
    } else if (tipo === "POINT") {
      // no se dibuja
    } else {
      ignoradas.add(tipo);
    }
  }

  const limpias = polilineas.filter((p) => !p.pendiente && p.puntos && p.puntos.length > 1);

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let totalPuntos = 0;

  for (const p of limpias) {
    for (const [x, y] of p.puntos) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    totalPuntos += p.puntos.length;
  }

  const vacio = !limpias.length || !Number.isFinite(minX);

  return {
    polilineas: limpias,
    totalPuntos,
    vacio,
    ignoradas: Array.from(ignoradas),
    factorMm: FACTOR_MM[insunits] ?? 1,
    bounds: vacio
      ? null
      : {
          minX,
          minY,
          maxX,
          maxY,
          ancho: maxX - minX,
          alto: maxY - minY,
        },
  };
}
