// Small up/down arrows to change the order of drinks, groups and options.
// Each arrow is its own tiny form, so it works without any JavaScript in the browser.

type Props = {
  action: (formData: FormData) => Promise<void>;
  id: string;
  isFirst: boolean;
  isLast: boolean;
};

export function MoveButtons({ action, id, isFirst, isLast }: Props) {
  return (
    <div className="flex flex-col">
      <form action={action}>
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="direction" value="up" />
        <button disabled={isFirst} aria-label="Move up" className="px-1 text-xs disabled:opacity-20">
          ▲
        </button>
      </form>
      <form action={action}>
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="direction" value="down" />
        <button disabled={isLast} aria-label="Move down" className="px-1 text-xs disabled:opacity-20">
          ▼
        </button>
      </form>
    </div>
  );
}
