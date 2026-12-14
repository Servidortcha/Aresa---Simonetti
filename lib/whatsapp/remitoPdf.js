import { jsPDF } from "jspdf";

export function nroRemito(n) {
  return n != null ? "R-" + String(n).padStart(4, "0") : "Remito";
}

function fechaLarga(fecha) {
  try {
    return new Date(fecha).toLocaleString("es-AR", {
      dateStyle: "long",
      timeStyle: "short",
      timeZone: "America/Argentina/Cordoba",
    });
  } catch {
    return String(fecha || "");
  }
}

// Genera el remito en PDF en el servidor, para mandarlo por WhatsApp.
export function pdfRemito(remito, items) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  let y = 18;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("SIMONETTI MONTAJES INDUSTRIALES", 14, y);
  y += 8;

  doc.setFontSize(22);
  doc.text(`REMITO ${nroRemito(remito.numero)}`, 14, y);
  y += 9;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.text(`Fecha: ${fechaLarga(remito.fecha)}`, 14, y);
  y += 7;

  const datos = [
    ["Cliente", remito.cliente],
    ["Destino", remito.destino],
    ["Transporte", remito.transporte],
    ["Chofer", remito.chofer],
    ["Registrado por", remito.usuario_email],
  ];
  for (const [label, valor] of datos) {
    if (!valor) continue;
    doc.setFont("helvetica", "bold");
    doc.text(`${label}:`, 14, y);
    doc.setFont("helvetica", "normal");
    doc.text(String(valor), 45, y);
    y += 6;
  }

  y += 4;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text("Detalle", 14, y);
  y += 6;

  doc.setFontSize(10);
  doc.setFillColor(240, 236, 227);
  doc.rect(14, y - 4, 182, 7, "F");
  doc.text("Cant.", 16, y);
  doc.text("Unidad", 34, y);
  doc.text("Descripción", 56, y);
  y += 7;

  doc.setFont("helvetica", "normal");
  for (const it of items || []) {
    if (y > 265) {
      doc.addPage();
      y = 20;
    }
    doc.text(String(it.cantidad ?? ""), 16, y);
    doc.text(String(it.unidad || ""), 34, y);
    const lineas = doc.splitTextToSize(String(it.descripcion || ""), 136);
    doc.text(lineas, 56, y);
    y += 5 * lineas.length + 1.5;
  }

  if (remito.observaciones) {
    y += 5;
    doc.setFont("helvetica", "bold");
    doc.text("Observaciones:", 14, y);
    y += 5;
    doc.setFont("helvetica", "normal");
    const lineas = doc.splitTextToSize(String(remito.observaciones), 178);
    doc.text(lineas, 14, y);
    y += 5 * lineas.length;
  }

  y = Math.max(y + 22, 250);
  doc.setDrawColor(120);
  doc.line(20, y, 90, y);
  doc.line(120, y, 190, y);
  doc.setFontSize(9);
  doc.text("Entregado por", 20, y + 5);
  doc.text("Recibido por", 120, y + 5);

  return Buffer.from(doc.output("arraybuffer"));
}
