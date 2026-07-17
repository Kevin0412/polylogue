/**
 * Resize an image file so its base64 encoding stays within model context limits.
 * Returns the base64 payload (without the data:…;base64, prefix) and updated metadata.
 */

export interface ResizedImage {
  content: string;
  mimeType: string;
  byteSize: number;
}

const MAX_PX = 2048;
const JPEG_QUALITY = 0.75;

export function resizeImage(file: File): Promise<ResizedImage> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const { naturalWidth: w, naturalHeight: h } = img;
      const scale = Math.min(1, MAX_PX / Math.max(w, h));
      const dw = Math.round(w * scale);
      const dh = Math.round(h * scale);
      const canvas = document.createElement('canvas');
      canvas.width = dw;
      canvas.height = dh;
      const ctx = canvas.getContext('2d');
      if (!ctx) { reject(new Error('Canvas 不可用')); return; }
      ctx.drawImage(img, 0, 0, dw, dh);
      // Always output JPEG — much smaller than PNG for screenshots.
      const mimeType = 'image/jpeg';
      const dataUrl = canvas.toDataURL(mimeType, JPEG_QUALITY);
      const base64 = dataUrl.split(',', 2)[1] ?? '';
      const byteSize = Math.round((base64.length * 3) / 4);
      resolve({ content: base64, mimeType, byteSize });
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('图片加载失败')); };
    img.src = url;
  });
}
