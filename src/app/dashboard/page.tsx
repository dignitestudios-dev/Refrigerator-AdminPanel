// src/app/dashboard/page.tsx
'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  Users,
  UserCheck,
  ShieldAlert,
  Image as ImageIcon,
  HeartHandshake,
  UserX,
  ArrowUpRight,
  Send,
  Activity,
  Flame,
  Utensils,
  PartyPopper,
  RefreshCw,
  TrendingUp,
  AlertTriangle,
} from 'lucide-react';
import { analyticsApi } from '@/lib/api/client';
import { GrowthInterval } from '@/types/api';
import { Header } from '@/components/layout/header';
import { StatCardSkeleton } from '@/components/common/skeleton';
import { cn, getBrowserTimezone } from '@/lib/utils';
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui/select';

function toLocalYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export default function DashboardPage() {
  const router = useRouter();
  const timezone = getBrowserTimezone();

  const [todayYmd, setTodayYmd] = useState('');
  const [growthFrom, setGrowthFrom] = useState('');
  const [growthTo, setGrowthTo] = useState('');

  useEffect(() => {
    const now = new Date();
    const today = toLocalYmd(now);
    const fromDate = new Date(now);
    fromDate.setDate(fromDate.getDate() - 29);
    setTodayYmd(today);
    setGrowthFrom(toLocalYmd(fromDate));
    setGrowthTo(today);
  }, []);
  const [growthInterval, setGrowthInterval] = useState<GrowthInterval>('day');
  const [chartMetric, setChartMetric] = useState<'newUsers' | 'totalUsers'>('newUsers');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const formatChartDate = (date: string, options: Intl.DateTimeFormatOptions) => {
    const [year, month, day] = date.split('-').map(Number);
    return new Intl.DateTimeFormat(undefined, { timeZone: 'UTC', ...options }).format(
      new Date(Date.UTC(year, month - 1, day))
    );
  };

  const {
    data: stats,
    isLoading,
    isFetching: isStatsFetching,
    isError: isStatsError,
    refetch: refetchStats,
  } = useQuery({
    queryKey: ['dashboardStats', timezone],
    queryFn: () => analyticsApi.getStats(timezone),
  });

  const {
    data: growthData,
    isLoading: isGrowthLoading,
    isFetching: isGrowthFetching,
    isError: isGrowthError,
    error: growthError,
    refetch: refetchGrowth,
  } = useQuery({
    queryKey: ['userGrowth', growthFrom, growthTo, growthInterval, timezone],
    queryFn: () =>
      analyticsApi.getUserGrowth({
        from: growthFrom || undefined,
        to: growthTo || undefined,
        interval: growthInterval,
        timezone,
      }),
  });

  const handleRefreshAll = () => {
    refetchStats();
    refetchGrowth();
  };

  const totalUsers = stats?.totalUsers ?? 0;
  const newToday = stats?.newUsersToday ?? 0;
  const new7d = stats?.newUsersLast7Days ?? 0;
  const new30d = stats?.newUsersLast30Days ?? 0;
  const activeUsers = stats?.activeUsers ?? 0;
  const blockedCount = stats?.blockedUsers ?? 0;
  const totalPosts = stats?.totalPosts ?? 0;
  const pendingReports = stats?.pendingReports ?? 0;
  const totalFriendships = stats?.totalFriendships ?? 0;

  const categoryPosts = {
    family: stats?.postsByCategory?.family ?? 0,
    food: stats?.postsByCategory?.food ?? 0,
    fun: stats?.postsByCategory?.fun ?? 0,
  };

  // Chart calculations
  const points = growthData?.points || [];
  const chartValues = points.map((p) => (chartMetric === 'newUsers' ? p.newUsers : p.totalUsers));
  const maxVal = Math.max(1, ...chartValues);
  const minVal = chartMetric === 'totalUsers' ? Math.min(...chartValues, 0) : 0;
  const rangeVal = Math.max(1, maxVal - minVal);
  const yAxisTicks = Array.from(new Set(
    [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(minVal + t * rangeVal))
  )).sort((a, b) => a - b);

  const svgWidth = 1200;
  const svgHeight = 220;
  const padLeft = 40;
  const padRight = 16;
  const padTop = 16;
  const padBottom = 28;
  const plotW = svgWidth - padLeft - padRight;
  const plotH = svgHeight - padTop - padBottom;

  const coords = points.map((p, idx) => {
    const val = chartMetric === 'newUsers' ? p.newUsers : p.totalUsers;
    const x =
      points.length <= 1
        ? padLeft + plotW / 2
        : padLeft + (idx / (points.length - 1)) * plotW;
    const y = padTop + plotH - ((val - minVal) / rangeVal) * plotH;
    return { x, y, val, point: p };
  });

  const linePath = coords
    .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(' ');

  const areaPath =
    coords.length > 0
      ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`
      : '';

  const growthErrorMsg =
    (growthError as { response?: { data?: { message?: string } } })?.response?.data?.message ||
    'Unable to load user growth chart.';

  return (
    <div className="flex-1 flex flex-col min-w-0">
      <Header
        title="Dashboard"
        subtitle="Live platform metrics, community engagement, and moderation health."
      />

      <main className="p-6 sm:p-8 space-y-8 max-w-7xl">
        {/* Quick Actions Bar */}
        <div className="bg-white border border-[#EDE4E1] rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-[#231817]">
              Moderation &amp; Broadcasts
            </h2>
            <p className="text-xs text-[#786665] mt-0.5">
              Review pending user reports, send a community broadcast, or refresh live metrics ({timezone}).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleRefreshAll}
              disabled={isStatsFetching || isGrowthFetching}
              className="px-3.5 py-2.5 rounded-xl bg-[#FAF7F5] hover:bg-[#FFF0ED] text-[#231817] border border-[#EDE4E1] text-xs font-semibold transition-colors flex items-center gap-2 cursor-pointer disabled:opacity-60"
              title="Refresh dashboard stats and chart"
            >
              <RefreshCw
                className={cn(
                  'w-3.5 h-3.5 text-[#786665]',
                  (isStatsFetching || isGrowthFetching) && 'animate-spin text-[#FF644E]'
                )}
              />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => router.push('/dashboard/reports?status=pending')}
              className="px-4 py-2.5 rounded-xl bg-[#FF644E] hover:bg-[#F04730] text-white text-xs font-semibold transition-colors flex items-center gap-2 cursor-pointer"
            >
              <ShieldAlert className="w-4 h-4" />
              Review Pending Reports ({pendingReports})
            </button>
            <button
              type="button"
              onClick={() => router.push('/dashboard/notifications')}
              className="px-4 py-2.5 rounded-xl bg-white hover:bg-[#FAF7F5] text-[#231817] border border-[#EDE4E1] text-xs font-semibold transition-colors flex items-center gap-2 cursor-pointer"
            >
              <Send className="w-4 h-4 text-[#786665]" />
              Broadcast Push
            </button>
          </div>
        </div>

        {/* Stats Error Banner */}
        {isStatsError && (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-between gap-3 text-xs text-rose-800">
            <div className="flex items-center gap-2 font-semibold">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              Failed to load platform statistics.
            </div>
            <button
              type="button"
              onClick={() => refetchStats()}
              className="px-3 py-1.5 rounded-lg bg-white border border-rose-200 font-semibold hover:bg-rose-100 cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {/* Primary KPI Metrics Grid */}
        <div>
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-impact text-xl text-[#231817] tracking-wider uppercase">
              Core Statistics
            </h3>
            <span className="text-xs text-[#786665] font-semibold">
              Click any card to view detailed records
            </span>
          </div>

          {isLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <StatCardSkeleton />
              <StatCardSkeleton />
              <StatCardSkeleton />
              <StatCardSkeleton />
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Card 1: Total Users + Today / 7d / 30d */}
              <div
                onClick={() => router.push('/dashboard/users')}
                className="group bg-white rounded-3xl p-6 border border-[#EDE4E1] hover:border-[#FFB1A2] shadow-xs hover:shadow-md transition-all cursor-pointer relative overflow-hidden"
              >
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-bold text-[#786665] uppercase tracking-wider">
                    Total Users
                  </span>
                  <div className="w-10 h-10 rounded-2xl bg-[#FFF0ED] text-[#FF644E] flex items-center justify-center transition-colors group-hover:bg-[#FF644E] group-hover:text-white">
                    <Users className="w-5 h-5" />
                  </div>
                </div>
                <div className="font-impact text-3xl text-[#231817]">{totalUsers}</div>
                <div className="flex items-center justify-between text-[11px] font-semibold text-emerald-700 mt-2">
                  <span>
                    +{newToday} today · +{new7d} (7d) · +{new30d} (30d)
                  </span>
                  <ArrowUpRight className="w-4 h-4 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity" />
                </div>
              </div>

              {/* Card 2: Active Users */}
              <div
                onClick={() => router.push('/dashboard/users?status=active')}
                className="group bg-white rounded-3xl p-6 border border-[#EDE4E1] hover:border-[#FFB1A2] shadow-xs hover:shadow-md transition-all cursor-pointer relative overflow-hidden"
              >
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-bold text-[#786665] uppercase tracking-wider">
                    Active Live Sessions
                  </span>
                  <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center transition-colors group-hover:bg-emerald-600 group-hover:text-white">
                    <UserCheck className="w-5 h-5" />
                  </div>
                </div>
                <div className="font-impact text-3xl text-[#231817]">{activeUsers}</div>
                <div className="flex items-center justify-between text-xs font-semibold text-[#786665] mt-2">
                  <span>Currently signed in</span>
                  <ArrowUpRight className="w-4 h-4 opacity-0 group-hover:opacity-100 transition-opacity" />
                </div>
              </div>

              {/* Card 3: Total Posts */}
              <div
                onClick={() => router.push('/dashboard/content')}
                className="group bg-white rounded-3xl p-6 border border-[#EDE4E1] hover:border-[#FFB1A2] shadow-xs hover:shadow-md transition-all cursor-pointer relative overflow-hidden"
              >
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-bold text-[#786665] uppercase tracking-wider">
                    Total Posts
                  </span>
                  <div className="w-10 h-10 rounded-2xl bg-[#FEF7EC] text-[#F5A623] flex items-center justify-center transition-colors group-hover:bg-[#F5A623] group-hover:text-white">
                    <ImageIcon className="w-5 h-5" />
                  </div>
                </div>
                <div className="font-impact text-3xl text-[#231817]">{totalPosts}</div>
                <div className="flex items-center justify-between text-xs font-semibold text-[#786665] mt-2">
                  <span>Across all fridges</span>
                  <ArrowUpRight className="w-4 h-4 opacity-0 group-hover:opacity-100 transition-opacity" />
                </div>
              </div>

              {/* Card 4: Pending Reports */}
              <div
                onClick={() => router.push('/dashboard/reports?status=pending')}
                className={cn(
                  'group bg-white rounded-3xl p-6 border transition-all cursor-pointer relative overflow-hidden',
                  pendingReports > 0
                    ? 'border-rose-200 bg-rose-50/20 hover:border-rose-300'
                    : 'border-[#EDE4E1] hover:border-[#FFB1A2]'
                )}
              >
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-bold text-[#786665] uppercase tracking-wider">
                    Pending Reports
                  </span>
                  <div
                    className={cn(
                      'w-10 h-10 rounded-2xl flex items-center justify-center transition-colors',
                      pendingReports > 0
                        ? 'bg-rose-100 text-rose-600 group-hover:bg-rose-600 group-hover:text-white'
                        : 'bg-[#FAF7F5] text-[#786665]'
                    )}
                  >
                    <ShieldAlert className="w-5 h-5" />
                  </div>
                </div>
                <div
                  className={cn(
                    'font-impact text-3xl',
                    pendingReports > 0 ? 'text-rose-600' : 'text-[#231817]'
                  )}
                >
                  {pendingReports}
                </div>
                <div className="flex items-center justify-between text-xs font-semibold text-rose-600 mt-2">
                  <span>Requires superadmin review</span>
                  <ArrowUpRight className="w-4 h-4 opacity-0 group-hover:opacity-100 transition-opacity" />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* User Growth Line Chart (§5) */}
        <div className="w-full min-w-0 bg-white rounded-3xl p-6 border border-[#EDE4E1] shadow-xs space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-[#FFF0ED] text-[#FF644E] shrink-0">
                <TrendingUp className="w-5 h-5" />
              </div>
              <div>
                <h4 className="font-impact text-lg text-[#231817] tracking-wider uppercase">
                  User Growth Over Time
                </h4>
                <p className="text-xs text-[#786665] mt-0.5">
                  {growthData
                  ? `${growthData.totalNewUsers} new users in this period (${formatChartDate(growthData.from, { month: 'short', day: 'numeric', year: 'numeric' })} to ${formatChartDate(growthData.to, { month: 'short', day: 'numeric', year: 'numeric' })})`
                    : 'Signups and cumulative non-deleted users'}
                </p>
              </div>
            </div>

            {/* Date Range & Interval Controls */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-xl bg-[#FAF7F5] p-1 border border-[#EDE4E1]">
                <button
                  type="button"
                  onClick={() => setChartMetric('newUsers')}
                  className={cn(
                    'px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors',
                    chartMetric === 'newUsers'
                      ? 'bg-white text-[#231817] shadow-xs'
                      : 'text-[#786665] hover:text-[#231817]'
                  )}
                >
                  New Signups
                </button>
                <button
                  type="button"
                  onClick={() => setChartMetric('totalUsers')}
                  className={cn(
                    'px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors',
                    chartMetric === 'totalUsers'
                      ? 'bg-white text-[#231817] shadow-xs'
                      : 'text-[#786665] hover:text-[#231817]'
                  )}
                >
                  Cumulative Total
                </button>
              </div>

              <input
                type="date"
                value={growthFrom}
                max={growthTo || todayYmd}
                onChange={(e) => setGrowthFrom(e.target.value)}
                aria-label="Growth start date"
                className="h-9 px-2.5 rounded-xl bg-[#FAF7F5] border border-[#EDE4E1] text-xs font-semibold text-[#231817] focus:outline-none focus:border-[#FF644E]"
              />
              <span className="text-xs text-[#9A8785]">to</span>
              <input
                type="date"
                value={growthTo}
                min={growthFrom || undefined}
                max={todayYmd}
                onChange={(e) => setGrowthTo(e.target.value)}
                aria-label="Growth end date"
                className="h-9 px-2.5 rounded-xl bg-[#FAF7F5] border border-[#EDE4E1] text-xs font-semibold text-[#231817] focus:outline-none focus:border-[#FF644E]"
              />

              <Select
                value={growthInterval}
                onValueChange={(val) => setGrowthInterval(val as GrowthInterval)}
              >
                <SelectTrigger className="w-28 h-9 bg-[#FAF7F5] border-[#EDE4E1] rounded-xl text-xs font-semibold">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="day">Daily</SelectItem>
                  <SelectItem value="week">Weekly</SelectItem>
                  <SelectItem value="month">Monthly</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {isGrowthLoading ? (
            <div className="h-56 rounded-2xl bg-[#FAF7F5] animate-pulse" />
          ) : isGrowthError ? (
            <div className="h-56 rounded-2xl bg-rose-50/60 border border-rose-200 flex flex-col items-center justify-center gap-2 text-xs text-rose-800">
              <p className="font-semibold">{growthErrorMsg}</p>
              <button
                type="button"
                onClick={() => refetchGrowth()}
                className="px-3 py-1.5 rounded-lg bg-white border border-rose-200 font-semibold cursor-pointer"
              >
                Retry
              </button>
            </div>
          ) : points.length === 0 ? (
            <div className="h-56 rounded-2xl bg-[#FAF7F5] flex items-center justify-center text-xs text-[#786665]">
              No growth data for this range.
            </div>
          ) : (
            <div className="relative" onMouseLeave={() => setHoveredIdx(null)}>
              <svg
                viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                className="block w-full h-56 overflow-visible"
              >
                <defs>
                  <linearGradient id="growthArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#FF644E" stopOpacity="0.22" />
                    <stop offset="100%" stopColor="#FF644E" stopOpacity="0.01" />
                  </linearGradient>
                </defs>

                {/* Horizontal grid lines */}
                {yAxisTicks.map((label) => {
                  const y = padTop + plotH - ((label - minVal) / rangeVal) * plotH;
                  return (
                    <g key={label}>
                      <line
                        x1={padLeft}
                        y1={y}
                        x2={svgWidth - padRight}
                        y2={y}
                        stroke="#EDE4E1"
                        strokeDasharray="3 3"
                      />
                      <text
                        x={padLeft - 8}
                        y={y + 4}
                        textAnchor="end"
                        className="fill-[#9A8785] text-[10px]"
                      >
                        {label}
                      </text>
                    </g>
                  );
                })}

                {/* Area & Line */}
                {areaPath && <path d={areaPath} fill="url(#growthArea)" />}
                {linePath && (
                  <path
                    d={linePath}
                    fill="none"
                    stroke="#FF644E"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}

                {/* Interactive points */}
                {coords.map((c, idx) => {
                  const isHovered = hoveredIdx === idx;
                  const showXLabel =
                    idx === 0 ||
                    idx === coords.length - 1 ||
                    (coords.length > 6 && idx % Math.ceil(coords.length / 6) === 0);
                  return (
                    <g key={c.point.date}>
                      {showXLabel && (
                        <text
                          x={c.x}
                          y={svgHeight - 6}
                          textAnchor="middle"
                          className="fill-[#9A8785] text-[10px]"
                        >
                          {formatChartDate(c.point.date, { month: 'short', day: 'numeric' })}
                        </text>
                      )}
                      <circle
                        cx={c.x}
                        cy={c.y}
                        r={isHovered ? 5 : 3}
                        fill={isHovered ? '#D93D26' : '#FF644E'}
                        stroke="#FFFFFF"
                        strokeWidth="1.5"
                        pointerEvents="none"
                      />
                      <rect
                        x={c.x - Math.max(10, plotW / Math.max(1, coords.length) / 2)}
                        y={c.y - 12}
                        width={Math.max(20, plotW / Math.max(1, coords.length))}
                        height={24}
                        fill="transparent"
                        className="cursor-pointer"
                        onMouseMove={() => setHoveredIdx(idx)}
                        onMouseEnter={() => setHoveredIdx(idx)}
                      />
                    </g>
                  );
                })}
                {hoveredIdx !== null && coords[hoveredIdx] && (() => {
                  const c = coords[hoveredIdx];
                  const tooltipWidth = 154;
                  const tooltipX = Math.max(4, Math.min(svgWidth - tooltipWidth - 4, c.x - tooltipWidth / 2));
                  const tooltipY = Math.max(2, c.y - 52);
                  return (
                    <g pointerEvents="none">
                      <rect
                        x={tooltipX}
                        y={tooltipY}
                        width={tooltipWidth}
                        height={38}
                        rx={8}
                        fill="#231817"
                        opacity="0.96"
                      />
                      <text x={tooltipX + 10} y={tooltipY + 15} fill="#FFFFFF" fontSize="10" fontWeight="600">
                        {formatChartDate(c.point.date, { month: 'short', day: 'numeric', year: 'numeric' })}
                      </text>
                      <text x={tooltipX + 10} y={tooltipY + 29} fill="#FFD5CC" fontSize="10">
                        {chartMetric === 'newUsers' ? 'Signups' : 'Total users'}: {c.val}
                      </text>
                    </g>
                  );
                })()}
              </svg>
            </div>
          )}
        </div>

        {/* Secondary Row: Refrigerator Magnets & Posts Breakdown */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Posts by Magnet Category */}
          <div className="lg:col-span-2 bg-white rounded-3xl p-6 border border-[#EDE4E1] shadow-xs">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h4 className="font-impact text-lg text-[#231817] tracking-wider uppercase">
                  Posts by Category
                </h4>
                <p className="text-xs text-[#786665] mt-0.5">
                  Breakdown across the three core refrigerator magnet categories
                </p>
              </div>
              <div className="p-2 rounded-xl bg-[#FFF0ED] text-[#FF644E]">
                <Flame className="w-4 h-4" />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div
                onClick={() => router.push('/dashboard/content?category=family')}
                className="p-5 rounded-2xl bg-[#FFF0ED] border border-[#FFD5CC] hover:shadow-md transition-all cursor-pointer group"
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-[#E03A22] uppercase tracking-wider">
                    Family
                  </span>
                  <Users className="w-5 h-5 text-[#E03A22]" />
                </div>
                <div className="font-impact text-3xl text-[#E03A22]">{categoryPosts.family}</div>
                <p className="text-xs font-medium text-[#786665] mt-1">
                  Shared family moments &amp; dinners
                </p>
              </div>

              <div
                onClick={() => router.push('/dashboard/content?category=food')}
                className="p-5 rounded-2xl bg-[#FEF7EC] border border-[#FDE3B6] hover:shadow-md transition-all cursor-pointer group"
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-[#B46F04] uppercase tracking-wider">
                    Food
                  </span>
                  <Utensils className="w-5 h-5 text-[#B46F04]" />
                </div>
                <div className="font-impact text-3xl text-[#B46F04]">{categoryPosts.food}</div>
                <p className="text-xs font-medium text-[#786665] mt-1">
                  Recipes &amp; homemade delicacies
                </p>
              </div>

              <div
                onClick={() => router.push('/dashboard/content?category=fun')}
                className="p-5 rounded-2xl bg-sky-50 border border-sky-200 hover:shadow-md transition-all cursor-pointer group"
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-sky-700 uppercase tracking-wider">
                    Fun
                  </span>
                  <PartyPopper className="w-5 h-5 text-sky-700" />
                </div>
                <div className="font-impact text-3xl text-sky-700">{categoryPosts.fun}</div>
                <p className="text-xs font-medium text-[#786665] mt-1">
                  Adventures &amp; polaroid snapshots
                </p>
              </div>
            </div>
          </div>

          {/* Social Health & Blocked Accounts Summary */}
          <div className="bg-white rounded-3xl p-6 border border-[#EDE4E1] shadow-xs flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-4">
                <h4 className="font-impact text-lg text-[#231817] tracking-wider uppercase">
                  Platform Health
                </h4>
                <div className="p-2 rounded-xl bg-[#FAF7F5] text-[#786665]">
                  <Activity className="w-4 h-4" />
                </div>
              </div>

              <div className="space-y-4">
                {/* <div className="flex items-center justify-between p-3.5 rounded-2xl bg-[#FAF7F5] border border-[#EDE4E1]">
                  <div className="flex items-center gap-3">
                    <div className="p-2 rounded-xl bg-pink-100 text-pink-600">
                      <HeartHandshake className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-[#231817]">Friendships</div>
                      <div className="text-[11px] text-[#786665]">Mutual connections</div>
                    </div>
                  </div>
                  <div className="font-impact text-xl text-[#231817]">{totalFriendships}</div>
                </div> */}

                <div
                  onClick={() => router.push('/dashboard/users?status=blocked')}
                  className="flex items-center justify-between p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200 hover:border-amber-300 transition-all cursor-pointer group"
                >
                  <div className="flex items-center gap-3">
                    <div className="p-2 rounded-xl bg-amber-100 text-amber-700">
                      <UserX className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-[#231817]">Blocked Accounts</div>
                      <div className="text-[11px] text-[#786665]">Suspended by superadmin</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="font-impact text-xl text-amber-800">{blockedCount}</div>
                    <ArrowUpRight className="w-4 h-4 text-amber-600 opacity-0 group-hover:opacity-100 transition-opacity" />
                  </div>
                </div>
              </div>
            </div>

            {/* <div className="pt-4 border-t border-[#EDE4E1] mt-4">
              <button
                type="button"
                onClick={() => router.push('/dashboard/pipeline')}
                className="w-full py-2.5 px-4 rounded-full border border-[#EDE4E1] hover:border-[#FFB1A2] text-xs font-bold text-[#786665] hover:text-[#231817] transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <Activity className="w-3.5 h-3.5 text-[#FF644E]" />
                Inspect Video Processing Pipeline
              </button>
            </div> */}
          </div>
        </div>
      </main>
    </div>
  );
}
