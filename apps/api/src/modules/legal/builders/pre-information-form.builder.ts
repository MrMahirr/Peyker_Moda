import {
  DEFAULT_DELIVERY_ESTIMATE,
  LEGAL_CONTRACTS_VERSION,
} from '../../../common/constants/legal.constants';
import type { CompanyInfoFields } from '../../settings/company-info.service';
import {
  LEGAL_INTERNAL_PATHS,
  WITHDRAWAL_EXCEPTIONS_SUMMARY_TEXT,
  WITHDRAWAL_USE_LIABILITY_TEXT,
  buildBuyerRows,
  buildOrderItemsTableBlock,
  buildOrderSummaryRows,
  buildReturnShippingInlines,
  buildSellerRows,
  cargoCompanyOrPlaceholder,
  emailOrPlaceholder,
  fieldOrPlaceholder,
  legalLink,
  phoneOrPlaceholder,
  returnAddressOrPlaceholder,
  text,
} from '../legal.formatters';
import type {
  LegalContractOrderContext,
  LegalDocument,
  LegalInline,
} from '../legal.types';

export function buildPreInformationForm(
  company: CompanyInfoFields,
  order?: LegalContractOrderContext,
): LegalDocument {
  const version = order?.version?.trim() || LEGAL_CONTRACTS_VERSION;
  const tradeName = fieldOrPlaceholder(company.tradeName, 'Marka Adı');
  const email = emailOrPlaceholder(company.email);
  const phone = phoneOrPlaceholder(company.phone);
  const kepTrimmed = company.kepAddress?.trim() || '';
  const returnAddress = returnAddressOrPlaceholder(company);
  const serviceHours = fieldOrPlaceholder(
    company.customerServiceHours,
    'Çalışma Saatleri',
  );

  const withdrawalNoticeInlines: LegalInline[] = [
    text('Cayma talebi; '),
    email,
    text(' e-posta adresine'),
    ...(kepTrimmed ? [text(`, ${kepTrimmed} KEP adresine`)] : []),
    text(
      ' yazılı olarak veya müşteri hesabındaki sipariş ekranından iade talebi oluşturularak iletilebilir.',
    ),
  ];

  return {
    slug: 'on-bilgilendirme-formu',
    eyebrow: 'Mesafeli Sözleşmeler Yönetmeliği Madde 5',
    title: 'Ön Bilgilendirme Formu',
    description:
      'Sipariş onayından önce satıcı kimliği, toplam bedel, teslimat ve cayma hakkı hakkında yasal ön bilgilendirme özeti.',
    version,
    sections: [
      {
        id: 'satici-kimligi',
        title: '1. Satıcı Bilgileri',
        blocks: [
          {
            type: 'paragraph',
            content: order
              ? [
                  text('Aşağıdaki bilgiler, '),
                  tradeName,
                  text(
                    ' üzerinden oluşturduğunuz siparişe ilişkin Mesafeli Sözleşmeler Yönetmeliği madde 5 kapsamındaki ön bilgilendirme unsurlarını içerir.',
                  ),
                ]
              : [
                  text('Bu form, '),
                  tradeName,
                  text(
                    ' üzerinden sipariş oluşturmadan önce tüketiciye sunulması zorunlu temel bilgileri içerir. Ödeme adımında sepetinizdeki gerçek ürün, adres ve fiyat bilgileriyle kişiselleştirilerek onayınıza sunulur.',
                  ),
                ],
          },
          {
            type: 'table',
            rows: buildSellerRows(company),
          },
        ],
      },
      {
        id: 'alici-ve-teslimat',
        title: '2. Alıcı ve Teslimat Bilgileri',
        blocks: [
          {
            type: 'table',
            rows: buildBuyerRows(order),
          },
        ],
      },
      {
        id: 'urun-ve-toplam-fiyat',
        title: '3. Ürünlerin Temel Nitelikleri ve Vergiler Dahil Toplam Fiyat',
        blocks: [
          {
            type: 'paragraph',
            content: [
              text(
                'Sipariş kapsamındaki ürünlerin adı, varyantı (renk/beden), adedi ve KDV dahil satış tutarları aşağıda yer almaktadır. Sipariş özetinde belirtilen genel toplam dışında tüketiciye yansıtılacak gizli bir ek maliyet bulunmamaktadır.',
              ),
            ],
          },
          buildOrderItemsTableBlock(order),
          {
            type: 'table',
            caption: 'Ücretlendirme ve Ödeme Özeti',
            rows: buildOrderSummaryRows(order),
          },
        ],
      },
      {
        id: 'odeme-ve-teslimat-kosullari',
        title: '4. Ödeme, Teslimat ve İfa Bilgileri',
        blocks: [
          {
            type: 'list',
            ordered: false,
            items: [
              [
                text(
                  'Sipariş bedeli; ödeme adımında seçilen yönteme göre online kredi/banka kartı (iyzico güvenli ödeme altyapısı), kapıda ödeme veya havale/EFT seçeneğiyle tahsil edilir.',
                ),
              ],
              [
                text(
                  `${order?.deliveryEstimate?.trim() || DEFAULT_DELIVERY_ESTIMATE} Gönderiler anlaşmalı kargo firmamız (`,
                ),
                cargoCompanyOrPlaceholder(company),
                text(") aracılığıyla Alıcı'nın teslimat adresine ulaştırılır."),
              ],
              [
                text(
                  'Ücretsiz kargo eşiğini aşmayan siparişlerde geçerli kargo ücreti ödeme adımında açıkça gösterilir ve sipariş toplamına eklenir.',
                ),
              ],
              [
                text(
                  'Ön bilgilendirmenin ve ürün fiyatlarının geçerlilik süresi, siparişin ödeme adımında onaylandığı ana kadardır.',
                ),
              ],
            ],
          },
        ],
      },
      {
        id: 'cayma-hakki-bilgilendirmesi',
        title: '5. Cayma Hakkının Kullanım Şartları, Süresi ve Usulü',
        blocks: [
          {
            type: 'paragraph',
            content: [
              text(
                'Tüketici, ürünün kendisine veya belirlediği üçüncü kişiye teslim edildiği günden itibaren 14 (on dört) gün içinde hiçbir gerekçe göstermeksizin ve cezai şart ödemeksizin cayma hakkını kullanabilir.',
              ),
            ],
          },
          {
            type: 'list',
            ordered: false,
            items: [
              withdrawalNoticeInlines,
              [text('İade Gönderim Adresi: '), returnAddress],
              [
                text(
                  "Alıcı, cayma bildirimini yaptığı tarihten itibaren 10 (on) gün içinde ürünü Satıcı'nın bildirdiği iade adresine geri göndermelidir. ",
                ),
                text(WITHDRAWAL_USE_LIABILITY_TEXT),
              ],
              [
                text(
                  "Satıcı, cayma bildiriminin kendisine ulaşmasından itibaren en geç 14 (on dört) gün içinde, varsa standart teslimat masrafları dahil tahsil edilen tüm tutarı Alıcı'nın kullandığı ödeme aracına uygun şekilde tek seferde iade eder.",
                ),
              ],
              [
                ...buildReturnShippingInlines(company),
                text(' Ayrıntılar için '),
                legalLink(
                  'İade ve Değişim',
                  LEGAL_INTERNAL_PATHS.IADE_VE_DEGISIM,
                ),
                text(' sayfasını inceleyebilirsiniz.'),
              ],
            ],
          },
        ],
      },
      {
        id: 'cayma-hakki-istisnalari',
        title: '6. Cayma Hakkının Kullanılamayacağı Ürünler',
        blocks: [
          {
            type: 'paragraph',
            content: [text(WITHDRAWAL_EXCEPTIONS_SUMMARY_TEXT)],
          },
        ],
      },
      {
        id: 'sikayet-ve-uyusmazlik',
        title: '7. Şikâyet, İtiraz ve Uyuşmazlık Çözümü',
        blocks: [
          {
            type: 'paragraph',
            content: [
              text(
                'Sipariş, teslimat veya satış sonrası süreçlere ilişkin tüm talep ve şikâyetlerinizi ',
              ),
              serviceHours,
              text(' saatleri arasında '),
              phone,
              text(' numaralı telefon veya '),
              email,
              text(
                ' e-posta adresi üzerinden müşteri hizmetlerimize iletebilirsiniz.',
              ),
            ],
          },
          {
            type: 'paragraph',
            content: [
              text(
                'Tüketici işlemlerinden kaynaklanan uyuşmazlıklarda, Ticaret Bakanlığınca her yıl ilan edilen parasal sınırlar çerçevesinde tüketicinin yerleşim yerindeki veya işlemin yapıldığı yerdeki Tüketici Hakem Heyetlerine ya da Tüketici Mahkemelerine başvurulabilir.',
              ),
            ],
          },
        ],
      },
      {
        id: 'elektronik-onay-ve-saklama',
        title: '8. Onay ve Kalıcı Veri Saklayıcısı',
        blocks: [
          {
            type: 'paragraph',
            content: [
              text(
                "Alıcı, bu Ön Bilgilendirme Formu'nu ödeme adımında okuyup anladığını ve elektronik ortamda onayladığını kabul eder. Onaylanan form ve ",
              ),
              legalLink(
                'Mesafeli Satış Sözleşmesi',
                LEGAL_INTERNAL_PATHS.MESAFELI_SATIS,
              ),
              text(
                ", sipariş kaydı ile ilişkilendirilerek Alıcı'nın üye hesabından ve sipariş onay e-postasındaki PDF ekleri ile bağlantıdan erişilebilecek şekilde saklanır.",
              ),
            ],
          },
        ],
      },
    ],
    related: [
      'mesafeli-satis-sozlesmesi',
      'iade-ve-degisim',
      'teslimat-ve-kargo',
    ],
  };
}
