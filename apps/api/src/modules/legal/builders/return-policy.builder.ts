import { LEGAL_CONTRACTS_VERSION } from '../../../common/constants/legal.constants';
import type { CompanyInfoFields } from '../../settings/company-info.service';
import {
  WITHDRAWAL_EXCEPTIONS_SUMMARY_TEXT,
  WITHDRAWAL_USE_LIABILITY_TEXT,
  buildReturnShippingInlines,
  cargoCompanyOrPlaceholder,
  emailOrPlaceholder,
  fieldOrPlaceholder,
  phoneOrPlaceholder,
  returnAddressOrPlaceholder,
  returnShippingPolicyOrPlaceholder,
  text,
} from '../legal.formatters';
import type { LegalDocument } from '../legal.types';

export function buildReturnPolicy(company: CompanyInfoFields): LegalDocument {
  const tradeName = fieldOrPlaceholder(company.tradeName, 'Marka Adı');
  const email = emailOrPlaceholder(company.email);
  const phone = phoneOrPlaceholder(company.phone);
  const returnAddress = returnAddressOrPlaceholder(company);
  const serviceHours = fieldOrPlaceholder(
    company.customerServiceHours,
    'Çalışma Saatleri',
  );

  return {
    slug: 'iade-ve-degisim',
    eyebrow: 'Satış Sonrası Destek',
    title: 'İade ve Değişim Politikası',
    description:
      '14 gün cayma hakkı, kolay iade adımları, bedel iadesi süreçleri ve değişim koşulları.',
    version: LEGAL_CONTRACTS_VERSION,
    sections: [
      {
        id: 'cayma-hakki-suresi',
        title: '1. 14 Gün İçinde Cayma ve İade Hakkı',
        blocks: [
          {
            type: 'paragraph',
            content: [
              tradeName,
              text(
                ' olarak alışveriş deneyiminizden memnun kalmanızı önemsiyoruz. 6502 sayılı Tüketicinin Korunması Hakkında Kanun ve Mesafeli Sözleşmeler Yönetmeliği kapsamındaki tüm iade ve değişim süreçlerinizi aşağıda açıkça paylaşıyoruz.',
              ),
            ],
          },
          {
            type: 'paragraph',
            content: [
              text(
                'Siparişinizi teslim aldığınız tarihten itibaren 14 (on dört) gün içerisinde hiçbir gerekçe göstermeksizin ve cezai şart ödemeksizin iade talebinde bulunabilirsiniz. Tek siparişte birden fazla ürünün farklı günlerde teslim edilmesi hâlinde 14 günlük süre son ürünün teslim alındığı tarihten itibaren başlar.',
              ),
            ],
          },
        ],
      },
      {
        id: 'iade-kosullari',
        title: '2. İade Edilecek Ürünlerde Sorumluluk ve Paketleme',
        blocks: [
          {
            type: 'paragraph',
            content: [text(WITHDRAWAL_USE_LIABILITY_TEXT)],
          },
          {
            type: 'list',
            ordered: false,
            items: [
              [
                text(
                  'Ürünün varsa aksesuarları, kemeri, koruyucu kılıfı ve promosyon parçalarıyla birlikte eksiksiz olarak paketlenmesi rica olunur.',
                ),
              ],
              [
                text(
                  'Fatura veya sipariş numarası bilgisinin iade paketinin içine ya da iade talebine eklenmesi işlemlerin hızlanmasına yardımcı olur.',
                ),
              ],
              buildReturnShippingInlines(company),
            ],
          },
        ],
      },
      {
        id: 'iade-sureci',
        title: '3. Adım Adım İade Süreci',
        blocks: [
          {
            type: 'list',
            ordered: true,
            items: [
              [
                text(
                  'Hesabınızdaki “Profilim → Siparişlerim” bölümünden ilgili sipariş için iade talebi oluşturun veya ',
                ),
                email,
                text(
                  ' e-posta adresine sipariş numaranızla bildirim gönderin.',
                ),
              ],
              [
                text(
                  'Talebiniz müşteri hizmetlerimiz tarafından incelendikten sonra iade gönderim detayları tarafınıza iletilir.',
                ),
              ],
              [
                text(
                  'Cayma bildiriminizi ilettiğiniz tarihten itibaren en geç 10 (on) gün içinde ürünü güvenli biçimde paketleyerek aşağıdaki iade adresine gönderin.',
                ),
              ],
              [
                text(
                  'Ürün depomuza ulaşıp incelendikten sonra bedel iadesi süreci tamamlanır.',
                ),
              ],
            ],
          },
          {
            type: 'table',
            caption: 'İade Gönderim ve İletişim Bilgileri',
            rows: [
              { label: 'İade Adresi', value: [returnAddress] },
              {
                label: 'Anlaşmalı Kargo Firması',
                value: [cargoCompanyOrPlaceholder(company)],
              },
              {
                label: 'İade Kargo Koşulu',
                value: [returnShippingPolicyOrPlaceholder(company)],
              },
              { label: 'E-posta', value: [email] },
              { label: 'Telefon', value: [phone] },
              { label: 'Müşteri Hizmetleri Saatleri', value: [serviceHours] },
            ],
          },
        ],
      },
      {
        id: 'bedel-iadesi',
        title: '4. Ödeme İadesi ve Süresi',
        blocks: [
          {
            type: 'paragraph',
            content: [
              text(
                'Cayma bildiriminizin tarafımıza ulaşmasını izleyen en geç 14 (on dört) gün içinde, varsa standart teslimat masrafları dahil tahsil edilen tüm ödemeler satın alma sırasında kullandığınız ödeme aracına uygun olarak ve tek seferde iade edilir.',
              ),
            ],
          },
          {
            type: 'list',
            ordered: false,
            items: [
              [
                text(
                  'Kredi / Banka Kartı Ödemeleri: İade tutarı ödeme kuruluşu iyzico üzerinden doğrudan işlem yaptığınız karta aktarılır. Tutarın kart ekstrenize veya hesabınıza yansıması bankanızın işlem süresine bağlı olarak birkaç iş günü sürebilir.',
                ),
              ],
              [
                text(
                  'Taksitli Ödemeler: Tutar bankaya tek seferde iade edilir; bankanız bu tutarı kartınıza taksit sayısınca veya kendi politikasına göre yansıtır.',
                ),
              ],
              [
                text(
                  'Kapıda Ödeme / Havale: İade tutarı, bildireceğiniz size ait banka IBAN hesabına havale/EFT yoluyla aktarılır.',
                ),
              ],
            ],
          },
        ],
      },
      {
        id: 'degisim-kosullari',
        title: '5. Beden veya Renk Değişimi',
        blocks: [
          {
            type: 'paragraph',
            content: [
              text(
                'Teslimat tarihinden itibaren 14 gün içerisinde stoklarda mevcut olan farklı bir beden veya renk ile değişim talebinde bulunabilirsiniz. Değişim talepleriniz için ',
              ),
              email,
              text(' adresine veya '),
              phone,
              text(
                ' numaralı müşteri hizmetleri hattımıza sipariş numaranızı ve talep ettiğiniz bedeni iletmeniz yeterlidir.',
              ),
            ],
          },
        ],
      },
      {
        id: 'iade-kapsami-disi',
        title: '6. İade ve Cayma Hakkı Kapsamı Dışındaki Ürünler',
        blocks: [
          {
            type: 'paragraph',
            content: [text(WITHDRAWAL_EXCEPTIONS_SUMMARY_TEXT)],
          },
        ],
      },
      {
        id: 'ayipli-hasarli-urun',
        title: '7. Kusurlu veya Hasarlı Ürün Teslimatı',
        blocks: [
          {
            type: 'paragraph',
            content: [
              text(
                'Pakette taşıma kaynaklı dış hasar görürseniz kargo görevlisine hasar tespit tutanağı tutturarak paketi teslim almayınız. Teslimat sonrasında üretim hatası veya yanlış ürün gönderimi fark ederseniz en kısa sürede müşteri hizmetlerimizle iletişime geçiniz; bu durumlarda tüm iade ve yeniden gönderim kargo masrafları tarafımızca karşılanır.',
              ),
            ],
          },
        ],
      },
    ],
    related: [
      'mesafeli-satis-sozlesmesi',
      'on-bilgilendirme-formu',
      'teslimat-ve-kargo',
      'sss',
    ],
  };
}
