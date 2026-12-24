import type { RoundDto } from '@oberon/contracts';
import DeleteOutlined from '@mui/icons-material/DeleteOutlined';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  FormControlLabel,
  FormHelperText,
  IconButton,
  MenuItem,
  Paper,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Map as LeafletMap } from 'leaflet';
import { type SubmitEvent, useRef, useState } from 'react';
import { Link as RouterLink, useNavigate, useParams } from 'react-router';
import { useApi } from '../../auth/session-context.js';
import { type Position, RoundMap, toPosition } from '../../components/map.js';
import { ErrorAlert, Page, QueryView } from '../../components/page.js';
import { localToday } from '../../lib/format.js';
import { useUsers } from '../users/use-users.js';
import {
  emptyForm,
  type FormCheckpoint,
  type FormProblems,
  formOf,
  MAX_CHECKPOINTS,
  RADIUS,
  type RoundForm,
  TIME_ZONES,
  toCreateInput,
  toUpdateInput,
  validate,
} from './round-form.js';
import { WEEKDAYS } from './schedule-text.js';

export default function RoundEditorPage() {
  const { id } = useParams();
  return id ? <EditRound key={id} id={id} /> : <RoundEditor />;
}

function EditRound({ id }: { id: string }) {
  const api = useApi();
  const round = useQuery({
    queryKey: ['rounds', id],
    queryFn: () => api.get<RoundDto>(`/v1/rounds/${encodeURIComponent(id)}`),
    // Uma atualização em segundo plano não pode mexer no que está sendo editado.
    staleTime: Infinity,
    gcTime: 0,
  });
  return <QueryView query={round}>{(data) => <RoundEditor round={data} />}</QueryView>;
}

type Change = (change: Partial<RoundForm>) => void;
interface SectionProps {
  form: RoundForm;
  problems: FormProblems;
  change: Change;
}

function RoundEditor({ round }: { round?: RoundDto }) {
  const api = useApi();
  const queries = useQueryClient();
  const navigate = useNavigate();
  const [form, setForm] = useState(() => (round ? formOf(round) : emptyForm(localToday())));
  const [submitted, setSubmitted] = useState(false);
  const problems = submitted ? validate(form) : {};
  const change: Change = (changes) => setForm((current) => ({ ...current, ...changes }));

  const saving = useMutation({
    mutationFn: async () => {
      if (!round) return api.post('/v1/rounds', toCreateInput(form));
      const changes = toUpdateInput(round, form);
      if (Object.keys(changes).length > 0) await api.patch(`/v1/rounds/${round.id}`, changes);
    },
    onSuccess: async () => {
      await navigate('/rondas');
      await Promise.all([
        queries.invalidateQueries({ queryKey: ['rounds'] }),
        queries.invalidateQueries({ queryKey: ['agenda'] }),
      ]);
    },
  });
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    setSubmitted(true);
    if (Object.keys(validate(form)).length === 0) saving.mutate();
  };

  if (round?.status === 'cancelled') {
    return (
      <Page title={round.title}>
        <Alert severity="info">Esta ronda foi cancelada e não pode mais ser alterada.</Alert>
      </Page>
    );
  }
  return (
    <Page title={round ? 'Editar ronda' : 'Nova ronda'}>
      <Stack component="form" noValidate onSubmit={submit} sx={{ gap: 3 }}>
        <Basics form={form} problems={problems} change={change} />
        <When form={form} problems={problems} change={change} />
        <Checkpoints form={form} problems={problems} change={change} />
        <ErrorAlert error={saving.error} />
        {Object.keys(problems).length > 0 && (
          <Alert severity="error">Confira os campos destacados acima.</Alert>
        )}
        <Stack direction="row" sx={{ gap: 1 }}>
          <Button type="submit" variant="contained" loading={saving.isPending}>
            {round ? 'Salvar' : 'Criar ronda'}
          </Button>
          <Button component={RouterLink} to="/rondas">
            Voltar
          </Button>
        </Stack>
      </Stack>
    </Page>
  );
}

const problem = (text: string | undefined) => ({ error: text !== undefined, helperText: text });
const columns = (min: number) => ({
  display: 'grid',
  gap: 2,
  gridTemplateColumns: `repeat(auto-fit, minmax(${min}px, 1fr))`,
});

function Basics({ form, problems, change }: SectionProps) {
  const users = useUsers();
  const guards = (users.data ?? []).filter(
    (u) => u.id === form.guardId || (u.role === 'guard' && u.status !== 'deactivated'),
  );
  return (
    <Paper sx={{ p: 3, ...columns(260) }}>
      <TextField
        label="Título"
        required
        value={form.title}
        onChange={(e) => change({ title: e.target.value })}
        {...problem(problems.title)}
      />
      <TextField
        label="Vigilante"
        required
        select
        value={users.data ? form.guardId : ''}
        onChange={(e) => change({ guardId: e.target.value })}
        error={problems.guardId !== undefined || users.isError}
        helperText={
          problems.guardId ??
          (users.isError
            ? 'Não foi possível carregar os vigilantes.'
            : users.data && guards.length === 0 && 'Convide um vigilante em Usuários primeiro.')
        }
      >
        {guards.map((guard) => (
          <MenuItem key={guard.id} value={guard.id}>
            {guard.name}
          </MenuItem>
        ))}
      </TextField>
    </Paper>
  );
}

