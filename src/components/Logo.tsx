export function Logo({ size = 48 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" className="logo">
      <defs>
        <linearGradient id="lg-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#3B8FF6" />
          <stop offset="1" stopColor="#1758C7" />
        </linearGradient>
        <linearGradient id="lg-fg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#DCEBFF" />
        </linearGradient>
      </defs>
      <rect width="120" height="120" rx="30" fill="url(#lg-bg)" />
      <circle cx="96" cy="22" r="34" fill="#fff" opacity="0.12" />
      <rect x="30" y="62" width="14" height="28" rx="7" fill="url(#lg-fg)" />
      <rect x="53" y="46" width="14" height="44" rx="7" fill="url(#lg-fg)" />
      <rect x="76" y="30" width="14" height="60" rx="7" fill="url(#lg-fg)" />
      <circle cx="83" cy="22" r="0" fill="#fff" />
    </svg>
  );
}
