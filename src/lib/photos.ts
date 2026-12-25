// Drink photos are kept in the Supabase Storage bucket "menu-photos",
// in one folder per shop: {shop_id}/{drink_id}-{time}.jpg

export const PHOTO_BUCKET = "menu-photos";

// Gets the file path back from a photo's public link, so the old file can be deleted.
// ".../storage/v1/object/public/menu-photos/abc/def.jpg" -> "abc/def.jpg"
export function photoPathFromUrl(url: string): string | null {
  const marker = `/${PHOTO_BUCKET}/`;
  const at = url.indexOf(marker);
  return at === -1 ? null : url.slice(at + marker.length);
}
