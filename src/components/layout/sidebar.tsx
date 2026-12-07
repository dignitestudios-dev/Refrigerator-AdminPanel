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
} from 'lucide-react';
import { useAuth } from '@/lib/context/auth-context';
import { useSidebar } from '@/lib/context/sidebar-context';
import { useQuery } from '@tanstack/react-query';
import { analyticsApi } from '@/lib/api/client';
import { cn } from '@/lib/utils';
import { ConfirmationModal } from '@/components/common/confirmation-modal';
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
  const { admin, logout } = useAuth();
  const {
    isCollapsed,
    toggleCollapsed,
    isMobileOpen,
    closeMobile,
  } = useSidebar();

  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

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
          className="fixed inset-0 z-40 bg-[#231817]/35 backdrop-blur-xs md:hidden transition-opacity"
          onClick={effectiveOnClose}
        />
      )}

      {/* Sidebar container */}
      <aside
        id="mobile-sidebar"
        className={cn(
          "fixed top-0 bottom-0 left-0 z-40 bg-white border-r border-[#EDE4E1] flex flex-col transition-all duration-300 ease-in-out",
          "w-72",
          isCollapsed && "md:w-20",
          effectiveIsOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"
        )}
      >
        {/* Brand / Logo Header */}
        <div
          className={cn(
            "border-b border-[#EDE4E1] flex items-center shrink-0 transition-all",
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
              <div className="font-impact text-[19px] text-[#231817] tracking-wider leading-none">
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
            className="hidden md:flex p-1.5 rounded-lg text-[#9A8785] hover:text-[#231817] hover:bg-[#FAF7F5] transition-colors cursor-pointer shrink-0"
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
            className="md:hidden p-1.5 rounded-lg text-[#786665] hover:text-[#231817] hover:bg-[#FAF7F5] transition-colors cursor-pointer shrink-0"
            title="Close Sidebar"
            aria-label="Close Sidebar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav
          className={cn(
            "flex-1 overflow-y-auto overflow-x-hidden",
            isCollapsed ? "px-3 py-4 md:px-2.5 md:py-4 space-y-5 md:space-y-2" : "px-3 py-4 space-y-5"
          )}
        >
          {navSections.map((section, sIdx) => (
            <div key={section.title} className="space-y-1">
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
                        "relative flex items-center rounded-xl transition-colors duration-150 cursor-pointer",
                        isCollapsed
                          ? "h-10 px-3 justify-between text-[13px] md:w-10 md:h-10 md:mx-auto md:px-0 md:justify-center"
                          : "h-10 px-3 justify-between text-[13px]",
                        isActive
                          ? "bg-[#FFF3F0] text-[#D93D26] font-semibold"
                          : "text-[#5E4E4C] hover:text-[#231817] hover:bg-[#FAF7F5] font-medium"
                      )}
                    >
                      {/* Subtle left accent bar on active item (expanded / mobile) */}
                      {isActive && (
                        <span
                          className={cn(
                            "absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-[#FF644E]",
                            isCollapsed && "md:hidden"
                          )}
                        />
                      )}

                      <div className={cn("flex items-center min-w-0", isCollapsed ? "gap-3 md:gap-0" : "gap-3")}>
                        <Icon
                          className={cn(
                            "w-[18px] h-[18px] shrink-0 transition-colors",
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
                            "min-w-[20px] h-5 px-1.5 rounded-md text-[11px] font-semibold flex items-center justify-center shrink-0",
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
                  "rounded-xl transition-colors cursor-pointer text-left outline-none group hover:bg-[#FAF7F5]",
                  isCollapsed
                    ? "w-full flex items-center justify-between gap-2.5 p-2 md:w-10 md:h-10 md:justify-center md:p-0"
                    : "w-full flex items-center justify-between gap-2.5 p-2"
                )}
                title={isCollapsed ? `Superadmin (${admin?.email || 'admin'})` : undefined}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="relative w-8 h-8 rounded-full bg-[#FFE8E4] border border-[#FFD5CC] flex items-center justify-center text-[#D93D26] font-bold text-xs shrink-0">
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
                    "w-4 h-4 text-[#9A8785] group-hover:text-[#231817] shrink-0 transition-colors",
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
              <DropdownMenuItem asChild>
                <Link href="/dashboard" className="flex items-center gap-2 w-full cursor-pointer">
                  <LayoutDashboard className="w-4 h-4 text-[#786665]" />
                  <span>Dashboard Overview</span>
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/dashboard/reports" className="flex items-center gap-2 w-full cursor-pointer">
                  <ShieldAlert className="w-4 h-4 text-[#786665]" />
                  <span>Moderate Reports</span>
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/dashboard/notifications" className="flex items-center gap-2 w-full cursor-pointer">
                  <Bell className="w-4 h-4 text-[#786665]" />
                  <span>Notification Broadcasts</span>
                </Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                variant="danger"
                onClick={() => setShowLogoutConfirm(true)}
                className="flex items-center gap-2 text-rose-600 focus:text-rose-600 cursor-pointer font-semibold"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </aside>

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
