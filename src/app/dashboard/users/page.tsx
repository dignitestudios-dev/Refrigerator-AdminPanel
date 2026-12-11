// src/app/dashboard/users/page.tsx
'use client';

import React, { useState, Suspense } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useSearchParams } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Users,
  Eye,
  Ban,
  CheckCircle,
  Trash2,
  MoreHorizontal,
  ShieldAlert,
  Calendar,
  MapPin,
  Utensils,
  Sparkles,
  HeartHandshake,
  Image as ImageIcon,
  Award,
  AlertTriangle,
  Loader2,
  X,
  MessageSquare,
  Heart,
  History,
  Cake,
  UserX,
} from 'lucide-react';
import { usersApi, auditLogsApi } from '@/lib/api/client';
import { SignUpMethod, UserListItem, UserSortBy } from '@/types/api';
import { Header } from '@/components/layout/header';
import { DataTable, Column } from '@/components/common/data-table';
import { Badge } from '@/components/common/badge';
import { Modal } from '@/components/common/modal';
import { ConfirmationModal } from '@/components/common/confirmation-modal';
import { DetailSkeleton } from '@/components/common/skeleton';
import { PaginationControls } from '@/components/common/pagination-controls';
import { useToast } from '@/lib/context/toast-context';
import { useDebounce } from '@/lib/hooks/use-debounce';
import { formatDateOnly, formatDateTimeWithTz, capitalize, cn, getBrowserTimezone } from '@/lib/utils';
import { actionReasonSchema, ActionReasonFormData } from '@/lib/validations/action-schema';
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';

type DetailTab = 'overview' | 'friends' | 'blocks' | 'history';

