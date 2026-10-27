import Link from "next/link";
import { button, size } from "@/components/ui";

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-6xl flex-col items-center px-4 py-24 text-center sm:px-6">
      <p className="label-mono text-subtle">Error 404</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-ink">Page not found</h1>
      <p className="mt-3 text-muted">This opportunity may have been removed, or the link is incorrect.</p>
      <Link
        href="/"
        className={`${button.primary} ${size.md} mt-8`}
      >
        Browse opportunities
      </Link>
    </div>
  );
}
