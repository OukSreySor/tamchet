"use client";

// The shop's KHQR code. The owner uploads a screenshot of the KHQR from their bank app;
// customers who choose "KHQR" at checkout see it and scan it to pay the shop directly.
// Runs in the browser because it needs the file picker.

import { useState, useTransition } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { PHOTO_BUCKET } from "@/lib/photos";
import { removeShopKhqr, setShopKhqr } from "./actions";

const MAX_SIDE = 1000; // pixels

// Makes the picture smaller but keeps it as PNG, so the QR's squares stay sharp
// and every bank app can still scan it.
async function shrinkToPng(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext("2d")!;
  context.imageSmoothingEnabled = false; // no blur between the QR's squares
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Could not read that picture."))), "image/png"),
  );
}

type Props = { shopId: string; khqrUrl: string | null };

export function KhqrUpload({ shopId, khqrUrl }: Props) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function onPick(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) return setError("Please pick a picture of your KHQR.");

    setError(null);
    startTransition(async () => {
      try {
        const png = await shrinkToPng(file);
        const path = `${shopId}/khqr-${Date.now()}.png`;
        const { error: uploadError } = await createClient()
          .storage.from(PHOTO_BUCKET)
          .upload(path, png, { contentType: "image/png" });
        if (uploadError) return setError(uploadError.message);

        const result = await setShopKhqr(path);
        if (result.error) return setError(result.error);
        router.refresh();
      } catch {
        setError("Could not upload that picture. Try another one.");
      }
    });
  }

  function onRemove() {
    setError(null);
    startTransition(async () => {
      const result = await removeShopKhqr();
      if (result.error) return setError(result.error);
      router.refresh();
    });
  }

  return (
    <div className="mt-3 flex flex-col gap-2 border-t pt-3">
      <p className="text-sm font-semibold">KHQR code</p>
      {khqrUrl ? (
        <Image src={khqrUrl} alt="Your KHQR code" width={160} height={160} unoptimized className="h-40 w-40 rounded border object-contain" />
      ) : (
        <p className="text-sm text-gray-600">
          No KHQR yet. Upload a screenshot of your shop&apos;s KHQR from your bank app, and customers can pay with it. Until
          then they can only pay at the counter.
        </p>
      )}
      <div className="flex gap-2">
        <label className="cursor-pointer rounded bg-black px-3 py-2 text-sm text-white">
          {isPending ? "Working..." : khqrUrl ? "Change KHQR" : "Upload KHQR"}
          <input type="file" accept="image/*" onChange={onPick} disabled={isPending} className="hidden" />
        </label>
        {khqrUrl ? (
          <button type="button" onClick={onRemove} disabled={isPending} className="rounded border px-3 py-2 text-sm text-red-600">
            Remove
          </button>
        ) : null}
      </div>
      {error ? <p className="text-sm text-red-600">{error}</p> : null}
    </div>
  );
}
