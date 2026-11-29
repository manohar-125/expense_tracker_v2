import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

function buildDatabaseUrl(rawUrl?: string): string | undefined {
  if (!rawUrl) return undefined;
  try {
    const url = new URL(rawUrl);
    if (!url.searchParams.has('connect_timeout')) {
      url.searchParams.set('connect_timeout', '30');
    }
    if (!url.searchParams.has('pool_timeout')) {
      url.searchParams.set('pool_timeout', '30');
    }
    return url.toString();
  } catch {
    return rawUrl;
  }
}

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);
  private connected = false;
  private destroyed = false;

  constructor() {
    const dbUrl = buildDatabaseUrl(process.env.DATABASE_URL);
    super(dbUrl ? { datasources: { db: { url: dbUrl } } } : undefined);
  }

  get isConnected(): boolean {
    return this.connected;
  }

  async onModuleInit() {
    // Do not block or crash NestJS HTTP startup if Neon DB is cold-starting
    void this.connectWithRetry();
  }

  private async connectWithRetry(maxAttempts = 6) {
    for (let attempt = 1; attempt <= maxAttempts && !this.destroyed; attempt++) {
      try {
        await this.$connect();
        this.connected = true;
        this.logger.log('Connected to PostgreSQL database');
        return;
      } catch (err: any) {
        const delayMs = Math.min(10000, attempt * 2000);
        this.logger.warn(
          `Database connection attempt ${attempt}/${maxAttempts} failed (${err?.code || err?.message || 'unknown'}). Retrying in ${delayMs / 1000}s...`,
        );
        if (attempt < maxAttempts) {
          await new Promise((resolve) => setTimeout(resolve, delayMs));
        }
      }
    }
    this.logger.warn(
      'Database did not respond during startup; queries will connect lazily when database wakes up.',
    );
  }

  async onModuleDestroy() {
    this.destroyed = true;
    this.connected = false;
    try {
      await this.$disconnect();
    } catch {
      // Ignore disconnect errors when DB was never reachable
    }
  }
}
