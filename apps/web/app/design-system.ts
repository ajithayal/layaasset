import { alpha, createTheme } from '@mui/material/styles';
import type {} from '@mui/x-data-grid/themeAugmentation';

const palettes = {
  light: {
    canvas: '#eef2f8', surface: '#ffffff', soft: '#f6f8fc', ink: '#16203a',
    muted: '#526079', line: '#d9e2f0', primary: '#254fc3', secondary: '#6652b6',
    accent: '#087870', success: '#137450', warning: '#895018', error: '#b52c47',
    shadow: '0 9px 26px rgba(35, 57, 106, .065)',
  },
  dark: {
    canvas: '#111827', surface: '#182237', soft: '#1f2c43', ink: '#eef3ff',
    muted: '#b6c5df', line: '#364666', primary: '#a9beff', secondary: '#c1aeff',
    accent: '#73ddcd', success: '#82e0b2', warning: '#ffd28b', error: '#ffadbd',
    shadow: '0 9px 26px rgba(0, 0, 0, .18)',
  },
} as const;

export type Mode = keyof typeof palettes;
export const motion = 160;
export const mobile = 900;
const systemFont = 'Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

export function createLayaTheme(mode: Mode) {
  const colors = palettes[mode];
  const theme = createTheme({
    spacing: 8,
    shape: { borderRadius: 12 },
    breakpoints: { values: { xs: 0, sm: 600, md: mobile, lg: 1200, xl: 1536 } },
    palette: {
      mode,
      primary: { main: colors.primary, contrastText: mode === 'light' ? '#fff' : '#101b39' },
      secondary: { main: colors.secondary },
      background: { default: colors.canvas, paper: colors.surface },
      text: { primary: colors.ink, secondary: colors.muted },
      divider: colors.line,
      success: { main: colors.success }, warning: { main: colors.warning },
      error: { main: colors.error }, info: { main: colors.accent },
    },
    typography: {
      fontFamily: systemFont,
      fontSize: 14,
      body1: { lineHeight: 1.55 },
      button: { textTransform: 'none', fontWeight: 650, letterSpacing: 0 },
    },
    transitions: { duration: { shortest: motion, shorter: motion, short: motion } },
    components: {
      MuiCssBaseline: { styleOverrides: {
        ':root': Object.fromEntries(Object.entries(colors).map(([key, value]) => ['--' + key, value])),
        body: { colorScheme: mode, backgroundColor: colors.canvas, color: colors.ink },
        '@media (prefers-reduced-motion: reduce)': { '*, *::before, *::after': {
          animationDuration: '1ms !important', transitionDuration: '1ms !important', scrollBehavior: 'auto !important',
        } },
      } },
      MuiButton: { defaultProps: { disableElevation: true }, styleOverrides: {
        root: { borderRadius: 100, minHeight: 38, paddingInline: 17, whiteSpace: 'normal' },
      } },
      MuiIconButton: { styleOverrides: { root: { minHeight: 40, minWidth: 40 } } },
      MuiOutlinedInput: { styleOverrides: {
        root: { borderRadius: 12, background: colors.surface },
        notchedOutline: { borderColor: colors.line },
      } },
      MuiChip: { styleOverrides: {
        root: { borderRadius: 100, fontWeight: 640 }, outlined: { borderColor: colors.line },
      } },
      MuiTab: { styleOverrides: { root: {
        textTransform: 'none', minHeight: 44, minWidth: 'auto', paddingInline: 14, fontWeight: 630,
      } } },
      MuiTabs: { styleOverrides: { root: { minWidth: 0, borderBottom: '1px solid ' + colors.line } } },
      MuiDialog: { styleOverrides: { paper: { borderRadius: 22, border: '1px solid ' + colors.line, boxShadow: colors.shadow } } },
      MuiDialogTitle: { styleOverrides: { root: { fontWeight: 740, letterSpacing: '-.02em' } } },
      MuiDialogActions: { styleOverrides: { root: { padding: '14px 24px 20px', borderTop: '1px solid ' + colors.line } } },
      MuiMenu: { styleOverrides: { paper: { border: '1px solid ' + colors.line, boxShadow: colors.shadow, marginTop: 6 } } },
      MuiDataGrid: { styleOverrides: { root: {
        border: 0, '--DataGrid-containerBackground': colors.soft,
        '& .MuiDataGrid-columnHeaders': { backgroundColor: colors.soft },
        '& .MuiDataGrid-columnHeaderTitle': { fontWeight: 680 },
        '& .MuiDataGrid-row:hover': { background: alpha(colors.primary, .055) },
        '& .MuiDataGrid-footerContainer': { background: colors.soft, flexWrap: 'wrap' },
      } } },
    },
  });
  return theme;
}
