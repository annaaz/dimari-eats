export type SalesIconName = 'sales' | 'product' | 'cashier' | 'history' | 'report' | 'tbd';

export default function SalesIcon({ name, className = 'h-6 w-6' }: {
  name: SalesIconName;
  className?: string;
}) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      {name === 'sales' && <><path d="M4 9h16l-1 11H5L4 9Z" /><path d="M8 9a4 4 0 0 1 8 0M8 13h8" /></>}
      {name === 'product' && <><path d="M5 4h14v17l-2-1-2 1-3-1-3 1-2-1-2 1V4Z" /><path d="M8 8h8m-8 4h8m-8 4h4" /></>}
      {name === 'cashier' && <><path d="M4 4h16v12l-2 2H6l-2-2V4Z" /><path d="M8 8h8M8 12h6" /><circle cx="12" cy="18" r="2" /></>}
      {name === 'history' && <><path d="M4 7v5h5" /><path d="M5.5 11a7 7 0 1 1-.2 3M12 8v4l3 2" /></>}
      {name === 'report' && <><path d="M4 4h16v16H4Z" /><path d="M8 8h8M8 12h6M8 16h4" /><path d="M16 4v16" /></>}
      {name === 'tbd' && <><circle cx="12" cy="12" r="10" /><path d="M12 8v4" /><path d="M12 16h.01" /></>}
    </svg>
  );
}
