import { DEFAULT_DELIVERY_ESTIMATE } from '../../common/constants/legal.constants';
import { DEFAULT_BUSINESS_TIMEZONE, formatMoneyTr } from '../../common/utils';
import type { CompanyInfoFields } from '../settings/company-info.service';
import type {
  LegalBlock,
  LegalContractOrderContext,
  LegalInline,
} from './legal.types';

/**
 * QA O2 — Cayma hakkı kullanım ve değer kaybı sorumluluğu (tek kaynak).
 * SSS, Ön Bilgilendirme Formu, Mesafeli Satış Sözleşmesi ve İade ve Değişim sayfasında ortak kullanılır.
 */
export const WITHDRAWAL_USE_LIABILITY_TEXT =
  'Tüketici, cayma süresi içinde malı işleyişine, teknik özelliklerine ve kullanım talimatlarına uygun bir şekilde kullanmasından kaynaklanan değişiklik ve bozulmalardan sorumlu değildir; olağan kullanımı aşan değer kaybından sorumludur. Ürünün etiketleri ve ambalajıyla birlikte gönderilmesi rica olunur.';

/**
 * Mesafeli Sözleşmeler Yönetmeliği m.15 cayma hakkı istisnaları özeti (tek kaynak).
 */
export const WITHDRAWAL_EXCEPTIONS_SUMMARY_TEXT =
  "Mesafeli Sözleşmeler Yönetmeliği'nin 15. maddesi uyarınca; hijyen açısından iadeye uygun olmayan, tesliminden sonra ambalajı veya koruyucu bandı açılmış iç giyim, mayo/bikini altı, küpe vb. ürünler ile tüketicinin istekleri veya kişisel ihtiyaçları doğrultusunda kişiye özel hazırlanan ürünlerde cayma hakkı kullanılamaz.";

export const LEGAL_INTERNAL_PATHS = {
  MESAFELI_SATIS: '/mesafeli-satis-sozlesmesi',
  ON_BILGILENDIRME: '/on-bilgilendirme-formu',
  IADE_VE_DEGISIM: '/iade-ve-degisim',
  TESLIMAT_VE_KARGO: '/teslimat-ve-kargo',
  KVKK: '/kvkk-aydinlatma-metni',
  CEREZ_POLITIKASI: '/cerez-politikasi',
  GIZLILIK_POLITIKASI: '/gizlilik-politikasi',
  KULLANIM_KOSULLARI: '/kullanim-kosullari',
  HAKKIMIZDA: '/hakkimizda',
  SSS: '/sss',
  ILETISIM: '/iletisim',
  SIPARIS_TAKIP: '/siparis-takip',
  GIYIM: '/giyim',
} as const;

export function text(value: string): LegalInline {
  return { type: 'text', value };
}

export function strong(value: string): LegalInline {
  return { type: 'strong', value };
}

export function placeholder(label: string): LegalInline {
  return { type: 'placeholder', label };
}

/**
 * `link.href` yalnız site içi göreli yol (/...) veya mailto:/tel: olabilir.
 */
