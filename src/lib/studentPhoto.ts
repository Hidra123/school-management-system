/**
 * Student photo rules (shared by the browser and the API).
 * The photo is stored in students.photo_data as a small JPEG data URL.
 * The browser shrinks the picture first (see StudentPhotoModal); the API
 * checks it again here so the database never receives something huge.
 */

/** Longest side of the saved picture, in pixels. */
export const STUDENT_PHOTO_MAX_PX = 300;

/** JPEG quality used when the browser shrinks the picture (0 to 1). */
export const STUDENT_PHOTO_JPEG_QUALITY = 0.82;

/** Maximum length of the data URL text (about 150 KB of picture data). */
export const STUDENT_PHOTO_MAX_CHARS = 200_000;

const PREFIX = "data:image/jpeg;base64,";
const BASE64_BODY = /^[A-Za-z0-9+/]+={0,2}$/;

export type StudentPhotoCheck =
  | { ok: true; value: string }
  | { ok: false; error: string };

/**
 * Checks a photo value sent by the browser.
 * An empty string is allowed and means "no photo" (used to remove a photo).
 */
export function cleanStudentPhoto(input: unknown): StudentPhotoCheck {
  if (typeof input !== "string") {
    return { ok: false, error: "Photo data is missing." };
  }
  if (input === "") return { ok: true, value: "" };

  if (input.length > STUDENT_PHOTO_MAX_CHARS) {
    return { ok: false, error: "The photo is too large. Please choose a smaller picture." };
  }
  if (!input.startsWith(PREFIX)) {
    return { ok: false, error: "The photo must be a JPEG image." };
  }
  const body = input.slice(PREFIX.length);
  if (body.length < 100 || !BASE64_BODY.test(body)) {
    return { ok: false, error: "The photo data is not valid." };
  }
  return { ok: true, value: input };
}
