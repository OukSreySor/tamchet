"use client";

// The drink photo box. This part runs in the browser (a "client component") because
// it needs the phone's file picker and a canvas to make the photo smaller.

import { useState, useTransition } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { PHOTO_BUCKET } from "@/lib/photos";
import type { OwnerWords } from "@/i18n/owner";
import { removeDrinkPhoto, setDrinkPhoto } from "../actions";

const MAX_SIDE = 1000; // pixels: big enough for a phone screen, small enough to load fast

// Phone photos are often 3-5 MB. We shrink them to about 100-200 KB before upload,
// which saves the shop's mobile data and the free storage space.
async function shrinkPhoto(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#ffffff"; // JPEG has no see-through parts, so start with white
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("unreadable photo"))), "image/jpeg", 0.8),
  );
}

type Props = { shopId: string; drinkId: string; drinkName: string; photoUrl: string | null; words: OwnerWords };

export function PhotoUpload({ shopId, drinkId, drinkName, photoUrl, words }: Props) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function onPick(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = ""; // lets the owner pick the same file again
    if (!file) return;
    if (!file.type.startsWith("image/")) return setError(words.drink.pickPhoto);

    setError(null);
    startTransition(async () => {
      try {
        const small = await shrinkPhoto(file);
        // A new name each time, so phones don't show an old cached photo.
        const path = `${shopId}/${drinkId}-${Date.now()}.jpg`;
        // Upload straight from the browser to Supabase. Storage rules only allow
        // the owner to write into their own shop's folder.
        const { error: uploadError } = await createClient()
          .storage.from(PHOTO_BUCKET)
          .upload(path, small, { contentType: "image/jpeg" });
        if (uploadError) return setError(words.drink.photoFailed);

        // Then the server saves the link on the drink and deletes the old photo.
        const result = await setDrinkPhoto(drinkId, path);
        if (result.error) return setError(words.errors[result.error]);
        router.refresh();
      } catch {
        setError(words.drink.photoFailed);
      }
    });
  }

  function onRemove() {
    setError(null);
    startTransition(async () => {
      const result = await removeDrinkPhoto(drinkId);
      if (result.error) return setError(words.errors[result.error]);
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-2 rounded border p-4">
      <h2 className="text-lg font-semibold">{words.drink.photoTitle}</h2>
      {photoUrl ? (
        // unoptimized: show the file as it is (we already made it small).
        <Image src={photoUrl} alt={drinkName} width={320} height={320} unoptimized className="h-40 w-40 rounded object-cover" />
      ) : (
        <p className="text-sm text-gray-600">{words.drink.noPhoto}</p>
      )}
      <div className="flex gap-2">
        <label className="cursor-pointer rounded bg-black px-3 py-2 text-sm text-white">
          {isPending ? words.common.working : photoUrl ? words.drink.changePhoto : words.drink.addPhoto}
          <input type="file" accept="image/*" onChange={onPick} disabled={isPending} className="hidden" />
        </label>
        {photoUrl ? (
          <button type="button" onClick={onRemove} disabled={isPending} className="rounded border px-3 py-2 text-sm text-red-600">
            {words.drink.removePhoto}
          </button>
        ) : null}
      </div>
      {error ? <p className="text-sm text-red-600">{error}</p> : null}
    </div>
  );
}
