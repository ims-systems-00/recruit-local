'use client';

import {
  BadgeCheck,
  Bell,
  ChevronsUpDown,
  CreditCard,
  LogOut,
  ShieldCheck,
  Sparkles,
  SquareArrowUp,
} from 'lucide-react';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '@/components/ui/sidebar';
import { useLogout } from '@/services/auth/auth.client';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/services/user/user.client';
import { ACCOUNT_TYPE_ENUMS } from '@rl/types';

export function NavUser() {
  const router = useRouter();
  const { isMobile } = useSidebar();

  const { user } = useAuth();

  const { logout, isLoading } = useLogout();

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton
              size="lg"
              className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground p-spacing-sm h-16"
            >
              <Avatar className="h-8 w-8 rounded-lg">
                <AvatarImage src={user.avatar} alt={user.name} />
                <AvatarFallback className="rounded-lg">CN</AvatarFallback>
              </Avatar>
              <div className="grid flex-1 text-left">
                <span className="truncate text-label-sm font-label-sm-strong! text-text-gray-primary">
                  {user.firstName} {user.lastName}
                </span>
                <span className="truncate text-label-sm text-text-gray-tertiary">
                  {user.email}
                </span>
              </div>
              <ChevronsUpDown className="ml-auto size-4" />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className="w-(--radix-dropdown-menu-trigger-width) min-w-56 rounded-lg bg-bg-gray-soft-primary"
            side={isMobile ? 'bottom' : 'right'}
            align="end"
            sideOffset={4}
          >
            <DropdownMenuLabel className="p-0 font-normal">
              <div className="flex items-center gap-2 px-1 py-1.5 text-left text-sm">
                <Avatar className="h-8 w-8 rounded-lg">
                  <AvatarImage src={user.avatar} alt={user.name} />
                  <AvatarFallback className="rounded-lg">CN</AvatarFallback>
                </Avatar>
                <div className="grid flex-1 text-left text-sm leading-tight">
                  <span className="truncate font-medium">
                    {user.firstName} {user.lastName}
                  </span>
                  <span className="truncate text-xs">{user.email}</span>
                </div>
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuItem
                className=" cursor-pointer"
                onClick={() => {
                  user?.type === ACCOUNT_TYPE_ENUMS.CANDIDATE &&
                    router.push(`/candidate/profile/${user?.jobProfileId}`);
                  user?.type === ACCOUNT_TYPE_ENUMS.EMPLOYER &&
                    router.push(`/recruiter/profile/${user?.tenantId}`);
                }}
              >
                <BadgeCheck />
                Profile
              </DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            {user?.type === ACCOUNT_TYPE_ENUMS.EMPLOYER && (
              <>
                <DropdownMenuGroup>
                  <DropdownMenuItem
                    className=" cursor-pointer"
                    onClick={() => {
                      router.push('/recruiter/upgrade-plan');
                    }}
                  >
                    <SquareArrowUp />
                    Upgrade Plan
                  </DropdownMenuItem>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
              </>
            )}
            <DropdownMenuGroup>
              <DropdownMenuItem
                className=" cursor-pointer"
                onClick={() => {
                  user?.type === ACCOUNT_TYPE_ENUMS.CANDIDATE &&
                    router.push(
                      `/candidate/profile/${user?.jobProfileId}/verification`,
                    );
                  user?.type === ACCOUNT_TYPE_ENUMS.EMPLOYER &&
                    router.push(
                      `/recruiter/profile/${user?.tenantId}/verification`,
                    );
                }}
              >
                <ShieldCheck />
                Verification center
              </DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className=" cursor-pointer"
              disabled={isLoading}
              onClick={() => logout()}
            >
              <LogOut />
              Log out
            </DropdownMenuItem>{' '}
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
