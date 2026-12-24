import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { Database } from '../../shared/infrastructure/database.js';

const DAY = 24 * 60 * 60 * 1000;

/**
 * Apaga todo dia os pontos de GPS vencidos. As execuções e os relatórios continuam.
 * O prazo fica na função do banco, para que a API não consiga apagar trajetos recentes.
 */
@Injectable()
export class TrackRetention implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(TrackRetention.name);
  private timer: NodeJS.Timeout | undefined;

  constructor(@Inject(Database) private readonly database: Database) {}

  onApplicationBootstrap(): void {
    const run = () =>
      void this.purge().catch((error: unknown) =>
        this.logger.error('Não foi possível apagar os trajetos vencidos.', error),
      );
    run();
    this.timer = setInterval(run, DAY).unref();
  }

  onApplicationShutdown(): void {
    clearInterval(this.timer);
  }

  /** A função apaga um lote por vez, para não segurar o banco. */
  async purge(): Promise<number> {
    let total = 0;
    for (;;) {
      const { rows } = await this.database.client.execute<{ deleted: number }>(
        sql`SELECT purge_expired_track_points() AS deleted`,
      );
      const deleted = rows[0]?.deleted ?? 0;
      if (deleted === 0) return total;
      total += deleted;
    }
  }
}
