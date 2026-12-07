export const metadata = {
  title: "Política de Privacidad · Simonetti Montajes Industriales",
  description:
    "Política de privacidad del sistema de gestión de Simonetti Montajes Industriales y de la recepción de partes diarios por WhatsApp.",
};

const h2 = "font-semibold text-lg mt-6 mb-2 text-[#1C1F1C]";
const p = "text-sm leading-relaxed text-[#4A463D] mb-2";

export default function PrivacidadPage() {
  return (
    <main className="min-h-screen bg-[#F7F4EC] py-10 px-5">
      <article className="max-w-2xl mx-auto bg-white border border-[#D8D2C4] rounded-sm p-6 sm:p-10">
        <h1 className="text-2xl font-semibold text-[#1C1F1C] mb-1">Política de Privacidad</h1>
        <p className="text-xs text-[#8A8578] mb-6">
          Simonetti Montajes Industriales · Sistema de gestión (ERP Aresa) · Última actualización: diciembre de 2026
        </p>

        <h2 className={h2}>1. Responsable del tratamiento</h2>
        <p className={p}>
          El responsable de los datos es <b>Simonetti Montajes Industriales</b> (en adelante, «la empresa»),
          titular y única usuaria de este sistema de gestión interno. El acceso al sistema está restringido al
          personal autorizado mediante usuario y contraseña.
        </p>

        <h2 className={h2}>2. Qué datos se tratan</h2>
        <p className={p}>
          El sistema registra información de gestión de la empresa: stock de insumos, trabajos de taller y de
          obra, partes diarios, horas del personal, remitos, órdenes de compra, pagos y liquidaciones.
        </p>
        <p className={p}>
          Además, cuando un integrante del personal envía un mensaje al número de WhatsApp Business de la
          empresa, se tratan los siguientes datos:
        </p>
        <ul className="list-disc pl-5 text-sm leading-relaxed text-[#4A463D] mb-2">
          <li>Número de teléfono y nombre de perfil de WhatsApp del remitente.</li>
          <li>Contenido del mensaje: texto, audios, fotografías y documentos adjuntos.</li>
          <li>Fecha y hora del mensaje.</li>
          <li>La transcripción de los audios y el parte diario generado a partir de esos mensajes.</li>
        </ul>

        <h2 className={h2}>3. Finalidad</h2>
        <p className={p}>
          Los datos se utilizan exclusivamente para la gestión operativa interna de la empresa: confeccionar
          los partes diarios del taller, registrar tareas, novedades y horas trabajadas, y mantener el
          historial documental correspondiente. No se utilizan con fines publicitarios ni se venden a terceros.
        </p>

        <h2 className={h2}>4. Proveedores que intervienen</h2>
        <p className={p}>Para prestar el servicio se utilizan los siguientes proveedores tecnológicos:</p>
        <ul className="list-disc pl-5 text-sm leading-relaxed text-[#4A463D] mb-2">
          <li>
            <b>Meta Platforms</b> (WhatsApp Business Platform / Cloud API): transporte de los mensajes.
          </li>
          <li>
            <b>Supabase</b>: base de datos y almacenamiento de archivos adjuntos.
          </li>
          <li>
            <b>Vercel</b>: alojamiento de la aplicación.
          </li>
          <li>
            <b>Google</b> (Gemini): transcripción de audios y redacción de borradores de partes diarios,
            siempre revisados por una persona antes de guardarse.
          </li>
        </ul>

        <h2 className={h2}>5. Conservación y seguridad</h2>
        <p className={p}>
          La información se conserva mientras resulte necesaria para la gestión de la empresa o para cumplir
          obligaciones legales. Los archivos se guardan en almacenamiento privado y el acceso está limitado por
          roles de usuario y políticas de seguridad a nivel de fila. Las claves de acceso a los servicios se
          mantienen únicamente en el servidor y nunca se exponen en el navegador.
        </p>

        <h2 className={h2}>6. Derechos de las personas</h2>
        <p className={p}>
          Cualquier integrante del personal puede solicitar el acceso, la rectificación o la eliminación de los
          mensajes y datos que le conciernen, dirigiéndose a la administración de la empresa. Las solicitudes se
          atienden dentro de un plazo razonable.
        </p>

        <h2 className={h2}>7. Contacto</h2>
        <p className={p}>
          Para consultas sobre esta política o sobre el tratamiento de datos, comunicarse con la administración
          de <b>Simonetti Montajes Industriales</b> por los canales habituales de la empresa.
        </p>
      </article>
    </main>
  );
}
