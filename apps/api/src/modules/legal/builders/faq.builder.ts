import {
  DEFAULT_DELIVERY_ESTIMATE,
  LEGAL_CONTRACTS_VERSION,
} from '../../../common/constants/legal.constants';
import { formatMoneyTr } from '../../../common/utils';
import type { CompanyInfoFields } from '../../settings/company-info.service';
import {
  LEGAL_INTERNAL_PATHS,
  WITHDRAWAL_EXCEPTIONS_SUMMARY_TEXT,
  WITHDRAWAL_USE_LIABILITY_TEXT,
  emailOrPlaceholder,
  fieldOrPlaceholder,
  legalLink,
  phoneOrPlaceholder,
  text,
} from '../legal.formatters';
import type {
  LegalDocument,
  LegalInline,
  LegalShippingSummary,
} from '../legal.types';

export function buildFaqDocument(
  company: CompanyInfoFields,
  shipping: LegalShippingSummary | null,
): LegalDocument {
  const email = emailOrPlaceholder(company.email);
  const phone = phoneOrPlaceholder(company.phone);
  const serviceHours = fieldOrPlaceholder(
    company.customerServiceHours,
    'Çalışma Saatleri',
  );

  const hasDynamicShipping =
    shipping !== null &&
    Number.isFinite(shipping.shippingCost) &&
    Number.isFinite(shipping.freeShippingThreshold);

  const shippingAnswer: LegalInline[] = hasDynamicShipping
    ? shipping.freeShippingThreshold > 0
      ? [
          text(
            `Standart kargo ücreti ${formatMoneyTr(shipping.shippingCost)} (KDV dahil) olup, ${formatMoneyTr(shipping.freeShippingThreshold)} ve üzeri siparişlerde kargo ücretsizdir. Güncel kargo tutarı sepet ve ödeme ekranında otomatik olarak hesaplanır.`,
          ),
        ]
      : [
          text(
            'Tüm siparişlerde kargo ücretsizdir. Güncel gönderim bilgisi sepet ve ödeme adımında açıkça gösterilir.',
          ),
        ]
    : [
        text(
          'Güncel kargo ücreti ve ücretsiz kargo eşiği, sepetinize ürün eklediğinizde sepet ve ödeme ekranında otomatik olarak hesaplanıp gösterilir.',
        ),
      ];

  return {
    slug: 'sss',
    eyebrow: 'Yardım Merkezi',
    title: 'Sıkça Sorulan Sorular',
    description:
      'Sipariş, kargo, teslimat, iade, değişim ve ödeme süreçleri hakkında sıkça sorulan sorular.',
    version: LEGAL_CONTRACTS_VERSION,
    sections: [
      {
        id: 'siparis',
        title: 'Sipariş',
        blocks: [
          {
            type: 'faq',
            items: [
              {
                question: 'Nasıl sipariş verebilirim?',
                answer: [
                  text(
                    'Beğendiğiniz ürünün beden ve renk seçeneğini belirleyerek sepetinize ekleyin. Ardından sepet sayfasından ödeme adımına geçip teslimat adresinizi ve ödeme yönteminizi seçerek ',
                  ),
                  legalLink(
                    'Ön Bilgilendirme Formu',
                    LEGAL_INTERNAL_PATHS.ON_BILGILENDIRME,
                  ),
                  text(' ile '),
                  legalLink(
                    'Mesafeli Satış Sözleşmesi',
                    LEGAL_INTERNAL_PATHS.MESAFELI_SATIS,
                  ),
                  text(
                    "'ni onayladıktan sonra siparişinizi tamamlayabilirsiniz.",
                  ),
                ],
              },
              {
                question:
                  'Sipariş sözleşmeme ve faturama nereden ulaşabilirim?',
                answer: [
                  text(
                    "Onayladığınız Mesafeli Satış Sözleşmesi ve Ön Bilgilendirme Formu'na üye hesabınızdaki Siparişlerim sekmesinde yer alan “Sözleşmeyi Görüntüle” bağlantısından ve sipariş onay e-postanızdaki PDF eklerinden ulaşabilirsiniz. Faturanızı da yine Siparişlerim ekranındaki “Fatura” butonundan PDF olarak indirebilirsiniz.",
                  ),
                ],
              },
            ],
          },
        ],
      },
      {
        id: 'kargo-ve-teslimat',
        title: 'Kargo ve Teslimat',
        blocks: [
          {
            type: 'faq',
            items: [
              {
                question:
                  'Kargo ücreti ne kadar ve ücretsiz kargo sınırı nedir?',
                answer: shippingAnswer,
              },
              {
                question:
                  'Siparişim ne zaman kargoya verilir ve kaç günde teslim edilir?',
                answer: [
                  text(
                    `${DEFAULT_DELIVERY_ESTIMATE} Bulunduğunuz şehre bağlı olarak kargo teslimatı ortalama 1–4 iş günü sürer.`,
                  ),
                ],
              },
              {
                question:
                  'Siparişimi ve kargo durumunu nasıl takip edebilirim?',
                answer: [
                  text(
                    'Üye girişi yaptıktan sonra Profilim → Siparişlerim sekmesinden siparişinizin tüm aşamalarını ve kargo takip numaranızı görebilirsiniz. Ayrıca ',
                  ),
                  legalLink(
                    'Sipariş Takibi',
                    LEGAL_INTERNAL_PATHS.SIPARIS_TAKIP,
                  ),
                  text(
                    ' sayfasından sipariş numaranız ve telefon numaranızla da sorgulama yapabilirsiniz.',
                  ),
                ],
              },
            ],
          },
        ],
      },
      {
        id: 'odeme-ve-guvenlik',
        title: 'Ödeme ve Güvenlik',
        blocks: [
          {
            type: 'faq',
            items: [
              {
                question: 'Hangi ödeme yöntemlerini kullanabilirim?',
                answer: [
                  text(
                    'Kredi kartı veya banka kartı ile online ödeme (iyzico güvenli ödeme altyapısı üzerinden) ve aktif olduğu durumlarda kapıda ödeme veya havale/EFT seçenekleriyle alışveriş yapabilirsiniz. Sitede yer alan tüm fiyatlara KDV dahildir.',
                  ),
                ],
              },
              {
                question: 'Kredi kartı bilgilerim sitenizde saklanıyor mu?',
                answer: [
                  text(
                    "Hayır. Kredi veya banka kartı bilgileriniz doğrudan lisanslı ödeme kuruluşu iyzico'nun PCI-DSS standartlarına uygun güvenli ödeme sayfasında işlenir ve hiçbir şekilde sitemizde saklanmaz.",
                  ),
                ],
              },
            ],
          },
        ],
      },
      {
        id: 'iade-ve-degisim',
        title: 'İade ve Değişim',
        blocks: [
          {
            type: 'faq',
            items: [
              {
                question: 'Satın aldığım ürünü kaç gün içinde iade edebilirim?',
                answer: [
                  text(
                    `Ürünü teslim aldığınız tarihten itibaren 14 gün içinde hiçbir gerekçe göstermeden cayma hakkınızı kullanabilirsiniz. ${WITHDRAWAL_USE_LIABILITY_TEXT}`,
                  ),
                ],
              },
              {
                question:
                  'İade ettiğim ürünün ödemesi ne zaman hesabıma yatar?',
                answer: [
                  text(
                    'Cayma bildiriminizin tarafımıza ulaşmasından itibaren en geç 14 gün içinde ödemeniz, alışverişte kullandığınız ödeme aracına uygun şekilde tek seferde iade edilir. Kartlı ödemelerde tutarın ekstrenize yansıması bankanızın işlem süresine göre birkaç iş günü sürebilir.',
                  ),
                ],
              },
              {
                question: 'Beden veya renk değişimi yapabilir miyim?',
                answer: [
                  text(
                    'Evet. Teslimat tarihinden itibaren 14 gün içinde stoklarda mevcut olan farklı bir beden veya renk için değişim talebinde bulunabilirsiniz. Sipariş numaranızla birlikte ',
                  ),
                  email,
                  text(' adresinden veya '),
                  phone,
                  text(' numaralı hattımızdan bize ulaşmanız yeterlidir.'),
                ],
              },
              {
                question:
                  'Hangi ürünlerde iade veya cayma hakkı geçerli değildir?',
                answer: [text(WITHDRAWAL_EXCEPTIONS_SUMMARY_TEXT)],
              },
            ],
          },
        ],
      },
      {
        id: 'iletisim',
        title: 'İletişim',
        blocks: [
          {
            type: 'faq',
            items: [
              {
                question: 'Müşteri hizmetlerinize nasıl ulaşabilirim?',
                answer: [
                  serviceHours,
                  text(' saatleri arasında '),
                  phone,
                  text(' numaralı telefon hattımızdan veya '),
                  email,
                  text(
                    ' e-posta adresimizden destek ekibimize ulaşabilirsiniz.',
                  ),
                ],
              },
            ],
          },
        ],
      },
    ],
    related: ['teslimat-ve-kargo', 'iade-ve-degisim', 'hakkimizda'],
  };
}
