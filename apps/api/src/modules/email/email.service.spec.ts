import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LegalDocumentBuilderService } from '../legal/legal-document-builder.service';
import { LegalPdfService } from '../legal/legal-pdf.service';
import { CompanyInfoService } from '../settings/company-info.service';
import { EmailService } from './email.service';

describe('EmailService - sendOrderConfirmation legal link & company info', () => {
  let configService: { get: jest.Mock };
  let companyInfoService: { getCompanyInfo: jest.Mock };
  let legalPdfService: LegalPdfService;
  let service: EmailService;
  let sendEmailSpy: jest.SpyInstance;

  beforeEach(() => {
    configService = {
      get: jest.fn((key: string) => {
        if (key === 'app.storefrontUrl') return 'https://peykermoda.com/';
        return undefined;
      }),
    };
    companyInfoService = {
      getCompanyInfo: jest.fn().mockResolvedValue({
        legalName: 'Peyker Moda Tekstil Ltd. Şti.',
        tradeName: 'Peyker Moda',
        address: 'Bağdat Cad. No:123',
        district: 'Kadıköy',
        city: 'İstanbul',
        postalCode: '34710',
        phone: '+90 216 555 00 00',
        email: 'destek@peykermoda.com',
      }),
    };
    legalPdfService = new LegalPdfService();

    service = new EmailService(
      configService as unknown as ConfigService,
      companyInfoService as unknown as CompanyInfoService,
      legalPdfService,
    );
    sendEmailSpy = jest.spyOn(service, 'sendEmail').mockResolvedValue(true);
  });

  afterEach(() => {
    sendEmailSpy.mockRestore();
  });

  it('includes distance sales contract link using STOREFRONT_URL and company info footer', async () => {
    await service.sendOrderConfirmation('musteri@example.com', {
      orderId: 'ord-123',
      orderNumber: 'PM-2026-001',
      customerName: 'Ayşe Yılmaz',
      items: [{ name: 'İpek Elbise', quantity: 1, price: 1200 }],
      totalAmount: 1200,
      shippingAddress: 'İstiklal Cd. No:5, Beyoğlu/İstanbul',
    });

    expect(companyInfoService.getCompanyInfo).toHaveBeenCalledTimes(1);
    expect(sendEmailSpy).toHaveBeenCalledTimes(1);

    const payload = sendEmailSpy.mock.calls[0][0];
    expect(payload.to).toBe('musteri@example.com');
    expect(payload.html).toContain(
      'https://peykermoda.com/profil/siparisler/ord-123/sozlesme',
    );
    expect(payload.html).toContain('Mesafeli Satış Sözleşmesini Görüntüle');
    expect(payload.html).toContain('Peyker Moda Tekstil Ltd. Şti.');
    expect(payload.html).toContain(
      'Bağdat Cad. No:123, Kadıköy/İstanbul, 34710',
    );
    expect(payload.html).toContain('+90 216 555 00 00');
    expect(payload.html).toContain('destek@peykermoda.com');
  });

  it('uses provided companyInfo directly without calling CompanyInfoService', async () => {
    await service.sendOrderConfirmation('musteri@example.com', {
      orderId: 'ord-456',
      orderNumber: 'PM-2026-002',
      customerName: 'Mehmet <Test>',
      items: [{ name: 'Ceket', quantity: 1, price: 850 }],
      totalAmount: 850,
      shippingAddress: 'Moda Cd. No:1',
      companyInfo: {
        legalName: 'Özel Ünvan A.Ş.',
        address: 'Moda Cad. No:10',
        city: 'İstanbul',
        phone: '0216 000 00 00',
        email: 'iletisim@peykermoda.com',
      },
    });

    expect(companyInfoService.getCompanyInfo).not.toHaveBeenCalled();
    const payload = sendEmailSpy.mock.calls[0][0];
    expect(payload.html).toContain('Özel Ünvan A.Ş.');
    expect(payload.html).toContain('Mehmet &lt;Test&gt;');
    expect(payload.html).toContain(
      'https://peykermoda.com/profil/siparisler/ord-456/sozlesme',
    );
  });

  it('attaches Pre-Information Form and Distance Sales Contract PDFs when contractDocuments are provided', async () => {
    const builder = new LegalDocumentBuilderService();
    const company = {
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
      email: 'destek@peykermoda.com',
      kepAddress: '',
      returnAddress: '',
      customerServiceHours: 'Hafta içi 09:00–18:00',
      websiteUrl: 'https://peykermoda.com',
      cargoCompany: 'Yurtiçi Kargo',
      returnShippingPolicy:
        'Anlaşmalı kargo firmamız ile iade gönderimi ücretsizdir.',
    };
    const snapshot = builder.buildFrozenOrderContractSnapshot({
      version: '2026-12-06',
      acceptedAt: '2026-12-06T12:00:00.000Z',
      orderNumber: 'PM-2026-777',
      companyInfo: company,
      shippingAddress: {
        fullName: 'Ayşe Yılmaz',
        phone: '05321234567',
        email: 'musteri@example.com',
        address: 'Moda Cad. No:5',
        district: 'Kadıköy',
        city: 'İstanbul',
      },
      items: [
        {
          product: { name: 'İpek Elbise' },
          variant: { color: 'Siyah', size: 'M' },
          quantity: 1,
          unitPrice: 1200,
          total: 1200,
        },
      ],
      subtotal: 1200,
      discountAmount: 0,
      shippingCost: 0,
      totalAmount: 1200,
      taxAmount: 200,
      paymentMethod: 'CREDIT_CARD',
    });

    await service.sendOrderConfirmation('musteri@example.com', {
      orderId: 'ord-777',
      orderNumber: 'PM-2026-777',
      customerName: 'Ayşe Yılmaz',
      items: [{ name: 'İpek Elbise', quantity: 1, price: 1200 }],
      totalAmount: 1200,
      shippingAddress: 'Moda Cad. No:5, Kadıköy/İstanbul',
      contractDocuments: snapshot.documents,
    });

    expect(sendEmailSpy).toHaveBeenCalledTimes(1);
    const payload = sendEmailSpy.mock.calls[0][0];
    expect(payload.attachments).toHaveLength(2);
    expect(payload.attachments[0].filename).toBe(
      'On-Bilgilendirme-Formu-PM-2026-777.pdf',
    );
    expect(payload.attachments[1].filename).toBe(
      'Mesafeli-Satis-Sozlesmesi-PM-2026-777.pdf',
    );
    expect(Buffer.isBuffer(payload.attachments[0].content)).toBe(true);
    expect(
      payload.attachments[0].content.subarray(0, 5).toString('ascii'),
    ).toBe('%PDF-');
    expect(Buffer.isBuffer(payload.attachments[1].content)).toBe(true);
    expect(
      payload.attachments[1].content.subarray(0, 5).toString('ascii'),
    ).toBe('%PDF-');
  });

  it('still sends order confirmation email and logs error when PDF rendering fails', async () => {
    const failingPdfService = {
      render: jest.fn().mockRejectedValue(new Error('PDF render crash')),
    } as unknown as LegalPdfService;
    const resilientService = new EmailService(
      configService as unknown as ConfigService,
      companyInfoService as unknown as CompanyInfoService,
      failingPdfService,
    );
    const resilientSendSpy = jest
      .spyOn(resilientService, 'sendEmail')
      .mockResolvedValue(true);

    const builder = new LegalDocumentBuilderService();
    const docs = builder.buildCheckoutDocuments(
      {
        legalName: 'Peyker',
        tradeName: 'Peyker Moda',
        mersisNo: '',
        taxOffice: '',
        taxNumber: '',
        tradeRegistryNo: '',
        address: '',
        city: '',
        district: '',
        postalCode: '',
        phone: '',
        email: '',
        kepAddress: '',
        returnAddress: '',
        customerServiceHours: '',
        websiteUrl: '',
        cargoCompany: '',
        returnShippingPolicy: '',
      },
      {
        buyer: { fullName: 'Test' },
        items: [],
        subtotal: 100,
        discountAmount: 0,
        shippingCost: 0,
        totalAmount: 100,
      },
    );

    const result = await resilientService.sendOrderConfirmation(
      'musteri@example.com',
      {
        orderId: 'ord-err',
        orderNumber: 'PM-2026-ERR',
        customerName: 'Ayşe Yılmaz',
        items: [{ name: 'Elbise', quantity: 1, price: 100 }],
        totalAmount: 100,
        shippingAddress: 'İstanbul',
        contractDocuments: docs,
      },
    );

    expect(result).toBe(true);
    expect(resilientSendSpy).toHaveBeenCalledTimes(1);
    expect(resilientSendSpy.mock.calls[0][0].attachments).toBeUndefined();
    resilientSendSpy.mockRestore();
  });

  it('logs error with orderNumber when email has attachments and SMTP is not configured (mock or EmailJS mode)', async () => {
    const errorSpy = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    const warnSpy = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    const originalFetch = global.fetch;

    try {
      // 1) Mock mode (no SMTP, no EmailJS)
      const mockModeService = new EmailService({
        get: jest.fn(() => undefined),
      } as unknown as ConfigService);
      await mockModeService.sendEmail({
        to: 'musteri@example.com',
        subject: 'Sipariş Onayı',
        html: '<p>Test</p>',
        orderNumber: 'PM-2026-NO-SMTP',
        attachments: [
          {
            filename: 'On-Bilgilendirme-Formu-PM-2026-NO-SMTP.pdf',
            content: Buffer.from('%PDF-1.4'),
            contentType: 'application/pdf',
          },
        ],
      });

      expect(errorSpy).toHaveBeenCalledWith(
        expect.stringContaining(
          'Sözleşme ekleri gönderilemedi: SMTP yapılandırılmamış (EmailJS ek desteklemiyor).',
        ),
      );
      expect(errorSpy).toHaveBeenCalledWith(
        expect.stringContaining('PM-2026-NO-SMTP'),
      );

      // 2) EmailJS configured, SMTP not configured
      errorSpy.mockClear();
      warnSpy.mockClear();
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        text: async () => 'OK',
      }) as unknown as typeof fetch;

      const emailJsService = new EmailService({
        get: jest.fn((key: string) => {
          if (key === 'EMAILJS_SERVICE_ID') return 'svc_1';
          if (key === 'EMAILJS_TEMPLATE_ID') return 'tpl_1';
          if (key === 'EMAILJS_PUBLIC_KEY') return 'pub_1';
          return undefined;
        }),
      } as unknown as ConfigService);

      const sent = await emailJsService.sendEmail({
        to: 'musteri@example.com',
        subject: 'Sipariş Onayı',
        html: '<p>Test</p>',
        orderNumber: 'PM-2026-EMAILJS',
        attachments: [
          {
            filename: 'Mesafeli-Satis-Sozlesmesi-PM-2026-EMAILJS.pdf',
            content: Buffer.from('%PDF-1.4'),
            contentType: 'application/pdf',
          },
        ],
      });

      expect(sent).toBe(true);
      expect(errorSpy).toHaveBeenCalledWith(
        expect.stringContaining(
          'Sözleşme ekleri gönderilemedi: SMTP yapılandırılmamış (EmailJS ek desteklemiyor).',
        ),
      );
      expect(errorSpy).toHaveBeenCalledWith(
        expect.stringContaining('PM-2026-EMAILJS'),
      );
      expect(warnSpy).not.toHaveBeenCalledWith(
        expect.stringContaining('EmailJS PDF eklerini desteklemez'),
      );
    } finally {
      global.fetch = originalFetch;
      errorSpy.mockRestore();
      warnSpy.mockRestore();
    }
  });

  it('logs error on startup in production when SMTP config is missing without blocking initialization', () => {
    const errorSpy = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    const warnSpy = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);

    try {
      const prodService = new EmailService({
        get: jest.fn((key: string) => {
          if (key === 'NODE_ENV') return 'production';
          if (key === 'SMTP_HOST') return 'smtp.example.com';
          return undefined;
        }),
      } as unknown as ConfigService);

      expect(prodService).toBeDefined();
      expect(errorSpy).toHaveBeenCalledWith(
        expect.stringContaining('SMTP_USER'),
      );
      expect(errorSpy).toHaveBeenCalledWith(
        expect.stringContaining('SMTP_PASS'),
      );

      // Development env -> warn only, no error
      errorSpy.mockClear();
      warnSpy.mockClear();
      new EmailService({
        get: jest.fn((key: string) =>
          key === 'NODE_ENV' ? 'development' : undefined,
        ),
      } as unknown as ConfigService);

      expect(errorSpy).not.toHaveBeenCalled();
      expect(warnSpy).toHaveBeenCalledTimes(1);
    } finally {
      errorSpy.mockRestore();
      warnSpy.mockRestore();
    }
  });
});
