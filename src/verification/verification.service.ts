import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';

export interface VerificationRequest {
  userId: number;
  documentType: 'passport' | 'driver_license' | 'vehicle_registration';
  documentNumber: string;
  documentImage?: string;
}

export interface VerificationStatus {
  isVerified: boolean;
  status: 'pending' | 'approved' | 'rejected' | null;
  verifiedAt?: Date;
  rejectReason?: string;
}

@Injectable()
export class VerificationService {
  private readonly logger = new Logger(VerificationService.name);

  constructor(private prisma: PrismaService) {}

  async submitVerification(data: VerificationRequest): Promise<boolean> {
    try {
      await this.prisma.user.update({
        where: { id: data.userId },
        data: {
          role: 'driver',
        },
      });

      this.logger.log(`Verification submitted for user ${data.userId}`);
      return true;
    } catch (error) {
      this.logger.error('Verification submission failed:', error);
      return false;
    }
  }

  async getVerificationStatus(userId: number): Promise<VerificationStatus> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { role: true },
    });

    if (!user) {
      return { isVerified: false, status: null };
    }

    return {
      isVerified: user.role === 'driver',
      status: user.role === 'driver' ? 'approved' : 'pending',
    };
  }

  async approveVerification(userId: number): Promise<boolean> {
    try {
      await this.prisma.user.update({
        where: { id: userId },
        data: { role: 'driver' },
      });
      return true;
    } catch (error) {
      return false;
    }
  }

  async rejectVerification(userId: number, reason: string): Promise<boolean> {
    try {
      this.logger.log(`Verification rejected for user ${userId}: ${reason}`);
      return true;
    } catch (error) {
      return false;
    }
  }

  formatVerificationStatus(status: VerificationStatus): string {
    if (status.isVerified) {
      return '✅ Tasdiqlangan haydovchi';
    }

    switch (status.status) {
      case 'pending':
        return '⏳ Tasdiqlanmoqda...';
      case 'rejected':
        return `❌ Rad etildi: ${status.rejectReason ?? 'Noma\'lum sabab'}`;
      default:
        return '⚠️ Haydovchi sifatida tasdiqlanmagan';
    }
  }
}
