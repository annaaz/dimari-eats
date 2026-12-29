"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteProductAction, updateProductAction } from "@/app/actions";
import {
  filterProductsByCategory,
  defaultProductType,
  productCategories,
  productCategoryLabel,
  productTypeLabels,
  stockProductTypes,
  type ProductCategoryFilter,
} from "@/lib/products";
import type { Product, ProductCategory, ProductType } from "@/lib/types";
import { rp } from "@/lib/format";
import { Card, ErrorText, Field, inputCls } from "./ui";
import NumericInput from "./NumericInput";
import ProductImagePicker from "./ProductImagePicker";
import ProductForm from "./ProductForm";
import SalesIcon from "./SalesIcon";

function ProductCard({ product }: { product: Product }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(product.name);
  const [category, setCategory] = useState(product.category);
  const [productType, setProductType] = useState<ProductType>(
    product.productType,
  );
  const [imageDataUrl, setImageDataUrl] = useState(product.imageDataUrl);
  const [price, setPrice] = useState(String(product.price));
  const [cost, setCost] = useState(String(product.cost));
  const [portionPcs, setPortionPcs] = useState<
    "" | "1" | "3" | "4" | "6" | "8" | "10" | "16"
  >(product.category === 'add-ons'
    ? '1'
    : product.portionPcs
      ? (String(product.portionPcs) as "3" | "4" | "6" | "8" | "10" | "16")
      : "");
  const [active, setActive] = useState(product.active);
  const [savedName, setSavedName] = useState(product.name);
  const [savedCategory, setSavedCategory] = useState(product.category);
  const [savedProductType, setSavedProductType] = useState(product.productType);
  const [savedImageDataUrl, setSavedImageDataUrl] = useState(
    product.imageDataUrl,
  );
  const [savedPrice, setSavedPrice] = useState(String(product.price));
  const [savedCost, setSavedCost] = useState(String(product.cost));
  const [savedPortionPcs, setSavedPortionPcs] = useState(portionPcs);
  const [savedActive, setSavedActive] = useState(product.active);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, startTransition] = useTransition();
  const [deleting, startDeleting] = useTransition();
  const hasChanges =
    name !== savedName ||
    category !== savedCategory ||
    productType !== savedProductType ||
    imageDataUrl !== savedImageDataUrl ||
    price !== savedPrice ||
    cost !== savedCost ||
    portionPcs !== savedPortionPcs ||
    active !== savedActive;
  const cancelEditing = () => {
    setName(savedName);
    setCategory(savedCategory);
    setProductType(savedProductType);
    setImageDataUrl(savedImageDataUrl);
    setPrice(savedPrice);
    setCost(savedCost);
    setPortionPcs(savedPortionPcs);
    setActive(savedActive);
    setError("");
    setNotice("");
    setEditing(false);
  };

  const save = () =>
    startTransition(async () => {
      const result = await updateProductAction({
        productId: product.id,
        name: name.trim(),
        price: Number(price),
        cost: Number(cost),
        portionPcs: portionPcs ? Number(portionPcs) : undefined,
        category,
        productType,
        imageDataUrl: imageDataUrl ?? null,
        active,
      });
      if (result.ok) {
        setSavedName(name.trim());
        setSavedCategory(category);
        setSavedProductType(productType);
        setSavedImageDataUrl(imageDataUrl);
        setSavedPrice(price);
        setSavedCost(cost);
        setSavedPortionPcs(portionPcs);
        setSavedActive(active);
        setError("");
        setNotice("Perubahan produk tersimpan.");
        setEditing(false);
        router.refresh();
      } else {
        setNotice("");
        setError(result.error);
      }
    });
  const remove = () => {
    if (
      !window.confirm(
        `Hapus produk "${product.name}"? Produk yang sudah digunakan dalam penjualan tidak dapat dihapus.`,
      )
    )
      return;
    startDeleting(async () => {
      const result = await deleteProductAction(product.id);
      if (result.ok) {
        router.refresh();
      } else {
        setNotice("");
        setError(result.error);
      }
    });
  };
  const deleteButton = (
    <button
      type="button"
      className="border border-red-300 px-2 py-1 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
      disabled={pending || deleting}
      onClick={remove}
    >
      {deleting ? "Menghapus…" : "Hapus"}
    </button>
  );

  return (
    <article className="space-y-3 bg-white p-3 dark:bg-neutral-900">
      <div className="grid grid-cols-2 gap-3">
        {editing ? (
          <ProductImagePicker
            value={imageDataUrl}
            label="Foto produk"
            variant="large"
            onChange={(value) => {
              setImageDataUrl(value);
              setNotice("");
              setError("");
            }}
          />
        ) : (
          <div
            className="aspect-square overflow-hidden bg-white"
            style={{ width: "80%" }}
          >
            {imageDataUrl ? (
              <img
                src={imageDataUrl}
                alt={product.name}
                className="h-full w-full object-contain"
              />
            ) : (
              <div className="flex h-full items-center justify-center text-red-800">
                <SalesIcon name="product" className="h-16 w-16" />
              </div>
            )}
          </div>
        )}

        {editing ? (
          <div className="space-y-3">
            <Field label="Nama produk">
              <input
                className={inputCls}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </Field>
            <Field label="Kategori produk">
              <select
                className={inputCls}
                value={category}
                onChange={(event) => {
                  const selected = productCategories.find(
                    (item) => item.id === event.target.value,
                  );
                  if (!selected) return;
                  setCategory(selected.id);
                  if (selected.id === 'add-ons') {
                    setProductType('add-on');
                    setPortionPcs('1');
                  } else if (productType === 'add-on') {
                    setProductType(defaultProductType);
                    setPortionPcs('');
                  }
                }}
              >
                {productCategories.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </Field>
            {category === 'add-ons' ? (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-neutral-500">Jenis produk</p>
                <p className="text-sm font-semibold">Add-on · 1 item</p>
              </div>
            ) : (
              <>
                <Field label="Jenis dimsum">
                  <select
                    className={inputCls}
                    value={productType}
                    onChange={(event) => setProductType(event.target.value as ProductType)}
                  >
                    {stockProductTypes.map((type) => (
                      <option key={type.id} value={type.id}>{type.label}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Porsi (opsional)">
                  <select
                    className={inputCls}
                    value={portionPcs}
                    onChange={(event) => setPortionPcs(event.target.value as typeof portionPcs)}
                  >
                    <option value="">Porsi custom</option>
                    <option value="3">3 pcs</option>
                    <option value="4">4 pcs</option>
                    <option value="6">6 pcs</option>
                    <option value="8">8 pcs</option>
                    <option value="10">10 pcs</option>
                    <option value="16">16 pcs</option>
                  </select>
                </Field>
              </>
            )}
            <label className="flex items-center gap-2 text-sm font-semibold">
              <input
                type="checkbox"
                checked={active}
                onChange={(event) => setActive(event.target.checked)}
              />
              Produk aktif
            </label>
          </div>
        ) : (
          <div className="flex min-w-0 flex-col justify-center">
            <h3 className="break-words text-lg font-bold">{product.name}</h3>
            <p className="mt-1 text-xs text-neutral-500">
              {productCategoryLabel(category)} ·{" "}
              {category === 'add-ons' ? '1 item' : portionPcs ? `${portionPcs} pcs` : "Porsi custom"}
            </p>
            <p className="mt-1 text-xs text-neutral-500">
              {productTypeLabels[productType]}
            </p>
            <span
              className={`mt-3 w-fit border px-1.5 py-0.5 text-[10px] font-semibold ${active ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-neutral-200 bg-neutral-100 text-neutral-500"}`}
            >
              {active ? "Aktif" : "Non-aktif"}
            </span>
            <div className="mt-3 grid grid-cols-2 divide-x divide-neutral-300 border border-neutral-300 dark:divide-neutral-700 dark:border-neutral-700">
              <div className="p-2">
                <p className="text-[10px] text-neutral-500">Harga jual</p>
                <p className="mt-1 text-sm font-bold text-red-800">
                  {rp(product.price)}
                </p>
              </div>
              <div className="p-2">
                <p className="text-[10px] text-neutral-500">HPP</p>
                <p className="mt-1 text-sm font-bold">{rp(product.cost)}</p>
              </div>
            </div>
          </div>
        )}
      </div>

      {editing ? (
        <div className="grid grid-cols-2 gap-2">
          <Field label="Harga jual">
            <div className="flex items-center">
              <span className="mt-1 border border-r-0 border-neutral-300 bg-neutral-100 px-3 py-2 text-base font-semibold text-neutral-600 dark:border-neutral-700 dark:bg-neutral-800">
                Rp
              </span>
              <NumericInput
                className={`${inputCls} rounded-l-none`}
                allowDecimal={false}
                value={price}
                onValueChange={setPrice}
              />
            </div>
          </Field>
          <Field label="Biaya produksi">
            <div className="flex items-center">
              <span className="mt-1 border border-r-0 border-neutral-300 bg-neutral-100 px-3 py-2 text-base font-semibold text-neutral-600 dark:border-neutral-700 dark:bg-neutral-800">
                Rp
              </span>
              <NumericInput
                className={`${inputCls} rounded-l-none`}
                allowDecimal={false}
                value={cost}
                onValueChange={setCost}
              />
            </div>
          </Field>
        </div>
      ) : null}
      {error && <ErrorText>{error}</ErrorText>}
      {notice && (
        <p role="status" className="text-xs font-semibold text-emerald-700">
          {notice}
        </p>
      )}
      {editing ? (
        <>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              className="border border-neutral-300 px-3 py-2.5 text-sm font-semibold text-neutral-700 hover:bg-neutral-50 disabled:opacity-50"
              disabled={pending || deleting}
              onClick={cancelEditing}
            >
              Batal
            </button>
            <button
              type="button"
              className="bg-red-700 px-3 py-2.5 text-sm font-semibold text-white hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-50"
              disabled={
                !name.trim() || !price || !hasChanges || pending || deleting
              }
              onClick={save}
            >
              {pending ? "Menyimpan…" : "Simpan perubahan"}
            </button>
          </div>
          <div className="flex justify-end">{deleteButton}</div>
        </>
      ) : (
        <div className="flex justify-end gap-2">
          <button
            type="button"
            className="border border-red-700 px-2 py-1 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
            disabled={pending || deleting}
            onClick={() => setEditing(true)}
          >
            Edit
          </button>
          {deleteButton}
        </div>
      )}
    </article>
  );
}

export default function ProductCatalog({ products }: { products: Product[] }) {
  const [selectedCategory, setSelectedCategory] =
    useState<ProductCategoryFilter>("all");
  const [categoriesExpanded, setCategoriesExpanded] = useState(true);
  const [showAddForm, setShowAddForm] = useState(false);
  const [collapsedCategories, setCollapsedCategories] = useState<
    Set<ProductCategory>
  >(new Set());
  const filteredProducts = filterProductsByCategory(products, selectedCategory);
  const categoryCount = (category: ProductCategory) =>
    products.filter((product) => product.category === category).length;
  const toggleCategoryItems = (category: ProductCategory) => {
    setCollapsedCategories((current) => {
      const next = new Set(current);
      if (next.has(category)) next.delete(category);
      else next.add(category);
      return next;
    });
  };

  return (
    <>
      <Card className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-bold">Kategori produk</h2>
            <p className="text-sm text-neutral-500">
              Pilih kategori untuk menyaring daftar produk.
            </p>
          </div>
          <div className="flex shrink-0 gap-2">
            <button
              type="button"
              className="bg-red-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-800"
              onClick={() => setShowAddForm(true)}
            >
              Tambah produk
            </button>
            <button
              type="button"
              aria-expanded={categoriesExpanded}
              className="border border-neutral-300 px-2 py-1 text-xs font-semibold text-neutral-700 hover:bg-neutral-50"
              onClick={() => setCategoriesExpanded((expanded) => !expanded)}
            >
              {categoriesExpanded ? "Sembunyikan" : "Tampilkan"}
            </button>
          </div>
        </div>
        <div
          role="group"
          aria-label="Filter kategori produk"
          className={`flex flex-wrap gap-2 ${categoriesExpanded ? "" : "hidden"}`}
        >
          <button
            type="button"
            aria-pressed={selectedCategory === "all"}
            onClick={() => setSelectedCategory("all")}
            className={`border px-3 py-2 text-xs font-semibold ${selectedCategory === "all" ? "border-red-700 bg-red-700 text-white" : "border-neutral-300 bg-white text-neutral-700 hover:bg-amber-50"}`}
          >
            Semua <span className="ml-1 opacity-75">{products.length}</span>
          </button>
          {productCategories.map((category) => {
            const active = selectedCategory === category.id;
            return (
              <button
                key={category.id}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedCategory(category.id)}
                className={`border px-3 py-2 text-xs font-semibold ${active ? "border-red-700 bg-red-700 text-white" : "border-neutral-300 bg-white text-neutral-700 hover:bg-amber-50"}`}
              >
                {category.label}{" "}
                <span className="ml-1 opacity-75">
                  {categoryCount(category.id)}
                </span>
              </button>
            );
          })}
        </div>
      </Card>

      <section aria-label="Daftar produk" className="space-y-5">
        {filteredProducts.length ? (
          productCategories
            .filter(
              (category) =>
                selectedCategory === "all" || category.id === selectedCategory,
            )
            .map((category) => {
              const categoryProducts = filteredProducts.filter(
                (product) => product.category === category.id,
              );
              if (!categoryProducts.length) return null;
              const itemsCollapsed = collapsedCategories.has(category.id);
              return (
                <div key={category.id} className="space-y-3">
                  <div className="flex items-center justify-between gap-3 rounded-lg bg-neutral-50 px-4 py-3 dark:bg-neutral-800">
                    <div>
                      <h2 className="font-bold">{category.label}</h2>
                      <p className="text-xs text-neutral-500">
                        {categoryProducts.length} produk
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-expanded={!itemsCollapsed}
                      aria-controls={`category-products-${category.id}`}
                      className="border border-neutral-300 bg-white px-2 py-1 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-900"
                      onClick={() => toggleCategoryItems(category.id)}
                    >
                      {itemsCollapsed ? "Tampilkan item" : "Sembunyikan item"}
                    </button>
                  </div>
                  <div
                    id={`category-products-${category.id}`}
                    aria-hidden={itemsCollapsed}
                    inert={itemsCollapsed}
                    className={`grid grid-cols-1 gap-3 overflow-hidden divide-y divide-neutral-300 transition-[grid-template-rows,opacity] duration-300 ease-in-out sm:grid-cols-1 ${itemsCollapsed ? "grid-rows-[0fr] opacity-0" : "grid-rows-[1fr] opacity-100"}`}
                  >
                    <div className="min-h-0">
                      {categoryProducts.map((product) => (
                        <ProductCard key={product.id} product={product} />
                      ))}
                    </div>
                  </div>
                </div>
              );
            })
        ) : (
          <Card className="py-8 text-center text-sm text-neutral-500">
            {products.length
              ? "Belum ada produk di kategori ini."
              : "Belum ada produk. Tambahkan produk pertama."}
          </Card>
        )}
      </section>

      {showAddForm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-product-title"
        >
          <div className="max-h-[calc(100vh-2rem)] w-full max-w-lg overflow-y-auto">
            <div className="mb-2 flex justify-end">
              <button
                type="button"
                className="border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-700 hover:bg-neutral-50"
                onClick={() => setShowAddForm(false)}
              >
                Tutup
              </button>
            </div>
            <ProductForm onSuccess={() => setShowAddForm(false)} />
          </div>
        </div>
      )}
    </>
  );
}
