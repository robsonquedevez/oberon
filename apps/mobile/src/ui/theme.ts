import { useColorScheme } from 'react-native';

const light = {
  background: '#f5f6fa',
  surface: '#ffffff',
  border: '#d9dce6',
  text: '#1b1e28',
  muted: '#5a6072',
  primary: '#2446c0',
  onPrimary: '#ffffff',
  success: '#1b7a43',
  warning: '#a85b00',
  error: '#b3261e',
};

/** As rondas costumam ser à noite: a tela clara ofusca. */
const dark: typeof light = {
  background: '#10131c',
  surface: '#1a1e2a',
  border: '#343a4b',
  text: '#eceef5',
  muted: '#a5abbd',
  primary: '#9db1ff',
  onPrimary: '#10131c',
  success: '#7fd6a1',
  warning: '#ffb968',
  error: '#ff9d94',
};

export type Color = keyof typeof light;
export type Colors = typeof light;

export const useColors = (): Colors => (useColorScheme() === 'dark' ? dark : light);

export const fonts = {
  regular: 'Roboto_400Regular',
  medium: 'Roboto_500Medium',
  heading: 'Saira_600SemiBold',
};
