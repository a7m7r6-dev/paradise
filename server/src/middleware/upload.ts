import multer from 'multer';

export const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // 4 MB
export const MAX_RECEIPT_BYTES = 5 * 1024 * 1024; // 5 MB

export const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_IMAGE_BYTES,
    files: 8,
  },
});

export const receiptUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_RECEIPT_BYTES,
    files: 1,
  },
});
