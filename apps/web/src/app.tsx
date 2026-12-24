import { CssBaseline, ThemeProvider } from '@mui/material';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { lazy, useState } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router';
import { ApiError } from './api/client.js';
import { useSession, useUser } from './auth/session-context.js';
import { SessionProvider } from './auth/session-provider.js';
import { Layout } from './components/layout.js';
import { Loading } from './components/page.js';
import { AccountPage } from './features/access/account-page.js';
import { DefinePasswordPage } from './features/access/define-password-page.js';
import { RegisterPage } from './features/access/register-page.js';
import { ResetPasswordPage } from './features/access/reset-password-page.js';
import { SignInPage } from './features/access/sign-in-page.js';
import { UnreachablePage } from './features/access/unreachable-page.js';
import { AgendaPage } from './features/agenda/agenda-page.js';
import { ReportsPage } from './features/reports/reports-page.js';
import { RoundsPage } from './features/rounds/rounds-page.js';
import { UsersPage } from './features/users/users-page.js';
import { theme } from './theme.js';

// O mapa é a parte mais pesada do app: só baixa quando a página precisa dele.
const RoundEditorPage = lazy(() => import('./features/rounds/round-editor-page.js'));
const QrCodesPage = lazy(() => import('./features/rounds/qr-codes-page.js'));
const ExecutionPage = lazy(() => import('./features/reports/execution-page.js'));

function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 10_000,
        // Repetir só ajuda quando a falha pode ser passageira.
        retry: (failures, error) =>
          failures < 2 && error instanceof ApiError && (error.status === 0 || error.status >= 500),
      },
    },
  });
}

export function App() {
  const [queryClient] = useState(createQueryClient);
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <QueryClientProvider client={queryClient}>
        <SessionProvider>
          <AppRoutes />
        </SessionProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/entrar" element={<SignInPage />} />
      <Route path="/cadastrar" element={<RegisterPage />} />
      <Route path="/recuperar-senha" element={<ResetPasswordPage />} />
      <Route path="/definir-senha" element={<DefinePasswordPage />} />
      <Route element={<SignedInOnly />}>
        <Route element={<Layout />}>
          <Route index element={<AgendaPage />} />
          <Route path="/conta" element={<AccountPage />} />
          <Route path="/execucoes/:id" element={<ExecutionPage />} />
          <Route element={<ManagersOnly />}>
            <Route path="/rondas" element={<RoundsPage />} />
            <Route path="/rondas/nova" element={<RoundEditorPage />} />
            <Route path="/rondas/:id" element={<RoundEditorPage />} />
            <Route path="/rondas/:id/qr-codes" element={<QrCodesPage />} />
            <Route path="/relatorios" element={<ReportsPage />} />
            <Route path="/usuarios" element={<UsersPage />} />
          </Route>
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

function SignedInOnly() {
  const { state } = useSession();
  const location = useLocation();
  switch (state.status) {
    case 'loading':
      return <Loading fullPage />;
    case 'unreachable':
      return <UnreachablePage message={state.message} />;
    case 'signed-out':
      return <Navigate to="/entrar" replace state={{ from: location }} />;
    case 'signed-in':
      return <Outlet />;
  }
}

/** Só evita telas inúteis. Quem protege os dados é a API. */
function ManagersOnly() {
  return useUser().role === 'guard' ? <Navigate to="/" replace /> : <Outlet />;
}
