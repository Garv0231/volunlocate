import { Suspense } from "react";
import { Explorer } from "@/components/explorer";
import { ExplorerSkeleton } from "@/components/skeletons";
import { site } from "@/config/site";

export default function Home() {
  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6">
      <section className="pt-14 pb-10 sm:pt-20">
        <p className="text-sm font-semibold text-brand">{site.region}</p>
        <h1 className="mt-3 max-w-2xl text-4xl font-semibold tracking-tight text-balance text-ink sm:text-5xl">
          Find ways to give back, close to home.
        </h1>
        <p className="mt-4 max-w-xl text-lg text-pretty text-muted">
          Browse upcoming volunteer opportunities for students, sorted by date and distance from
          your ZIP code.
        </p>
      </section>
      <Suspense fallback={<ExplorerSkeleton />}>
        <Explorer />
      </Suspense>
    </div>
  );
}
