'use server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { mutate, saveFinalHppConfig, saveMentaiRecipe } from '@/lib/db';
import { getSession } from '@/lib/auth';
import { addItem, completeBatchDraft, deleteBatch, deleteBatchDraft, recordBatchDraftPrint, recordPurchase, saveBatch, saveBatchDraft, updateBatch, updateItem, UserError } from '@/lib/services';
import { defaultMentaiRecipe } from '@/lib/mentai';
import { defaultFinalHppConfig } from '@/lib/final-mentai';

const pos = (m = 'Harus lebih dari 0') => z.number({ message: 'Isi angka yang valid' }).positive(m);
const purchaseSchema = z.object({ itemId: z.string().min(1), totalPaid: pos(), qtyReceived: pos(), unit: z.enum(['gr', 'ons', 'kg', 'ml', 'L', 'pcs']) });
const itemSchema = z.object({ name: z.string().trim().min(1, 'Isi nama bahan').max(60), kind: z.enum(['weight', 'liquid', 'count']), gramsPerKgChicken: z.number().min(0).default(0) });
const itemUpdateSchema = z.object({ itemId: z.string().min(1), name: z.string().trim().min(1, 'Isi nama bahan').max(60), gramsPerKgChicken: z.number().min(0) });
const batchSchema = z.object({
  supplierId: z.string().min(1), totalCost: pos(), rawG: pos(), usableG: pos(), usedG: pos(),
  pcs: pos().int('Pcs harus bilangan bulat'), qty: z.record(z.string(), z.number().min(0)),
});
const batchDraftSchema = batchSchema.omit({ pcs: true }).extend({
  madeOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Tanggal produksi tidak valid').optional(),
});
const printRunSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Tanggal cetak tidak valid'),
  pcs: pos().int('Pcs harus bilangan bulat'),
});
const draftPrintSchema = z.object({ draftId: z.string().uuid(), printRun: printRunSchema });
const completeDraftSchema = z.object({
  draftId: z.string().uuid(),
  madeOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Tanggal produksi tidak valid').optional(),
  finalPrint: printRunSchema.optional(),
});
const batchIdSchema = z.string().min(1).max(32);
const batchUpdateSchema = z.object({
  batchId: batchIdSchema,
  madeOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Tanggal produksi tidak valid'),
  supplierId: z.string().min(1),
  totalCost: pos(),
  rawG: pos(),
  usableG: pos(),
  usedG: pos(),
  pcs: pos().int('Pcs harus bilangan bulat'),
  qty: z.record(z.string(), z.number().min(0)),
  printRuns: z.array(printRunSchema).optional(),
});
const draftIdSchema = z.string().uuid();
const mentaiRecipeSchema = z.object({
  yieldGrams: z.number({ message: 'Hasil saus harus berupa angka' }).finite().positive('Hasil saus harus lebih dari 0'),
  ingredients: z.array(z.object({
    id: z.string().min(1).max(60),
    recipeQty: z.number({ message: 'Takaran harus berupa angka' }).finite().min(0, 'Takaran tidak boleh negatif'),
    packageQty: z.number({ message: 'Ukuran kemasan harus berupa angka' }).finite().positive('Ukuran kemasan harus lebih dari 0'),
    packagePrice: z.number({ message: 'Harga kemasan harus berupa angka' }).finite().min(0, 'Harga kemasan tidak boleh negatif'),
  })).length(defaultMentaiRecipe.ingredients.length),
  portions: z.array(z.object({
    id: z.string().min(1).max(60),
    pcs: z.number({ message: 'Jumlah pcs harus berupa angka' }).int('Jumlah pcs harus bilangan bulat').positive('Jumlah pcs harus lebih dari 0'),
    sauceGrams: z.number({ message: 'Takaran saus harus berupa angka' }).finite().min(0, 'Takaran saus tidak boleh negatif'),
  })).length(defaultMentaiRecipe.portions.length),
  toppings: z.array(z.object({
    id: z.string().min(1).max(60),
    pricePerPc: z.number({ message: 'Harga topping harus berupa angka' }).finite().min(0, 'Harga topping tidak boleh negatif'),
  })).length(defaultMentaiRecipe.toppings.length),
});
const finalHppConfigSchema = z.object({
  productionPcs: pos('Jumlah produksi harus lebih dari 0').int('Jumlah produksi harus bilangan bulat'),
  overheadTotal: z.number({ message: 'Total biaya operasional harus berupa angka' }).finite().min(0, 'Biaya operasional tidak boleh negatif'),
  packaging: z.array(z.object({
    pcs: pos('Jumlah pcs kemasan harus lebih dari 0').int(),
    name: z.string().trim().min(1, 'Isi nama kemasan').max(60),
    price: z.number({ message: 'Harga kemasan harus berupa angka' }).finite().min(0, 'Harga kemasan tidak boleh negatif'),
  })).length(defaultFinalHppConfig.packaging.length),
  extras: z.array(z.object({
    id: z.string().min(1).max(60),
    name: z.string().trim().min(1, 'Isi nama komponen').max(60),
    unitPrice: z.number({ message: 'Harga komponen harus berupa angka' }).finite().min(0, 'Harga komponen tidak boleh negatif'),
    unitsPerPortion: z.number({ message: 'Jumlah komponen harus berupa angka' }).finite().min(0, 'Jumlah komponen tidak boleh negatif'),
  })).length(defaultFinalHppConfig.extras.length),
});
const requireSession = async () => {
  if (!(await getSession())) throw new UserError('Sesi login berakhir. Silakan masuk kembali.');
};
const fail = (e: unknown) => ({
  ok: false as const,
  error: e instanceof UserError ? e.message : e instanceof z.ZodError ? (e.issues[0]?.message ?? 'Input tidak valid') : e instanceof Error ? e.message : 'Terjadi kesalahan',
});

