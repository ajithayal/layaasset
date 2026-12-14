import { alpha, createTheme } from '@mui/material/styles';
import type {} from '@mui/x-data-grid/themeAugmentation';

const palettes = {
  light: {
    canvas: '#f7f8f9', surface: '#ffffff', soft: '#f7f8f9', ink: '#1f2020',
    muted: '#686868', line: '#e2e8f0', primary: '#d51c06', secondary: '#4040df',
    active: '#fde9e9', accent: '#087c78', success: '#137643', warning: '#945600', error: '#bc1025',
    shadow: '0 4px 4px rgba(219, 219, 219, .25)',
  },
  dark: {
    canvas: '#0d0d20', surface: '#040419', soft: '#11112a', ink: '#e0e5fa',
    muted: '#a5b3cd', line: '#252644', primary: '#ff7662', secondary: '#acacf9',
    active: '#301013', accent: '#5ad5c5', success: '#69da92', warning: '#ffd28b', error: '#ff99a4',
    shadow: '0 4px 6px rgba(0,0,0,.22)',
  },
} as const;

export type Mode = keyof typeof palettes;
export const motion = 160;
export const mobile = 900;
const systemFont = '"Golos Text", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

export function createLayaTheme(mode: Mode) {
  const colors = palettes[mode];
  const theme = createTheme({
    spacing: 8,
    shape: { borderRadius: 6 },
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
      body1: { fontSize: 14, lineHeight: 1.5 },
      button: { textTransform: 'none', fontWeight: 600, letterSpacing: 0 },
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
        root: { borderRadius: 5, minHeight: 38, paddingInline: 13, whiteSpace: 'normal' },
        outlined: { background: colors.surface, borderColor: colors.line, color: colors.ink, boxShadow: colors.shadow },
        contained: { '&.MuiButton-colorPrimary': { background: '#e41f07', color: '#fff', '&:hover': { background: '#c11a06' }, '&.Mui-disabled': { opacity: .55 } } },
      } },
      MuiToggleButton: { styleOverrides: { root: {
        textTransform: 'none', fontWeight: 500, '&.Mui-selected, &.Mui-selected:hover': { background: colors.accent, color: colors.surface },
      } } },
      MuiTableCell: { styleOverrides: {
        head: { background: colors.soft, fontWeight: 600, fontSize: 13 },
        root: { borderColor: colors.line, padding: '10px 12px' },
      } },
      MuiIconButton: { styleOverrides: { root: { minHeight: 40, minWidth: 40 } } },
      MuiOutlinedInput: { styleOverrides: {
        root: { borderRadius: 6, background: colors.surface, boxShadow: colors.shadow },
        notchedOutline: { borderColor: colors.line },
      } },
      MuiChip: { styleOverrides: {
        root: { borderRadius: 5, fontWeight: 500, fontSize: 12 }, outlined: { borderColor: colors.line },
      } },
      MuiTab: { styleOverrides: { root: {
        textTransform: 'none', minHeight: 44, minWidth: 'auto', paddingInline: 14, fontWeight: 630,
      } } },
      MuiTabs: { styleOverrides: { root: { minWidth: 0, borderBottom: '1px solid ' + colors.line } } },
      MuiDialog: { styleOverrides: { paper: { borderRadius: 6, border: '1px solid ' + colors.line, boxShadow: colors.shadow } } },
      MuiDialogTitle: { styleOverrides: { root: { fontWeight: 740, letterSpacing: '-.02em' } } },
      MuiDialogActions: { styleOverrides: { root: { padding: '14px 24px 20px', borderTop: '1px solid ' + colors.line } } },
      MuiMenu: { styleOverrides: { paper: { border: '1px solid ' + colors.line, boxShadow: colors.shadow, marginTop: 6 } } },
      MuiDataGrid: { styleOverrides: { root: {
        border: 0, '--DataGrid-containerBackground': colors.soft,
        '& .MuiDataGrid-columnHeaders': { backgroundColor: colors.soft },
        '& .MuiDataGrid-columnHeaderTitle': { fontWeight: 600, fontSize: 13 },
        '& .MuiDataGrid-row:hover': { background: alpha(colors.primary, .055) },
        '& .MuiDataGrid-footerContainer': { background: colors.soft, flexWrap: 'wrap' },
      } } },
    },
  });
  return theme;
}
