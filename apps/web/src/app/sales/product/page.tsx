import { load } from '@/lib/db';
import { Hint } from '@/components/ui';
import ProductCatalog from '@/components/ProductCatalog';
import SalesIcon from '@/components/SalesIcon';

export const dynamic = 'force-dynamic';

export default async function ProductPage() {
  const db = await load();
  const allProducts = db.products;

  return (
    <>
      <div className="flex items-center gap-3">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center bg-amber-100 text-red-800">
          <SalesIcon name="product" className="h-7 w-7" />
        </span>
        <div>
          <h1 className="text-xl font-bold">Produk</h1>
          <Hint>Kelola menu, harga jual, dan biaya produksi.</Hint>
        </div>
      </div>

      <ProductCatalog products={allProducts} />
    </>
  );
}
