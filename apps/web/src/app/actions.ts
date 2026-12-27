'use server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { mutate } from '@/lib/db';
import { getSession } from '@/lib/auth';
import { addItem, completeBatchDraft, deleteBatch, deleteBatchDraft, recordBatchDraftPrint, recordPurchase, saveBatch, saveBatchDraft, updateBatch, updateItem, UserError } from '@/lib/services';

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
