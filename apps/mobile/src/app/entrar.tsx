import { Link } from 'expo-router';
import { useCallback, useState } from 'react';
import { Image, type ImageSourcePropType } from 'react-native';
import { session } from '../device/services';
import { useAction, useSessionState } from '../ui/hooks';
import { Button, Field, Notice, Screen, Text } from '../ui/kit';

export default function SignIn() {
  const state = useSessionState();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const signIn = useAction(
    useCallback(() => session.signIn({ email: email.trim(), password }), [email, password]),
  );

  return (
    <Screen edges={['top', 'bottom', 'left', 'right']}>
      <Image
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        source={require('../../assets/icon.png') as ImageSourcePropType}
        style={{ width: 72, height: 72, borderRadius: 14, marginTop: 40 }}
        alt=""
      />
      <Text variant="title">Entrar no Oberon</Text>
      {state.status === 'signed-out' && state.expired ? (
        <Notice color="warning">
          Sua sessão terminou. Entre de novo: o que você já gravou continua guardado.
        </Notice>
      ) : null}
      <Field
        label="E-mail"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        returnKeyType="next"
      />
      <Field
        label="Senha"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoCapitalize="none"
        autoComplete="current-password"
        returnKeyType="go"
        onSubmitEditing={signIn.run}
      />
      {signIn.message ? <Notice color="error">{signIn.message}</Notice> : null}
      <Button label="Entrar" busy={signIn.busy} onPress={signIn.run} />
      <Link href="/esqueci-a-senha" style={{ alignSelf: 'center', padding: 12 }}>
        <Text color="primary">Esqueci a senha</Text>
      </Link>
    </Screen>
  );
}
