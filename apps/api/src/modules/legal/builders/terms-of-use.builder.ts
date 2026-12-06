import { LEGAL_CONTRACTS_VERSION } from '../../../common/constants/legal.constants';
import type { CompanyInfoFields } from '../../settings/company-info.service';
import {
  emailOrPlaceholder,
  fieldOrPlaceholder,
  text,
} from '../legal.formatters';
import type { LegalDocument } from '../legal.types';

export function buildTermsOfUse(company: CompanyInfoFields): LegalDocument {
  const companyName = fieldOrPlaceholder(
    company.legalName || company.tradeName,
    'Unvan',
  );
  const tradeName = fieldOrPlaceholder(company.tradeName, 'Marka Adı');
  const website = fieldOrPlaceholder(company.websiteUrl, 'İnternet Sitesi');
  const email = emailOrPlaceholder(company.email);

  return {
    slug: 'kullanim-kosullari',
    eyebrow: 'Site Kullanım Esasları',
    title: 'Kullanım Koşulları',
    description:
      'Çevrimiçi mağazamızın kullanımına, üyelik sorumluluklarına, fiyatlandırmaya ve fikri mülkiyet haklarına ilişkin kurallar.',
    version: LEGAL_CONTRACTS_VERSION,
    sections: [
      {
        id: 'genel-hukumler',
        title: '1. Genel Kullanım Esasları',
        blocks: [
          {
            type: 'paragraph',
            content: [
              website,
              text(' alan adlı internet sitesi '),
              companyName,
              text(' (“'),
              tradeName,
              text(
                '”) tarafından işletilmektedir. Siteye erişim sağlayan ve alışveriş yapan tüm kullanıcılar aşağıda yer alan kullanım koşullarını kabul etmiş sayılır.',
              ),
            ],
          },
          {
            type: 'paragraph',
            content: [
              text(
                'Bu internet sitesi üzerinden sunulan ürün inceleme, üyelik ve çevrimiçi alışveriş hizmetleri yalnızca hukuka uygun ve bireysel kullanım amaçlıdır. Kullanıcılar siteyi yürürlükteki Türkiye Cumhuriyeti mevzuatına ve genel ahlak kurallarına uygun biçimde kullanmakla yükümlüdür.',
              ),
            ],
          },
        ],
      },
      {
        id: 'uyelik-ve-hesap-guvenligi',
        title: '2. Üyelik ve Hesap Güvenliği',
        blocks: [
          {
            type: 'list',
            ordered: false,
            items: [
              [
                text(
                  'Üyelik sırasında paylaşılan ad, soyad, e-posta, telefon ve teslimat adresi bilgilerinin doğru ve güncel olması kullanıcının sorumluluğundadır.',
                ),
              ],
              [
                text(
                  'Hesap şifresinin gizliliğini korumak ve üçüncü kişilerle paylaşmamak üyeye aittir. Hesabınız üzerinden yetkisiz bir işlem yapıldığını fark ederseniz derhâl bizimle iletişime geçiniz.',
                ),
              ],
              [
                tradeName,
                text(
                  ', gerçeğe aykırı bilgi verilmesi veya kötüye kullanım tespit edilmesi halinde ilgili üyeliği askıya alma ya da sonlandırma hakkını saklı tutar.',
                ),
              ],
            ],
          },
        ],
      },
      {
        id: 'urun-ve-fiyatlandirma',
        title: '3. Ürün Bilgileri, Stok ve Fiyatlandırma',
        blocks: [
          {
            type: 'paragraph',
            content: [
              text(
                'Sitede listelenen tüm ürün fiyatları Türk Lirası (TRY) cinsinden ve yürürlükteki KDV dâhil olarak gösterilir. Ürün görselleri gerçeğe en yakın tonlarda sunulmaya özen gösterilmekle birlikte, ekran kalibrasyonuna bağlı küçük renk tonu farklılıkları yaşanabilir.',
              ),
            ],
          },
          {
            type: 'paragraph',
            content: [
              text(
                'Sipariş onay anındaki sepet hesaplaması esas alınır. Açık sistem veya dizgi hatasından kaynaklanan fahiş fiyat yanlışlıklarında sipariş onaylanmadan ya da bilgilendirme yapılarak iptal edilebilir ve tahsil edilmiş tutar varsa eksiksiz iade edilir.',
              ),
            ],
          },
        ],
      },
      {
        id: 'fikri-mulkiyet',
        title: '4. Fikri ve Sınai Mülkiyet Hakları',
        blocks: [
          {
            type: 'paragraph',
            content: [
              tradeName,
              text(
                ' markası, logosu, özgün ürün fotoğrafları, tasarımlar, metinler, sayfa düzeni ve yazılım bileşenleri üzerindeki tüm fikri ve sınai mülkiyet hakları ',
              ),
              companyName,
              text(
                "'a veya ilgili lisans sahiplerine aittir. Yazılı izin alınmaksızın ticari amaçla kopyalanamaz, çoğaltılamaz veya başka mecralarda yayımlanamaz.",
              ),
            ],
          },
        ],
      },
      {
        id: 'yasakli-kullanimlar',
        title: '5. Yasaklı Kullanımlar',
        blocks: [
          {
            type: 'list',
            ordered: false,
            items: [
              [
                text(
                  'Site altyapısına aşırı yük bindirecek otomatik veri çekme (scraping), bot veya saldırı girişimlerinde bulunmak,',
                ),
              ],
              [
                text(
                  'Diğer kullanıcıların kişisel verilerine veya hesaplarına yetkisiz erişim sağlamaya çalışmak,',
                ),
              ],
              [
                text(
                  'Site içeriğini veya ödeme akışını manipüle etmeye yönelik yazılım ya da yöntemler kullanmak.',
                ),
              ],
            ],
          },
        ],
      },
      {
        id: 'sorumluluk-sinirlari',
        title: '6. Hizmet Sürekliliği ve Üçüncü Taraf Bağlantıları',
        blocks: [
          {
            type: 'paragraph',
            content: [
              text(
                'Planlı bakım çalışmaları, internet altyapısı kaynaklı kesintiler veya mücbir sebepler dolayısıyla siteye geçici erişim aksaklıkları yaşanabilir. Siteden verilen sosyal medya veya harita bağlantıları ilgili üçüncü taraf platformların kendi koşullarına tabidir.',
              ),
            ],
          },
        ],
      },
      {
        id: 'degisiklik-ve-uyusmazlik',
        title: '7. Değişiklikler, İletişim ve Yetkili Merci',
        blocks: [
          {
            type: 'paragraph',
            content: [
              tradeName,
              text(
                ', bu Kullanım Koşullarını güncel mevzuat ve operasyon ihtiyaçlarına göre güncelleme hakkını saklı tutar; güncel metin yürürlük tarihi ile bu sayfada yayımlanır. İşbu koşulların uygulanmasında Türk hukuku geçerlidir. Sorularınız için ',
              ),
              email,
              text(' adresinden bizimle iletişime geçebilirsiniz.'),
            ],
          },
        ],
      },
    ],
    related: [
      'gizlilik-politikasi',
      'kvkk-aydinlatma-metni',
      'mesafeli-satis-sozlesmesi',
    ],
  };
}
