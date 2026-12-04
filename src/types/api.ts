// src/types/api.ts
// Direct mapping to Refrigerator Pictures — Super Admin Backend Integration Guide (§13)

export type ObjectId = string; // 24-char hex
export type ISODate = string; // "2026-10-15T11:23:43.111Z" (UTC)

export interface Pagination {
  itemsPerPage: number;
  currentPage: number;
  totalItems: number;
  totalPages: number;
}

export interface ApiSuccess<T> {
  success: true;
  message: string;
  data: T;
  pagination?: Pagination; // only on GET /admin/notifications
}

export interface ApiError {
  success: false;
  message: string;
  error?: { path: string; message: string }[]; // 422 only; "error", singular
}

export type Category = 'family' | 'food' | 'fun';
export type SignUpMethod = 'email' | 'google' | 'apple';

export interface FileRef {
  _id: ObjectId;
  key: string | null;
  location: string | null;
  mimetype?: string | null;
  size?: number | null;
  fileName?: string | null;
  video?: VideoInfo | null;
}

export interface VideoInfo {
  status: 'none' | 'pending' | 'processing' | 'ready' | 'failed';
  failureReason: string | null;
  hlsUrl: string | null;
  posterUrl: string | null;
  durationSec: number | null;
  width: number | null;
  height: number | null;
}

export interface UserStub {
  _id: ObjectId;
  name: string | null;
  username: string | null;
  profilePicture: FileRef | null;
}

// ---------- Module 1: Admin Access & Audit Logs ----------
export interface AdminUser {
  id: ObjectId;
  email: string;
  name: string | null;
  role: 'superadmin';
}

export interface LoginData {
  token: string;
  admin: AdminUser;
}

export interface AdminMe {
  id: ObjectId;
  email: string;
  name: string | null;
  role: 'superadmin';
  createdAt: ISODate;
  lastActivityAt: ISODate | null;
}

export interface VerifyOtpData {
  resetToken: string;
}

export interface ResetPasswordBody {
  token: string;
  password: string;
}

export type AuditAction =
  | 'admin.login'
  | 'admin.login_failed'
  | 'admin.account_locked'
  | 'admin.logout'
  | 'admin.password_reset_requested'
  | 'admin.password_reset'
  | 'admin.update_profile'
  | 'user.block'
  | 'user.unblock'
  | 'user.delete'
  | 'post.remove'
  | 'post.restore'
  | 'comment.remove'
  | 'notification.create'
  | 'notification.edit_draft'
  | 'notification.send'
  | 'notification.cancel'
  | 'notification.delete_draft'
  | 'report.resolve'
  | 'report.dismiss'
  | 'admin.request';

export type AuditEntityType =
  | 'user'
  | 'post'
  | 'comment'
  | 'notification'
  | 'report'
  | 'admin';

export interface AuditLogEntry {
  _id: ObjectId;
  admin: { _id: ObjectId | null; email: string; name: string | null } | null;
  action: AuditAction;
  entityType: AuditEntityType | null;
  entityId: ObjectId | null;
  entityLabel: string | null;
  summary: string;
  details: Record<string, unknown> | null;
  ip: string | null;
  createdAt: ISODate;
}

export interface AuditLogData {
  logs: AuditLogEntry[];
  pagination: Pagination;
}

// ---------- Module 2: Dashboard Analytics ----------
export interface DashboardStats {
  totalUsers: number;
  newUsersToday: number;
  newUsersLast7Days: number;
  newUsersLast30Days: number;
  blockedUsers: number;
  timezone: string;
  activeUsers: number;
  totalPosts: number;
  postsByCategory: Partial<Record<Category, number>>;
  totalFriendships: number;
  pendingReports: number;
}

export type GrowthInterval = 'day' | 'week' | 'month';

export interface UserGrowthPoint {
  date: string; // 'YYYY-MM-DD'
  newUsers: number;
  totalUsers: number;
}

export interface UserGrowth {
  from: string;
  to: string;
  interval: GrowthInterval;
  timezone: string;
  totalNewUsers: number;
  points: UserGrowthPoint[];
}

// ---------- Module 3: Users ----------
export interface UserListItem {
  _id: ObjectId;
  name: string | null;
  username: string | null;
  email: string;
  profilePicture: FileRef | null;
  dob: ISODate | null;
  isEmailVerified: boolean;
  isProfileCompleted: boolean;
  isDeactivatedByAdmin: boolean;
  isDeleted: boolean;
  createdAt: ISODate;
  method: SignUpMethod;
  friendsCount: number;
  postsCount: number;
}

