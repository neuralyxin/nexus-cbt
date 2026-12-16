import { idbByAttempt, idbDelete, idbGet, idbPut } from "./idb";

// Handwritten-answer photos: downsized on the device, kept in IndexedDB, and uploaded whenever the
// network allows. Upload ids are chosen here, so a retry after a lost response can't create duplicates.

export interface StoredPhoto {
  id: string;
  attemptId: string;
  questionId: string;
  blob: Blob;
  uploaded: boolean;
}

const MAX_EDGE = 1600;
const MAX_BYTES = 1_400_000;

export const newPhotoId = () => `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;

async function toBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
}

/** Shrinks a camera photo to a size that uploads quickly on patchy 4G. Returns null if it can't be made small enough. */
export async function downsize(file: File): Promise<Blob | null> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    for (const q of [0.8, 0.65, 0.5]) {
      const blob = await toBlob(canvas, q);
      if (blob && blob.size <= MAX_BYTES) return blob;
    }
    return null;
  } catch {
    return file.size <= MAX_BYTES && ["image/jpeg", "image/png", "image/webp"].includes(file.type) ? file : null;
  }
}

export async function savePhoto(photo: StoredPhoto): Promise<void> {
  await idbPut("photos", photo);
}

export async function loadPhoto(id: string): Promise<StoredPhoto | undefined> {
  return idbGet<StoredPhoto>("photos", id);
}

export async function removePhoto(attemptId: string, id: string): Promise<void> {
  await idbDelete("photos", id);
  try {
    await fetch(`/api/attempts/${attemptId}/uploads?u=${encodeURIComponent(id)}`, { method: "DELETE" });
  } catch {
    // the page stays on the server until the attempt is cleaned up; the student no longer sees it
  }
}

/** Uploads every photo not yet confirmed. Safe to call repeatedly. Returns true when nothing is left pending. */
export async function syncPhotos(attemptId: string): Promise<boolean> {
  const all = (await idbByAttempt<StoredPhoto>(attemptId)) ?? [];
  let clean = true;
  for (const p of all.filter((x) => !x.uploaded)) {
    try {
      const res = await fetch(`/api/attempts/${attemptId}/uploads`, {
        method: "POST",
        headers: { "content-type": p.blob.type || "image/jpeg", "x-question-id": p.questionId, "x-upload-id": p.id },
        body: p.blob,
      });
      if (res.ok) await idbPut("photos", { ...p, uploaded: true });
      else clean = false;
    } catch {
      clean = false;
    }
  }
  return clean;
}
