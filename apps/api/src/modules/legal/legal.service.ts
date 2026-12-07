import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { LEGAL_CONTRACTS_VERSION } from '../../common/constants/legal.constants';
import {
  type CompanyInfo,
  CompanyInfoService,
  assertCompanyInfoCompleteForOrders,
} from '../settings/company-info.service';
import { ShippingSettingsService } from '../settings/shipping-settings.service';
import { StorefrontService } from '../storefront/storefront.service';
import { LegalPreviewDto } from './dto';
import { LegalDocumentBuilderService } from './legal-document-builder.service';
import {
  type LegalCheckoutDocuments,
  type LegalDocument,
  isLegalSlug,
} from './legal.types';

export interface LegalCheckoutPreviewResponse {
  version: string;
  documents: LegalCheckoutDocuments;
}

@Injectable()
export class LegalService {
  private readonly logger = new Logger(LegalService.name);
  private readonly fallbackIncompleteLogAt = new Map<string, number>();

  constructor(
    private readonly companyInfoService: CompanyInfoService,
    private readonly shippingSettingsService: ShippingSettingsService,
    private readonly storefrontService: StorefrontService,
    private readonly documentBuilder: LegalDocumentBuilderService,
  ) {}

  private ensureCompanyInfoComplete(companyInfo: CompanyInfo): void {
    if (typeof this.companyInfoService.assertCompleteForOrders === 'function') {
      this.companyInfoService.assertCompleteForOrders(companyInfo);
      return;
    }
    assertCompanyInfoCompleteForOrders(
      companyInfo,
      this.logger,
      this.fallbackIncompleteLogAt,
    );
  }

  async getDocumentBySlug(slug: string): Promise<LegalDocument> {
    if (!isLegalSlug(slug)) {
      throw new NotFoundException('Yasal belge bulunamadı.');
    }

    const [companyInfo, shippingSettings] = await Promise.all([
      this.companyInfoService.getCompanyInfo(),
      this.shippingSettingsService.getSettings(),
    ]);

    return this.documentBuilder.buildBySlug(slug, companyInfo, {
      shippingCost: shippingSettings.standardCost,
      freeShippingThreshold: shippingSettings.freeThreshold,
    });
  }

  async getCheckoutPreview(
    dto: LegalPreviewDto,
    customer?: {
      id?: string;
      groupId?: string | null;
      email?: string | null;
    },
  ): Promise<LegalCheckoutPreviewResponse> {
    const companyInfo = await this.companyInfoService.getCompanyInfo();
    this.ensureCompanyInfoComplete(companyInfo);

    const pricing = await this.storefrontService.calculateCheckoutPricing({
      items: dto.items,
      couponCode: dto.couponCode,
      customerId: customer?.id,
      customerGroupId: customer?.groupId ?? null,
      throwOnCouponError: false,
      strictAvailability: true,
    });

    const orderContext = this.documentBuilder.buildOrderContext({
      version: LEGAL_CONTRACTS_VERSION,
      shippingAddress: dto.shippingAddress,
      customerEmail: customer?.email ?? null,
      items: pricing.cart.items,
      subtotal: pricing.cart.subtotal,
      discountAmount: pricing.cart.discount,
      shippingCost: pricing.cart.shippingCost,
      totalAmount: pricing.cart.total,
      taxAmount: pricing.totalOrderTaxAmount,
      paymentMethod: dto.paymentMethod,
      installment: dto.installment,
    });

    const documents = this.documentBuilder.buildCheckoutDocuments(
      companyInfo,
      orderContext,
    );

    return {
      version: LEGAL_CONTRACTS_VERSION,
      documents,
    };
  }
}
