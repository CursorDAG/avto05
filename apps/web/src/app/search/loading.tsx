export default function SearchLoading() {
  return (
    <div className="bg-neutral-50">
      <div className="container-content py-6">
        <div className="mb-4 h-4 w-1/2 lg:w-1/5 animate-pulse rounded-sm bg-neutral-200" />
        <div className="flex flex-col gap-6 lg:flex-row">
          <aside className="hidden w-72 shrink-0 lg:block">
            <div className="rounded-lg border border-neutral-200 bg-white p-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="mb-4">
                  <div className="mb-2 h-4 w-5/12 animate-pulse rounded-sm bg-neutral-200" />
                  <div className="h-9 w-full animate-pulse rounded-sm bg-neutral-100" />
                </div>
              ))}
            </div>
          </aside>
          <main className="min-w-0 flex-1">
            <div className="mb-4 h-8 w-2/3 lg:w-1/3 animate-pulse rounded-sm bg-neutral-200" />
            <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className="flex flex-col overflow-hidden rounded-lg border border-neutral-200 bg-white"
                >
                  <div className="aspect-[4/3] w-full animate-pulse bg-neutral-200" />
                  <div className="flex flex-col gap-3 p-4">
                    <div className="h-5 w-1/3 animate-pulse rounded-sm bg-neutral-200" />
                    <div className="h-4 w-full animate-pulse rounded-sm bg-neutral-200" />
                    <div className="h-4 w-2/3 animate-pulse rounded-sm bg-neutral-200" />
                  </div>
                </div>
              ))}
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}
