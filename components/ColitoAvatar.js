// Mascota de Colito, el asistente del ERP.
// SVG liviano, sin dependencias ni imágenes externas.
export default function ColitoAvatar({ size = 28, className = "" }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className={className}
      role="img"
      aria-label="Colito"
    >
      <circle cx="32" cy="32" r="32" fill="#F2EEE3" />

      {/* cuerpo */}
      <path d="M18 57c1-8 7-12 14-12s13 4 14 12z" fill="#4A4B4D" />

      {/* cabeza */}
      <rect x="17" y="22" width="30" height="26" rx="11" fill="#4A4B4D" />

      {/* auriculares */}
      <rect x="13" y="31" width="5" height="9" rx="2.5" fill="#F4791E" />
      <rect x="46" y="31" width="5" height="9" rx="2.5" fill="#F4791E" />

      {/* visor con los ojos */}
      <rect x="22" y="31" width="20" height="11" rx="5.5" fill="#F2EEE3" />
      <circle cx="28" cy="36.5" r="2" fill="#4A4B4D" />
      <circle cx="36" cy="36.5" r="2" fill="#4A4B4D" />

      {/* casco de obra */}
      <path d="M17 27c0-9 7-14 15-14s15 5 15 14z" fill="#F4791E" />
      <rect x="13" y="25" width="38" height="5" rx="2.5" fill="#E5670B" />
      <rect x="30" y="13" width="4" height="10" rx="2" fill="#FFC490" />
    </svg>
  );
}
