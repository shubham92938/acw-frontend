import { cn } from '@site/lib/utils';

/**
 * Line-art house elevation used instead of stock photos. No fabricated project
 * imagery is shown; real photos come from published ERP projects.
 */
export function HouseElevation({ className, variant = 'modern' }) {
  return (
    <svg viewBox="0 0 480 320" role="img" aria-label="Illustrated house elevation" className={cn('h-full w-full', className)}>
      <defs>
        <linearGradient id="sky" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#DCEBE3" /><stop offset="1" stopColor="#F6F7F4" /></linearGradient>
      </defs>
      <rect width="480" height="320" fill="url(#sky)" />
      <g stroke="#174C3C" strokeWidth="1" opacity="0.12">
        {Array.from({ length: 20 }).map((_, i) => <line key={`v${i}`} x1={i * 24} y1="0" x2={i * 24} y2="320" />)}
        {Array.from({ length: 14 }).map((_, i) => <line key={`h${i}`} x1="0" y1={i * 24} x2="480" y2={i * 24} />)}
      </g>
      <rect x="0" y="266" width="480" height="54" fill="#E5E9E5" />
      {variant === 'modern' ? (
        <g fill="none" stroke="#174C3C" strokeWidth="2.2" strokeLinejoin="round">
          <rect x="96" y="150" width="288" height="116" fill="#fff" />
          <rect x="150" y="70" width="210" height="80" fill="#fff" />
          <line x1="132" y1="70" x2="378" y2="70" strokeWidth="4" />
          <line x1="80" y1="150" x2="400" y2="150" strokeWidth="4" />
          <rect x="172" y="88" width="64" height="44" fill="#DCEBE3" />
          <line x1="204" y1="88" x2="204" y2="132" />
          <rect x="256" y="88" width="20" height="62" fill="#174C3C" opacity="0.85" />
          <rect x="288" y="88" width="56" height="44" fill="#DCEBE3" />
          <rect x="118" y="176" width="86" height="56" fill="#DCEBE3" />
          <line x1="161" y1="176" x2="161" y2="232" />
          <rect x="226" y="186" width="44" height="80" fill="#202923" opacity="0.9" />
          <rect x="292" y="176" width="70" height="56" fill="#DCEBE3" />
          <line x1="246" y1="226" x2="252" y2="226" stroke="#fff" />
          {[0, 1, 2, 3, 4, 5].map((i) => <line key={i} x1={300 + i * 10} y1="110" x2={300 + i * 10} y2="150" strokeWidth="1.2" opacity="0.4" />)}
        </g>
      ) : (
        <g fill="none" stroke="#174C3C" strokeWidth="2.2" strokeLinejoin="round">
          <path d="M110 160 240 84l130 76" fill="#fff" />
          <rect x="128" y="158" width="224" height="108" fill="#fff" />
          <rect x="150" y="182" width="56" height="48" fill="#DCEBE3" />
          <rect x="274" y="182" width="56" height="48" fill="#DCEBE3" />
          <rect x="220" y="196" width="40" height="70" fill="#202923" opacity="0.9" />
          <circle cx="240" cy="132" r="12" fill="#DCEBE3" />
        </g>
      )}
      <g fill="#174C3C" opacity="0.85">
        <circle cx="54" cy="236" r="22" /><rect x="52" y="246" width="4" height="22" />
        <circle cx="428" cy="230" r="26" /><rect x="426" y="244" width="4" height="24" />
      </g>
    </svg>
  );
}

export function PlanSketch({ className }) {
  return (
    <svg viewBox="0 0 320 220" role="img" aria-label="Illustrated floor plan" className={cn('h-full w-full', className)}>
      <rect width="320" height="220" fill="#F6F7F4" />
      <g fill="none" stroke="#174C3C" strokeWidth="2.5">
        <rect x="30" y="24" width="260" height="172" />
        <line x1="150" y1="24" x2="150" y2="120" /><line x1="30" y1="120" x2="210" y2="120" />
        <line x1="210" y1="80" x2="210" y2="196" /><line x1="210" y1="80" x2="290" y2="80" />
      </g>
      <g fill="#6B746F" fontFamily="Inter, sans-serif" fontSize="10" textAnchor="middle">
        <text x="90" y="74">Living</text><text x="180" y="54">Kitchen</text><text x="250" y="140">Bedroom</text>
        <text x="120" y="162">Bedroom</text><text x="250" y="54">Bath</text>
      </g>
    </svg>
  );
}
