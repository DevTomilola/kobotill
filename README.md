# KoboTill

KoboTill is a checkout for Nigerian shops and freelancers, and for shops working in cedis, shillings, or dollars. The merchant prices a bill in everyday money, shares a link (it previews cleanly on WhatsApp) and a Solana Pay QR, and the customer pays from a crypto wallet. Before a long-tail coin is accepted, KoboTill checks that people are actually trading it, and says no in plain language when they are not.

The merchant then sees the payment confirmed on Solana, a receipt in naira, and a simple sales list.

KoboTill was built starting **1 December 2026** for the CoinGecko API × Superteam “Long Tail” Solana hackathon, Consumer Apps track.

## Live demo

Live: [https://kobotill-b625h.sprites.app](https://kobotill-b625h.sprites.app)

It runs on a Fly.io Sprite (`kobotill` in org `ebenezer-akinrinsola`) on Solana devnet (practice money). The public URL stays up across Sprite sleep and cold boots because the app is registered as an HTTP service on port 8080, with SQLite on the Sprite's persistent disk.

The [Dockerfile](Dockerfile) and [fly.toml](fly.toml) are also enough to host it as a Fly Machines app with a volume for SQLite.

## What a customer does

1. Open the link on a phone.
2. See the bill in naira (or cedis, shillings, or dollars) before any coin amount.
3. Pick Solana, USDC, or another Solana coin.
4. If it is another coin, KoboTill checks the trading pools and refuses thin ones.
5. See the exact amount, including a 0.5% cushion so a small price move still covers the bill.
6. Pay with Phantom or Solflare, or scan the Solana Pay QR.

## Screenshots

![Create a bill](docs/01-create-bill.png)

![A paid bill: the receipt in naira, with the SOL amount](docs/04-paid-receipt.png)

The receipt above is a real devnet payment: [view the transaction](https://explorer.solana.com/tx/45TVXHzrnDiSkuZWz4aAGLZj4isT5hf3B5Gt8GZJT5BH5UYDJWrAr8vKTkgsDqr4621bwhmRnSBNTnYZQYbAtNza?cluster=devnet). A test key signed it, and the app confirmed it by itself.

![Customer payment page](docs/03-pay.png)

## Setup

A judge can run this locally with Node.js 22 or newer.

```bash
cp .env.example .env.local
# Put a CoinGecko demo key in COINGECKO_API_KEY.
# Leave SOLANA_CLUSTER=devnet for the demo.
npm install
npm test
npm run dev
```

Open http://localhost:3000.

### Judge demo on the practice network

1. In Phantom, open Settings → Developer settings, turn on test networks, and choose **Devnet**.
2. Create a bill. Paste your Phantom address as the wallet that should receive the money.
3. The public Solana RPC no longer gives out practice SOL (`requestAirdrop` returns HTTP 410). Get practice SOL from [https://faucet.solana.com](https://faucet.solana.com) (GitHub sign-in), then return to the payment page.
4. Open the payment link, connect Phantom or Solflare, and pay with Solana. USDC on the practice network is the devnet USDC mint `4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU`. If the wallet has none, pay with Solana.
5. The bill page flips to **Paid** on its own. Open the receipt. Sales uses the shop key saved in this browser.

Switch to real money by setting `SOLANA_CLUSTER=mainnet-beta` and restarting the server. No rebuild is required. The browser reads the cluster from the server at runtime.

### Docker / Fly.io

```bash
docker build -t kobotill .
docker run --env-file .env.local -p 3000:3000 -e DATABASE_PATH=/data/kobotill.db -v kobotill-data:/data kobotill
```

`fly.toml` expects a volume named `kobotill_data` mounted at `/data`. Set `COINGECKO_API_KEY` as a Fly secret, not in the toml file.

## Environment

| Variable | Purpose |
| --- | --- |
| `COINGECKO_API_PLAN` | `demo` (default) or `pro` |
| `COINGECKO_API_KEY` | Demo or Pro key. Never commit it. SOL and USDC prices work without a key; checking other coins does not. |
| `SOLANA_CLUSTER` | `devnet` (default, practice money) or `mainnet-beta` |
| `SOLANA_RPC_URL` | Optional. Used only by the server. Leave empty to use the public cluster RPC. Do not put a secret URL in client code; this one stays on the server. |
| `APP_URL` | Optional public origin, no trailing slash, for previews and Solana Pay. If empty, the app uses the address the visitor opened. |
| `SETTLE_TO_USDC` | `auto` (default), `true`, or `false`. Auto and true attempt a USDC swap on mainnet only. |
| `JUPITER_API_KEY` | Optional. Empty uses the free Jupiter endpoint. |
| `JUPITER_API_BASE` | Default `https://lite-api.jup.ag/swap/v1` |
| `DATABASE_PATH` | SQLite file. Default `./data/kobotill.db`. In Docker, `/data/kobotill.db`. |

Demo calls go to `https://api.coingecko.com/api/v3` with the header `x-cg-demo-api-key`. Pro calls go to `https://pro-api.coingecko.com/api/v3` with `x-cg-pro-api-key`.

## How CoinGecko API is used

All CoinGecko calls are made on the server, cached in memory, and never include the key in the browser.

| Endpoint | Cache | Why |
| --- | --- | --- |
| `GET /simple/price?ids=solana,usd-coin&vs_currencies=ngn,usd,ghs,kes` | 60 seconds | Turns a naira, cedi, shilling, or dollar bill into a SOL or USDC amount, and records the naira and dollar value. |
| `GET /coins/solana` and `GET /coins/usd-coin` (market data off) | 24 hours | Logos for Solana and USDC. |
| `GET /onchain/networks/solana/tokens/{address}?include=top_pools` | 2 minutes | Long-tail coin price in USD, name, symbol, decimals, logo, and the top pools' liquidity (`reserve_in_usd`) and 24h volume. |

The liquidity gate uses only pools quoted in SOL, USDC, or USDT. A coin is accepted when the deepest of those pools holds at least **$10,000** and the busiest of them traded at least **$2,000** in the last day. Otherwise the customer sees a plain reason, for example that there is not enough in the trading pool, or that hardly anyone traded it yesterday. Solana and USDC skip the gate because they are widely traded. The rules are covered by unit tests in `tests/liquidity.test.ts`. Quote rounding is covered in `tests/quotes.test.ts`.

Wherever a price or a pool check is shown, the page links **Data by CoinGecko** to [https://www.coingecko.com](https://www.coingecko.com/?utm_source=kobotill&utm_medium=referral). Pool checks also link **On-chain data provided by GeckoTerminal**.

## How Solana is used

- Each bill gets its own reference public key. The private key is thrown away. The reference is only a label on the payment.
- **Wallet connect.** The payment page uses the Solana wallet adapter with Phantom and Solflare. The customer signs in the browser. The server submits the signed transaction, so a custom RPC URL is not sent to the phone.
- **Transfer.** The transaction is a memo (`KoboTill` plus the bill id) followed by a SOL or SPL transfer. The reference is an extra account on the transfer, which is the Solana Pay reference pattern. A new shop wallet can receive SOL directly. For other coins, the shop's token account is created in the same transaction if needed.
- **Solana Pay transfer request.** The wallet QR is a `solana:` URL with recipient, amount, reference, label, message, and memo. Phantom or Solflare can scan it.
- **Solana Pay transaction request.** `GET /api/solana-pay/[id]` returns the label and icon. `POST` with `{ "account" }` returns a base64 transaction that includes the reference. The in-page Pay button uses this endpoint, then the wallet signs it.
- **Confirmation.** The server asks the cluster for signatures that mention the reference, then checks the transfer with `@solana/pay` `validateTransfer`. A matching token balance change is also accepted, which covers coins on the newer token program.
- **USDC settlement on mainnet.** Paying USDC sends USDC straight to the shop. Paying SOL or another coin asks Jupiter for a swap into the shop's USDC account (`GET /swap/v1/quote`, `POST /swap/v1/swap-instructions`), with the bill reference passed as Jupiter's `trackingAccount`. If the swap cannot be built, moves the price too much, or would deliver less than 90% of the bill's dollar value, the customer pays the original coin instead. The receipt still shows the naira and dollar value. Devnet never swaps, because Jupiter does not route practice coins.

## What is real

- Fiat prices and the SOL/USDC conversion are live CoinGecko data.
- The long-tail accept/refuse decision is live CoinGecko onchain pool data when `COINGECKO_API_KEY` is set. Without a key, only Solana and USDC can be priced, and the payment page says so.
- A devnet payment is a real devnet transaction. The coins are practice coins. The naira figure is the real market value of the bill at quote time, so the receipt still makes sense.
- A mainnet USDC payment is a real USDC transfer. A mainnet payment in another coin really attempts a Jupiter swap into the shop's USDC account, and falls back to sending the coin itself when that swap is not usable.
- KoboTill does not hold the money and does not add a fee. The 0.5% cushion is only so the quoted coin amount still covers the bill if the price ticks.

## Persistence

Bills live in a SQLite file via Node's built-in `node:sqlite`. One Node process serves the site and the API. Nothing else has to be running.

## Tests

```bash
npm test
npm run build
```
