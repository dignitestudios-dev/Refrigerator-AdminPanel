// src/app/dashboard/reports/page.tsx
'use client';

import React, { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useSearchParams } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  ShieldAlert,
  Eye,
  CheckCircle2,
  XCircle,
  MoreHorizontal,
  MessageSquare,
  User as UserIcon,
  Image as ImageIcon,
  Ban,
  AlertTriangle,
  Loader2,
  X,
  ExternalLink,
  Clock,
} from 'lucide-react';
import { reportsApi, usersApi } from '@/lib/api/client';
import { ChatMessage, ReportListItem, ReportStatus } from '@/types/api';
import { Header } from '@/components/layout/header';
import { DataTable, Column } from '@/components/common/data-table';
import { Badge } from '@/components/common/badge';
import { Modal } from '@/components/common/modal';
import { DetailSkeleton } from '@/components/common/skeleton';
import { HlsVideoPlayer } from '@/components/common/hls-video-player';
import { useToast } from '@/lib/context/toast-context';
import { useDebounce } from '@/lib/hooks/use-debounce';
import { formatDateTimeWithTz, capitalize, cn, getBrowserTimezone } from '@/lib/utils';
import { resolveReportSchema, ResolveReportFormData } from '@/lib/validations/report-schema';
import { actionReasonSchema, ActionReasonFormData } from '@/lib/validations/action-schema';
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui/select';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';

const REPORT_REASONS = ['Harassment', 'Spam', 'Inappropriate Content', 'Scam'];

