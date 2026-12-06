const Sk = ({ w, h, r }: { w: string | number; h: number; r?: number }) => (
  <span className="sk" style={{ width: w, height: h, borderRadius: r }} />
);

/** Skeleton in the board's own shape, so nothing jumps when the data lands. */
export default function Loading() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading your schedule">
      <header className="shell-nav">
        <span className="wordmark">Wokka</span>
        <div className="shell-right">
          <Sk w={132} h={36} r={9} />
          <Sk w={32} h={32} r={999} />
        </div>
      </header>
      <main className="shell-main">
        <div className="page-head">
          <div className="flex flex-col gap-2.5">
            <Sk w={130} h={14} />
            <Sk w="min(360px, 80vw)" h={30} />
          </div>
          <Sk w={180} h={32} r={999} />
        </div>
        <div className="strip">
          <Sk w="100%" h={72} r={16} />
        </div>
        <section className="board surface">
          <div className="board-head">
            <div className="flex flex-col gap-2">
              <Sk w={110} h={18} />
              <Sk w="min(300px, 60vw)" h={12} />
            </div>
          </div>
          <div
            className="grid gap-2 p-4"
            style={{ gridTemplateColumns: "repeat(auto-fill, minmax(min(120px, 40vw), 1fr))" }}
          >
            {Array.from({ length: 16 }, (_, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: static placeholders
              <Sk key={i} w="100%" h={96} r={9} />
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
