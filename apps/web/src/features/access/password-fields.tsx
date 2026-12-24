import { TextField } from '@mui/material';

export interface NewPassword {
  password: string;
  repeated: string;
}

export const emptyPassword: NewPassword = { password: '', repeated: '' };

export const differs = ({ password, repeated }: NewPassword) =>
  repeated !== '' && password !== repeated;

export function PasswordFields({
  value,
  onChange,
  showMismatch,
}: {
  value: NewPassword;
  onChange: (value: NewPassword) => void;
  showMismatch: boolean;
}) {
  const mismatch = showMismatch && differs(value);
  return (
    <>
      <TextField
        label="Nova senha"
        type="password"
        required
        autoComplete="new-password"
        helperText="Pelo menos 10 caracteres. Uma frase curta é fácil de lembrar."
        value={value.password}
        onChange={(e) => onChange({ ...value, password: e.target.value })}
      />
      <TextField
        label="Repita a senha"
        type="password"
        required
        autoComplete="new-password"
        error={mismatch}
        helperText={mismatch ? 'As senhas não são iguais.' : ' '}
        value={value.repeated}
        onChange={(e) => onChange({ ...value, repeated: e.target.value })}
      />
    </>
  );
}
