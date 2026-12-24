import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";

async function ShopList() {
  const supabase = await createClient();
  const { data, error } = await supabase.from("shops").select("id, name");
  if (error) return <p>Error: {error.message}</p>;
  return <pre>{JSON.stringify(data, null, 2)}</pre>;
}

export default function TestDb() {
  return (
    <Suspense fallback={<p>Loading...</p>}>
      <ShopList />
    </Suspense>
  );
}