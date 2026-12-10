'use client';

import { useRef, useState } from 'react';
import { ApiError, appApi, type Order } from '@/lib/api';
import { useTranslation } from '@/hooks/useTranslation';
import { haptic } from '@/hooks/useTelegram';
import { Button } from '@/components/ui/Button';

const ACCEPT = 'image/jpeg,image/png,image/webp,image/heic,image/heif,application/pdf';
const MAX_BYTES = 10 * 1024 * 1024;

interface ReceiptUploadProps {
  orderId: number;
  onUploaded: (order: Order) => void;
}

/** To'lov chekini tanlash va yuklash (rasm yoki PDF, 10 MB gacha). */
export function ReceiptUpload({ orderId, onUploaded }: ReceiptUploadProps) {
  const { t, errorText } = useTranslation();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setError(null);
    if (file.size > MAX_BYTES) {
      setError(errorText('FILE_TOO_LARGE'));
      return;
    }
    setUploading(true);
    try {
      const order = await appApi.uploadReceipt(orderId, file);
      haptic('success');
      onUploaded(order);
    } catch (err) {
      haptic('error');
      setError(errorText(err instanceof ApiError ? err.code : null));
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT}
        className="hidden"
        onChange={(event) => void handleFile(event.target.files?.[0])}
      />
      <Button block loading={uploading} onClick={() => inputRef.current?.click()}>
        {uploading ? t('receipt.uploading') : `📎 ${t('receipt.upload')}`}
      </Button>
      <p className="text-center text-[11px] text-muted">{t('receipt.hint')}</p>
      {error && (
        <p role="alert" className="rounded-2xl bg-danger-soft px-4 py-3 text-center text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
