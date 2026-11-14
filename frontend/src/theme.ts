import { createTheme, type MantineColorsTuple } from '@mantine/core';

// Built around the exact Segmentrix brand blue #104CBA (shade 6).
const dynamics: MantineColorsTuple = [
  '#eaf0fc',
  '#d3dff6',
  '#a5bdec',
  '#7499e3',
  '#4b7bda',
  '#2a63cf',
  '#104cba',
  '#0d3f9b',
  '#0a337e',
  '#072560',
];

const night: MantineColorsTuple = [
  '#eef0f7',
  '#d9dceb',
  '#b0b6d3',
  '#848ebb',
  '#606ca6',
  '#49579a',
  '#3a4888',
  '#2b386f',
  '#1b2550',
  '#121a3b',
];

export const theme = createTheme({
  primaryColor: 'dynamics',
  primaryShade: 6,
  colors: { dynamics, night },
  fontFamily: 'Rubik, system-ui, -apple-system, Segoe UI, sans-serif',
  headings: {
    fontFamily: 'Rubik, system-ui, sans-serif',
    fontWeight: '600',
    sizes: {
      h1: { fontSize: 'clamp(1.4rem, 1.05rem + 1.6vw, 1.75rem)', lineHeight: '1.2' }, // smaller on phones
      h2: { fontSize: '1.25rem', lineHeight: '1.3' },
      h3: { fontSize: '1rem', lineHeight: '1.4' },
    },
  },
  defaultRadius: 'sm',
  cursorType: 'pointer',
  components: {
    // Hints and errors go under the box, so every label is one line and every box in a row of
    // fields starts at the same height, whether or not a field has a hint.
    InputWrapper: { defaultProps: { inputWrapperOrder: ['label', 'input', 'description', 'error'] } },
    Button: { defaultProps: { fw: 500 } },
    TextInput: { defaultProps: { size: 'sm' } },
    Select: { defaultProps: { size: 'sm', allowDeselect: false } },
    Drawer: { defaultProps: { position: 'right', size: 'xl' } },
  },
});
