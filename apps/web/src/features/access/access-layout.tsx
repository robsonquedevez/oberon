import { Box, Stack, Typography } from '@mui/material';
import type { ReactNode, SubmitEvent } from 'react';
import logo from '../../assets/oberon.svg';
import patrol from '../../assets/patrol.svg';

/** Formulário à esquerda e ilustração à direita, como na tela de entrada original. */
export function AccessLayout({
  title,
  onSubmit,
  children,
}: {
  title: string;
  onSubmit?: () => void;
  children: ReactNode;
}) {
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    onSubmit?.();
  };
  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: { xs: '1fr', md: 'minmax(400px, 1fr) 1.3fr' },
        minHeight: '100vh',
      }}
    >
      <title>{`${title} · Oberon`}</title>
      <Box component="main" sx={{ display: 'grid', alignContent: 'center', p: 3 }}>
        <Stack
          component="form"
          onSubmit={submit}
          sx={{ gap: 2.5, width: '100%', maxWidth: 380, mx: 'auto' }}
        >
          <Box component="img" src={logo} alt="Oberon" sx={{ width: 170, mb: 2 }} />
          <Typography variant="h1">{title}</Typography>
          {children}
        </Stack>
      </Box>
      <Box
        sx={{
          display: { xs: 'none', md: 'grid' },
          placeItems: 'center',
          bgcolor: '#e9edfb',
          p: 6,
        }}
      >
        <Box component="img" src={patrol} alt="" sx={{ width: '100%', maxWidth: 620 }} />
      </Box>
    </Box>
  );
}
