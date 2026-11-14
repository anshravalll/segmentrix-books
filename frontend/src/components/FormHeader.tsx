import { ActionIcon, Group, Text, Title, Tooltip } from '@mantine/core';
import { IconArrowLeft } from '@tabler/icons-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

/**
 * The top of every form page: back link, title, unsaved-changes marker and the page's actions.
 * It is part of the page, not a floating panel; when you scroll it stays pinned to the top of
 * the window as a solid bar with a hairline under it.
 */
export function FormHeader({
  title,
  subtitle,
  backTo,
  dirty,
  actions,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  backTo?: string;
  dirty?: boolean;
  actions: ReactNode;
}) {
  const sentinel = useRef<HTMLDivElement>(null);
  const [stuck, setStuck] = useState(false);

  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    // The phone layout has a 56px top bar; the bar sticks under it.
    const offset = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--app-shell-header-offset')) || 0;
    const io = new IntersectionObserver(([e]) => setStuck(!e.isIntersecting), { rootMargin: `-${offset + 1}px 0px 0px 0px` });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <>
      <div ref={sentinel} aria-hidden style={{ height: 0 }} />
      <div className="sx-formbar" data-stuck={stuck || undefined}>
        <Group gap="sm" wrap="nowrap" style={{ minWidth: 0 }}>
          {backTo && (
            <ActionIcon variant="subtle" color="gray" component={Link} to={backTo} aria-label="Back">
              <IconArrowLeft size={20} />
            </ActionIcon>
          )}
          <div style={{ minWidth: 0 }}>
            <Title order={1} c="night.8" className="sx-formbar-title">
              {title}
            </Title>
            {subtitle && !stuck && (
              <Text c="dimmed" size="sm" visibleFrom="xs">
                {subtitle}
              </Text>
            )}
          </div>
        </Group>
        <Group gap="sm" wrap="nowrap" style={{ flex: 'none' }}>
          {dirty && (
            <Tooltip label="You have changes that aren’t saved yet" withArrow>
              <Text size="sm" c="orange.8" className="sx-unsaved" role="status">
                <span aria-hidden>●</span>
                <span className="sx-unsaved-label">Unsaved changes</span>
              </Text>
            </Tooltip>
          )}
          {actions}
        </Group>
      </div>
    </>
  );
}
