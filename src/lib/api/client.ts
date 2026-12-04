// src/lib/api/client.ts
import axios, { AxiosError, AxiosResponse } from 'axios';
import { cleanParams } from '@/lib/utils';
import { getAuthCookie, removeAuthCookie } from '@/lib/cookies';
import {
  DashboardStats,
  UserGrowth,
  GrowthInterval,
  UserListData,
  UserSortBy,
  UserDetail,
  UserFriendsData,
  UserBlocksData,
  UserStatusHistoryData,
  ContentListData,
  ContentDetail,
  CommentRepliesData,
  RemoveCommentResult,
  AdminNotification,
  Pagination,
  ReportListData,
  ReportDetailData,
  CreateNotificationBody,
  UpdateDraftBody,
  SendDraftBody,
  SendDraftResult,
  ResolveReportBody,
  VideoPipelineHealth,
  LoginData,
  AdminMe,
  AuditLogData,
  AuditEntityType,
  SignUpMethod,
  ApiSuccess,
} from '@/types/api';

// Base URL without trailing slash
const rawBaseUrl = process.env.NEXT_PUBLIC_API_URL || "https://api.staging.refrigeratorpics.com";
const BASE_URL = rawBaseUrl.replace(/\/+$/, '');

export const apiClient = axios.create({
  baseURL: BASE_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Interceptor: Attach Bearer token on every request
apiClient.interceptors.request.use((config) => {
  if (typeof window !== 'undefined') {
    const token = getAuthCookie() || sessionStorage.getItem('adminToken');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  }
  return config;
});

// Interceptor: Handle 401 globally, clearing session and redirecting (except auth routes)
apiClient.interceptors.response.use(
  (response: AxiosResponse) => response,
  (error: AxiosError<{ message?: string; error?: { path: string; message: string }[] }>) => {
    const status = error.response?.status;
    const message = error.response?.data?.message;

    if (typeof window !== 'undefined' && status === 401) {
      const url = error.config?.url || '';
      const isPublicAuth =
        url.includes('/admin/auth/login') ||
        url.includes('/admin/auth/forgot-password') ||
        url.includes('/admin/auth/reset-password') ||
        url.includes('/auth/');
      if (!isPublicAuth) {
        removeAuthCookie();
        sessionStorage.removeItem('adminToken');
        sessionStorage.removeItem('adminUser');
        window.location.assign(
          '/login?reason=' + encodeURIComponent(message || 'Session expired. Please log in again.')
        );
      }
    }
    return Promise.reject(error);
  }
);

// ----------------- API Services -----------------

// Module 1: Auth, Profile & Audit Logs
export const authApi = {
  login: async (email: string, password: string): Promise<ApiSuccess<LoginData>> => {
    const res = await apiClient.post<ApiSuccess<LoginData>>('/admin/auth/login', { email, password });
    return res.data;
  },

  logout: async (): Promise<ApiSuccess<null>> => {
    const res = await apiClient.post<ApiSuccess<null>>('/admin/auth/logout');
    return res.data;
  },

  getMe: async (): Promise<AdminMe> => {
    const res = await apiClient.get<ApiSuccess<AdminMe>>('/admin/me');
    return res.data.data;
  },

  updateMe: async (name: string): Promise<ApiSuccess<AdminMe>> => {
    const res = await apiClient.patch<ApiSuccess<AdminMe>>('/admin/me', { name });
    return res.data;
  },

  forgotPassword: async (email: string): Promise<ApiSuccess<null>> => {
    const res = await apiClient.post<ApiSuccess<null>>('/admin/auth/forgot-password', { email });
    return res.data;
  },

  resetPasswordByLink: async (token: string, password: string): Promise<ApiSuccess<null>> => {
    const res = await apiClient.post<ApiSuccess<null>>('/admin/auth/reset-password', { token, password });
    return res.data;
  },

  verifyOtp: async (email: string, otp: string): Promise<ApiSuccess<{ resetToken: string }>> => {
    const res = await apiClient.post<ApiSuccess<{ resetToken: string }>>('/auth/verify-otp', {
      email,
      otp,
      purpose: 'reset',
      role: 'superadmin',
    });
    return res.data;
  },

  resetPassword: async (resetToken: string, password: string): Promise<ApiSuccess<null>> => {
    const res = await apiClient.post<ApiSuccess<null>>('/auth/reset-password', { resetToken, password });
    return res.data;
  },
};

export const auditLogsApi = {
  getLogs: async (params: {
    page?: number;
    limit?: number;
    adminId?: string;
    action?: string;
    entityType?: AuditEntityType;
    entityId?: string;
    search?: string;
    dateFrom?: string;
    dateTo?: string;
    timezone?: string;
  }): Promise<AuditLogData> => {
    const cleaned = cleanParams(params);
    const res = await apiClient.get<ApiSuccess<AuditLogData>>('/admin/audit-logs', { params: cleaned });
    return res.data.data;
  },

  getActions: async (): Promise<string[]> => {
    const res = await apiClient.get<ApiSuccess<{ actions: string[] }>>('/admin/audit-logs/actions');
    return res.data.data.actions || [];
  },
};

// Module 2: Dashboard Analytics
export const analyticsApi = {
  getStats: async (timezone?: string): Promise<DashboardStats> => {
    const res = await apiClient.get<ApiSuccess<DashboardStats>>('/admin/analytics/stats', {
      params: cleanParams({ timezone }),
    });
    return res.data.data;
  },

  getUserGrowth: async (params: {
    from?: string;
    to?: string;
    interval?: GrowthInterval;
    timezone?: string;
  }): Promise<UserGrowth> => {
    const res = await apiClient.get<ApiSuccess<UserGrowth>>('/admin/analytics/user-growth', {
      params: cleanParams(params),
    });
    return res.data.data;
  },
};

// Module 3: Users
export const usersApi = {
  getUsers: async (params: {
    page?: number;
    limit?: number;
    search?: string;
    isDeactivatedByAdmin?: string;
    isProfileCompleted?: string;
    showDeleted?: string;
    method?: SignUpMethod;
    joinedFrom?: string;
    joinedTo?: string;
    timezone?: string;
    sortBy?: UserSortBy;
    sortOrder?: 'asc' | 'desc';
  }): Promise<UserListData> => {
    const cleaned = cleanParams(params);
    const res = await apiClient.get<ApiSuccess<UserListData>>('/admin/users', { params: cleaned });
    return res.data.data;
  },

  getUserDetail: async (userId: string): Promise<UserDetail> => {
    const res = await apiClient.get<ApiSuccess<UserDetail>>(`/admin/users/${userId}`);
    return res.data.data;
  },

  getUserFriends: async (userId: string, params?: { page?: number; limit?: number }): Promise<UserFriendsData> => {
    const res = await apiClient.get<ApiSuccess<UserFriendsData>>(`/admin/users/${userId}/friends`, {
      params: cleanParams(params || {}),
    });
    return res.data.data;
  },

  getUserBlocks: async (
    userId: string,
    params?: { direction?: 'blocked' | 'blockedBy'; page?: number; limit?: number }
  ): Promise<UserBlocksData> => {
    const res = await apiClient.get<ApiSuccess<UserBlocksData>>(`/admin/users/${userId}/blocks`, {
      params: cleanParams(params || {}),
    });
    return res.data.data;
  },

  getUserStatusHistory: async (
    userId: string,
    params?: { page?: number; limit?: number }
  ): Promise<UserStatusHistoryData> => {
    const res = await apiClient.get<ApiSuccess<UserStatusHistoryData>>(`/admin/users/${userId}/status-history`, {
      params: cleanParams(params || {}),
    });
    return res.data.data;
  },

  updateStatus: async (
    userId: string,
    action: 'activate' | 'deactivate',
    reason?: string
  ): Promise<ApiSuccess<null>> => {
    const trimmed = reason?.trim();
    const payload = action === 'deactivate' && trimmed ? { action, reason: trimmed } : { action };
    const res = await apiClient.patch<ApiSuccess<null>>(`/admin/users/${userId}/status`, payload);
    return res.data;
  },

  deleteUser: async (userId: string): Promise<ApiSuccess<null>> => {
    const res = await apiClient.delete<ApiSuccess<null>>(`/admin/users/${userId}`);
    return res.data;
  },

  getUserRemovedPosts: async (userId: string): Promise<ContentListData> => {
    const res = await apiClient.get<ApiSuccess<ContentListData>>('/admin/content/posts', {
      params: { author: userId, status: 'removed', limit: 20 },
    });
    return res.data.data;
  },
};

// Module 4: Content Moderation
export const contentApi = {
  getPosts: async (params: {
    page?: number;
    limit?: number;
    category?: 'family' | 'food' | 'fun';
    status?: 'visible' | 'removed';
    author?: string;
    search?: string;
    dateFrom?: string;
    dateTo?: string;
  }): Promise<ContentListData> => {
    const cleaned = cleanParams(params);
    const res = await apiClient.get<ApiSuccess<ContentListData>>('/admin/content/posts', { params: cleaned });
    return res.data.data;
  },

  getPostDetail: async (
    postId: string,
    params?: {
      commentsPage?: number;
      commentsLimit?: number;
      reactionsPage?: number;
      reactionsLimit?: number;
    }
  ): Promise<ContentDetail> => {
    const res = await apiClient.get<ApiSuccess<ContentDetail>>(`/admin/content/posts/${postId}`, {
      params: cleanParams(params || {}),
    });
    return res.data.data;
  },

  getCommentReplies: async (
    commentId: string,
    params?: { page?: number; limit?: number }
  ): Promise<CommentRepliesData> => {
    const res = await apiClient.get<ApiSuccess<CommentRepliesData>>(
      `/admin/content/comments/${commentId}/replies`,
      { params: cleanParams(params || {}) }
    );
    return res.data.data;
  },

  updatePostStatus: async (
    postId: string,
    action: 'remove' | 'restore',
    reason?: string
  ): Promise<ApiSuccess<null>> => {
    const trimmed = reason?.trim();
    const payload = action === 'remove' && trimmed ? { action, reason: trimmed } : { action };
    const res = await apiClient.patch<ApiSuccess<null>>(`/admin/content/posts/${postId}/status`, payload);
    return res.data;
  },

  deleteComment: async (commentId: string): Promise<ApiSuccess<RemoveCommentResult>> => {
    const res = await apiClient.delete<ApiSuccess<RemoveCommentResult>>(`/admin/content/comments/${commentId}`);
    return res.data;
  },
};

// Module 5: Notifications
export const notificationsApi = {
  getNotifications: async (params: {
    page?: number;
    limit?: number;
    status?: 'draft' | 'scheduled' | 'sent' | 'cancelled';
    targetAudience?: 'active_users' | 'custom';
    search?: string;
    sortBy?: 'createdAt' | 'scheduledAt';
    sortOrder?: 'asc' | 'desc';
  }): Promise<{ notifications: AdminNotification[]; pagination: Pagination }> => {
    const cleaned = cleanParams(params);
    const res = await apiClient.get<{
      success: boolean;
      message: string;
      data: AdminNotification[];
      pagination: Pagination;
    }>('/admin/notifications', { params: cleaned });
    return {
      notifications: res.data.data || [],
      pagination: res.data.pagination || {
        itemsPerPage: params.limit || 10,
        currentPage: params.page || 1,
        totalItems: res.data.data?.length || 0,
        totalPages: 1,
      },
    };
  },

  getNotificationDetail: async (notificationId: string): Promise<AdminNotification> => {
    const res = await apiClient.get<ApiSuccess<AdminNotification>>(`/admin/notifications/${notificationId}`);
    return res.data.data;
  },

  createNotification: async (
    body: CreateNotificationBody
  ): Promise<ApiSuccess<{ notificationContentId: string }>> => {
    const res = await apiClient.post<ApiSuccess<{ notificationContentId: string }>>(
      '/admin/notifications',
      cleanParams(body as unknown as Record<string, unknown>)
    );
    return res.data;
  },

  updateDraft: async (
    notificationId: string,
    body: UpdateDraftBody
  ): Promise<ApiSuccess<AdminNotification>> => {
    // Preserve explicit null on targetAudience; strip only undefined
    const payload = Object.fromEntries(
      Object.entries(body).filter(([, v]) => v !== undefined)
    );
    const res = await apiClient.patch<ApiSuccess<AdminNotification>>(
      `/admin/notifications/${notificationId}`,
      payload
    );
    return res.data;
  },

  sendDraft: async (
    notificationId: string,
    body?: SendDraftBody
  ): Promise<ApiSuccess<SendDraftResult>> => {
    const payload = body?.scheduledAt ? { scheduledAt: body.scheduledAt } : undefined;
    const res = await apiClient.post<ApiSuccess<SendDraftResult>>(
      `/admin/notifications/${notificationId}/send`,
      payload
    );
    return res.data;
  },

  cancelNotification: async (notificationId: string): Promise<ApiSuccess<null>> => {
    const res = await apiClient.patch<ApiSuccess<null>>(`/admin/notifications/${notificationId}/status`, {
      action: 'cancel',
    });
    return res.data;
  },

  deleteDraft: async (notificationId: string): Promise<ApiSuccess<null>> => {
    const res = await apiClient.delete<ApiSuccess<null>>(`/admin/notifications/${notificationId}`);
    return res.data;
  },
};

// Module 6: Reports & Private Chat
export const reportsApi = {
  getReports: async (params: {
    page?: number;
    limit?: number;
    status?: 'pending' | 'under_review' | 'resolved' | 'dismissed';
    reason?: string;
    search?: string;
    reportedUserId?: string;
    dateFrom?: string;
    dateTo?: string;
    timezone?: string;
  }): Promise<ReportListData> => {
    const cleaned = cleanParams(params);
    const res = await apiClient.get<ApiSuccess<ReportListData>>('/admin/reports', { params: cleaned });
    return res.data.data;
  },

  getReportDetail: async (reportId: string): Promise<ReportDetailData> => {
    const res = await apiClient.get<ApiSuccess<ReportDetailData>>(`/admin/reports/${reportId}`);
    return res.data.data;
  },

  resolveReport: async (reportId: string, body: ResolveReportBody): Promise<ApiSuccess<null>> => {
    const res = await apiClient.patch<ApiSuccess<null>>(
      `/admin/reports/${reportId}/status`,
      cleanParams(body as unknown as Record<string, unknown>)
    );
    return res.data;
  },
};

// Module 7: Video Transcoding Pipeline Health
export const pipelineApi = {
  getPipelineHealth: async (): Promise<VideoPipelineHealth> => {
    const res = await apiClient.get<ApiSuccess<VideoPipelineHealth>>('/admin/video-processing');
    return res.data.data;
  },
};
