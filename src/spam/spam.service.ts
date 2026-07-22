import { Injectable, Logger } from '@nestjs/common';

interface UserSpamData {
  messageCount: number;
  lastMessageTime: number;
  warnings: number;
  blocked: boolean;
  blockedUntil?: number;
}

@Injectable()
export class SpamService {
  private readonly logger = new Logger(SpamService.name);
  private userData = new Map<string, UserSpamData>();

  private readonly MAX_MESSAGES_PER_MINUTE = 10;
  private readonly MAX_WARNINGS = 3;
  private readonly BLOCK_DURATION_MS = 5 * 60 * 1000;
  private readonly DUPLICATE_WINDOW_MS = 60 * 1000;

  isBlocked(telegramId: string): boolean {
    const data = this.userData.get(telegramId);
    if (!data?.blocked) return false;

    if (data.blockedUntil && Date.now() > data.blockedUntil) {
      data.blocked = false;
      data.blockedUntil = undefined;
      data.warnings = 0;
      return false;
    }

    return true;
  }

  checkSpam(telegramId: string, text: string): { allowed: boolean; reason?: string } {
    if (this.isBlocked(telegramId)) {
      const data = this.userData.get(telegramId)!;
      const remaining = Math.ceil(((data.blockedUntil ?? 0) - Date.now()) / 60000);
      return {
        allowed: false,
        reason: `🚫 Siz bloklandingiz. ${remaining} daqiqadan keyin ochiladi.`,
      };
    }

    const data = this.getOrCreate(telegramId);
    const now = Date.now();

    if (now - data.lastMessageTime > 60000) {
      data.messageCount = 0;
    }

    data.messageCount++;
    data.lastMessageTime = now;

    if (data.messageCount > this.MAX_MESSAGES_PER_MINUTE) {
      data.warnings++;

      if (data.warnings >= this.MAX_WARNINGS) {
        data.blocked = true;
        data.blockedUntil = now + this.BLOCK_DURATION_MS;
        this.logger.warn(`User ${telegramId} blocked for spam`);
        return {
          allowed: false,
          reason: '🚫 Tez-tez xabar yuborganingiz uchun 5 daqiqaga bloklandingiz.',
        };
      }

      return {
        allowed: true,
        reason: `⚠️ Ogohlantirish ${data.warnings}/${this.MAX_WARNINGS}. Tez-tez xabar yubormang!`,
      };
    }

    return { allowed: true };
  }

  isDuplicateMessage(telegramId: string, text: string): boolean {
    const key = `dup:${telegramId}:${text}`;
    const lastSeen = this.userData.get(key);

    if (lastSeen && Date.now() - lastSeen.messageCount < this.DUPLICATE_WINDOW_MS) {
      return true;
    }

    this.userData.set(key, {
      messageCount: Date.now(),
      lastMessageTime: Date.now(),
      warnings: 0,
      blocked: false,
    });

    return false;
  }

  private getOrCreate(telegramId: string): UserSpamData {
    let data = this.userData.get(telegramId);
    if (!data) {
      data = {
        messageCount: 0,
        lastMessageTime: 0,
        warnings: 0,
        blocked: false,
      };
      this.userData.set(telegramId, data);
    }
    return data;
  }

  getStats() {
    let blocked = 0;
    let warned = 0;

    this.userData.forEach((data) => {
      if (data.blocked) blocked++;
      else if (data.warnings > 0) warned++;
    });

    return { total: this.userData.size, blocked, warned };
  }

  unblock(telegramId: string): boolean {
    const data = this.userData.get(telegramId);
    if (!data) return false;

    data.blocked = false;
    data.blockedUntil = undefined;
    data.warnings = 0;
    return true;
  }
}
