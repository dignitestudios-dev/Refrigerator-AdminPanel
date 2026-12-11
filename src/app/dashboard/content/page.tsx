// src/app/dashboard/content/page.tsx
'use client';

import React, { useState, Suspense } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useSearchParams } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Image as ImageIcon,
  Eye,
  Trash2,
  RotateCcw,
  MoreHorizontal,
  Heart,
  MessageSquare,
  Play,
  ThumbsUp,
  Laugh,
  Sparkles,
  Frown,
  Flame,
  Loader2,
  X,
  AlertTriangle,
  ExternalLink,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { contentApi } from '@/lib/api/client';
import { AdminComment, Category, ContentListItem, PostStatus } from '@/types/api';
import { Header } from '@/components/layout/header';
import { DataTable, Column } from '@/components/common/data-table';
import { Badge } from '@/components/common/badge';
import { Modal } from '@/components/common/modal';
import { ConfirmationModal } from '@/components/common/confirmation-modal';
import { DetailSkeleton } from '@/components/common/skeleton';
import { PaginationControls } from '@/components/common/pagination-controls';
import { HlsVideoPlayer } from '@/components/common/hls-video-player';
import { useToast } from '@/lib/context/toast-context';
import { useDebounce } from '@/lib/hooks/use-debounce';
import { formatDateTimeWithTz, capitalize } from '@/lib/utils';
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

