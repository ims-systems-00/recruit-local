'use client';

import * as React from 'react';
import Logomark from '@/public/images/Logomark.svg';
import {
  AudioWaveform,
  Bell,
  BookOpen,
  Bot,
  CircleQuestionMark,
  Command,
  Frame,
  GalleryVerticalEnd,
  ListTodo,
  Map,
  Newspaper,
  PieChart,
  Settings,
  Settings2,
  SquareTerminal,
  Rocket,
} from 'lucide-react';

import { NavMain } from '@/components/nav-main';
import { NavProjects } from '@/components/nav-projects';
import { NavUser } from '@/components/nav-user';
import { TeamSwitcher } from '@/components/team-switcher';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenuButton,
  SidebarRail,
  SidebarTrigger,
  useSidebar,
} from '@/components/ui/sidebar';
import Image from 'next/image';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { ACCOUNT_TYPE_ENUMS } from '@rl/types';
import { useSession } from 'next-auth/react';
import { useBillingOverview } from '@/services/billing';

const recruiterNavMain = [
  {
    title: 'News Feed',
    url: '/recruiter/news-feed',
    icon: Newspaper,
  },
  {
    title: 'My Jobs',
    url: '/recruiter/jobs',
    icon: Rocket,
  },
  {
    title: 'Discover Jobs',
    url: '/recruiter/discover-jobs',
    icon: ListTodo,
  },
  // {
  //   title: 'Models',
  //   url: '#',
  //   icon: Bot,
  //   items: [
  //     {
  //       title: 'Genesis',
  //       url: '#',
  //     },
  //     {
  //       title: 'Explorer',
  //       url: '#',
  //     },
  //     {
  //       title: 'Quantum',
  //       url: '#',
  //     },
  //   ],
  // },
];

const candidateNavMain = [
  {
    title: 'Job Feed',
    url: '/candidate/jobs',
    icon: ListTodo,
  },
  {
    title: 'News Feed',
    url: '/candidate/news-feed',
    icon: Newspaper,
  },
];

const footerNavs = [
  {
    name: 'Notifications',
    url: '#',
    icon: Bell,
  },
  {
    name: 'Settings',
    url: '#',
    icon: Settings,
  },
  {
    name: 'Support',
    url: '#',
    icon: CircleQuestionMark,
  },
];

export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  const { data: session } = useSession();
  const user = session?.user;
  const isEmployer =
    user?.type === ACCOUNT_TYPE_ENUMS.EMPLOYER && !!user?.tenantId;
  const {
    subscription,
    entitlements,
    isLoading: isPlanLoading,
  } = useBillingOverview(isEmployer);

  const planLabel = !isEmployer
    ? 'Free Plan'
    : isPlanLoading
      ? ''
      : subscription
        ? `${subscription.name} Plan`
        : entitlements?.singlePassEndsAt
          ? 'Single'
          : 'Free Plan';

  const { state, isMobile, toggleSidebar } = useSidebar();
  const isIconCollapsed = state === 'collapsed' && !isMobile;

  const navMain =
    user?.type === ACCOUNT_TYPE_ENUMS.CANDIDATE
      ? candidateNavMain
      : recruiterNavMain;
  return (
    <Sidebar collapsible="icon" {...props}>
      <SidebarHeader>
        <div className="flex h-12 w-full items-center justify-between gap-spacing-sm rounded-md p-2 group-data-[collapsible=icon]:size-8! group-data-[collapsible=icon]:p-0!">
          {isIconCollapsed ? (
            <button
              type="button"
              aria-label="Open sidebar"
              onClick={toggleSidebar}
              className="flex min-w-8 cursor-pointer items-center justify-center rounded-md outline-hidden focus-visible:ring-2 focus-visible:ring-sidebar-ring"
            >
              <Image
                className="max-h-8 max-w-8"
                alt="Recruit Local"
                src={Logomark}
                width={32}
                height={32}
              />
            </button>
          ) : (
            <Link
              href="/"
              className="flex min-w-0 flex-1 items-center gap-spacing-sm rounded-md outline-hidden focus-visible:ring-2 focus-visible:ring-sidebar-ring"
            >
              <div className="min-w-8 shrink-0">
                <Image
                  className="max-h-8 max-w-8"
                  alt="Recruit Local"
                  src={Logomark}
                  width={32}
                  height={32}
                />
              </div>
              <div className="flex flex-1 flex-col gap-1 text-left group-data-[collapsible=icon]:hidden">
                <span className="truncate text-label-sm font-label-sm-strong! text-text-gray-primary">
                  Recruit Local
                </span>
                <span className="truncate text-label-xs text-text-gray-tertiary">
                  {planLabel}
                </span>
              </div>
            </Link>
          )}
          <button
            type="button"
            aria-label="Toggle sidebar"
            className="cursor-pointer shrink-0 rounded-md p-0.5 hover:bg-sidebar-accent group-data-[collapsible=icon]:hidden"
            onClick={toggleSidebar}
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 20 20"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M6.875 3.75V16.25"
                stroke="#364153"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M16.875 3.75H3.125C2.77982 3.75 2.5 4.02982 2.5 4.375V15.625C2.5 15.9702 2.77982 16.25 3.125 16.25H16.875C17.2202 16.25 17.5 15.9702 17.5 15.625V4.375C17.5 4.02982 17.2202 3.75 16.875 3.75Z"
                stroke="#364153"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </div>
      </SidebarHeader>
      <SidebarContent>
        <NavMain items={navMain} />
      </SidebarContent>
      <SidebarFooter className=" gap-spacing-2xl p-spacing-0 pb-spacing-sm">
        {/* <NavProjects items={footerNavs} /> */}
        <NavProjects items={[]} />
        <NavUser />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
