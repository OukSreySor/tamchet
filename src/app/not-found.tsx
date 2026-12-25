// Shown for a wrong link, like a shop or order that doesn't exist.
// It can't tell which language the visitor uses, so it says it in both.

export default function NotFound() {
  return (
    <main className="mx-auto flex max-w-sm flex-col gap-2 p-6 text-center" style={{ colorScheme: "light" }}>
      <p className="text-4xl">🧋</p>
      <p lang="km" className="text-lg font-semibold">រកមិនឃើញទំព័រនេះទេ</p>
      <p lang="en" className="text-gray-600">This page was not found</p>
    </main>
  );
}
