import { INestApplication, Logger, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import PDFDocument from 'pdfkit';
import request from 'supertest';
import { PaymentMethod } from '@prisma/client';
import {
  DEFAULT_DELIVERY_ESTIMATE,
  LEGAL_CONTRACTS_VERSION,
} from '../../common/constants/legal.constants';
import {
  PDF_FONT_BOLD,
  PDF_FONT_REGULAR,
  measurePdfTableRowHeight,
  registerTurkishPdfFonts,
} from '../../common/utils';
import { OptionalCustomerJwtAuthGuard } from '../../common/guards';
import {
  type CompanyInfo,
  CompanyInfoService,
  DEFAULT_COMPANY_INFO_FIELDS,
  STORE_LEGAL_INFO_INCOMPLETE_CODE,
  STORE_LEGAL_INFO_INCOMPLETE_MESSAGE,
  buildCompanyInfo,
} from '../settings/company-info.service';
import { ShippingSettingsService } from '../settings/shipping-settings.service';
import { StorefrontService } from '../storefront/storefront.service';
import { LegalController } from './legal.controller';
import { LegalDocumentBuilderService } from './legal-document-builder.service';
import { LegalPdfService, legalInlinesToPlainText } from './legal-pdf.service';
import { LegalService } from './legal.service';
import {
  WITHDRAWAL_USE_LIABILITY_TEXT,
  isSafeLegalHref,
} from './legal.formatters';
import {
  LEGAL_SLUGS,
  type LegalBlock,
  type LegalDocument,
  type LegalInline,
  isLegalSlug,
} from './legal.types';

function collectAllInlines(doc: LegalDocument): LegalInline[] {
  const result: LegalInline[] = [];
  for (const section of doc.sections) {
    for (const block of section.blocks) {
      collectBlockInlines(block, result);
    }
  }
  return result;
}

function collectBlockInlines(block: LegalBlock, out: LegalInline[]): void {
  switch (block.type) {
    case 'paragraph':
    case 'note':
      out.push(...block.content);
      break;
    case 'list':
      for (const item of block.items) {
        out.push(...item);
      }
      break;
    case 'table':
      for (const row of block.rows) {
        out.push(...row.value);
      }
      break;
    case 'faq':
      for (const item of block.items) {
        out.push(...item.answer);
      }
      break;
    case 'itemsTable':
      break;
  }
}

function documentToPlainText(doc: LegalDocument): string {
  const parts: string[] = [doc.eyebrow ?? '', doc.title, doc.description ?? ''];
  for (const section of doc.sections) {
    parts.push(section.title);
    for (const block of section.blocks) {
      switch (block.type) {
        case 'paragraph':
        case 'note':
          parts.push(legalInlinesToPlainText(block.content));
          break;
        case 'list':
          block.items.forEach((item) =>
            parts.push(legalInlinesToPlainText(item)),
          );
          break;
        case 'table':
          if (block.caption) parts.push(block.caption);
          block.rows.forEach((row) =>
            parts.push(`${row.label}: ${legalInlinesToPlainText(row.value)}`),
          );
          break;
        case 'itemsTable':
          parts.push(block.columns.join(' | '));
          block.rows.forEach((r) => parts.push(r.join(' | ')));
          block.footer.forEach((f) => parts.push(`${f.label}: ${f.value}`));
          break;
        case 'faq':
          block.items.forEach((item) =>
            parts.push(
              `${item.question} ${legalInlinesToPlainText(item.answer)}`,
            ),
          );
          break;
      }
    }
  }
  return parts.join('\n');
}

describe('Legal Module (builders, content rules, PDF service, controller)', () => {
  const fullCompany: CompanyInfo = buildCompanyInfo({
    legalName: 'Peyker Moda Tekstil Ltd. Şti.',
    tradeName: 'Peyker Moda',
    mersisNo: '0123456789012345',
    taxOffice: 'Kadıköy Vergi Dairesi',
    taxNumber: '1234567890',
    tradeRegistryNo: '123456-5',
    address: 'Bağdat Cad. No:123',
    city: 'İstanbul',
    district: 'Kadıköy',
    postalCode: '34710',
    phone: '+90 216 555 00 00',
    email: 'info@peykermoda.com',
    kepAddress: 'peykermoda@hs01.kep.tr',
    returnAddress: 'Depo Cad. No:5, Kadıköy/İstanbul',
    customerServiceHours: 'Hafta içi 09:00–18:00',
    websiteUrl: 'https://peykermoda.com',
    cargoCompany: 'Yurtiçi Kargo',
    returnShippingPolicy:
      'Cayma hakkı kapsamındaki iadelerde anlaşmalı kargo firmamız ile gönderim ücretsizdir.',
  });

  const emptyCompany: CompanyInfo = buildCompanyInfo({
    ...DEFAULT_COMPANY_INFO_FIELDS,
  });

  const shippingSummary = {
    shippingCost: 49.9,
    freeShippingThreshold: 1000,
  };

  describe('LegalDocumentBuilderService — all 10 slugs & QA O2 content rules', () => {
    const builder = new LegalDocumentBuilderService();

    it.each(LEGAL_SLUGS)(
      'builds valid LegalDocument with safe links and no HTML for slug=%s',
      (slug) => {
        const doc = builder.buildBySlug(slug, fullCompany, shippingSummary);

        expect(doc.slug).toBe(slug);
        expect(doc.title.length).toBeGreaterThan(0);
        expect(doc.version).toBe(LEGAL_CONTRACTS_VERSION);
        expect(doc.sections.length).toBeGreaterThan(0);
        expect(doc.related.every((rel) => isLegalSlug(rel))).toBe(true);

        const inlines = collectAllInlines(doc);
        for (const inline of inlines) {
          if (inline.type === 'link') {
            expect(isSafeLegalHref(inline.href)).toBe(true);
          }
          if (inline.type === 'text' || inline.type === 'strong') {
            expect(inline.value).not.toMatch(/<\/?[a-z][\s\S]*>/i);
          }
        }
      },
    );

    it('uses identical QA O2 withdrawal wording without unused/unopened-tag requirement across all 4 documents', () => {
      const targetSlugs = [
        'mesafeli-satis-sozlesmesi',
        'on-bilgilendirme-formu',
        'iade-ve-degisim',
        'sss',
      ] as const;

      for (const slug of targetSlugs) {
        const doc = builder.buildBySlug(slug, fullCompany, shippingSummary);
        const plain = documentToPlainText(doc);

        expect(plain).toContain(WITHDRAWAL_USE_LIABILITY_TEXT);
        expect(plain.toLowerCase()).not.toContain('kullanılmamış');
        expect(plain.toLowerCase()).not.toContain('etiketleri sökülmemiş');
      }
    });

    it('uses cargoCompany and returnShippingPolicy consistently across return, pre-info, and distance sales (placeholders when empty)', () => {
      const targetSlugs = [
        'iade-ve-degisim',
        'on-bilgilendirme-formu',
        'mesafeli-satis-sozlesmesi',
      ] as const;

      for (const slug of targetSlugs) {
        const filledDoc = builder.buildBySlug(
          slug,
          fullCompany,
          shippingSummary,
        );
        const filledPlain = documentToPlainText(filledDoc);
        expect(filledPlain).toContain('Yurtiçi Kargo');
        expect(filledPlain).toContain(fullCompany.returnShippingPolicy);

        const emptyDoc = builder.buildBySlug(
          slug,
          emptyCompany,
          shippingSummary,
        );
        const placeholders = collectAllInlines(emptyDoc)
          .filter(
            (i): i is Extract<LegalInline, { type: 'placeholder' }> =>
              i.type === 'placeholder',
          )
          .map((i) => i.label);

        expect(placeholders).toContain('Anlaşmalı kargo firması');
        expect(placeholders).toContain('İade kargo koşulu');
      }
    });

    it('omits KEP sentences and placeholders completely when kepAddress is empty', () => {
      const companyWithoutKep: CompanyInfo = {
        ...fullCompany,
        kepAddress: '',
      };

      for (const slug of [
        'mesafeli-satis-sozlesmesi',
        'on-bilgilendirme-formu',
        'kvkk-aydinlatma-metni',
      ] as const) {
        const doc = builder.buildBySlug(
          slug,
          companyWithoutKep,
          shippingSummary,
        );
        const plain = documentToPlainText(doc);
        expect(plain).not.toContain('KEP');

        const placeholders = collectAllInlines(doc).filter(
          (i) => i.type === 'placeholder' && i.label.includes('KEP'),
        );
        expect(placeholders).toHaveLength(0);
      }
    });

    it('accurately states Google sign-in script loads when login/register pages open in cookie policy', () => {
      const doc = builder.buildBySlug(
        'cerez-politikasi',
        fullCompany,
        shippingSummary,
      );
      const plain = documentToPlainText(doc);
      expect(plain).toContain('Giriş veya kayıt sayfaları açıldığında');
      expect(plain).not.toContain('Google ile devam etmeyi tercih ettiğinizde');
    });

    it('discloses EU-based Brevo transactional e-mail transfer under KVKK md. 9 in KVKK notice', () => {
      const doc = builder.buildBySlug(
        'kvkk-aydinlatma-metni',
        fullCompany,
        shippingSummary,
      );
      const transferSection = doc.sections.find(
        (s) => s.id === 'veri-aktarimi',
      );
      expect(transferSection).toBeDefined();
      const plain = documentToPlainText({
        ...doc,
        sections: transferSection ? [transferSection] : [],
      });
      expect(plain).toContain('Brevo');
      expect(plain).toContain('Avrupa Birliği');
      expect(plain).toContain("KVKK'nın 9. maddesi");
      expect(plain).toContain('yurt dışına aktarılmaktadır');
    });

    it('uses DEFAULT_DELIVERY_ESTIMATE and dynamic shipping settings in shipping policy and FAQ', () => {
      const shippingDoc = builder.buildBySlug(
        'teslimat-ve-kargo',
        fullCompany,
        shippingSummary,
      );
      const faqDoc = builder.buildBySlug('sss', fullCompany, shippingSummary);

      const shippingPlain = documentToPlainText(shippingDoc);
      const faqPlain = documentToPlainText(faqDoc);

      expect(shippingPlain).toContain(DEFAULT_DELIVERY_ESTIMATE);
      expect(shippingPlain).toContain('49,90');
      expect(shippingPlain).toContain('1.000,00');

      expect(faqPlain).toContain(DEFAULT_DELIVERY_ESTIMATE);
      expect(faqPlain).toContain('49,90');
      expect(faqPlain).toContain('1.000,00');
      expect(
        faqDoc.sections.every((s) => s.blocks.every((b) => b.type === 'faq')),
      ).toBe(true);
    });
  });

  describe('LegalPdfService', () => {
    const builder = new LegalDocumentBuilderService();
    const pdfService = new LegalPdfService();

    it('renders non-empty valid PDF buffers for both frozen contract documents containing title and order number', async () => {
      const snapshot = builder.buildFrozenOrderContractSnapshot({
        version: LEGAL_CONTRACTS_VERSION,
        acceptedAt: '2026-12-06T15:30:00.000Z',
        orderNumber: 'PM-20261206-99999',
        companyInfo: fullCompany,
        shippingAddress: {
          fullName: 'Şeyma Çağlar',
          phone: '05321234567',
          email: 'seyma@example.com',
          address: 'Güneş Sok. No:8',
          district: 'Üsküdar',
          city: 'İstanbul',
          postalCode: '34672',
        },
        items: [
          {
            product: { name: 'İpek Şifon Elbise' },
            variant: { color: 'Zümrüt Yeşili', size: 'M' },
            quantity: 2,
            unitPrice: 750,
            total: 1500,
          },
        ],
        subtotal: 1500,
        discountAmount: 100,
        shippingCost: 0,
        totalAmount: 1400,
        taxAmount: 233.33,
        paymentMethod: PaymentMethod.CREDIT_CARD,
      });

      const preInfoPlain = documentToPlainText(
        snapshot.documents.preInformation,
      );
      const distancePlain = documentToPlainText(
        snapshot.documents.distanceSales,
      );
      expect(preInfoPlain).toContain('Ön Bilgilendirme Formu');
      expect(preInfoPlain).toContain('#PM-20261206-99999');
      expect(distancePlain).toContain('Mesafeli Satış Sözleşmesi');
      expect(distancePlain).toContain('#PM-20261206-99999');

      const [preInfoPdf, distancePdf] = await Promise.all([
        pdfService.render(snapshot.documents.preInformation),
        pdfService.render(snapshot.documents.distanceSales),
      ]);

      expect(Buffer.isBuffer(preInfoPdf)).toBe(true);
      expect(preInfoPdf.length).toBeGreaterThan(1000);
      expect(preInfoPdf.subarray(0, 5).toString('ascii')).toBe('%PDF-');

      expect(Buffer.isBuffer(distancePdf)).toBe(true);
      expect(distancePdf.length).toBeGreaterThan(1000);
      expect(distancePdf.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    });

    it('measurePdfTableRowHeight grows dynamically above single-line height for wrapping headers and long product names', () => {
      const doc = new PDFDocument({ size: 'A4', margin: 48 });
      registerTurkishPdfFonts(doc);

      const singleLineHeader = measurePdfTableRowHeight(
        doc,
        [{ text: 'Adet', width: 82 }],
        {
          font: PDF_FONT_BOLD,
          fontSize: 8.5,
          lineGap: 1.5,
          verticalPadding: 12,
        },
      );
      const wrappedHeader = measurePdfTableRowHeight(
        doc,
        [
          { text: 'Ürün Adı', width: 167 },
          { text: 'Varyant', width: 87 },
          { text: 'Adet', width: 37 },
          { text: 'Birim Fiyat (KDV Dahil)', width: 82 },
          { text: 'Satır Toplamı', width: 86.28 },
        ],
        {
          font: PDF_FONT_BOLD,
          fontSize: 8.5,
          lineGap: 1.5,
          verticalPadding: 12,
          minHeight: 22,
        },
      );

      expect(wrappedHeader.maxTextHeight).toBeGreaterThan(
        singleLineHeader.maxTextHeight,
      );
      expect(wrappedHeader.rowHeight).toBeGreaterThan(
        singleLineHeader.rowHeight,
      );
      expect(wrappedHeader.rowHeight).toBeGreaterThan(22);

      const singleLineRow = measurePdfTableRowHeight(
        doc,
        [{ text: 'Elbise', width: 167 }],
        {
          font: PDF_FONT_REGULAR,
          fontSize: 8.5,
          lineGap: 1.5,
          verticalPadding: 10,
        },
      );
      const longProductRow = measurePdfTableRowHeight(
        doc,
        [
          {
            text: 'Özel Tasarım Saf İpek Şifon Kuşaklı Midi Boy Akşam Elbisesi Sınırlı Koleksiyon',
            width: 167,
          },
          { text: 'Zümrüt Yeşili / M', width: 87 },
          { text: '2', width: 37 },
          { text: '1.750,00 TL', width: 82 },
          { text: '3.500,00 TL', width: 86.28 },
        ],
        {
          font: PDF_FONT_REGULAR,
          fontSize: 8.5,
          lineGap: 1.5,
          verticalPadding: 10,
          minHeight: 24,
        },
      );

      expect(longProductRow.rowHeight).toBeGreaterThan(singleLineRow.rowHeight);
      doc.end();
    });

    it('renders PDFs cleanly with long headers and many long product names across page breaks', async () => {
      const longItems = Array.from({ length: 18 }, (_, i) => ({
        product: {
          name: `Özel Tasarım Uzun İsimli Saf İpek Şifon Kuşaklı Akşam Elbisesi Seri #${i + 1} (El İşçiliği Detaylı)`,
        },
        variant: { color: 'Zümrüt Yeşili / Gold Detay', size: 'XL' },
        quantity: 1,
        unitPrice: 1499.9,
        total: 1499.9,
      }));

      const snapshot = builder.buildFrozenOrderContractSnapshot({
        version: LEGAL_CONTRACTS_VERSION,
        acceptedAt: '2026-12-06T15:30:00.000Z',
        orderNumber: 'PM-20261206-LONG',
        companyInfo: fullCompany,
        shippingAddress: {
          fullName: 'Şeyma Çağlar',
          phone: '05321234567',
          email: 'seyma@example.com',
          address: 'Güneş Sok. No:8',
          district: 'Üsküdar',
          city: 'İstanbul',
        },
        items: longItems,
        subtotal: 26998.2,
        discountAmount: 0,
        shippingCost: 0,
        totalAmount: 26998.2,
        taxAmount: 4499.7,
        paymentMethod: PaymentMethod.CREDIT_CARD,
      });

      const pdfBuffer = await pdfService.render(
        snapshot.documents.preInformation,
      );
      expect(Buffer.isBuffer(pdfBuffer)).toBe(true);
      expect(pdfBuffer.length).toBeGreaterThan(2000);
      expect(pdfBuffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    });
  });

  describe('isSafeLegalHref', () => {
    it('accepts safe internal paths, mailto, and tel links', () => {
      expect(isSafeLegalHref('/mesafeli-satis-sozlesmesi')).toBe(true);
      expect(isSafeLegalHref('/iade-ve-degisim?ref=1#bolum')).toBe(true);
      expect(isSafeLegalHref('mailto:info@peykermoda.com')).toBe(true);
      expect(isSafeLegalHref('tel:+902165550000')).toBe(true);
    });

    it('rejects backslash, /\\ protocol-relative tricks, // and unsafe schemes', () => {
      expect(isSafeLegalHref('/\\evil.example')).toBe(false);
      expect(isSafeLegalHref('\\evil.example')).toBe(false);
      expect(isSafeLegalHref('/mesafeli\\satis')).toBe(false);
      expect(isSafeLegalHref('mailto:test\\user@example.com')).toBe(false);
      expect(isSafeLegalHref('//evil.example')).toBe(false);
      expect(isSafeLegalHref('https://evil.example')).toBe(false);
      expect(isSafeLegalHref('javascript:alert(1)')).toBe(false);
      expect(isSafeLegalHref('')).toBe(false);
    });
  });

  describe('LegalController HTTP endpoints', () => {
    let app: INestApplication;
    const mockCompanyInfoService = {
      getCompanyInfo: jest.fn(),
    };
    const mockShippingSettingsService = {
      getSettings: jest.fn(),
    };
    const mockStorefrontService = {
      calculateCheckoutPricing: jest.fn(),
    };

    beforeEach(async () => {
      const moduleRef = await Test.createTestingModule({
        controllers: [LegalController],
        providers: [
          LegalService,
          LegalDocumentBuilderService,
          { provide: CompanyInfoService, useValue: mockCompanyInfoService },
          {
            provide: ShippingSettingsService,
            useValue: mockShippingSettingsService,
          },
          { provide: StorefrontService, useValue: mockStorefrontService },
        ],
      })
        .overrideGuard(OptionalCustomerJwtAuthGuard)
        .useValue({ canActivate: () => true })
        .compile();

      app = moduleRef.createNestApplication();
      app.useGlobalPipes(
        new ValidationPipe({
          whitelist: true,
          forbidNonWhitelisted: true,
          transform: true,
          transformOptions: { enableImplicitConversion: true },
        }),
      );
      await app.init();

      jest.clearAllMocks();
      mockCompanyInfoService.getCompanyInfo.mockResolvedValue(fullCompany);
      mockShippingSettingsService.getSettings.mockResolvedValue({
        standardCost: 39.9,
        freeThreshold: 750,
        taxRate: 20,
      });
      mockStorefrontService.calculateCheckoutPricing.mockResolvedValue({
        cart: {
          items: [
            {
              variantId: '550e8400-e29b-41d4-a716-446655440000',
              product: { id: 'p1', name: 'İpek Elbise' },
              variant: { color: 'Siyah', size: 'S' },
              quantity: 1,
              unitPrice: 800,
              total: 800,
            },
          ],
          subtotal: 800,
          discount: 0,
          coupon: null,
          couponError: null,
          shippingCost: 0,
          total: 800,
          freeShippingThreshold: 750,
          remainingForFreeShipping: 0,
        },
        shippingSettings: {
          standardCost: 39.9,
          freeThreshold: 750,
          taxRate: 20,
        },
        vatAllocation: {
          taxRate: 20,
          orderTaxCents: 13333,
          lines: [{ taxRate: 20, taxAmount: 133.33 }],
        },
        shippingTaxRate: 20,
        shippingTaxAmount: 0,
        totalOrderTaxAmount: 133.33,
      });
    });

    afterEach(async () => {
      await app.close();
    });

    it('GET /store/legal/:slug returns LegalDocument with Cache-Control header and 404 on unknown slug', async () => {
      const res = await request(app.getHttpServer())
        .get('/store/legal/mesafeli-satis-sozlesmesi')
        .expect(200);

      expect(res.headers['cache-control']).toBe('public, max-age=300');
      expect(res.body.slug).toBe('mesafeli-satis-sozlesmesi');
      expect(res.body.version).toBe(LEGAL_CONTRACTS_VERSION);
      expect(Array.isArray(res.body.sections)).toBe(true);

      await request(app.getHttpServer())
        .get('/store/legal/olmayan-belge')
        .expect(404);
    });

    it('POST /store/legal/checkout-preview computes totals server-side and rejects invalid/non-whitelisted payloads', async () => {
      const res = await request(app.getHttpServer())
        .post('/store/legal/checkout-preview')
        .send({
          items: [
            {
              variantId: '550e8400-e29b-41d4-a716-446655440000',
              quantity: 1,
            },
          ],
          shippingAddress: {
            fullName: 'Ayşe Yılmaz',
            phone: '05321234567',
            email: 'ayse@example.com',
            address: 'Moda Cad. No:1',
            district: 'Kadıköy',
            city: 'İstanbul',
          },
          paymentMethod: PaymentMethod.CREDIT_CARD,
        })
        .expect(200);

      expect(res.body.version).toBe(LEGAL_CONTRACTS_VERSION);
      expect(res.body.documents.preInformation.slug).toBe(
        'on-bilgilendirme-formu',
      );
      expect(res.body.documents.distanceSales.slug).toBe(
        'mesafeli-satis-sozlesmesi',
      );
      expect(
        mockStorefrontService.calculateCheckoutPricing,
      ).toHaveBeenCalledTimes(1);
      expect(
        mockStorefrontService.calculateCheckoutPricing,
      ).toHaveBeenCalledWith(
        expect.objectContaining({
          strictAvailability: true,
        }),
      );

      // Quantity > MAX_CART_LINE_QUANTITY (20) rejected with 400
      await request(app.getHttpServer())
        .post('/store/legal/checkout-preview')
        .send({
          items: [
            {
              variantId: '550e8400-e29b-41d4-a716-446655440000',
              quantity: 21,
            },
          ],
        })
        .expect(400);

      // Client cannot inject totalAmount or legalConsent
      await request(app.getHttpServer())
        .post('/store/legal/checkout-preview')
        .send({
          items: [
            {
              variantId: '550e8400-e29b-41d4-a716-446655440000',
              quantity: 1,
            },
          ],
          totalAmount: 1,
        })
        .expect(400);

      // Empty items rejected
      await request(app.getHttpServer())
        .post('/store/legal/checkout-preview')
        .send({ items: [] })
        .expect(400);
    });

    it('POST /store/legal/checkout-preview returns 503 STORE_LEGAL_INFO_INCOMPLETE without internal details when company info is incomplete', async () => {
      const errorSpy = jest
        .spyOn(Logger.prototype, 'error')
        .mockImplementation(() => undefined);

      try {
        mockCompanyInfoService.getCompanyInfo.mockResolvedValue(emptyCompany);

        const res = await request(app.getHttpServer())
          .post('/store/legal/checkout-preview')
          .send({
            items: [
              {
                variantId: '550e8400-e29b-41d4-a716-446655440000',
                quantity: 1,
              },
            ],
            paymentMethod: PaymentMethod.CASH,
          })
          .expect(503);

        expect(res.body).toEqual({
          code: STORE_LEGAL_INFO_INCOMPLETE_CODE,
          message: STORE_LEGAL_INFO_INCOMPLETE_MESSAGE,
        });
        expect(JSON.stringify(res.body)).not.toContain('missingFields');
        expect(JSON.stringify(res.body)).not.toContain('cargoCompany');
        expect(
          mockStorefrontService.calculateCheckoutPricing,
        ).not.toHaveBeenCalled();
        expect(errorSpy).toHaveBeenCalledTimes(1);
        expect(errorSpy.mock.calls[0][0]).toContain('cargoCompany');
        expect(errorSpy.mock.calls[0][0]).toContain('returnShippingPolicy');
      } finally {
        errorSpy.mockRestore();
      }
    });
  });
});
