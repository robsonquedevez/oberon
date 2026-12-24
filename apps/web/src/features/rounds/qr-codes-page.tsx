import type {
  CheckpointCodeDto,
  CheckpointCodeListDto,
  CheckpointDto,
  RoundDto,
} from '@oberon/contracts';
import { Box, Button, Link, Paper, Stack, Typography } from '@mui/material';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { QRCodeSVG } from 'qrcode.react';
import { useState } from 'react';
import { Link as RouterLink, useParams } from 'react-router';
import { useApi } from '../../auth/session-context.js';
import { ConfirmDialog } from '../../components/confirm-dialog.js';
import { ErrorAlert, hiddenOnPaper, Page, QueryView } from '../../components/page.js';

export default function QrCodesPage() {
  const { id = '' } = useParams();
  const api = useApi();
  const path = `/v1/rounds/${encodeURIComponent(id)}`;
  const sheet = useQuery({
    queryKey: ['qr-codes', id],
    queryFn: async () => {
      const [round, { codes }] = await Promise.all([
        api.get<RoundDto>(path),
        api.get<CheckpointCodeListDto>(`${path}/qr-codes`),
      ]);
      return { round, codes };
    },
  });
  return (
    <QueryView query={sheet}>
      {({ round, codes }) => <Sheet key={round.id} round={round} codes={codes} />}
    </QueryView>
  );
}

function Sheet({ round, codes }: { round: RoundDto; codes: CheckpointCodeDto[] }) {
  const api = useApi();
  const queries = useQueryClient();
  const [replacing, setReplacing] = useState<CheckpointDto | null>(null);
  const codeOf = new Map(codes.map((c) => [c.checkpointId, c.code]));
  const missing = round.checkpoints.filter((c) => !codeOf.has(c.id));

  const issue = async (checkpoints: CheckpointDto[]) => {
    try {
      for (const { id } of checkpoints) {
        await api.post(`/v1/rounds/${round.id}/checkpoints/${id}/qr-code`, undefined);
      }
    } finally {
      // Mesmo se um falhar no meio, mostra os que já foram gerados.
      await queries.invalidateQueries({ queryKey: ['qr-codes', round.id] });
    }
  };
  const issuing = useMutation({ mutationFn: issue });

  return (
    <Page
      title={`QR codes: ${round.title}`}
      action={
        <Stack direction="row" sx={{ gap: 1, ...hiddenOnPaper }}>
          {missing.length > 0 && (
            <Button loading={issuing.isPending} onClick={() => issuing.mutate(missing)}>
              Gerar os que faltam
            </Button>
          )}
          <Button variant="contained" disabled={codes.length === 0} onClick={() => window.print()}>
            Imprimir
          </Button>
        </Stack>
      }
    >
      <Stack sx={{ gap: 2 }}>
        <Typography sx={{ maxWidth: '65ch', ...hiddenOnPaper }}>
          Cole cada código no local do ponto. Se o GPS não confirmar a passagem, o vigilante lê o
          código no app e a visita fica registrada como manual. Quem tiver uma foto do código também
          consegue registrar, então troque-o se desconfiar de uso indevido.{' '}
          <Link component={RouterLink} to={`/rondas/${round.id}`}>
            Ver a ronda
          </Link>
        </Typography>
        <ErrorAlert error={issuing.error} />
        <Box
          sx={{
            display: 'grid',
            gap: 2,
            gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
            '@media print': { gridTemplateColumns: '1fr 1fr' },
          }}
        >
          {round.checkpoints.map((checkpoint, index) => (
            <Label
              key={checkpoint.id}
              roundTitle={round.title}
              number={index + 1}
              name={checkpoint.name}
              code={codeOf.get(checkpoint.id)}
              isBusy={issuing.isPending}
              onIssue={() => issuing.mutate([checkpoint])}
              onReplace={() => setReplacing(checkpoint)}
            />
          ))}
        </Box>
      </Stack>
      {replacing && (
        <ConfirmDialog
          title={`Trocar o QR code de ${replacing.name}?`}
          confirmLabel="Trocar"
          onClose={() => setReplacing(null)}
          onConfirm={() => issue([replacing])}
        >
          O código impresso deixa de valer na hora. Imprima o novo e substitua o que está no local.
          Uma leitura do código antigo que o celular ainda não enviou será recusada.
        </ConfirmDialog>
      )}
    </Page>
  );
}

function Label(props: {
  roundTitle: string;
  number: number;
  name: string;
  code: string | undefined;
  isBusy: boolean;
  onIssue: () => void;
  onReplace: () => void;
}) {
  const { name, code } = props;
  return (
    <Paper
      sx={{
        p: 2,
        display: 'grid',
        justifyItems: 'center',
        alignContent: 'space-between',
        gap: 1.5,
        textAlign: 'center',
        breakInside: 'avoid',
        ...(code ? {} : hiddenOnPaper),
      }}
    >
      <Box>
        <Typography variant="h2">
          {props.number}. {name}
        </Typography>
        <Typography variant="body2" color="textSecondary">
          {props.roundTitle}
        </Typography>
      </Box>
      {code ? (
        <>
          <QRCodeSVG
            value={code}
            role="img"
            aria-label={`QR code de ${name}`}
            level="Q" // continua legível com parte da etiqueta suja ou riscada
            marginSize={4}
            size={200}
          />
          <Button
            aria-label={`Trocar QR code de ${name}`}
            disabled={props.isBusy}
            onClick={props.onReplace}
            sx={hiddenOnPaper}
          >
            Trocar código
          </Button>
        </>
      ) : (
        <Button
          variant="outlined"
          aria-label={`Gerar QR code de ${name}`}
          disabled={props.isBusy}
          onClick={props.onIssue}
        >
          Gerar QR code
        </Button>
      )}
    </Paper>
  );
}
