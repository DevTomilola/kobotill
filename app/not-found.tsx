import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";

export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main className="pay-layout">
        <section className="card stack">
          <h1 className="bill-title">We couldn't find that page.</h1>
          <p className="muted">The link may be missing a character. Ask the shop to send it again.</p>
          <Link className="button" href="/">
            Back to KoboTill
          </Link>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
