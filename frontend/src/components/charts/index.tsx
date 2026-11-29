import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatConversionRate, formatNumber } from '@/lib/format';
import type { ConvertXVariantMetric, TimelinePoint } from '@/types';

const gridStroke = 'rgba(255,255,255,0.08)';
const axisColor = '#94a3b8';

const tooltipStyle = {
  backgroundColor: '#0b1230',
  border: '1px solid rgba(255,255,255,0.14)',
  borderRadius: '12px',
  color: '#f8fafc',
  fontSize: '12px',
  boxShadow: '0 18px 50px -20px rgba(0,0,0,0.9)',
};

export function PerformanceChart({ variants }: { variants: ConvertXVariantMetric[] }) {
  const data = variants.map((variant) => ({
    name: variant.key,
    visitors: variant.visitors ?? 0,
    conversions: variant.conversions ?? 0,
    rate: variant.conversion_rate === null || variant.conversion_rate === undefined
      ? 0
      : Math.abs(variant.conversion_rate) <= 1
        ? Number((variant.conversion_rate * 100).toFixed(1))
        : Number(variant.conversion_rate.toFixed(1)),
  }));

  return (
    <div className="h-72 w-full" aria-label="Visitors and conversions by variant">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 12, right: 8, left: -18, bottom: 0 }}>
          <defs>
            <linearGradient id="visitorsFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#8b5cf6" stopOpacity={0.55} />
              <stop offset="100%" stopColor="#8b5cf6" stopOpacity={0.02} />
            </linearGradient>
            <linearGradient id="conversionsFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#38bdf8" stopOpacity={0.5} />
              <stop offset="100%" stopColor="#38bdf8" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke={gridStroke} strokeDasharray="4 6" vertical={false} />
          <XAxis dataKey="name" stroke={axisColor} fontSize={12} tickLine={false} axisLine={false} />
          <YAxis stroke={axisColor} fontSize={12} tickLine={false} axisLine={false} allowDecimals={false} />
          <Tooltip
            contentStyle={tooltipStyle}
            labelStyle={{ color: '#fff', fontWeight: 600 }}
            formatter={(value: number | string, name: string) => [formatNumber(Number(value)), name === 'visitors' ? 'Visitors' : 'Conversions']}
          />
          <Legend wrapperStyle={{ color: axisColor, fontSize: 12 }} />
          <Area type="monotone" dataKey="visitors" stroke="#a78bfa" strokeWidth={2.5} fill="url(#visitorsFill)" />
          <Area type="monotone" dataKey="conversions" stroke="#38bdf8" strokeWidth={2.5} fill="url(#conversionsFill)" />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function TimelineChart({ points }: { points: TimelinePoint[] }) {
  const data = points.map((point) => ({
    ...point,
    label: point.date.slice(5, 10) || point.date,
  }));

  return (
    <div className="h-72 w-full" aria-label="Experiment timeline">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 12, right: 8, left: -18, bottom: 0 }}>
          <defs>
            <linearGradient id="timelineFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0ea5e9" stopOpacity={0.55} />
              <stop offset="100%" stopColor="#0ea5e9" stopOpacity={0.01} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke={gridStroke} strokeDasharray="4 6" vertical={false} />
          <XAxis dataKey="label" stroke={axisColor} fontSize={11} tickLine={false} axisLine={false} interval="preserveStartEnd" />
          <YAxis stroke={axisColor} fontSize={12} tickLine={false} axisLine={false} allowDecimals={false} />
          <Tooltip
            contentStyle={tooltipStyle}
            labelStyle={{ color: '#fff', fontWeight: 600 }}
            formatter={(value: number | string, name: string) => [formatNumber(Number(value)), name === 'visitors' ? 'Visitors' : 'Conversions']}
          />
          <Legend wrapperStyle={{ color: axisColor, fontSize: 12 }} />
          <Area type="monotone" dataKey="visitors" stroke="#38bdf8" strokeWidth={2.5} fill="url(#timelineFill)" />
          <Area type="monotone" dataKey="conversions" stroke="#a78bfa" strokeWidth={2} fill="transparent" />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function FlagsmithVariantChart({
  variants,
}: {
  variants: Array<{ key: string; rate: number | null }>;
}) {
  return (
    <div className="h-64 w-full" aria-label="Flagsmith variant conversion rates">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={variants} margin={{ top: 10, right: 8, left: -18, bottom: 0 }}>
          <CartesianGrid stroke={gridStroke} strokeDasharray="4 6" vertical={false} />
          <XAxis dataKey="key" stroke={axisColor} fontSize={12} tickLine={false} axisLine={false} />
          <YAxis
            stroke={axisColor}
            fontSize={12}
            tickLine={false}
            axisLine={false}
            tickFormatter={(value: number) => `${value}%`}
          />
          <Tooltip
            contentStyle={tooltipStyle}
            formatter={(value: number | string) => [formatConversionRate(Number(value) / 100), 'Conversion rate']}
          />
          <Area
            type="monotone"
            dataKey="rate"
            stroke="#a78bfa"
            strokeWidth={2.5}
            fill="rgba(139,92,246,0.12)"
          />
          {variants.map((variant, index) => (
            <Cell key={variant.key} fill={index % 2 === 0 ? '#8b5cf6' : '#38bdf8'} />
          ))}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