export async function recordPurchaseAction(raw: unknown) {
  try {
    await requireSession();
    const i = purchaseSchema.parse(raw);
    const p = await mutate((db) => recordPurchase(db, i));
    revalidatePath('/master');
    return { ok: true as const, pricePerBase: p.pricePerBase };
  } catch (e) { return fail(e); }
}
export async function saveMentaiRecipeAction(raw: unknown) {
  try {
    await requireSession();
    const recipe = mentaiRecipeSchema.parse(raw);
    const matchesIds = (actual: string[], expected: string[]) =>
      new Set(actual).size === expected.length && actual.length === expected.length && expected.every((id) => actual.includes(id));
    if (
      !matchesIds(recipe.ingredients.map((ingredient) => ingredient.id), defaultMentaiRecipe.ingredients.map((ingredient) => ingredient.id)) ||
      !matchesIds(recipe.portions.map((portion) => portion.id), defaultMentaiRecipe.portions.map((portion) => portion.id)) ||
      !matchesIds(recipe.toppings.map((topping) => topping.id), defaultMentaiRecipe.toppings.map((topping) => topping.id))
    ) {
      throw new UserError('Komposisi Saus Mentai tidak sesuai.');
    }
    await saveMentaiRecipe(recipe);
    revalidatePath('/mentai');
    return { ok: true as const };
  } catch (e) { return fail(e); }
}
export async function saveFinalHppConfigAction(raw: unknown) {
  try {
    await requireSession();
    const config = finalHppConfigSchema.parse(raw);
    await saveFinalHppConfig(config);
    revalidatePath('/hpp-final');
    revalidatePath('/mentai');
    return { ok: true as const };
  } catch (e) { return fail(e); }
}
export async function addItemAction(raw: unknown) {
  try {
    await requireSession();
    const i = itemSchema.parse(raw);
    await mutate((db) => addItem(db, i));
    revalidatePath('/master');
    return { ok: true as const };
  } catch (e) { return fail(e); }
}
export async function updateItemAction(raw: unknown) {
  try {
    await requireSession();
    const i = itemUpdateSchema.parse(raw);
    await mutate((db) => updateItem(db, i));
    revalidatePath('/master');
    revalidatePath('/batch/new');
    revalidatePath('/');
    return { ok: true as const };
  } catch (e) { return fail(e); }
}
export async function saveBatchAction(raw: unknown) {
  try {
    await requireSession();
    const i = batchSchema.parse(raw);
    const b = await mutate((db) => saveBatch(db, i));
    revalidatePath('/history'); revalidatePath('/batch/new');
    return { ok: true as const, code: b.code, hppIsian: b.isianCost / b.pcs, hppInclSkin: (b.isianCost + b.skinCost) / b.pcs, totalCost: b.isianCost + b.skinCost };
  } catch (e) { return fail(e); }
}
export async function saveBatchDraftAction(raw: unknown) {
  try {
    await requireSession();
    const i = batchDraftSchema.parse(raw);
    const draft = await mutate((db) => saveBatchDraft(db, i));
    revalidatePath('/batch/new');
    revalidatePath('/');
    return { ok: true as const, draft };
  } catch (e) { return fail(e); }
}
export async function completeBatchDraftAction(raw: unknown) {
  try {
    await requireSession();
    const i = completeDraftSchema.parse(raw);
    const batch = await mutate((db) => completeBatchDraft(db, i));
    revalidatePath('/batch/new');
    revalidatePath('/history');
    revalidatePath('/');
    return { ok: true as const, code: batch.code, madeOn: batch.madeOn, hppIsian: batch.isianCost / batch.pcs, hppInclSkin: (batch.isianCost + batch.skinCost) / batch.pcs, totalCost: batch.isianCost + batch.skinCost };
  } catch (e) { return fail(e); }
}
export async function recordBatchDraftPrintAction(raw: unknown) {
  try {
    await requireSession();
    const i = draftPrintSchema.parse(raw);
    const draft = await mutate((db) => recordBatchDraftPrint(db, i));
    revalidatePath('/batch/new');
    revalidatePath('/');
    return { ok: true as const, draft };
  } catch (e) { return fail(e); }
}
export async function deleteBatchAction(raw: unknown) {
  try {
    await requireSession();
    const batchId = batchIdSchema.parse(raw);
    await mutate((db) => deleteBatch(db, batchId));
    revalidatePath('/history');
    revalidatePath('/batch/new');
    revalidatePath('/');
    return { ok: true as const };
  } catch (e) { return fail(e); }
}
export async function updateBatchAction(raw: unknown) {
  try {
    await requireSession();
    const i = batchUpdateSchema.parse(raw);
    await mutate((db) => updateBatch(db, i));
    revalidatePath('/history');
    revalidatePath('/batch/new');
    revalidatePath('/');
    return { ok: true as const };
  } catch (e) { return fail(e); }
}
export async function deleteBatchDraftAction(raw: unknown) {
  try {
    await requireSession();
    const draftId = draftIdSchema.parse(raw);
    await mutate((db) => deleteBatchDraft(db, draftId));
    revalidatePath('/batch/new');
    revalidatePath('/');
    return { ok: true as const };
  } catch (e) { return fail(e); }
}
