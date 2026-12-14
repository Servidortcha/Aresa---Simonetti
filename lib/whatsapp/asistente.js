import { llamarGemini } from "../ai/gemini";
import { enviarTexto, enviarDocumento } from "./meta";
import { pdfRemito, nroRemito } from "./remitoPdf";

// ============================================================
// Asistente de WhatsApp: responde consultas sobre el ERP.
//   "remito 1234"            → PDF del remito
//   "remitos de esta semana" → listado
//   "partes de Bunge"        → resumen de partes diarios
//   "horas de la quincena"   → resumen de horas
//
// Acceso: por defecto responde a cualquiera que escriba. Se puede
// limitar con WHATSAPP_ASISTENTE_PERMITIDOS=5493571...,549...
// ============================================================

const PALABRAS_CONSULTA = [
  "remito",
  "stock",
  "parte",
  "horas",
  "cuanto",
  "cuánto",
  "mandame",
  "mandá",
  "pasame",
  "pasá",
  "ayuda",
  "hola",
  "buenas",
  "resumen",
  "?",
];

// Filtro barato para no llamar a la IA con cada parte diario largo.
export function deberiaResponder(texto) {
  const t = String(texto || "").toLowerCase().trim();
  if (!t || t.length > 400) return false;
  return PALABRAS_CONSULTA.some((p) => t.includes(p));
}

const PROMPT_INTENCION = `Sos el asistente de WhatsApp de una empresa de montajes industriales.
Clasificá el mensaje del usuario y devolvé EXCLUSIVAMENTE un JSON válido:
{
  "accion": "remito" | "partes" | "horas" | "ayuda" | "ninguna",
  "numero": null,
  "cliente": null,
  "dias": null,
  "tipo": null
}

- "remito": pide un remito, una entrega o un PDF de remito.
  "numero" es el número de remito si lo dice (R-00012 → 12).
- "partes": pide partes diarios, qué se hizo en una obra/frente o un resumen de tareas.
- "horas": pide horas trabajadas, planillas quincenales o mensuales.
- "ayuda": saluda o pregunta qué puede hacer el asistente.
- "ninguna": es un parte diario, un aviso o cualquier otra cosa que no sea una consulta.

"cliente" es el cliente, obra o frente mencionado (o null).
"dias" es la ventana pedida: ayer=1, esta semana=7, este mes=31, hoy=1 (o null).
"tipo" es "quincenal" o "mensual" si lo aclara (o null).`;

function cortar(texto, max = 3500) {
  const t = String(texto || "").trim();
  return t.length > max ? t.slice(0, max) + "\n…(recortado)" : t;
}

function fmtFecha(fecha) {
  return new Date(fecha).toLocaleDateString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "America/Argentina/Cordoba",
  });
}

