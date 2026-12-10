import { Injectable, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { getBusinessTimezone } from '../../common/utils';
import {
  DEFAULT_DELIVERY_ESTIMATE,
  LEGAL_CONTRACTS_VERSION,
} from '../../common/constants/legal.constants';
import {
  type CompanyInfoFields,
  toCompanyInfoSellerSnapshot,
} from '../settings/company-info.service';
import {
  buildAboutUs,
  buildCookiePolicy,
  buildDistanceSalesContract,
  buildFaqDocument,
  buildKvkkNotice,
  buildPreInformationForm,
  buildPrivacyPolicy,
  buildReturnPolicy,
  buildShippingPolicy,
  buildTermsOfUse,
} from './builders';
import type {
  FrozenOrderContractSnapshot,
  LegalCheckoutDocuments,
  LegalContractOrderContext,
  LegalDocument,
  LegalShippingSummary,
  LegalSlug,
  OrderContractVariables,
} from './legal.types';

export interface BuildOrderContractContextInput {
  orderNumber?: string;
  acceptedAt?: Date | string;
  version?: string;
  shippingAddress?: {
    fullName?: string;
    phone?: string;
    email?: string | null;
    address?: string;
    city?: string;
    district?: string | null;
    postalCode?: string | null;
  };
  billingAddress?: string | null;
  customerEmail?: string | null;
  items: Array<{
    product: { name: string };
    variant?: { color?: string | null; size?: string | null } | null;
    quantity: number;
    unitPrice: number | { toNumber(): number };
    total: number | { toNumber(): number };
  }>;
  subtotal: number | { toNumber(): number };
  discountAmount: number | { toNumber(): number };
  shippingCost: number | { toNumber(): number };
  totalAmount: number | { toNumber(): number };
  taxAmount: number | { toNumber(): number };
  paymentMethod?: string;
  installment?: number;
  deliveryEstimate?: string;
}

export interface BuildFrozenContractSnapshotInput
  extends BuildOrderContractContextInput {
  version: string;
  acceptedAt: Date | string;
  companyInfo: CompanyInfoFields;
  shippingAddress: {
    fullName: string;
    phone: string;
    email?: string | null;
    address: string;
    city: string;
    district?: string | null;
    postalCode?: string | null;
  };
  paymentMethod: string;
}

export function formatContractAddress(address?: {
  address?: string;
  district?: string | null;
  city?: string;
  postalCode?: string | null;
}): string {
  if (!address) {
    return '';
  }
  const street = address.address?.trim() || '';
  const locality = [address.district?.trim(), address.city?.trim()]
    .filter(Boolean)
    .join('/');
  const postalCode = address.postalCode?.trim() || '';
  return [street, locality, postalCode].filter(Boolean).join(', ');
}

export function formatContractItemVariant(
  color?: string | null,
  size?: string | null,
): string {
  return [color?.trim(), size?.trim()].filter(Boolean).join(' / ');
}

@Injectable()
export class LegalDocumentBuilderService {
  constructor(@Optional() private readonly configService?: ConfigService) {}

  buildBySlug(
    slug: LegalSlug,
    company: CompanyInfoFields,
    shipping: LegalShippingSummary | null,
  ): LegalDocument {
    const seller = toCompanyInfoSellerSnapshot(company);
    switch (slug) {
      case 'mesafeli-satis-sozlesmesi':
        return buildDistanceSalesContract(
          seller,
          undefined,
          getBusinessTimezone(this.configService),
        );
      case 'on-bilgilendirme-formu':
        return buildPreInformationForm(seller);
      case 'iade-ve-degisim':
        return buildReturnPolicy(seller);
      case 'teslimat-ve-kargo':
        return buildShippingPolicy(seller, shipping);
      case 'kvkk-aydinlatma-metni':
        return buildKvkkNotice(seller);
      case 'cerez-politikasi':
        return buildCookiePolicy(seller);
      case 'gizlilik-politikasi':
        return buildPrivacyPolicy(seller);
      case 'kullanim-kosullari':
        return buildTermsOfUse(seller);
      case 'hakkimizda':
        return buildAboutUs(seller);
      case 'sss':
        return buildFaqDocument(seller, shipping);
    }
  }

  buildOrderContext(
    input: BuildOrderContractContextInput,
  ): LegalContractOrderContext {
    const acceptedAtIso =
      input.acceptedAt instanceof Date
        ? input.acceptedAt.toISOString()
        : input.acceptedAt
          ? new Date(input.acceptedAt).toISOString()
          : undefined;

    const deliveryAddress = formatContractAddress(input.shippingAddress);
    const billingAddress = input.billingAddress?.trim() || deliveryAddress;
    const buyerEmail =
      input.shippingAddress?.email?.trim() ||
      input.customerEmail?.trim() ||
      null;

    return {
      ...(input.orderNumber ? { orderNumber: input.orderNumber } : {}),
      ...(acceptedAtIso ? { acceptedAt: acceptedAtIso } : {}),
      version: input.version?.trim() || LEGAL_CONTRACTS_VERSION,
      buyer: {
        fullName: input.shippingAddress?.fullName?.trim() || '',
        email: buyerEmail,
        phone: input.shippingAddress?.phone?.trim() || '',
        address: deliveryAddress,
        billingAddress,
      },
      items: input.items.map((item) => ({
        name: item.product.name,
        variant: formatContractItemVariant(
          item.variant?.color,
          item.variant?.size,
        ),
        quantity: item.quantity,
        unitPrice: Number(item.unitPrice),
        total: Number(item.total),
      })),
      subtotal: Number(input.subtotal),
      discountAmount: Number(input.discountAmount),
      shippingCost: Number(input.shippingCost),
      totalAmount: Number(input.totalAmount),
      taxAmount: Number(input.taxAmount),
      ...(input.paymentMethod ? { paymentMethod: input.paymentMethod } : {}),
      ...(typeof input.installment === 'number'
        ? { installment: input.installment }
        : {}),
      deliveryEstimate: input.deliveryEstimate ?? DEFAULT_DELIVERY_ESTIMATE,
    };
  }

  buildCheckoutDocuments(
    company: CompanyInfoFields,
    order: LegalContractOrderContext,
  ): LegalCheckoutDocuments {
    const seller = toCompanyInfoSellerSnapshot(company);
    return {
      preInformation: buildPreInformationForm(seller, order),
      distanceSales: buildDistanceSalesContract(
        seller,
        order,
        getBusinessTimezone(this.configService),
      ),
    };
  }

  buildFrozenOrderContractSnapshot(
    input: BuildFrozenContractSnapshotInput,
  ): FrozenOrderContractSnapshot {
    const version = input.version.trim() || LEGAL_CONTRACTS_VERSION;
    const acceptedAtIso =
      input.acceptedAt instanceof Date
        ? input.acceptedAt.toISOString()
        : new Date(input.acceptedAt).toISOString();

    const seller = toCompanyInfoSellerSnapshot(input.companyInfo);
    const orderContext = this.buildOrderContext({
      ...input,
      version,
      acceptedAt: acceptedAtIso,
    });

    const variables: OrderContractVariables = {
      ...(orderContext.orderNumber
        ? { orderNumber: orderContext.orderNumber }
        : {}),
      seller,
      buyer: {
        fullName: orderContext.buyer.fullName || '',
        email: orderContext.buyer.email ?? null,
        phone: orderContext.buyer.phone || '',
        address: orderContext.buyer.address || '',
        billingAddress: orderContext.buyer.billingAddress || '',
      },
      items: orderContext.items.map((item) => ({
        name: item.name,
        variant: item.variant || '',
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        total: item.total,
      })),
      subtotal: orderContext.subtotal,
      discountAmount: orderContext.discountAmount,
      shippingCost: orderContext.shippingCost,
      totalAmount: orderContext.totalAmount,
      taxAmount: orderContext.taxAmount ?? 0,
      paymentMethod: orderContext.paymentMethod || input.paymentMethod,
      ...(typeof orderContext.installment === 'number'
        ? { installment: orderContext.installment }
        : {}),
      deliveryEstimate:
        orderContext.deliveryEstimate ?? DEFAULT_DELIVERY_ESTIMATE,
    };

    const documents = this.buildCheckoutDocuments(seller, orderContext);

    return {
      version,
      acceptedAt: acceptedAtIso,
      variables,
      documents,
    };
  }
}
