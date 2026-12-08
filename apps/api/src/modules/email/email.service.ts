import { Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import { Transporter } from 'nodemailer';
import { sanitizePdfFilenameSegment } from '../../common/utils';
import { DEFAULT_STOREFRONT_URL } from '../../config/env.validation';
import { LegalPdfService } from '../legal/legal-pdf.service';
import type { LegalCheckoutDocuments } from '../legal/legal.types';
import { CompanyInfoService } from '../settings/company-info.service';

export interface OrderConfirmationCompanyInfo {
  legalName?: string;
  tradeName?: string;
  address?: string;
  city?: string;
  district?: string;
  postalCode?: string;
  phone?: string;
  email?: string;
}

export interface EmailAttachment {
  filename: string;
  content: Buffer;
  contentType?: string;
}

export interface EmailOptions {
  to: string;
  subject: string;
  html: string;
  text?: string;
  attachments?: EmailAttachment[];
  orderNumber?: string;
}

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private transporter: Transporter | null = null;

  constructor(
    private configService: ConfigService,
    @Optional()
    private readonly companyInfoService?: CompanyInfoService,
    @Optional()
    private readonly legalPdfService?: LegalPdfService,
  ) {
    this.initializeTransporter();
  }

  private getStorefrontUrl(): string {
    const configured =
      this.configService.get<string>('app.storefrontUrl') ||
      this.configService.get<string>('STOREFRONT_URL') ||
      process.env.STOREFRONT_URL ||
      DEFAULT_STOREFRONT_URL;
    return configured.trim().replace(/\/+$/, '');
  }

  private escapeHtml(value: string): string {
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  private async resolveCompanyInfoForEmail(
    provided?: OrderConfirmationCompanyInfo,
  ): Promise<OrderConfirmationCompanyInfo> {
    if (provided) {
      return provided;
    }
    if (this.companyInfoService) {
      try {
        return await this.companyInfoService.getCompanyInfo();
      } catch (error: unknown) {
        this.logger.warn(
          `E-posta künyesi alınamadı: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }
    return { tradeName: 'Peyker Moda' };
  }

  private isProductionEnv(): boolean {
    const nodeEnv =
      this.configService.get<string>('NODE_ENV') ??
      this.configService.get<string>('app.nodeEnv') ??
      process.env.NODE_ENV;
    return nodeEnv === 'production';
  }

  private initializeTransporter() {
    const host = this.configService.get<string>('SMTP_HOST')?.trim();
    const rawPort = this.configService.get<number | string>('SMTP_PORT');
    const port = Number(rawPort) || 587;
    const user = this.configService.get<string>('SMTP_USER')?.trim();
    const pass = this.configService.get<string>('SMTP_PASS')?.trim();

    if (host && user && pass) {
      this.transporter = nodemailer.createTransport({
        host,
        port,
        secure: port === 465,
        auth: { user, pass },
      });
      this.logger.log('Email transporter initialized');
      return;
    }

    const missingKeys = [
      !host ? 'SMTP_HOST' : null,
      !user ? 'SMTP_USER' : null,
      !pass ? 'SMTP_PASS' : null,
    ].filter((key): key is string => Boolean(key));

    if (this.isProductionEnv()) {
      this.logger.error(
        `Production ortamında SMTP yapılandırması eksik (${missingKeys.join(', ')}). Sipariş onayı ve sözleşme PDF ekleri gönderilemeyecek.`,
      );
    } else {
      this.logger.warn(
        'SMTP config not found. Email service running in mock mode.',
      );
    }
  }

  async sendEmail(options: EmailOptions): Promise<boolean> {
    const fromEmail =
      this.configService.get<string>('SMTP_FROM') || 'noreply@peykermoda.com';
    const hasAttachments = Boolean(
      options.attachments && options.attachments.length > 0,
    );

    // 1. SMTP Transporter varsa doğrudan onu kullan (Brevo SMTP)
    if (this.transporter) {
      try {
        await this.transporter.sendMail({
          from: `"Peyker Moda" <${fromEmail}>`,
          to: options.to,
          subject: options.subject,
          html: options.html,
          text: options.text,
          ...(hasAttachments ? { attachments: options.attachments } : {}),
        });
        const attachmentSuffix = hasAttachments
          ? ` (${options.attachments!.length} ek ile)`
          : '';
        this.logger.log(
          `SMTP ile${attachmentSuffix} gönderildi: ${options.to}`,
        );
        return true;
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        this.logger.error(`SMTP Hatası: ${message}`);
        return false;
      }
    }

    const orderInfo = options.orderNumber
      ? ` Sipariş No: ${options.orderNumber}`
      : '';

    // 2. Production ortamında SMTP eksikse hata logla ve başarısız dön
    if (this.isProductionEnv()) {
      this.logger.error(
        `Production ortamında SMTP yapılandırması eksik olduğu için e-posta gönderilemedi: ${options.to}.${orderInfo}`,
      );
      return false;
    }

    if (hasAttachments) {
      this.logger.error(
        `Sözleşme ekleri gönderilemedi: SMTP yapılandırılmamış.${orderInfo}`,
      );
    }

    // 3. Production dışı ortamda SMTP yoksa Mock (Fake) gönderim logla
    const attachmentNote = hasAttachments
      ? `, Attachments: [${options.attachments!.map((a) => a.filename).join(', ')}]`
      : '';
    this.logger.log(
      `[MOCK EMAIL] To: ${options.to}, Subject: ${options.subject}${attachmentNote}`,
    );
    this.logger.debug(
      `[MOCK EMAIL] Body: ${options.html.substring(0, 200)}...`,
    );
    return true;
  }

  // ========== EMAIL TEMPLATES ==========

  async sendWelcomeEmail(to: string, firstName: string): Promise<boolean> {
    const html = `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
                <div style="background: linear-gradient(135deg, #1c1917 0%, #44403c 100%); padding: 32px; text-align: center;">
                    <h1 style="color: #fbbf24; margin: 0; font-size: 28px;">Peyker Moda</h1>
                </div>
                <div style="padding: 32px; background: #fafaf9;">
                    <h2 style="color: #1c1917; margin-top: 0;">Hoş Geldiniz, ${firstName}! 🎉</h2>
                    <p style="color: #57534e; line-height: 1.6;">
                        Peyker Moda ailesine katıldığınız için teşekkür ederiz! 
                        Artık en yeni koleksiyonlarımızdan haberdar olabilir, 
                        özel indirimlerden yararlanabilir ve siparişlerinizi kolayca takip edebilirsiniz.
                    </p>
                    <a href="https://peykermoda.com" style="display: inline-block; background: #1c1917; color: white; padding: 12px 24px; text-decoration: none; border-radius: 8px; margin-top: 16px;">
                        Alışverişe Başla
                    </a>
                </div>
                <div style="padding: 16px; text-align: center; color: #a8a29e; font-size: 12px;">
                    © 2024 Peyker Moda. Tüm hakları saklıdır.
                </div>
            </div>
        `;
    return this.sendEmail({
      to,
      subject: "Peyker Moda'ya Hoş Geldiniz! 🛍️",
      html,
    });
  }

  private async buildOrderContractAttachments(
    orderNumber: string,
    contractDocuments?: LegalCheckoutDocuments,
  ): Promise<EmailAttachment[]> {
    if (!contractDocuments || !this.legalPdfService) {
      return [];
    }

    try {
      const safeOrderNumber = sanitizePdfFilenameSegment(orderNumber);
      const [preInfoBuffer, distanceSalesBuffer] = await Promise.all([
        this.legalPdfService.render(contractDocuments.preInformation),
        this.legalPdfService.render(contractDocuments.distanceSales),
      ]);

      return [
        {
          filename: `On-Bilgilendirme-Formu-${safeOrderNumber}.pdf`,
          content: preInfoBuffer,
          contentType: 'application/pdf',
        },
        {
          filename: `Mesafeli-Satis-Sozlesmesi-${safeOrderNumber}.pdf`,
          content: distanceSalesBuffer,
          contentType: 'application/pdf',
        },
      ];
    } catch (error: unknown) {
      this.logger.error(
        `Sipariş sözleşme PDF ekleri oluşturulamadı (orderNumber=${orderNumber}): ${error instanceof Error ? error.message : String(error)}`,
      );
      return [];
    }
  }

  async sendOrderConfirmation(
    to: string,
    orderData: {
      orderId?: string;
      orderNumber: string;
      customerName: string;
      items: { name: string; quantity: number; price: number }[];
      totalAmount: number;
      shippingAddress: string;
      companyInfo?: OrderConfirmationCompanyInfo;
      contractDocuments?: LegalCheckoutDocuments;
    },
  ): Promise<boolean> {
    const [company, attachments] = await Promise.all([
      this.resolveCompanyInfoForEmail(orderData.companyInfo),
      this.buildOrderContractAttachments(
        orderData.orderNumber,
        orderData.contractDocuments,
      ),
    ]);
    const companyTitle =
      company.legalName?.trim() || company.tradeName?.trim() || 'Peyker Moda';
    const companyLocality = [company.district?.trim(), company.city?.trim()]
      .filter(Boolean)
      .join('/');
    const companyAddress = [
      company.address?.trim(),
      companyLocality,
      company.postalCode?.trim(),
    ]
      .filter(Boolean)
      .join(', ');
    const companyPhone = company.phone?.trim() || '';
    const companyEmail = company.email?.trim() || '';

    const contractUrl = orderData.orderId
      ? `${this.getStorefrontUrl()}/profil/siparisler/${encodeURIComponent(orderData.orderId)}/sozlesme`
      : null;

    const contractSectionHtml = contractUrl
      ? `
                    <div style="background: white; border: 1px solid #e7e5e4; border-radius: 8px; padding: 16px; margin-top: 20px;">
                        <p style="margin: 0 0 8px; color: #1c1917; font-size: 14px; font-weight: bold;">Mesafeli Satış Sözleşmesi</p>
                        <p style="margin: 0 0 12px; color: #57534e; font-size: 13px; line-height: 1.5;">
                            Siparişinize ait onaylanmış mesafeli satış sözleşmesine dilediğiniz zaman aşağıdaki bağlantıdan erişebilirsiniz.
                        </p>
                        <a href="${this.escapeHtml(contractUrl)}" style="display: inline-block; background: #1c1917; color: #ffffff; padding: 10px 18px; text-decoration: none; border-radius: 6px; font-size: 13px; font-weight: bold;">
                            Mesafeli Satış Sözleşmesini Görüntüle
                        </a>
                    </div>`
      : '';

    const companyFooterLines: string[] = [
      `<strong>${this.escapeHtml(companyTitle)}</strong>`,
    ];
    if (companyAddress) {
      companyFooterLines.push(`Adres: ${this.escapeHtml(companyAddress)}`);
    }
    if (companyPhone) {
      companyFooterLines.push(`Telefon: ${this.escapeHtml(companyPhone)}`);
    }
    if (companyEmail) {
      companyFooterLines.push(`E-posta: ${this.escapeHtml(companyEmail)}`);
    }

    const itemsHtml = orderData.items
      .map(
        (item) => `
            <tr>
                <td style="padding: 12px; border-bottom: 1px solid #e7e5e4;">${this.escapeHtml(item.name)}</td>
                <td style="padding: 12px; border-bottom: 1px solid #e7e5e4; text-align: center;">${item.quantity}</td>
                <td style="padding: 12px; border-bottom: 1px solid #e7e5e4; text-align: right;">₺${item.price.toFixed(2)}</td>
            </tr>
        `,
      )
      .join('');

    const html = `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
                <div style="background: linear-gradient(135deg, #1c1917 0%, #44403c 100%); padding: 32px; text-align: center;">
                    <h1 style="color: #fbbf24; margin: 0; font-size: 28px;">Peyker Moda</h1>
                </div>
                <div style="padding: 32px; background: #fafaf9;">
                    <h2 style="color: #1c1917; margin-top: 0;">Siparişiniz Alındı! ✅</h2>
                    <p style="color: #57534e;">Merhaba ${this.escapeHtml(orderData.customerName)},</p>
                    <p style="color: #57534e; line-height: 1.6;">
                        Siparişiniz başarıyla oluşturuldu. Aşağıda sipariş detaylarınızı bulabilirsiniz.
                    </p>
                    
                    <div style="background: white; border: 1px solid #e7e5e4; border-radius: 8px; padding: 16px; margin: 24px 0;">
                        <p style="margin: 0; color: #78716c; font-size: 14px;">Sipariş Numarası</p>
                        <p style="margin: 4px 0 0; font-size: 24px; font-weight: bold; color: #1c1917; font-family: monospace;">#${this.escapeHtml(orderData.orderNumber)}</p>
                    </div>

                    <table style="width: 100%; border-collapse: collapse; margin: 16px 0;">
                        <thead>
                            <tr style="background: #1c1917; color: white;">
                                <th style="padding: 12px; text-align: left;">Ürün</th>
                                <th style="padding: 12px; text-align: center;">Adet</th>
                                <th style="padding: 12px; text-align: right;">Fiyat</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${itemsHtml}
                        </tbody>
                        <tfoot>
                            <tr style="background: #fef3c7;">
                                <td colspan="2" style="padding: 12px; font-weight: bold;">Toplam</td>
                                <td style="padding: 12px; text-align: right; font-weight: bold; font-size: 18px;">₺${orderData.totalAmount.toFixed(2)}</td>
                            </tr>
                        </tfoot>
                    </table>

                    <div style="background: #f5f5f4; padding: 16px; border-radius: 8px; margin-top: 24px;">
                        <p style="margin: 0 0 8px; color: #78716c; font-size: 14px;">Teslimat Adresi</p>
                        <p style="margin: 0; color: #1c1917;">${this.escapeHtml(orderData.shippingAddress)}</p>
                    </div>
                    ${contractSectionHtml}
                </div>
                <div style="padding: 16px; text-align: center; color: #78716c; font-size: 12px; line-height: 1.6; border-top: 1px solid #e7e5e4; background: #ffffff;">
                    <p style="margin: 0 0 6px;">${companyFooterLines.join('<br />')}</p>
                    <p style="margin: 0; color: #a8a29e;">© ${new Date().getFullYear()} Peyker Moda. Tüm hakları saklıdır.</p>
                </div>
            </div>
        `;
    return this.sendEmail({
      to,
      subject: `Siparişiniz Alındı - #${orderData.orderNumber} 📦`,
      html,
      orderNumber: orderData.orderNumber,
      ...(attachments.length > 0 ? { attachments } : {}),
    });
  }

  async sendShippingNotification(
    to: string,
    data: {
      customerName: string;
      orderNumber: string;
      trackingNumber: string;
      carrier: string;
      trackingUrl?: string;
    },
  ): Promise<boolean> {
    const html = `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
                <div style="background: linear-gradient(135deg, #1c1917 0%, #44403c 100%); padding: 32px; text-align: center;">
                    <h1 style="color: #fbbf24; margin: 0; font-size: 28px;">Peyker Moda</h1>
                </div>
                <div style="padding: 32px; background: #fafaf9;">
                    <h2 style="color: #1c1917; margin-top: 0;">Siparişiniz Yola Çıktı! 🚚</h2>
                    <p style="color: #57534e;">Merhaba ${data.customerName},</p>
                    <p style="color: #57534e; line-height: 1.6;">
                        <strong>#${data.orderNumber}</strong> numaralı siparişiniz kargoya verildi!
                    </p>
                    
                    <div style="background: white; border: 1px solid #e7e5e4; border-radius: 8px; padding: 24px; margin: 24px 0; text-align: center;">
                        <p style="margin: 0; color: #78716c; font-size: 14px;">Kargo Takip Numarası</p>
                        <p style="margin: 8px 0; font-size: 28px; font-weight: bold; color: #1c1917; font-family: monospace; letter-spacing: 2px;">${data.trackingNumber}</p>
                        <p style="margin: 0; color: #78716c; font-size: 14px;">Kargo Firması: <strong>${data.carrier}</strong></p>
                    </div>

                    ${
                      data.trackingUrl
                        ? `
                    <div style="text-align: center; margin-bottom: 24px;">
                        <a href="${data.trackingUrl}" style="display: inline-block; background: #1c1917; color: white; padding: 12px 24px; text-decoration: none; border-radius: 8px; font-weight: bold;">
                            Kargom Nerede?
                        </a>
                    </div>
                    `
                        : ''
                    }

                    <p style="color: #57534e; text-align: center;">
                        Kargonuzu takip etmek için yukarıdaki numarayı kargo firmasının web sitesinde kullanabilirsiniz.
                    </p>
                </div>
                <div style="padding: 16px; text-align: center; color: #a8a29e; font-size: 12px;">
                    © 2024 Peyker Moda. Tüm hakları saklıdır.
                </div>
            </div>
        `;
    return this.sendEmail({
      to,
      subject: `Siparişiniz Kargoda! 🚚 #${data.orderNumber}`,
      html,
    });
  }

  async sendPasswordReset(to: string, resetLink: string): Promise<boolean> {
    const html = `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
                <div style="background: linear-gradient(135deg, #1c1917 0%, #44403c 100%); padding: 32px; text-align: center;">
                    <h1 style="color: #fbbf24; margin: 0; font-size: 28px;">Peyker Moda</h1>
                </div>
                <div style="padding: 32px; background: #fafaf9;">
                    <h2 style="color: #1c1917; margin-top: 0;">Şifre Sıfırlama 🔐</h2>
                    <p style="color: #57534e; line-height: 1.6;">
                        Şifrenizi sıfırlamak için aşağıdaki butona tıklayın. 
                        Bu bağlantı 1 saat geçerlidir.
                    </p>
                    <a href="${resetLink}" style="display: inline-block; background: #1c1917; color: white; padding: 14px 28px; text-decoration: none; border-radius: 8px; margin: 24px 0; font-weight: bold;">
                        Şifremi Sıfırla
                    </a>
                    <p style="color: #a8a29e; font-size: 12px;">
                        Bu isteği siz yapmadıysanız, bu e-postayı görmezden gelebilirsiniz.
                    </p>
                </div>
                <div style="padding: 16px; text-align: center; color: #a8a29e; font-size: 12px;">
                    © 2024 Peyker Moda. Tüm hakları saklıdır.
                </div>
            </div>
        `;
    return this.sendEmail({
      to,
      subject: 'Şifre Sıfırlama Talebi - Peyker Moda',
      html,
    });
  }

  async sendCustomerEmailVerification(
    to: string,
    data: {
      firstName?: string | null;
      verifyLink: string;
    },
  ): Promise<boolean> {
    const greeting = data.firstName?.trim()
      ? `Merhaba ${this.escapeHtml(data.firstName.trim())},`
      : 'Merhaba,';
    const safeLink = this.escapeHtml(data.verifyLink);
    const year = new Date().getFullYear();

    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #1c1917;">
        <div style="background: #1c1917; padding: 24px; text-align: center;">
          <h1 style="color: #fbbf24; margin: 0; font-size: 24px;">Peyker Moda</h1>
        </div>
        <div style="padding: 28px; background: #fafaf9;">
          <h2 style="margin-top: 0; font-size: 20px; color: #1c1917;">E-posta Adresinizi Doğrulayın</h2>
          <p style="color: #57534e; line-height: 1.6;">${greeting}</p>
          <p style="color: #57534e; line-height: 1.6;">
            Peyker Moda hesabınızın e-posta adresini doğrulamak için aşağıdaki bağlantıya tıklayın.
            Bu bağlantı 24 saat boyunca geçerlidir ve tek kullanımlıktır.
          </p>
          <div style="margin: 24px 0;">
            <a href="${safeLink}" style="display: inline-block; background: #1c1917; color: #ffffff; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold;">
              E-posta Adresimi Doğrula
            </a>
          </div>
          <p style="color: #78716c; font-size: 12px; line-height: 1.5; word-break: break-all;">
            Buton çalışmazsa bu bağlantıyı tarayıcınıza yapıştırın:<br />${safeLink}
          </p>
          <p style="color: #a8a29e; font-size: 12px; margin-top: 20px;">
            Bu işlemi siz yapmadıysanız bu e-postayı görmezden gelebilirsiniz.
          </p>
        </div>
        <div style="padding: 16px; text-align: center; color: #a8a29e; font-size: 12px;">
          © ${year} Peyker Moda. Tüm hakları saklıdır.
        </div>
      </div>
    `;

    const text = [
      data.firstName?.trim() ? `Merhaba ${data.firstName.trim()},` : 'Merhaba,',
      '',
      'Peyker Moda hesabınızın e-posta adresini doğrulamak için aşağıdaki bağlantıyı açın (24 saat geçerlidir):',
      data.verifyLink,
      '',
      'Bu işlemi siz yapmadıysanız bu e-postayı görmezden gelebilirsiniz.',
    ].join('\n');

    return this.sendEmail({
      to,
      subject: 'E-posta Adresinizi Doğrulayın - Peyker Moda',
      html,
      text,
    });
  }

  async sendCustomerPasswordReset(
    to: string,
    data: {
      firstName?: string | null;
      resetLink: string;
      isActivation?: boolean;
    },
  ): Promise<boolean> {
    const isActivation = data.isActivation === true;
    const greeting = data.firstName?.trim()
      ? `Merhaba ${this.escapeHtml(data.firstName.trim())},`
      : 'Merhaba,';
    const safeLink = this.escapeHtml(data.resetLink);
    const year = new Date().getFullYear();

    const subject = isActivation
      ? 'Hesabınızı Etkinleştirin - Peyker Moda'
      : 'Şifre Sıfırlama Talebi - Peyker Moda';
    const heading = isActivation
      ? 'Hesabınızı Etkinleştirin ve Şifre Oluşturun'
      : 'Şifre Sıfırlama';
    const description = isActivation
      ? 'Hesabınızı etkinleştirin ve yeni bir şifre oluşturun. Aşağıdaki bağlantıya tıklayarak şifrenizi belirleyebilirsiniz. Bu bağlantı 30 dakika boyunca geçerlidir ve tek kullanımlıktır.'
      : 'Şifrenizi sıfırlamak için aşağıdaki bağlantıya tıklayın. Bu bağlantı 30 dakika boyunca geçerlidir ve tek kullanımlıktır.';
    const buttonText = isActivation ? 'Şifre Oluştur' : 'Şifremi Sıfırla';

    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #1c1917;">
        <div style="background: #1c1917; padding: 24px; text-align: center;">
          <h1 style="color: #fbbf24; margin: 0; font-size: 24px;">Peyker Moda</h1>
        </div>
        <div style="padding: 28px; background: #fafaf9;">
          <h2 style="margin-top: 0; font-size: 20px; color: #1c1917;">${heading}</h2>
          <p style="color: #57534e; line-height: 1.6;">${greeting}</p>
          <p style="color: #57534e; line-height: 1.6;">${description}</p>
          <div style="margin: 24px 0;">
            <a href="${safeLink}" style="display: inline-block; background: #1c1917; color: #ffffff; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold;">
              ${buttonText}
            </a>
          </div>
          <p style="color: #78716c; font-size: 12px; line-height: 1.5; word-break: break-all;">
            Buton çalışmazsa bu bağlantıyı tarayıcınıza yapıştırın:<br />${safeLink}
          </p>
          <p style="color: #a8a29e; font-size: 12px; margin-top: 20px;">
            Bu isteği siz yapmadıysanız bu e-postayı görmezden gelebilirsiniz.
          </p>
        </div>
        <div style="padding: 16px; text-align: center; color: #a8a29e; font-size: 12px;">
          © ${year} Peyker Moda. Tüm hakları saklıdır.
        </div>
      </div>
    `;

    const text = [
      data.firstName?.trim() ? `Merhaba ${data.firstName.trim()},` : 'Merhaba,',
      '',
      description,
      data.resetLink,
      '',
      'Bu isteği siz yapmadıysanız bu e-postayı görmezden gelebilirsiniz.',
    ].join('\n');

    return this.sendEmail({
      to,
      subject,
      html,
      text,
    });
  }

  async sendCustomerSecurityPasswordResetNotice(
    to: string,
    data: {
      firstName?: string | null;
      resetLink: string;
    },
  ): Promise<boolean> {
    const greeting = data.firstName?.trim()
      ? `Merhaba ${this.escapeHtml(data.firstName.trim())},`
      : 'Merhaba,';
    const safeLink = this.escapeHtml(data.resetLink);
    const year = new Date().getFullYear();

    const subject = 'Güvenlik Bildirimi: Şifreniz Sıfırlandı - Peyker Moda';
    const heading = 'Güvenlik Nedeniyle Şifreniz Sıfırlandı';
    const reason =
      'Google hesabınızla giriş yaptığınız için, daha önce e-posta doğrulaması yapılmamış hesabınızdaki mevcut şifre güvenliğiniz amacıyla sıfırlandı ve önceki oturumlarınız sonlandırıldı.';
    const instruction =
      'Google ile giriş yapmaya devam edebilir veya e-posta ve şifre ile de giriş yapmak isterseniz aşağıdaki bağlantıyı kullanarak yeni bir şifre belirleyebilirsiniz. Bu bağlantı 30 dakika boyunca geçerlidir ve tek kullanımlıktır.';

    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #1c1917;">
        <div style="background: #1c1917; padding: 24px; text-align: center;">
          <h1 style="color: #fbbf24; margin: 0; font-size: 24px;">Peyker Moda</h1>
        </div>
        <div style="padding: 28px; background: #fafaf9;">
          <h2 style="margin-top: 0; font-size: 20px; color: #1c1917;">${heading}</h2>
          <p style="color: #57534e; line-height: 1.6;">${greeting}</p>
          <p style="color: #57534e; line-height: 1.6;">${reason}</p>
          <p style="color: #57534e; line-height: 1.6;">${instruction}</p>
          <div style="margin: 24px 0;">
            <a href="${safeLink}" style="display: inline-block; background: #1c1917; color: #ffffff; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold;">
              Yeni Şifre Belirle
            </a>
          </div>
          <p style="color: #78716c; font-size: 12px; line-height: 1.5; word-break: break-all;">
            Buton çalışmazsa bu bağlantıyı tarayıcınıza yapıştırın:<br />${safeLink}
          </p>
        </div>
        <div style="padding: 16px; text-align: center; color: #a8a29e; font-size: 12px;">
          © ${year} Peyker Moda. Tüm hakları saklıdır.
        </div>
      </div>
    `;

    const text = [
      data.firstName?.trim() ? `Merhaba ${data.firstName.trim()},` : 'Merhaba,',
      '',
      reason,
      '',
      instruction,
      data.resetLink,
    ].join('\n');

    return this.sendEmail({
      to,
      subject,
      html,
      text,
    });
  }

  async sendOrderTrackingOtp(
    to: string,
    data: {
      orderNumber: string;
      code: string;
      ttlMinutes?: number;
    },
  ): Promise<boolean> {
    const ttlMinutes = data.ttlMinutes ?? 10;
    const safeOrderNumber = this.escapeHtml(data.orderNumber);
    const safeCode = this.escapeHtml(data.code);
    const year = new Date().getFullYear();

    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #1c1917;">
        <div style="background: #1c1917; padding: 24px; text-align: center;">
          <h1 style="color: #fbbf24; margin: 0; font-size: 24px;">Peyker Moda</h1>
        </div>
        <div style="padding: 28px; background: #fafaf9;">
          <h2 style="margin-top: 0; font-size: 20px; color: #1c1917;">Sipariş Takip Doğrulama Kodu</h2>
          <p style="color: #57534e; line-height: 1.6;">
            <strong>#${safeOrderNumber}</strong> numaralı siparişinizi görüntülemek için doğrulama kodunuz aşağıdadır:
          </p>
          <div style="background: #ffffff; border: 1px solid #e7e5e4; border-radius: 8px; padding: 20px; margin: 24px 0; text-align: center;">
            <p style="margin: 0; font-size: 32px; font-weight: bold; letter-spacing: 6px; color: #1c1917; font-family: monospace;">${safeCode}</p>
          </div>
          <p style="color: #57534e; line-height: 1.6; font-size: 14px;">
            Bu kod ${ttlMinutes} dakika boyunca geçerlidir ve tek kullanımlıktır.
          </p>
          <p style="color: #a8a29e; font-size: 12px; margin-top: 20px;">
            Bu işlemi siz yapmadıysanız bu e-postayı görmezden gelebilirsiniz.
          </p>
        </div>
        <div style="padding: 16px; text-align: center; color: #a8a29e; font-size: 12px;">
          © ${year} Peyker Moda. Tüm hakları saklıdır.
        </div>
      </div>
    `;

    const text = [
      `#${data.orderNumber} numaralı siparişinizi görüntülemek için doğrulama kodunuz: ${data.code}`,
      '',
      `Bu kod ${ttlMinutes} dakika boyunca geçerlidir ve tek kullanımlıktır.`,
      '',
      'Bu işlemi siz yapmadıysanız bu e-postayı görmezden gelebilirsiniz.',
    ].join('\n');

    return this.sendEmail({
      to,
      subject: `Sipariş Takip Doğrulama Kodu - #${data.orderNumber}`,
      html,
      text,
      orderNumber: data.orderNumber,
    });
  }
}
