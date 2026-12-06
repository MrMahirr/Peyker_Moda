import {
  DEFAULT_DELIVERY_ESTIMATE,
  LEGAL_CONTRACTS_VERSION,
} from '../../../common/constants/legal.constants';
import { formatMoneyTr } from '../../../common/utils';
import type { CompanyInfoFields } from '../../settings/company-info.service';
import {
  LEGAL_INTERNAL_PATHS,
  cargoCompanyOrPlaceholder,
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

export function buildShippingPolicy(
  company: CompanyInfoFields,
  shipping: LegalShippingSummary | null,
): LegalDocument {
  const tradeName = fieldOrPlaceholder(company.tradeName, 'Marka Adı');
  const email = emailOrPlaceholder(company.email);
  const phone = phoneOrPlaceholder(company.phone);
  const serviceHours = fieldOrPlaceholder(
    company.customerServiceHours,
    'Çalışma Saatleri',
  );
  const cargoCompany = cargoCompanyOrPlaceholder(company);

  const hasDynamicShipping =
    shipping !== null &&
    Number.isFinite(shipping.shippingCost) &&
    Number.isFinite(shipping.freeShippingThreshold);

  const shippingFeeRows: Array<{ label: string; value: LegalInline[] }> =
    hasDynamicShipping
      ? [
          {
            label: 'Anlaşmalı Kargo Firması',
            value: [cargoCompany],
          },
          {
            label: 'Standart Kargo Ücreti',
            value: [
              text(
                shipping.shippingCost === 0
                  ? 'Ücretsiz'
                  : `${formatMoneyTr(shipping.shippingCost)} (KDV dahil)`,
              ),
            ],
          },
          {
            label: 'Ücretsiz Kargo Eşiği',
            value: [
              text(
                shipping.freeShippingThreshold > 0
                  ? `${formatMoneyTr(shipping.freeShippingThreshold)} ve üzeri siparişlerde ücretsiz kargo`
                  : 'Tüm siparişlerde ücretsiz kargo',
              ),
            ],
          },
        ]
      : [
          {
            label: 'Anlaşmalı Kargo Firması',
            value: [cargoCompany],
          },
          {
            label: 'Kargo Ücreti ve Ücretsiz Kargo Eşiği',
            value: [
              text(
                'Güncel kargo ücreti ve ücretsiz kargo eşiği, sepet ve ödeme özetinde otomatik olarak hesaplanıp sipariş onayından önce açıkça gösterilir.',
              ),
            ],
          },
        ];

  const shippingFeeParagraph: LegalInline[] = hasDynamicShipping
    ? shipping.freeShippingThreshold > 0
      ? [
          text('Anlaşmalı kargo gönderimlerimizde standart kargo bedeli '),
          text(`${formatMoneyTr(shipping.shippingCost)} (KDV dahil) olup, `),
          text(
            `${formatMoneyTr(shipping.freeShippingThreshold)} ve üzeri tüm siparişlerde kargo ücretsizdir.`,
          ),
        ]
      : [
          text(
            'Anlaşmalı kargo gönderimlerimizde tüm siparişler için kargo ücretsizdir.',
          ),
        ]
    : [
        text(
          'Standart kargo ücreti ve ücretsiz kargo eşiği mağaza ayarlarımıza göre güncel tutulur; sepetinizdeki tutara göre geçerli kargo bedeli ödeme adımında net olarak görüntülenir.',
        ),
      ];

  return {
    slug: 'teslimat-ve-kargo',
    eyebrow: 'Kargo ve Lojistik',
    title: 'Teslimat ve Kargo Bilgileri',
    description:
      'Sipariş hazırlık süreleri, güncel kargo ücretlendirme koşulları, teslimat bölgeleri ve kargo takibi.',
    version: LEGAL_CONTRACTS_VERSION,
    sections: [
      {
        id: 'kargo-ucretleri',
        title: '1. Kargo Ücreti ve Ücretsiz Kargo Koşulları',
        blocks: [
          {
            type: 'paragraph',
            content: [
              tradeName,
              text(
                ' çevrimiçi mağazasından verdiğiniz siparişler özenle paketlenerek anlaşmalı kargo firmamız (',
              ),
              cargoCompany,
              text(
                ") aracılığıyla Türkiye'nin dört bir yanına güvenle ulaştırılır.",
              ),
            ],
          },
          {
            type: 'paragraph',
            content: shippingFeeParagraph,
          },
          {
            type: 'table',
            caption: 'Güncel Gönderim Tarifesi',
            rows: shippingFeeRows,
          },
          {
            type: 'paragraph',
            content: [
              text(
                'Kupon veya kampanya indirimlerinin uygulandığı siparişlerde ücretsiz kargo eşiği, sepet hesaplama servisi tarafından indirim sonrası güncel tutar üzerinden değerlendirilir.',
              ),
            ],
          },
        ],
      },
      {
        id: 'hazirlik-ve-teslim-suresi',
        title: '2. Sipariş Hazırlık ve Teslimat Süreleri',
        blocks: [
          {
            type: 'list',
            ordered: false,
            items: [
              [text(DEFAULT_DELIVERY_ESTIMATE)],
              [
                text(
                  'Resmî tatiller, hafta sonları ve yoğun kampanya dönemlerinde kargoya teslim süresi kısa süreli değişkenlik gösterebilir.',
                ),
              ],
              [
                text(
                  'Kargo firmasına teslim edilen gönderiler, teslimat adresinin merkez veya taşra konumuna bağlı olarak ortalama 1–4 iş günü içinde adresinize ulaştırılır.',
                ),
              ],
            ],
          },
        ],
      },
      {
        id: 'teslimat-bolgesi',
        title: '3. Teslimat Bölgeleri',
        blocks: [
          {
            type: 'paragraph',
            content: [
              text(
                'Teslimatlarımız anlaşmalı kargo firmalarının dağıtım ağı kapsamında Türkiye Cumhuriyeti sınırları içerisindeki tüm il ve ilçelere yapılmaktadır. Mobil dağıtım alanı kapsamındaki yerleşim yerlerinde kargo firmasının haftalık dağıtım günleri geçerlidir.',
              ),
            ],
          },
        ],
      },
      {
        id: 'kargo-takibi',
        title: '4. Kargo ve Sipariş Takibi',
        blocks: [
          {
            type: 'paragraph',
            content: [
              text(
                'Siparişiniz kargoya verildiğinde kargo takip numaranız e-posta ile paylaşılır ve üye hesabınızdaki “Siparişlerim” sekmesinde görünür. Ayrıca sitemizdeki ',
              ),
              legalLink('Sipariş Takibi', LEGAL_INTERNAL_PATHS.SIPARIS_TAKIP),
              text(
                ' sayfasından sipariş numaranız ve telefon numaranızla güncel durumu anlık olarak sorgulayabilirsiniz.',
              ),
            ],
          },
        ],
      },
      {
        id: 'teslimat-kontrolu',
        title: '5. Teslimat Anında Kontrol ve Adreste Bulunmama',
        blocks: [
          {
            type: 'list',
            ordered: false,
            items: [
              [
                text(
                  'Kargonuzu teslim alırken dış ambalajda yırtılma, ıslanma, ezilme veya açılma olup olmadığını kargo görevlisinin yanında kontrol ediniz.',
                ),
              ],
              [
                text(
                  'Hasarlı veya açılmış paketleri teslim almayarak kargo görevlisine Hasar Tespit Tutanağı düzenletiniz ve durumu aynı gün müşteri hizmetlerimize bildiriniz.',
                ),
              ],
              [
                text(
                  'Teslimat sırasında adreste bulunmamanız halinde kargo firması bilgilendirme notu bırakarak paketi en yakın şubede belirli bir süre bekletir; bu süre içinde teslim alınmayan gönderiler satıcıya iade edilir.',
                ),
              ],
            ],
          },
        ],
      },
      {
        id: 'kargo-destek',
        title: '6. Teslimat Desteği',
        blocks: [
          {
            type: 'paragraph',
            content: [
              text(
                'Teslimatınızla ilgili her türlü soru veya adres güncelleme talebiniz için ',
              ),
              serviceHours,
              text(' saatleri arasında '),
              phone,
              text(' numaralı telefon veya '),
              email,
              text(' e-posta adresi üzerinden bize ulaşabilirsiniz.'),
            ],
          },
        ],
      },
    ],
    related: ['iade-ve-degisim', 'mesafeli-satis-sozlesmesi', 'sss'],
  };
}
