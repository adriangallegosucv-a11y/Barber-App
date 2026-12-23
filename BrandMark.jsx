import { useId } from 'react';

export default function BrandMark({ size = 'default', compact = false, stacked = false }) {
  const uid = useId().replace(/:/g, '');
  const clipId = `pole-clip-${uid}`;
  const isLarge = size === 'large';
  const isCompact = compact || size === 'compact';

  const badgeSize = isLarge
    ? 'h-20 w-20 rounded-2xl'
    : isCompact
      ? 'h-10 w-10 rounded-xl'
      : 'h-11 w-11 rounded-xl';

  const svgSize = isLarge ? 'h-14 w-14' : isCompact ? 'h-7 w-7' : 'h-8 w-8';

  return (
    <div
      className={`flex items-center select-none ${
        stacked ? 'flex-col gap-3 text-center' : 'gap-3 text-left'
      }`}
    >
      {/* Emblema personalizado: Poste de barbero clásico (azul/rojo/blanco) + tijeras */}
      <div
        className={`relative flex shrink-0 items-center justify-center border border-royal-500/45 bg-obsidian-950 shadow-[0_0_28px_-10px_rgba(37,99,235,0.65)] ${badgeSize}`}
      >
        {/* Sutil acento superior bicolor */}
        <span className="pointer-events-none absolute inset-x-2 top-0 h-[2px] rounded-full bg-gradient-to-r from-royal-500 via-white to-barber-600 opacity-80" />

        <svg
          viewBox="0 0 64 64"
          className={svgSize}
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <defs>
            <clipPath id={clipId}>
              <rect x="19" y="16" width="14" height="32" rx="3" />
            </clipPath>
          </defs>

          {/* Base del poste de barbero */}
          <rect x="19" y="16" width="14" height="32" rx="3" fill="#F8FAFC" />

          {/* Franjas diagonales clásicas azul rey, rojo barbería y blanco */}
          <g clipPath={`url(#${clipId})`}>
            <polygon points="10,20 40,6 40,13 10,27" fill="#DC2626" />
            <polygon points="10,30 40,16 40,23 10,37" fill="#2563EB" />
            <polygon points="10,40 40,26 40,33 10,47" fill="#DC2626" />
            <polygon points="10,50 40,36 40,43 10,57" fill="#2563EB" />
            <polygon points="10,60 40,46 40,53 10,67" fill="#DC2626" />
            {/* Brillo lateral de cristal */}
            <rect x="21" y="16" width="3" height="32" fill="#FFFFFF" opacity="0.32" />
            <rect x="30" y="16" width="3" height="32" fill="#0B0D10" opacity="0.22" />
          </g>

          {/* Contorno cristalino del poste */}
          <rect
            x="19"
            y="16"
            width="14"
            height="32"
            rx="3"
            stroke="#CBD5E1"
            strokeWidth="1.3"
            strokeOpacity="0.65"
          />

          {/* Tapas metálicas superior e inferior */}
          <rect x="17" y="12.5" width="18" height="4" rx="1.6" fill="#E2E8F0" />
          <path d="M19 12.5C19 8.5 22 6.5 26 6.5C30 6.5 33 8.5 33 12.5H19Z" fill="#94A3B8" />
          <circle cx="26" cy="5.5" r="2" fill="#DC2626" />

          <rect x="17" y="47.5" width="18" height="4" rx="1.6" fill="#E2E8F0" />
          <path d="M19 51.5C19 55.5 22 57.5 26 57.5C30 57.5 33 55.5 33 51.5H19Z" fill="#94A3B8" />
          <circle cx="26" cy="58.5" r="2" fill="#2563EB" />

          {/* Tijeras estilizadas junto al poste */}
          <g transform="translate(2, 0)">
            {/* Hoja superior */}
            <path
              d="M36 42L50 15"
              stroke="#F8FAFC"
              strokeWidth="2.6"
              strokeLinecap="round"
            />
            {/* Hoja inferior */}
            <path
              d="M49 42L36 16"
              stroke="#CBD5E1"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
            {/* Pivote central en rojo barbería */}
            <circle cx="42.6" cy="28.8" r="2.2" fill="#DC2626" stroke="#F8FAFC" strokeWidth="1" />
            {/* Anillos de agarre */}
            <circle
              cx="35"
              cy="47"
              r="4.2"
              stroke="#2563EB"
              strokeWidth="2.3"
              fill="#0B0D10"
            />
            <circle
              cx="50"
              cy="47"
              r="4.2"
              stroke="#DC2626"
              strokeWidth="2.3"
              fill="#0B0D10"
            />
          </g>
        </svg>
      </div>

      {/* Tipografía principal */}
      <div className="leading-tight">
        <span
          className={`block font-display font-bold tracking-wide text-white ${
            isLarge ? 'text-3xl sm:text-4xl' : isCompact ? 'text-base' : 'text-lg sm:text-xl'
          }`}
        >
          Barber <span className="text-royal-400">App</span>
        </span>
        <span
          className={`mt-0.5 flex items-center gap-1.5 font-semibold uppercase tracking-[0.26em] text-zinc-400 ${
            stacked ? 'justify-center' : ''
          } ${isLarge ? 'text-[11px]' : 'text-[10px]'}`}
        >
          <span className="inline-block h-1.5 w-1.5 rounded-full bg-barber-600" />
          Barbería Clásica
          <span className="inline-block h-1.5 w-1.5 rounded-full bg-royal-500" />
        </span>
      </div>
    </div>
  );
}