function ReportsPageContent() {
  const searchParams = useSearchParams();
  const initialStatus = searchParams.get('status') as ReportStatus | null;
  const initialReportedUserId = searchParams.get('reportedUserId') || '';
  const initialReportId = searchParams.get('reportId');

  const queryClient = useQueryClient();
  const { success, error: toastError } = useToast();
  const timezone = getBrowserTimezone();

  // Pagination & Filters
  const [page, setPage] = useState(1);
  const limit = 15;
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 400);

  const [statusFilter, setStatusFilter] = useState<'all' | ReportStatus>(
    initialStatus && ['pending', 'under_review', 'resolved', 'dismissed'].includes(initialStatus)
      ? initialStatus
      : 'all'
  );
  const [reasonFilter, setReasonFilter] = useState<string>('all');
  const [reportedUserIdFilter, setReportedUserIdFilter] = useState<string>(initialReportedUserId);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  // Detail & Action Modals
  const [selectedReportId, setSelectedReportId] = useState<string | null>(initialReportId);
  const [resolveModalReport, setResolveModalReport] = useState<ReportListItem | null>(null);
  const [resolveAction, setResolveAction] = useState<'resolve' | 'dismiss'>('resolve');
  const [blockUserTarget, setBlockUserTarget] = useState<{ _id: string; name: string | null; email: string } | null>(null);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch]);

  useEffect(() => {
    if (initialReportedUserId) {
      setReportedUserIdFilter(initialReportedUserId);
      setPage(1);
    }
  }, [initialReportedUserId]);

  useEffect(() => {
    if (initialReportId) {
      setSelectedReportId(initialReportId);
    }
  }, [initialReportId]);

  const hasActiveFilters =
    search !== '' ||
    statusFilter !== 'all' ||
    reasonFilter !== 'all' ||
    reportedUserIdFilter !== '' ||
    dateFrom !== '' ||
    dateTo !== '';

  const handleClearFilters = () => {
    setSearch('');
    setStatusFilter('all');
    setReasonFilter('all');
    setReportedUserIdFilter('');
    setDateFrom('');
    setDateTo('');
    setPage(1);
  };

  const {
    register: registerResolve,
    handleSubmit: handleResolveSubmit,
    setValue: setResolveValue,
    watch: watchResolve,
    reset: resetResolveForm,
    formState: { errors: resolveErrors },
  } = useForm<ResolveReportFormData>({
    resolver: zodResolver(resolveReportSchema),
    defaultValues: {
      action: 'resolve',
      adminNotes: '',
      suspendUser: false,
    },
  });

  const suspendUserValue = watchResolve('suspendUser');

  const {
    register: registerBlock,
    handleSubmit: handleBlockSubmit,
    reset: resetBlockForm,
    formState: { errors: blockErrors },
  } = useForm<ActionReasonFormData>({
    resolver: zodResolver(actionReasonSchema),
    defaultValues: { reason: '' },
  });

  const {
    data: reportsData,
    isLoading,
    isError,
    error: listError,
    refetch,
  } = useQuery({
    queryKey: [
      'reportsList',
      page,
      limit,
      debouncedSearch,
      statusFilter,
      reasonFilter,
      reportedUserIdFilter,
      dateFrom,
      dateTo,
      timezone,
    ],
    queryFn: () =>
      reportsApi.getReports({
        page,
        limit,
        search: debouncedSearch || undefined,
        status: statusFilter !== 'all' ? statusFilter : undefined,
        reason: reasonFilter !== 'all' ? reasonFilter : undefined,
        reportedUserId: reportedUserIdFilter || undefined,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        timezone: dateFrom || dateTo ? timezone : undefined,
      }),
  });

  // Opening a pending report transitions it to under_review on backend (§9.3)
  const {
    data: reportDetail,
    isLoading: isDetailLoading,
    isError: isDetailError,
    refetch: refetchDetail,
  } = useQuery({
    queryKey: ['reportDetail', selectedReportId],
    queryFn: async () => {
      const data = await reportsApi.getReportDetail(selectedReportId!);
      queryClient.invalidateQueries({ queryKey: ['reportsList'] });
      queryClient.invalidateQueries({ queryKey: ['dashboardStats'] });
      return data;
    },
    enabled: !!selectedReportId,
    staleTime: 0,
  });

  const resolveMutation = useMutation({
    mutationFn: ({
      reportId,
      action,
      adminNotes,
      suspendUser,
    }: {
      reportId: string;
      action: 'resolve' | 'dismiss';
      adminNotes: string;
      suspendUser: boolean;
    }) =>
      reportsApi.resolveReport(reportId, {
        action,
        adminNotes: adminNotes.trim(),
        suspendUser: action === 'resolve' ? suspendUser : undefined,
      }),
    onSuccess: (res) => {
      success(res.message || 'Report updated successfully');
      setResolveModalReport(null);
      resetResolveForm();
      queryClient.invalidateQueries({ queryKey: ['reportsList'] });
      queryClient.invalidateQueries({ queryKey: ['reportDetail', selectedReportId] });
      queryClient.invalidateQueries({ queryKey: ['dashboardStats'] });
      queryClient.invalidateQueries({ queryKey: ['usersList'] });
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Failed to update report';
      toastError(msg);
    },
  });

  const blockUserMutation = useMutation({
    mutationFn: ({ userId, reason }: { userId: string; reason?: string }) =>
      usersApi.updateStatus(userId, 'deactivate', reason),
    onSuccess: (res) => {
      success(res.message || 'User suspended successfully');
      setBlockUserTarget(null);
      resetBlockForm();
      queryClient.invalidateQueries({ queryKey: ['reportDetail', selectedReportId] });
      queryClient.invalidateQueries({ queryKey: ['reportsList'] });
      queryClient.invalidateQueries({ queryKey: ['usersList'] });
      queryClient.invalidateQueries({ queryKey: ['dashboardStats'] });
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Failed to suspend user';
      toastError(msg);
    },
  });

  const openResolveModal = (report: ReportListItem, action: 'resolve' | 'dismiss') => {
    setResolveModalReport(report);
    setResolveAction(action);
    setResolveValue('action', action);
    setResolveValue('adminNotes', '');
    setResolveValue('suspendUser', false);
  };

  const onConfirmResolve = (data: ResolveReportFormData) => {
    if (!resolveModalReport) return;
    resolveMutation.mutate({
      reportId: resolveModalReport._id,
      action: resolveAction,
      adminNotes: data.adminNotes,
      suspendUser: data.suspendUser,
    });
  };

  const onConfirmBlockUser = (data: ActionReasonFormData) => {
    if (!blockUserTarget) return;
    blockUserMutation.mutate({
      userId: blockUserTarget._id,
      reason: data.reason?.trim() || undefined,
    });
  };

  const columns: Column<ReportListItem>[] = [
    {
      header: 'ID',
      render: (r) => (
        <span className="font-mono text-[11px] font-semibold text-[#786665]" title={r._id}>
          #{r._id.slice(-6)}
        </span>
      ),
    },
    {
      header: 'Reported Subject',
      render: (r) => (
        <div className="flex items-center gap-3 min-w-0">
          <div className="relative w-9 h-9 rounded-full bg-[#FFF0ED] border border-[#FFD5CC] overflow-hidden shrink-0 flex items-center justify-center font-bold text-[#FF644E] text-xs">
            {r.reportedUserId?.profilePicture?.location ? (
              <Image
                src={r.reportedUserId.profilePicture.location}
                alt={r.reportedUserId.name || 'User'}
                fill
                sizes="36px"
                className="object-cover"
              />
            ) : (
              (r.reportedUserId?.name || 'U').charAt(0).toUpperCase()
            )}
          </div>
          <div className="min-w-0">
            <div className="font-bold text-xs text-[#231817] truncate flex items-center gap-1.5">
              <span>{r.reportedUserId?.name || 'Unknown / Deleted User'}</span>
              {r.reportedUserReportCount && r.reportedUserReportCount > 1 && r.reportedUserId?._id && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setReportedUserIdFilter(r.reportedUserId!._id);
                    setPage(1);
                  }}
                  className="px-1.5 py-0.5 rounded-md bg-[#FFE8E4] text-[#D93D26] text-[10px] font-bold hover:bg-[#FFD5CC] cursor-pointer shrink-0"
                  title="Filter all reports about this user"
                >
                  {r.reportedUserReportCount} reports
                </button>
              )}
            </div>
            <div className="text-[11px] text-[#786665] truncate">
              {r.reportedUserId?.email || 'No email'}
            </div>
          </div>
        </div>
      ),
    },
    {
      header: 'Type',
      render: (r) => (
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FAF7F5] border border-[#EDE4E1] text-[11px] font-bold text-[#231817]">
            {r.entityType === 'Chat' ? (
              <MessageSquare className="w-3 h-3 text-[#FF644E]" />
            ) : r.entityType === 'Post' ? (
              <ImageIcon className="w-3 h-3 text-[#F5A623]" />
            ) : (
              <UserIcon className="w-3 h-3 text-sky-600" />
            )}
            <span>{r.entityType}</span>
          </div>
          {r.withdrawnByReporter && (
            <div className="text-[10px] font-semibold text-amber-700">Withdrawn by reporter</div>
          )}
        </div>
      ),
    },
    {
      header: 'Reason',
      render: (r) => (
        <div className="max-w-xs space-y-0.5">
          <div className="font-bold text-xs text-[#231817]">{r.reason}</div>
          {r.description && <p className="text-[11px] text-[#786665] line-clamp-1">{r.description}</p>}
        </div>
      ),
    },
    {
      header: 'Reporter',
      render: (r) => (
        <div className="text-xs">
          <div className="font-semibold text-[#231817]">{r.reporter?.name || 'Anonymous'}</div>
          <div className="text-[11px] text-[#786665]">{r.reporter?.email || ''}</div>
        </div>
      ),
    },
    {
      header: 'Date',
      render: (r) => (
        <span className="text-xs text-[#786665] whitespace-nowrap">
          {formatDateTimeWithTz(r.createdAt)}
        </span>
      ),
    },
    {
      header: 'Status',
      render: (r) => (
        <Badge variant={r.status}>{capitalize(r.status.replace('_', ' '))}</Badge>
      ),
    },
    {
      header: 'Actions',
      headerClassName: 'text-right',
      className: 'text-right',
      render: (r) => (
        <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => setSelectedReportId(r._id)}
            className="p-2 rounded-xl text-[#786665] hover:text-[#231817] hover:bg-[#FAF7F5] transition-colors cursor-pointer"
            title="Inspect Report & Context"
          >
            <Eye className="w-4 h-4" />
          </button>

          {(r.status === 'pending' || r.status === 'under_review') && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="p-2 rounded-xl text-[#786665] hover:text-[#231817] hover:bg-[#FAF7F5] transition-colors cursor-pointer"
                >
                  <MoreHorizontal className="w-4 h-4" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => setSelectedReportId(r._id)}>
                  <Eye className="w-4 h-4 mr-2" />
                  Inspect &amp; Read Context
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={() => openResolveModal(r, 'resolve')}
                  className="text-emerald-700 focus:text-emerald-700"
                >
                  <CheckCircle2 className="w-4 h-4 mr-2" />
                  Resolve Report
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => openResolveModal(r, 'dismiss')}
                  className="text-[#786665] focus:text-[#231817]"
                >
                  <XCircle className="w-4 h-4 mr-2" />
                  Dismiss Report
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      ),
    },
  ];

  const renderChatConversation = () => {
    if (!reportDetail?.messageContext) return null;
    const { before, message, after, source, capturedAt } = reportDetail.messageContext;
    const allMessages: Array<ChatMessage & { isFlagged?: boolean }> = [
      ...(before || []),
      ...(message ? [{ ...message, isFlagged: true }] : []),
      ...(after || []),
    ];

    const reporterId = reportDetail.report.reporter?._id;
    const reportedId = reportDetail.report.reportedUserId?._id;

    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h5 className="text-xs font-bold text-[#786665] uppercase tracking-wider flex items-center gap-1.5">
            <MessageSquare className="w-3.5 h-3.5 text-[#FF644E]" />
            Reported Conversation Context
          </h5>
          <span className="inline-flex items-center gap-1 text-[11px] text-[#786665] font-medium">
            <Clock className="w-3 h-3" />
            {source === 'snapshot' && capturedAt
              ? `Snapshot captured when reported — ${formatDateTimeWithTz(capturedAt)}`
              : 'Live messages (legacy report)'}
          </span>
        </div>

        {allMessages.length === 0 ? (
          <div className="p-4 rounded-2xl bg-[#FAF7F5] border border-[#EDE4E1] text-center text-xs text-[#9A8785] italic">
            No conversation messages available.
          </div>
        ) : (
          <div className="p-4 rounded-2xl bg-[#FAF7F5] border border-[#EDE4E1] space-y-3 max-h-96 overflow-y-auto">
            {allMessages.map((msg) => {
              const isReportedSender = reportedId && msg.sender === reportedId;
              const isReporterSender = reporterId && msg.sender === reporterId;
              const senderLabel = isReportedSender
                ? `${reportDetail.report.reportedUserId?.name || 'Reported User'} (Reported)`
                : isReporterSender
                  ? `${reportDetail.report.reporter?.name || 'Reporter'} (Reporter)`
                  : 'Participant';

              const isRight = isReportedSender;

              return (
                <div
                  key={msg._id}
                  className={cn('flex flex-col max-w-[85%]', isRight ? 'ml-auto items-end' : 'items-start')}
                >
                  <div
                    className={cn(
                      'px-3.5 py-2.5 rounded-2xl text-xs shadow-xs space-y-2',
                      msg.isFlagged
                        ? 'bg-rose-50 border-2 border-rose-500 text-rose-950'
                        : isRight
                          ? 'bg-[#FFF0ED] border border-[#FFD5CC] text-[#231817]'
                          : 'bg-white border border-[#EDE4E1] text-[#231817]'
                    )}
                  >
                    <div className="flex items-center justify-between gap-2 text-[10px] font-bold">
                      <span className={isReportedSender ? 'text-[#E03A22]' : 'text-[#786665]'}>
                        {senderLabel}
                      </span>
                      <div className="flex items-center gap-1">
                        {msg.deliveryState === 'blocked' && (
                          <span className="px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 text-[9px]">
                            Blocked
                          </span>
                        )}
                        {msg.isFlagged && (
                          <span className="px-1.5 py-0.2 rounded bg-rose-600 text-white text-[9px] uppercase tracking-wider">
                            Flagged
                          </span>
                        )}
                      </div>
                    </div>

                    {msg.isDeletedForEveryone || (msg.type === 'text' && msg.content === null) ? (
                      <p className="italic text-[#9A8785]">Message deleted</p>
                    ) : (
                      <>
                        {msg.type === 'image' && msg.media && msg.media.length > 0 && (
                          <div className="space-y-1.5">
                            {msg.media.map((file, idx) =>
                              file?.location ? (
                                <img
                                  key={file._id || idx}
                                  src={file.location}
                                  alt="Reported chat image"
                                  className="max-h-56 rounded-xl object-contain bg-black/5"
                                />
                              ) : (
                                <div
                                  key={idx}
                                  className="px-3 py-2 rounded-xl bg-white/70 border border-[#EDE4E1] text-[11px] italic text-[#9A8785]"
                                >
                                  Media unavailable
                                </div>
                              )
                            )}
                          </div>
                        )}

                        {msg.type === 'video' && msg.media && msg.media.length > 0 && (
                          <div className="space-y-1.5">
                            {msg.media.map((file, idx) =>
                              file ? (
                                <HlsVideoPlayer key={file._id || idx} file={file} className="max-h-56" />
                              ) : (
                                <div
                                  key={idx}
                                  className="px-3 py-2 rounded-xl bg-white/70 border border-[#EDE4E1] text-[11px] italic text-[#9A8785]"
                                >
                                  Media unavailable
                                </div>
                              )
                            )}
                          </div>
                        )}

                        {msg.content && (
                          <p className="leading-relaxed whitespace-pre-wrap break-words">{msg.content}</p>
                        )}
                      </>
                    )}

                    <div className="text-[10px] text-[#9A8785] text-right">
                      {formatDateTimeWithTz(msg.createdAt)}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  const listErrorMsg =
    (listError as { response?: { data?: { message?: string } } })?.response?.data?.message ||
    'Unable to load reports.';

  return (
    <div className="flex-1 flex flex-col min-w-0">
      <Header
        title="Reports & Private Chat Monitoring"
        subtitle="Investigate user, post, and reported chat conversations with context."
      />

      <main className="p-6 sm:p-8 space-y-6 max-w-7xl">
        <DataTable<ReportListItem>
          columns={columns}
          data={reportsData?.reports || []}
          keyExtractor={(item) => item._id}
          isLoading={isLoading}
          isError={isError}
          errorMessage={listErrorMsg}
          onRetry={() => refetch()}
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search reported user name or email..."
          filterSlot={
            <>
              <Select
                value={statusFilter}
                onValueChange={(val) => {
                  setStatusFilter(val as 'all' | ReportStatus);
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-36 h-10 bg-[#FAF7F5] border-[#EDE4E1] rounded-xl text-xs font-semibold">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Statuses</SelectItem>
                  <SelectItem value="pending">Pending</SelectItem>
                  <SelectItem value="under_review">Under Review</SelectItem>
                  <SelectItem value="resolved">Resolved</SelectItem>
                  <SelectItem value="dismissed">Dismissed</SelectItem>
                </SelectContent>
              </Select>

              <Select
                value={reasonFilter}
                onValueChange={(val) => {
                  setReasonFilter(val);
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-44 h-10 bg-[#FAF7F5] border-[#EDE4E1] rounded-xl text-xs font-semibold">
                  <SelectValue placeholder="Reason" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Reasons</SelectItem>
                  {REPORT_REASONS.map((r) => (
                    <SelectItem key={r} value={r}>
                      {r}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <div className="flex items-center gap-1.5">
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => {
                    setDateFrom(e.target.value);
                    setPage(1);
                  }}
                  aria-label="Date from"
                  className="h-10 px-2.5 rounded-xl bg-[#FAF7F5] border border-[#EDE4E1] text-xs font-semibold text-[#231817] focus:outline-none focus:border-[#FF644E]"
                />
                <span className="text-xs text-[#9A8785]">to</span>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => {
                    setDateTo(e.target.value);
                    setPage(1);
                  }}
                  aria-label="Date to"
                  className="h-10 px-2.5 rounded-xl bg-[#FAF7F5] border border-[#EDE4E1] text-xs font-semibold text-[#231817] focus:outline-none focus:border-[#FF644E]"
                />
              </div>

              {reportedUserIdFilter && (
                <span className="inline-flex items-center gap-1.5 h-10 px-3 rounded-xl bg-[#FFF3F0] border border-[#FFD5CC] text-xs font-semibold text-[#D93D26]">
                  User: {reportedUserIdFilter.slice(-6)}
                  <button
                    type="button"
                    onClick={() => {
                      setReportedUserIdFilter('');
                      setPage(1);
                    }}
                    className="cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </span>
              )}

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="h-10 px-3 rounded-xl border border-[#EDE4E1] text-xs font-semibold text-[#786665] hover:text-[#231817] hover:bg-[#FAF7F5] flex items-center gap-1.5 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  Clear
                </button>
              )}
            </>
          }
          pagination={reportsData?.pagination}
          onPageChange={setPage}
          emptyTitle="No reports found"
          emptyMessage="No safety or abuse reports match your current filter criteria."
          emptyIcon={ShieldAlert}
          onRowClick={(r) => setSelectedReportId(r._id)}
        />
      </main>

      {/* Report Detail Modal */}
      <Modal
        isOpen={!!selectedReportId}
        onClose={() => setSelectedReportId(null)}
        title="Report Investigation"
        subtitle={`Report ID: ${selectedReportId || ''}`}
        size="lg"
      >
        {isDetailLoading ? (
          <DetailSkeleton />
        ) : isDetailError || !reportDetail ? (
          <div className="p-8 text-center space-y-3">
            <AlertTriangle className="w-8 h-8 text-rose-500 mx-auto" />
            <p className="text-sm font-bold text-[#231817]">Unable to load report details</p>
            <button
              type="button"
              onClick={() => refetchDetail()}
              className="px-4 py-2 rounded-xl bg-[#FAF7F5] border border-[#EDE4E1] text-xs font-semibold cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Parties Summary */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Reported User Card */}
              <div className="p-4 rounded-2xl bg-rose-50/40 border border-rose-200 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-rose-700">
                    Reported User
                  </div>
                  {reportDetail.report.reportedUserId?._id && (
                    <Link
                      href={`/dashboard/users?userId=${reportDetail.report.reportedUserId._id}`}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#D93D26] hover:underline"
                    >
                      Profile <ExternalLink className="w-3 h-3" />
                    </Link>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  <div className="relative w-10 h-10 rounded-full bg-rose-100 border border-rose-200 overflow-hidden shrink-0 flex items-center justify-center font-bold text-rose-700 text-sm">
                    {reportDetail.report.reportedUserId?.profilePicture?.location ? (
                      <Image
                        src={reportDetail.report.reportedUserId.profilePicture.location}
                        alt="Reported User"
                        fill
                        sizes="40px"
                        className="object-cover"
                      />
                    ) : (
                      (reportDetail.report.reportedUserId?.name || 'U').charAt(0).toUpperCase()
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="font-bold text-xs text-[#231817] truncate">
                      {reportDetail.report.reportedUserId?.name || 'Unknown / Deleted User'}
                    </div>
                    <div className="text-[11px] text-[#786665] truncate">
                      {reportDetail.report.reportedUserId?.email || 'No email'}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {reportDetail.report.reportedUserId?.isDeactivatedByAdmin && (
                    <Badge variant="blocked" className="text-[10px]">
                      Currently Suspended
                    </Badge>
                  )}
                  {reportDetail.report.reportedUserReportCount &&
                    reportDetail.report.reportedUserId?._id && (
                      <button
                        type="button"
                        onClick={() => {
                          setReportedUserIdFilter(reportDetail.report.reportedUserId!._id);
                          setSelectedReportId(null);
                          setPage(1);
                        }}
                        className="px-2 py-0.5 rounded-full bg-white border border-rose-200 text-[10px] font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
                      >
                        {reportDetail.report.reportedUserReportCount} total reports on user
                      </button>
                    )}
                  {reportDetail.report.reportedUserId?._id &&
                    !reportDetail.report.reportedUserId.isDeactivatedByAdmin && (
                      <button
                        type="button"
                        onClick={() => setBlockUserTarget(reportDetail.report.reportedUserId!)}
                        className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Ban className="w-3 h-3" />
                        Block User
                      </button>
                    )}
                </div>
              </div>

              {/* Reporter Card */}
              <div className="p-4 rounded-2xl bg-[#FAF7F5] border border-[#EDE4E1] space-y-2">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#786665]">
                  Reported By
                </div>
                <div className="flex items-center gap-3">
                  <div className="relative w-10 h-10 rounded-full bg-white border border-[#EDE4E1] overflow-hidden shrink-0 flex items-center justify-center font-bold text-[#786665] text-sm">
                    {reportDetail.report.reporter?.profilePicture?.location ? (
                      <Image
                        src={reportDetail.report.reporter.profilePicture.location}
                        alt="Reporter"
                        fill
                        sizes="40px"
                        className="object-cover"
                      />
                    ) : (
                      (reportDetail.report.reporter?.name || 'R').charAt(0).toUpperCase()
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="font-bold text-xs text-[#231817] truncate">
                      {reportDetail.report.reporter?.name || 'Anonymous User'}
                    </div>
                    <div className="text-[11px] text-[#786665] truncate">
                      {reportDetail.report.reporter?.email || ''}
                    </div>
                    <div className="text-[10px] text-[#9A8785] mt-0.5">
                      Filed {formatDateTimeWithTz(reportDetail.report.createdAt)}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Report Classification & Description */}
            <div className="p-4 rounded-2xl bg-white border border-[#EDE4E1] space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-[#231817]">
                    Reason: {reportDetail.report.reason}
                  </span>
                  <span className="text-[11px] font-semibold text-[#786665] bg-[#FAF7F5] px-2 py-0.5 rounded-full">
                    Target: {reportDetail.report.entityType}
                  </span>
                  {reportDetail.report.withdrawnByReporter && (
                    <span className="text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                      Withdrawn by reporter
                    </span>
                  )}
                </div>
                <Badge variant={reportDetail.report.status}>
                  {capitalize(reportDetail.report.status.replace('_', ' '))}
                </Badge>
              </div>
              {reportDetail.report.description && (
                <p className="text-xs text-[#786665] leading-relaxed">
                  {reportDetail.report.description}
                </p>
              )}
            </div>

            {/* Chat Conversation Context */}
            {reportDetail.report.entityType === 'Chat' && renderChatConversation()}

            {/* Resolution Status / Action Buttons */}
            {reportDetail.report.status === 'resolved' ||
            reportDetail.report.status === 'dismissed' ? (
              <div className="p-4 rounded-2xl bg-[#FAF7F5] border border-[#EDE4E1] text-xs space-y-1">
                <div className="font-bold text-[#231817]">
                  {reportDetail.report.status === 'resolved' ? 'Resolved' : 'Dismissed'} on{' '}
                  {formatDateTimeWithTz(reportDetail.report.resolvedAt)}
                </div>
                <div className="text-[#786665]">
                  <span className="font-semibold text-[#231817]">Admin Notes: </span>
                  {reportDetail.report.adminNotes || 'None'}
                </div>
                {reportDetail.report.resolvedBy && (
                  <div className="text-[11px] text-[#9A8785]">
                    By: {reportDetail.report.resolvedBy.email}
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#EDE4E1]">
                <button
                  type="button"
                  onClick={() => openResolveModal(reportDetail.report, 'dismiss')}
                  className="px-4 py-2 rounded-xl border border-[#EDE4E1] text-xs font-semibold text-[#786665] hover:bg-[#FAF7F5] flex items-center gap-1.5 cursor-pointer"
                >
                  <XCircle className="w-4 h-4" />
                  Dismiss Report
                </button>
                <button
                  type="button"
                  onClick={() => openResolveModal(reportDetail.report, 'resolve')}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Resolve Report
                </button>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Resolve / Dismiss Action Modal */}
      <Modal
        isOpen={!!resolveModalReport}
        onClose={() => {
          setResolveModalReport(null);
          resetResolveForm();
        }}
        title={
          resolveAction === 'resolve'
            ? `Resolve Report #${resolveModalReport?._id?.slice(-6)}`
            : `Dismiss Report #${resolveModalReport?._id?.slice(-6)}`
        }
        subtitle={
          resolveAction === 'resolve'
            ? 'Document resolution steps and optionally suspend the reported user.'
            : 'Document why this report was dismissed (false alarm or insufficient evidence).'
        }
        size="md"
      >
        <form onSubmit={handleResolveSubmit(onConfirmResolve)} className="space-y-4">
          <div>
            <label htmlFor="admin-notes" className="block text-xs font-bold text-[#231817] mb-1.5">
              Admin Action Notes *
            </label>
            <textarea
              id="admin-notes"
              rows={4}
              {...registerResolve('adminNotes')}
              placeholder={
                resolveAction === 'resolve'
                  ? 'e.g., Confirmed harassment in chat thread. User warned or suspended.'
                  : 'e.g., Reviewed conversation context, no violation found.'
              }
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF7F5] border border-[#EDE4E1] text-sm text-[#231817] placeholder:text-[#9A8785] focus:outline-none focus:border-[#FF644E]"
            />
            {resolveErrors.adminNotes && (
              <p className="text-xs font-medium text-rose-600 mt-1">
                {resolveErrors.adminNotes.message}
              </p>
            )}
          </div>

          {resolveAction === 'resolve' &&
            resolveModalReport?.reportedUserId &&
            !resolveModalReport.reportedUserId.isDeactivatedByAdmin && (
              <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200 flex items-start gap-3">
                <input
                  id="suspend-user-checkbox"
                  type="checkbox"
                  checked={suspendUserValue}
                  onChange={(e) => setResolveValue('suspendUser', e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-[#FF644E] rounded cursor-pointer"
                />
                <label htmlFor="suspend-user-checkbox" className="cursor-pointer space-y-0.5">
                  <div className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                    <Ban className="w-3.5 h-3.5 text-amber-700" />
                    Suspend Reported User Immediately
                  </div>
                  <p className="text-[11px] text-amber-800 leading-relaxed">
                    Logs {resolveModalReport.reportedUserId.name || 'the user'} out of all devices and hides their profile &amp; posts.
                  </p>
                </label>
              </div>
            )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                setResolveModalReport(null);
                resetResolveForm();
              }}
              className="px-4 py-2 rounded-xl border border-[#EDE4E1] text-xs font-semibold text-[#786665] hover:bg-[#FAF7F5] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={resolveMutation.isPending}
              className={cn(
                'px-4 py-2 rounded-xl text-white text-xs font-semibold flex items-center gap-2 cursor-pointer disabled:opacity-50',
                resolveAction === 'resolve'
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : 'bg-[#231817] hover:bg-[#3A2928]'
              )}
            >
              {resolveMutation.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {resolveAction === 'resolve' ? 'Confirm Resolution' : 'Confirm Dismissal'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Standalone Block User Modal from Report Detail */}
      <Modal
        isOpen={!!blockUserTarget}
        onClose={() => {
          setBlockUserTarget(null);
          resetBlockForm();
        }}
        title={`Block ${blockUserTarget?.name || blockUserTarget?.email || 'User'}`}
        subtitle="Suspend this account immediately across all devices."
        size="sm"
      >
        <form onSubmit={handleBlockSubmit(onConfirmBlockUser)} className="space-y-4">
          <div>
            <label htmlFor="report-block-reason" className="block text-xs font-bold text-[#231817] mb-1.5">
              Suspension Reason (optional)
            </label>
            <textarea
              id="report-block-reason"
              rows={3}
              {...registerBlock('reason')}
              placeholder="e.g., Harassment in reported chat..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF7F5] border border-[#EDE4E1] text-sm text-[#231817] focus:outline-none focus:border-[#FF644E]"
            />
            {blockErrors.reason && (
              <p className="text-xs font-medium text-rose-600 mt-1">{blockErrors.reason.message}</p>
            )}
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setBlockUserTarget(null);
                resetBlockForm();
              }}
              className="px-4 py-2 rounded-xl border border-[#EDE4E1] text-xs font-semibold text-[#786665] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={blockUserMutation.isPending}
              className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {blockUserMutation.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Block User
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export default function ReportsPage() {
  return (
    <Suspense fallback={<div className="p-8 text-xs text-[#786665]">Loading reports...</div>}>
      <ReportsPageContent />
    </Suspense>
  );
}