function fmtMin(min) {
  const total = Math.max(0, Math.round(Number(min) || 0));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

const AYUDA =
  "Soy el asistente de Simonetti. Podés pedirme:\n" +
  "• *Remito 12* o *R-0012* → te mando el PDF.\n" +
  "• *Remitos de esta semana* → listado.\n" +
  "• *Remito de Bunge de ayer* → lo busco por cliente y fecha.\n" +
  "• *Partes de Bunge esta semana* → resumen de tareas.\n" +
  "• *Horas de la quincena* o *horas de octubre* → totales por frente.";

async function clasificar(texto) {
  try {
    const { datos } = await llamarGemini({
      prompt: `${PROMPT_INTENCION}\n\nMENSAJE: "${texto}"`,
      timeoutMs: 20000,
      intentoMs: 10000,
    });
    return datos || {};
  } catch (err) {
    console.error("No se pudo clasificar el mensaje:", err.message);
    // Si la IA no responde, al menos atendemos los remitos por número.
    const m = String(texto).match(/r(?:emito)?[-\s]?(\d{1,6})/i);
    if (m) return { accion: "remito", numero: Number(m[1]) };
    return { accion: "ninguna" };
  }
}

async function responderRemitos(admin, telefono, intencion) {
  const { numero, cliente, dias } = intencion;

  let q = admin.from("remitos").select("*").order("fecha", { ascending: false }).limit(6);
  if (numero) {
    q = q.eq("numero", Number(numero));
  } else {
    if (dias) q = q.gte("fecha", new Date(Date.now() - Number(dias) * 86400000).toISOString());
    if (cliente) q = q.ilike("cliente", `%${cliente}%`);
  }

  const { data: remitos, error } = await q;
  if (error) throw new Error(error.message);

  if (!remitos?.length) {
    await enviarTexto(
      telefono,
      numero
        ? `No encontré el remito ${nroRemito(numero)}.`
        : "No encontré remitos con esos datos. Probá con el número (ej. *Remito 12*) o con otra fecha."
    );
    return true;
  }

  if (remitos.length > 1) {
    const lineas = remitos.map(
      (r) => `• *${nroRemito(r.numero)}* · ${fmtFecha(r.fecha)} · ${r.cliente || "sin cliente"}`
    );
    await enviarTexto(
      telefono,
      cortar(`Encontré ${remitos.length} remitos:\n${lineas.join("\n")}\n\nDecime el número y te mando el PDF.`)
    );
    return true;
  }

  const remito = remitos[0];
  const { data: items } = await admin
    .from("remito_items")
    .select("descripcion, cantidad, unidad")
    .eq("remito_id", remito.id);

  const pdf = pdfRemito(remito, items || []);
  const nombre = `${nroRemito(remito.numero)}.pdf`;
  const path = `remitos/${Date.now()}-${nombre}`;

  const { error: errSubida } = await admin.storage
    .from("whatsapp-media")
    .upload(path, pdf, { contentType: "application/pdf", upsert: true });
  if (errSubida) throw new Error("No se pudo guardar el PDF: " + errSubida.message);

  const { data: firmada, error: errFirma } = await admin.storage
    .from("whatsapp-media")
    .createSignedUrl(path, 3600);
  if (errFirma || !firmada?.signedUrl) throw new Error("No se pudo generar el enlace del PDF.");

  await enviarDocumento(telefono, {
    link: firmada.signedUrl,
    filename: nombre,
    caption: `${nroRemito(remito.numero)} · ${remito.cliente || "sin cliente"} · ${fmtFecha(remito.fecha)}`,
  });

  const detalle = (items || [])
    .slice(0, 12)
    .map((i) => `• ${i.cantidad} ${i.unidad} · ${i.descripcion}`)
    .join("\n");
  await enviarTexto(
    telefono,
    cortar(`Ahí va el *${nroRemito(remito.numero)}* en PDF.\n${detalle ? `\n${detalle}` : ""}`)
  );
  return true;
}

async function responderPartes(admin, telefono, intencion) {
  const { cliente, dias } = intencion;
  const ventana = Number(dias) || 7;
  const desde = new Date(Date.now() - ventana * 86400000).toISOString().slice(0, 10);

  let q = admin
    .from("partes_diarios")
    .select("fecha, tareas, novedades, frentes_trabajo(nombre)")
    .gte("fecha", desde)
    .order("fecha", { ascending: false })
    .limit(10);

  if (cliente) {
    const { data: frentes } = await admin
      .from("frentes_trabajo")
      .select("id, nombre")
      .ilike("nombre", `%${cliente}%`)
      .limit(4);
    if (!frentes?.length) {
      await enviarTexto(telefono, `No encontré ningún frente parecido a "${cliente}".`);
      return true;
    }
    q = q.in("frente_id", frentes.map((f) => f.id));
  }

  const { data: partes, error } = await q;
  if (error) throw new Error(error.message);

  if (!partes?.length) {
    await enviarTexto(telefono, `No hay partes diarios en los últimos ${ventana} día(s) con esos datos.`);
    return true;
  }

  const lineas = partes.map((p) => {
    const frente = p.frentes_trabajo?.nombre || "Frente";
    const tareas = String(p.tareas || "").slice(0, 350);
    return `📅 *${fmtFecha(p.fecha)}* · ${frente}\n${tareas || "(sin tareas cargadas)"}`;
  });

  await enviarTexto(
    telefono,
    cortar(`Partes de los últimos ${ventana} día(s):\n\n${lineas.join("\n\n")}`)
  );
  return true;
}

async function responderHoras(admin, telefono, intencion) {
  const { tipo } = intencion;
  let q = admin
    .from("horas_quincenales")
    .select("tipo, desde, hasta, columnas, detalle, total_minutos")
    .order("desde", { ascending: false })
    .limit(2);
  if (tipo === "quincenal" || tipo === "mensual") q = q.eq("tipo", tipo);

  const { data: planillas, error } = await q;
  if (error) throw new Error(error.message);

  if (!planillas?.length) {
    await enviarTexto(telefono, "Todavía no hay planillas de horas cargadas.");
    return true;
  }

  const bloques = planillas.map((p) => {
    const titulo =
      p.tipo === "mensual"
        ? `Mes de ${fmtFecha(p.desde)}`
        : `Quincena ${fmtFecha(p.desde)} al ${fmtFecha(p.hasta)}`;
    const cols = (Array.isArray(p.columnas) ? p.columnas : [])
      .map((c, i) => {
        const nombre = typeof c === "string" ? c : c.nombre;
        const esDias = typeof c === "object" && c?.tipo === "dias";
        const total = (Array.isArray(p.detalle) ? p.detalle : []).reduce((acc, persona) => {
          const valores = persona?.valores || persona?.minutos || [];
          return acc + (Number(valores[i]) || 0);
        }, 0);
        return `  • ${nombre}: ${esDias ? `${total} días` : fmtMin(total)}`;
      })
      .join("\n");
    const personas = (Array.isArray(p.detalle) ? p.detalle : []).length;
    return `*${titulo}*\n${cols}\n  • *Total: ${fmtMin(p.total_minutos)}* (${personas} personas)`;
  });

  await enviarTexto(telefono, cortar(bloques.join("\n\n")));
  return true;
}

export async function responderAsistente({ telefono, texto, admin }) {
  const permitidos = String(process.env.WHATSAPP_ASISTENTE_PERMITIDOS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  if (permitidos.length && !permitidos.includes(String(telefono))) {
    await enviarTexto(telefono, "Tu número no está habilitado para usar el asistente.");
    return true;
  }

  if (!deberiaResponder(texto)) return false;

  const intencion = await clasificar(texto);
  const accion = intencion?.accion || "ninguna";

  if (accion === "ninguna") return false;
  if (accion === "ayuda") {
    await enviarTexto(telefono, AYUDA);
    return true;
  }
  if (accion === "remito") return responderRemitos(admin, telefono, intencion);
  if (accion === "partes") return responderPartes(admin, telefono, intencion);
  if (accion === "horas") return responderHoras(admin, telefono, intencion);

  return false;
}
