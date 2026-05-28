'use client';

// GrowthChartTab — Sub-tab 2 of HeliBeba Log.
// Mirrors iOS GrowthChartLogView byte-for-byte:
//   • Title row with zoom controls
//   • Gender toggle (boy/girl) → swaps WHO curves
//   • Legend dots: P3, P15, P50, P85, P97 + Your Baby
//   • Two SVG charts (Length and Weight) with WHO percentile bands behind baby's data line
//   • Data table at the bottom

import { useMemo, useState } from 'react';
import { ZoomIn, ZoomOut } from 'lucide-react';
import { FullHeliBebaLogEntry, GrowthDataPoint } from './types';
import { parseHeightCm, parseWeightKg } from './resolvers';
import {
  WHODataPoint, WHO_WEIGHT_BOYS, WHO_WEIGHT_GIRLS, WHO_LENGTH_BOYS, WHO_LENGTH_GIRLS,
  babyDotColor,
} from '@/lib/whoGrowthData';

interface Props {
  logs: FullHeliBebaLogEntry[];
  isLoading: boolean;
  babyGender: string;          // 'boy' | 'girl' | 'surprise'
  dueDate?: string | null;     // ISO yyyy-MM-dd
  t: (k: string, vars?: Record<string, string>) => string;
}

export default function GrowthChartTab({ logs, isLoading, babyGender, dueDate, t }: Props) {
  const [selectedGender, setSelectedGender] = useState<string>('');
  const activeGender = ((selectedGender || babyGender) || 'boy').toLowerCase();
  const measurementColor = babyDotColor(activeGender);

  // Birth date (used to compute age-in-months for chart X)
  const birthDate: Date | null = useMemo(() => {
    if (!dueDate) return null;
    const d = new Date(dueDate);
    return Number.isNaN(d.getTime()) ? null : d;
  }, [dueDate]);
  const babyIsBorn = birthDate ? birthDate <= new Date() : false;

  // Parse growth-related log entries → GrowthDataPoint[]
  const growthPoints: GrowthDataPoint[] = useMemo(() => {
    const growthKeywords = [
      'growth', 'crecimiento', 'croissance', 'crescimento', 'wachstum', 'creștere',
      'ukuaji', '成长', '成長', '성장', 'वृद्धि', 'نمو', 'рост', 'ترقی',
      'weight', 'height', 'length', 'measure', 'medida',
    ];
    return logs
      .map(log => {
        const combined = `${log.category} ${log.type}`.toLowerCase();
        const isGrowth = log.type_original === '9' || growthKeywords.some(kw => combined.includes(kw));
        const notes = log.notes || '';
        const h = parseHeightCm(notes);
        const w = parseWeightKg(notes);
        if (!isGrowth && h === null && w === null) return null;
        if (h === null && w === null) return null;
        const d = new Date(log.timestamp);
        return { id: log.id, date: d, heightCm: h, weightKg: w, rawNote: notes } as GrowthDataPoint;
      })
      .filter((p): p is GrowthDataPoint => p !== null)
      .sort((a, b) => a.date.getTime() - b.date.getTime());
  }, [logs]);

  const heightPts = growthPoints.filter(p => p.heightCm !== null);
  const weightPts = growthPoints.filter(p => p.weightKg !== null);

  function ageMonths(d: Date): number {
    if (!birthDate) return 0;
    const months = (d.getFullYear() - birthDate.getFullYear()) * 12 + (d.getMonth() - birthDate.getMonth());
    const days = d.getDate() - birthDate.getDate();
    return months + days / 30;
  }

  if (isLoading) {
    return (
      <div className="flex justify-center py-12">
        <div className="w-8 h-8 border-2 border-[#F28C82]/30 border-t-[#F28C82] rounded-full animate-spin" />
      </div>
    );
  }

  if (growthPoints.length === 0) {
    return (
      <div className="bg-white rounded-3xl shadow-[0_2px_8px_rgba(0,0,0,0.06)] p-8 flex flex-col items-center gap-2">
        <span className="text-[48px]">📏</span>
        <p className="text-[14px] font-bold text-[#4A2C2A]">{t('heliLog.noGrowthData')}</p>
        <p className="text-[12px] text-[#4A2C2A]/55 text-center">{t('heliLog.logGrowthHint')}</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">

      {/* ── Chart card with gender toggle + legend + 2 SVG charts ─────────── */}
      <div className="bg-white rounded-3xl shadow-[0_4px_10px_rgba(0,0,0,0.07)] p-4 space-y-3">

        {/* Title + small zoom hint */}
        <div className="flex items-center justify-between">
          <p className="text-[14px] font-bold text-[#4A2C2A]">📈 {t('bebaList.growthChart')}</p>
          <div className="flex items-center gap-1 text-[#4A2C2A]/40">
            <ZoomOut size={12} /><ZoomIn size={12} />
          </div>
        </div>

        {/* Gender toggle */}
        <div className="flex items-center gap-2">
          <GenderPill
            label={t('heliLog.boy')} color="#3B82F6"
            active={activeGender !== 'girl'}
            onClick={() => setSelectedGender('boy')}
          />
          <GenderPill
            label={t('heliLog.girl')} color="#EC4899"
            active={activeGender === 'girl'}
            onClick={() => setSelectedGender('girl')}
          />
          <span className="flex-1" />
          <span className="text-[9px] font-medium text-[#4A2C2A]/40">{t('heliLog.whoCurves')}</span>
        </div>

        {/* Legend dots */}
        <div className="flex flex-wrap gap-2">
          <LegendDot color="#EF4444" opacity={0.4} label={t('growthChart.p97')} />
          <LegendDot color="#FB923C" opacity={0.4} label={t('growthChart.p85')} />
          <LegendDot color="#22C55E" opacity={0.6} label={t('growthChart.p50')} />
          <LegendDot color="#FB923C" opacity={0.4} label={t('growthChart.p15')} />
          <LegendDot color="#EF4444" opacity={0.4} label={t('growthChart.p3')} />
          <LegendDot color={measurementColor} opacity={1} label={t('growthChart.yourBaby')} />
        </div>

        {/* ── Length/Height chart ─────────────────────────────────────────── */}
        {heightPts.length > 0 && (
          <PercentileChart
            title={babyIsBorn
              ? `${t('growthChart.lengthHeightCm')} — ${activeGender === 'girl' ? t('growthChart.girls') : t('growthChart.boys')}`
              : `${t('growthChart.lengthHeightCm')} — ${t('heliLog.preBirthMeasurements')}`}
            color={measurementColor}
            unit="cm"
            xLabel={babyIsBorn ? t('growthChart.ageMonths') : t('heliLog.measurementNum')}
            who={activeGender === 'girl' ? WHO_LENGTH_GIRLS : WHO_LENGTH_BOYS}
            babyPoints={heightPts.map((p, i) => ({
              x: babyIsBorn ? ageMonths(p.date) : i + 1,
              y: p.heightCm!,
            }))}
            showWHO={babyIsBorn}
          />
        )}

        {/* ── Weight chart ────────────────────────────────────────────────── */}
        {weightPts.length > 0 && (
          <PercentileChart
            title={babyIsBorn
              ? `${t('growthChart.weightKg')} — ${activeGender === 'girl' ? t('growthChart.girls') : t('growthChart.boys')}`
              : `${t('growthChart.weightKg')} — ${t('heliLog.preBirthMeasurements')}`}
            color={measurementColor}
            unit="kg"
            xLabel={babyIsBorn ? t('growthChart.ageMonths') : t('heliLog.measurementNum')}
            who={activeGender === 'girl' ? WHO_WEIGHT_GIRLS : WHO_WEIGHT_BOYS}
            babyPoints={weightPts.map((p, i) => ({
              x: babyIsBorn ? ageMonths(p.date) : i + 1,
              y: p.weightKg!,
            }))}
            showWHO={babyIsBorn}
          />
        )}
      </div>

      {/* ── Data table ─────────────────────────────────────────────────── */}
      <div className="bg-white rounded-3xl shadow-[0_4px_10px_rgba(0,0,0,0.07)] p-4">
        <p className="text-[14px] font-bold text-[#4A2C2A] mb-3">
          📏 {t('growthChart.growthMeasurements')}
        </p>
        <div className="grid grid-cols-[1fr_70px_70px] gap-1 text-[11px] font-bold text-[#4A2C2A]/50 mb-1 px-2">
          <span>{t('heliLog.dateCol')}</span>
          <span className="text-right">{t('heliLog.heightCol')}</span>
          <span className="text-right">{t('heliLog.weightCol')}</span>
        </div>
        <div className="border-t border-[#F5E5DD]" />
        {growthPoints.slice().reverse().map(p => (
          <div key={p.id}>
            <div className="grid grid-cols-[1fr_70px_70px] gap-1 px-2 py-1.5 items-center text-[12px]">
              <span className="text-[#4A2C2A]">{fmtDate(p.date)}</span>
              <span className="text-right text-[#A5C9A4]">
                {p.heightCm !== null ? `${p.heightCm.toFixed(1)} cm` : '—'}
              </span>
              <span className="text-right text-[#F28C82]">
                {p.weightKg !== null ? `${p.weightKg.toFixed(2)} kg` : '—'}
              </span>
            </div>
            <div className="border-t border-[#F5E5DD]" />
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Helpers + small components ───────────────────────────────────────────

function fmtDate(d: Date): string {
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yy = d.getFullYear();
  return `${dd}/${mm}/${yy}`;
}

function GenderPill({ label, color, active, onClick }: { label: string; color: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="px-3 py-1.5 rounded-full text-[11px] font-bold transition-all active:scale-95"
      // eslint-disable-next-line react/forbid-dom-props -- dynamic gender color
      style={{ backgroundColor: active ? color : `${color}1A`, color: active ? '#fff' : color }}
    >
      {label}
    </button>
  );
}

function LegendDot({ color, opacity, label }: { color: string; opacity: number; label: string }) {
  return (
    <span className="flex items-center gap-1">
      {/* eslint-disable-next-line react/forbid-dom-props -- legend dot */}
      <span className="w-2 h-2 rounded-full" style={{ backgroundColor: color, opacity }} />
      <span className="text-[9px] font-medium text-[#4A2C2A]/55">{label}</span>
    </span>
  );
}

// ── PercentileChart — SVG with WHO bands behind baby's measurement line ──
interface PercentileChartProps {
  title: string;
  color: string;
  unit: string;
  xLabel: string;
  who: WHODataPoint[];
  babyPoints: { x: number; y: number }[];
  showWHO: boolean;
}
function PercentileChart({ title, color, unit, xLabel, who, babyPoints, showWHO }: PercentileChartProps) {
  // Chart dimensions
  const W = 320, H = 220, PAD_L = 32, PAD_R = 12, PAD_T = 8, PAD_B = 28;

  // Determine x domain — when showing WHO, use age in months scale 0..max
  const babyMaxX = babyPoints.length ? Math.max(...babyPoints.map(p => p.x)) : 0;
  const xMax = showWHO ? Math.max(babyMaxX * 1.3, 12) : Math.max(babyPoints.length + 2, 5);

  // Determine y domain from baby data only — guarantees points stay visible.
  const babyYs = babyPoints.map(p => p.y);
  const baseMaxY = babyYs.length ? Math.max(...babyYs) : (unit === 'kg' ? 5 : 30);
  const yMax = Math.max(baseMaxY * 1.3, baseMaxY + (unit === 'kg' ? 2 : 10), unit === 'kg' ? 5 : 30);

  const toX = (x: number) => PAD_L + (x / xMax) * (W - PAD_L - PAD_R);
  const toY = (y: number) => H - PAD_B - (y / yMax) * (H - PAD_T - PAD_B);

  function lineFor(field: keyof Pick<WHODataPoint, 'p3' | 'p15' | 'p50' | 'p85' | 'p97'>): string {
    return who
      .filter(p => p.age <= xMax)
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.age).toFixed(1)} ${toY(p[field]).toFixed(1)}`)
      .join(' ');
  }

  // Baby line — smooth catmull-rom approximation via simple polyline
  const babyPath = babyPoints
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.x).toFixed(1)} ${toY(p.y).toFixed(1)}`)
    .join(' ');

  // Y-axis tick values — 5 evenly spaced labels
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map(f => Number((f * yMax).toFixed(unit === 'kg' ? 1 : 0)));
  // X-axis tick values
  const xTickCount = 6;
  const xTicks = Array.from({ length: xTickCount + 1 }, (_, i) => Math.round((i / xTickCount) * xMax));

  return (
    <div className="space-y-1">
      <p className="text-[11px] font-semibold" style={{ color }}>{title}</p>
      <div className="rounded-xl p-2 overflow-x-auto" style={{ backgroundColor: '#FFF8F0' }}>
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full" preserveAspectRatio="xMidYMid meet">
          {/* Grid lines (faint brown) */}
          {yTicks.map((v, i) => {
            const y = toY(v);
            return <line key={`gy${i}`} x1={PAD_L} y1={y} x2={W - PAD_R} y2={y} stroke="rgba(74,44,42,0.15)" strokeWidth={0.5} />;
          })}
          {xTicks.map((v, i) => {
            const x = toX(v);
            return <line key={`gx${i}`} x1={x} y1={PAD_T} x2={x} y2={H - PAD_B} stroke="rgba(74,44,42,0.15)" strokeWidth={0.5} />;
          })}

          {/* WHO percentile bands — dashed except P50 solid */}
          {showWHO && (
            <>
              <path d={lineFor('p97')} fill="none" stroke="#EF4444" strokeOpacity={0.4} strokeWidth={1.5} strokeDasharray="5 3" />
              <path d={lineFor('p85')} fill="none" stroke="#FB923C" strokeOpacity={0.4} strokeWidth={1.5} strokeDasharray="5 3" />
              <path d={lineFor('p50')} fill="none" stroke="#22C55E" strokeOpacity={0.6} strokeWidth={2.5} />
              <path d={lineFor('p15')} fill="none" stroke="#FB923C" strokeOpacity={0.4} strokeWidth={1.5} strokeDasharray="5 3" />
              <path d={lineFor('p3')}  fill="none" stroke="#EF4444" strokeOpacity={0.4} strokeWidth={1.5} strokeDasharray="5 3" />
            </>
          )}

          {/* Baby line + dots — drawn on top */}
          <path d={babyPath} fill="none" stroke={color} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
          {babyPoints.map((p, i) => (
            <circle key={i} cx={toX(p.x)} cy={toY(p.y)} r={4} fill={color} stroke="#fff" strokeWidth={1} />
          ))}

          {/* Y-axis labels (left) */}
          {yTicks.map((v, i) => (
            <text key={`yl${i}`} x={PAD_L - 4} y={toY(v) + 3}
              textAnchor="end" fontSize="9" fill="rgba(74,44,42,0.7)">
              {v}
            </text>
          ))}

          {/* X-axis labels (bottom) */}
          {xTicks.map((v, i) => (
            <text key={`xl${i}`} x={toX(v)} y={H - PAD_B + 12}
              textAnchor="middle" fontSize="9" fill="rgba(74,44,42,0.7)">
              {v}
            </text>
          ))}

          {/* Axis title (x) */}
          <text x={(W + PAD_L - PAD_R) / 2} y={H - 4} textAnchor="middle" fontSize="9" fill="rgba(74,44,42,0.55)">
            {xLabel}
          </text>
          {/* Axis title (y) — vertical */}
          <text x={10} y={(H - PAD_B + PAD_T) / 2} transform={`rotate(-90 10 ${(H - PAD_B + PAD_T) / 2})`}
            textAnchor="middle" fontSize="9" fill="rgba(74,44,42,0.55)">
            {unit}
          </text>
        </svg>
      </div>
    </div>
  );
}
