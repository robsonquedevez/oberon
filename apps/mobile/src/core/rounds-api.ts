import type { ApiClient } from '@oberon/client';
import type { ExecutionDto, RecordTrackInput, TrackResultDto } from '@oberon/contracts';
import type { RoundsApi } from './synchronizer';

export function roundsApi(api: ApiClient): RoundsApi {
  const path = (id: string) => `/v1/executions/${id}`;
  return {
    start: (id, body) => api.put<ExecutionDto>(path(id), body),
    async sendPoints(id, points) {
      const body: RecordTrackInput = { points };
      return (await api.post<TrackResultDto>(`${path(id)}/points`, body)).execution;
    },
    confirmByCode: (id, body) => api.post<ExecutionDto>(`${path(id)}/manual-visits`, body),
    finish: (id, body) => api.post<ExecutionDto>(`${path(id)}/finish`, body),
  };
}
