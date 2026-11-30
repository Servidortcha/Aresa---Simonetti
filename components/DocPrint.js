"use client";

import { createPortal } from "react-dom";

// Estilo de reportes: hoja blanca, tipografía protagonista, líneas finas
// y un solo acento naranja. Sin bloques de color ni bordes redondeados.
const TINTA = "#1C1F1C";
const GRIS = "#8A8578";
const LINEA = "#EAE6DB";
const NARANJA = "#F4791E";
const MONO = "'JetBrains Mono', monospace";
const DISPLAY = "'Barlow Condensed', sans-serif";

export function DocPrint({ titulo, numero, children }) {
  if (typeof document === "undefined") return null;

  const fecha = new Date().toLocaleDateString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });

  return createPortal(
    <div className="print-card hidden" style={{ maxWidth: 720, padding: 0, color: TINTA, background: "#fff" }}>
      {/* Marca */}
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <span
          style={{
            width: 9,
            height: 9,
            background: NARANJA,
            display: "inline-block",
            WebkitPrintColorAdjust: "exact",
            printColorAdjust: "exact",
          }}
        />
        <span style={{ fontSize: 9.5, letterSpacing: 2.4, textTransform: "uppercase", color: GRIS }}>
          Simonetti Montajes Industriales
        </span>
      </div>

      {/* Título y número */}
      <div
        style={{
          display: "flex",
          alignItems: "baseline",
          justifyContent: "space-between",
          gap: 16,
          marginTop: 16,
        }}
      >
        <span style={{ fontFamily: DISPLAY, fontWeight: 600, fontSize: 34, lineHeight: 1.05 }}>{titulo}</span>
        {numero && (
          <span style={{ fontFamily: MONO, fontSize: 14, color: "#4A4B4D", whiteSpace: "nowrap" }}>{numero}</span>
        )}
      </div>

      <div style={{ height: 1, background: TINTA, margin: "14px 0 22px" }} />

      {children}

      {/* Pie */}
      <div style={{ height: 1, background: LINEA, marginTop: 30 }} />
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          gap: 12,
          marginTop: 8,
          fontSize: 9,
          color: "#A8A292",
          letterSpacing: 0.3,
        }}
      >
        <span>Simonetti Montajes Industriales</span>
        <span>
          Emitido el {fecha} · Aresa
        </span>
      </div>
    </div>,
    document.body
  );
}

export function DocGrid({ datos }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "14px 28px", marginBottom: 22 }}>
      {datos.map((d, i) => (
        <div key={i} style={{ minWidth: 0 }}>
          <div style={{ fontSize: 9, textTransform: "uppercase", letterSpacing: 1.2, color: GRIS, marginBottom: 3 }}>
            {d.label}
          </div>
          <div style={{ fontSize: 13.5, overflowWrap: "anywhere" }}>{d.valor}</div>
        </div>
      ))}
    </div>
  );
}

export function DocTabla({ head, children, pie }) {
  return (
    <table style={{ width: "100%", fontSize: 12.5, borderCollapse: "collapse", marginBottom: 10 }}>
      <thead>
        <tr>
          {head.map((h, i) => (
            <th
              key={i}
              style={{
                padding: "0 10px 8px",
                fontWeight: 600,
                fontSize: 9.5,
                textTransform: "uppercase",
                letterSpacing: 1.1,
                color: GRIS,
                borderBottom: `1px solid ${TINTA}`,
                textAlign: h.align || "left",
              }}
            >
              {h.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>{children}</tbody>
      {pie}
    </table>
  );
}

export function DocFila({ celdas, zebra }) {
  return (
    <tr style={{ borderBottom: `1px solid ${LINEA}` }}>
      {celdas.map((c, i) => (
        <td
          key={i}
          style={{
            padding: "9px 10px",
            textAlign: c.align || "left",
            color: "#33362F",
            background: zebra ? "#FBFAF6" : "transparent",
          }}
        >
          {c.valor}
        </td>
      ))}
    </tr>
  );
}

export function DocNota({ label, texto }) {
  if (!texto) return null;
  return (
    <div style={{ borderLeft: `2px solid ${LINEA}`, paddingLeft: 12, marginBottom: 18 }}>
      <div style={{ fontSize: 9, textTransform: "uppercase", letterSpacing: 1.2, color: GRIS, marginBottom: 4 }}>
        {label}
      </div>
      <div style={{ fontSize: 12.5, whiteSpace: "pre-wrap", lineHeight: 1.55 }}>{texto}</div>
    </div>
  );
}

export function DocFirmas({ izq, der }) {
  return (
    <div style={{ display: "flex", gap: 48, marginTop: 64, fontSize: 11, color: "#6B6558" }}>
      <div style={{ flex: 1, borderTop: `1px solid ${GRIS}`, paddingTop: 6, textAlign: "center" }}>{izq}</div>
      <div style={{ flex: 1, borderTop: `1px solid ${GRIS}`, paddingTop: 6, textAlign: "center" }}>{der}</div>
    </div>
  );
}
