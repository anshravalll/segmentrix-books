import { Button, Group, Image, Stack, Text } from '@mantine/core';
import { Dropzone, type FileRejection } from '@mantine/dropzone';
import { notifications } from '@mantine/notifications';
import { IconPhotoUp, IconPhotoX, IconUpload } from '@tabler/icons-react';
import type { ReactNode } from 'react';

import { fileToDataUrl } from '../lib/format';

const ACCEPT = ['image/png', 'image/jpeg', 'image/svg+xml', 'image/webp'];
const MAX_BYTES = 1_500_000;

/** Resolves only if the browser can actually display the image (catches HEIC, damaged files). */
function canDisplay(src: string) {
  return new Promise<boolean>((resolve) => {
    const img = new window.Image();
    img.onload = () => resolve(img.naturalWidth > 0);
    img.onerror = () => resolve(false);
    img.src = src;
  });
}

function reasonFor(rejections: FileRejection[]) {
  const code = rejections[0]?.errors[0]?.code;
  if (code === 'file-too-large') return 'That image is over 1.5 MB. Choose a smaller one.';
  if (code === 'file-invalid-type') return 'Use a PNG, JPG, SVG or WebP image.';
  return 'That file couldn’t be used. Try a PNG or JPG.';
}

/**
 * Drag an image in, or click to choose one. Shows the current image, with Replace and Remove.
 * Images are kept as data URLs on the record, like before.
 */
export function ImageDrop({
  label,
  hint,
  value,
  onChange,
  height = 120,
  avatar,
}: {
  label: string;
  hint: string;
  value: string | null | undefined;
  onChange: (v: string | null) => void;
  height?: number;
  /**
   * Compact "profile picture" layout: this avatar (the current logo, or the first letter) sits
   * inside the drop area, centred, with the instructions beside it. Without it the drop area
   * shows a large preview of the image, for things that print (invoice logo, signature).
   */
  avatar?: ReactNode;
}) {
  const accept = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    const url = await fileToDataUrl(f);
    if (!(await canDisplay(url))) {
      notifications.show({ color: 'red', message: 'This image can’t be shown in a browser (for example a HEIC photo). Save it as PNG or JPG and try again.' });
      return;
    }
    onChange(url);
  };

  return (
    <div>
      <Text size="sm" fw={500} mb={4}>
        {label}
      </Text>
      <Dropzone
        onDrop={accept}
        onReject={(r) => notifications.show({ color: 'red', message: reasonFor(r) })}
        accept={ACCEPT}
        maxSize={MAX_BYTES}
        maxFiles={1}
        multiple={false}
        radius="md"
        className="sx-dropzone"
        data-compact={avatar ? true : undefined}
        aria-label={`${label}: drop an image or click to choose one`}
      >
        {avatar ? (
          <Group gap="md" wrap="nowrap" align="center" style={{ pointerEvents: 'none' }}>
            <div style={{ flex: 'none' }}>{avatar}</div>
            <div style={{ minWidth: 0 }}>
              <Dropzone.Idle>
                <Text size="sm">
                  {value ? 'Drag a new logo here or ' : 'Drag a logo here or '}
                  <Text span c="dynamics.6" fw={500} style={{ whiteSpace: 'nowrap' }}>choose a file</Text>
                </Text>
                <Text size="xs" c="dimmed">
                  {value ? 'PNG, JPG, SVG or WebP under 1.5 MB' : hint}
                </Text>
              </Dropzone.Idle>
              <Dropzone.Accept>
                <Text size="sm" c="dynamics.6" fw={500}>Drop to upload</Text>
              </Dropzone.Accept>
              <Dropzone.Reject>
                <Text size="sm" c="red.7">PNG, JPG, SVG or WebP under 1.5 MB</Text>
              </Dropzone.Reject>
            </div>
          </Group>
        ) : (
          <Group justify="center" align="center" mih={height - 34} style={{ pointerEvents: 'none' }}>
            <Dropzone.Accept>
              <Stack align="center" gap={4}>
                <IconUpload size={28} color="var(--mantine-color-dynamics-6)" />
                <Text size="sm">Drop to upload</Text>
              </Stack>
            </Dropzone.Accept>
            <Dropzone.Reject>
              <Stack align="center" gap={4}>
                <IconPhotoX size={28} color="var(--mantine-color-red-6)" />
                <Text size="sm">PNG, JPG, SVG or WebP under 1.5 MB</Text>
              </Stack>
            </Dropzone.Reject>
            <Dropzone.Idle>
              {value ? (
                <Image src={value} alt={label} mah={height - 34} maw="100%" fit="contain" />
              ) : (
                <Stack align="center" gap={4}>
                  <IconPhotoUp size={26} color="var(--mantine-color-gray-5)" />
                  <Text size="sm">
                    Drag an image here or <Text span c="dynamics.6" fw={500}>choose a file</Text>
                  </Text>
                  <Text size="xs" c="dimmed" ta="center">
                    {hint}
                  </Text>
                </Stack>
              )}
            </Dropzone.Idle>
          </Group>
        )}
      </Dropzone>
      {value && (
        <Group gap="xs" mt={6}>
          {!avatar && (
            <Text size="xs" c="dimmed">
              Drop a new image on it to replace it.
            </Text>
          )}
          <Button size="compact-xs" variant="subtle" color="red" onClick={() => onChange(null)}>
            Remove
          </Button>
        </Group>
      )}
    </div>
  );
}
