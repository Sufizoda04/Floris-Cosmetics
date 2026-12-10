/**
 * [Yangi fayl] Rasmni yuklashdan oldin brauzerda siqish.
 * Sabab: backend Vercel'da ishlaydi va bitta so'rov 4.5 MB dan oshmasligi kerak.
 * Telefon kamerasidagi 5-10 MB'lik surat 1600 px va JPEG 82% sifatda odatda 300-800 KB bo'ladi.
 */

export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

const COMPRESSIBLE = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('image-decode-failed'));
    };
    image.src = url;
  });
}

/**
 * Rasmni eng uzun tomoni `maxSize` px bo'lguncha kichraytiradi va JPEG qiladi.
 * Siqib bo'lmasa (masalan brauzer HEIC'ni o'qiy olmasa yoki PDF bo'lsa) asl fayl qaytadi.
 */
export async function compressImage(file: File, { maxSize = 1600, quality = 0.82 } = {}): Promise<File> {
  if (!COMPRESSIBLE.includes(file.type)) return file;
  try {
    const image = await loadImage(file);
    const scale = Math.min(1, maxSize / Math.max(image.naturalWidth, image.naturalHeight));
    const width = Math.round(image.naturalWidth * scale);
    const height = Math.round(image.naturalHeight * scale);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) return file;
    context.fillStyle = '#ffffff'; // shaffof PNG qora bo'lib qolmasin
    context.fillRect(0, 0, width, height);
    context.drawImage(image, 0, 0, width, height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
    if (!blob || (blob.size >= file.size && file.type !== 'image/heic' && file.type !== 'image/heif')) return file;
    const name = file.name.replace(/\.[^.]+$/, '') + '.jpg';
    return new File([blob], name, { type: 'image/jpeg', lastModified: Date.now() });
  } catch {
    return file;
  }
}
