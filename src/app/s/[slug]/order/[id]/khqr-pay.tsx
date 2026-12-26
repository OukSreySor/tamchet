"use client";

// Paying by KHQR on the order status page. The customer often has only this phone, and a
// phone can't scan its own screen, so they can save the picture and open it in their bank
// app. The shop's KHQR has no amount in it, so the exact amount is shown to type in.

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { t, type Dictionary } from "@/i18n";

type Props = { khqrUrl: string; shopName: string; amount: string; words: Dictionary };

const FILE_NAME = "khqr.png";

async function loadPicture(url: string): Promise<File> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`KHQR picture: ${response.status}`);
  return new File([await response.blob()], FILE_NAME, { type: "image/png" });
}

// iPhones and iPads save a picture to Photos from the share sheet. A download goes to Files,
// where bank apps don't look. (An iPad calls itself a Mac, but only an iPad has touch.)
function isApplePhoneOrTablet(): boolean {
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes("Mac") && navigator.maxTouchPoints > 1);
}

function download(file: File) {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = FILE_NAME;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000); // after the browser has started saving
}

export function KhqrPay({ khqrUrl, shopName, amount, words }: Props) {
  const [failed, setFailed] = useState(false);
  // Loaded before the tap: iPhones only open the share sheet straight after a tap.
  const picture = useRef<File | null>(null);

  useEffect(() => {
    let current = true;
    loadPicture(khqrUrl)
      .then((file) => {
        if (current) picture.current = file;
      })
      .catch((error: unknown) => console.warn("KHQR picture not ready yet, the Save button tries again.", error));
    return () => {
      current = false;
      picture.current = null;
    };
  }, [khqrUrl]);

  async function save() {
    setFailed(false);
    try {
      const file = picture.current ?? (await loadPicture(khqrUrl));
      picture.current = file;
      if (isApplePhoneOrTablet() && navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] });
      else download(file);
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return; // they closed the share sheet
      console.error("Could not save the KHQR picture.", error);
      setFailed(true);
    }
  }

  return (
    <div className="flex flex-col items-center gap-3">
      <div>
        <p className="text-sm text-gray-600">{words.payExactly}</p>
        <p className="text-3xl font-bold">{amount}</p>
      </div>
      <Image src={khqrUrl} alt="KHQR" width={240} height={240} unoptimized className="h-60 w-60 rounded-xl bg-white object-contain" />
      <button type="button" onClick={save} className="min-h-13 w-full rounded-full bg-ink px-5 font-bold text-white">
        {words.saveQr}
      </button>
      {failed ? <p className="text-sm text-red-700">{words.saveQrFailed}</p> : null}
      <p className="text-sm text-gray-600">{t(words.khqrHint, { shop: shopName })}</p>
      <p className="text-xs text-gray-600">{words.saveQrHold}</p>
    </div>
  );
}
