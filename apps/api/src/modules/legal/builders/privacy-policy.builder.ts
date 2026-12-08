import { LEGAL_CONTRACTS_VERSION } from '../../../common/constants/legal.constants';
import type { CompanyInfoFields } from '../../settings/company-info.service';
import {
  LEGAL_INTERNAL_PATHS,
  emailOrPlaceholder,
  fieldOrPlaceholder,
  legalLink,
  text,
} from '../legal.formatters';
import type { LegalDocument } from '../legal.types';

export function buildPrivacyPolicy(company: CompanyInfoFields): LegalDocument {
  const controllerName = fieldOrPlaceholder(
    company.legalName || company.tradeName,
    'Unvan',
  );
  const tradeName = fieldOrPlaceholder(company.tradeName, 'Marka Adı');
  const email = emailOrPlaceholder(company.email);
  const website = fieldOrPlaceholder(company.websiteUrl, 'İnternet Sitesi');

  return {
    slug: 'gizlilik-politikasi',
    eyebrow: 'Gizlilik ve Veri Güvenliği',
    title: 'Gizlilik Politikası',
    description:
      'Çevrimiçi mağazamızı ziyaret ederken ve alışveriş yaparken bilgilerinizin nasıl korunduğuna dair temel gizlilik ilkelerimiz.',
    version: LEGAL_CONTRACTS_VERSION,
    sections: [
      {
        id: 'kapsam',
        title: '1. Politikanın Kapsamı',
        blocks: [
          {
            type: 'paragraph',
            content: [
              controllerName,
              text(' (“'),
              tradeName,
              text('”) olarak '),
              website,
              text(
                ' adresindeki çevrimiçi mağazamızı kullanan tüm ziyaretçilerimizin ve müşterilerimizin gizliliğini korumayı temel sorumluluğumuz kabul ediyoruz.',
              ),
            ],
          },
          {
            type: 'paragraph',
            content: [
              text(
                'Bu Gizlilik Politikası; sitemizi ziyaret ettiğinizde, üye olduğunuzda, sipariş oluşturduğunuzda veya müşteri hizmetlerimizle iletişime geçtiğinizde paylaştığınız bilgilerin gizliliğini ve güvenliğini sağlamak amacıyla uygulanan teknik ve idari ilkeleri açıklar. Kişisel verilerin işlenmesine dair 6698 sayılı Kanun kapsamındaki ayrıntılı bilgilendirme ',
              ),
              legalLink('KVKK Aydınlatma Metni', LEGAL_INTERNAL_PATHS.KVKK),
              text(' sayfasında yer almaktadır.'),
            ],
          },
        ],
      },
      {
        id: 'toplanan-bilgiler',
        title: '2. İşlenen Bilgiler',
        blocks: [
          {
            type: 'list',
            ordered: false,
            items: [
              [
                text(
                  'Hesap ve İletişim Bilgileri: Üyelik veya sipariş esnasında beyan ettiğiniz ad, soyad, e-posta adresi, telefon numarası ve teslimat/fatura adresleri.',
                ),
              ],
              [
                text(
                  'Alışveriş Kayıtları: Sipariş içeriği, seçilen varyantlar, tutar, kupon kullanımı, teslimat ve iade kayıtları.',
                ),
              ],
              [
                text(
                  'Teknik Güvenlik Verileri: Yetkisiz erişimi engellemek ve yasal kayıt yükümlülüklerini yerine getirmek için tutulan oturum ve işlem güvenliği günlükleri.',
                ),
              ],
            ],
          },
        ],
      },
      {
        id: 'odeme-guvenligi',
        title: '3. Ödeme ve Kart Bilgilerinin Güvenliği',
        blocks: [
          {
            type: 'paragraph',
            content: [
              text(
                "Sitemizdeki tüm veri iletişimi SSL/TLS şifreleme protokolü ile korunmaktadır. Kredi kartı veya banka kartı ile gerçekleştirilen ödemelerde kart numaranız, son kullanma tarihiniz ve güvenlik kodunuz (CVV) doğrudan lisanslı ödeme kuruluşu iyzico'nun PCI-DSS uyumlu güvenli ödeme sayfasında işlenir; hiçbir aşamada sunucularımızda kaydedilmez veya saklanmaz.",
              ),
            ],
          },
        ],
      },
      {
        id: 'bilgi-paylasimi',
        title: '4. Üçüncü Taraflarla Paylaşım İlkeleri',
        blocks: [
          {
            type: 'paragraph',
            content: [
              text(
                'Müşteri bilgileriniz hiçbir koşulda üçüncü kişilere satılmaz veya kiralanmaz. Verileriniz yalnızca siparişin yerine getirilmesi için zorunlu olan iş ortaklarıyla (anlaşmalı kargo şirketleri, ödeme kuruluşu iyzico, barındırma ve bildirim e-posta altyapısı) ve kanuni zorunluluk halinde yetkili kamu mercileriyle sınırlı ölçüde paylaşılır.',
              ),
            ],
          },
        ],
      },
      {
        id: 'ticari-iletiler',
        title: '5. Ticari Elektronik İletiler',
        blocks: [
          {
            type: 'paragraph',
            content: [
              text(
                'Kampanya, indirim ve yeni ürün duyuruları yalnızca 6563 sayılı Elektronik Ticaretin Düzenlenmesi Hakkında Kanun uyarınca açık onay vermiş olan kullanıcılara gönderilir. Profil sayfanızdaki iletişim tercihi anahtarından onayınızı dilediğiniz anda tek tıkla geri çekebilirsiniz.',
              ),
            ],
          },
        ],
      },
      {
        id: 'cocuklarin-gizliligi',
        title: '6. Reşit Olmayan Kullanıcılar',
        blocks: [
          {
            type: 'paragraph',
            content: [
              text(
                'Çevrimiçi mağazamız 18 yaş ve üzeri kişilerin kullanımı için tasarlanmıştır. 18 yaşından küçük kişilere ait kişisel verilerin bilerek toplanması amaçlanmamaktadır.',
              ),
            ],
          },
        ],
      },
      {
        id: 'guncellemeler-ve-iletisim',
        title: '7. Politika Güncellemeleri ve İletişim',
        blocks: [
          {
            type: 'paragraph',
            content: [
              text(
                'Mevzuat değişiklikleri veya hizmet güncellemeleri doğrultusunda bu Gizlilik Politikası zaman zaman revize edilebilir; güncel sürüm yürürlük tarihiyle birlikte bu sayfada yayımlanır. Gizlilik uygulamalarımıza dair her türlü soru için ',
              ),
              email,
              text(' adresinden bizimle iletişime geçebilirsiniz.'),
            ],
          },
        ],
      },
    ],
    related: [
      'kvkk-aydinlatma-metni',
      'cerez-politikasi',
      'kullanim-kosullari',
    ],
  };
}
