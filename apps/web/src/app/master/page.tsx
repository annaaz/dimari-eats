import { pricePerUnit, type Kind, type Unit } from '@dimari/domain';
import { load } from '@/lib/db';
import AddItemForm from '@/components/AddItemForm';
import MasterSort, { type MasterSortMode } from '@/components/MasterSort';
import IngredientListItem from '@/components/IngredientListItem';
import { Card, Hint } from '@/components/ui';
import { num1, rp, shortDate } from '@/lib/format';
import { isVolatileIngredient } from '@/lib/volatile-ingredients';

export const dynamic = 'force-dynamic';
const du = (k: Kind): Unit => (k === 'liquid' ? 'L' : k === 'count' ? 'pcs' : 'kg');
const sortModes: MasterSortMode[] = ['name-asc', 'name-desc', 'price-asc', 'price-desc', 'increase-desc'];
type IngredientIconName = 'grain' | 'vegetable' | 'carrot' | 'garlic' | 'butter' | 'egg' | 'liquid' | 'seasoning' | 'dumpling';
const ingredientIcons: Record<string, IngredientIconName> = {
  Tapioka: 'grain',
  'Labu Siam': 'vegetable',
  Wortel: 'carrot',
  'Bawang Putih': 'garlic',
  Margarin: 'butter',
  'Putih Telur': 'egg',
  'Daun Bawang': 'vegetable',
  'Saus Tiram': 'liquid',
  'Kecap Asin': 'liquid',
  'Minyak Wijen': 'liquid',
  Garam: 'seasoning',
  Gula: 'seasoning',
  Totole: 'seasoning',
  Knor: 'seasoning',
  Atom: 'seasoning',
  Lada: 'seasoning',
  'Kulit Dimsum': 'dumpling',
};

function IngredientIcon({ name, kind }: { name: string; kind: Kind }) {
  const icon = ingredientIcons[name] ?? (kind === 'liquid' ? 'liquid' : kind === 'count' ? 'dumpling' : 'grain');
  return (
    <span role="img" aria-label={`${name} icon`} className="flex h-12 w-12 shrink-0 items-center justify-center bg-amber-50 text-red-800">
      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        {icon === 'grain' && <><path d="M12 21V5" /><path d="M12 14c-4 0-6-2-7-6 4 0 7 2 7 6Zm0-4c4 0 6-2 7-6-4 0-7 2-7 6Z" /></>}
        {icon === 'vegetable' && <><path d="M12 21c-5-3-7-7-5-12 5 0 9 3 10 8" /><path d="M12 20c0-6 3-10 8-12 1 5-1 9-6 12M12 21V11" /></>}
        {icon === 'carrot' && <><path d="m6 7 12 3-9 10L6 7Z" /><path d="M6 7 4 4m3 3 1-4m-1 4 4-2m-2 7 3 1m-5 2 3 1" /></>}
        {icon === 'garlic' && <><path d="M12 4c1 2 5 3 5 7 0 5-2 9-5 9s-5-4-5-9c0-4 4-5 5-7Z" /><path d="M12 4v16m-5-9 5 4 5-4" /></>}
        {icon === 'butter' && <><path d="m4 10 13-4 3 3v8l-13 3-3-3v-7Z" /><path d="m4 10 13 3 3-4m-13 7 13-3M8 13v7" /></>}
        {icon === 'egg' && <><path d="M12 3c-4 0-7 7-7 12a7 7 0 0 0 14 0c0-5-3-12-7-12Z" /></>}
        {icon === 'liquid' && <><path d="M9 3h6m-5 0v5l-4 3v9h12v-9l-4-3V3m-7 9h10m-9 4h8" /></>}
        {icon === 'seasoning' && <><path d="M8 4h8v3H8zM6 7h12v14H6z" /><path d="M9 11v1m3-1v1m3-1v1m-6 3h6" /></>}
        {icon === 'dumpling' && <><path d="M4 13c1-5 5-8 8-8s7 3 8 8l-3 6H7l-3-6Z" /><path d="m4 13 4 2 4-2 4 2 4-2m-8-8v8m-4-6 4 6m4-6-4 6" /></>}
      </svg>
    </span>
  );
}

