import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text as NativeText,
  TextInput,
  type TextInputProps,
  type TextProps,
  View,
} from 'react-native';
import { type Edge, SafeAreaView } from 'react-native-safe-area-context';
import { type Color, fonts, useColors } from './theme';

export function Text({
  color = 'text',
  variant = 'body',
  style,
  ...props
}: TextProps & { color?: Color; variant?: keyof typeof textStyles }) {
  const colors = useColors();
  return (
    <NativeText
      {...(variant === 'title' ? { role: 'heading' as const } : {})}
      {...props}
      style={[textStyles[variant], { color: colors[color] }, style]}
    />
  );
}

const textStyles = StyleSheet.create({
  title: { fontFamily: fonts.heading, fontSize: 26, lineHeight: 34 },
  subtitle: { fontFamily: fonts.heading, fontSize: 18, lineHeight: 26 },
  body: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 24 },
  strong: { fontFamily: fonts.medium, fontSize: 16, lineHeight: 24 },
  small: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 },
});

/** `footer` fica sempre visível, ao alcance do polegar. */
export function Screen({
  children,
  footer,
  edges = ['bottom', 'left', 'right'],
}: {
  children: ReactNode;
  footer?: ReactNode;
  edges?: Edge[];
}) {
  const colors = useColors();
  return (
    <SafeAreaView edges={edges} style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
      >
        {children}
      </ScrollView>
      {footer ? (
        <View
          style={[
            styles.footer,
            { backgroundColor: colors.surface, borderTopColor: colors.border },
          ]}
        >
          {footer}
        </View>
      ) : null}
    </SafeAreaView>
  );
}

export function Card({ children }: { children: ReactNode }) {
  const colors = useColors();
  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      {children}
    </View>
  );
}

export function Button({
  label,
  onPress,
  look = 'filled',
  color = 'primary',
  busy = false,
}: {
  label: string;
  onPress: () => void;
  look?: 'filled' | 'outlined' | 'text';
  color?: 'primary' | 'error';
  busy?: boolean;
}) {
  const colors = useColors();
  const filled = look === 'filled';
  return (
    <Pressable
      role="button"
      aria-busy={busy}
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        filled && { backgroundColor: colors[color] },
        look === 'outlined' && { borderWidth: 1, borderColor: colors[color] },
        (pressed || busy) && styles.dimmed,
      ]}
    >
      {busy ? <ActivityIndicator color={filled ? colors.onPrimary : colors[color]} /> : null}
      <Text variant="strong" color={filled ? 'onPrimary' : color}>
        {label}
      </Text>
    </Pressable>
  );
}

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  const colors = useColors();
  return (
    <View style={styles.field}>
      <Text variant="small" color="muted">
        {label}
      </Text>
      <TextInput
        aria-label={label}
        {...props}
        style={[
          textStyles.body,
          styles.input,
          { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      />
    </View>
  );
}

export function Notice({
  color,
  children,
}: {
  color: 'error' | 'warning' | 'success' | 'muted';
  children: ReactNode;
}) {
  const colors = useColors();
  return (
    <View
      role={color === 'error' ? 'alert' : 'status'}
      style={[styles.notice, { borderColor: colors[color], backgroundColor: colors.surface }]}
    >
      {typeof children === 'string' ? <Text color={color}>{children}</Text> : children}
    </View>
  );
}

export function Loading() {
  const colors = useColors();
  return (
    <View style={[styles.loading, { backgroundColor: colors.background }]}>
      <ActivityIndicator size="large" color={colors.primary} aria-label="Carregando" />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 16, gap: 16, width: '100%', maxWidth: 560, alignSelf: 'center' },
  footer: { padding: 16, gap: 12, borderTopWidth: 1 },
  card: { borderWidth: 1, borderRadius: 6, padding: 16, gap: 8 },
  button: {
    minHeight: 52,
    borderRadius: 6,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  dimmed: { opacity: 0.6 },
  field: { gap: 4 },
  input: { minHeight: 52, borderWidth: 1, borderRadius: 6, paddingHorizontal: 12 },
  notice: { borderWidth: 1, borderRadius: 6, padding: 12, gap: 8 },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
