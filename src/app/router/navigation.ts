import {
  AccountBalance,
  Article,
  CreditCard,
  Dashboard,
  Flag,
  MenuBook,
  Receipt,
  Settings,
  type SvgIconComponent,
} from '@mui/icons-material';

export interface NavItem {
  path: string;
  label: string;
  icon: SvgIconComponent;
  group: 'Overview' | 'Money' | 'Tools';
  /** On the phone's bottom bar; the rest sit behind "More". */
  primaryOnMobile: boolean;
}

/**
 * Every destination, in the order the sidebar lists them. The one place a route
 * is named: the router, the sidebar and the bottom bar all read this list.
 */
export const NAV_ITEMS: NavItem[] = [
  {
    path: '/dashboard',
    label: 'Dashboard',
    icon: Dashboard,
    group: 'Overview',
    primaryOnMobile: true,
  },
  {
    path: '/assets',
    label: 'Assets',
    icon: AccountBalance,
    group: 'Money',
    primaryOnMobile: true,
  },
  {
    path: '/expenses',
    label: 'Expenses',
    icon: Receipt,
    group: 'Money',
    primaryOnMobile: true,
  },
  { path: '/loans', label: 'Loans', icon: CreditCard, group: 'Money', primaryOnMobile: true },
  { path: '/goals', label: 'Goals', icon: Flag, group: 'Money', primaryOnMobile: false },
  {
    path: '/plan',
    label: 'Investment plan',
    icon: MenuBook,
    group: 'Tools',
    primaryOnMobile: false,
  },
  { path: '/logs', label: 'Logs', icon: Article, group: 'Tools', primaryOnMobile: false },
  {
    path: '/settings',
    label: 'Settings',
    icon: Settings,
    group: 'Tools',
    primaryOnMobile: false,
  },
];

/** The destination a path belongs to; `/` and `/settings/currency` resolve too. */
export function navItemFor(pathname: string): NavItem {
  if (pathname === '/' || pathname === '') return NAV_ITEMS[0];
  return NAV_ITEMS.find(item => pathname.startsWith(item.path)) ?? NAV_ITEMS[0];
}
