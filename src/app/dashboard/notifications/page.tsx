// src/app/dashboard/notifications/page.tsx
'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Bell,
  Plus,
  Send,
  Clock,
  FileText,
  XCircle,
  Trash2,
  Eye,
  MoreHorizontal,
  Users,
  CalendarClock,
  Loader2,
  X,
  Pencil,
  AlertTriangle,
  Search,
  BarChart3,
} from 'lucide-react';
import { notificationsApi, usersApi } from '@/lib/api/client';
import { AdminNotification, Audience, NotificationStatus, UserStub } from '@/types/api';
import { Header } from '@/components/layout/header';
import { DataTable, Column } from '@/components/common/data-table';
import { Badge } from '@/components/common/badge';
import { Modal } from '@/components/common/modal';
import { ConfirmationModal } from '@/components/common/confirmation-modal';
import { DetailSkeleton } from '@/components/common/skeleton';
import { useToast } from '@/lib/context/toast-context';
import { useDebounce } from '@/lib/hooks/use-debounce';
import { formatDateTimeWithTz, capitalize, cn } from '@/lib/utils';
import { notificationSchema, NotificationFormData } from '@/lib/validations/notification-schema';
import { DateTimePicker } from '@/components/ui/date-time-picker';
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

function CustomUsersPicker({
  selectedUsers,
  onChange,
}: {
  selectedUsers: UserStub[];
  onChange: (next: UserStub[]) => void;
}) {
  const [userSearch, setUserSearch] = useState('');
  const debouncedUserSearch = useDebounce(userSearch, 300);

  const { data: usersData, isLoading } = useQuery({
    queryKey: ['notifUserPicker', debouncedUserSearch],
    queryFn: () =>
      usersApi.getUsers({
        page: 1,
        limit: 8,
        search: debouncedUserSearch || undefined,
        isDeactivatedByAdmin: 'false',
      }),
  });

  const selectedIds = new Set(selectedUsers.map((u) => u._id));

  const toggleUser = (u: UserStub) => {
    if (selectedIds.has(u._id)) {
      onChange(selectedUsers.filter((s) => s._id !== u._id));
    } else {
      onChange([...selectedUsers, u]);
    }
  };

  return (
    <div className="space-y-2.5 p-3.5 rounded-2xl bg-[#FAF7F5] border border-[#EDE4E1]">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold text-[#231817]">
          Select Custom Recipients ({selectedUsers.length} selected)
        </span>
      </div>

      {selectedUsers.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {selectedUsers.map((u) => (
            <span
              key={u._id}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-[#FFD5CC] text-[11px] font-semibold text-[#231817]"
            >
              <span>{u.name || `@${u.username || 'user'}`}</span>
              <button
                type="button"
                onClick={() => toggleUser(u)}
                className="text-[#9A8785] hover:text-rose-600 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      <div className="relative">
        <Search className="w-3.5 h-3.5 text-[#9A8785] absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={userSearch}
          onChange={(e) => setUserSearch(e.target.value)}
          placeholder="Search users by name, username, or email..."
          className="w-full pl-8 pr-3 py-2 rounded-xl bg-white border border-[#EDE4E1] text-xs text-[#231817] focus:outline-none focus:border-[#FF644E]"
        />
      </div>

      <div className="max-h-36 overflow-y-auto space-y-1">
        {isLoading ? (
          <p className="text-[11px] text-[#786665] py-2 text-center">Searching users...</p>
        ) : usersData?.users && usersData.users.length > 0 ? (
          usersData.users.map((u) => {
            const isSelected = selectedIds.has(u._id);
            return (
              <button
                key={u._id}
                type="button"
                onClick={() =>
                  toggleUser({
                    _id: u._id,
                    name: u.name,
                    username: u.username,
                    profilePicture: u.profilePicture,
                  })
                }
                className={cn(
                  'w-full px-3 py-1.5 rounded-xl text-left text-xs flex items-center justify-between transition-colors cursor-pointer',
                  isSelected
                    ? 'bg-[#FFF3F0] text-[#D93D26] font-semibold'
                    : 'bg-white hover:bg-[#FFF8F6] text-[#231817]'
                )}
              >
                <span className="truncate">
                  {u.name || u.email} <span className="text-[#786665]">(@{u.username || 'user'})</span>
                </span>
                <span className="text-[10px] font-bold shrink-0 ml-2">
                  {isSelected ? 'Selected' : 'Add'}
                </span>
              </button>
            );
          })
        ) : (
          <p className="text-[11px] text-[#9A8785] py-2 text-center">No matching users.</p>
        )}
      </div>
    </div>
  );
}

function NotificationsPageContent() {
  const queryClient = useQueryClient();
  const { success, error: toastError } = useToast();

  // Pagination, Filters & Sorting
  const [page, setPage] = useState(1);
  const limit = 10;
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 400);
  const [statusFilter, setStatusFilter] = useState<'all' | NotificationStatus>('all');
  const [audienceFilter, setAudienceFilter] = useState<'all' | Audience>('all');
  const [sortBy, setSortBy] = useState<'createdAt' | 'scheduledAt'>('createdAt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch]);

  const hasActiveFilters = search !== '' || statusFilter !== 'all' || audienceFilter !== 'all';

  const handleClearFilters = () => {
    setSearch('');
    setStatusFilter('all');
    setAudienceFilter('all');
    setPage(1);
  };

  const handleSort = (key: string) => {
    const validKey = key === 'scheduledAt' ? 'scheduledAt' : 'createdAt';
    if (sortBy === validKey) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(validKey);
      setSortOrder('desc');
    }
    setPage(1);
  };

  // Modals
  const [selectedNotifId, setSelectedNotifId] = useState<string | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingDraftId, setEditingDraftId] = useState<string | null>(null);
  const [selectedCustomUsers, setSelectedCustomUsers] = useState<UserStub[]>([]);
  const [draftAudienceNone, setDraftAudienceNone] = useState(false);

  const [sendDraftTarget, setSendDraftTarget] = useState<AdminNotification | null>(null);
  const [sendDraftMode, setSendDraftMode] = useState<'now' | 'schedule'>('now');
  const [sendDraftDateTime, setSendDraftDateTime] = useState('');

  const [notifToCancel, setNotifToCancel] = useState<AdminNotification | null>(null);
  const [notifToDelete, setNotifToDelete] = useState<AdminNotification | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    control,
    formState: { errors },
  } = useForm<NotificationFormData>({
    resolver: zodResolver(notificationSchema),
    defaultValues: {
      title: '',
      description: '',
      targetAudience: 'active_users',
      createMode: 'now',
      scheduledDateTime: '',
    },
  });

  const createMode = watch('createMode');
  const targetAudience = watch('targetAudience');
  const titleValue = watch('title') || '';
  const descValue = watch('description') || '';

  const {
    data: notificationsData,
    isLoading,
    isError,
    error: listError,
    refetch,
  } = useQuery({
    queryKey: ['notificationsList', page, limit, debouncedSearch, statusFilter, audienceFilter, sortBy, sortOrder],
    queryFn: () =>
      notificationsApi.getNotifications({
        page,
        limit,
        search: debouncedSearch || undefined,
        status: statusFilter !== 'all' ? statusFilter : undefined,
        targetAudience: audienceFilter !== 'all' ? audienceFilter : undefined,
        sortBy,
        sortOrder,
      }),
  });

  const {
    data: notifDetail,
    isLoading: isDetailLoading,
    isError: isDetailError,
    refetch: refetchDetail,
  } = useQuery({
    queryKey: ['notificationDetail', selectedNotifId],
    queryFn: () => notificationsApi.getNotificationDetail(selectedNotifId!),
    enabled: !!selectedNotifId,
  });

  // Open Edit Draft Modal by fetching detail first for customUsersInfo
  const openEditDraft = async (n: AdminNotification) => {
    try {
      const detail = await notificationsApi.getNotificationDetail(n._id);
      setEditingDraftId(detail._id);
      reset({
        title: detail.title,
        description: detail.description,
        targetAudience: detail.targetAudience || 'active_users',
        createMode: 'draft',
        scheduledDateTime: '',
      });
      setDraftAudienceNone(detail.targetAudience === null);
      setSelectedCustomUsers(detail.customUsersInfo || []);
      setIsCreateOpen(true);
    } catch {
      toastError('Unable to load draft details for editing.');
    }
  };

  const openCreateNew = () => {
    setEditingDraftId(null);
    setDraftAudienceNone(false);
    setSelectedCustomUsers([]);
    reset({
      title: '',
      description: '',
      targetAudience: 'active_users',
      createMode: 'now',
      scheduledDateTime: '',
    });
    setIsCreateOpen(true);
  };

  const createMutation = useMutation({
    mutationFn: notificationsApi.createNotification,
    onSuccess: (res) => {
      success(res.message || 'Notification processed successfully');
      setIsCreateOpen(false);
      setSelectedCustomUsers([]);
      reset();
      queryClient.invalidateQueries({ queryKey: ['notificationsList'] });
    },
    onError: (err: unknown) => {
      const axiosErr = err as { response?: { data?: { message?: string; error?: { message: string }[] } } };
      const msg =
        axiosErr?.response?.data?.error?.[0]?.message ||
        axiosErr?.response?.data?.message ||
        'Failed to create notification';
      toastError(msg);
    },
  });

  const updateDraftMutation = useMutation({
    mutationFn: ({ id, body }: { id: string; body: Parameters<typeof notificationsApi.updateDraft>[1] }) =>
      notificationsApi.updateDraft(id, body),
    onSuccess: (res) => {
      success(res.message || 'Draft updated');
      setIsCreateOpen(false);
      setEditingDraftId(null);
      setSelectedCustomUsers([]);
      reset();
      queryClient.invalidateQueries({ queryKey: ['notificationsList'] });
      queryClient.invalidateQueries({ queryKey: ['notificationDetail'] });
    },
    onError: (err: unknown) => {
      const axiosErr = err as { response?: { data?: { message?: string; error?: { message: string }[] } } };
      const msg =
        axiosErr?.response?.data?.error?.[0]?.message ||
        axiosErr?.response?.data?.message ||
        'Failed to update draft';
      toastError(msg);
    },
  });

  const sendDraftMutation = useMutation({
    mutationFn: ({ id, scheduledAt }: { id: string; scheduledAt?: string }) =>
      notificationsApi.sendDraft(id, scheduledAt ? { scheduledAt } : undefined),
    onSuccess: (res) => {
      success(res.message || 'Notification sent');
      setSendDraftTarget(null);
      setSendDraftDateTime('');
      queryClient.invalidateQueries({ queryKey: ['notificationsList'] });
      queryClient.invalidateQueries({ queryKey: ['notificationDetail'] });
    },
    onError: (err: unknown) => {
      const axiosErr = err as {
        response?: { status?: number; data?: { message?: string; error?: { message: string }[] } };
      };
      const msg =
        axiosErr?.response?.data?.error?.[0]?.message ||
        axiosErr?.response?.data?.message ||
        'Failed to send draft';
      toastError(msg);
      if (axiosErr?.response?.status === 400) {
        queryClient.invalidateQueries({ queryKey: ['notificationsList'] });
      }
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (id: string) => notificationsApi.cancelNotification(id),
    onSuccess: (res) => {
      success(res.message || 'Scheduled notification cancelled');
      setNotifToCancel(null);
      queryClient.invalidateQueries({ queryKey: ['notificationsList'] });
      queryClient.invalidateQueries({ queryKey: ['notificationDetail'] });
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Failed to cancel notification';
      toastError(msg);
    },
  });

  const deleteDraftMutation = useMutation({
    mutationFn: (id: string) => notificationsApi.deleteDraft(id),
    onSuccess: (res) => {
      success(res.message || 'Draft deleted');
      setNotifToDelete(null);
      queryClient.invalidateQueries({ queryKey: ['notificationsList'] });
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Failed to delete draft';
      toastError(msg);
    },
  });

  const onSubmitBroadcast = (formData: NotificationFormData) => {
    const trimmedTitle = formData.title.trim();
    const trimmedDesc = formData.description.trim();

    if (editingDraftId) {
      const audienceVal: Audience | null = draftAudienceNone ? null : (formData.targetAudience ?? null);
      if (audienceVal === 'custom' && selectedCustomUsers.length === 0) {
        toastError('Please select at least one recipient for a custom audience.');
        return;
      }
      updateDraftMutation.mutate({
        id: editingDraftId,
        body: {
          title: trimmedTitle,
          description: trimmedDesc,
          targetAudience: audienceVal,
          ...(audienceVal === 'custom' ? { customUsers: selectedCustomUsers.map((u) => u._id) } : {}),
        },
      });
      return;
    }

    if (formData.createMode === 'draft') {
      createMutation.mutate({
        title: trimmedTitle,
        description: trimmedDesc,
        saveAsDraft: true,
        ...(!draftAudienceNone && formData.targetAudience
          ? {
              targetAudience: formData.targetAudience,
              ...(formData.targetAudience === 'custom' && selectedCustomUsers.length > 0
                ? { customUsers: selectedCustomUsers.map((u) => u._id) }
                : {}),
            }
          : {}),
      });
      return;
    }

    if (formData.targetAudience === 'custom' && selectedCustomUsers.length === 0) {
      toastError('Please select at least one recipient for a custom audience.');
      return;
    }

    const customIds =
      formData.targetAudience === 'custom' ? selectedCustomUsers.map((u) => u._id) : undefined;

    if (formData.createMode === 'schedule') {
      const localDate = new Date(formData.scheduledDateTime!);
      const isoUtc = localDate.toISOString();
      createMutation.mutate({
        title: trimmedTitle,
        description: trimmedDesc,
        targetAudience: formData.targetAudience,
        customUsers: customIds,
        scheduledAt: isoUtc,
      });
    } else {
      createMutation.mutate({
        title: trimmedTitle,
        description: trimmedDesc,
        targetAudience: formData.targetAudience,
        customUsers: customIds,
      });
    }
  };

  const handleConfirmSendDraft = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sendDraftTarget) return;
    if (sendDraftMode === 'schedule') {
      if (!sendDraftDateTime) {
        toastError('Please pick a future date and time.');
        return;
      }
      const d = new Date(sendDraftDateTime);
      if (isNaN(d.getTime()) || d.getTime() <= Date.now()) {
        toastError('Scheduled time must be in the future.');
        return;
      }
      sendDraftMutation.mutate({ id: sendDraftTarget._id, scheduledAt: d.toISOString() });
    } else {
      sendDraftMutation.mutate({ id: sendDraftTarget._id });
    }
  };

  const columns: Column<AdminNotification>[] = [
    {
      header: 'Broadcast Message',
      render: (n) => (
        <div className="max-w-md space-y-1">
          <div className="font-bold text-xs text-[#231817] truncate">{n.title}</div>
          <p className="text-xs text-[#786665] line-clamp-1">{n.description}</p>
        </div>
      ),
    },
    {
      header: 'Audience',
      render: (n) => (
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#786665]">
          <Users className="w-3.5 h-3.5 text-[#FF644E]" />
          <span>
            {n.targetAudience === 'active_users'
              ? 'Active Users'
              : n.targetAudience === 'custom'
                ? 'Custom'
                : 'Unset (Draft)'}
          </span>
        </div>
      ),
    },
    {
      header: 'Status',
      render: (n) => <Badge variant={n.status}>{capitalize(n.status)}</Badge>,
    },
    {
      header: 'Timing',
      sortable: true,
      sortKey: 'scheduledAt',
      render: (n) => {
        if (n.status === 'sent' && n.sentAt) {
          return (
            <div className="text-[11px] text-[#786665] whitespace-nowrap">
              <span className="font-semibold text-emerald-700 block">Sent:</span>
              {formatDateTimeWithTz(n.sentAt)}
            </div>
          );
        }
        if (n.status === 'scheduled' && n.scheduledAt) {
          return (
            <div className="text-[11px] text-[#786665] whitespace-nowrap">
              <span className="font-semibold text-amber-700 block">Scheduled:</span>
              {formatDateTimeWithTz(n.scheduledAt)}
            </div>
          );
        }
        return (
          <span className="text-[11px] text-[#9A8785] whitespace-nowrap">
            {formatDateTimeWithTz(n.createdAt)}
          </span>
        );
      },
    },
    {
      header: 'Actions',
      headerClassName: 'text-right',
      className: 'text-right',
      render: (n) => (
        <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => setSelectedNotifId(n._id)}
            className="p-2 rounded-xl text-[#786665] hover:text-[#231817] hover:bg-[#FAF7F5] transition-colors cursor-pointer"
            title="View Details"
          >
            <Eye className="w-4 h-4" />
          </button>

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
              <DropdownMenuItem onClick={() => setSelectedNotifId(n._id)}>
                <Eye className="w-4 h-4 mr-2" />
                View Details
              </DropdownMenuItem>

              {n.status === 'draft' && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => openEditDraft(n)}>
                    <Pencil className="w-4 h-4 mr-2" />
                    Edit Draft
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => {
                      setSendDraftTarget(n);
                      setSendDraftMode('now');
                      setSendDraftDateTime('');
                    }}
                    className="text-emerald-700 focus:text-emerald-700"
                  >
                    <Send className="w-4 h-4 mr-2" />
                    Send / Schedule Draft
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    variant="danger"
                    onClick={() => setNotifToDelete(n)}
                    className="text-rose-600 focus:text-rose-600"
                  >
                    <Trash2 className="w-4 h-4 mr-2" />
                    Delete Draft
                  </DropdownMenuItem>
                </>
              )}

              {n.status === 'scheduled' && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    variant="danger"
                    onClick={() => setNotifToCancel(n)}
                    className="text-rose-600 focus:text-rose-600"
                  >
                    <XCircle className="w-4 h-4 mr-2" />
                    Cancel Broadcast
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ),
    },
  ];

  const listErrorMsg =
    (listError as { response?: { data?: { message?: string } } })?.response?.data?.message ||
    'Unable to load notifications.';

  return (
    <div className="flex-1 flex flex-col min-w-0">
      <Header
        title="Notification Broadcasts"
        subtitle="Create, schedule, edit drafts, and monitor delivery of push & in-app announcements."
      />

      <main className="p-6 sm:p-8 space-y-6 max-w-7xl">
        <DataTable<AdminNotification>
          columns={columns}
          data={notificationsData?.notifications || []}
          keyExtractor={(item) => item._id}
          isLoading={isLoading}
          isError={isError}
          errorMessage={listErrorMsg}
          onRetry={() => refetch()}
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search title or description..."
          sortBy={sortBy}
          sortOrder={sortOrder}
          onSort={handleSort}
          filterSlot={
            <>
              <Select
                value={statusFilter}
                onValueChange={(val) => {
                  setStatusFilter(val as 'all' | NotificationStatus);
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-36 h-10 bg-[#FAF7F5] border-[#EDE4E1] rounded-xl text-xs font-semibold">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Statuses</SelectItem>
                  <SelectItem value="sent">Sent</SelectItem>
                  <SelectItem value="scheduled">Scheduled</SelectItem>
                  <SelectItem value="draft">Draft</SelectItem>
                  <SelectItem value="cancelled">Cancelled</SelectItem>
                </SelectContent>
              </Select>

              <Select
                value={audienceFilter}
                onValueChange={(val) => {
                  setAudienceFilter(val as 'all' | Audience);
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-36 h-10 bg-[#FAF7F5] border-[#EDE4E1] rounded-xl text-xs font-semibold">
                  <SelectValue placeholder="Audience" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Audiences</SelectItem>
                  <SelectItem value="active_users">Active Users</SelectItem>
                  <SelectItem value="custom">Custom Users</SelectItem>
                </SelectContent>
              </Select>

              <Select
                value={`${sortBy}:${sortOrder}`}
                onValueChange={(val) => {
                  const [sb, so] = val.split(':') as ['createdAt' | 'scheduledAt', 'asc' | 'desc'];
                  setSortBy(sb);
                  setSortOrder(so);
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-44 h-10 bg-[#FAF7F5] border-[#EDE4E1] rounded-xl text-xs font-semibold">
                  <SelectValue placeholder="Sort by" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="createdAt:desc">Created (Newest)</SelectItem>
                  <SelectItem value="createdAt:asc">Created (Oldest)</SelectItem>
                  <SelectItem value="scheduledAt:desc">Scheduled (Newest)</SelectItem>
                  <SelectItem value="scheduledAt:asc">Scheduled (Oldest)</SelectItem>
                </SelectContent>
              </Select>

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
          actionSlot={
            <button
              type="button"
              onClick={openCreateNew}
              className="px-4 py-2.5 rounded-xl bg-[#FF644E] hover:bg-[#F04730] text-white text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              New Broadcast
            </button>
          }
          pagination={notificationsData?.pagination}
          onPageChange={setPage}
          emptyTitle="No notifications found"
          emptyMessage="No broadcast notifications match your search or filter criteria."
          emptyIcon={Bell}
          onRowClick={(n) => setSelectedNotifId(n._id)}
        />
      </main>

      {/* Create / Edit Draft Modal */}
      <Modal
        isOpen={isCreateOpen}
        onClose={() => {
          setIsCreateOpen(false);
          setEditingDraftId(null);
          reset();
        }}
        title={editingDraftId ? 'Edit Draft Broadcast' : 'Create Broadcast'}
        subtitle={
          editingDraftId
            ? 'Update this saved draft before sending or scheduling it.'
            : 'Send immediately, schedule for later, or save as a draft.'
        }
        size="md"
      >
        <form onSubmit={handleSubmit(onSubmitBroadcast)} className="space-y-4">
          {!editingDraftId && (
            <div className="grid grid-cols-3 gap-2 p-1 rounded-2xl bg-[#FAF7F5] border border-[#EDE4E1]">
              <button
                type="button"
                onClick={() => setValue('createMode', 'now')}
                className={cn(
                  'py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer',
                  createMode === 'now'
                    ? 'bg-white text-[#FF644E] shadow-xs'
                    : 'text-[#786665] hover:text-[#231817]'
                )}
              >
                <Send className="w-3.5 h-3.5" />
                Send Now
              </button>
              <button
                type="button"
                onClick={() => setValue('createMode', 'schedule')}
                className={cn(
                  'py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer',
                  createMode === 'schedule'
                    ? 'bg-white text-[#F5A623] shadow-xs'
                    : 'text-[#786665] hover:text-[#231817]'
                )}
              >
                <CalendarClock className="w-3.5 h-3.5" />
                Schedule
              </button>
              <button
                type="button"
                onClick={() => setValue('createMode', 'draft')}
                className={cn(
                  'py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer',
                  createMode === 'draft'
                    ? 'bg-white text-[#231817] shadow-xs'
                    : 'text-[#786665] hover:text-[#231817]'
                )}
              >
                <FileText className="w-3.5 h-3.5" />
                Save Draft
              </button>
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="notif-title" className="text-xs font-bold text-[#231817]">
                Title *
              </label>
              <span
                className={cn(
                  'text-[11px] font-semibold',
                  titleValue.length > 90 ? 'text-amber-600' : 'text-[#9A8785]'
                )}
              >
                {titleValue.length}/100
              </span>
            </div>
            <input
              id="notif-title"
              type="text"
              maxLength={100}
              {...register('title')}
              placeholder="e.g., Weekend Fridge Challenge!"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF7F5] border border-[#EDE4E1] text-sm text-[#231817] placeholder:text-[#9A8785] focus:outline-none focus:border-[#FF644E]"
            />
            {errors.title && (
              <p className="text-xs font-medium text-rose-600 mt-1">{errors.title.message}</p>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="notif-desc" className="text-xs font-bold text-[#231817]">
                Message Body *
              </label>
              <span
                className={cn(
                  'text-[11px] font-semibold',
                  descValue.length > 450 ? 'text-amber-600' : 'text-[#9A8785]'
                )}
              >
                {descValue.length}/500
              </span>
            </div>
            <textarea
              id="notif-desc"
              rows={4}
              maxLength={500}
              {...register('description')}
              placeholder="Write the message users will see in-app and via push..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF7F5] border border-[#EDE4E1] text-sm text-[#231817] placeholder:text-[#9A8785] focus:outline-none focus:border-[#FF644E]"
            />
            {errors.description && (
              <p className="text-xs font-medium text-rose-600 mt-1">{errors.description.message}</p>
            )}
          </div>

          {/* Target Audience */}
          <div>
            <label className="block text-xs font-bold text-[#231817] mb-1.5">
              Target Audience {createMode !== 'draft' && !editingDraftId ? '*' : '(optional for draft)'}
            </label>
            <Select
              value={draftAudienceNone ? 'none' : targetAudience}
              onValueChange={(val) => {
                if (val === 'none') {
                  setDraftAudienceNone(true);
                } else {
                  setDraftAudienceNone(false);
                  setValue('targetAudience', val as Audience);
                }
              }}
            >
              <SelectTrigger className="w-full bg-[#FAF7F5] border-[#EDE4E1] rounded-xl text-xs font-semibold">
                <SelectValue placeholder="Select Target Audience" />
              </SelectTrigger>
              <SelectContent>
                {(createMode === 'draft' || editingDraftId) && (
                  <SelectItem value="none">Not chosen yet (leave unset)</SelectItem>
                )}
                <SelectItem value="active_users">Active Signed-In Users</SelectItem>
                <SelectItem value="custom">Custom Selected Users</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {!draftAudienceNone && targetAudience === 'custom' && (
            <CustomUsersPicker
              selectedUsers={selectedCustomUsers}
              onChange={setSelectedCustomUsers}
            />
          )}

          {/* Schedule Date & Time */}
          {!editingDraftId && createMode === 'schedule' && (
            <div>
              <label className="block text-xs font-bold text-[#231817] mb-1.5">
                Scheduled Delivery (Local Timezone) *
              </label>
              <Controller
                name="scheduledDateTime"
                control={control}
                render={({ field }) => (
                  <DateTimePicker
                    value={field.value || ''}
                    onChange={field.onChange}
                    minDate={new Date()}
                    placeholder="Pick delivery date & time"
                  />
                )}
              />
              {errors.scheduledDateTime && (
                <p className="text-xs font-medium text-rose-600 mt-1">
                  {errors.scheduledDateTime.message}
                </p>
              )}
              <p className="text-[11px] text-[#786665] mt-1 flex items-center gap-1">
                <Clock className="w-3 h-3 text-[#F5A623]" />
                Automatically delivered within ~1 minute of your scheduled UTC time.
              </p>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#EDE4E1]">
            <button
              type="button"
              onClick={() => {
                setIsCreateOpen(false);
                setEditingDraftId(null);
                reset();
              }}
              className="px-4 py-2 rounded-xl border border-[#EDE4E1] text-xs font-semibold text-[#786665] hover:bg-[#FAF7F5] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createMutation.isPending || updateDraftMutation.isPending}
              className="px-4 py-2 rounded-xl bg-[#FF644E] hover:bg-[#F04730] text-white text-xs font-semibold flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {(createMutation.isPending || updateDraftMutation.isPending) && (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              )}
              {editingDraftId
                ? 'Save Draft Changes'
                : createMode === 'now'
                  ? 'Send Now'
                  : createMode === 'schedule'
                    ? 'Schedule Broadcast'
                    : 'Save Draft'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Send / Schedule Draft Modal (§8.8) */}
      <Modal
        isOpen={!!sendDraftTarget}
        onClose={() => setSendDraftTarget(null)}
        title="Send or Schedule Draft"
        subtitle={sendDraftTarget?.title || ''}
        size="sm"
      >
        <form onSubmit={handleConfirmSendDraft} className="space-y-4">
          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#FAF7F5] border border-[#EDE4E1]">
            <button
              type="button"
              onClick={() => setSendDraftMode('now')}
              className={cn(
                'py-2 rounded-lg text-xs font-semibold cursor-pointer',
                sendDraftMode === 'now' ? 'bg-white text-[#FF644E] shadow-xs' : 'text-[#786665]'
              )}
            >
              Send Now
            </button>
            <button
              type="button"
              onClick={() => setSendDraftMode('schedule')}
              className={cn(
                'py-2 rounded-lg text-xs font-semibold cursor-pointer',
                sendDraftMode === 'schedule' ? 'bg-white text-[#F5A623] shadow-xs' : 'text-[#786665]'
              )}
            >
              Schedule
            </button>
          </div>

          {sendDraftMode === 'schedule' && (
            <div>
              <label className="block text-xs font-bold text-[#231817] mb-1.5">
                Scheduled Delivery (Local Timezone) *
              </label>
              <DateTimePicker
                value={sendDraftDateTime}
                onChange={setSendDraftDateTime}
                minDate={new Date()}
                placeholder="Pick delivery date & time"
              />
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setSendDraftTarget(null)}
              className="px-4 py-2 rounded-xl border border-[#EDE4E1] text-xs font-semibold text-[#786665] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={sendDraftMutation.isPending}
              className="px-4 py-2 rounded-xl bg-[#FF644E] hover:bg-[#F04730] text-white text-xs font-semibold flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {sendDraftMutation.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {sendDraftMode === 'now' ? 'Send Immediately' : 'Schedule Draft'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Notification Detail Modal (§8.4 with Delivery Stats) */}
      <Modal
        isOpen={!!selectedNotifId}
        onClose={() => setSelectedNotifId(null)}
        title="Notification Details"
        size="md"
      >
        {isDetailLoading ? (
          <DetailSkeleton />
        ) : isDetailError || !notifDetail ? (
          <div className="p-8 text-center space-y-3">
            <AlertTriangle className="w-8 h-8 text-rose-500 mx-auto" />
            <p className="text-sm font-bold text-[#231817]">Unable to load notification details</p>
            <button
              type="button"
              onClick={() => refetchDetail()}
              className="px-4 py-2 rounded-xl bg-[#FAF7F5] border border-[#EDE4E1] text-xs font-semibold cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <Badge variant={notifDetail.status}>{capitalize(notifDetail.status)}</Badge>
              <span className="text-[11px] text-[#786665] font-mono">ID: {notifDetail._id}</span>
            </div>

            <div className="p-4 rounded-2xl bg-[#FAF7F5] border border-[#EDE4E1] space-y-2">
              <h4 className="font-bold text-base text-[#231817]">{notifDetail.title}</h4>
              <p className="text-xs text-[#786665] leading-relaxed whitespace-pre-wrap">
                {notifDetail.description}
              </p>
            </div>

            {/* Delivery Stats (§8.4) */}
            {notifDetail.status === 'sent' && notifDetail.delivery && (
              <div className="p-4 rounded-2xl bg-emerald-50/50 border border-emerald-200 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-900">
                  <BarChart3 className="w-4 h-4 text-emerald-600" />
                  Delivery Summary
                </div>
                <div className="text-xs text-[#231817] font-medium flex flex-wrap items-center gap-1.5">
                  <span>Sent to {notifDetail.delivery.recipientCount} users</span>
                  <span>·</span>
                  <span>
                    {notifDetail.delivery.readCount} opened (
                    {notifDetail.delivery.recipientCount > 0
                      ? Math.round(
                          (notifDetail.delivery.readCount / notifDetail.delivery.recipientCount) * 100
                        )
                      : 0}
                    %)
                  </span>
                  {notifDetail.delivery.push !== null && (
                    <>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1">
                        push {notifDetail.delivery.push.succeeded}/{notifDetail.delivery.push.attempted}{' '}
                        delivered
                        {notifDetail.delivery.push.failed > 0 && (
                          <span
                            title={`${notifDetail.delivery.push.failed} push delivery failure(s)`}
                            className="text-amber-600 inline-flex items-center"
                          >
                            <AlertTriangle className="w-3.5 h-3.5" />
                          </span>
                        )}
                      </span>
                    </>
                  )}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-white border border-[#EDE4E1]">
                <span className="text-[#786665] font-semibold block mb-0.5">Audience</span>
                <span className="font-bold text-[#231817]">
                  {notifDetail.targetAudience === 'active_users'
                    ? 'Active Signed-In Users'
                    : notifDetail.targetAudience === 'custom'
                      ? `Custom (${notifDetail.customUsersCount ?? notifDetail.customUsersInfo?.length ?? 0} users)`
                      : 'Not set (Draft)'}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-white border border-[#EDE4E1]">
                <span className="text-[#786665] font-semibold block mb-0.5">
                  {notifDetail.status === 'sent'
                    ? 'Sent At'
                    : notifDetail.status === 'scheduled'
                      ? 'Scheduled At'
                      : 'Created At'}
                </span>
                <span className="font-bold text-[#231817]">
                  {formatDateTimeWithTz(
                    notifDetail.sentAt || notifDetail.scheduledAt || notifDetail.createdAt
                  )}
                </span>
              </div>
            </div>

            {notifDetail.targetAudience === 'custom' &&
              notifDetail.customUsersInfo &&
              notifDetail.customUsersInfo.length > 0 && (
                <div>
                  <div className="text-xs font-bold text-[#786665] mb-1.5">
                    Selected Recipients
                  </div>
                  <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
                    {notifDetail.customUsersInfo.map((u) => (
                      <span
                        key={u._id}
                        className="px-2.5 py-1 rounded-full bg-[#FAF7F5] border border-[#EDE4E1] text-[11px] font-medium text-[#231817]"
                      >
                        {u.name || `@${u.username || u._id.slice(-6)}`}
                      </span>
                    ))}
                  </div>
                </div>
              )}
          </div>
        )}
      </Modal>

      {/* Cancel Scheduled Confirmation */}
      <ConfirmationModal
        isOpen={!!notifToCancel}
        onClose={() => setNotifToCancel(null)}
        onConfirm={() => {
          if (notifToCancel) cancelMutation.mutate(notifToCancel._id);
        }}
        title="Cancel Scheduled Broadcast?"
        description={`Are you sure you want to cancel "${notifToCancel?.title || ''}"? It will not be delivered to any users.`}
        confirmLabel="Cancel Broadcast"
        confirmVariant="danger"
        isLoading={cancelMutation.isPending}
      />

      {/* Delete Draft Confirmation */}
      <ConfirmationModal
        isOpen={!!notifToDelete}
        onClose={() => setNotifToDelete(null)}
        onConfirm={() => {
          if (notifToDelete) deleteDraftMutation.mutate(notifToDelete._id);
        }}
        title="Delete Draft?"
        description={`Are you sure you want to permanently delete the draft "${notifToDelete?.title || ''}"?`}
        confirmLabel="Delete Draft"
        confirmVariant="danger"
        isLoading={deleteDraftMutation.isPending}
      />
    </div>
  );
}

export default function NotificationsPage() {
  return (
    <Suspense fallback={<div className="p-8 text-xs text-[#786665]">Loading broadcasts...</div>}>
      <NotificationsPageContent />
    </Suspense>
  );
}
