import BrandLoader from "@/shared/components/Loaders/BrandLoader";
import { Line } from 'react-chartjs-2';
import { format } from 'date-fns';
import { chartOptions } from './chartOptions';

const PAGE_LINE_COLORS = ['#60a5fa', '#facc15', '#34d399', '#c084fc', '#fb923c'];

export default function TrafficChart({ data = [], topPages = [], loading }) {
  const lineData = {
    labels: data.map((item) => {
      try { return format(new Date(item.date), 'MMM d'); } catch { return item.date; }
    }),
    datasets: [
      {
        label: 'Total Visits',
        data: data.map((item) => item.visits),
        borderColor: '#ec4899',
        backgroundColor: 'rgba(236, 72, 153, 0.12)',
        tension: 0.4,
        fill: true,
        pointBackgroundColor: '#ec4899',
        pointBorderColor: '#171717',
        pointRadius: 4,
        pointHoverRadius: 6,
      },
      ...topPages.map((page, index) => ({
        label: page.pagePath,
        data: page.dailyVisits,
        borderColor: PAGE_LINE_COLORS[index],
        backgroundColor: PAGE_LINE_COLORS[index],
        tension: 0.4,
        fill: false,
        pointRadius: 3,
        pointHoverRadius: 5,
      })),
    ],
  };

  return (
    <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 flex flex-col h-full">
      <h2 className="text-xs font-semibold text-neutral-400 uppercase tracking-wider mb-4 shrink-0">
        Traffic Over Time
      </h2>
      <div className="flex-1 min-h-[260px]">
        {loading ? (
          <BrandLoader size="sm" tone="dark" className="h-full min-h-[260px]" />
        ) : data.length ? (
          <Line data={lineData} options={chartOptions} />
        ) : (
          <div className="flex items-center justify-center h-full text-neutral-500 text-sm">
            No traffic data available
          </div>
        )}
      </div>
    </div>
  );
}
