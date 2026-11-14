import { ActionIcon, AppShell, Burger, Group, Stack, Text, Tooltip, UnstyledButton } from '@mantine/core';
import { useDisclosure, useHotkeys, useLocalStorage, useMediaQuery } from '@mantine/hooks';
import {
  IconFileInvoice,
  IconLayoutSidebarLeftCollapse,
  IconLayoutSidebarLeftExpand,
  IconSettings,
  IconUsers,
} from '@tabler/icons-react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';

const NAV = [
  { to: '/invoices', label: 'Invoices', icon: IconFileInvoice },
  { to: '/clients', label: 'Clients', icon: IconUsers },
  { to: '/settings', label: 'Business settings', icon: IconSettings },
];

const WIDE = 232;
const RAIL = 72;

export function Layout() {
  const [opened, { toggle, close }] = useDisclosure();
  // Tablets and up: the sidebar can shrink to an icon rail. 'auto' uses the rail below 1200px,
  // where the full sidebar would squeeze the page; a click or Ctrl/Cmd+B pins a choice.
  const [pref, setPref] = useLocalStorage<'auto' | 'rail' | 'wide'>({ key: 'sx-nav', defaultValue: 'auto' });
  const desktop = useMediaQuery('(min-width: 48em)', true);
  const roomy = useMediaQuery('(min-width: 75em)', true);
  const rail = desktop && (pref === 'rail' || (pref === 'auto' && !roomy));
  const toggleRail = () => setPref(rail ? 'wide' : 'rail');
  const { pathname } = useLocation();
  useHotkeys([['mod+B', toggleRail]]);

  return (
    <AppShell
      navbar={{ width: { base: WIDE, sm: rail ? RAIL : WIDE }, breakpoint: 'sm', collapsed: { mobile: !opened } }}
      header={{ height: { base: 56, sm: 0 } }}
      padding={0}
      transitionDuration={180}
    >
      <AppShell.Header hiddenFrom="sm" className="sx-nav" withBorder={false}>
        <Group h="100%" px="md" justify="space-between">
          <img src="/segmentrix-logo-white.png" alt="Segmentrix Solutions" height={30} />
          <Burger opened={opened} onClick={toggle} color="white" size="sm" aria-label="Menu" />
        </Group>
      </AppShell.Header>

      <AppShell.Navbar className="sx-nav" p={rail ? 'sm' : 'md'} data-rail={rail || undefined}>
        <Stack justify="space-between" h="100%">
          <div>
            <UnstyledButton
              component={NavLink}
              to="/invoices"
              onClick={close}
              aria-label="Segmentrix Solutions, go to invoices"
              className="sx-logo-link"
            >
              {rail ? (
                <img src="/segmentrix-mark-white.png" alt="" className="sx-logo-mark" />
              ) : (
                <img src="/segmentrix-logo-white.png" alt="" className="sx-logo" />
              )}
            </UnstyledButton>
            <hr className="sx-nav-rule" />
            <Stack gap={2} component="nav" aria-label="Main">
              {NAV.map(({ to, label, icon: Icon }) => (
                <Tooltip key={to} label={label} position="right" withArrow disabled={!rail} openDelay={150}>
                  <NavLink
                    to={to}
                    onClick={close}
                    className="sx-nav-link"
                    data-active={pathname.startsWith(to)}
                    aria-label={rail ? label : undefined}
                  >
                    <Icon size={18} stroke={1.7} style={{ flex: 'none' }} />
                    {!rail && label}
                  </NavLink>
                </Tooltip>
              ))}
            </Stack>
          </div>
          <Group justify={rail ? 'center' : 'space-between'} wrap="nowrap" px={rail ? 0 : 6}>
            {!rail && (
              <Text size="xs" c="#8d95b8">
                Segmentrix Books
              </Text>
            )}
            <Tooltip label={rail ? 'Expand sidebar (Ctrl+B)' : 'Collapse sidebar (Ctrl+B)'} position="right" withArrow>
              <ActionIcon
                variant="subtle"
                color="gray.4"
                onClick={toggleRail}
                aria-label={rail ? 'Expand sidebar' : 'Collapse sidebar'}
                visibleFrom="sm"
              >
                {rail ? <IconLayoutSidebarLeftExpand size={18} /> : <IconLayoutSidebarLeftCollapse size={18} />}
              </ActionIcon>
            </Tooltip>
          </Group>
        </Stack>
      </AppShell.Navbar>

      <AppShell.Main>
        <Outlet />
      </AppShell.Main>
    </AppShell>
  );
}
