export function Attribution({ onchain = false }: { onchain?: boolean }) {
  return (
    <p className="attribution">
      <a
        href="https://www.coingecko.com/?utm_source=kobotill&utm_medium=referral"
        target="_blank"
        rel="noopener noreferrer"
      >
        Data by CoinGecko
      </a>
      {onchain ? (
        <>
          {" · "}
          <a
            href="https://www.geckoterminal.com/?utm_source=kobotill&utm_medium=referral"
            target="_blank"
            rel="noopener noreferrer"
          >
            On-chain data provided by GeckoTerminal
          </a>
        </>
      ) : null}
    </p>
  );
}
