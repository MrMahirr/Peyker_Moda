export function ProtectedRouteLoader() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Oturum doğrulanıyor"
      className="min-h-screen bg-stone-50 px-4 py-24 md:px-8 md:py-32"
    >
      <div className="container mx-auto flex flex-col gap-8 lg:flex-row lg:gap-12">
        <div className="shrink-0 lg:w-72">
          <div className="overflow-hidden rounded-xl border border-stone-100 bg-white p-6 shadow-sm">
            <div className="mx-auto mb-4 h-20 w-20 animate-pulse rounded-full bg-stone-200" />
            <div className="mx-auto mb-2 h-5 w-32 animate-pulse rounded bg-stone-200" />
            <div className="mx-auto mb-6 h-3.5 w-40 animate-pulse rounded bg-stone-100" />
            <div className="space-y-2.5">
              <div className="h-10 w-full animate-pulse rounded-lg bg-stone-200" />
              <div className="h-10 w-full animate-pulse rounded-lg bg-stone-100" />
              <div className="h-10 w-full animate-pulse rounded-lg bg-stone-100" />
              <div className="h-10 w-full animate-pulse rounded-lg bg-stone-100" />
            </div>
          </div>
        </div>
        <div className="flex-1">
          <div className="space-y-6 rounded-xl border border-stone-100 bg-white p-6 shadow-sm md:p-8">
            <div className="space-y-2">
              <div className="h-7 w-48 animate-pulse rounded bg-stone-200" />
              <div className="h-4 w-64 animate-pulse rounded bg-stone-100" />
            </div>
            <div className="h-px w-full bg-stone-100" />
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <div className="h-12 w-full animate-pulse rounded-lg bg-stone-100" />
              <div className="h-12 w-full animate-pulse rounded-lg bg-stone-100" />
              <div className="h-12 w-full animate-pulse rounded-lg bg-stone-100" />
              <div className="h-12 w-full animate-pulse rounded-lg bg-stone-100" />
            </div>
          </div>
        </div>
      </div>
      <span className="sr-only">Yükleniyor...</span>
    </div>
  );
}
