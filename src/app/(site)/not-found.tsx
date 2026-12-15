import Link from "next/link";
import { Icon } from "@/components/ui/Icon";

export default function NotFound() {
  return (
    <section className="container-x grid min-h-[60vh] place-items-center py-16 text-center">
      <div className="max-w-lg">
        <p className="font-display text-7xl font-bold text-brand-600">404</p>
        <h1 className="mt-2 font-display text-3xl font-bold">Page not found</h1>
        <p className="lead mt-3">The page you&apos;re looking for may have moved. Explore our treatments or get in touch.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href="/" className="btn btn-primary">
            <Icon name="home" /> Go home
          </Link>
          <Link href="/treatments/" className="btn btn-outline">
            View treatments
          </Link>
        </div>
      </div>
    </section>
  );
}
