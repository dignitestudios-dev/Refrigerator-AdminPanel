// src/app/dashboard/audit-logs/page.tsx
'use client';

import React, { useState, Suspense } from 'react';
import { useQuery } from '@tanstack/react-query';
import { History, Filter, X, Eye } from 'lucide-react';
import { auditLogsApi } from '@/lib/api/client';
import { AuditEntityType, AuditLogEntry } from '@/types/api';
import { Header } from '@/components/layout/header';
import { DataTable, Column } from '@/components/common/data-table';
import { Modal } from '@/components/common/modal';
import { useDebounce } from '@/lib/hooks/use-debounce';
import { formatDateTimeWithTz, getBrowserTimezone } from '@/lib/utils';
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui/select';

const ACTION_GROUPS = [
  { value: 'admin', label: 'Group: Admin & Auth (admin.*)' },
  { value: 'user', label: 'Group: Users (user.*)' },
  { value: 'post', label: 'Group: Posts (post.*)' },
  { value: 'comment', label: 'Group: Comments (comment.*)' },
  { value: 'notification', label: 'Group: Notifications (notification.*)' },
  { value: 'report', label: 'Group: Reports (report.*)' },
];

function AuditLogsContent() {
  const [page, setPage] = useState(1);
  const limit = 20;
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 400);
  const [actionFilter, setActionFilter] = useState<string>('all');
  const [entityTypeFilter, setEntityTypeFilter] = useState<'all' | AuditEntityType>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [selectedLog, setSelectedLog] = useState<AuditLogEntry | null>(null);

  const timezone = getBrowserTimezone();

  const { data: actionsList = [] } = useQuery({
    queryKey: ['auditActions'],
    queryFn: () => auditLogsApi.getActions(),
    staleTime: 5 * 60 * 1000,
  });

  const {
    data: logsData,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: [
      'auditLogs',
      page,
      limit,
      debouncedSearch,
      actionFilter,
      entityTypeFilter,
      dateFrom,
      dateTo,
      timezone,
    ],
    queryFn: () =>
      auditLogsApi.getLogs({
        page,
        limit,
        search: debouncedSearch || undefined,
        action: actionFilter !== 'all' ? actionFilter : undefined,
        entityType: entityTypeFilter !== 'all' ? entityTypeFilter : undefined,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        timezone: dateFrom || dateTo ? timezone : undefined,
      }),
  });

  const hasActiveFilters =
    search !== '' ||
    actionFilter !== 'all' ||
    entityTypeFilter !== 'all' ||
    dateFrom !== '' ||
    dateTo !== '';

  const handleClearFilters = () => {
    setSearch('');
    setActionFilter('all');
    setEntityTypeFilter('all');
    setDateFrom('');
    setDateTo('');
    setPage(1);
  };

  const columns: Column<AuditLogEntry>[] = [
    {
      header: 'Action',
      render: (log) => (
        <div className="space-y-0.5">
          <span className="inline-flex px-2 py-0.5 rounded-md bg-[#FFF3F0] border border-[#FFD5CC]/70 text-[#D93D26] font-mono text-[11px] font-semibold">
            {log.action}
          </span>
          <div className="text-xs font-semibold text-[#231817]">{log.summary}</div>
        </div>
      ),
    },
    {
      header: 'Admin',
      render: (log) => (
        <div className="min-w-0">
          <div className="text-xs font-semibold text-[#231817] truncate">
            {log.admin?.name || log.admin?.email || 'System'}
          </div>
          {log.admin?.name && (
            <div className="text-[11px] text-[#786665] truncate">{log.admin.email}</div>
          )}
        </div>
      ),
    },
    {
      header: 'Target',
      render: (log) => (
        <div className="min-w-0">
          {log.entityType ? (
            <>
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#9A8785]">
                {log.entityType}
              </span>
              <div className="text-xs font-medium text-[#231817] truncate max-w-[200px]">
                {log.entityLabel || log.entityId || '—'}
              </div>
            </>
          ) : (
            <span className="text-xs text-[#9A8785]">—</span>
          )}
        </div>
      ),
    },
    {
      header: 'Timestamp',
      render: (log) => (
        <span className="text-xs text-[#786665] whitespace-nowrap">
          {formatDateTimeWithTz(log.createdAt)}
        </span>
      ),
    },
    {
      header: 'Details',
      headerClassName: 'text-right',
      className: 'text-right',
      render: (log) => (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setSelectedLog(log);
          }}
          className="p-2 rounded-xl text-[#786665] hover:text-[#231817] hover:bg-[#FAF7F5] transition-colors cursor-pointer"
          title="Inspect Log Details"
        >
          <Eye className="w-4 h-4" />
        </button>
      ),
    },
  ];

  const errorMessage =
    (error as { response?: { data?: { message?: string } } })?.response?.data?.message ||
    'Unable to load audit logs.';

  return (
    <div className="flex-1 flex flex-col min-w-0">
      <Header
        title="Audit Logs"
        subtitle="Append-only trail of state-changing admin actions and sign-in events."
      />

      <main className="p-6 sm:p-8 space-y-6 max-w-7xl">
        <DataTable<AuditLogEntry>
          columns={columns}
          data={logsData?.logs || []}
          keyExtractor={(item) => item._id}
          isLoading={isLoading}
          isError={isError}
          errorMessage={errorMessage}
          onRetry={() => refetch()}
          search={search}
          onSearchChange={(val) => {
            setSearch(val);
            setPage(1);
          }}
          searchPlaceholder="Search summary, target label, or admin email..."
          filterSlot={
            <>
              <Select
                value={actionFilter}
                onValueChange={(val) => {
                  setActionFilter(val);
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-52 h-10 bg-[#FAF7F5] border-[#EDE4E1] rounded-xl text-xs font-semibold">
                  <div className="flex items-center gap-1.5 truncate">
                    <Filter className="w-3.5 h-3.5 text-[#9A8785] shrink-0" />
                    <SelectValue placeholder="All Actions" />
                  </div>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Actions</SelectItem>
                  {ACTION_GROUPS.map((g) => (
                    <SelectItem key={g.value} value={g.value}>
                      {g.label}
                    </SelectItem>
                  ))}
                  {actionsList.map((act) => (
                    <SelectItem key={act} value={act}>
                      {act}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select
                value={entityTypeFilter}
                onValueChange={(val) => {
                  setEntityTypeFilter(val as 'all' | AuditEntityType);
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-40 h-10 bg-[#FAF7F5] border-[#EDE4E1] rounded-xl text-xs font-semibold">
                  <SelectValue placeholder="All Entities" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Entities</SelectItem>
                  <SelectItem value="user">User</SelectItem>
                  <SelectItem value="post">Post</SelectItem>
                  <SelectItem value="comment">Comment</SelectItem>
                  <SelectItem value="notification">Notification</SelectItem>
                  <SelectItem value="report">Report</SelectItem>
                  <SelectItem value="admin">Admin</SelectItem>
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
                  className="h-10 px-3 rounded-xl bg-[#FAF7F5] border border-[#EDE4E1] text-xs font-semibold text-[#231817] focus:outline-none focus:border-[#FF644E]"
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
                  className="h-10 px-3 rounded-xl bg-[#FAF7F5] border border-[#EDE4E1] text-xs font-semibold text-[#231817] focus:outline-none focus:border-[#FF644E]"
                />
              </div>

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
          pagination={logsData?.pagination}
          onPageChange={setPage}
          emptyTitle="No audit logs found"
          emptyMessage="No admin actions match your current filters."
          emptyIcon={History}
          onRowClick={(log) => setSelectedLog(log)}
        />
      </main>

      <Modal
        isOpen={!!selectedLog}
        onClose={() => setSelectedLog(null)}
        title="Audit Log Entry"
        subtitle={selectedLog ? formatDateTimeWithTz(selectedLog.createdAt) : ''}
        size="md"
      >
        {selectedLog && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3 p-4 rounded-2xl bg-[#FAF7F5] border border-[#EDE4E1]">
              <div>
                <div className="text-[#786665] font-semibold">Action</div>
                <div className="font-mono font-bold text-[#D93D26] mt-0.5">{selectedLog.action}</div>
              </div>
              <div>
                <div className="text-[#786665] font-semibold">IP Address</div>
                <div className="font-mono text-[#231817] mt-0.5">{selectedLog.ip || '—'}</div>
              </div>
              <div>
                <div className="text-[#786665] font-semibold">Admin</div>
                <div className="font-semibold text-[#231817] mt-0.5">
                  {selectedLog.admin?.name ? `${selectedLog.admin.name} (${selectedLog.admin.email})` : selectedLog.admin?.email || '—'}
                </div>
              </div>
              <div>
                <div className="text-[#786665] font-semibold">Target</div>
                <div className="font-semibold text-[#231817] mt-0.5 break-words">
                  {selectedLog.entityType ? `${selectedLog.entityType}: ${selectedLog.entityLabel || selectedLog.entityId || '—'}` : '—'}
                </div>
              </div>
            </div>

            <div>
              <div className="text-[#786665] font-semibold mb-1">Summary</div>
              <div className="p-3 rounded-xl bg-white border border-[#EDE4E1] font-medium text-[#231817]">
                {selectedLog.summary}
              </div>
            </div>

            {selectedLog.details && (
              <div>
                <div className="text-[#786665] font-semibold mb-1">Details</div>
                <pre className="p-3 rounded-xl bg-[#231817] text-[#FAF7F5] font-mono text-[11px] overflow-x-auto">
                  {JSON.stringify(selectedLog.details, null, 2)}
                </pre>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}

export default function AuditLogsPage() {
  return (
    <Suspense fallback={<div className="p-8 text-xs text-[#786665]">Loading audit logs...</div>}>
      <AuditLogsContent />
    </Suspense>
  );
}
