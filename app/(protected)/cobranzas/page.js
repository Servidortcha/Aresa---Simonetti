"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../../lib/supabaseClient";
import { useAuth } from "../../../lib/AuthContext";
import {
  Wallet,
  Plus,
  X,
  Search,
  Download,
  FileText,
  Eye,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Receipt,
  Loader2,
} from "lucide-react";

const BUCKET = "facturas-pagos";
const MEDIOS = ["Transferencia", "Cheque", "Efectivo", "Tarjeta", "Otro"];

const ESTADOS = {
  pendiente: { label: "Pendiente", bg: "#FBEFE6", color: "#B25A1E" },
  parcial: { label: "Parcial", bg: "#EAF0F5", color: "#2E6F9E" },
  pagada: { label: "Pagada", bg: "#EAF0E4", color: "#3D5A2E" },
  vencida: { label: "Vencida", bg: "#F7E4E0", color: "#A43A24" },
};

const inputCls =
  "w-full px-3 py-2 bg-white border border-line rounded-sm text-sm text-ink focus:outline-none focus:ring-2 focus:ring-green focus:border-transparent";

function fechaHoy() {
  const d = new Date();
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

function money(valor, moneda = "ARS") {
  return new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: moneda || "ARS",
    minimumFractionDigits: 2,
  }).format(Number(valor) || 0);
}

function fechaCorta(fecha) {
  if (!fecha) return "—";
  const [y, m, d] = String(fecha).slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
}

function nombreArchivoSeguro(nombre) {
  return String(nombre || "archivo")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]/g, "-")
    .slice(-120);
}

function estadoDe(factura, cobrado) {
  const saldo = Number(factura.importe) - cobrado;
  if (saldo <= 0.005) return "pagada";
  if (cobrado > 0.005) return "parcial";
  if (factura.vencimiento && String(factura.vencimiento).slice(0, 10) < fechaHoy()) return "vencida";
  return "pendiente";
}

function diasDe(factura) {
  if (!factura.vencimiento) return null;
  const hoy = new Date(fechaHoy() + "T00:00:00");
  const ven = new Date(String(factura.vencimiento).slice(0, 10) + "T00:00:00");
  return Math.round((ven - hoy) / 86400000);
}

function Field({ label, children }) {
  return (
    <label className="block mb-3">
      <span className="block text-xs uppercase tracking-wide text-[#6B6558] mb-1">{label}</span>
      {children}
    </label>
  );
}

function BadgeEstado({ estado }) {
  const e = ESTADOS[estado] || ESTADOS.pendiente;
  return (
    <span
      className="inline-block text-xs font-medium px-2 py-0.5 rounded-sm whitespace-nowrap"
      style={{ backgroundColor: e.bg, color: e.color }}
    >
      {e.label}
    </span>
  );
}

function TarjetaResumen({ label, valor, detalle, color }) {
  return (
    <div className="bg-white border border-line rounded-sm p-4">
      <p className="text-[10px] uppercase tracking-wide text-[#8A8578]">{label}</p>
      <p className="font-display text-xl font-semibold mt-1" style={{ color: color || "#1C1F1C" }}>
        {valor}
      </p>
      {detalle && <p className="text-xs text-[#8A8578] mt-0.5">{detalle}</p>}
    </div>
  );
}

async function subirArchivo(file, carpeta) {
  const nombre = nombreArchivoSeguro(file.name);
  const path = `${carpeta}/${Date.now()}-${nombre}`;
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, file, { cacheControl: "3600", upsert: false });
  if (error) throw new Error(`Error al subir ${file.name}: ${error.message}`);
  return { path, nombre: file.name };
}

async function verArchivo(path) {
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 3600);
  if (error) throw new Error(error.message);
  window.open(data.signedUrl, "_blank");
}