export type UserSortBy =
  | 'createdAt'
  | 'name'
  | 'email'
  | 'method'
  | 'friendsCount'
  | 'postsCount'
  | 'status';

export interface UserListData {
  users: UserListItem[];
  pagination: Pagination;
}

export interface UserActivity {
  commentsMade: number;
  reactionsGiven: number;
  commentsReceived: number;
  reactionsReceived: number;
  usersBlocked: number;
  blockedByUsers: number;
}

export interface UserStatusEvent {
  _id: ObjectId;
  action: 'deactivate' | 'activate';
  reason: string | null;
  admin: { _id: ObjectId; email: string } | null;
  report: ObjectId | null;
  createdAt: ISODate;
}

export interface UserRow {
  _id: ObjectId;
  name: string | null;
  username: string | null;
  email: string;
  profilePicture: FileRef | null;
  isDeactivatedByAdmin: boolean;
  isDeleted: boolean;
}

export type UserFriend = UserRow & { friendsSince: ISODate };
export type UserBlockRow = UserRow & { blockedAt: ISODate };

export interface UserFriendsData {
  friends: UserFriend[];
  pagination: Pagination;
}

export interface UserBlocksData {
  direction: 'blocked' | 'blockedBy';
  users: UserBlockRow[];
  pagination: Pagination;
}

export interface UserStatusHistoryData {
  events: UserStatusEvent[];
  pagination: Pagination;
}

export interface UserDetail {
  user: UserListItem & {
    bio: string | null;
    method: SignUpMethod | null;
    friendsCount: number;
    postsCount: number;
    favoriteVacationDestinations: string[];
    favoriteActivities: string[];
    favoriteRestaurants: string[];
    deactivationReason: string | null;
    notificationPreferences: {
      friendRequests: boolean;
      messages: boolean;
      likesAndComments: boolean;
      magnets: boolean;
      muteAll: boolean;
    };
    updatedAt: ISODate;
  };
  postCounts: Partial<Record<Category, number>>;
  magnets: { _id: ObjectId; user: ObjectId; category: Category; earnedAt: ISODate }[];
  reports: UserReportItem[];
  activity: UserActivity;
  statusHistory: { total: number; events: UserStatusEvent[] };
}

export interface UserReportItem {
  _id: ObjectId;
  reporter: UserStub | null;
  entityType: ReportEntityType;
  entityId: ObjectId;
  reportedUserId: ObjectId | null;
  messageId: ObjectId | null;
  reason: string;
  description: string | null;
  status: ReportStatus;
  adminNotes: string | null;
  createdAt: ISODate;
}

// ---------- Module 4: Content Moderation ----------
export type PostStatus = 'visible' | 'removed';
export type ReactionType = 'like' | 'heart' | 'laugh' | 'wow' | 'sad' | 'angry';

export interface ContentListItem {
  _id: ObjectId;
  author: UserStub | null;
  category: Category;
  captionPreview: string | null;
  thumbnail: FileRef | null;
  mediaCount: number;
  totalReactions: number;
  commentCount: number;
  status: PostStatus;
  removedByAdmin: boolean;
  removalReason: string | null;
  createdAt: ISODate;
}

export interface ContentListData {
  posts: ContentListItem[];
  pagination: Pagination;
}

export interface AdminComment {
  _id: ObjectId;
  parentComment: ObjectId | null;
  author: UserStub | null;
  text: string;
  replyCount: number;
  likeCount: number;
  createdAt: ISODate;
}

export interface CommentRepliesData {
  comment: AdminComment & { post: ObjectId };
  replies: AdminComment[];
  pagination: Pagination;
}

export interface RemoveCommentResult {
  removed: number;
  postCommentCount: number;
  parentReplyCount: number | null;
}

export interface ContentDetail {
  post: {
    _id: ObjectId;
    author: UserStub | null;
    category: Category;
    caption: string | null;
    media: { file: FileRef | null; thumbnail: FileRef | null }[];
    isPolaroid: boolean;
    status: PostStatus;
    removedByAdmin: boolean;
    removalReason: string | null;
    reactionCounts: Record<ReactionType, number>;
    commentCount: number;
    createdAt: ISODate;
    updatedAt: ISODate;
  };
  comments: AdminComment[];
  commentsPagination: Pagination;
  reactions: {
    _id: ObjectId;
    user: UserStub | null;
    type: ReactionType;
    createdAt: ISODate;
  }[];
  reactionsPagination: Pagination;
}

