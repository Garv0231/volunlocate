import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-6xl flex-col items-center px-4 py-24 text-center sm:px-6">
      <p className="text-sm font-semibold text-brand">404</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-ink">Page not found</h1>
      <p className="mt-3 text-muted">This opportunity may have been removed, or the link is incorrect.</p>
      <Link
        href="/"
        className="mt-6 rounded-full bg-brand px-5 py-2 text-sm font-medium text-on-brand hover:bg-brand-strong"
      >
        Browse opportunities
      </Link>
    </div>
  );
}
