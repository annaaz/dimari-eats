export const inputCls = 'mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-base dark:border-neutral-700 dark:bg-neutral-900';
export const btnCls = 'w-full rounded-xl bg-red-700 px-4 py-3 font-semibold text-white hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-40';
export const btn2Cls = 'w-full rounded-xl border border-neutral-300 px-4 py-3 font-semibold dark:border-neutral-700';

export function Card({ children, className = '', id }: { children: React.ReactNode; className?: string; id?: string }) {
  return <section id={id} className={`rounded-xl border border-amber-100 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900 ${className}`}>{children}</section>;
}
export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block text-xs font-semibold text-neutral-500">{label}{children}</label>;
}
export const Hint = ({ children }: { children: React.ReactNode }) => <p className="text-sm text-neutral-500">{children}</p>;
export const ErrorText = ({ children }: { children: React.ReactNode }) => <p role="alert" className="text-sm text-red-600 dark:text-red-400">{children}</p>;
