import { getBusinessTimezone } from '../../common/utils';
import { ConfigService } from '@nestjs/config';
import { Injectable, Optional } from '@nestjs/common';
import { diffBusinessCalendarDays } from '../../common/utils';
import { OPEN_CHECK_STATUSES } from './accounting.constants';
import {
  AccountingCheck,
  AccountingDuePayment,
  AccountingDuePaymentStatus,
  AccountingDuePaymentType,
  AccountingInstallment,
  AccountingInstallmentStatus,
} from './accounting.types';

@Injectable()
export class AccountingDuePaymentService {
  constructor(@Optional() private readonly configService?: ConfigService) {}
  private get businessTimezone(): string {
    return getBusinessTimezone(this.configService);
  }
  fromChecks(checks: AccountingCheck[]): AccountingDuePayment[] {
    return checks
      .filter((check) => OPEN_CHECK_STATUSES.includes(check.status))
      .map((check) => {
        const dueMetrics = this.getDueMetrics(check.dueDate);

        return {
          id: `check-${check.id}`,
          type:
            check.type === 'RECEIVED'
              ? AccountingDuePaymentType.RECEIVABLE
              : AccountingDuePaymentType.PAYABLE,
          entityName:
            check.customerName ?? check.supplierName ?? check.bankName,
          amount: check.amount,
          dueDate: check.dueDate,
          daysOverdue: dueMetrics.daysOverdue,
          invoiceNumber: check.checkNumber,
          status: dueMetrics.status,
        };
      });
  }

  fromInstallments(
    installments: AccountingInstallment[],
  ): AccountingDuePayment[] {
    return installments
      .filter(
        (installment) =>
          installment.status !== AccountingInstallmentStatus.CANCELLED &&
          installment.remainingAmount > 0 &&
          installment.nextDueDate,
      )
      .map((installment) => {
        const dueMetrics = this.getDueMetrics(
          installment.nextDueDate as string,
        );

        return {
          id: `installment-${installment.id}`,
          type: AccountingDuePaymentType.RECEIVABLE,
          entityName: installment.customerName,
          amount: installment.remainingAmount,
          dueDate: installment.nextDueDate as string,
          daysOverdue: dueMetrics.daysOverdue,
          invoiceNumber: installment.orderNumber,
          status: dueMetrics.status,
        };
      });
  }

  private getDueMetrics(dueDate: string) {
    const diffDays = diffBusinessCalendarDays(
      new Date(),
      dueDate,
      this.businessTimezone,
    );

    if (diffDays > 0) {
      return {
        daysOverdue: diffDays,
        status: AccountingDuePaymentStatus.OVERDUE,
      };
    }

    if (diffDays === 0) {
      return {
        daysOverdue: 0,
        status: AccountingDuePaymentStatus.DUE_TODAY,
      };
    }

    return {
      daysOverdue: 0,
      status: AccountingDuePaymentStatus.UPCOMING,
    };
  }
}
