import { LEGAL_CONTRACTS_VERSION } from '../../../common/constants/legal.constants';
import type { CompanyInfoFields } from '../../settings/company-info.service';
import {
  buildSellerRows,
  emailOrPlaceholder,
  fieldOrPlaceholder,
  fullAddressOrPlaceholder,
  text,
} from '../legal.formatters';
import type { LegalDocument, LegalInline } from '../legal.types';

export function buildKvkkNotice(company: CompanyInfoFields): LegalDocument {
  const controllerName = fieldOrPlaceholder(
    company.legalName || company.tradeName,
    'Unvan',
  );
  const tradeName = fieldOrPlaceholder(company.tradeName, 'Marka Adı');
  const email = emailOrPlaceholder(company.email);
  const kepTrimmed = company.kepAddress?.trim() || '';
  const fullAddress = fullAddressOrPlaceholder(company);

  const applicationRows: Array<{ label: string; value: LegalInline[] }> = [
    { label: 'E-posta ile Başvuru', value: [email] },
    ...(kepTrimmed ? [{ label: 'KEP Adresi', value: [text(kepTrimmed)] }] : []),
    { label: 'Yazılı Başvuru Adresi', value: [fullAddress] },
  ];

  return {
    slug: 'kvkk-aydinlatma-metni',
    eyebrow: '6698 Sayılı KVKK Madde 10',
    title: 'KVKK Aydınlatma Metni',
    description:
      'Kişisel verilerinizin veri sorumlusu sıfatıyla hangi amaçlarla, hangi hukuki sebeplere dayanarak işlendiği ve haklarınız hakkında bilgilendirme.',
    version: LEGAL_CONTRACTS_VERSION,
    sections: [
      {
        id: 'veri-sorumlusu',
        title: '1. Veri Sorumlusunun Kimliği',
        blocks: [
          {
            type: 'paragraph',
            content: [
              controllerName,
              text(' (“'),
              tradeName,
              text(
                '” veya “Veri Sorumlusu”) olarak, 6698 sayılı Kişisel Verilerin Korunması Kanunu (“KVKK”) uyarınca kişisel verilerinizin güvenliğine ve şeffaf biçimde işlenmesine özen gösteriyoruz.',
              ),
            ],
          },
          {
            type: 'paragraph',
            content: [
              text(
                'Kişisel verileriniz, aşağıda bilgileri yer alan Veri Sorumlusu tarafından KVKK ve ilgili ikincil düzenlemelere uygun şekilde işlenmektedir.',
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
        id: 'islenen-veri-kategorileri',
        title: '2. İşlenen Kişisel Veri Kategorileri',
        blocks: [
          {
            type: 'list',
            ordered: false,
            items: [
              [
                text(
                  'Kimlik Bilgileri: Ad, soyad, gerektiğinde fatura düzenleme bilgileri.',
                ),
              ],
              [
                text(
                  'İletişim Bilgileri: E-posta adresi, telefon numarası, teslimat ve fatura adresi bilgileri.',
                ),
              ],
              [
                text(
                  'Müşteri İşlem Bilgileri: Sipariş geçmişi, sepet ve favori kayıtları, kupon kullanımı, iade/değişim talepleri, fatura ve sözleşme onay kayıtları.',
                ),
              ],
              [
                text(
                  'Ödeme İşlem Referans Bilgileri: Ödeme yöntemi tercihi, ödeme durumu ve ödeme kuruluşu işlem referans numarası (kredi/banka kartı numarası, son kullanma tarihi ve güvenlik kodu sistemlerimizde işlenmez ve saklanmaz; doğrudan lisanslı ödeme kuruluşu iyzico tarafından işlenir).',
                ),
              ],
              [
                text(
                  'İşlem Güvenliği Verileri: IP adresi, giriş-çıkış zaman damgaları, sözleşme ve çerez onay kayıtları, teknik güvenlik günlükleri.',
                ),
              ],
              [
                text(
                  'Pazarlama Tercihi Verileri: Ayrı açık rıza ve ticari elektronik ileti onayı verilmesi halinde e-posta/SMS izin kaydı ve izin tarihi.',
                ),
              ],
            ],
          },
        ],
      },
      {
        id: 'isleme-amaclari',
        title: '3. Kişisel Verilerin İşlenme Amaçları',
        blocks: [
          {
            type: 'list',
            ordered: false,
            items: [
              [
                text(
                  'Üyelik hesabının oluşturulması, kimlik doğrulaması ve hesap yönetiminin sağlanması,',
                ),
              ],
              [
                text(
                  'Mesafeli satış sözleşmesinin kurulması, siparişlerin alınması, hazırlanması, kargo ile teslim edilmesi ve faturalandırılması,',
                ),
              ],
              [
                text(
                  'Ödeme işlemlerinin güvenli biçimde gerçekleştirilmesi ve dolandırıcılık/yetkisiz işlem önleme kontrollerinin yürütülmesi,',
                ),
              ],
              [
                text(
                  'İade, değişim, cayma hakkı ve müşteri destek taleplerinin sonuçlandırılması,',
                ),
              ],
              [
                text(
                  '6502 sayılı TKHK, Vergi Usul Kanunu, 6563 sayılı ETK ve ilgili e-ticaret mevzuatından doğan yasal saklama ve bildirim yükümlülüklerinin yerine getirilmesi,',
                ),
              ],
              [
                text(
                  'Ayrı ve açık ticari elektronik ileti izniniz bulunması koşuluyla kampanya, indirim ve yeni koleksiyon duyurularının paylaşılması.',
                ),
              ],
            ],
          },
        ],
      },
      {
        id: 'hukuki-sebepler',
        title: '4. Kişisel Verilerin İşlenmesinin Hukuki Sebepleri',
        blocks: [
          {
            type: 'paragraph',
            content: [
              text(
                "Kişisel verileriniz, KVKK'nın 5. maddesinde düzenlenen aşağıdaki hukuki sebeplere dayanılarak işlenmektedir:",
              ),
            ],
          },
          {
            type: 'list',
            ordered: false,
            items: [
              [
                text(
                  'KVKK m.5/2-c (Sözleşmenin kurulması veya ifası): Üyelik, sipariş, teslimat, ödeme ve iade süreçlerinin yürütülmesi.',
                ),
              ],
              [
                text(
                  'KVKK m.5/2-a ve m.5/2-ç (Kanunlarda açıkça öngörülmesi ve hukuki yükümlülüğün yerine getirilmesi): Fatura düzenleme, tüketici mevzuatı gereği sözleşme ve işlem kayıtlarının saklanması, yetkili kurum taleplerinin karşılanması.',
                ),
              ],
              [
                text(
                  'KVKK m.5/2-e (Bir hakkın tesisi, kullanılması veya korunması): Uyuşmazlık hallerinde ispat kayıtlarının muhafazası.',
                ),
              ],
              [
                text(
                  'KVKK m.5/2-f (Veri sorumlusunun meşru menfaati): Bilgi güvenliğinin sağlanması, sistem performansının korunması ve suistimallerin önlenmesi (ilgili kişinin temel hak ve özgürlüklerine zarar vermemek kaydıyla).',
                ),
              ],
              [
                text(
                  'KVKK m.5/1 ve 6563 sayılı ETK (Açık rıza): Yalnızca ayrı olarak onay verdiğiniz ticari elektronik ileti gönderimleri ve isteğe bağlı tercihler. Bu izni profil sayfanızdan dilediğiniz zaman geri çekebilirsiniz.',
                ),
              ],
            ],
          },
        ],
      },
      {
        id: 'veri-aktarimi',
        title: '5. Kişisel Verilerin Aktarılması',
        blocks: [
          {
            type: 'paragraph',
            content: [
              text(
                "Kişisel verileriniz, yalnızca yukarıdaki amaçların yerine getirilmesi için gerekli olduğu ölçüde ve KVKK'nın 8. ve 9. maddelerine uygun olarak aşağıdaki alıcı gruplarıyla paylaşılabilir:",
              ),
            ],
          },
          {
            type: 'list',
            ordered: false,
            items: [
              [
                text(
                  'Anlaşmalı Kargo ve Lojistik Firmaları: Siparişlerin teslimat adresine ulaştırılması ve iade gönderilerinin takibi amacıyla ad-soyad, adres ve telefon bilgileri.',
                ),
              ],
              [
                text(
                  'Ödeme Kuruluşu (iyzico): Kredi veya banka kartı ile gerçekleştirilen ödemelerin tahsilatı, 3D Secure doğrulaması ve iade işlemleri amacıyla gerekli işlem bilgileri.',
                ),
              ],
              [
                text(
                  'Barındırma (Hosting) ve Bulut Altyapı Sağlayıcıları: Web sitesinin ve veritabanının güvenli şekilde işletilmesi ve yedeklenmesi amacıyla teknik altyapı kapsamında.',
                ),
              ],
              [
                text(
                  'E-posta Gönderim Hizmeti Sağlayıcıları: Sipariş onayı, sözleşme ekleri ve bağlantısı, kargo bildirimi ve izin verilmişse kampanya iletilerinin ulaştırılması amacıyla.',
                ),
              ],
              [
                text(
                  'Yetkili Kamu Kurum ve Kuruluşları ile Hukuk/Mali Müşavirler: Yasal yükümlülüklerin yerine getirilmesi veya hukuki süreçlerin yürütülmesi gerektiğinde.',
                ),
              ],
            ],
          },
          {
            type: 'paragraph',
            content: [
              text(
                "İşlemsel e-postaların (sipariş onayı ve sözleşme ekleri, üyelik, e-posta doğrulama, şifre sıfırlama, sipariş takip kodu ve kargo bildirimleri) iletilmesi, veri işleyen sıfatıyla hizmet aldığımız Avrupa Birliği'nde yerleşik e-posta hizmet sağlayıcısı (Brevo) aracılığıyla gerçekleştirilmektedir. Bu kapsamda kimlik (ad, soyad), iletişim (e-posta adresi, telefon, teslimat adresi) ve müşteri işlem (sipariş numarası, sipariş içeriği, tutar ve e-posta eklerindeki sözleşme bilgileri) verileriniz, KVKK'nın 9. maddesi uyarınca Kişisel Verileri Koruma Kurulu tarafından ilan edilen standart sözleşmenin imzalanması ve Kişisel Verileri Koruma Kurumu'na bildirilmesi suretiyle yurt dışına aktarılmaktadır.",
              ),
            ],
          },
        ],
      },
      {
        id: 'toplama-yontemi',
        title: '6. Kişisel Verilerin Toplanma Yöntemi',
        blocks: [
          {
            type: 'paragraph',
            content: [
              text(
                'Kişisel verileriniz; internet sitemizdeki üyelik, giriş (Google ile oturum açma dâhil), profil, adres, sepet, ödeme ve sipariş takip ekranları, müşteri hizmetleri e-posta/telefon iletişim kanalları ile sistem güvenliği için zorunlu teknik günlükler aracılığıyla kısmen veya tamamen otomatik yollarla toplanmaktadır.',
              ),
            ],
          },
        ],
      },
      {
        id: 'ilgili-kisi-haklari',
        title: '7. KVKK Madde 11 Kapsamındaki Haklarınız',
        blocks: [
          {
            type: 'paragraph',
            content: [
              text(
                "KVKK'nın 11. maddesi uyarınca Veri Sorumlusu'na başvurarak kendinizle ilgili olarak şu haklara sahipsiniz:",
              ),
            ],
          },
          {
            type: 'list',
            ordered: false,
            items: [
              [
                text(
                  'Kişisel verilerinizin işlenip işlenmediğini öğrenme ve işlenmişse buna ilişkin bilgi talep etme,',
                ),
              ],
              [
                text(
                  'Kişisel verilerinizin işlenme amacını ve bunların amacına uygun kullanılıp kullanılmadığını öğrenme,',
                ),
              ],
              [
                text(
                  'Yurt içinde veya yurt dışında kişisel verilerinizin aktarıldığı üçüncü kişileri bilme,',
                ),
              ],
              [
                text(
                  'Eksik veya yanlış işlenmiş kişisel verilerinizin düzeltilmesini ve bu kapsamda yapılan işlemin aktarılan üçüncü kişilere bildirilmesini isteme,',
                ),
              ],
              [
                text(
                  "KVKK'nın 7. maddesinde öngörülen şartlar çerçevesinde kişisel verilerinizin silinmesini veya yok edilmesini isteme,",
                ),
              ],
              [
                text(
                  'İşlenen verilerin münhasıran otomatik sistemler vasıtasıyla analiz edilmesi suretiyle aleyhinize bir sonucun ortaya çıkmasına itiraz etme,',
                ),
              ],
              [
                text(
                  'Kişisel verilerinizin kanuna aykırı olarak işlenmesi sebebiyle zarara uğramanız hâlinde zararın giderilmesini talep etme.',
                ),
              ],
            ],
          },
        ],
      },
      {
        id: 'basvuru-yolu',
        title: '8. Veri Sorumlusuna Başvuru Yöntemi',
        blocks: [
          {
            type: 'paragraph',
            content: [
              text(
                'Yukarıda belirtilen haklarınıza ilişkin taleplerinizi, Veri Sorumlusuna Başvuru Usul ve Esasları Hakkında Tebliğ hükümlerine uygun olarak aşağıdaki kanallardan iletebilirsiniz:',
              ),
            ],
          },
          {
            type: 'table',
            rows: applicationRows,
          },
          {
            type: 'paragraph',
            content: [
              text(
                'Başvurularınız, talebin niteliğine göre en kısa sürede ve her hâlükârda en geç 30 (otuz) gün içinde ücretsiz olarak sonuçlandırılır. İşlemin ayrıca bir maliyet gerektirmesi hâlinde Kişisel Verileri Koruma Kurulu tarafından belirlenen tarifedeki ücret esas alınabilir.',
              ),
            ],
          },
        ],
      },
    ],
    related: ['gizlilik-politikasi', 'cerez-politikasi', 'kullanim-kosullari'],
  };
}
