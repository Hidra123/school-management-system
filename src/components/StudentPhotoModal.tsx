"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { Avatar, Modal, btnDanger, btnGhost, btnPrimary } from "@/components/ui";
import { putJSON } from "@/lib/utils";
import { STUDENT_PHOTO_JPEG_QUALITY, STUDENT_PHOTO_MAX_CHARS, STUDENT_PHOTO_MAX_PX } from "@/lib/studentPhoto";

export type PhotoStudent = { id: number; name: string; hasPhoto: boolean };

const MAX_FILE_BYTES = 15 * 1024 * 1024;

/** Reads a picture file and returns a small JPEG data URL (longest side about 300px). */
async function shrinkPicture(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("This file could not be read as a picture."));
      el.src = url;
    });
    const scale = Math.min(1, STUDENT_PHOTO_MAX_PX / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Your browser cannot process pictures.");
    ctx.fillStyle = "#ffffff"; // JPEG has no transparency
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);

    let quality = STUDENT_PHOTO_JPEG_QUALITY;
    let data = canvas.toDataURL("image/jpeg", quality);
    while (data.length > STUDENT_PHOTO_MAX_CHARS && quality > 0.3) {
      quality -= 0.1;
      data = canvas.toDataURL("image/jpeg", quality);
    }
    if (data.length > STUDENT_PHOTO_MAX_CHARS) throw new Error("The picture is too detailed. Please choose another one.");
    return data;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Add, change or remove a student's photo (used for Student ID Cards). */
export default function StudentPhotoModal({
  student,
  onClose,
  onSaved,
}: {
  student: PhotoStudent | null;
  onClose: () => void;
  onSaved: (studentId: number, hasPhoto: boolean) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);

  useEffect(() => {
    setPreview("");
    setMsg(null);
    setBusy(false);
    if (fileRef.current) fileRef.current.value = "";
  }, [student?.id]);

  async function onPick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setMsg(null);
    setPreview("");
    if (!file.type.startsWith("image/")) {
      setMsg({ text: "Please choose a picture file (JPG or PNG).", ok: false });
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setMsg({ text: "This picture is too big (maximum 15 MB).", ok: false });
      return;
    }
    try {
      setPreview(await shrinkPicture(file));
    } catch (err) {
      setMsg({ text: err instanceof Error ? err.message : "Could not read the picture.", ok: false });
    }
  }

  async function send(photoData: string) {
    if (!student) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = await putJSON<{ ok: boolean; hasPhoto: boolean }>("/api/students/photo", { studentId: student.id, photoData });
      onSaved(student.id, res.hasPhoto);
      onClose();
    } catch (err) {
      setMsg({ text: err instanceof Error ? err.message : "Could not save the photo.", ok: false });
      setBusy(false);
    }
  }

  return (
    <Modal open={student !== null} onClose={onClose} title="📷 Student Photo">
      {student && (
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <Avatar name={student.name} />
            <div>
              <p className="font-semibold text-slate-800">{student.name}</p>
              <p className="text-xs text-slate-500">
                {student.hasPhoto ? "A photo is saved. Choose a new one to replace it." : "No photo yet. The ID card will show the first letter."}
              </p>
            </div>
          </div>

          <input ref={fileRef} type="file" accept="image/*" onChange={onPick} className="block w-full text-sm text-slate-600" />
          <p className="text-xs text-slate-500">
            Choose a clear picture of the face (on a phone you can take one with the camera). It is made small automatically before saving.
          </p>

          {preview && (
            <div className="flex justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={preview} alt="Preview" className="max-h-56 rounded-xl border border-slate-200" />
            </div>
          )}

          {msg && <p className={`text-sm font-semibold ${msg.ok ? "text-emerald-700" : "text-rose-700"}`}>{msg.text}</p>}

          <div className="flex flex-wrap items-center gap-3">
            <button onClick={() => send(preview)} disabled={busy || !preview} className={btnPrimary}>
              {busy ? "Saving..." : "💾 Save Photo"}
            </button>
            {student.hasPhoto && (
              <button onClick={() => send("")} disabled={busy} className={btnDanger}>
                🗑 Remove Photo
              </button>
            )}
            <button onClick={onClose} disabled={busy} className={btnGhost}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}