function UsersContent() {
  const searchParams = useSearchParams();
  const initialStatus = searchParams.get('status');
  const initialUserId = searchParams.get('userId');

  const queryClient = useQueryClient();
  const { success, error: toastError } = useToast();
  const timezone = getBrowserTimezone();

  // Pagination & Filters
  const [page, setPage] = useState(1);
  const limit = 10;
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 400);

  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'blocked'>(
    initialStatus === 'blocked' ? 'blocked' : initialStatus === 'active' ? 'active' : 'all'
  );

  const [methodFilter, setMethodFilter] = useState<'all' | SignUpMethod>('all');
  const [joinedFrom, setJoinedFrom] = useState('');
  const [joinedTo, setJoinedTo] = useState('');
  const [sortBy, setSortBy] = useState<UserSortBy>('createdAt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [showDeleted, setShowDeleted] = useState(false);

  // Sync URL ?userId= changes
  const [selectedUserId, setSelectedUserId] = useState<string | null>(initialUserId);

  const [detailTab, setDetailTab] = useState<DetailTab>('overview');
  const [friendsPage, setFriendsPage] = useState(1);
  const [blocksDir, setBlocksDir] = useState<'blocked' | 'blockedBy'>('blocked');
  const [blocksPage, setBlocksPage] = useState(1);
  const [historyPage, setHistoryPage] = useState(1);

  const handleSelectUser = (userId: string | null) => {
    setSelectedUserId(userId);
    setDetailTab('overview');
    setFriendsPage(1);
    setBlocksPage(1);
    setHistoryPage(1);
  };

  const [blockModalUser, setBlockModalUser] = useState<UserListItem | null>(null);
  const [unblockConfirmUser, setUnblockConfirmUser] = useState<UserListItem | null>(null);
  const [deleteConfirmUser, setDeleteConfirmUser] = useState<UserListItem | null>(null);

  const hasActiveFilters =
    search !== '' ||
    statusFilter !== 'all' ||
    methodFilter !== 'all' ||
    joinedFrom !== '' ||
    joinedTo !== '' ||
    showDeleted;

  const handleClearFilters = () => {
    setSearch('');
    setStatusFilter('all');
    setMethodFilter('all');
    setJoinedFrom('');
    setJoinedTo('');
    setShowDeleted(false);
    setSortBy('createdAt');
    setSortOrder('desc');
    setPage(1);
  };

  const handleSort = (key: string) => {
    const validKey = key as UserSortBy;
    if (sortBy === validKey) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(validKey);
      setSortOrder(validKey === 'name' || validKey === 'email' || validKey === 'method' ? 'asc' : 'desc');
    }
    setPage(1);
  };

  const {
    register: registerBlock,
    handleSubmit: handleBlockSubmit,
    reset: resetBlockForm,
    formState: { errors: blockErrors },
  } = useForm<ActionReasonFormData>({
    resolver: zodResolver(actionReasonSchema),
    defaultValues: { reason: '' },
  });

  const isDeactivatedByAdmin =
    statusFilter === 'blocked' ? 'true' : statusFilter === 'active' ? 'false' : undefined;

  const {
    data: usersData,
    isLoading,
    isError,
    error: listError,
    refetch,
  } = useQuery({
    queryKey: [
      'usersList',
      page,
      limit,
      debouncedSearch,
      statusFilter,
      methodFilter,
      joinedFrom,
      joinedTo,
      timezone,
      showDeleted,
      sortBy,
      sortOrder,
    ],
    queryFn: () =>
      usersApi.getUsers({
        page,
        limit,
        search: debouncedSearch || undefined,
        isDeactivatedByAdmin,
        method: methodFilter !== 'all' ? methodFilter : undefined,
        joinedFrom: joinedFrom || undefined,
        joinedTo: joinedTo || undefined,
        timezone: joinedFrom || joinedTo ? timezone : undefined,
        showDeleted: showDeleted ? 'true' : undefined,
        sortBy,
        sortOrder,
      }),
  });

  const {
    data: userDetail,
    isLoading: isDetailLoading,
    isError: isDetailError,
    refetch: refetchDetail,
  } = useQuery({
    queryKey: ['userDetail', selectedUserId],
    queryFn: () => usersApi.getUserDetail(selectedUserId!),
    enabled: !!selectedUserId,
  });

  const { data: removedPostsData } = useQuery({
    queryKey: ['userRemovedPosts', selectedUserId],
    queryFn: () => usersApi.getUserRemovedPosts(selectedUserId!),
    enabled: !!selectedUserId && detailTab === 'history',
  });

  const { data: friendsData, isLoading: isFriendsLoading } = useQuery({
    queryKey: ['userFriends', selectedUserId, friendsPage],
    queryFn: () => usersApi.getUserFriends(selectedUserId!, { page: friendsPage, limit: 10 }),
    enabled: !!selectedUserId && detailTab === 'friends',
  });

  const { data: blocksData, isLoading: isBlocksLoading } = useQuery({
    queryKey: ['userBlocks', selectedUserId, blocksDir, blocksPage],
    queryFn: () => usersApi.getUserBlocks(selectedUserId!, { direction: blocksDir, page: blocksPage, limit: 10 }),
    enabled: !!selectedUserId && detailTab === 'blocks',
  });

  const { data: statusHistoryData, isLoading: isHistoryLoading } = useQuery({
    queryKey: ['userStatusHistory', selectedUserId, historyPage],
    queryFn: () => usersApi.getUserStatusHistory(selectedUserId!, { page: historyPage, limit: 10 }),
    enabled: !!selectedUserId && detailTab === 'history',
  });

  const { data: userAuditData } = useQuery({
    queryKey: ['userAuditLogs', selectedUserId],
    queryFn: () =>
      auditLogsApi.getLogs({
        entityType: 'user',
        entityId: selectedUserId!,
        limit: 10,
      }),
    enabled: !!selectedUserId && detailTab === 'history',
  });

  // Mutations
  const blockMutation = useMutation({
    mutationFn: ({ userId, reason }: { userId: string; reason?: string }) =>
      usersApi.updateStatus(userId, 'deactivate', reason),
    onSuccess: (res) => {
      success(res.message || 'User suspended successfully');
      setBlockModalUser(null);
      resetBlockForm();
      queryClient.invalidateQueries({ queryKey: ['usersList'] });
      queryClient.invalidateQueries({ queryKey: ['userDetail', selectedUserId] });
      queryClient.invalidateQueries({ queryKey: ['userStatusHistory', selectedUserId] });
      queryClient.invalidateQueries({ queryKey: ['dashboardStats'] });
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Failed to suspend user';
      toastError(msg);
    },
  });

  const unblockMutation = useMutation({
    mutationFn: (userId: string) => usersApi.updateStatus(userId, 'activate'),
    onSuccess: (res) => {
      success(res.message || 'User activated successfully');
      setUnblockConfirmUser(null);
      queryClient.invalidateQueries({ queryKey: ['usersList'] });
      queryClient.invalidateQueries({ queryKey: ['userDetail', selectedUserId] });
      queryClient.invalidateQueries({ queryKey: ['userStatusHistory', selectedUserId] });
      queryClient.invalidateQueries({ queryKey: ['dashboardStats'] });
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Failed to unblock user';
      toastError(msg);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (userId: string) => usersApi.deleteUser(userId),
    onSuccess: (res) => {
      success(res.message || 'User deleted successfully');
      setDeleteConfirmUser(null);
      setSelectedUserId(null);
      queryClient.invalidateQueries({ queryKey: ['usersList'] });
      queryClient.invalidateQueries({ queryKey: ['dashboardStats'] });
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Failed to delete user';
      toastError(msg);
    },
  });

  const onConfirmBlock = (data: ActionReasonFormData) => {
    if (!blockModalUser) return;
    blockMutation.mutate({ userId: blockModalUser._id, reason: data.reason?.trim() || undefined });
  };

  const columns: Column<UserListItem>[] = [
    {
      header: 'User',
      sortable: true,
      sortKey: 'name',
      render: (u) => (
        <div className="flex items-center gap-3 min-w-0">
          <div className="relative w-10 h-10 rounded-full bg-[#FFF0ED] border border-[#FFD5CC] overflow-hidden shrink-0 flex items-center justify-center font-bold text-[#FF644E] text-xs">
            {u.profilePicture?.location ? (
              <Image
                src={u.profilePicture.location}
                alt={u.name || 'User'}
                fill
                sizes="40px"
                className="object-cover"
              />
            ) : (
              (u.name || u.email || 'U').charAt(0).toUpperCase()
            )}
          </div>
          <div className="min-w-0">
            <div className="font-bold text-[#231817] truncate flex items-center gap-1.5">
              <span>{u.name || 'Incomplete Profile'}</span>
              {u.isEmailVerified && (
                <span title="Email Verified" className="text-emerald-600 text-xs">
                  <CheckCircle className="w-3.5 h-3.5" />
                </span>
              )}
            </div>
            <div className="text-xs text-[#786665] truncate">
              @{u.username || 'no-username'}
            </div>
          </div>
        </div>
      ),
    },
    {
      header: 'Email',
      sortable: true,
      sortKey: 'email',
      render: (u) => (
        <span className="text-xs font-medium text-[#786665] break-words">{u.email}</span>
      ),
    },
    {
      header: 'Sign-Up',
      sortable: true,
      sortKey: 'method',
      render: (u) => (
        <span className="inline-flex px-2.5 py-0.5 rounded-full bg-[#FAF7F5] border border-[#EDE4E1] text-[11px] font-semibold text-[#231817]">
          {capitalize(u.method || 'email')}
        </span>
      ),
    },
    {
      header: 'Connections',
      sortable: true,
      sortKey: 'friendsCount',
      render: (u) => (
        <span className="text-xs font-bold text-[#231817]">{u.friendsCount ?? 0}</span>
      ),
    },
    {
      header: 'Posts',
      sortable: true,
      sortKey: 'postsCount',
      render: (u) => (
        <span className="text-xs font-bold text-[#231817]">{u.postsCount ?? 0}</span>
      ),
    },
    {
      header: 'Status',
      sortable: true,
      sortKey: 'status',
      render: (u) => {
        if (u.isDeleted) return <Badge variant="deleted">Deleted</Badge>;
        if (u.isDeactivatedByAdmin) return <Badge variant="blocked">Blocked</Badge>;
        return <Badge variant="active">Active</Badge>;
      },
    },
    {
      header: 'Joined',
      sortable: true,
      sortKey: 'createdAt',
      render: (u) => (
        <span className="text-xs text-[#786665] whitespace-nowrap">
          {formatDateTimeWithTz(u.createdAt)}
        </span>
      ),
    },
    {
      header: 'Actions',
      headerClassName: 'text-right',
      className: 'text-right',
      render: (u) => (
        <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => handleSelectUser(u._id)}
            className="p-2 rounded-xl text-[#786665] hover:text-[#231817] hover:bg-[#FAF7F5] transition-colors cursor-pointer"
            title="Inspect Profile"
          >
            <Eye className="w-4 h-4" />
          </button>

          {!u.isDeleted && (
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
                <DropdownMenuItem onClick={() => handleSelectUser(u._id)}>
                  <Eye className="w-4 h-4 mr-2" />
                  Inspect Details
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                {u.isDeactivatedByAdmin ? (
                  <DropdownMenuItem
                    onClick={() => setUnblockConfirmUser(u)}
                    className="text-emerald-700 focus:text-emerald-700"
                  >
                    <CheckCircle className="w-4 h-4 mr-2" />
                    Unblock User
                  </DropdownMenuItem>
                ) : (
                  <DropdownMenuItem
                    onClick={() => setBlockModalUser(u)}
                    className="text-amber-700 focus:text-amber-700"
                  >
                    <Ban className="w-4 h-4 mr-2" />
                    Block User
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  variant="danger"
                  onClick={() => setDeleteConfirmUser(u)}
                  className="text-rose-600 focus:text-rose-600"
                >
                  <Trash2 className="w-4 h-4 mr-2" />
                  Delete Account
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      ),
    },
  ];

  const listErrorMsg =
    (listError as { response?: { data?: { message?: string } } })?.response?.data?.message ||
    'Unable to load users.';

  return (
    <div className="flex-1 flex flex-col min-w-0">
      <Header
        title="User Management"
        subtitle="Manage registered user profiles, activity, friendships, and account access."
      />

      <main className="p-6 sm:p-8 space-y-6 max-w-7xl">
        <DataTable<UserListItem>
          columns={columns}
          data={usersData?.users || []}
          keyExtractor={(item) => item._id}
          isLoading={isLoading}
          isError={isError}
          errorMessage={listErrorMsg}
          onRetry={() => refetch()}
          search={search}
          onSearchChange={(val) => {
            setSearch(val);
            setPage(1);
          }}
          searchPlaceholder="Search by name, username or email..."
          sortBy={sortBy}
          sortOrder={sortOrder}
          onSort={handleSort}
          filterSlot={
            <>
              <Select
                value={statusFilter}
                onValueChange={(val) => {
                  setStatusFilter(val as 'all' | 'active' | 'blocked');
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-36 h-10 bg-[#FAF7F5] border-[#EDE4E1] rounded-xl text-xs font-semibold">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Statuses</SelectItem>
                  <SelectItem value="active">Active Only</SelectItem>
                  <SelectItem value="blocked">Blocked Only</SelectItem>
                </SelectContent>
              </Select>

              <Select
                value={methodFilter}
                onValueChange={(val) => {
                  setMethodFilter(val as 'all' | SignUpMethod);
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-36 h-10 bg-[#FAF7F5] border-[#EDE4E1] rounded-xl text-xs font-semibold">
                  <SelectValue placeholder="Sign-up Method" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Methods</SelectItem>
                  <SelectItem value="email">Email</SelectItem>
                  <SelectItem value="google">Google</SelectItem>
                  <SelectItem value="apple">Apple</SelectItem>
                </SelectContent>
              </Select>

              <div className="flex items-center gap-1.5">
                <input
                  type="date"
                  value={joinedFrom}
                  onChange={(e) => {
                    setJoinedFrom(e.target.value);
                    setPage(1);
                  }}
                  aria-label="Joined from"
                  title="Joined from"
                  className="h-10 px-2.5 rounded-xl bg-[#FAF7F5] border border-[#EDE4E1] text-xs font-semibold text-[#231817] focus:outline-none focus:border-[#FF644E]"
                />
                <span className="text-xs text-[#9A8785]">to</span>
                <input
                  type="date"
                  value={joinedTo}
                  onChange={(e) => {
                    setJoinedTo(e.target.value);
                    setPage(1);
                  }}
                  aria-label="Joined to"
                  title="Joined to"
                  className="h-10 px-2.5 rounded-xl bg-[#FAF7F5] border border-[#EDE4E1] text-xs font-semibold text-[#231817] focus:outline-none focus:border-[#FF644E]"
                />
              </div>

              <label
                htmlFor="show-deleted-toggle"
                className="flex items-center gap-2.5 px-3.5 h-10 rounded-xl bg-[#FAF7F5] border border-[#EDE4E1] hover:border-[#FFD5CC] cursor-pointer text-xs font-semibold text-[#231817] select-none transition-colors"
              >
                <Switch
                  id="show-deleted-toggle"
                  checked={showDeleted}
                  onCheckedChange={(checked) => {
                    setShowDeleted(checked);
                    setPage(1);
                  }}
                />
                <span>Show Deleted</span>
              </label>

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
          pagination={usersData?.pagination}
          onPageChange={setPage}
          emptyTitle="No users found"
          emptyMessage="No registered users match your current search or filter criteria."
          emptyIcon={Users}
          onRowClick={(u) => handleSelectUser(u._id)}
        />
      </main>

      {/* User Detail Modal */}
      <Modal
        isOpen={!!selectedUserId}
        onClose={() => setSelectedUserId(null)}
        title="User Profile & Activity"
        description={userDetail?.user?.email || 'Inspecting user records'}
        size="lg"
      >
        {isDetailLoading ? (
          <DetailSkeleton />
        ) : isDetailError || !userDetail ? (
          <div className="p-8 text-center space-y-3">
            <AlertTriangle className="w-8 h-8 text-rose-500 mx-auto" />
            <p className="text-sm font-bold text-[#231817]">Unable to load user details</p>
            <button
              type="button"
              onClick={() => refetchDetail()}
              className="px-4 py-2 rounded-xl bg-[#FAF7F5] border border-[#EDE4E1] text-xs font-semibold text-[#231817] cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Header Identity Banner */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-2xl bg-[#FAF7F5] border border-[#EDE4E1]">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="relative w-14 h-14 rounded-full bg-[#FFF0ED] border border-[#FFD5CC] overflow-hidden shrink-0 flex items-center justify-center font-bold text-[#FF644E] text-xl">
                  {userDetail.user.profilePicture?.location ? (
                    <Image
                      src={userDetail.user.profilePicture.location}
                      alt={userDetail.user.name || 'User'}
                      fill
                      sizes="56px"
                      className="object-cover"
                    />
                  ) : (
                    (userDetail.user.name || userDetail.user.email || 'U').charAt(0).toUpperCase()
                  )}
                </div>
                <div className="min-w-0">
                  <h4 className="font-bold text-base text-[#231817] truncate">
                    {userDetail.user.name || 'No Display Name'}
                  </h4>
                  <p className="text-xs text-[#786665] break-words">
                    @{userDetail.user.username || 'no-username'} • {userDetail.user.email}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 mt-1.5">
                    {userDetail.user.isDeleted ? (
                      <Badge variant="deleted">Deleted</Badge>
                    ) : userDetail.user.isDeactivatedByAdmin ? (
                      <Badge variant="blocked">Blocked</Badge>
                    ) : (
                      <Badge variant="active">Active</Badge>
                    )}
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-white border border-[#EDE4E1] text-[#786665]">
                      Via {capitalize(userDetail.user.method || 'email')}
                    </span>
                    {userDetail.user.dob && (
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-white border border-[#EDE4E1] text-[#786665] inline-flex items-center gap-1">
                        <Cake className="w-3 h-3 text-[#FF644E]" />
                        DOB: {formatDateOnly(userDetail.user.dob)}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {!userDetail.user.isDeleted && (
                <div className="flex items-center gap-2 shrink-0">
                  {userDetail.user.isDeactivatedByAdmin ? (
                    <button
                      type="button"
                      onClick={() => setUnblockConfirmUser(userDetail.user as unknown as UserListItem)}
                      className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <CheckCircle className="w-3.5 h-3.5" />
                      Unblock
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setBlockModalUser(userDetail.user as unknown as UserListItem)}
                      className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Ban className="w-3.5 h-3.5" />
                      Block
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setDeleteConfirmUser(userDetail.user as unknown as UserListItem)}
                    className="px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete
                  </button>
                </div>
              )}
            </div>

            {userDetail.user.isDeactivatedByAdmin && userDetail.user.deactivationReason && (
              <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 flex items-start gap-2.5 text-xs text-amber-900">
                <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">Suspension Reason: </span>
                  {userDetail.user.deactivationReason}
                </div>
              </div>
            )}

            {/* Tabs */}
            <div className="flex items-center gap-1 border-b border-[#EDE4E1] overflow-x-auto">
              {(
                [
                  { id: 'overview', label: 'Overview & Activity' },
                  { id: 'friends', label: `Friends (${userDetail.user.friendsCount})` },
                  {
                    id: 'blocks',
                    label: `Blocks (${(userDetail.activity?.usersBlocked ?? 0) + (userDetail.activity?.blockedByUsers ?? 0)})`,
                  },
                  { id: 'history', label: `History & Reports (${userDetail.reports?.length ?? 0})` },
                ] as { id: DetailTab; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setDetailTab(tab.id)}
                  className={cn(
                    'px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer',
                    detailTab === tab.id
                      ? 'border-[#FF644E] text-[#D93D26]'
                      : 'border-transparent text-[#786665] hover:text-[#231817]'
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Tab 1: Overview */}
            {detailTab === 'overview' && (
              <div className="space-y-5">
                {userDetail.user.bio && (
                  <div className="p-4 rounded-2xl bg-white border border-[#EDE4E1] text-xs text-[#231817]">
                    <span className="font-bold text-[#786665] block mb-1 uppercase tracking-wider text-[10px]">
                      Bio
                    </span>
                    {userDetail.user.bio}
                  </div>
                )}

                {/* Core Counts */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <div className="p-3.5 rounded-2xl bg-[#FAF7F5] border border-[#EDE4E1]">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#786665] mb-1">
                      <HeartHandshake className="w-3.5 h-3.5 text-pink-600" />
                      Friendships
                    </div>
                    <div className="font-impact text-xl text-[#231817]">{userDetail.user.friendsCount}</div>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-[#FAF7F5] border border-[#EDE4E1]">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#786665] mb-1">
                      <ImageIcon className="w-3.5 h-3.5 text-[#F5A623]" />
                      Total Posts
                    </div>
                    <div className="font-impact text-xl text-[#231817]">{userDetail.user.postsCount}</div>
                    <div className="text-[11px] text-[#786665] mt-0.5">
                      Family {userDetail.postCounts?.family ?? 0} · Food {userDetail.postCounts?.food ?? 0} · Fun{' '}
                      {userDetail.postCounts?.fun ?? 0}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-[#FAF7F5] border border-[#EDE4E1]">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#786665] mb-1">
                      <Award className="w-3.5 h-3.5 text-[#FF644E]" />
                      Magnets Earned
                    </div>
                    <div className="font-impact text-xl text-[#231817]">{userDetail.magnets?.length || 0}</div>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-[#FAF7F5] border border-[#EDE4E1]">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#786665] mb-1">
                      <MessageSquare className="w-3.5 h-3.5 text-[#786665]" />
                      Comments
                    </div>
                    <div className="text-xs font-bold text-[#231817]">
                      Made: {userDetail.activity?.commentsMade ?? 0} · Received:{' '}
                      {userDetail.activity?.commentsReceived ?? 0}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-[#FAF7F5] border border-[#EDE4E1]">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#786665] mb-1">
                      <Heart className="w-3.5 h-3.5 text-rose-500" />
                      Reactions
                    </div>
                    <div className="text-xs font-bold text-[#231817]">
                      Given: {userDetail.activity?.reactionsGiven ?? 0} · Received:{' '}
                      {userDetail.activity?.reactionsReceived ?? 0}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-[#FAF7F5] border border-[#EDE4E1]">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#786665] mb-1">
                      <UserX className="w-3.5 h-3.5 text-amber-600" />
                      In-App Blocks
                    </div>
                    <div className="text-xs font-bold text-[#231817]">
                      Blocked: {userDetail.activity?.usersBlocked ?? 0} · Blocked by:{' '}
                      {userDetail.activity?.blockedByUsers ?? 0}
                    </div>
                  </div>
                </div>

                {/* Magnets Earned */}
                <div>
                  <h5 className="text-xs font-bold text-[#786665] uppercase tracking-wider mb-2.5">
                    Refrigerator Magnets
                  </h5>
                  {userDetail.magnets && userDetail.magnets.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {userDetail.magnets.map((m) => (
                        <div
                          key={m._id}
                          className={cn(
                            'p-3 rounded-2xl border flex items-center gap-3',
                            m.category === 'family'
                              ? 'bg-[#FFF0ED] border-[#FFD5CC] text-[#E03A22]'
                              : m.category === 'food'
                                ? 'bg-[#FEF7EC] border-[#FDE3B6] text-[#B46F04]'
                                : 'bg-sky-50 border-sky-200 text-sky-700'
                          )}
                        >
                          <Award className="w-5 h-5 shrink-0" />
                          <div>
                            <div className="text-xs font-bold">{capitalize(m.category)} Magnet</div>
                            <div className="text-[11px] opacity-80">Earned {formatDateOnly(m.earnedAt)}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-[#9A8785] italic">No magnets earned yet.</p>
                  )}
                </div>

                {/* Personal Favorites */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="p-3.5 rounded-2xl bg-white border border-[#EDE4E1]">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[#231817] mb-2">
                      <MapPin className="w-3.5 h-3.5 text-[#FF644E]" />
                      Vacation Spots
                    </div>
                    {userDetail.user.favoriteVacationDestinations?.length > 0 ? (
                      <div className="flex flex-wrap gap-1">
                        {userDetail.user.favoriteVacationDestinations.map((dest, idx) => (
                          <span
                            key={idx}
                            className="px-2 py-0.5 rounded-md bg-[#FAF7F5] text-[11px] font-medium text-[#786665]"
                          >
                            {dest}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[11px] text-[#9A8785]">None listed</p>
                    )}
                  </div>

                  <div className="p-3.5 rounded-2xl bg-white border border-[#EDE4E1]">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[#231817] mb-2">
                      <Utensils className="w-3.5 h-3.5 text-[#F5A623]" />
                      Restaurants
                    </div>
                    {userDetail.user.favoriteRestaurants?.length > 0 ? (
                      <div className="flex flex-wrap gap-1">
                        {userDetail.user.favoriteRestaurants.map((rest, idx) => (
                          <span
                            key={idx}
                            className="px-2 py-0.5 rounded-md bg-[#FAF7F5] text-[11px] font-medium text-[#786665]"
                          >
                            {rest}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[11px] text-[#9A8785]">None listed</p>
                    )}
                  </div>

                  <div className="p-3.5 rounded-2xl bg-white border border-[#EDE4E1]">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[#231817] mb-2">
                      <Sparkles className="w-3.5 h-3.5 text-sky-600" />
                      Activities
                    </div>
                    {userDetail.user.favoriteActivities?.length > 0 ? (
                      <div className="flex flex-wrap gap-1">
                        {userDetail.user.favoriteActivities.map((act, idx) => (
                          <span
                            key={idx}
                            className="px-2 py-0.5 rounded-md bg-[#FAF7F5] text-[11px] font-medium text-[#786665]"
                          >
                            {act}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[11px] text-[#9A8785]">None listed</p>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Tab 2: Friends List */}
            {detailTab === 'friends' && (
              <div className="space-y-3">
                {isFriendsLoading ? (
                  <DetailSkeleton />
                ) : friendsData?.friends && friendsData.friends.length > 0 ? (
                  <>
                    <div className="space-y-2">
                      {friendsData.friends.map((f) => (
                        <div
                          key={f._id}
                          onClick={() => setSelectedUserId(f._id)}
                          className="p-3 rounded-2xl bg-[#FAF7F5] border border-[#EDE4E1] hover:border-[#FFB1A2] flex items-center justify-between gap-3 cursor-pointer transition-colors"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="relative w-9 h-9 rounded-full bg-[#FFF0ED] border border-[#FFD5CC] overflow-hidden shrink-0 flex items-center justify-center text-xs font-bold text-[#FF644E]">
                              {f.profilePicture?.location ? (
                                <Image
                                  src={f.profilePicture.location}
                                  alt={f.name || 'Friend'}
                                  fill
                                  sizes="36px"
                                  className="object-cover"
                                />
                              ) : (
                                (f.name || f.email || 'U').charAt(0).toUpperCase()
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-[#231817] truncate">
                                {f.name || f.email}
                              </div>
                              <div className="text-[11px] text-[#786665] truncate">
                                @{f.username || 'no-username'} • Friends since {formatDateOnly(f.friendsSince)}
                              </div>
                            </div>
                          </div>
                          {f.isDeactivatedByAdmin && <Badge variant="blocked">Blocked</Badge>}
                        </div>
                      ))}
                    </div>
                    {friendsData.pagination && (
                      <PaginationControls pagination={friendsData.pagination} onPageChange={setFriendsPage} />
                    )}
                  </>
                ) : (
                  <p className="text-xs text-[#9A8785] italic py-4 text-center">No friends found.</p>
                )}
              </div>
            )}

            {/* Tab 3: In-App User-to-User Blocks */}
            {detailTab === 'blocks' && (
              <div className="space-y-3">
                <div className="inline-flex rounded-xl bg-[#FAF7F5] p-1 border border-[#EDE4E1]">
                  <button
                    type="button"
                    onClick={() => {
                      setBlocksDir('blocked');
                      setBlocksPage(1);
                    }}
                    className={cn(
                      'px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer',
                      blocksDir === 'blocked' ? 'bg-white text-[#231817] shadow-xs' : 'text-[#786665]'
                    )}
                  >
                    People They Blocked ({userDetail.activity?.usersBlocked ?? 0})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setBlocksDir('blockedBy');
                      setBlocksPage(1);
                    }}
                    className={cn(
                      'px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer',
                      blocksDir === 'blockedBy' ? 'bg-white text-[#231817] shadow-xs' : 'text-[#786665]'
                    )}
                  >
                    Blocked By ({userDetail.activity?.blockedByUsers ?? 0})
                  </button>
                </div>

                {isBlocksLoading ? (
                  <DetailSkeleton />
                ) : blocksData?.users && blocksData.users.length > 0 ? (
                  <>
                    <div className="space-y-2">
                      {blocksData.users.map((b) => (
                        <div
                          key={b._id}
                          onClick={() => setSelectedUserId(b._id)}
                          className="p-3 rounded-2xl bg-[#FAF7F5] border border-[#EDE4E1] hover:border-[#FFB1A2] flex items-center justify-between gap-3 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-[#231817] truncate">
                              {b.name || b.email}
                            </div>
                            <div className="text-[11px] text-[#786665] truncate">
                              @{b.username || 'no-username'} • {formatDateTimeWithTz(b.blockedAt)}
                            </div>
                          </div>
                          {b.isDeleted ? (
                            <Badge variant="deleted">Deleted</Badge>
                          ) : b.isDeactivatedByAdmin ? (
                            <Badge variant="blocked">Blocked</Badge>
                          ) : null}
                        </div>
                      ))}
                    </div>
                    {blocksData.pagination && (
                      <PaginationControls pagination={blocksData.pagination} onPageChange={setBlocksPage} />
                    )}
                  </>
                ) : (
                  <p className="text-xs text-[#9A8785] italic py-4 text-center">No block records in this direction.</p>
                )}
              </div>
            )}

            {/* Tab 4: History & Reports */}
            {detailTab === 'history' && (
              <div className="space-y-5">
                {/* Admin Block / Unblock History */}
                <div>
                  <h5 className="text-xs font-bold text-[#786665] uppercase tracking-wider mb-2">
                    Admin Block / Unblock History
                  </h5>
                  {isHistoryLoading ? (
                    <p className="text-xs text-[#786665]">Loading history...</p>
                  ) : statusHistoryData?.events && statusHistoryData.events.length > 0 ? (
                    <>
                      <div className="space-y-2">
                        {statusHistoryData.events.map((ev) => (
                          <div
                            key={ev._id}
                            className="p-3 rounded-xl bg-[#FAF7F5] border border-[#EDE4E1] text-xs space-y-1"
                          >
                            <div className="flex items-center justify-between">
                              <Badge variant={ev.action === 'deactivate' ? 'blocked' : 'active'}>
                                {ev.action === 'deactivate' ? 'Blocked' : 'Unblocked'}
                              </Badge>
                              <span className="text-[11px] text-[#786665]">
                                {formatDateTimeWithTz(ev.createdAt)}
                              </span>
                            </div>
                            {ev.reason && <div className="text-[#231817] font-medium">Reason: {ev.reason}</div>}
                            <div className="text-[11px] text-[#786665]">
                              By: {ev.admin?.email || 'Unknown admin'}
                              {ev.report && (
                                <>
                                  {' · '}
                                  <Link
                                    href={`/dashboard/reports?reportId=${ev.report}`}
                                    className="text-[#D93D26] hover:underline font-semibold"
                                  >
                                    From Report
                                  </Link>
                                </>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                      {statusHistoryData.pagination && statusHistoryData.pagination.totalPages > 1 && (
                        <PaginationControls
                          pagination={statusHistoryData.pagination}
                          onPageChange={setHistoryPage}
                        />
                      )}
                    </>
                  ) : (
                    <p className="text-xs text-[#9A8785] italic">No admin block/unblock events recorded.</p>
                  )}
                </div>

                {/* Removed Posts */}
                {removedPostsData && removedPostsData.posts && removedPostsData.posts.length > 0 && (
                  <div>
                    <h5 className="text-xs font-bold text-[#786665] uppercase tracking-wider mb-2">
                      Removed Content ({removedPostsData.posts.length})
                    </h5>
                    <div className="space-y-2">
                      {removedPostsData.posts.map((p) => (
                        <div
                          key={p._id}
                          className="p-3 rounded-xl bg-rose-50/40 border border-rose-200 flex items-center justify-between text-xs"
                        >
                          <div className="truncate max-w-md font-medium text-[#231817]">
                            {p.captionPreview || 'Media post without caption'}
                          </div>
                          <span className="text-[11px] text-rose-700 font-semibold shrink-0 ml-2">
                            {p.removalReason || (p.removedByAdmin ? 'Removed by Admin' : 'Removed by Author')}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Reports Filed Against User */}
                <div>
                  <h5 className="text-xs font-bold text-[#786665] uppercase tracking-wider mb-2">
                    Reports Against User ({userDetail.reports?.length || 0})
                  </h5>
                  {userDetail.reports && userDetail.reports.length > 0 ? (
                    <div className="space-y-2">
                      {userDetail.reports.map((rep) => (
                        <Link
                          key={rep._id}
                          href={`/dashboard/reports?reportedUserId=${userDetail.user._id}`}
                          className="p-3 rounded-xl bg-white border border-[#EDE4E1] hover:border-[#FFB1A2] flex items-center justify-between text-xs transition-colors"
                        >
                          <div>
                            <div className="font-bold text-[#231817]">
                              {rep.reason} ({rep.entityType})
                            </div>
                            <div className="text-[11px] text-[#786665]">
                              {rep.description || 'No description'} · {formatDateOnly(rep.createdAt)}
                            </div>
                          </div>
                          <Badge variant={rep.status}>{capitalize(rep.status.replace('_', ' '))}</Badge>
                        </Link>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-[#9A8785] italic">No reports filed against this user.</p>
                  )}
                </div>

                {/* Audit Trail for this User */}
                {userAuditData && userAuditData.logs.length > 0 && (
                  <div>
                    <h5 className="text-xs font-bold text-[#786665] uppercase tracking-wider mb-2 flex items-center gap-1.5">
                      <History className="w-3.5 h-3.5" />
                      Audit Trail
                    </h5>
                    <div className="space-y-1.5">
                      {userAuditData.logs.map((log) => (
                        <div
                          key={log._id}
                          className="p-2.5 rounded-xl bg-[#FAF7F5] border border-[#EDE4E1] flex items-center justify-between text-[11px]"
                        >
                          <div>
                            <span className="font-mono font-bold text-[#D93D26] mr-2">{log.action}</span>
                            <span className="text-[#231817]">{log.summary}</span>
                          </div>
                          <span className="text-[#786665] shrink-0 ml-2">
                            {formatDateTimeWithTz(log.createdAt)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="text-[11px] text-[#9A8785] pt-3 border-t border-[#EDE4E1] flex items-center justify-between">
              <span className="flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5" />
                Joined: {formatDateTimeWithTz(userDetail.user.createdAt)}
              </span>
              <span>User ID: {userDetail.user._id}</span>
            </div>
          </div>
        )}
      </Modal>

      {/* Block User Modal (Optional Reason per §6.3) */}
      <Modal
        isOpen={!!blockModalUser}
        onClose={() => {
          setBlockModalUser(null);
          resetBlockForm();
        }}
        title={`Block ${blockModalUser?.name || blockModalUser?.email || 'User'}`}
        description="Suspend this account immediately across all devices."
        size="md"
      >
        <form onSubmit={handleBlockSubmit(onConfirmBlock)} className="space-y-4">
          <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200 text-xs text-amber-900 space-y-1.5">
            <p className="font-bold flex items-center gap-1.5 text-amber-800">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              Immediate effects of blocking:
            </p>
            <ul className="list-disc pl-4 space-y-0.5 text-[11px]">
              <li>User is signed out of every device immediately</li>
              <li>Cannot log back in (&quot;Your account has been suspended&quot;)</li>
              <li>Profile, posts, and refrigerator are hidden from everyone</li>
              <li>Pending friend requests are cancelled (existing friendships remain)</li>
            </ul>
          </div>

          <div>
            <label htmlFor="block-reason" className="block text-xs font-bold text-[#231817] mb-1.5">
              Suspension Reason (optional)
            </label>
            <textarea
              id="block-reason"
              rows={3}
              {...registerBlock('reason')}
              placeholder="e.g., Repeated harassment or spam behavior..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF7F5] border border-[#EDE4E1] text-sm text-[#231817] placeholder:text-[#9A8785] focus:outline-none focus:border-[#FF644E]"
            />
            {blockErrors.reason && (
              <p className="text-xs font-medium text-rose-600 mt-1">{blockErrors.reason.message}</p>
            )}
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                setBlockModalUser(null);
                resetBlockForm();
              }}
              className="px-4 py-2 rounded-xl border border-[#EDE4E1] text-xs font-semibold text-[#786665] hover:bg-[#FAF7F5] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={blockMutation.isPending}
              className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {blockMutation.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Block User
            </button>
          </div>
        </form>
      </Modal>

      {/* Unblock Confirmation Modal */}
      <ConfirmationModal
        isOpen={!!unblockConfirmUser}
        onClose={() => setUnblockConfirmUser(null)}
        onConfirm={() => {
          if (unblockConfirmUser) unblockMutation.mutate(unblockConfirmUser._id);
        }}
        title={`Unblock ${unblockConfirmUser?.name || unblockConfirmUser?.email || 'User'}?`}
        description="This will restore the user's login access and make their profile and posts visible again. Cancelled friend requests are not restored."
        confirmLabel="Unblock User"
        confirmVariant="primary"
        isLoading={unblockMutation.isPending}
      />

      {/* Delete Confirmation Modal (§6.4) */}
      <ConfirmationModal
        isOpen={!!deleteConfirmUser}
        onClose={() => setDeleteConfirmUser(null)}
        onConfirm={() => {
          if (deleteConfirmUser) deleteMutation.mutate(deleteConfirmUser._id);
        }}
        title={`Delete Account: ${deleteConfirmUser?.name || deleteConfirmUser?.email || 'User'}`}
        description="This action cannot be undone from the admin panel. The user will be signed out everywhere, friendships dissolved, posts and comments removed, and chat messages wiped (existing reports against them are kept on record)."
        confirmLabel="Delete Account"
        confirmVariant="danger"
        isLoading={deleteMutation.isPending}
      />
    </div>
  );
}

function UsersPageWithStatusKey() {
  const searchParams = useSearchParams();
  return <UsersContent key={searchParams.get('status') || 'all'} />;
}

export default function UsersPage() {
  return (
    <Suspense fallback={<div className="p-8 text-xs text-[#786665]">Loading user management...</div>}>
      <UsersPageWithStatusKey />
    </Suspense>
  );
}
