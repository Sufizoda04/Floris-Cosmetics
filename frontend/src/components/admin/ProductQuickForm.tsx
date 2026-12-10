'use client';

/**
 * Mahsulotni tez qo'shish/tahrirlash (telefonda ham qulay):
 * rasmlar, nom va tavsif UZ | RU | EN tablarda, "Avto-tarjima", brend, kategoriya,
 * ₩ narx, og'irlik, qoldiq, narx rejimi (avto/qo'lda), katalogda ko'rinish.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ApiError,
  adminApi,
  type AdminCategory,
  type AdminFeatures,
  type AdminProduct,
  type AdminProductInput,
  type Language,
  type LocalizedText,
} from '@/lib/api';
import { adminError, adminText, cn, pickLocalized } from '@/lib/utils';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input, Textarea } from '@/components/ui/Input';
import { MAX_UPLOAD_BYTES, compressImage } from '@/lib/image';

const TABS: Language[] = ['uz', 'ru', 'en'];
const MAX_IMAGES = 8;
// Asl fayl katta bo'lishi mumkin: yuklashdan oldin siqiladi (natija 4 MB dan oshmasligi kerak)
const MAX_ORIGINAL_BYTES = 30 * 1024 * 1024;

type NumberField = 'price_krw' | 'weight_g' | 'stock' | 'manual_price_uzs';
type FieldErrors = Partial<Record<'name' | 'brand' | NumberField, string>>;

interface ProductQuickFormProps {
  open: boolean;
  product: AdminProduct | null;
  categories: AdminCategory[];
  brands: string[];
  features: AdminFeatures;
  onClose: () => void;
  /** Saqlangandan yoki rasm o'zgargandan keyin (closeForm: saqlash tugmasi bosilganda true) */
  onSaved: (product: AdminProduct, options: { closeForm: boolean; warning?: string }) => void;
  onCategoryCreated: (category: AdminCategory) => void;
}

interface FormState {
  name: Record<Language, string>;
  description: Record<Language, string>;
  brand: string;
  category_id: number | null;
  price_krw: string;
  weight_g: string;
  stock: string;
  price_mode: 'auto' | 'manual';
  manual_price_uzs: string;
  is_active: boolean;
}

const toTexts = (text: LocalizedText | undefined): Record<Language, string> => ({ uz: text?.uz ?? '', ru: text?.ru ?? '', en: text?.en ?? '' });

function initialState(product: AdminProduct | null): FormState {
  return {
    name: toTexts(product?.name),
    description: toTexts(product?.description),
    brand: product?.brand ?? '',
    category_id: product?.category_id ?? null,
    price_krw: product ? String(product.price_krw) : '',
    weight_g: product ? String(product.weight_g) : '',
    stock: product ? String(product.stock) : '1',
    price_mode: product?.price_mode ?? 'auto',
    manual_price_uzs: product?.manual_price_uzs != null ? String(product.manual_price_uzs) : '',
    is_active: product?.is_active ?? true,
  };
}

const parseInteger = (value: string): number | null => (/^\d{1,10}$/.test(value.trim()) ? Number(value.trim()) : null);

