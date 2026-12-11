// src/components/layout/header.tsx
'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Clock,
  ShieldCheck,
  ChevronDown,
  LayoutDashboard,
  ShieldAlert,
  Bell,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  UserPen,
  Loader2,
} from 'lucide-react';
import { useAuth } from '@/lib/context/auth-context';
import { useSidebar } from '@/lib/context/sidebar-context';
import { useToast } from '@/lib/context/toast-context';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import { ConfirmationModal } from '@/components/common/confirmation-modal';
import { Modal } from '@/components/common/modal';
import { HamburgerIcon } from '@/components/ui/hamburger-icon';
import { stripEmojis } from '@/lib/utils';

interface HeaderProps {
  onToggleSidebar?: () => void;
  title: string;
  subtitle?: string;
}

export function Header({ onToggleSidebar, title, subtitle }: HeaderProps) {
  const { admin, logout, updateAdminName } = useAuth();
  const { isCollapsed, toggleCollapsed, isMobileOpen, toggleMobileOpen } = useSidebar();
  const { error: toastError } = useToast();
  const [timeString, setTimeString] = useState<string>('');
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const [isSavingName, setIsSavingName] = useState(false);

  useEffect(() => {
    const updateTime = () => {
      try {
        const now = new Date();
        const formatted = new Intl.DateTimeFormat(undefined, {
          hour: 'numeric',
          minute: '2-digit',
          second: '2-digit',
          timeZoneName: 'short',
        }).format(now);
        setTimeString(formatted);
      } catch {
        setTimeString(new Date().toLocaleTimeString());
      }
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  const displayName = admin?.name || admin?.email || 'Super Admin';

  const handleOpenProfileModal = () => {
    setNameInput(admin?.name || '');
    setShowProfileModal(true);
  };

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = nameInput.trim();
    if (!trimmed || trimmed.length > 100) {
      toastError('Display name must be between 1 and 100 characters.');
      return;
    }
    setIsSavingName(true);
    try {
      await updateAdminName(trimmed);
      setShowProfileModal(false);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Failed to update display name';
      toastError(msg);
    } finally {
      setIsSavingName(false);
    }
  };

  return (
    <>
      <header className="sticky top-0 z-30 w-full bg-white/90 backdrop-blur-md border-b border-[#EDE4E1] px-6 py-4 transition-all">
        <div className="flex items-center justify-between gap-4">
          {/* Left: Mobile hamburger, Desktop collapse button & Titles */}
          <div className="flex items-center gap-3">
            <HamburgerIcon
              isOpen={isMobileOpen}
              onClick={() => {
                toggleMobileOpen();
                onToggleSidebar?.();
              }}
              aria-controls="mobile-sidebar"
              className="-ml-2 md:hidden"
            />

            <button
              type="button"
              onClick={toggleCollapsed}
              className="hidden md:flex p-2 -ml-1 rounded-2xl text-[#786665] hover:text-[#FF644E] hover:bg-[#FFF0ED] border border-transparent hover:border-[#FFD5CC] transition-all cursor-pointer"
              title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {isCollapsed ? (
                <PanelLeftOpen className="w-5 h-5 text-[#FF644E]" />
              ) : (
                <PanelLeftClose className="w-5 h-5" />
              )}
            </button>

            <div>
              <h1 className="font-impact text-2xl text-[#231817] tracking-wide leading-tight">
                {title}
              </h1>
              {subtitle && (
                <p className="text-xs text-[#786665] font-medium hidden sm:block mt-0.5">
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          {/* Right: Clock & Admin Profile Dropdown */}
          <div className="flex items-center gap-3">
            <div className="hidden lg:flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#FAF7F5] border border-[#EDE4E1] text-xs font-semibold text-[#786665]">
              <Clock className="w-3.5 h-3.5 text-[#FF644E]" />
              <span>{timeString}</span>
            </div>

            <DropdownMenu>
              <DropdownMenuTrigger className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#FFF0ED] border border-[#FFD5CC] text-xs font-bold text-[#E03A22] hover:bg-[#FFE6E0] transition-colors cursor-pointer outline-none focus:ring-2 focus:ring-[#FF644E]/20">
                <ShieldCheck className="w-4 h-4 text-[#FF644E]" />
                <span className="hidden sm:inline max-w-[180px] truncate">{displayName}</span>
                <ChevronDown className="w-3.5 h-3.5 opacity-70" />
              </DropdownMenuTrigger>

              <DropdownMenuContent align="end" className="w-60">
                <DropdownMenuLabel>
                  <div className="font-bold text-[#231817] truncate">{displayName}</div>
                  {admin?.name && (
                    <div className="text-[11px] text-[#786665] font-normal truncate">{admin.email}</div>
                  )}
                  <div className="text-[10px] text-[#9A8785] font-normal mt-0.5">Super Admin</div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />

                <DropdownMenuItem onClick={handleOpenProfileModal} className="flex items-center gap-2 cursor-pointer">
                  <UserPen className="w-4 h-4 text-[#786665]" />
                  <span>Edit Display Name</span>
                </DropdownMenuItem>
                <DropdownMenuSeparator />

                <DropdownMenuItem asChild>
                  <Link href="/dashboard" className="flex items-center gap-2 w-full">
                    <LayoutDashboard className="w-4 h-4 text-[#786665]" />
                    <span>Dashboard</span>
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/dashboard/reports" className="flex items-center gap-2 w-full">
                    <ShieldAlert className="w-4 h-4 text-[#786665]" />
                    <span>Review Reports</span>
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/dashboard/notifications" className="flex items-center gap-2 w-full">
                    <Bell className="w-4 h-4 text-[#786665]" />
                    <span>Broadcasts</span>
                  </Link>
                </DropdownMenuItem>

                <DropdownMenuSeparator />
                <DropdownMenuItem
                  variant="danger"
                  onClick={() => setShowLogoutConfirm(true)}
                  className="flex items-center gap-2 text-rose-600 focus:text-rose-600"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Log Out</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>

      {/* Edit Display Name Modal (PATCH /admin/me) */}
      <Modal
        isOpen={showProfileModal}
        onClose={() => !isSavingName && setShowProfileModal(false)}
        title="Edit Display Name"
        description="Update your Super Admin display name shown in the top bar and audit logs."
        size="sm"
      >
        <form onSubmit={handleSaveName} className="space-y-4">
          <div>
            <label htmlFor="admin-display-name" className="block text-xs font-bold text-[#231817] mb-1.5">
              Display Name *
            </label>
            <input
              id="admin-display-name"
              type="text"
              maxLength={100}
              value={nameInput}
              onChange={(e) => setNameInput(stripEmojis(e.target.value))}
              placeholder="Enter display name"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF7F5] border border-[#EDE4E1] text-sm text-[#231817] focus:outline-none focus:border-[#FF644E]"
              required
            />
            <p className="text-[11px] text-[#9A8785] mt-1">Emoji characters aren’t allowed.</p>
            <p className="text-[11px] text-[#786665] mt-1">{nameInput.trim().length}/100 characters</p>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowProfileModal(false)}
              disabled={isSavingName}
              className="px-4 py-2 rounded-xl border border-[#EDE4E1] text-xs font-semibold text-[#786665] hover:text-[#231817] hover:bg-[#FAF7F5] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSavingName}
              className="px-4 py-2 rounded-xl bg-[#FF644E] hover:bg-[#F04730] text-white text-xs font-semibold flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {isSavingName && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Save Name
            </button>
          </div>
        </form>
      </Modal>

      {/* Logout Confirmation Modal */}
      <ConfirmationModal
        isOpen={showLogoutConfirm}
        onClose={() => setShowLogoutConfirm(false)}
        onConfirm={() => {
          setShowLogoutConfirm(false);
          logout();
        }}
        title="Confirm Sign Out"
        description="Are you sure you want to sign out of Refrigerator Pictures Super Admin? This will end your active session across all browsers."
        confirmLabel="Log Out"
        confirmVariant="danger"
      />
    </>
  );
}
