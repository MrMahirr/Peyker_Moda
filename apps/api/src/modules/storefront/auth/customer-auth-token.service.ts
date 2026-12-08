import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import { CustomerAuthTokenTypeValue } from './customer-auth.constants';
import {
  generateOpaqueToken,
  hashOpaqueToken,
} from './customer-auth-cookie.util';

@Injectable()
export class CustomerAuthTokenService {
  constructor(private readonly prisma: PrismaService) {}

  private async acquireTokenLock(
    tx: Prisma.TransactionClient,
    customerId: string,
    type: CustomerAuthTokenTypeValue,
  ): Promise<void> {
    const lockKey = `auth-token:${customerId}:${type}`;
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`;
  }

  private async issueTokenInTransaction(
    tx: Prisma.TransactionClient,
    customerId: string,
    type: CustomerAuthTokenTypeValue,
    ttlMs: number,
  ): Promise<{ rawToken: string; expiresAt: Date }> {
    await this.invalidateUnusedTokens(customerId, type, tx);

    const rawToken = generateOpaqueToken();
    const tokenHash = hashOpaqueToken(rawToken);
    const expiresAt = new Date(Date.now() + ttlMs);

    await tx.customerAuthToken.create({
      data: {
        customerId,
        type,
        tokenHash,
        expiresAt,
      },
    });

    return { rawToken, expiresAt };
  }

  async countRecentTokens(
    customerId: string,
    type: CustomerAuthTokenTypeValue,
    windowMs: number,
    tx?: Prisma.TransactionClient,
  ): Promise<number> {
    const db = tx ?? this.prisma;
    const since = new Date(Date.now() - windowMs);
    return db.customerAuthToken.count({
      where: {
        customerId,
        type,
        createdAt: { gte: since },
      },
    });
  }

  async createToken(
    customerId: string,
    type: CustomerAuthTokenTypeValue,
    ttlMs: number,
  ): Promise<{ rawToken: string; expiresAt: Date }> {
    return this.prisma.$transaction(async (tx) => {
      await this.acquireTokenLock(tx, customerId, type);
      return this.issueTokenInTransaction(tx, customerId, type, ttlMs);
    });
  }

  /**
   * Aynı hesap + token türü için advisory lock altında pencere içi sayı kontrolü yapar,
   * sınır aşılmadıysa önceki kullanılmamış token'ları geçersizleştirip yeni token üretir.
   * Sınır aşıldıysa `null` döner.
   */
  async createTokenIfWithinLimit(
    customerId: string,
    type: CustomerAuthTokenTypeValue,
    ttlMs: number,
    windowMs: number,
    maxPerWindow: number,
  ): Promise<{ rawToken: string; expiresAt: Date } | null> {
    return this.prisma.$transaction(async (tx) => {
      await this.acquireTokenLock(tx, customerId, type);

      const recentCount = await this.countRecentTokens(
        customerId,
        type,
        windowMs,
        tx,
      );
      if (recentCount >= maxPerWindow) {
        return null;
      }

      return this.issueTokenInTransaction(tx, customerId, type, ttlMs);
    });
  }

  async isTokenUsable(
    rawToken: string,
    type: CustomerAuthTokenTypeValue,
  ): Promise<boolean> {
    const trimmed = typeof rawToken === 'string' ? rawToken.trim() : '';
    if (!trimmed) {
      return false;
    }

    const tokenHash = hashOpaqueToken(trimmed);
    const token = await this.prisma.customerAuthToken.findUnique({
      where: { tokenHash },
      select: {
        type: true,
        usedAt: true,
        expiresAt: true,
      },
    });

    return Boolean(
      token &&
        token.type === type &&
        token.usedAt === null &&
        token.expiresAt > new Date(),
    );
  }

  async consumeToken(
    rawToken: string,
    type: CustomerAuthTokenTypeValue,
    tx?: Prisma.TransactionClient,
  ): Promise<{ id: string; customerId: string } | null> {
    const trimmed = typeof rawToken === 'string' ? rawToken.trim() : '';
    if (!trimmed) {
      return null;
    }

    const tokenHash = hashOpaqueToken(trimmed);
    const now = new Date();
    const db = tx ?? this.prisma;

    const claimed = await db.customerAuthToken.updateMany({
      where: {
        tokenHash,
        type,
        usedAt: null,
        expiresAt: { gt: now },
      },
      data: {
        usedAt: now,
      },
    });

    if (claimed.count === 0) {
      return null;
    }

    return db.customerAuthToken.findUnique({
      where: { tokenHash },
      select: {
        id: true,
        customerId: true,
      },
    });
  }

  async invalidateUnusedTokens(
    customerId: string,
    type?: CustomerAuthTokenTypeValue,
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    const db = tx ?? this.prisma;
    await db.customerAuthToken.updateMany({
      where: {
        customerId,
        usedAt: null,
        ...(type ? { type } : {}),
      },
      data: {
        usedAt: new Date(),
      },
    });
  }

  async deleteAllForCustomer(
    customerId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    const db = tx ?? this.prisma;
    await db.customerAuthToken.deleteMany({
      where: { customerId },
    });
  }
}
