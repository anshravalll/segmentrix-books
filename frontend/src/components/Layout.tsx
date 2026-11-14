import { AppShell, Burger, Group, Stack, Text } from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { IconFileInvoice, IconSettings, IconUsers } from '@tabler/icons-react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';

const NAV = [
  { to: '/invoices', label: 'Invoices', icon: IconFileInvoice },
  { to: '/clients', label: 'Clients', icon: IconUsers },
  { to: '/settings', label: 'Business settings', icon: IconSettings },
];

export function Layout() {
  const [opened, { toggle, close }] = useDisclosure();
  const { pathname } = useLocation();

  return (
    <AppShell
      navbar={{ width: 232, breakpoint: 'sm', collapsed: { mobile: !opened } }}
      header={{ height: { base: 56, sm: 0 } }}
      padding={0}
    >
      <AppShell.Header hiddenFrom="sm" className="sx-nav" withBorder={false}>
        <Group h="100%" px="md" justify="space-between">
          <img src="/segmentrix-logo-white.png" alt="Segmentrix Solutions" height={30} />
          <Burger opened={opened} onClick={toggle} color="white" size="sm" aria-label="Menu" />
        </Group>
      </AppShell.Header>

      <AppShell.Navbar className="sx-nav" p="md">
        <Stack justify="space-between" h="100%">
          <div>
            <img
              src="/segmentrix-logo-white.png"
              alt="Segmentrix Solutions"
              style={{ width: 150, display: 'block', margin: '8px 6px 28px' }}
              className="sx-logo"
            />
            <Stack gap={2} component="nav" aria-label="Main">
              {NAV.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  onClick={close}
                  className="sx-nav-link"
                  data-active={pathname.startsWith(to)}
                >
                  <Icon size={18} stroke={1.7} />
                  {label}
                </NavLink>
              ))}
            </Stack>
          </div>
          <Text size="xs" c="#8d95b8" px={6}>
            Segmentrix Books
          </Text>
        </Stack>
      </AppShell.Navbar>

      <AppShell.Main>
        <Outlet />
      </AppShell.Main>
    </AppShell>
  );
}
