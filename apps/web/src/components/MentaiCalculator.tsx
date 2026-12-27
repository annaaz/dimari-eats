'use client';
import { useState, useTransition } from 'react';
import { parseDecimal } from '@dimari/domain';
import { saveMentaiRecipeAction } from '@/app/actions';
import NumericInput from './NumericInput';
import { Card, ErrorText, Field, Hint, inputCls } from './ui';
import { calculateMentai, type MentaiIngredient, type MentaiRecipe } from '@/lib/mentai';
import type { FinalHppConfig } from '@/lib/final-mentai';
import { numQty, rp, rp2 } from '@/lib/format';
import FinalHppSettings from './FinalHppSettings';

type IngredientForm = Omit<MentaiIngredient, 'recipeQty' | 'packageQty' | 'packagePrice'> & {
  recipeQty: string;
  packageQty: string;
  packagePrice: string;
};
type PortionForm = { id: string; pcs: string; sauceGrams: string };
type ToppingForm = { id: string; name: string; pricePerPc: string };
type RecipeForm = {
  yieldGrams: string;
  ingredients: IngredientForm[];
  portions: PortionForm[];
  toppings: ToppingForm[];
};

const toForm = (recipe: MentaiRecipe): RecipeForm => ({
  yieldGrams: String(recipe.yieldGrams),
  ingredients: recipe.ingredients.map((ingredient) => ({
    ...ingredient,
    recipeQty: String(ingredient.recipeQty),
    packageQty: String(ingredient.packageQty),
    packagePrice: String(ingredient.packagePrice),
  })),
  portions: recipe.portions.map((portion) => ({
    ...portion,
    pcs: String(portion.pcs),
    sauceGrams: String(portion.sauceGrams),
  })),
  toppings: recipe.toppings.map((topping) => ({
    ...topping,
    pricePerPc: String(topping.pricePerPc),
  })),
});
const numberValue = (value: string) => {
  const parsed = parseDecimal(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

export default function MentaiCalculator({
  initialRecipe,
  initialFinalHppConfig,
}: {
  initialRecipe: MentaiRecipe;
  initialFinalHppConfig: FinalHppConfig;
}) {
  const [form, setForm] = useState(() => toForm(initialRecipe));
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [pending, startTransition] = useTransition();

  const recipe: MentaiRecipe = {
    yieldGrams: numberValue(form.yieldGrams),
    ingredients: form.ingredients.map((ingredient) => ({
      ...ingredient,
      recipeQty: numberValue(ingredient.recipeQty),
      packageQty: numberValue(ingredient.packageQty),
      packagePrice: numberValue(ingredient.packagePrice),
    })),
    portions: form.portions.map((portion) => ({
      ...portion,
      pcs: numberValue(portion.pcs),
      sauceGrams: numberValue(portion.sauceGrams),
    })),
    toppings: form.toppings.map((topping) => ({
      ...topping,
      pricePerPc: numberValue(topping.pricePerPc),
    })),
  };
  const calculation = calculateMentai(recipe);

  const edit = (update: (current: RecipeForm) => RecipeForm) => {
    setForm(update);
    setNotice('');
    setError('');
  };
  const updateIngredient = (id: string, field: 'recipeQty' | 'packageQty' | 'packagePrice', value: string) =>
    edit((current) => ({
      ...current,
      ingredients: current.ingredients.map((ingredient) =>
        ingredient.id === id ? { ...ingredient, [field]: value } : ingredient,
      ),
    }));
  const save = () => {
    if (recipe.yieldGrams <= 0) {
      setError('Hasil saus jadi harus lebih dari 0 gram.');
      return;
    }
    if (recipe.ingredients.some((ingredient) => ingredient.packageQty <= 0)) {
      setError('Ukuran setiap kemasan harus lebih dari 0.');
      return;
    }
    if (recipe.portions.some((portion) => !Number.isInteger(portion.pcs) || portion.pcs <= 0)) {
      setError('Jumlah pcs setiap porsi harus bilangan bulat lebih dari 0.');
      return;
    }

    startTransition(async () => {
      const result = await saveMentaiRecipeAction({
        yieldGrams: recipe.yieldGrams,
        ingredients: recipe.ingredients.map(({ id, recipeQty, packageQty, packagePrice }) => ({
          id,
          recipeQty,
          packageQty,
          packagePrice,
        })),
        portions: recipe.portions,
        toppings: recipe.toppings.map(({ id, pricePerPc }) => ({ id, pricePerPc })),
      });
      if (result.ok) setNotice('Perubahan tersimpan dan dapat dilihat semua pengguna.');
      else setError(result.error);
    });
  };

  return (
    <>
      <Card className="space-y-4">
        <div className="flex items-start gap-3">
          <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center bg-amber-100 text-red-800">
            <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 13h16l-2 7H6l-2-7Z" fill="currentColor" fillOpacity=".08" />
              <path d="M3 13h18M7 10c-1-2 1-3 0-5m5 5c-1-2 1-3 0-5m5 5c-1-2 1-3 0-5M8 17h8" />
            </svg>
          </span>
          <div>
            <h2 className="font-bold">Saus Mentai</h2>
            <Hint>Ubah resep dan harga kemasan untuk melihat biaya saus dan HPP setiap porsi.</Hint>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Hasil saus jadi (gr)">
            <NumericInput className={inputCls} value={form.yieldGrams} onValueChange={(value) => edit((current) => ({ ...current, yieldGrams: value }))} />
          </Field>
          <div className="flex flex-col justify-end text-xs text-neutral-500">
            <span>HPP saus per gram</span>
            <b className="py-2 text-sm text-neutral-800 dark:text-neutral-200">{rp2(calculation.costPerGram)}/gr</b>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="border border-red-100 bg-red-50 p-3">
            <p className="text-xs text-red-800">Total biaya satu racikan</p>
            <p className="mt-1 text-xl font-bold text-red-900">{rp(calculation.totalCost)}</p>
          </div>
          <div className="border border-amber-200 bg-amber-50 p-3">
            <p className="text-xs text-amber-900">Hasil saus</p>
            <p className="mt-1 text-xl font-bold text-amber-950">{numQty(recipe.yieldGrams)} gr</p>
          </div>
        </div>
        <p className="text-xs text-neutral-500">
          Biaya bahan dihitung dari takaran resep ÷ isi kemasan × harga kemasan. HPP per porsi memakai berat saus yang digunakan.
        </p>
      </Card>

      <Card className="space-y-3">
        <div>
          <h2 className="font-bold">Bahan dan biaya resep</h2>
          <Hint>Harga kemasan dan takaran dapat diubah; perubahan akan dibagikan ke semua pengguna setelah disimpan.</Hint>
        </div>
        {calculation.lines.map((line, index) => {
          const ingredient = form.ingredients[index];
          return (
            <section key={line.id} className="border border-neutral-200 bg-white p-3 dark:border-neutral-800 dark:bg-neutral-900">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-semibold">{line.name}</h3>
                  <p className="mt-0.5 text-xs text-neutral-500">Biaya untuk resep ini</p>
                </div>
                <b className="shrink-0 text-red-800 dark:text-red-300">{rp(line.cost)}</b>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                <Field label={`Takaran resep (${line.unit})`}>
                  <NumericInput className={inputCls} value={ingredient.recipeQty} onValueChange={(value) => updateIngredient(line.id, 'recipeQty', value)} />
                </Field>
                <Field label={`Isi kemasan (${line.unit})`}>
                  <NumericInput className={inputCls} value={ingredient.packageQty} onValueChange={(value) => updateIngredient(line.id, 'packageQty', value)} />
                </Field>
                <div className="col-span-2 sm:col-span-1">
                  <Field label="Harga kemasan (Rp)">
                    <NumericInput className={inputCls} allowDecimal={false} value={ingredient.packagePrice} onValueChange={(value) => updateIngredient(line.id, 'packagePrice', value)} />
                  </Field>
                </div>
              </div>
              <p className="mt-2 text-right text-xs text-neutral-500">
                {numQty(line.recipeQty)} {line.unit} dari {numQty(line.packageQty)} {line.unit} · {rp(line.packagePrice)} per kemasan
              </p>
            </section>
          );
        })}
      </Card>

      <Card className="space-y-3">
        <div>
          <h2 className="font-bold">Harga topping</h2>
          <Hint>Harga topping dihitung per pcs dan dapat dipilih sebagai tambahan pada setiap porsi.</Hint>
        </div>
        {form.toppings.map((topping) => (
          <div key={topping.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b border-neutral-100 py-2 last:border-0 dark:border-neutral-800">
            <p className="text-sm font-medium">{topping.name}</p>
            <div className="w-36">
              <Field label="Harga / pcs (Rp)">
                <NumericInput
                  className={`${inputCls} text-right`}
                  allowDecimal={false}
                  value={topping.pricePerPc}
                  onValueChange={(value) => edit((current) => ({
                    ...current,
                    toppings: current.toppings.map((item) => item.id === topping.id ? { ...item, pricePerPc: value } : item),
                  }))}
                />
              </Field>
            </div>
          </div>
        ))}
      </Card>

      <Card className="space-y-3">
        <div>
          <h2 className="font-bold">Simpan resep dan harga</h2>
          <Hint>Simpan untuk membagikan perubahan resep, takaran porsi, dan harga topping ke semua pengguna.</Hint>
        </div>
        {error && <ErrorText>{error}</ErrorText>}
        {notice && <p role="status" className="border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
        <button type="button" className="w-full bg-red-700 px-4 py-3 font-semibold text-white hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-50" disabled={pending} onClick={save}>
          {pending ? 'Menyimpan…' : 'Simpan resep dan harga'}
        </button>
      </Card>

      <FinalHppSettings initialConfig={initialFinalHppConfig} />
    </>
  );
}