function CommentRepliesPanel({
  comment,
  onDeleteReply,
}: {
  comment: AdminComment;
  onDeleteReply: (reply: AdminComment) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [repliesPage, setRepliesPage] = useState(1);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['commentReplies', comment._id, repliesPage],
    queryFn: () => contentApi.getCommentReplies(comment._id, { page: repliesPage, limit: 10 }),
    enabled: expanded,
  });

  if (comment.replyCount <= 0) return null;

  return (
    <div className="mt-2 pt-2 border-t border-[#EDE4E1]/70">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#D93D26] hover:underline cursor-pointer"
      >
        {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        {expanded ? 'Hide replies' : `View ${comment.replyCount} ${comment.replyCount === 1 ? 'reply' : 'replies'}`}
      </button>

      {expanded && (
        <div className="mt-2 pl-4 border-l-2 border-[#FFD5CC] space-y-2">
          {isLoading ? (
            <p className="text-[11px] text-[#786665]">Loading replies...</p>
          ) : isError ? (
            <div className="text-[11px] text-rose-600 flex items-center gap-2">
              <span>Failed to load replies.</span>
              <button type="button" onClick={() => refetch()} className="underline cursor-pointer">
                Retry
              </button>
            </div>
          ) : data?.replies && data.replies.length > 0 ? (
            <>
              {data.replies.map((reply) => (
                <div
                  key={reply._id}
                  className="p-2.5 rounded-xl bg-white border border-[#EDE4E1] flex items-start justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[11px] font-bold text-[#231817]">
                        @{reply.author?.username || 'anonymous'}
                      </span>
                      <span className="text-[10px] text-[#9A8785]">
                        {formatDateTimeWithTz(reply.createdAt)}
                      </span>
                    </div>
                    <p className="text-xs text-[#231817] mt-0.5 break-words">{reply.text}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteReply(reply)}
                    className="p-1 rounded-lg text-rose-500 hover:bg-rose-50 shrink-0 cursor-pointer"
                    title="Remove Reply"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
              {data.pagination && data.pagination.totalPages > 1 && (
                <PaginationControls pagination={data.pagination} onPageChange={setRepliesPage} />
              )}
            </>
          ) : (
            <p className="text-[11px] text-[#9A8785] italic">No replies found.</p>
          )}
        </div>
      )}
    </div>
  );
}

function ContentPageContent() {
  const searchParams = useSearchParams();
  const initialCategory = searchParams.get('category') as Category | null;
  const initialAuthor = searchParams.get('author');

  const queryClient = useQueryClient();
  const { success, error: toastError } = useToast();

  // Pagination & Filters
  const [page, setPage] = useState(1);
  const limit = 15;
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 400);

  const [categoryFilter, setCategoryFilter] = useState<'all' | Category>(
    initialCategory === 'family' || initialCategory === 'food' || initialCategory === 'fun'
      ? initialCategory
      : 'all'
  );
  const [statusFilter, setStatusFilter] = useState<'all' | PostStatus>('all');
  const [authorFilter, setAuthorFilter] = useState<string>(initialAuthor || '');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  // Detail & Modals
  const [selectedPostId, setSelectedPostId] = useState<string | null>(null);
  const [commentsPage, setCommentsPage] = useState(1);
  const [reactionsPage, setReactionsPage] = useState(1);
  const [removeModalPost, setRemoveModalPost] = useState<ContentListItem | null>(null);
  const [restoreConfirmPost, setRestoreConfirmPost] = useState<ContentListItem | null>(null);
  const [commentToDelete, setCommentToDelete] = useState<AdminComment | null>(null);

  const handleSelectPost = (postId: string | null) => {
    setSelectedPostId(postId);
    setCommentsPage(1);
    setReactionsPage(1);
  };

  const hasActiveFilters =
    search !== '' ||
    categoryFilter !== 'all' ||
    statusFilter !== 'all' ||
    authorFilter !== '' ||
    dateFrom !== '' ||
    dateTo !== '';

  const handleClearFilters = () => {
    setSearch('');
    setCategoryFilter('all');
    setStatusFilter('all');
    setAuthorFilter('');
    setDateFrom('');
    setDateTo('');
    setPage(1);
  };

  // Convert YYYY-MM-DD to full ISO instants for /admin/content/posts (§7.1)
  const isoDateFrom = dateFrom ? new Date(`${dateFrom}T00:00:00`).toISOString() : undefined;
  const isoDateTo = dateTo ? new Date(`${dateTo}T23:59:59.999`).toISOString() : undefined;

  const {
    register: registerRemove,
    handleSubmit: handleRemoveSubmit,
    reset: resetRemoveForm,
    formState: { errors: removeErrors },
  } = useForm<ActionReasonFormData>({
    resolver: zodResolver(actionReasonSchema),
    defaultValues: { reason: '' },
  });

  const {
    data: contentData,
    isLoading,
    isError,
    error: listError,
    refetch,
  } = useQuery({
    queryKey: [
      'postsList',
      page,
      limit,
      debouncedSearch,
      categoryFilter,
      statusFilter,
      authorFilter,
      isoDateFrom,
      isoDateTo,
    ],
    queryFn: () =>
      contentApi.getPosts({
        page,
        limit,
        search: debouncedSearch || undefined,
        category: categoryFilter !== 'all' ? categoryFilter : undefined,
        status: statusFilter !== 'all' ? statusFilter : undefined,
        author: authorFilter || undefined,
        dateFrom: isoDateFrom,
        dateTo: isoDateTo,
      }),
  });

  const {
    data: postDetail,
    isLoading: isDetailLoading,
    isError: isDetailError,
    refetch: refetchDetail,
  } = useQuery({
    queryKey: ['postDetail', selectedPostId, commentsPage, reactionsPage],
    queryFn: () =>
      contentApi.getPostDetail(selectedPostId!, {
        commentsPage,
        commentsLimit: 10,
        reactionsPage,
        reactionsLimit: 12,
      }),
    enabled: !!selectedPostId,
  });

  const removeMutation = useMutation({
    mutationFn: ({ postId, reason }: { postId: string; reason?: string }) =>
      contentApi.updatePostStatus(postId, 'remove', reason),
    onSuccess: (res) => {
      success(res.message || 'Post removed successfully');
      setRemoveModalPost(null);
      resetRemoveForm();
      queryClient.invalidateQueries({ queryKey: ['postsList'] });
      queryClient.invalidateQueries({ queryKey: ['postDetail', selectedPostId] });
      queryClient.invalidateQueries({ queryKey: ['dashboardStats'] });
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Failed to remove post';
      toastError(msg);
    },
  });

  const restoreMutation = useMutation({
    mutationFn: (postId: string) => contentApi.updatePostStatus(postId, 'restore'),
    onSuccess: (res) => {
      success(res.message || 'Post restored successfully');
      setRestoreConfirmPost(null);
      queryClient.invalidateQueries({ queryKey: ['postsList'] });
      queryClient.invalidateQueries({ queryKey: ['postDetail', selectedPostId] });
      queryClient.invalidateQueries({ queryKey: ['dashboardStats'] });
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Failed to restore post';
      toastError(msg);
    },
  });

  const deleteCommentMutation = useMutation({
    mutationFn: (commentId: string) => contentApi.deleteComment(commentId),
    onSuccess: (res) => {
      success(res.message || 'Comment removed successfully');
      setCommentToDelete(null);
      queryClient.invalidateQueries({ queryKey: ['postDetail', selectedPostId] });
      queryClient.invalidateQueries({ queryKey: ['commentReplies'] });
      queryClient.invalidateQueries({ queryKey: ['postsList'] });
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Failed to remove comment';
      toastError(msg);
    },
  });

  const onConfirmRemove = (data: ActionReasonFormData) => {
    if (!removeModalPost) return;
    removeMutation.mutate({ postId: removeModalPost._id, reason: data.reason?.trim() || undefined });
  };

  const columns: Column<ContentListItem>[] = [
    {
      header: 'Post Preview',
      render: (p) => (
        <div className="flex items-center gap-3.5 max-w-sm">
          <div className="relative w-14 h-14 rounded-xl bg-[#FAF7F5] border border-[#EDE4E1] overflow-hidden shrink-0 flex items-center justify-center">
            {p.thumbnail?.location ? (
              <>
                <Image
                  src={p.thumbnail.location}
                  alt="Post Thumbnail"
                  fill
                  sizes="56px"
                  className="object-cover"
                />
                {p.thumbnail.video && (
                  <div className="absolute inset-0 bg-black/25 flex items-center justify-center">
                    <Play className="w-4 h-4 text-white fill-white" />
                  </div>
                )}
              </>
            ) : (
              <ImageIcon className="w-5 h-5 text-[#9A8785]" />
            )}
          </div>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[#231817] line-clamp-2">
              {p.captionPreview || 'No caption provided'}
            </div>
            <div className="flex items-center gap-2 mt-1">
              <Badge variant={p.category} className="text-[9px] px-2 py-0">
                {capitalize(p.category)}
              </Badge>
              {p.mediaCount > 1 && (
                <span className="text-[10px] text-[#786665] font-semibold">{p.mediaCount} media</span>
              )}
            </div>
          </div>
        </div>
      ),
    },
    {
      header: 'Author',
      render: (p) => (
        <div className="flex items-center gap-2 min-w-0">
          <div className="relative w-7 h-7 rounded-full bg-[#FFF0ED] border border-[#FFD5CC] overflow-hidden shrink-0 flex items-center justify-center text-[10px] font-bold text-[#FF644E]">
            {p.author?.profilePicture?.location ? (
              <Image
                src={p.author.profilePicture.location}
                alt={p.author.name || 'Author'}
                fill
                sizes="28px"
                className="object-cover"
              />
            ) : (
              (p.author?.name || p.author?.username || 'A').charAt(0).toUpperCase()
            )}
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-[#231817] truncate">
              {p.author?.name || 'Anonymous'}
            </div>
            <div className="text-[11px] text-[#786665] truncate">
              @{p.author?.username || 'unnamed'}
            </div>
          </div>
        </div>
      ),
    },
    {
      header: 'Reactions',
      render: (p) => (
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#786665]">
          <Heart className="w-3.5 h-3.5 text-rose-500" />
          <span>{p.totalReactions}</span>
        </div>
      ),
    },
    {
      header: 'Comments',
      render: (p) => (
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#786665]">
          <MessageSquare className="w-3.5 h-3.5 text-[#786665]" />
          <span>{p.commentCount}</span>
        </div>
      ),
    },
    {
      header: 'Posted Date',
      render: (p) => (
        <span className="text-xs text-[#786665] whitespace-nowrap">
          {formatDateTimeWithTz(p.createdAt)}
        </span>
      ),
    },
    {
      header: 'Status',
      render: (p) => (
        <div className="flex flex-col items-start gap-1">
          {p.status === 'visible' ? (
            <Badge variant="visible">Visible</Badge>
          ) : (
            <div className="flex flex-col items-start gap-1">
              <Badge variant="removed">
                {p.removedByAdmin ? 'Removed (Admin)' : 'Removed (Author)'}
              </Badge>
              {p.removalReason && (
                <span
                  className="text-[10px] text-rose-700 font-medium max-w-[140px] truncate"
                  title={p.removalReason}
                >
                  {p.removalReason}
                </span>
              )}
            </div>
          )}
        </div>
      ),
    },
    {
      header: 'Actions',
      headerClassName: 'text-right',
      className: 'text-right',
      render: (p) => (
        <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => handleSelectPost(p._id)}
            className="p-2 rounded-xl text-[#786665] hover:text-[#231817] hover:bg-[#FAF7F5] transition-colors cursor-pointer"
            title="Inspect Post Details"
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
              <DropdownMenuItem onClick={() => handleSelectPost(p._id)}>
                <Eye className="w-4 h-4 mr-2" />
                Inspect Post
              </DropdownMenuItem>
              {p.author?._id && (
                <DropdownMenuItem asChild>
                  <Link href={`/dashboard/users?userId=${p.author._id}`} className="flex items-center">
                    <ExternalLink className="w-4 h-4 mr-2" />
                    Go to Author
                  </Link>
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              {p.status === 'visible' ? (
                <DropdownMenuItem
                  variant="danger"
                  onClick={() => setRemoveModalPost(p)}
                  className="text-rose-600 focus:text-rose-600"
                >
                  <Trash2 className="w-4 h-4 mr-2" />
                  Remove Post
                </DropdownMenuItem>
              ) : p.removedByAdmin ? (
                <DropdownMenuItem
                  onClick={() => setRestoreConfirmPost(p)}
                  className="text-emerald-700 focus:text-emerald-700"
                >
                  <RotateCcw className="w-4 h-4 mr-2" />
                  Restore Post
                </DropdownMenuItem>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ),
    },
  ];

  const listErrorMsg =
    (listError as { response?: { data?: { message?: string } } })?.response?.data?.message ||
    'Unable to load posts.';

  return (
    <div className="flex-1 flex flex-col min-w-0">
      <Header
        title="Content Moderation"
        subtitle="Review, remove, or restore user posts, media, comments, and replies across feeds."
      />

      <main className="p-6 sm:p-8 space-y-6 max-w-7xl">
        <DataTable<ContentListItem>
          columns={columns}
          data={contentData?.posts || []}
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
          searchPlaceholder="Search captions or author username..."
          filterSlot={
            <>
              <Select
                value={categoryFilter}
                onValueChange={(val) => {
                  setCategoryFilter(val as 'all' | Category);
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-36 h-10 bg-[#FAF7F5] border-[#EDE4E1] rounded-xl text-xs font-semibold">
                  <SelectValue placeholder="Category" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Categories</SelectItem>
                  <SelectItem value="family">Family</SelectItem>
                  <SelectItem value="food">Food</SelectItem>
                  <SelectItem value="fun">Fun</SelectItem>
                </SelectContent>
              </Select>

              <Select
                value={statusFilter}
                onValueChange={(val) => {
                  setStatusFilter(val as 'all' | PostStatus);
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-36 h-10 bg-[#FAF7F5] border-[#EDE4E1] rounded-xl text-xs font-semibold">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Statuses</SelectItem>
                  <SelectItem value="visible">Visible</SelectItem>
                  <SelectItem value="removed">Removed</SelectItem>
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
                  aria-label="Posted from"
                  className="h-10 px-2.5 rounded-xl bg-[#FAF7F5] border border-[#EDE4E1] text-xs font-semibold text-[#231817] focus:outline-none focus:border-[#FF644E]"
                />
                <span className="text-xs text-[#9A8785]">to</span>
                <input
                  type="date"
                  value={dateTo}
                  min={dateFrom || undefined}
                  onChange={(e) => {
                    setDateTo(e.target.value);
                    setPage(1);
                  }}
                  aria-label="Posted to"
                  className="h-10 px-2.5 rounded-xl bg-[#FAF7F5] border border-[#EDE4E1] text-xs font-semibold text-[#231817] focus:outline-none focus:border-[#FF644E]"
                />
              </div>

              {authorFilter && (
                <span className="inline-flex items-center gap-1.5 h-10 px-3 rounded-xl bg-[#FFF3F0] border border-[#FFD5CC] text-xs font-semibold text-[#D93D26]">
                  Author: {authorFilter.slice(-6)}
                  <button
                    type="button"
                    onClick={() => {
                      setAuthorFilter('');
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
          pagination={contentData?.pagination}
          onPageChange={setPage}
          emptyTitle="No posts found"
          emptyMessage="No refrigerator posts match your current search or filter criteria."
          emptyIcon={ImageIcon}
          onRowClick={(p) => handleSelectPost(p._id)}
        />
      </main>

      {/* Post Detail Modal */}
      <Modal
        isOpen={!!selectedPostId}
        onClose={() => setSelectedPostId(null)}
        title="Post Details & Moderation"
        subtitle={`Post ID: ${selectedPostId || ''}`}
        size="lg"
      >
        {isDetailLoading ? (
          <DetailSkeleton />
        ) : isDetailError || !postDetail ? (
          <div className="p-8 text-center space-y-3">
            <AlertTriangle className="w-8 h-8 text-rose-500 mx-auto" />
            <p className="text-sm font-bold text-[#231817]">Unable to load post details</p>
            <button
              type="button"
              onClick={() => refetchDetail()}
              className="px-4 py-2 rounded-xl bg-[#FAF7F5] border border-[#EDE4E1] text-xs font-semibold text-[#231817] cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Post Media Gallery (Images + HLS Videos) */}
            {postDetail.post.media && postDetail.post.media.length > 0 && (
              <div className="grid grid-cols-1 gap-3">
                {postDetail.post.media.map((m, idx) => {
                  const f = m.file;
                  if (!f) return null;
                  const isVideo = Boolean(f.video || f.mimetype?.startsWith('video/'));
                  return (
                    <div
                      key={f._id || idx}
                      className="rounded-2xl overflow-hidden bg-[#FAF7F5] border border-[#EDE4E1]"
                    >
                      {isVideo ? (
                        <HlsVideoPlayer file={f} />
                      ) : f.location ? (
                        <img
                          src={f.location}
                          alt={`Post media ${idx + 1}`}
                          className="w-full max-h-96 object-contain bg-black/5"
                        />
                      ) : (
                        <div className="h-40 flex items-center justify-center text-xs text-[#9A8785]">
                          Media unavailable
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Caption & Author Header */}
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 p-4 rounded-2xl bg-[#FAF7F5] border border-[#EDE4E1]">
              <div className="space-y-2 flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={postDetail.post.category}>{capitalize(postDetail.post.category)}</Badge>
                  {postDetail.post.status === 'visible' ? (
                    <Badge variant="visible">Visible</Badge>
                  ) : (
                    <Badge variant="removed">
                      {postDetail.post.removedByAdmin ? 'Removed (Admin)' : 'Removed (Author)'}
                    </Badge>
                  )}
                </div>

                <p className="text-sm font-medium text-[#231817] leading-relaxed whitespace-pre-wrap">
                  {postDetail.post.caption || 'No caption text'}
                </p>

                <div className="flex flex-wrap items-center gap-2 text-xs text-[#786665]">
                  <span>
                    Posted by{' '}
                    <strong className="text-[#231817]">
                      {postDetail.post.author?.name || 'Anonymous'}
                    </strong>{' '}
                    (@{postDetail.post.author?.username || 'unnamed'})
                  </span>
                  {postDetail.post.author?._id && (
                    <Link
                      href={`/dashboard/users?userId=${postDetail.post.author._id}`}
                      className="inline-flex items-center gap-1 text-[#D93D26] font-semibold hover:underline"
                    >
                      Go to Author
                      <ExternalLink className="w-3 h-3" />
                    </Link>
                  )}
                  <span>· {formatDateTimeWithTz(postDetail.post.createdAt)}</span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-2 shrink-0">
                {postDetail.post.status === 'visible' ? (
                  <button
                    type="button"
                    onClick={() =>
                      setRemoveModalPost({
                        _id: postDetail.post._id,
                        captionPreview: postDetail.post.caption,
                      } as ContentListItem)
                    }
                    className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Remove Post
                  </button>
                ) : postDetail.post.removedByAdmin ? (
                  <button
                    type="button"
                    onClick={() =>
                      setRestoreConfirmPost({
                        _id: postDetail.post._id,
                        captionPreview: postDetail.post.caption,
                      } as ContentListItem)
                    }
                    className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Restore Post
                  </button>
                ) : null}
              </div>
            </div>

            {postDetail.post.removalReason && (
              <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-900">
                <span className="font-bold">Removal Reason: </span>
                {postDetail.post.removalReason}
              </div>
            )}

            {/* Reactions Breakdown & List */}
            <div className="space-y-3">
              <h5 className="text-xs font-bold text-[#786665] uppercase tracking-wider">
                Reactions ({postDetail.reactionsPagination?.totalItems ?? 0})
              </h5>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
                {[
                  { key: 'like', label: 'Likes', icon: ThumbsUp, color: 'text-blue-600 bg-blue-50' },
                  { key: 'heart', label: 'Hearts', icon: Heart, color: 'text-rose-600 bg-rose-50' },
                  { key: 'laugh', label: 'Laughs', icon: Laugh, color: 'text-amber-600 bg-amber-50' },
                  { key: 'wow', label: 'Wow', icon: Sparkles, color: 'text-purple-600 bg-purple-50' },
                  { key: 'sad', label: 'Sad', icon: Frown, color: 'text-sky-600 bg-sky-50' },
                  { key: 'angry', label: 'Angry', icon: Flame, color: 'text-orange-600 bg-orange-50' },
                ].map((r) => {
                  const Icon = r.icon;
                  const count =
                    postDetail.post.reactionCounts?.[r.key as keyof typeof postDetail.post.reactionCounts] || 0;
                  return (
                    <div
                      key={r.key}
                      className="p-2.5 rounded-xl bg-white border border-[#EDE4E1] flex flex-col items-center text-center"
                    >
                      <div className={`p-1.5 rounded-lg mb-1 ${r.color}`}>
                        <Icon className="w-3.5 h-3.5" />
                      </div>
                      <span className="font-impact text-base text-[#231817]">{count}</span>
                      <span className="text-[10px] text-[#786665] font-semibold">{r.label}</span>
                    </div>
                  );
                })}
              </div>

              {postDetail.reactions && postDetail.reactions.length > 0 && (
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-2">
                    {postDetail.reactions.map((react) => (
                      <div
                        key={react._id}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FAF7F5] border border-[#EDE4E1] text-[11px]"
                      >
                        <span className="font-semibold text-[#231817]">
                          @{react.user?.username || react.user?.name || 'user'}
                        </span>
                        <span className="text-[#786665]">({capitalize(react.type)})</span>
                      </div>
                    ))}
                  </div>
                  {postDetail.reactionsPagination && postDetail.reactionsPagination.totalPages > 1 && (
                    <PaginationControls
                      pagination={postDetail.reactionsPagination}
                      onPageChange={setReactionsPage}
                    />
                  )}
                </div>
              )}
            </div>

            {/* Comments & Replies */}
            <div>
              <h5 className="text-xs font-bold text-[#786665] uppercase tracking-wider mb-2.5">
                Comments ({postDetail.post.commentCount})
              </h5>
              {postDetail.comments && postDetail.comments.length > 0 ? (
                <div className="space-y-2.5">
                  {postDetail.comments.map((c) => (
                    <div
                      key={c._id}
                      className="p-3.5 rounded-2xl bg-[#FAF7F5] border border-[#EDE4E1]"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-bold text-[#231817]">
                              @{c.author?.username || 'anonymous'}
                            </span>
                            <span className="text-[11px] text-[#9A8785]">
                              {formatDateTimeWithTz(c.createdAt)}
                            </span>
                          </div>
                          <p className="text-xs text-[#231817] mt-1 leading-relaxed break-words">
                            {c.text}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => setCommentToDelete(c)}
                          className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 shrink-0 transition-colors cursor-pointer"
                          title="Remove Comment"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <CommentRepliesPanel comment={c} onDeleteReply={(rep) => setCommentToDelete(rep)} />
                    </div>
                  ))}

                  {postDetail.commentsPagination && postDetail.commentsPagination.totalPages > 1 && (
                    <PaginationControls
                      pagination={postDetail.commentsPagination}
                      onPageChange={setCommentsPage}
                    />
                  )}
                </div>
              ) : (
                <div className="p-4 rounded-2xl bg-[#FAF7F5] border border-[#EDE4E1] text-center text-xs text-[#9A8785] italic">
                  No comments posted yet.
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Remove Post Modal (Optional Reason per §7.3) */}
      <Modal
        isOpen={!!removeModalPost}
        onClose={() => {
          setRemoveModalPost(null);
          resetRemoveForm();
        }}
        title="Remove Post"
        subtitle="Hide this post immediately across all user feeds."
        size="md"
      >
        <form onSubmit={handleRemoveSubmit(onConfirmRemove)} className="space-y-4">
          <div className="p-4 rounded-2xl bg-rose-50/70 border border-rose-200 text-xs text-rose-900 space-y-1">
            <p className="font-bold flex items-center gap-1.5 text-rose-800">
              <AlertTriangle className="w-4 h-4 text-rose-600" />
              Immediate effects:
            </p>
            <p className="text-[11px]">
              The post, comments, and reactions disappear for all users, and the author receives a removal notification. Any magnet earned from this post is kept.
            </p>
          </div>

          <div>
            <label htmlFor="remove-reason" className="block text-xs font-bold text-[#231817] mb-1.5">
              Removal Reason (optional)
            </label>
            <textarea
              id="remove-reason"
              rows={3}
              {...registerRemove('reason')}
              placeholder="e.g., Violates community guidelines..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF7F5] border border-[#EDE4E1] text-sm text-[#231817] placeholder:text-[#9A8785] focus:outline-none focus:border-[#FF644E]"
            />
            {removeErrors.reason && (
              <p className="text-xs font-medium text-rose-600 mt-1">{removeErrors.reason.message}</p>
            )}
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                setRemoveModalPost(null);
                resetRemoveForm();
              }}
              className="px-4 py-2 rounded-xl border border-[#EDE4E1] text-xs font-semibold text-[#786665] hover:bg-[#FAF7F5] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={removeMutation.isPending}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {removeMutation.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Remove Post
            </button>
          </div>
        </form>
      </Modal>

      {/* Restore Post Confirmation */}
      <ConfirmationModal
        isOpen={!!restoreConfirmPost}
        onClose={() => setRestoreConfirmPost(null)}
        onConfirm={() => {
          if (restoreConfirmPost) restoreMutation.mutate(restoreConfirmPost._id);
        }}
        title="Restore Post?"
        description="This post will become visible again across all user feeds and clear the stored removal reason."
        confirmLabel="Restore Post"
        confirmVariant="primary"
        isLoading={restoreMutation.isPending}
      />

      {/* Delete Comment / Reply Confirmation */}
      <ConfirmationModal
        isOpen={!!commentToDelete}
        onClose={() => setCommentToDelete(null)}
        onConfirm={() => {
          if (commentToDelete) deleteCommentMutation.mutate(commentToDelete._id);
        }}
        title={commentToDelete?.parentComment ? 'Remove Reply?' : 'Remove Comment?'}
        description={`Are you sure you want to remove "${commentToDelete?.text || ''}"? If this is a top-level comment, its replies will also be removed.`}
        confirmLabel="Remove"
        confirmVariant="danger"
        isLoading={deleteCommentMutation.isPending}
      />
    </div>
  );
}

export default function ContentPage() {
  return (
    <Suspense fallback={<div className="p-8 text-xs text-[#786665]">Loading content moderation...</div>}>
      <ContentPageContent />
    </Suspense>
  );
}
