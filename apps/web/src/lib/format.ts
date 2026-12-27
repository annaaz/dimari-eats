const f = (min: number, max: number) => new Intl.NumberFormat('id-ID', { minimumFractionDigits: min, maximumFractionDigits: max });
export const rp = (n: number) => 'Rp' + f(0, 0).format(Math.round(n));
export const rp2 = (n: number) => 'Rp' + f(2, 2).format(n);
export const num1 = (n: number) => f(0, 1).format(n);
export const numQty = (n: number) => new Intl.NumberFormat('id-ID', { maximumFractionDigits: 6 }).format(n);
export const shortDate = (iso: string) => new Date(iso + 'T00:00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
