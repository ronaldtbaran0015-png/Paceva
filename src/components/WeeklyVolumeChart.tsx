import React from 'react';
import {ActivityWithDetails, RoutePoint} from '../types/database';

interface WeeklyVolumeChartProps {
  activities: ActivityWithDetails[];
}

export const WeeklyVolumeChart: React.FC<WeeklyVolumeChartProps> = ({activities}) => {
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const today = new Date();
  const dayOfWeek = (today.getDay() + 6) % 7; // Mon = 0 .. Sun = 6

  const startOfWeek = new Date(today);
  startOfWeek.setHours(0, 0, 0, 0);
  startOfWeek.setDate(today.getDate() - dayOfWeek);

  const dailyKm = days.map((_, idx) => {
    const dayStart = new Date(startOfWeek);
    dayStart.setDate(startOfWeek.getDate() + idx);
    const dayEnd = new Date(dayStart);
    dayEnd.setDate(dayStart.getDate() + 1);

    const meters = activities
      .filter((a) => {
        const t = new Date(a.start_time).getTime();
        return t >= dayStart.getTime() && t < dayEnd.getTime();
      })
      .reduce((sum, a) => sum + a.distance_meters, 0);

    return Number((meters / 1000).toFixed(1));
  });

  const maxKm = Math.max(...dailyKm, 5);

  return (
    <div className="w-full">
      <div className="flex items-end justify-between gap-2 h-28 pt-4">
        {dailyKm.map((km, idx) => {
          const heightPct = Math.max((km / maxKm) * 100, km > 0 ? 12 : 4);
          const isToday = idx === dayOfWeek;
          return (
            <div key={days[idx]} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
              <span className="font-mono-num text-[10px] text-zinc-500 dark:text-zinc-400 h-3.5">
                {km > 0 ? km.toFixed(1) : ''}
              </span>
              <div className="w-full max-w-[28px] flex-1 flex items-end">
                <div
                  style={{height: `${heightPct}%`}}
                  className={`w-full rounded-t-md transition-all duration-200 ${
                    km > 0
                      ? isToday
                        ? 'bg-[#FC4C02]'
                        : 'bg-zinc-900 dark:bg-zinc-200'
                      : 'bg-zinc-200 dark:bg-zinc-800'
                  }`}
                  title={`${days[idx]}: ${km} km`}
                />
              </div>
              <span
                className={`text-[11px] font-medium ${
                  isToday ? 'text-[#FC4C02] font-semibold' : 'text-zinc-500 dark:text-zinc-400'
                }`}
              >
                {days[idx]}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

interface ElevationProfileChartProps {
  points: RoutePoint[];
}

export const ElevationProfileChart: React.FC<ElevationProfileChartProps> = ({points}) => {
  const validPts = points.filter(
    (p): p is RoutePoint & {alt: number} =>
      typeof p.alt === 'number' && Number.isFinite(p.alt)
  );

  if (validPts.length < 3) {
    return (
      <div className="h-32 flex items-center justify-center rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-500 dark:text-zinc-400">
        Elevation profile unavailable for this route.
      </div>
    );
  }

  const altitudes = validPts.map((p) => p.alt);
  const minAlt = Math.min(...altitudes);
  const maxAlt = Math.max(...altitudes);
  const range = Math.max(maxAlt - minAlt, 10);

  const width = 600;
  const height = 140;
  const padY = 16;

  const coords = validPts.map((pt, idx) => {
    const x = (idx / (validPts.length - 1)) * width;
    const y = height - padY - ((pt.alt - minAlt) / range) * (height - padY * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const linePath = `M ${coords.join(' L ')}`;
  const areaPath = `${linePath} L ${width},${height} L 0,${height} Z`;

  return (
    <div className="w-full">
      <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400 mb-2 font-mono-num">
        <span>Min {Math.round(minAlt)} m</span>
        <span>Peak {Math.round(maxAlt)} m</span>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-32 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 overflow-hidden"
        preserveAspectRatio="none"
        aria-label="Elevation profile chart"
      >
        <defs>
          <linearGradient id="pulseraElevGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FC4C02" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#FC4C02" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        <path d={areaPath} fill="url(#pulseraElevGrad)" />
        <path
          d={linePath}
          fill="none"
          stroke="#FC4C02"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
};
