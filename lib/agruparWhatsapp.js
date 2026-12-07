// Las transcripciones fallidas viejas quedaron guardadas con textos como
// "(audio ininteligible)": se tratan como si no hubiera transcripción,
// así no se muestran ni se usan al armar el parte.
function esTranscripcionVacia(t) {
  if (!t || !String(t).trim()) return true;
  return /ininteligible|no se (puede|pudo) (escuchar|entender|transcribir)|no hay audio/i.test(String(t));
}

// Agrupa los mensajes que llegan juntos del mismo remitente.
// WhatsApp manda cada foto de un álbum como mensaje separado: así se
// muestran y se adjuntan como UN solo reporte, no como muchos.
export function agruparMensajes(lista, ventanaMs = 3 * 60 * 1000) {
  const grupos = [];

  for (const m of lista || []) {
    const t = new Date(m.fecha).getTime();
    const ultimo = grupos[grupos.length - 1];
    if (ultimo && ultimo.telefono === m.telefono && t - ultimo.ultimaFecha <= ventanaMs) {
      ultimo.mensajes.push(m);
      ultimo.ultimaFecha = t;
    } else {
      grupos.push({
        id: m.id,
        telefono: m.telefono,
        nombre: m.nombre,
        fecha: m.fecha,
        ultimaFecha: t,
        mensajes: [m],
      });
    }
  }

  return grupos.map((g) => ({
    ...g,
    ids: g.mensajes.map((m) => m.id),
    textos: g.mensajes.map((m) => m.transcripcion || m.texto).filter((t) => t && !esTranscripcionVacia(t)),
    audiosSinTranscribir: g.mensajes.filter((m) => m.tipo === "audio" && esTranscripcionVacia(m.transcripcion)),
    medias: g.mensajes.filter((m) => m.media?.path).map((m) => ({ ...m.media, mensajeId: m.id })),
    cantidadFotos: g.mensajes.filter((m) => String(m.media?.mime || "").startsWith("image/")).length,
    usado: g.mensajes.length > 0 && g.mensajes.every((m) => m.parte_id),
  }));
}
