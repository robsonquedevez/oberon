import { createTheme } from '@mui/material';
import { ptBR } from '@mui/material/locale';

const heading = { fontFamily: 'Saira, sans-serif', fontWeight: 600 };

export const theme = createTheme(
  {
    palette: {
      primary: { main: '#2446c0' },
      background: { default: '#f5f6fa' },
      success: { main: '#1b7a43' },
      warning: { main: '#a85b00' },
      error: { main: '#b3261e' },
    },
    shape: { borderRadius: 6 },
    typography: {
      fontFamily: 'Roboto, sans-serif',
      h1: { ...heading, fontSize: '1.75rem' },
      h2: { ...heading, fontSize: '1.2rem' },
      button: { textTransform: 'none', fontWeight: 500 },
    },
    components: {
      MuiButton: { defaultProps: { disableElevation: true } },
      MuiPaper: { defaultProps: { variant: 'outlined' } },
      MuiDialog: { defaultProps: { fullWidth: true, maxWidth: 'xs' } },
      MuiTextField: { defaultProps: { fullWidth: true } },
    },
  },
  ptBR,
);
