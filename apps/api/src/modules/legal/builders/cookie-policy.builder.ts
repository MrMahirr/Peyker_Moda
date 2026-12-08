import { LEGAL_CONTRACTS_VERSION } from '../../../common/constants/legal.constants';
import type { CompanyInfoFields } from '../../settings/company-info.service';
import {
  LEGAL_INTERNAL_PATHS,
  emailOrPlaceholder,
  fieldOrPlaceholder,
  legalLink,
  strong,
  text,
} from '../legal.formatters';
import type { LegalDocument } from '../legal.types';

export function buildCookiePolicy(company: CompanyInfoFields): LegalDocument {
  const tradeName = fieldOrPlaceholder(company.tradeName, 'Marka Adı');
  const email = emailOrPlaceholder(company.email);
  const website = fieldOrPlaceholder(company.websiteUrl, 'İnternet Sitesi');

  return {
    slug: 'cerez-politikasi',
    eyebrow: 'KVKK Çerez Uygulamaları Rehberi',
    title: 'Çerez Politikası',
    description:
      'Çevrimiçi mağazamızda kullanılan çerezler, tarayıcı depolama teknolojileri ve tercihlerinizi nasıl yönetebileceğiniz hakkında şeffaf bilgilendirme.',
    version: LEGAL_CONTRACTS_VERSION,
    sections: [
      {
        id: 'cerez-nedir',
        title: '1. Çerez ve Tarayıcı Depolama Teknolojileri Nedir?',
        blocks: [
          {
            type: 'paragraph',
            content: [
              text('Bu Çerez Politikası, '),
              tradeName,
              text(' ('),
              website,
              text(
                ') internet sitesini ziyaret ettiğinizde tarayıcınızda kullanılan çerezler ve yerel depolama (localStorage / sessionStorage) mekanizmaları hakkında sizi bilgilendirmek amacıyla hazırlanmıştır.',
              ),
            ],
          },
          {
            type: 'paragraph',
            content: [
              text(
                'Çerezler (cookies), bir web sitesini ziyaret ettiğinizde tarayıcınız aracılığıyla cihazınıza kaydedilen küçük boyutlu metin dosyalarıdır. Benzer şekilde localStorage ve sessionStorage gibi modern tarayıcı depolama alanları, sepetinizin korunması veya oturum durumunuzun sürdürülmesi gibi temel site işlevlerini sağlamak için kullanılır.',
              ),
            ],
          },
        ],
      },
      {
        id: 'mevcut-kullanim-durumu',
        title: '2. Sitemizdeki Güncel Kullanım Durumu',
        blocks: [
          {
            type: 'note',
            content: [
              strong('Şeffaflık Beyanı: '),
              text(
                'Sitemizde mevcut durumda YALNIZCA sitenin çalışması için kesinlikle gerekli olan zorunlu çerezler ve temel tarayıcı depolama kayıtları (localStorage / sessionStorage) kullanılmaktadır. Herhangi bir üçüncü taraf analitik aracı, reklam pikseli veya pazarlama takip çerezi aktif değildir.',
              ),
            ],
          },
          {
            type: 'paragraph',
            content: [
              text(
                'Mevcut teknik uygulamada tarayıcınızda yalnızca şu temel kayıtlar tutulur:',
              ),
            ],
          },
          {
            type: 'itemsTable',
            columns: [
              'Kayıt / Teknoloji',
              'Depolama Türü',
              'Kullanım Amacı',
              'Kategori',
            ],
            rows: [
              [
                'accessToken & user',
                'localStorage',
                'Üye girişi yaptığınızda oturumunuzun sürdürülmesi ve profil/sipariş ekranlarına erişim.',
                'Zorunlu',
              ],
              [
                'Sepet ve kupon kayıtları',
                'localStorage',
                'Sepetinize eklediğiniz ürünlerin ve uygulanan kupon kodunun sayfa yenilemelerinde korunması.',
                'Zorunlu',
              ],
              [
                'peyker_cookie_consent_v1',
                'localStorage',
                'Çerez tercih bildiriminize verdiğiniz yanıtın ve karar sürümünün hatırlanması.',
                'Zorunlu',
              ],
              [
                'redirectAfterLogin & bekleyen ödeme kaydı',
                'sessionStorage',
                'Giriş sonrası doğru sayfaya yönlendirme ve kart ödemesi dönüşünde sipariş durumunun kontrolü.',
                'Zorunlu',
              ],
            ],
            footer: [],
          },
        ],
      },
      {
        id: 'cerez-kategorileri',
        title: '3. Çerez Kategorileri',
        blocks: [
          {
            type: 'paragraph',
            content: [
              text(
                'Çerez tercih yönetim panelimizde aşağıdaki dört kategori yer almaktadır. Zorunlu kategori dışındaki tüm kategoriler varsayılan olarak kapalıdır ve ileride ilgili bir teknoloji devreye alınırsa yalnızca açık onayınızla çalıştırılır:',
              ),
            ],
          },
          {
            type: 'itemsTable',
            columns: [
              'Kategori',
              'Açıklama',
              'Mevcut Durum',
              'Onay Gereksinimi',
            ],
            rows: [
              [
                'Zorunlu Çerezler ve Depolama',
                'Sepet yönetimi, oturum güvenliği, ödeme yönlendirmesi ve tercih kaydı gibi temel işlevler için gereklidir.',
                'Aktif',
                'Sitenin çalışması için zorunludur; kapatılamaz.',
              ],
              [
                'İşlevsel Çerezler',
                'Dil, görünüm veya kişiselleştirilmiş arayüz ayarlarının hatırlanması için kullanılır.',
                'Şu an kullanılmıyor',
                'İsteğe bağlı (Açık rıza gerekir).',
              ],
              [
                'Analitik / Performans Çerezleri',
                'Ziyaretçi trafiğini ve sayfa performansını toplu istatistiklerle ölçmek için kullanılır.',
                'Şu an kullanılmıyor',
                'İsteğe bağlı (Açık rıza gerekir).',
              ],
              [
                'Pazarlama / Reklam Çerezleri',
                'İlgi alanlarına göre kampanya veya reklam gösterimi amacıyla kullanılır.',
                'Şu an kullanılmıyor',
                'İsteğe bağlı (Açık rıza gerekir).',
              ],
            ],
            footer: [],
          },
        ],
      },
      {
        id: 'odeme-ucuncu-taraf',
        title: '4. Ödeme ve Google ile Giriş Sırasında Üçüncü Taraf Hizmetleri',
        blocks: [
          {
            type: 'list',
            ordered: false,
            items: [
              [
                strong('Kartla Ödeme (iyzico): '),
                text(
                  "Kredi veya banka kartıyla ödeme yapmayı seçtiğinizde iyzico'nun güvenli ödeme sayfasına yönlendirilirsiniz. Bu aşamada ödeme güvenliği ve 3D Secure doğrulaması için iyzico tarafından yerleştirilen çerezler iyzico'nun kendi gizlilik ve çerez politikalarına tabidir.",
                ),
              ],
              [
                strong('Google ile Giriş: '),
                text(
                  "Giriş veya kayıt sayfaları açıldığında Google kimlik doğrulama betiği (Google Identity Services) yüklenir; Google ile oturum açma seçeneğini kullandığınızda Google kendi oturum ve çerez mekanizmalarını uygulayabilir. Bu kapsamda işlenen veriler Google'ın kendi gizlilik ve çerez politikalarına tabidir.",
                ),
              ],
            ],
          },
        ],
      },
      {
        id: 'tercih-yonetimi',
        title: '5. Çerez Tercihlerinizi Nasıl Yönetebilirsiniz?',
        blocks: [
          {
            type: 'paragraph',
            content: [
              text(
                'Sitemizin alt bölümünde (footer) yer alan “Çerez Tercihleri” bağlantısına veya bu sayfadaki tercih yönetimi butonuna tıklayarak onay ayarlarınızı dilediğiniz zaman güncelleyebilirsiniz. Ayrıca tarayıcınızın gizlilik ayarları üzerinden mevcut çerezleri ve site verilerini temizleyebilirsiniz. Zorunlu depolamanın engellenmesi halinde sepet ve üyelik oturumu gibi temel özellikler beklendiği gibi çalışmayabilir.',
              ),
            ],
          },
        ],
      },
      {
        id: 'iletisim',
        title: '6. İletişim ve KVKK',
        blocks: [
          {
            type: 'paragraph',
            content: [
              text(
                'Çerezler aracılığıyla işlenebilecek kişisel verileriniz ve KVKK madde 11 kapsamındaki haklarınız hakkında detaylı bilgi için ',
              ),
              legalLink('KVKK Aydınlatma Metni', LEGAL_INTERNAL_PATHS.KVKK),
              text(' sayfamızı inceleyebilir, sorularınız için '),
              email,
              text(' adresinden bize ulaşabilirsiniz.'),
            ],
          },
        ],
      },
    ],
    related: ['kvkk-aydinlatma-metni', 'gizlilik-politikasi'],
  };
}
