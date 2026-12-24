import AssessmentOutlined from '@mui/icons-material/AssessmentOutlined';
import GroupOutlined from '@mui/icons-material/GroupOutlined';
import LogoutOutlined from '@mui/icons-material/LogoutOutlined';
import MenuIcon from '@mui/icons-material/Menu';
import RouteOutlined from '@mui/icons-material/RouteOutlined';
import TodayOutlined from '@mui/icons-material/TodayOutlined';
import {
  Box,
  Button,
  Drawer,
  IconButton,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Typography,
} from '@mui/material';
import { useMutation } from '@tanstack/react-query';
import { Suspense, useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router';
import logo from '../assets/oberon.svg';
import { useSession, useUser } from '../auth/session-context.js';
import { roleLabels } from '../lib/labels.js';
import { ErrorAlert, hiddenOnPaper, Loading } from './page.js';

const WIDTH = 232;
const links = [
  { to: '/', label: 'Hoje', icon: TodayOutlined, forGuards: true },
  { to: '/rondas', label: 'Rondas', icon: RouteOutlined, forGuards: false },
  { to: '/relatorios', label: 'Relatórios', icon: AssessmentOutlined, forGuards: false },
  { to: '/usuarios', label: 'Usuários', icon: GroupOutlined, forGuards: false },
];

export function Layout() {
  const [isOpen, setIsOpen] = useState(false);
  const menu = <Menu onNavigate={() => setIsOpen(false)} />;
  const paper = { sx: { width: WIDTH } };
  return (
    <Box sx={{ display: 'flex', minHeight: '100vh', bgcolor: 'background.default' }}>
      <Drawer
        variant="permanent"
        slotProps={{ paper }}
        sx={{ width: WIDTH, flexShrink: 0, display: { xs: 'none', md: 'block' }, ...hiddenOnPaper }}
      >
        {menu}
      </Drawer>
      <Drawer
        open={isOpen}
        onClose={() => setIsOpen(false)}
        slotProps={{ paper }}
        sx={{ display: { md: 'none' } }}
      >
        {menu}
      </Drawer>
      <Box component="main" sx={{ flexGrow: 1, minWidth: 0, p: { xs: 2, md: 4 }, maxWidth: 1200 }}>
        <IconButton
          aria-label="Abrir menu"
          onClick={() => setIsOpen(true)}
          sx={{ display: { md: 'none' }, ml: -1, mb: 1, ...hiddenOnPaper }}
        >
          <MenuIcon />
        </IconButton>
        <Suspense fallback={<Loading />}>
          <Outlet />
        </Suspense>
      </Box>
    </Box>
  );
}

function Menu({ onNavigate }: { onNavigate: () => void }) {
  const user = useUser();
  const { signOut } = useSession();
  const leaving = useMutation({ mutationFn: signOut });
  return (
    <Box component="nav" sx={{ display: 'flex', flexDirection: 'column', height: '100%', p: 2 }}>
      <Box component="img" src={logo} alt="Oberon" sx={{ width: 130, mb: 2 }} />
      <List sx={{ flexGrow: 1 }}>
        {links
          .filter((link) => link.forGuards || user.role !== 'guard')
          .map(({ to, label, icon: Icon }) => (
            <ListItem key={to} disablePadding>
              <ListItemButton
                component={NavLink}
                to={to}
                end={to === '/'}
                onClick={onNavigate}
                sx={{
                  borderRadius: 1,
                  mb: 0.5,
                  '&.active': { bgcolor: 'primary.main', color: 'primary.contrastText' },
                }}
              >
                <ListItemIcon sx={{ minWidth: 36, color: 'inherit' }}>
                  <Icon fontSize="small" />
                </ListItemIcon>
                <ListItemText primary={label} />
              </ListItemButton>
            </ListItem>
          ))}
      </List>
      <ErrorAlert error={leaving.error} />
      <Button
        component={Link}
        to="/conta"
        onClick={onNavigate}
        color="inherit"
        sx={{ justifyContent: 'start', textAlign: 'left' }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Typography noWrap sx={{ fontWeight: 500 }}>
            {user.name}
          </Typography>
          <Typography variant="body2" color="textSecondary">
            {roleLabels[user.role]}
          </Typography>
        </Box>
      </Button>
      <Button
        color="inherit"
        startIcon={<LogoutOutlined />}
        loading={leaving.isPending}
        onClick={() => leaving.mutate()}
        sx={{ justifyContent: 'start' }}
      >
        Sair
      </Button>
    </Box>
  );
}
