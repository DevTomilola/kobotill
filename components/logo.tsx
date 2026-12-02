export function Logo({ size = 36 }: { size?: number }) {
  return (
    <span className="brand">
      <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
        <circle cx="24" cy="24" r="22" fill="#9d3414" />
        <circle cx="24" cy="24" r="15.5" fill="none" stroke="#e7b85a" strokeWidth="2" />
        <path d="M40 20h6v8h-6" fill="#f3ecdf" />
        <text x="24" y="30" textAnchor="middle" fontFamily="Georgia, serif" fontSize="18" fill="#fffaf3" fontWeight="700">
          K
        </text>
      </svg>
      <span className="brand-name">KoboTill</span>
    </span>
  );
}
