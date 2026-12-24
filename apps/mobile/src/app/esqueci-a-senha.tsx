import { useCallback, useState } from 'react';
import { session } from '../device/services';
import { useAction } from '../ui/hooks';
import { Button, Field, Notice, Screen, Text } from '../ui/kit';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const request = useAction(
    useCallback(async () => {
      await session.api.postPublic('/v1/password-resets', { email: email.trim() });
      setSent(true);
    }, [email]),
  );

  return (
    <Screen>
      {sent ? (
        <Notice color="success">
          Se este e-mail tiver uma conta, você vai receber um link para criar uma senha nova.
        </Notice>
      ) : (
        <>
          <Text>Informe seu e-mail e enviaremos um link para criar uma senha nova.</Text>
          <Field
            label="E-mail"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            returnKeyType="send"
            onSubmitEditing={request.run}
          />
          {request.message ? <Notice color="error">{request.message}</Notice> : null}
          <Button label="Enviar link" busy={request.busy} onPress={request.run} />
        </>
      )}
    </Screen>
  );
}
