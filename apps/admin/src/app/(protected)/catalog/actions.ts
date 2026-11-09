'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

import { apiFetch } from '@/lib/api-client';
import { requireSession } from '@/lib/session';

function text(formData: FormData, name: string): string {
  return String(formData.get(name) ?? '').trim();
}

function optionalText(formData: FormData, name: string): string | null {
  const value = text(formData, name);
  return value.length > 0 ? value : null;
}

function optionalNumber(formData: FormData, name: string): number | null {
  const raw = text(formData, name).replace(',', '.');
  if (!raw) return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

function optionalInt(formData: FormData, name: string): number | null {
  const value = optionalNumber(formData, name);
  return value === null ? null : Math.trunc(value);
}

function checked(formData: FormData, name: string): boolean {
  return formData.get(name) === 'on';
}

async function errorCode(res: Response): Promise<string> {
  if (res.status === 422) return 'validation';
  if (res.status === 403) return 'forbidden';
  if (res.status === 404) return 'not_found';
  const body = (await res.json().catch(() => null)) as { code?: string } | null;
  if (body?.code) return body.code;
  if (res.status === 409) return 'conflict';
  if (res.status === 400) return 'bad_request';
  return `http_${res.status}`;
}

function goto(path: string, params: Record<string, string | undefined>): never {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value) search.set(key, value);
  }
  const query = search.toString();
  redirect(query ? `${path}?${query}` : path);
}

async function done(res: Response, path: string, ok: string): Promise<never> {
  revalidatePath('/catalog', 'layout');
  goto(path, res.ok ? { ok } : { error: await errorCode(res) });
}

function brandPath(brandId: string): string {
  return `/catalog/${encodeURIComponent(brandId)}`;
}

function modelPath(brandId: string, modelId: string): string {
  return `${brandPath(brandId)}/${encodeURIComponent(modelId)}`;
}

function generationPath(brandId: string, modelId: string, generationId: string): string {
  return `${modelPath(brandId, modelId)}/generations/${encodeURIComponent(generationId)}`;
}

// ---- Brands ----

export async function createBrand(formData: FormData): Promise<void> {
  await requireSession();
  const slug = text(formData, 'slug');
  const name = text(formData, 'name');
  if (!slug || !name) goto('/catalog', { error: 'required' });
  const logoUrl = optionalText(formData, 'logoUrl');
  const sortOrder = optionalInt(formData, 'sortOrder');

  const res = await apiFetch('/admin/catalog/brands', {
    method: 'POST',
    json: {
      slug,
      name,
      ...(logoUrl ? { logoUrl } : {}),
      popular: checked(formData, 'popular'),
      ...(sortOrder !== null ? { sortOrder } : {}),
    },
  });
  await done(res, '/catalog', 'brand_created');
}

