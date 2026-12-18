const AD_DIMENSIONS = {
  leaderboard: { width: 728, height: 90 },
  large_leaderboard: { width: 970, height: 90 },
  billboard: { width: 970, height: 250 },
  banner: { width: 468, height: 60 },
  medium_rectangle: { width: 300, height: 250 },
  large_rectangle: { width: 336, height: 280 },
  half_page: { width: 300, height: 600 },
  wide_skyscraper: { width: 160, height: 600 },
  skyscraper: { width: 120, height: 600 },
};

export default function AdvertisementSlot({ advertisement, placement }) {
  if (!advertisement?.imageUrl || !advertisement?.clickUrl) return null;
  const dimensions = AD_DIMENSIONS[advertisement.size];
  if (!dimensions || advertisement.placement !== placement) return null;
  const opensNewTab = !advertisement.clickUrl.startsWith('/');

  return (
    <aside
      aria-label={`${placement === 'header' ? 'Header' : 'Sidebar'} advertisement`}
      className="mx-auto w-full"
      style={{ maxWidth: `${dimensions.width}px` }}
    >
      <a
        href={advertisement.clickUrl}
        target={opensNewTab ? '_blank' : undefined}
        rel="sponsored nofollow noopener noreferrer"
        className="block w-full overflow-hidden"
        style={{ aspectRatio: `${dimensions.width} / ${dimensions.height}` }}
      >
        <img
          src={advertisement.imageUrl}
          alt={advertisement.name || 'Advertisement'}
          width={dimensions.width}
          height={dimensions.height}
          className="h-full w-full object-contain"
        />
      </a>
      <span className="mt-1 block text-center text-[10px] uppercase tracking-wider text-neutral-500">
        Advertisement
      </span>
    </aside>
  );
}