export function isSafeLegalHref(href: string): boolean {
  const trimmed = href.trim();
  if (!trimmed || trimmed.includes('\\')) {
    return false;
  }
  if (trimmed.startsWith('/')) {
    return (
      !trimmed.startsWith('//') &&
      !trimmed.startsWith('/\\') &&
      !/[\s<>"'\\]/.test(trimmed)
    );
  }
  if (/^mailto:[^\s<>"'\\]+$/i.test(trimmed)) {
    return true;
  }
  if (/^tel:[+\d]+$/i.test(trimmed)) {
    return true;
  }
  return false;
}

export function legalLink(label: string, href: string): LegalInline {
  const trimmedHref = href.trim();
  if (!isSafeLegalHref(trimmedHref)) {
    return text(label);
  }
  return { type: 'link', label, href: trimmedHref };
}

export function fieldOrPlaceholder(
  value: string | undefined | null,
  placeholderLabel: string,
): LegalInline {
  const cleaned = value?.trim();
  return cleaned ? text(cleaned) : placeholder(placeholderLabel);
}

export function emailOrPlaceholder(
  email: string | undefined | null,
  placeholderLabel = 'E-posta',
): LegalInline {
  const cleaned = email?.trim();
  if (!cleaned) {
    return placeholder(placeholderLabel);
  }
  return legalLink(cleaned, `mailto:${cleaned}`);
}

export function phoneOrPlaceholder(
  phone: string | undefined | null,
  placeholderLabel = 'Telefon',
): LegalInline {
  const cleaned = phone?.trim();
  if (!cleaned) {
    return placeholder(placeholderLabel);
  }
  const telDigits = cleaned.replace(/[^\d+]/g, '');
  if (telDigits) {
    return legalLink(cleaned, `tel:${telDigits}`);
  }
  return text(cleaned);
}

export function fullAddressOrPlaceholder(
  company: Pick<
    CompanyInfoFields,
    'address' | 'district' | 'city' | 'postalCode'
  >,
): LegalInline {
  const parts = [
    company.address?.trim(),
    company.district?.trim(),
    company.city?.trim(),
    company.postalCode?.trim(),
  ].filter((part): part is string => Boolean(part && part.length > 0));

  return parts.length > 0 ? text(parts.join(', ')) : placeholder('Açık Adres');
}

export function returnAddressOrPlaceholder(
  company: CompanyInfoFields,
): LegalInline {
  const explicit = company.returnAddress?.trim();
  if (explicit) {
    return text(explicit);
  }
  return fullAddressOrPlaceholder(company);
}

export function cargoCompanyOrPlaceholder(
  company: Pick<CompanyInfoFields, 'cargoCompany'>,
): LegalInline {
  return fieldOrPlaceholder(company.cargoCompany, 'Anlaşmalı kargo firması');
}

export function returnShippingPolicyOrPlaceholder(
  company: Pick<CompanyInfoFields, 'returnShippingPolicy'>,
): LegalInline {
  return fieldOrPlaceholder(company.returnShippingPolicy, 'İade kargo koşulu');
}

/**
 * İade kargo masrafı ve anlaşmalı kargo firması ifadesi (tek kaynak).
 * İade ve Değişim, Ön Bilgilendirme Formu ve Mesafeli Satış Sözleşmesinde aynı cümle üretilir.
 */
export function buildReturnShippingInlines(
  company: Pick<CompanyInfoFields, 'cargoCompany' | 'returnShippingPolicy'>,
): LegalInline[] {
  const policyTrimmed = company.returnShippingPolicy?.trim() ?? '';
  const needsTrailingDot = !policyTrimmed || !/[.!?]$/.test(policyTrimmed);

  const inlines: LegalInline[] = [
    text('Anlaşmalı kargo firması: '),
    cargoCompanyOrPlaceholder(company),
    text('. İade kargo masrafı: '),
    returnShippingPolicyOrPlaceholder(company),
  ];

  if (needsTrailingDot) {
    inlines.push(text('.'));
  }

  return inlines;
}

export function formatDateTimeTr(isoDate?: string): LegalInline {
  if (!isoDate) {
    return placeholder('Onay Tarihi');
  }
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) {
    return text(isoDate);
  }
  return text(
    parsed.toLocaleString('tr-TR', {
      timeZone: DEFAULT_BUSINESS_TIMEZONE,
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }),
  );
}

export function formatPaymentMethodInline(method?: string): LegalInline {
  switch (method) {
    case 'CREDIT_CARD':
      return text('Kredi / Banka Kartı (iyzico Güvenli Ödeme)');
    case 'CASH':
      return text('Kapıda Ödeme');
    case 'BANK_TRANSFER':
      return text('Havale / EFT');
    default: {
      const cleaned = method?.trim();
      return cleaned ? text(cleaned) : placeholder('Ödeme Yöntemi');
    }
  }
}

export function buildSellerRows(
  company: CompanyInfoFields,
): Array<{ label: string; value: LegalInline[] }> {
  const rows: Array<{ label: string; value: LegalInline[] }> = [
    {
      label: 'Ticari Unvan',
      value: [fieldOrPlaceholder(company.legalName, 'Unvan')],
    },
    {
      label: 'Marka / İşletme Adı',
      value: [fieldOrPlaceholder(company.tradeName, 'Marka Adı')],
    },
    {
      label: 'MERSİS Numarası',
      value: [fieldOrPlaceholder(company.mersisNo, 'MERSİS No')],
    },
    {
      label: 'Vergi Dairesi / Vergi No',
      value: [
        fieldOrPlaceholder(company.taxOffice, 'Vergi Dairesi'),
        text(' / '),
        fieldOrPlaceholder(company.taxNumber, 'Vergi No'),
      ],
    },
    {
      label: 'Ticaret Sicil No',
      value: [fieldOrPlaceholder(company.tradeRegistryNo, 'Ticaret Sicil No')],
    },
    {
      label: 'Merkez Adresi',
      value: [fullAddressOrPlaceholder(company)],
    },
    {
      label: 'Telefon',
      value: [phoneOrPlaceholder(company.phone)],
    },
    {
      label: 'E-posta',
      value: [emailOrPlaceholder(company.email)],
    },
  ];

  // KEP boşsa KEP satırı gösterilmez (yer tutucu yok)
  if (company.kepAddress?.trim()) {
    rows.push({
      label: 'KEP Adresi',
      value: [text(company.kepAddress.trim())],
    });
  }

  rows.push({
    label: 'İnternet Sitesi',
    value: [fieldOrPlaceholder(company.websiteUrl, 'İnternet Sitesi')],
  });

  if (company.returnAddress?.trim()) {
    rows.push({
      label: 'İade Adresi',
      value: [text(company.returnAddress.trim())],
    });
  }

  return rows;
}

export function buildBuyerRows(
  order?: LegalContractOrderContext,
): Array<{ label: string; value: LegalInline[] }> {
  if (!order) {
    return [
      {
        label: 'Adı Soyadı / Unvanı',
        value: [placeholder('Alıcı Adı Soyadı')],
      },
      { label: 'Teslimat Adresi', value: [placeholder('Teslimat Adresi')] },
      { label: 'Fatura Adresi', value: [placeholder('Fatura Adresi')] },
      { label: 'Telefon', value: [placeholder('Alıcı Telefon')] },
      { label: 'E-posta', value: [placeholder('Alıcı E-posta')] },
    ];
  }

  const billingValue =
    order.buyer.billingAddress?.trim() || order.buyer.address?.trim();

  return [
    {
      label: 'Adı Soyadı / Unvanı',
      value: [fieldOrPlaceholder(order.buyer.fullName, 'Alıcı Adı Soyadı')],
    },
    {
      label: 'Teslimat Adresi',
      value: [fieldOrPlaceholder(order.buyer.address, 'Teslimat Adresi')],
    },
    {
      label: 'Fatura Adresi',
      value: [fieldOrPlaceholder(billingValue, 'Fatura Adresi')],
    },
    {
      label: 'Telefon',
      value: [fieldOrPlaceholder(order.buyer.phone, 'Alıcı Telefon')],
    },
    {
      label: 'E-posta',
      value: [fieldOrPlaceholder(order.buyer.email, 'Alıcı E-posta')],
    },
  ];
}

export function buildOrderItemsTableBlock(
  order?: LegalContractOrderContext,
): Extract<LegalBlock, { type: 'itemsTable' }> {
  const columns = [
    'Ürün Adı',
    'Varyant',
    'Adet',
    'Birim Fiyat (KDV Dahil)',
    'Satır Toplamı',
  ];

  if (!order || order.items.length === 0) {
    return {
      type: 'itemsTable',
      columns,
      rows: [
        [
          'Sipariş edilen ürünler ödeme adımında sepetinizdeki güncel verilerle doldurulur',
          '-',
          '-',
          '-',
          '-',
        ],
      ],
      footer: [
        {
          label: 'Vergiler Dahil Genel Toplam',
          value: 'Ödeme adımında hesaplanır',
        },
      ],
    };
  }

  const footer: Array<{ label: string; value: string }> = [
    {
      label: 'Ürünler Ara Toplamı (KDV Dahil)',
      value: formatMoneyTr(order.subtotal),
    },
  ];

  if (order.discountAmount > 0) {
    footer.push({
      label: 'Uygulanan İndirim',
      value: `-${formatMoneyTr(order.discountAmount)}`,
    });
  }

  footer.push({
    label: 'Kargo Ücreti',
    value:
      order.shippingCost === 0 ? 'Ücretsiz' : formatMoneyTr(order.shippingCost),
  });

  if (typeof order.taxAmount === 'number' && order.taxAmount > 0) {
    footer.push({
      label: 'Fiyata Dahil KDV Tutarı',
      value: formatMoneyTr(order.taxAmount),
    });
  }

  footer.push({
    label: 'Vergiler Dahil Genel Toplam',
    value: formatMoneyTr(order.totalAmount),
  });

  return {
    type: 'itemsTable',
    columns,
    rows: order.items.map((item) => [
      item.name,
      item.variant?.trim() || 'Standart',
      String(item.quantity),
      formatMoneyTr(item.unitPrice),
      formatMoneyTr(item.total),
    ]),
    footer,
  };
}

export function buildOrderSummaryRows(
  order?: LegalContractOrderContext,
): Array<{ label: string; value: LegalInline[] }> {
  if (!order) {
    return [
      {
        label: 'Ürünler Ara Toplamı (KDV Dahil)',
        value: [placeholder('Ara Toplam')],
      },
      {
        label: 'İndirim Tutarı',
        value: [placeholder('Varsa İndirim Tutarı')],
      },
      { label: 'Kargo Ücreti', value: [placeholder('Kargo Bedeli')] },
      {
        label: 'Vergiler Dahil Genel Toplam',
        value: [placeholder('Ödenecek Toplam Tutar')],
      },
      { label: 'Ödeme Şekli', value: [placeholder('Ödeme Yöntemi')] },
      {
        label: 'Tahmini Teslimat Süresi',
        value: [text(DEFAULT_DELIVERY_ESTIMATE)],
      },
    ];
  }

  const rows: Array<{ label: string; value: LegalInline[] }> = [
    ...(order.orderNumber
      ? [
          {
            label: 'Sipariş Numarası',
            value: [strong(`#${order.orderNumber}`)],
          },
        ]
      : []),
    {
      label: 'Ürünler Ara Toplamı (KDV Dahil)',
      value: [text(formatMoneyTr(order.subtotal))],
    },
  ];

  if (order.discountAmount > 0) {
    rows.push({
      label: 'Uygulanan İndirim',
      value: [text(`-${formatMoneyTr(order.discountAmount)}`)],
    });
  }

  rows.push({
    label: 'Kargo Ücreti',
    value: [
      text(
        order.shippingCost === 0
          ? 'Ücretsiz'
          : formatMoneyTr(order.shippingCost),
      ),
    ],
  });

  if (typeof order.taxAmount === 'number' && order.taxAmount > 0) {
    rows.push({
      label: 'Fiyata Dahil KDV Tutarı',
      value: [text(formatMoneyTr(order.taxAmount))],
    });
  }

  const paymentInline = formatPaymentMethodInline(order.paymentMethod);
  const paymentValue: LegalInline[] =
    order.installment && order.installment > 1 && paymentInline.type === 'text'
      ? [text(`${paymentInline.value} (${order.installment} Taksit)`)]
      : [paymentInline];

  rows.push(
    {
      label: 'Vergiler Dahil Genel Toplam',
      value: [strong(formatMoneyTr(order.totalAmount))],
    },
    {
      label: 'Ödeme Yöntemi',
      value: paymentValue,
    },
    {
      label: 'Tahmini Teslimat Süresi',
      value: [
        text(order.deliveryEstimate?.trim() || DEFAULT_DELIVERY_ESTIMATE),
      ],
    },
  );

  return rows;
}