export async function updateBrand(formData: FormData): Promise<void> {
  await requireSession();
  const id = text(formData, 'id');
  const slug = text(formData, 'slug');
  const name = text(formData, 'name');
  if (!id) goto('/catalog', { error: 'bad_request' });
  if (!slug || !name) goto('/catalog', { error: 'required' });

  const res = await apiFetch(`/admin/catalog/brands/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    json: {
      slug,
      name,
      logoUrl: optionalText(formData, 'logoUrl'),
      popular: checked(formData, 'popular'),
      sortOrder: optionalInt(formData, 'sortOrder') ?? 0,
    },
  });
  await done(res, '/catalog', 'brand_updated');
}

export async function deleteBrand(formData: FormData): Promise<void> {
  await requireSession();
  const id = text(formData, 'id');
  if (!id) goto('/catalog', { error: 'bad_request' });

  const res = await apiFetch(`/admin/catalog/brands/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  await done(res, '/catalog', 'brand_deleted');
}

// ---- Models ----

export async function createModel(formData: FormData): Promise<void> {
  await requireSession();
  const brandId = text(formData, 'brandId');
  if (!brandId) goto('/catalog', { error: 'bad_request' });
  const slug = text(formData, 'slug');
  const name = text(formData, 'name');
  const bodyTypes = formData.getAll('bodyTypes').map((value) => String(value));
  if (!slug || !name || bodyTypes.length === 0) goto(brandPath(brandId), { error: 'required' });

  const res = await apiFetch('/admin/catalog/models', {
    method: 'POST',
    json: { brandId, slug, name, bodyTypes },
  });
  await done(res, brandPath(brandId), 'model_created');
}

export async function updateModel(formData: FormData): Promise<void> {
  await requireSession();
  const id = text(formData, 'id');
  const brandId = text(formData, 'brandId');
  const slug = text(formData, 'slug');
  const name = text(formData, 'name');
  const bodyTypes = formData.getAll('bodyTypes').map((value) => String(value));
  if (!id || !brandId) goto('/catalog', { error: 'bad_request' });
  if (!slug || !name || bodyTypes.length === 0) goto(brandPath(brandId), { error: 'required' });

  const res = await apiFetch(`/admin/catalog/models/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    json: { slug, name, bodyTypes },
  });
  await done(res, brandPath(brandId), 'model_updated');
}

export async function deleteModel(formData: FormData): Promise<void> {
  await requireSession();
  const id = text(formData, 'id');
  const brandId = text(formData, 'brandId');
  if (!id || !brandId) goto('/catalog', { error: 'bad_request' });

  const res = await apiFetch(`/admin/catalog/models/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  await done(res, brandPath(brandId), 'model_deleted');
}

// ---- Generations ----

export async function createGeneration(formData: FormData): Promise<void> {
  await requireSession();
  const brandId = text(formData, 'brandId');
  const modelId = text(formData, 'modelId');
  if (!brandId || !modelId) goto('/catalog', { error: 'bad_request' });
  const name = text(formData, 'name');
  const yearStart = optionalInt(formData, 'yearStart');
  const yearEnd = optionalInt(formData, 'yearEnd');
  if (!name) goto(modelPath(brandId, modelId), { error: 'required' });
  if (yearStart === null) goto(modelPath(brandId, modelId), { error: 'invalid_year' });
  if (yearEnd !== null && yearEnd < yearStart) {
    goto(modelPath(brandId, modelId), { error: 'invalid_year_range' });
  }

  const res = await apiFetch('/admin/catalog/generations', {
    method: 'POST',
    json: { modelId, name, yearStart, yearEnd, imageUrl: optionalText(formData, 'imageUrl') },
  });
  await done(res, modelPath(brandId, modelId), 'generation_created');
}

export async function updateGeneration(formData: FormData): Promise<void> {
  await requireSession();
  const id = text(formData, 'id');
  const brandId = text(formData, 'brandId');
  const modelId = text(formData, 'modelId');
  if (!id || !brandId || !modelId) goto('/catalog', { error: 'bad_request' });
  const name = text(formData, 'name');
  const yearStart = optionalInt(formData, 'yearStart');
  const yearEnd = optionalInt(formData, 'yearEnd');
  if (!name) goto(modelPath(brandId, modelId), { error: 'required' });
  if (yearStart === null) goto(modelPath(brandId, modelId), { error: 'invalid_year' });
  if (yearEnd !== null && yearEnd < yearStart) {
    goto(modelPath(brandId, modelId), { error: 'invalid_year_range' });
  }

  const res = await apiFetch(`/admin/catalog/generations/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    json: { name, yearStart, yearEnd, imageUrl: optionalText(formData, 'imageUrl') },
  });
  await done(res, modelPath(brandId, modelId), 'generation_updated');
}

export async function deleteGeneration(formData: FormData): Promise<void> {
  await requireSession();
  const id = text(formData, 'id');
  const brandId = text(formData, 'brandId');
  const modelId = text(formData, 'modelId');
  if (!id || !brandId || !modelId) goto('/catalog', { error: 'bad_request' });

  const res = await apiFetch(`/admin/catalog/generations/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  await done(res, modelPath(brandId, modelId), 'generation_deleted');
}

// ---- Trims ----

export async function createTrim(formData: FormData): Promise<void> {
  await requireSession();
  const brandId = text(formData, 'brandId');
  const modelId = text(formData, 'modelId');
  const generationId = text(formData, 'generationId');
  if (!brandId || !modelId || !generationId) goto('/catalog', { error: 'bad_request' });
  const target = generationPath(brandId, modelId, generationId);
  const name = text(formData, 'name');
  const fuelType = text(formData, 'fuelType');
  const transmission = text(formData, 'transmission');
  const drive = text(formData, 'drive');
  if (!name || !fuelType || !transmission || !drive) goto(target, { error: 'required' });

  const res = await apiFetch('/admin/catalog/trims', {
    method: 'POST',
    json: {
      generationId,
      name,
      enginePower: optionalInt(formData, 'enginePower'),
      engineVolume: optionalNumber(formData, 'engineVolume'),
      fuelType,
      transmission,
      drive,
    },
  });
  await done(res, target, 'trim_created');
}

export async function updateTrim(formData: FormData): Promise<void> {
  await requireSession();
  const id = text(formData, 'id');
  const brandId = text(formData, 'brandId');
  const modelId = text(formData, 'modelId');
  const generationId = text(formData, 'generationId');
  if (!id || !brandId || !modelId || !generationId) goto('/catalog', { error: 'bad_request' });
  const target = generationPath(brandId, modelId, generationId);
  const name = text(formData, 'name');
  const fuelType = text(formData, 'fuelType');
  const transmission = text(formData, 'transmission');
  const drive = text(formData, 'drive');
  if (!name || !fuelType || !transmission || !drive) goto(target, { error: 'required' });

  const res = await apiFetch(`/admin/catalog/trims/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    json: {
      name,
      enginePower: optionalInt(formData, 'enginePower'),
      engineVolume: optionalNumber(formData, 'engineVolume'),
      fuelType,
      transmission,
      drive,
    },
  });
  await done(res, target, 'trim_updated');
}

export async function deleteTrim(formData: FormData): Promise<void> {
  await requireSession();
  const id = text(formData, 'id');
  const brandId = text(formData, 'brandId');
  const modelId = text(formData, 'modelId');
  const generationId = text(formData, 'generationId');
  if (!id || !brandId || !modelId || !generationId) goto('/catalog', { error: 'bad_request' });

  const res = await apiFetch(`/admin/catalog/trims/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  await done(res, generationPath(brandId, modelId, generationId), 'trim_deleted');
}
