import { CreateBillForm } from "@/components/create-bill-form";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { coinGeckoConfigured } from "@/lib/coingecko";
import { clusterFromEnv } from "@/lib/config";

export const dynamic = "force-dynamic";

export default function HomePage() {
  return (
    <>
      <SiteHeader />
      <main className="wrap hero">
        <div>
          <p className="eyebrow">For shops and freelancers</p>
          <h1>Send a bill. Get paid.</h1>
          <p className="lede">
            Price it in naira, cedis, shillings, or dollars. Share a link on WhatsApp. Your customer pays from a crypto
            wallet, and you get a receipt in everyday money.
          </p>
          <ol className="steps">
            <li>
              <span>1</span> You write the amount in naira.
            </li>
            <li>
              <span>2</span> They open the link and pick a coin.
            </li>
            <li>
              <span>3</span> You see “Paid”, and a receipt you can print.
            </li>
          </ol>
        </div>
        <CreateBillForm cluster={clusterFromEnv()} onchain={coinGeckoConfigured()} />
      </main>
      <SiteFooter />
    </>
  );
}