export default async function MasterPage({ searchParams }: { searchParams: Promise<{ sort?: string | string[] }> }) {
  const params = await searchParams;
  const requestedSort = Array.isArray(params.sort) ? params.sort[0] : params.sort;
  const sort = sortModes.find((mode) => mode === requestedSort) ?? 'price-desc';
  const db = await load();
  const sortedItems = [...db.items].sort((a, b) => {
    const nameOrder = a.name.localeCompare(b.name, 'id');
    if (sort === 'name-desc') return -nameOrder;
    if (sort === 'price-asc' || sort === 'price-desc') {
      const aPrice = a.pricePerBase > 0 ? pricePerUnit(a.pricePerBase, du(a.kind)) : null;
      const bPrice = b.pricePerBase > 0 ? pricePerUnit(b.pricePerBase, du(b.kind)) : null;
      if (aPrice === null || bPrice === null) return aPrice === bPrice ? nameOrder : aPrice === null ? 1 : -1;
      const priceOrder = sort === 'price-asc' ? aPrice - bPrice : bPrice - aPrice;
      return priceOrder || nameOrder;
    }
    if (sort === 'increase-desc') {
      const change = (item: typeof a) => item.basePrice > 0 && item.pricePerBase > 0
        ? item.pricePerBase / item.basePrice - 1
        : Number.NEGATIVE_INFINITY;
      return change(b) - change(a) || nameOrder;
    }
    return nameOrder;
  });
  const purchases = [...db.purchases]
    .sort((a, b) => b.date.localeCompare(a.date));
  const volatileItems = sortedItems.filter((item) => isVolatileIngredient(item.name));
  const stableItems = sortedItems.filter((item) => !isVolatileIngredient(item.name));
  const name = (id: string) => db.items.find((i) => i.id === id)?.name ?? id;
  const lastPurchaseDate = new Map<string, string>();
  for (const purchase of db.purchases) {
    const lastDate = lastPurchaseDate.get(purchase.itemId);
    if (!lastDate || purchase.date > lastDate) lastPurchaseDate.set(purchase.itemId, purchase.date);
  }
  return (
    <>
      <Card>
        <h2 className="mb-1 font-bold">Master bahan</h2>
        <Hint>Harga saat ini dibanding acuan awal. Ikon merah berarti naik, hijau turun, dan amber stabil (perubahan maksimal 0,5%). Status tidak mengikuti filter tanggal.</Hint>
        <div className="mt-3 max-w-sm">
          <MasterSort value={sort} />
        </div>
        {volatileItems.length > 0 && (
          <section className="mt-3">
            <div className="mb-1 flex items-center gap-2 border-y border-amber-300 bg-amber-50 px-3 py-2 dark:border-amber-700 dark:bg-amber-950/40">
              <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-amber-500" />
              <div>
                <h3 className="text-xs font-black uppercase tracking-wide text-amber-900 dark:text-amber-300">Harga mudah berubah</h3>
                <p className="text-[10px] text-amber-800 dark:text-amber-400">Periksa harga ini secara rutin sebelum menyimpan racikan.</p>
              </div>
            </div>
            <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
              {volatileItems.map((i) => {
                const changePct = i.basePrice > 0 && i.pricePerBase > 0 ? (i.pricePerBase / i.basePrice - 1) * 100 : null;
                const pricedOn = i.pricedOn ?? lastPurchaseDate.get(i.id);
                return (
                  <IngredientListItem
                    key={i.id}
                    item={i}
                    pricedOn={pricedOn}
                    changePct={changePct}
                    leading={<IngredientIcon name={i.name} kind={i.kind} />}
                  />
                );
              })}
            </ul>
          </section>
        )}
        {stableItems.length > 0 && (
          <section className="mt-3">
            {volatileItems.length > 0 && (
              <div className="mb-1 border-y border-neutral-200 px-3 py-2 dark:border-neutral-800">
                <h3 className="text-xs font-black uppercase tracking-wide text-neutral-500">Bahan lainnya</h3>
              </div>
            )}
            <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
              {stableItems.map((i) => {
                const changePct = i.basePrice > 0 && i.pricePerBase > 0 ? (i.pricePerBase / i.basePrice - 1) * 100 : null;
                const pricedOn = i.pricedOn ?? lastPurchaseDate.get(i.id);
                return (
                  <IngredientListItem
                    key={i.id}
                    item={i}
                    pricedOn={pricedOn}
                    changePct={changePct}
                    leading={<IngredientIcon name={i.name} kind={i.kind} />}
                  />
                );
              })}
            </ul>
          </section>
        )}
      </Card>
      <AddItemForm />
      {db.purchases.length > 0 && (
        <Card>
          <h2 className="mb-1 font-bold">Riwayat belanja</h2>
          <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
            {purchases.slice(0, 8).map((p) => {
              const it = db.items.find((i) => i.id === p.itemId);
              const u = it ? du(it.kind) : 'kg';
              return (
                <li key={p.id} className="flex items-center justify-between py-3">
                  <div><div className="font-semibold">{name(p.itemId)}</div><Hint>{shortDate(p.date)} · bayar {rp(p.totalPaid)}, dapat {num1(p.qtyEntered)} {p.unitEntered}</Hint></div>
                  <div className="font-bold">{rp(pricePerUnit(p.pricePerBase, u))}/{u}</div>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </>
  );
}
