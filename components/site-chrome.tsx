import Link from "next/link";
import { Attribution } from "./attribution";
import { Logo } from "./logo";

export function SiteHeader({ quiet = false }: { quiet?: boolean }) {
  return (
    <header className="site-header">
      <Link href="/" aria-label="KoboTill home">
        <Logo />
      </Link>
      {quiet ? null : (
        <Link className="nav" href="/sales">
          Sales
        </Link>
      )}
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <p>KoboTill is named for the kobo, the small coin inside every naira.</p>
      <Attribution />
    </footer>
  );
}
