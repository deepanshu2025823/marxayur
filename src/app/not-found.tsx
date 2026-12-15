import Link from "next/link";

export default function RootNotFound() {
  return (
    <main className="grid min-h-dvh place-items-center p-8 text-center">
      <div>
        <p className="font-display text-6xl font-bold text-brand-600">404</p>
        <h1 className="mt-2 text-2xl font-bold">Page not found</h1>
        <Link href="/" className="btn btn-primary mt-6">Go home</Link>
      </div>
    </main>
  );
}