export default function CobranzasPage() {
  const { rol, session } = useAuth();
  const router = useRouter();
  const esGestion = rol === "admin" || rol === "subadmin";

  const [tab, setTab] = useState("cobranzas");
  const [facturas, setFacturas] = useState([]);
  const [proveedor, setProveedor] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [mensaje, setMensaje] = useState(null);
  const [error, setError] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const [busca, setBusca] = useState("");

  const [showNueva, setShowNueva] = useState(false);
  const [formFactura, setFormFactura] = useState({
    numero: "",
    cliente: "",
    fecha: fechaHoy(),
    vencimiento: "",
    importe: "",
    moneda: "ARS",
    observaciones: "",
  });
  const [archivoFactura, setArchivoFactura] = useState(null);

  const [showCobro, setShowCobro] = useState(null);
  const [formCobro, setFormCobro] = useState({
    fecha: fechaHoy(),
    importe: "",
    medio_pago: "Transferencia",
    referencia: "",
    observaciones: "",
  });
  const [archivoCobro, setArchivoCobro] = useState(null);

  const [confirmaBorrar, setConfirmaBorrar] = useState(null);

  useEffect(() => {
    if (rol && !esGestion) router.replace("/sin-acceso");
  }, [rol, esGestion, router]);

  async function cargar() {
    setCargando(true);
    const [fc, fp] = await Promise.all([
      supabase.from("facturas_cliente").select("*, cobros_cliente(*)").order("fecha", { ascending: false }),
      supabase.from("facturas_proveedor").select("*, pagos_factura(*)").order("fecha", { ascending: false }),
    ]);
    setFacturas(fc.data || []);
    setProveedor(fp.data || []);
    setCargando(false);
  }

  useEffect(() => {
    if (esGestion) cargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [esGestion]);

  function avisarOk(texto) {
    setMensaje(texto);
    setTimeout(() => setMensaje(null), 5000);
  }

  // ---------- cálculos ----------
  const filasCliente = useMemo(
    () =>
      facturas.map((f) => {
        const cobrado = (f.cobros_cliente || []).reduce((s, c) => s + Number(c.importe || 0), 0);
        return { ...f, cobrado, saldo: Number(f.importe) - cobrado, estado: estadoDe(f, cobrado) };
      }),
    [facturas]
  );

  const filasProveedor = useMemo(
    () =>
      proveedor
        .map((f) => {
          const pagado = (f.pagos_factura || []).reduce((s, p) => s + Number(p.importe || 0), 0);
          return { ...f, pagado, saldo: Number(f.importe) - pagado, estado: estadoDe(f, pagado) };
        })
        .sort((a, b) => {
          const va = a.vencimiento || "9999-12-31";
          const vb = b.vencimiento || "9999-12-31";
          return String(va).localeCompare(String(vb));
        }),
    [proveedor]
  );

  const resumenCliente = useMemo(() => {
    const abiertas = filasCliente.filter((f) => f.saldo > 0.005);
    const ars = abiertas.filter((f) => f.moneda === "ARS");
    const usd = abiertas.filter((f) => f.moneda === "USD");
    const mes = fechaHoy().slice(0, 7);
    const cobradoMes = facturas
      .flatMap((f) => (f.cobros_cliente || []).map((c) => ({ ...c, moneda: f.moneda })))
      .filter((c) => c.moneda === "ARS" && String(c.fecha).slice(0, 7) === mes)
      .reduce((s, c) => s + Number(c.importe || 0), 0);
    return {
      porCobrar: ars.reduce((s, f) => s + f.saldo, 0),
      vencidas: ars.filter((f) => f.estado === "vencida").reduce((s, f) => s + f.saldo, 0),
      cobradoMes,
      abiertas: abiertas.length,
      usd: usd.reduce((s, f) => s + f.saldo, 0),
    };
  }, [filasCliente, facturas]);

  const resumenProveedor = useMemo(() => {
    const abiertas = filasProveedor.filter((f) => f.saldo > 0.005);
    const ars = abiertas.filter((f) => f.moneda === "ARS");
    const hoy = fechaHoy();
    return {
      vencidas: ars.filter((f) => f.estado === "vencida").reduce((s, f) => s + f.saldo, 0),
      porVencer: ars
        .filter((f) => f.estado !== "vencida" && f.vencimiento && String(f.vencimiento).slice(0, 10) <= hoy)
        .reduce((s, f) => s + f.saldo, 0),
      proximas: ars.filter((f) => {
        if (f.estado === "vencida" || !f.vencimiento) return false;
        const d = diasDe(f);
        return d !== null && d <= 15;
      }).reduce((s, f) => s + f.saldo, 0),
      total: ars.reduce((s, f) => s + f.saldo, 0),
      abiertas: abiertas.length,
    };
  }, [filasProveedor]);

  const clientesSugeridos = useMemo(
    () => [...new Set(facturas.map((f) => f.cliente).filter(Boolean))],
    [facturas]
  );

  const filasClienteVisibles = useMemo(() => {
    const t = busca.trim().toLowerCase();
    if (!t) return filasCliente;
    return filasCliente.filter(
      (f) => (f.cliente || "").toLowerCase().includes(t) || String(f.numero || "").toLowerCase().includes(t)
    );
  }, [filasCliente, busca]);

  const filasProveedorVisibles = useMemo(() => {
    const t = busca.trim().toLowerCase();
    if (!t) return filasProveedor;
    return filasProveedor.filter(
      (f) => (f.proveedor || "").toLowerCase().includes(t) || String(f.numero || "").toLowerCase().includes(t)
    );
  }, [filasProveedor, busca]);

  // ---------- acciones ----------
  async function crearFactura(e) {
    e.preventDefault();
    setError(null);
    if (!formFactura.numero.trim() || !formFactura.cliente.trim()) {
      setError("Completá el número y el cliente de la factura.");
      return;
    }
    if (!(Number(formFactura.importe) > 0)) {
      setError("El importe tiene que ser un número mayor a 0.");
      return;
    }
    setEnviando(true);
    try {
      let archivo = null;
      if (archivoFactura) archivo = await subirArchivo(archivoFactura, "clientes");
      const { error: err } = await supabase.from("facturas_cliente").insert({
        numero: formFactura.numero.trim(),
        cliente: formFactura.cliente.trim(),
        fecha: formFactura.fecha,
        vencimiento: formFactura.vencimiento || null,
        importe: Number(formFactura.importe),
        moneda: formFactura.moneda,
        observaciones: formFactura.observaciones.trim() || null,
        archivo_path: archivo?.path || null,
        archivo_nombre: archivo?.nombre || null,
        usuario_email: session?.user?.email || null,
      });
      if (err) throw new Error(err.message);
      setShowNueva(false);
      setArchivoFactura(null);
      setFormFactura({
        numero: "",
        cliente: "",
        fecha: fechaHoy(),
        vencimiento: "",
        importe: "",
        moneda: "ARS",
        observaciones: "",
      });
      avisarOk("Factura cargada.");
      cargar();
    } catch (e2) {
      setError(e2?.message || String(e2));
    } finally {
      setEnviando(false);
    }
  }

  async function registrarCobro(e) {
    e.preventDefault();
    setError(null);
    const saldo = Number(showCobro.importe) - showCobro.cobrado;
    if (!(Number(formCobro.importe) > 0)) {
      setError("El importe del cobro tiene que ser un número mayor a 0.");
      return;
    }
    if (Number(formCobro.importe) > saldo + 0.005) {
      setError(`El cobro supera el saldo pendiente (${money(saldo, showCobro.moneda)}).`);
      return;
    }
    setEnviando(true);
    try {
      let comprobante = null;
      if (archivoCobro) comprobante = await subirArchivo(archivoCobro, "cobros");
      const { error: err } = await supabase.from("cobros_cliente").insert({
        factura_id: showCobro.id,
        fecha: formCobro.fecha,
        importe: Number(formCobro.importe),
        medio_pago: formCobro.medio_pago,
        referencia: formCobro.referencia.trim() || null,
        observaciones: formCobro.observaciones.trim() || null,
        comprobante_path: comprobante?.path || null,
        comprobante_nombre: comprobante?.nombre || null,
        usuario_email: session?.user?.email || null,
      });
      if (err) throw new Error(err.message);
      setShowCobro(null);
      setArchivoCobro(null);
      avisarOk("Cobro registrado.");
      cargar();
    } catch (e2) {
      setError(e2?.message || String(e2));
    } finally {
      setEnviando(false);
    }
  }

  async function borrarFactura(factura) {
    setError(null);
    const { error: err } = await supabase.from("facturas_cliente").delete().eq("id", factura.id);
    if (err) {
      setError(err.message);
      return;
    }
    setConfirmaBorrar(null);
    avisarOk("Factura eliminada.");
    cargar();
  }

  if (!esGestion) return null;

  const th = "py-2 pr-3 text-left text-[10px] uppercase tracking-wide text-[#8A8578]";
  const td = "py-2.5 pr-3 align-top";

  return (
    <>
      <div className="flex items-center gap-2 mb-6">
        <Wallet size={20} color="#F4791E" />
        <h1 className="font-display text-3xl font-semibold">Cobranzas y vencimientos</h1>
      </div>

      {mensaje && (
        <div className="flex items-center gap-2 bg-[#EAF0E4] border border-[#B9CBA9] text-[#3D5A2E] text-sm px-4 py-3 rounded-sm mb-5 max-w-2xl">
          <CheckCircle2 size={16} className="shrink-0" /> {mensaje}
        </div>
      )}
      {error && <p className="text-sm text-red mb-4">Error: {error}</p>}

      {/* Pestañas */}
      <div className="flex gap-1 mb-5 border-b border-line">
        {[
          { id: "cobranzas", label: "Mis cobranzas (clientes)" },
          { id: "vencimientos", label: "Vencimientos (proveedores)" },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => {
              setTab(t.id);
              setBusca("");
              setError(null);
            }}
            className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors ${
              tab === t.id
                ? "border-[#F4791E] text-ink"
                : "border-transparent text-[#8A8578] hover:text-ink"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {cargando ? (
        <p className="text-sm text-[#8A8578]">Cargando…</p>
      ) : tab === "cobranzas" ? (
        <>
          {/* Resumen */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
            <TarjetaResumen label="Por cobrar" valor={money(resumenCliente.porCobrar)} detalle={`${resumenCliente.abiertas} factura(s) abierta(s)`} color="#2E6F9E" />
            <TarjetaResumen label="Vencidas" valor={money(resumenCliente.vencidas)} detalle="saldo de facturas vencidas" color={resumenCliente.vencidas > 0 ? "#A43A24" : "#1C1F1C"} />
            <TarjetaResumen label="Cobrado este mes" valor={money(resumenCliente.cobradoMes)} detalle="cobros en ARS del mes" color="#3D5A2E" />
            <TarjetaResumen label="Abiertas en USD" valor={money(resumenCliente.usd, "USD")} detalle="no incluido en los totales ARS" />
          </div>

          {/* Acciones */}
          <div className="flex flex-col sm:flex-row gap-2 mb-4">
            <button
              onClick={() => {
                setShowNueva(true);
                setError(null);
              }}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-ink text-paper text-sm rounded-sm hover:opacity-90"
            >
              <Plus size={15} /> Nueva factura a cliente
            </button>
            <div className="relative flex-1">
              <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#8A8578]" />
              <input
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Buscar por cliente o número…"
                className={inputCls + " pl-8"}
              />
            </div>
          </div>

          {filasClienteVisibles.length === 0 ? (
            <p className="text-sm text-[#8A8578]">
              No hay facturas de clientes. Cargá la primera con «Nueva factura a cliente».
            </p>
          ) : (
            <div className="bg-white border border-line rounded-sm overflow-x-auto">
              <table className="w-full text-sm min-w-[760px]">
                <thead>
                  <tr className="border-b border-line">
                    <th className={th + " pl-4"}>N°</th>
                    <th className={th}>Cliente</th>
                    <th className={th}>Fecha</th>
                    <th className={th}>Vencimiento</th>
                    <th className={th + " text-right"}>Importe</th>
                    <th className={th + " text-right"}>Cobrado</th>
                    <th className={th + " text-right"}>Saldo</th>
                    <th className={th}>Estado</th>
                    <th className={th + " pr-4 text-right"}></th>
                  </tr>
                </thead>
                <tbody>
                  {filasClienteVisibles.map((f) => (
                    <tr key={f.id} className="border-b border-line last:border-0">
                      <td className={td + " pl-4 font-medium whitespace-nowrap"}>{f.numero}</td>
                      <td className={td}>
                        <span className="text-ink">{f.cliente}</span>
                        {f.archivo_path && (
                          <button
                            onClick={() => verArchivo(f.archivo_path).catch((e) => setError(e.message))}
                            title="Ver factura adjunta"
                            className="ml-1.5 text-[#2E6F9E] hover:underline align-middle"
                          >
                            <FileText size={13} />
                          </button>
                        )}
                      </td>
                      <td className={td + " text-[#6B6558] whitespace-nowrap"}>{fechaCorta(f.fecha)}</td>
                      <td className={td + " whitespace-nowrap"}>
                        {f.vencimiento ? (
                          <>
                            {fechaCorta(f.vencimiento)}
                            {f.saldo > 0.005 && diasDe(f) !== null && (
                              <span
                                className="block text-[10px]"
                                style={{ color: diasDe(f) < 0 ? "#A43A24" : "#8A8578" }}
                              >
                                {diasDe(f) < 0
                                  ? `vencida hace ${Math.abs(diasDe(f))} día(s)`
                                  : `vence en ${diasDe(f)} día(s)`}
                              </span>
                            )}
                          </>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className={td + " text-right whitespace-nowrap"}>{money(f.importe, f.moneda)}</td>
                      <td className={td + " text-right text-[#3D5A2E] whitespace-nowrap"}>{money(f.cobrado, f.moneda)}</td>
                      <td className={td + " text-right font-semibold whitespace-nowrap"}>{money(f.saldo, f.moneda)}</td>
                      <td className={td}><BadgeEstado estado={f.estado} /></td>
                      <td className={td + " pr-4 text-right whitespace-nowrap"}>
                        {f.saldo > 0.005 && (
                          <button
                            onClick={() => {
                              setShowCobro(f);
                              setFormCobro({
                                fecha: fechaHoy(),
                                importe: String(f.saldo.toFixed(2)),
                                medio_pago: "Transferencia",
                                referencia: "",
                                observaciones: "",
                              });
                              setArchivoCobro(null);
                              setError(null);
                            }}
                            className="text-xs font-medium text-[#3D5A2E] underline hover:no-underline mr-3"
                          >
                            Cobrar
                          </button>
                        )}
                        {f.cobros_cliente?.length === 0 &&
                          (confirmaBorrar === f.id ? (
                            <button
                              onClick={() => borrarFactura(f)}
                              className="text-xs font-medium text-[#A43A24] underline mr-2"
                            >
                              ¿Seguro?
                            </button>
                          ) : (
                            <button
                              onClick={() => setConfirmaBorrar(f.id)}
                              title="Eliminar factura"
                              className="text-[#8A8578] hover:text-[#A43A24]"
                            >
                              <Trash2 size={14} />
                            </button>
                          ))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      ) : (
        <>
          {/* Vencimientos proveedores */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
            <TarjetaResumen label="Vencidas" valor={money(resumenProveedor.vencidas)} detalle="proveedores" color={resumenProveedor.vencidas > 0 ? "#A43A24" : "#1C1F1C"} />
            <TarjetaResumen label="Por vencer (vencen hoy)" valor={money(resumenProveedor.porVencer)} detalle="con vencimiento ya alcanzado" color="#B25A1E" />
            <TarjetaResumen label="Próximos 15 días" valor={money(resumenProveedor.proximas)} detalle="para tener listo" color="#2E6F9E" />
            <TarjetaResumen label="Total pendiente" valor={money(resumenProveedor.total)} detalle={`${resumenProveedor.abiertas} factura(s) abierta(s)`} />
          </div>

          <div className="flex flex-col sm:flex-row gap-2 mb-4 items-center">
            <a
              href="/pagos"
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-ink text-paper text-sm rounded-sm hover:opacity-90"
            >
              <Receipt size={15} /> Cargar facturas y pagos en «Facturas y pagos»
            </a>
            <div className="relative flex-1">
              <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#8A8578]" />
              <input
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Buscar por proveedor o número…"
                className={inputCls + " pl-8"}
              />
            </div>
          </div>

          {filasProveedorVisibles.length === 0 ? (
            <p className="text-sm text-[#8A8578]">No hay facturas de proveedores cargadas.</p>
          ) : (
            <div className="bg-white border border-line rounded-sm overflow-x-auto">
              <table className="w-full text-sm min-w-[760px]">
                <thead>
                  <tr className="border-b border-line">
                    <th className={th + " pl-4"}>Proveedor</th>
                    <th className={th}>N°</th>
                    <th className={th}>Vencimiento</th>
                    <th className={th + " text-right"}>Importe</th>
                    <th className={th + " text-right"}>Pagado</th>
                    <th className={th + " text-right"}>Saldo</th>
                    <th className={th + " pr-4"}>Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {filasProveedorVisibles.map((f) => (
                    <tr key={f.id} className="border-b border-line last:border-0">
                      <td className={td + " pl-4 font-medium"}>{f.proveedor}</td>
                      <td className={td + " text-[#6B6558]"}>{f.numero}</td>
                      <td className={td + " whitespace-nowrap"}>
                        {f.vencimiento ? (
                          <>
                            {fechaCorta(f.vencimiento)}
                            {f.saldo > 0.005 && diasDe(f) !== null && (
                              <span
                                className="block text-[10px]"
                                style={{ color: diasDe(f) < 0 ? "#A43A24" : "#8A8578" }}
                              >
                                {diasDe(f) < 0
                                  ? `vencida hace ${Math.abs(diasDe(f))} día(s)`
                                  : `vence en ${diasDe(f)} día(s)`}
                              </span>
                            )}
                          </>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className={td + " text-right whitespace-nowrap"}>{money(f.importe, f.moneda)}</td>
                      <td className={td + " text-right text-[#3D5A2E] whitespace-nowrap"}>{money(f.pagado, f.moneda)}</td>
                      <td className={td + " text-right font-semibold whitespace-nowrap"}>{money(f.saldo, f.moneda)}</td>
                      <td className={td + " pr-4"}><BadgeEstado estado={f.estado} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {/* ---------- Modal: nueva factura ---------- */}
      {showNueva && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={() => !enviando && setShowNueva(false)}>
          <div className="bg-white rounded-sm w-full max-w-lg max-h-[90vh] overflow-y-auto p-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-lg font-semibold">Nueva factura a cliente</h2>
              <button onClick={() => setShowNueva(false)} disabled={enviando} className="text-[#8A8578] hover:text-ink">
                <X size={18} />
              </button>
            </div>
            <form onSubmit={crearFactura}>
              <div className="grid grid-cols-2 gap-x-3">
                <Field label="Número *">
                  <input value={formFactura.numero} onChange={(e) => setFormFactura({ ...formFactura, numero: e.target.value })} className={inputCls} placeholder="F-0001" />
                </Field>
                <Field label="Cliente *">
                  <input
                    list="clientes-sugeridos"
                    value={formFactura.cliente}
                    onChange={(e) => setFormFactura({ ...formFactura, cliente: e.target.value })}
                    className={inputCls}
                    placeholder="Nombre del cliente"
                  />
                  <datalist id="clientes-sugeridos">
                    {clientesSugeridos.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </Field>
                <Field label="Fecha">
                  <input type="date" value={formFactura.fecha} onChange={(e) => setFormFactura({ ...formFactura, fecha: e.target.value })} className={inputCls} />
                </Field>
                <Field label="Vencimiento">
                  <input type="date" value={formFactura.vencimiento} onChange={(e) => setFormFactura({ ...formFactura, vencimiento: e.target.value })} className={inputCls} />
                </Field>
                <Field label="Importe *">
                  <input type="number" inputMode="decimal" min="0" step="any" value={formFactura.importe} onChange={(e) => setFormFactura({ ...formFactura, importe: e.target.value })} className={inputCls} placeholder="0,00" />
                </Field>
                <Field label="Moneda">
                  <select value={formFactura.moneda} onChange={(e) => setFormFactura({ ...formFactura, moneda: e.target.value })} className={inputCls}>
                    <option value="ARS">ARS</option>
                    <option value="USD">USD</option>
                  </select>
                </Field>
              </div>
              <Field label="Observaciones">
                <textarea value={formFactura.observaciones} onChange={(e) => setFormFactura({ ...formFactura, observaciones: e.target.value })} className={inputCls + " resize-y min-h-[60px]"} />
              </Field>
              <Field label="Factura adjunta (opcional)">
                <input
                  type="file"
                  accept="image/*,.pdf"
                  onChange={(e) => setArchivoFactura(e.target.files?.[0] || null)}
                  className="block w-full text-xs text-[#6B6558] file:mr-3 file:px-3 file:py-1.5 file:border-0 file:rounded-sm file:bg-[#EAF0E4] file:text-[#3D5A2E] file:text-xs file:cursor-pointer"
                />
              </Field>
              <div className="flex justify-end gap-2 mt-2">
                <button type="button" onClick={() => setShowNueva(false)} disabled={enviando} className="px-4 py-2 border border-line rounded-sm text-sm">
                  Cancelar
                </button>
                <button type="submit" disabled={enviando} className="px-4 py-2 bg-green text-white text-sm rounded-sm inline-flex items-center gap-1.5 disabled:opacity-60">
                  {enviando && <Loader2 size={14} className="animate-spin" />} Guardar factura
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ---------- Modal: cobrar ---------- */}
      {showCobro && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={() => !enviando && setShowCobro(null)}>
          <div className="bg-white rounded-sm w-full max-w-lg max-h-[90vh] overflow-y-auto p-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-1">
              <h2 className="font-display text-lg font-semibold">Registrar cobro</h2>
              <button onClick={() => setShowCobro(null)} disabled={enviando} className="text-[#8A8578] hover:text-ink">
                <X size={18} />
              </button>
            </div>
            <p className="text-sm text-[#6B6558] mb-4">
              {showCobro.numero} · {showCobro.cliente} — saldo{" "}
              <span className="font-semibold text-ink">
                {money(Number(showCobro.importe) - showCobro.cobrado, showCobro.moneda)}
              </span>
            </p>
            <form onSubmit={registrarCobro}>
              <div className="grid grid-cols-2 gap-x-3">
                <Field label="Importe *">
                  <input type="number" inputMode="decimal" min="0" step="any" value={formCobro.importe} onChange={(e) => setFormCobro({ ...formCobro, importe: e.target.value })} className={inputCls} />
                </Field>
                <Field label="Fecha">
                  <input type="date" value={formCobro.fecha} onChange={(e) => setFormCobro({ ...formCobro, fecha: e.target.value })} className={inputCls} />
                </Field>
                <Field label="Medio de pago">
                  <select value={formCobro.medio_pago} onChange={(e) => setFormCobro({ ...formCobro, medio_pago: e.target.value })} className={inputCls}>
                    {MEDIOS.map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Referencia (n° cheque, etc.)">
                  <input value={formCobro.referencia} onChange={(e) => setFormCobro({ ...formCobro, referencia: e.target.value })} className={inputCls} />
                </Field>
              </div>
              <Field label="Observaciones">
                <textarea value={formCobro.observaciones} onChange={(e) => setFormCobro({ ...formCobro, observaciones: e.target.value })} className={inputCls + " resize-y min-h-[50px]"} />
              </Field>
              <Field label="Comprobante (transferencia, foto del cheque — opcional)">
                <input
                  type="file"
                  accept="image/*,.pdf"
                  onChange={(e) => setArchivoCobro(e.target.files?.[0] || null)}
                  className="block w-full text-xs text-[#6B6558] file:mr-3 file:px-3 file:py-1.5 file:border-0 file:rounded-sm file:bg-[#EAF0E4] file:text-[#3D5A2E] file:text-xs file:cursor-pointer"
                />
              </Field>
              <div className="flex justify-end gap-2 mt-2">
                <button type="button" onClick={() => setShowCobro(null)} disabled={enviando} className="px-4 py-2 border border-line rounded-sm text-sm">
                  Cancelar
                </button>
                <button type="submit" disabled={enviando} className="px-4 py-2 bg-green text-white text-sm rounded-sm inline-flex items-center gap-1.5 disabled:opacity-60">
                  {enviando && <Loader2 size={14} className="animate-spin" />} Registrar cobro
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