export function ProductQuickForm({ open, product, categories, brands, features, onClose, onSaved, onCategoryCreated }: ProductQuickFormProps) {
  const [form, setForm] = useState<FormState>(() => initialState(product));
  const [tab, setTab] = useState<Language>('uz');
  const [images, setImages] = useState(product?.images ?? []);
  const [newFiles, setNewFiles] = useState<File[]>([]);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);
  const [busy, setBusy] = useState<'save' | 'translate' | 'image' | 'category' | null>(null);
  const [newCategory, setNewCategory] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  // Forma har ochilganda tanlangan mahsulot bilan to'ldiriladi
  useEffect(() => {
    if (!open) return;
    setForm(initialState(product));
    setImages(product?.images ?? []);
    setNewFiles([]);
    setErrors({});
    setMessage(null);
    setTab('uz');
    setNewCategory(null);
  }, [open, product]);

  const previews = useMemo(() => newFiles.map((file) => ({ file, url: URL.createObjectURL(file) })), [newFiles]);
  useEffect(() => () => previews.forEach((preview) => URL.revokeObjectURL(preview.url)), [previews]);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((previous) => ({ ...previous, [key]: value }));
    setErrors((previous) => ({ ...previous, [key]: undefined }));
  };
  const setText = (field: 'name' | 'description', value: string) => {
    setForm((previous) => ({ ...previous, [field]: { ...previous[field], [tab]: value } }));
    if (field === 'name') setErrors((previous) => ({ ...previous, name: undefined }));
  };

  function pickFiles(files: FileList | null) {
    if (!files) return;
    const accepted = [...files].filter((file) => file.type.startsWith('image/') && file.size <= MAX_ORIGINAL_BYTES);
    if (accepted.length < files.length) setMessage({ tone: 'error', text: adminError('INVALID_FILE_TYPE') });
    setNewFiles((previous) => [...previous, ...accepted].slice(0, MAX_IMAGES - images.length));
    if (fileInput.current) fileInput.current.value = '';
  }

  async function imageAction(action: () => Promise<AdminProduct>) {
    setBusy('image');
    setMessage(null);
    try {
      const updated = await action();
      setImages(updated.images);
      onSaved(updated, { closeForm: false });
    } catch (err) {
      setMessage({ tone: 'error', text: adminError(err instanceof ApiError ? err.code : null) });
    } finally {
      setBusy(null);
    }
  }

  async function translate() {
    setBusy('translate');
    setMessage(null);
    try {
      const result = await adminApi.translate(form.name.uz.trim(), form.description.uz.trim());
      setForm((previous) => ({
        ...previous,
        name: { ...previous.name, ru: result.name.ru, en: result.name.en },
        description: { ...previous.description, ru: result.description.ru, en: result.description.en },
      }));
      setTab('ru');
      setMessage({ tone: 'success', text: adminText('productForm.translated') });
    } catch (err) {
      setMessage({ tone: 'error', text: adminError(err instanceof ApiError ? err.code : null) });
    } finally {
      setBusy(null);
    }
  }

  async function addCategory() {
    const name = (newCategory ?? '').trim();
    if (!name) return;
    setBusy('category');
    try {
      const category = await adminApi.createCategory({ uz: name });
      onCategoryCreated(category);
      set('category_id', category.id);
      setNewCategory(null);
    } catch (err) {
      setMessage({ tone: 'error', text: adminError(err instanceof ApiError ? err.code : null) });
    } finally {
      setBusy(null);
    }
  }

  function buildInput(): AdminProductInput | null {
    const next: FieldErrors = {};
    if (!form.name.uz.trim()) next.name = adminText('productForm.errorName');
    if (!form.brand.trim()) next.brand = adminText('productForm.errorBrand');
    const numbers = { price_krw: parseInteger(form.price_krw), weight_g: parseInteger(form.weight_g), stock: parseInteger(form.stock) };
    for (const [key, value] of Object.entries(numbers)) {
      if (value === null) next[key as NumberField] = adminText('productForm.errorNumber');
    }
    const manual = parseInteger(form.manual_price_uzs);
    if (form.price_mode === 'manual' && manual === null) next.manual_price_uzs = adminText('productForm.errorManual');
    setErrors(next);
    if (Object.keys(next).length > 0) {
      if (next.name) setTab('uz');
      return null;
    }
    const texts = (value: Record<Language, string>) => Object.fromEntries(TABS.map((lang) => [lang, value[lang].trim()]).filter(([, text]) => text)) as LocalizedText;
    return {
      name: texts(form.name),
      description: texts(form.description),
      brand: form.brand.trim(),
      category_id: form.category_id,
      price_krw: numbers.price_krw!,
      weight_g: numbers.weight_g!,
      stock: numbers.stock!,
      price_mode: form.price_mode,
      manual_price_uzs: form.price_mode === 'manual' ? manual : product?.manual_price_uzs ?? null,
      is_active: form.is_active,
    };
  }

  async function save() {
    const input = buildInput();
    if (!input) return;
    setBusy('save');
    setMessage(null);
    try {
      let saved = product ? await adminApi.updateProduct(product.id, input) : await adminApi.createProduct(input);
      let warning: string | undefined;
      if (newFiles.length > 0) {
        try {
          // Har bir rasm alohida so'rovda (Vercel'da bitta so'rov 4.5 MB gacha)
          for (const original of newFiles) {
            const file = await compressImage(original);
            if (file.size > MAX_UPLOAD_BYTES) throw new ApiError('FILE_TOO_LARGE', 'File too large', 413);
            saved = await adminApi.uploadImages(saved.id, [file]);
          }
        } catch (err) {
          warning = adminText('productForm.photosFailed', { reason: adminError(err instanceof ApiError ? err.code : null) });
        }
      }
      onSaved(saved, { closeForm: true, warning });
    } catch (err) {
      setMessage({ tone: 'error', text: adminError(err instanceof ApiError ? err.code : null) });
    } finally {
      setBusy(null);
    }
  }

  const totalImages = images.length + newFiles.length;
  const tabLabel = (lang: Language) => {
    const filled = form.name[lang].trim() !== '';
    return `${lang.toUpperCase()}${filled ? '' : ' ·'}`;
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={adminText(product ? 'productForm.titleEdit' : 'productForm.titleNew')}
      closeLabel={adminText('common.close')}
      fullScreenOnMobile
      size="lg"
      footer={
        <div className="flex items-center justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            {adminText('common.cancel')}
          </Button>
          <Button loading={busy === 'save'} disabled={busy !== null && busy !== 'save'} onClick={() => void save()}>
            {adminText('common.save')}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-5">
        {/* ----------------------------- Rasmlar ----------------------------- */}
        <section className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold">{adminText('productForm.photos')}</h3>
          {!features.uploads && <p className="rounded-2xl bg-warn-soft px-3 py-2 text-xs text-warn">{adminText('productForm.uploadsDisabled')}</p>}
          <div className="flex flex-wrap gap-2">
            {images.map((image, index) => (
              <div key={image.id} className="relative h-24 w-24 overflow-hidden rounded-2xl bg-rose-soft">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={image.url} alt="" className="h-full w-full object-cover" />
                {index === 0 ? (
                  <span className="absolute left-1 top-1 rounded-full bg-rose px-2 py-0.5 text-[10px] font-semibold text-on-rose">{adminText('productForm.mainPhoto')}</span>
                ) : (
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => product && void imageAction(() => adminApi.makeMainImage(product.id, image.id))}
                    className="absolute left-1 top-1 rounded-full bg-surface/90 px-2 py-0.5 text-[10px] font-semibold text-ink"
                  >
                    {adminText('productForm.makeMain')}
                  </button>
                )}
                <button
                  type="button"
                  aria-label={adminText('productForm.removePhoto')}
                  disabled={busy !== null}
                  onClick={() => product && void imageAction(() => adminApi.deleteImage(product.id, image.id))}
                  className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-surface/90 text-xs"
                >
                  ✕
                </button>
              </div>
            ))}
            {previews.map((preview, index) => (
              <div key={preview.url} className="relative h-24 w-24 overflow-hidden rounded-2xl bg-rose-soft opacity-90">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={preview.url} alt="" className="h-full w-full object-cover" />
                <button
                  type="button"
                  aria-label={adminText('productForm.removePhoto')}
                  onClick={() => setNewFiles((previous) => previous.filter((_, i) => i !== index))}
                  className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-surface/90 text-xs"
                >
                  ✕
                </button>
              </div>
            ))}
            {features.uploads && totalImages < MAX_IMAGES && (
              <button
                type="button"
                onClick={() => fileInput.current?.click()}
                className="flex h-24 w-24 flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-line text-xs font-medium text-muted hover:border-rose hover:text-rose"
              >
                <span className="text-2xl" aria-hidden>
                  +
                </span>
                {adminText('productForm.addPhoto')}
              </button>
            )}
          </div>
          <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden" onChange={(event) => pickFiles(event.target.files)} />
        </section>

        {/* -------------------------- Nom va tavsif -------------------------- */}
        <section className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div role="tablist" className="flex rounded-full bg-rose-soft p-0.5">
              {TABS.map((lang) => (
                <button
                  key={lang}
                  type="button"
                  role="tab"
                  aria-selected={tab === lang}
                  onClick={() => setTab(lang)}
                  className={cn('h-8 rounded-full px-4 text-xs font-semibold', tab === lang ? 'bg-surface text-ink shadow-sm' : 'text-muted')}
                >
                  {tabLabel(lang)}
                </button>
              ))}
            </div>
            <Button
              size="sm"
              variant="secondary"
              loading={busy === 'translate'}
              disabled={!features.translate || !form.name.uz.trim() || (busy !== null && busy !== 'translate')}
              title={features.translate ? adminText('productForm.translateHint') : adminText('productForm.translateDisabled')}
              onClick={() => void translate()}
            >
              {busy === 'translate' ? adminText('productForm.translating') : adminText('productForm.translate')}
            </Button>
          </div>
          {!features.translate && <p className="text-[11px] text-muted">{adminText('productForm.translateDisabled')}</p>}
          <Input
            label={`${adminText('productForm.name')} (${tab.toUpperCase()})`}
            value={form.name[tab]}
            onChange={(event) => setText('name', event.target.value)}
            placeholder={tab === 'uz' ? undefined : pickLocalized(form.name, 'uz')}
            error={tab === 'uz' ? errors.name : undefined}
            maxLength={200}
          />
          <Textarea
            label={`${adminText('productForm.description')} (${tab.toUpperCase()})`}
            value={form.description[tab]}
            onChange={(event) => setText('description', event.target.value)}
            rows={4}
            maxLength={5000}
          />
        </section>

        {/* ------------------------- Brend, kategoriya ------------------------- */}
        <section className="grid gap-3 sm:grid-cols-2">
          <Input
            label={adminText('productForm.brand')}
            value={form.brand}
            onChange={(event) => set('brand', event.target.value)}
            list="admin-brands"
            error={errors.brand}
            maxLength={120}
          />
          <datalist id="admin-brands">
            {brands.map((brand) => (
              <option key={brand} value={brand} />
            ))}
          </datalist>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="product-category" className="px-1 text-xs font-medium text-muted">
              {adminText('productForm.category')}
            </label>
            {newCategory === null ? (
              <select
                id="product-category"
                value={form.category_id ?? ''}
                onChange={(event) => {
                  if (event.target.value === '__new') setNewCategory('');
                  else set('category_id', event.target.value ? Number(event.target.value) : null);
                }}
                className="h-12 rounded-2xl border border-line bg-surface px-4 text-[15px] outline-none focus:border-rose"
              >
                <option value="">{adminText('productForm.noCategory')}</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {pickLocalized(category.name, 'uz')}
                  </option>
                ))}
                <option value="__new">{adminText('productForm.newCategory')}</option>
              </select>
            ) : (
              <div className="flex gap-2">
                <input
                  id="product-category"
                  autoFocus
                  value={newCategory}
                  onChange={(event) => setNewCategory(event.target.value)}
                  placeholder={adminText('productForm.newCategoryPlaceholder')}
                  className="h-12 min-w-0 flex-1 rounded-2xl border border-line bg-surface px-4 text-[15px] outline-none focus:border-rose"
                />
                <Button className="h-12" loading={busy === 'category'} disabled={!newCategory.trim()} onClick={() => void addCategory()}>
                  {adminText('productForm.addCategory')}
                </Button>
                <Button className="h-12" variant="ghost" onClick={() => setNewCategory(null)} aria-label={adminText('common.cancel')}>
                  ✕
                </Button>
              </div>
            )}
          </div>
        </section>

        {/* ---------------------- Narx, og'irlik, qoldiq ---------------------- */}
        <section className="grid grid-cols-3 gap-3">
          {(
            [
              ['price_krw', 'productForm.priceKrw'],
              ['weight_g', 'productForm.weight'],
              ['stock', 'productForm.stock'],
            ] as const
          ).map(([field, label]) => (
            <Input
              key={field}
              label={adminText(label)}
              value={form[field]}
              onChange={(event) => set(field, event.target.value.replace(/\D/g, ''))}
              inputMode="numeric"
              error={errors[field]}
            />
          ))}
        </section>

        <section className="flex flex-col gap-2">
          <span className="px-1 text-xs font-medium text-muted">{adminText('productForm.priceMode')}</span>
          <div className="flex rounded-full bg-rose-soft p-0.5 self-start">
            {(['auto', 'manual'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => set('price_mode', mode)}
                className={cn('h-9 rounded-full px-4 text-xs font-semibold', form.price_mode === mode ? 'bg-surface text-ink shadow-sm' : 'text-muted')}
              >
                {adminText(mode === 'auto' ? 'productForm.modeAuto' : 'productForm.modeManual')}
              </button>
            ))}
          </div>
          {form.price_mode === 'auto' ? (
            <p className="px-1 text-xs text-muted">{adminText('productForm.autoHint')}</p>
          ) : (
            <Input
              label={adminText('productForm.manualPrice')}
              value={form.manual_price_uzs}
              onChange={(event) => set('manual_price_uzs', event.target.value.replace(/\D/g, ''))}
              inputMode="numeric"
              error={errors.manual_price_uzs}
            />
          )}
        </section>

        <label className="flex items-center gap-3 text-sm">
          <input type="checkbox" checked={form.is_active} onChange={(event) => set('is_active', event.target.checked)} className="h-5 w-5 accent-[var(--app-rose)]" />
          {adminText('productForm.active')}
        </label>

        {message && (
          <p role={message.tone === 'error' ? 'alert' : 'status'} className={cn('rounded-2xl px-4 py-3 text-sm', message.tone === 'error' ? 'bg-danger-soft text-danger' : 'bg-success-soft text-success')}>
            {message.text}
          </p>
        )}
      </div>
    </Modal>
  );
}