// ---------- Module 5: Notifications ----------
export type NotificationStatus = 'draft' | 'scheduled' | 'sent' | 'cancelled';
export type Audience = 'active_users' | 'custom';

export interface NotificationDelivery {
  recipientCount: number;
  readCount: number;
  push: { attempted: number; succeeded: number; failed: number } | null;
  recorded: boolean;
}

export interface AdminNotification {
  _id: ObjectId;
  title: string;
  description: string;
  targetAudience: Audience | null;
  scheduledAt: ISODate | null;
  sentAt: ISODate | null;
  status: NotificationStatus;
  delivery: NotificationDelivery | null;
  customUsers?: ObjectId[];
  customUsersCount?: number;
  customUsersInfo?: (UserStub & { isDeleted?: boolean })[];
  createdAt: ISODate;
  updatedAt: ISODate;
}

export interface CreateNotificationBody {
  title: string;
  description: string;
  targetAudience?: Audience;
  customUsers?: ObjectId[];
  scheduledAt?: ISODate;
  saveAsDraft?: boolean;
}

export interface UpdateDraftBody {
  title?: string;
  description?: string;
  targetAudience?: Audience | null;
  customUsers?: ObjectId[];
}

export interface SendDraftBody {
  scheduledAt?: ISODate;
}

export interface SendDraftResult {
  notificationContentId: ObjectId;
  status: 'sent' | 'scheduled';
}

// ---------- Module 6: Reports & Private Chat ----------
export type ReportStatus = 'pending' | 'under_review' | 'resolved' | 'dismissed';
export type ReportEntityType = 'User' | 'Post' | 'Chat';

export interface ReportPerson {
  _id: ObjectId;
  name: string | null;
  email: string;
  profilePicture: { _id: ObjectId; key: string | null; location?: string | null } | null;
  isDeactivatedByAdmin?: boolean;
}

export interface ReportListItem {
  _id: ObjectId;
  withdrawnByReporter?: boolean;
  withdrawnAt?: ISODate | null;
  reporter: ReportPerson | null;
  reportedUserId: ReportPerson | null;
  entityType: ReportEntityType;
  entityId: Record<string, unknown> | null;
  messageId: ObjectId | null;
  reportedUserReportCount: number | null;
  reason: string;
  description: string | null;
  status: ReportStatus;
  resolvedBy: { _id: ObjectId; email: string } | null;
  resolvedAt: ISODate | null;
  adminNotes: string | null;
  createdAt: ISODate;
}

export interface ReportListData {
  reports: ReportListItem[];
  pagination: Pagination;
}

export interface ChatMessage {
  _id: ObjectId;
  chatId: ObjectId;
  sender: ObjectId;
  type: 'text' | 'image' | 'video';
  content: string | null;
  media: (FileRef | null)[];
  isDeletedForEveryone: boolean;
  deliveryState?: 'normal' | 'blocked';
  createdAt: ISODate;
}

export interface ReportDetailData {
  report: ReportListItem;
  messageContext: null | {
    source: 'snapshot' | 'live';
    capturedAt: ISODate | null;
    message: ChatMessage | null;
    before: ChatMessage[];
    after: ChatMessage[];
  };
}

export interface ResolveReportBody {
  action: 'resolve' | 'dismiss';
  adminNotes: string;
  suspendUser?: boolean;
}

// ---------- Module 7: Video Processing Pipeline Health ----------
export interface VideoPipelineHealth {
  generatedAt: ISODate;
  hlsEnabled: boolean;
  healthy: boolean;
  attention: string[];
  files: {
    byStatus: {
      none: number;
      pending: number;
      processing: number;
      ready: number;
      failed: number;
    };
    legacyRemaining: number;
  };
  queue: unknown | null;
  pipeline: {
    oldestPendingAt: ISODate | null;
    oldestPendingAgeSec?: number | null;
    pendingOverTenMinutes?: number;
    legacyPending?: number;
    stuckProcessingCount: number;
    recentFailures: unknown[];
  };
}
