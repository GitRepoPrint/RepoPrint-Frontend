export const MAX_NAME_LENGTH= 60;

const PHOTO_SIZE= 256;
const PHOTO_QUALITY= 0.9;

export function photoUrl(version: string | null | undefined): string | null {
  return version ? `/api/backend/me/avatar?v=${encodeURIComponent(version)}` : null;
}

export function validateName(raw: string): string | null {
  const name= raw.trim();
  if (!name) return "Enter a name.";
  if (name.length > MAX_NAME_LENGTH) return `Use ${MAX_NAME_LENGTH} characters or fewer.`;
  return null;
}

export function centerSquare(width: number, height: number) {
  const side= Math.min(width, height);
  return { side, x: (width - side) / 2, y: (height - side) / 2 };
}

export async function toProfilePhoto(file: Blob): Promise<Blob | null> {
  const bitmap= await createImageBitmap(file).catch(() => null);
  if (!bitmap) return null;
  const canvas= document.createElement("canvas");
  canvas.width= PHOTO_SIZE;
  canvas.height= PHOTO_SIZE;
  const context= canvas.getContext("2d");
  if (!context) return null;
  const { side, x, y }= centerSquare(bitmap.width, bitmap.height);
  context.fillStyle= "#ffffff";
  context.fillRect(0, 0, PHOTO_SIZE, PHOTO_SIZE);
  context.imageSmoothingQuality= "high";
  context.drawImage(bitmap, x, y, side, side, 0, 0, PHOTO_SIZE, PHOTO_SIZE);
  bitmap.close();
  return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", PHOTO_QUALITY));
}
