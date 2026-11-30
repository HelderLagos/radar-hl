export function Marca() {
  return (
    <div className="flex items-center gap-2.5">
      <svg viewBox="0 0 24 24" className="size-6 shrink-0" aria-hidden="true">
        <g fill="none" stroke="currentColor" strokeWidth="1.5">
          <circle cx="12" cy="12" r="9.25" />
          <circle cx="12" cy="12" r="4.5" />
          <path d="M12 0v6M12 18v6M0 12h6M18 12h6" />
        </g>
        <circle cx="17" cy="7" r="3" className="fill-destaque" />
      </svg>
      <span className="text-lg font-bold tracking-tight">Radar HL</span>
    </div>
  );
}