function When({ form, problems, change }: SectionProps) {
  const field = (name: 'startsOn' | 'endsOn' | 'startTime' | 'endTime', label: string) => (
    <TextField
      label={label}
      type={name.endsWith('On') ? 'date' : 'time'}
      required={name !== 'endsOn'}
      slotProps={{ inputLabel: { shrink: true } }}
      value={form[name]}
      onChange={(e) => change({ [name]: e.target.value })}
      {...problem(problems[name])}
    />
  );
  const crossesMidnight =
    form.startTime !== '' && form.endTime !== '' && form.endTime < form.startTime;
  return (
    <Paper sx={{ p: 3, display: 'grid', gap: 2 }}>
      <Typography variant="h2">Quando</Typography>
      <Box sx={columns(170)}>
        {field('startsOn', form.repeats ? 'A partir de' : 'Data')}
        {field('startTime', 'Início')}
        {field('endTime', crossesMidnight ? 'Fim (dia seguinte)' : 'Fim')}
        <TextField
          label="Horário de"
          select
          value={form.timeZone}
          onChange={(e) => change({ timeZone: e.target.value })}
        >
          {zonesWith(form.timeZone).map((zone) => (
            <MenuItem key={zone.id} value={zone.id}>
              {zone.label}
            </MenuItem>
          ))}
        </TextField>
      </Box>
      <FormControlLabel
        control={<Checkbox checked={form.repeats} onChange={(_, repeats) => change({ repeats })} />}
        label="Repetir toda semana"
      />
      {form.repeats && (
        <Box sx={{ ...columns(280), alignItems: 'start' }}>
          <Box>
            <ToggleButtonGroup
              aria-label="Dias da semana"
              color="primary"
              size="small"
              value={form.weekdays}
              onChange={(_, weekdays: number[]) => change({ weekdays })}
            >
              {WEEKDAYS.map((name, day) => (
                <ToggleButton key={name} value={day} sx={{ px: 1.5 }}>
                  {name}
                </ToggleButton>
              ))}
            </ToggleButtonGroup>
            {problems.weekdays && <FormHelperText error>{problems.weekdays}</FormHelperText>}
          </Box>
          {field('endsOn', 'Até (opcional)')}
        </Box>
      )}
    </Paper>
  );
}

const zonesWith = (id: string) =>
  TIME_ZONES.some((zone) => zone.id === id) ? TIME_ZONES : [...TIME_ZONES, { id, label: id }];

function Checkpoints({ form, problems, change }: SectionProps) {
  const map = useRef<LeafletMap>(null);
  const { checkpoints } = form;
  const isFull = checkpoints.length >= MAX_CHECKPOINTS;
  const add = (position: Position) => {
    if (isFull) return;
    const added = { ...position, key: crypto.randomUUID(), name: '', radiusMeters: RADIUS.default };
    change({ checkpoints: [...checkpoints, added] });
  };
  const edit = (key: string, changes: Partial<FormCheckpoint>) =>
    change({ checkpoints: checkpoints.map((c) => (c.key === key ? { ...c, ...changes } : c)) });
  const addAtCenter = () => {
    const center = map.current?.getCenter();
    if (center) add(toPosition(center));
  };
  const [locationFailed, setLocationFailed] = useState(false);
  const goToMyLocation = () => {
    setLocationFailed(false);
    map.current
      ?.off('locationerror')
      .once('locationerror', () => setLocationFailed(true))
      .locate({ setView: true, maxZoom: 17 });
  };

  return (
    <Paper sx={{ p: 3, display: 'grid', gap: 2 }}>
      <Box>
        <Typography variant="h2">Pontos de passagem</Typography>
        <Typography variant="body2" color="textSecondary">
          Clique no mapa para marcar até {MAX_CHECKPOINTS} pontos e arraste para ajustar. O raio é a
          distância em que a passagem conta.
        </Typography>
        {problems.checkpoints && <FormHelperText error>{problems.checkpoints}</FormHelperText>}
      </Box>
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', lg: '1fr 360px' } }}>
        <RoundMap
          label="Mapa dos pontos da ronda"
          mapRef={map}
          pins={checkpoints}
          onAdd={add}
          onMove={edit}
        />
        <Stack sx={{ gap: 1.5, maxHeight: { lg: 460 }, overflowY: 'auto', pt: 1 }}>
          {checkpoints.map((checkpoint, index) => (
            <Stack
              key={checkpoint.key}
              direction="row"
              role="group"
              aria-label={`Ponto ${index + 1}`}
              sx={{ gap: 1, alignItems: 'center' }}
            >
              <TextField
                size="small"
                label={`Ponto ${index + 1}`}
                value={checkpoint.name}
                onChange={(e) => edit(checkpoint.key, { name: e.target.value })}
              />
              <TextField
                size="small"
                label="Raio (m)"
                type="number"
                sx={{ width: 110, flexShrink: 0 }}
                slotProps={{ htmlInput: { min: RADIUS.min, max: RADIUS.max } }}
                error={checkpoint.radiusMeters < RADIUS.min || checkpoint.radiusMeters > RADIUS.max}
                value={checkpoint.radiusMeters || ''}
                onChange={(e) => edit(checkpoint.key, { radiusMeters: Number(e.target.value) })}
              />
              <IconButton
                aria-label={`Remover ponto ${index + 1}`}
                onClick={() =>
                  change({ checkpoints: checkpoints.filter((c) => c.key !== checkpoint.key) })
                }
              >
                <DeleteOutlined />
              </IconButton>
            </Stack>
          ))}
          <Button onClick={goToMyLocation} sx={{ alignSelf: 'start' }}>
            Ir para onde estou
          </Button>
          {locationFailed && (
            <FormHelperText error>O navegador não informou sua localização.</FormHelperText>
          )}
          <Button onClick={addAtCenter} disabled={isFull} sx={{ alignSelf: 'start' }}>
            Adicionar no centro do mapa
          </Button>
        </Stack>
      </Box>
    </Paper>
  );
}
