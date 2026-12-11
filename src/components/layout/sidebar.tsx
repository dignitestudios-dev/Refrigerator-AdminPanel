// src/components/layout/sidebar.tsx
'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  Users,
  Image as ImageIcon,
  Bell,
  ShieldAlert,
  Activity,
  History,
  LogOut,
  ChevronsUpDown,
  PanelLeftClose,
  PanelLeftOpen,
  X,
  UserPen,
  Loader2,
} from 'lucide-react';
import { useAuth } from '@/lib/context/auth-context';
import { useToast } from '@/lib/context/toast-context';
import { useSidebar } from '@/lib/context/sidebar-context';
import { useQuery } from '@tanstack/react-query';
import { analyticsApi } from '@/lib/api/client';
import { cn } from '@/lib/utils';
import { ConfirmationModal } from '@/components/common/confirmation-modal';
import { Modal } from '@/components/common/modal';
import { stripEmojis } from '@/lib/utils';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';

interface SidebarProps {
  isOpen?: boolean;
  onClose?: () => void;
}

export function Sidebar({ isOpen: propIsOpen, onClose: propOnClose }: SidebarProps) {
  const pathname = usePathname();
  const { admin, logout, updateAdminName } = useAuth();
  const { error: toastError } = useToast();
  const {
    isCollapsed,
    toggleCollapsed,
    isMobileOpen,
    closeMobile,
  } = useSidebar();

  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const [isSavingName, setIsSavingName] = useState(false);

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

  // Allow optional props to override context for mobile drawer
  const effectiveIsOpen = propIsOpen !== undefined ? propIsOpen : isMobileOpen;
  const effectiveOnClose = propOnClose !== undefined ? propOnClose : closeMobile;

  // Fetch live pending reports count for sidebar badge indicator
  const { data: stats } = useQuery({
    queryKey: ['dashboardStats'],
    queryFn: () => analyticsApi.getStats(),
    refetchInterval: 60000,
  });

  const pendingReportsCount = stats?.pendingReports ?? 0;

  const navSections = [
    {
      title: 'Platform',
      items: [
        {
          label: 'Dashboard',
          href: '/dashboard',
          icon: LayoutDashboard,
        },
        {
          label: 'User Management',
          href: '/dashboard/users',
          icon: Users,
        },
      ],
    },
    {
      title: 'Moderation & Feeds',
      items: [
        {
          label: 'Content Moderation',
          href: '/dashboard/content',
          icon: ImageIcon,
        },
        {
          label: 'Reports & Chats',
          href: '/dashboard/reports',
          icon: ShieldAlert,
          badge: pendingReportsCount > 0 ? pendingReportsCount : undefined,
        },
        {
          label: 'Broadcasts',
          href: '/dashboard/notifications',
          icon: Bell,
        },
      ],
    },
    {
      title: 'System',
      items: [
        {
          label: 'Audit Logs',
          href: '/dashboard/audit-logs',
          icon: History,
        },
        // {
        //   label: 'Pipeline Health',
        //   href: '/dashboard/pipeline',
        //   icon: Activity,
        // },
      ],
    },
  ];

  return (
    <>
      {/* Mobile backdrop */}
      {effectiveIsOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#231817]/45 backdrop-blur-sm md:hidden animate-in fade-in duration-200 motion-reduce:animate-none"
          onClick={effectiveOnClose}
        />
      )}

      {/* Sidebar container */}
      <aside
        id="mobile-sidebar"
        className={cn(
          "fixed top-0 bottom-0 left-0 z-40 bg-gradient-to-b from-white via-white to-[#FFFAF8] border-r border-[#EDE4E1]  flex flex-col transition-[width,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
          "w-72",
          isCollapsed && "md:w-20",
          effectiveIsOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"
        )}
      >
        {/* Brand / Logo Header */}
        <div
          className={cn(
            "border-b border-[#EDE4E1] flex items-center shrink-0 transition-all duration-300",
            isCollapsed
              ? "px-5 py-4 justify-between gap-3 md:px-2 md:py-3.5 md:justify-center md:flex-col md:gap-2"
              : "px-5 py-4 justify-between gap-3"
          )}
        >
          {/* Brand lockup — always expanded on mobile; icon-only on desktop when collapsed */}
          <div className={cn("flex items-center gap-3 min-w-0", isCollapsed && "md:justify-center")}>
            <Link
              href="/dashboard"
              onClick={effectiveOnClose}
              className={cn(
                "relative shrink-0 transition-transform hover:scale-105",
                isCollapsed ? "w-9 h-11 md:w-8 md:h-9" : "w-9 h-11"
              )}
              title="Refrigerator Pictures Admin"
            >
              <Image
                src="/logo.png"
                alt="Refrigerator Logo"
                fill
                sizes="44px"
                className="object-contain"
                priority
              />
            </Link>

            <div className={cn("min-w-0", isCollapsed && "md:hidden")}>
              <div className="font-impact text-[19px] text-[#231817] tracking-wider leading-none transition-colors hover:text-[#D93D26]">
                REFRIGERATOR
              </div>
              <div className="text-[11px] text-[#786665] font-medium mt-1 truncate">
                Super Admin
              </div>
            </div>
          </div>

          {/* Desktop collapse / expand toggle */}
          <button
            type="button"
            onClick={toggleCollapsed}
            className="hidden md:flex p-1.5 rounded-lg text-[#9A8785] hover:text-[#231817] hover:bg-[#FAF7F5] hover:scale-105 active:scale-95 transition-all duration-200 cursor-pointer shrink-0"
            title={isCollapsed ? "Expand Sidebar" : "Collapse Sidebar"}
            aria-label={isCollapsed ? "Expand Sidebar" : "Collapse Sidebar"}
          >
            {isCollapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>

          {/* Mobile close button (X) */}
          <button
            type="button"
            onClick={effectiveOnClose}
            className="md:hidden p-1.5 rounded-lg text-[#786665] hover:text-[#231817] hover:bg-[#FAF7F5] hover:rotate-90 transition-all duration-200 cursor-pointer shrink-0"
            title="Close Sidebar"
            aria-label="Close Sidebar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav
          className={cn(
            "flex-1 overflow-y-auto overflow-x-hidden scroll-smooth",
            isCollapsed ? "px-3 py-4 md:px-2.5 md:py-4 space-y-5 md:space-y-2" : "px-3 py-4 space-y-5"
          )}
        >
          {navSections.map((section, sIdx) => (
            <div key={section.title} className="space-y-1 animate-in fade-in slide-in-from-left-1 duration-300 motion-reduce:animate-none" style={{ animationDelay: `${sIdx * 45}ms`, animationFillMode: 'both' }}>
              {/* Divider between groups in desktop collapsed mode */}
              {isCollapsed && sIdx > 0 && (
                <div className="hidden md:block w-6 h-px bg-[#EDE4E1] mx-auto my-2.5" />
              )}

              {/* Section Header (expanded, and always on mobile) */}
              <div
                className={cn(
                  "px-3 pb-1 text-[11px] font-semibold text-[#9A8785] tracking-wide",
                  isCollapsed && "md:hidden"
                )}
              >
                {section.title}
              </div>

              {section.items.map((item) => {
                const isActive =
                  item.href === '/dashboard'
                    ? pathname === '/dashboard'
                    : pathname.startsWith(item.href);
                const Icon = item.icon;

                return (
                  <div key={item.href} className="relative group">
                    <Link
                      href={item.href}
                      onClick={effectiveOnClose}
                      className={cn(
                        "relative flex items-center rounded-xl transition-[background-color,color,transform,box-shadow] duration-200 ease-out cursor-pointer hover:translate-x-0.5 active:scale-[0.98]",
                        isCollapsed
                          ? "h-10 px-3 justify-between text-[13px] md:w-10 md:h-10 md:mx-auto md:px-0 md:justify-center"
                          : "h-10 px-3 justify-between text-[13px]",
                        isActive
                          ? "bg-gradient-to-r from-[#FFF0ED] to-[#FFF8F6] text-[#D93D26] font-semibold shadow-[inset_0_0_0_1px_rgba(255,100,78,0.12)]"
                          : "text-[#5E4E4C] hover:text-[#231817] hover:bg-[#FAF7F5] font-medium"
                      )}
                    >
                      {/* Subtle left accent bar on active item (expanded / mobile) */}
                      {isActive && (
                        <span
                          className={cn(
                            "absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-[#FF644E] shadow-[0_0_10px_rgba(255,100,78,0.65)] animate-in zoom-in-y duration-200",
                            isCollapsed && "md:hidden"
                          )}
                        />
                      )}

                      <div className={cn("flex items-center min-w-0", isCollapsed ? "gap-3 md:gap-0" : "gap-3")}>
                        <Icon
                          className={cn(
                            "w-[18px] h-[18px] shrink-0 transition-all duration-200 group-hover:scale-110 group-active:scale-95",
                            isActive
                              ? "text-[#FF644E]"
                              : "text-[#8C7A78] group-hover:text-[#231817]"
                          )}
                        />
                        <span className={cn("truncate", isCollapsed && "md:hidden")}>
                          {item.label}
                        </span>
                      </div>

                      {/* Badge: expanded & mobile */}
                      {item.badge !== undefined && (
                        <span
                          className={cn(
                            "min-w-[20px] h-5 px-1.5 rounded-md text-[11px] font-semibold flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-110",
                            isActive
                              ? "bg-[#FF644E] text-white"
                              : "bg-[#FFE8E4] text-[#D93D26]",
                            isCollapsed && "md:hidden"
                          )}
                        >
                          {item.badge}
                        </span>
                      )}

                      {/* Badge Dot in Desktop Collapsed Mode */}
                      {isCollapsed && item.badge !== undefined && (
                        <span
                          className="hidden md:block absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#FF644E] ring-2 ring-white"
                        />
                      )}
                    </Link>

                    {/* Floating Tooltip in Desktop Collapsed Mode */}
                    {isCollapsed && (
                      <div className="hidden md:block absolute left-full top-1/2 -translate-y-1/2 ml-3 px-2.5 py-1.5 bg-[#231817] text-white text-xs font-medium rounded-lg shadow-lg pointer-events-none whitespace-nowrap z-50 opacity-0 group-hover:opacity-100 -translate-x-1 group-hover:translate-x-0 transition-all">
                        <div className="flex items-center gap-2">
                          <span>{item.label}</span>
                          {item.badge !== undefined && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] bg-[#FF644E] text-white font-semibold leading-none">
                              {item.badge}
                            </span>
                          )}
                        </div>
                        <div className="absolute right-full top-1/2 -translate-y-1/2 border-4 border-transparent border-r-[#231817]" />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Bottom User Profile Section */}
        <div
          className={cn(
            "border-t border-[#EDE4E1] bg-white shrink-0",
            isCollapsed ? "p-3 md:flex md:justify-center" : "p-3"
          )}
        >
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className={cn(
                  "rounded-xl transition-all duration-200 cursor-pointer text-left outline-none group hover:bg-white hover:shadow-sm hover:ring-1 hover:ring-[#EDE4E1] active:scale-[0.98]",
                  isCollapsed
                    ? "w-full flex items-center justify-between gap-2.5 p-2 md:w-10 md:h-10 md:justify-center md:p-0"
                    : "w-full flex items-center justify-between gap-2.5 p-2"
                )}
                title={isCollapsed ? `Superadmin (${admin?.email || 'admin'})` : undefined}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="relative w-8 h-8 rounded-full bg-gradient-to-br from-[#FFF0ED] to-[#FFD5CC] border border-[#FFD5CC] flex items-center justify-center text-[#D93D26] font-bold text-xs shrink-0 transition-transform duration-200 group-hover:scale-105 group-hover:rotate-3">
                    SA
                    <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white" />
                  </div>
                  <div className={cn("min-w-0", isCollapsed && "md:hidden")}>
                    <div className="text-xs font-semibold text-[#231817] truncate">
                      {admin?.name || admin?.email || 'admin@refrigeratorapp.com'}
                    </div>
                    <div className="text-[11px] text-[#786665] font-medium truncate">
                      Superadmin
                    </div>
                  </div>
                </div>
                <ChevronsUpDown
                  className={cn(
                    "w-4 h-4 text-[#9A8785] group-hover:text-[#231817] shrink-0 transition-transform duration-200 group-hover:rotate-180",
                    isCollapsed && "md:hidden"
                  )}
                />
              </button>
            </DropdownMenuTrigger>

            <DropdownMenuContent
              side={isCollapsed ? "right" : "top"}
              align={isCollapsed ? "end" : "start"}
              className="w-64 z-50 bg-white border border-[#EDE4E1] shadow-xl rounded-xl"
            >
              <DropdownMenuLabel>
                <div className="font-semibold text-[#231817] truncate">{admin?.email}</div>
                <div className="text-[11px] text-[#786665] font-normal">Super Admin</div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={handleOpenProfileModal} className="flex items-center gap-2 cursor-pointer">
                <UserPen className="w-4 h-4 text-[#786665]" />
                <span>Edit Display Name</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link href="/dashboard" className="flex items-center gap-2 w-full cursor-pointer">
                  <LayoutDashboard className="w-4 h-4 text-[#786665]" />
                  <span>Dashboard</span>
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/dashboard/reports" className="flex items-center gap-2 w-full cursor-pointer">
                  <ShieldAlert className="w-4 h-4 text-[#786665]" />
                  <span>Review Reports</span>
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/dashboard/notifications" className="flex items-center gap-2 w-full cursor-pointer">
                  <Bell className="w-4 h-4 text-[#786665]" />
                  <span>Broadcasts</span>
                </Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                variant="danger"
                onClick={() => setShowLogoutConfirm(true)}
                className="flex items-center gap-2 text-rose-600 focus:text-rose-600 cursor-pointer font-semibold"
              >
                <LogOut className="w-4 h-4" />
                <span>Log Out</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </aside>

      <Modal
        isOpen={showProfileModal}
        onClose={() => !isSavingName && setShowProfileModal(false)}
        title="Edit Display Name"
        description="Update your Super Admin display name shown in the top bar and audit logs."
        size="sm"
      >
        <form onSubmit={handleSaveName} className="space-y-4">
          <div>
            <label htmlFor="sidebar-admin-display-name" className="block text-xs font-bold text-[#231817] mb-1.5">
              Display Name *
            </label>
            <input
              id="sidebar-admin-display-name"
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

      {/* Logout Confirmation Modal (§11, Operation Confirmation) */}
      <ConfirmationModal
        isOpen={showLogoutConfirm}
        onClose={() => setShowLogoutConfirm(false)}
        onConfirm={() => {
          setShowLogoutConfirm(false);
          logout();
        }}
        title="Confirm Sign Out"
        description="Are you sure you want to log out of Refrigerator Pictures Super Admin? You will need to sign in again to manage moderators and user feeds."
        confirmLabel="Log Out"
        confirmVariant="danger"
      />
    </>
  );
}
