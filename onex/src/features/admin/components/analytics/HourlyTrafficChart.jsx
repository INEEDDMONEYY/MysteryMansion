import BrandLoader from "@/shared/components/Loaders/BrandLoader";
import { Bar } from 'react-chartjs-2';
import { chartOptions } from './chartOptions';

const formatHour = (hour) => `${String(hour).padStart(2, '0')}:00`;

export default function HourlyTrafficChart({ data = [], loading }) {
  const peakPageViews = Math.max(0, ...data.map((item) => item.pageViews || 0));
  const peakHour = data.find((item) => item.pageViews === peakPageViews && peakPageViews > 0);
  const hasActivity = peakPageViews > 0;

  const barData = {
    labels: data.map((item) => formatHour(item.hour)),
    datasets: [
      {
        label: 'Page Views',
        data: data.map((item) => item.pageViews),
        backgroundColor: data.map((item) =>
          hasActivity && item.pageViews === peakPageViews
            ? '#ec4899'
            : 'rgba(244, 114, 182, 0.45)'
        ),
        borderRadius: 4,
        borderSkipped: false,
      },
    ],
  };

  return (
    <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5">
      <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
        <h2 className="text-xs font-semibold text-neutral-400 uppercase tracking-wider">
          Platform Activity by Hour (UTC)
        </h2>
        {hasActivity && (
          <p className="text-xs text-neutral-300">
            Peak: {formatHour(peakHour.hour)}-{formatHour((peakHour.hour + 1) % 24)} UTC
            {' · '}{peakPageViews.toLocaleString()} page views
          </p>
        )}
      </div>
      <div className="h-[240px]">
        {loading ? (
          <BrandLoader size="sm" tone="dark" className="h-full min-h-[260px]" />
        ) : hasActivity ? (
          <Bar data={barData} options={chartOptions} />
        ) : (
          <div className="flex items-center justify-center h-full text-neutral-500 text-sm">
            No page-view data available for this range
          </div>
        )}
      </div>
    </div>
  );
}
