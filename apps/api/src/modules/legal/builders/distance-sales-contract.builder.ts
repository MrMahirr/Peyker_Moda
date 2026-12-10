import {
  DEFAULT_DELIVERY_ESTIMATE,
  LEGAL_CONTRACTS_VERSION,
} from '../../../common/constants/legal.constants';
import type { CompanyInfoFields } from '../../settings/company-info.service';
import {
  LEGAL_INTERNAL_PATHS,
  WITHDRAWAL_USE_LIABILITY_TEXT,
  buildBuyerRows,
  buildOrderItemsTableBlock,
  buildOrderSummaryRows,
  buildReturnShippingInlines,
  buildSellerRows,
  cargoCompanyOrPlaceholder,
  emailOrPlaceholder,
  fieldOrPlaceholder,
  formatDateTimeTr,
  legalLink,
  returnAddressOrPlaceholder,
  strong,
  text,
} from '../legal.formatters';
import type {
  LegalBlock,
  LegalContractOrderContext,
  LegalDocument,
  LegalInline,
} from '../legal.types';

export function buildDistanceSalesContract(
  company: CompanyInfoFields,
  order: LegalContractOrderContext | undefined,
  businessTimezone: string,
): LegalDocument {
  const version = order?.version?.trim() || LEGAL_CONTRACTS_VERSION;
  const sellerName = fieldOrPlaceholder(
    company.legalName || company.tradeName,
    'Unvan',
  );
  const tradeName = fieldOrPlaceholder(company.tradeName, 'Marka Adı');
  const website = fieldOrPlaceholder(company.websiteUrl, 'İnternet Sitesi');
  const email = emailOrPlaceholder(company.email);
  const kepTrimmed = company.kepAddress?.trim() || '';
  const returnAddress = returnAddressOrPlaceholder(company);

  const withdrawalChannels: LegalInline[] = [
    text('Cayma bildirimi; '),
    email,
    text(' e-posta adresine, '),
    ...(kepTrimmed ? [text(`${kepTrimmed} KEP adresine, `)] : []),
    returnAddress,
    text(
      ' adresine yazılı bildirim gönderilerek veya üye hesabındaki “Siparişlerim” ekranı üzerinden iade talebi oluşturularak yapılabilir.',
    ),
  ];

  const introBlock: LegalBlock = {
    type: 'paragraph',
    content: order
      ? [
          tradeName,
          text(
            ' üzerinden oluşturulan bu siparişe ilişkin Mesafeli Satış Sözleşmesi aşağıda yer alan güncel sipariş verileriyle düzenlenmiştir.',
          ),
        ]
      : [
          text('Bu metin, '),
          tradeName,
          text(' ('),
          website,
          text(
            ') üzerinden yapılacak alışverişlerde geçerli olan Mesafeli Satış Sözleşmesi şablonudur. Sipariş oluşturma aşamasında alıcı, ürün ve tutar bilgileri sepetinizdeki gerçek verilerle otomatik olarak doldurulur.',
          ),
        ],
  };

  const approvalBlocks: LegalBlock[] = [
    {
      type: 'paragraph',
      content: [
        text(
          "Alıcı'nın site üzerinden siparişini onaylayıp ödeme işlemini gerçekleştirmesiyle birlikte işbu Sözleşme'nin tüm maddeleri kabul edilmiş sayılır ve Sözleşme elektronik ortamda yürürlüğe girer. Sözleşmenin bir örneği Alıcı'nın hesabında ve sipariş onay e-postası ekinde kalıcı veri saklayıcısı olarak erişilebilir şekilde saklanır.",
        ),
      ],
    },
  ];

  if (order) {
    const approvalRows: Array<{ label: string; value: LegalInline[] }> = [
      ...(order.orderNumber
        ? [
            {
              label: 'Sipariş Numarası',
              value: [strong(`#${order.orderNumber}`)],
            },
          ]
        : []),
      {
        label: 'Elektronik Onay Zamanı',
        value: [formatDateTimeTr(order.acceptedAt, businessTimezone)],
      },
      {
        label: 'Sözleşme Sürümü',
        value: [text(version)],
      },
    ];
    approvalBlocks.push({
      type: 'table',
      caption: 'Onay Kaydı',
      rows: approvalRows,
    });
  }

  return {
    slug: 'mesafeli-satis-sozlesmesi',
    eyebrow: '6502 Sayılı TKHK & Mesafeli Sözleşmeler Yönetmeliği',
    title: 'Mesafeli Satış Sözleşmesi',
    description:
      'Çevrimiçi mağazamız üzerinden gerçekleştirilen mesafeli satış işlemlerine ilişkin tarafların karşılıklı hak ve yükümlülüklerini düzenler.',
    version,
    sections: [
      {
        id: 'taraflar',
        title: '1. Taraflar',
        blocks: [
          introBlock,
          {
            type: 'paragraph',
            content: [
              text(
                'İşbu Mesafeli Satış Sözleşmesi (bundan böyle “Sözleşme” olarak anılacaktır), aşağıda künyesi yer alan Satıcı ile internet sitesi üzerinden sipariş oluşturan Alıcı arasında elektronik ortamda akdedilmiştir.',
              ),
            ],
          },
          {
            type: 'table',
            caption: '1.1. Satıcı Bilgileri',
            rows: buildSellerRows(company),
          },
          {
            type: 'table',
            caption: '1.2. Alıcı Bilgileri',
            rows: buildBuyerRows(order),
          },
        ],
      },
      {
        id: 'konu-ve-kapsam',
        title: '2. Sözleşmenin Konusu',
        blocks: [
          {
            type: 'paragraph',
            content: [
              text("Bu Sözleşme; Alıcı'nın "),
              website,
              text(
                ' alan adlı çevrimiçi mağazadan elektronik ortamda sipariş ettiği, nitelikleri ve KDV dahil satış fiyatı aşağıda belirtilen ürün veya ürünlerin satışı ile teslimine ilişkin tarafların hak ve sorumluluklarını, 6502 sayılı Tüketicinin Korunması Hakkında Kanun ve Mesafeli Sözleşmeler Yönetmeliği hükümleri çerçevesinde belirler.',
              ),
            ],
          },
          {
            type: 'paragraph',
            content: [
              text(
                'Alıcı, siparişi onaylamadan önce ürünlerin temel özellikleri, tüm vergiler dahil toplam bedeli, kargo masrafları, ödeme şekli, teslimat koşulları ve cayma hakkı hakkında ',
              ),
              legalLink(
                'Ön Bilgilendirme Formu',
                LEGAL_INTERNAL_PATHS.ON_BILGILENDIRME,
              ),
              text(
                ' aracılığıyla açıkça bilgilendirildiğini ve bu bilgileri elektronik ortamda teyit ettiğini beyan eder.',
              ),
            ],
          },
        ],
      },
      {
        id: 'urun-fiyat-odeme',
        title: '3. Sözleşme Konusu Ürünler, Fiyat ve Ödeme Bilgileri',
        blocks: [
          {
            type: 'paragraph',
            content: [
              text(
                'Sipariş kapsamındaki ürünlerin temel nitelikleri, adetleri ve yürürlükteki KDV dahil satış fiyatları aşağıdaki tabloda gösterilmiştir. İlan edilen fiyatlar güncellenene kadar geçerlidir; süreli kampanyalarda belirtilen bitiş tarihine kadar uygulanır.',
              ),
            ],
          },
          buildOrderItemsTableBlock(order),
          {
            type: 'table',
            caption: 'Ödeme ve Toplam Özeti',
            rows: buildOrderSummaryRows(order),
          },
          {
            type: 'paragraph',
            content: [
              text(
                "Kredi veya banka kartı ile yapılan ödemeler, lisanslı ödeme kuruluşu iyzico'nun güvenli ödeme altyapısı üzerinden işlenir; kart bilgileri Satıcı sistemlerinde tutulmaz. Taksitli işlemlerde banka kaynaklı vade farkı veya kampanya koşulları ilgili bankanın düzenlemelerine tabidir.",
              ),
            ],
          },
        ],
      },
      {
        id: 'teslimat-ve-ifa',
        title: '4. Genel Hükümler ve Teslimat',
        blocks: [
          {
            type: 'list',
            ordered: false,
            items: [
              [
                text(
                  `${order?.deliveryEstimate?.trim() || DEFAULT_DELIVERY_ESTIMATE} Ödemenin onaylanmasını takiben ürünler Alıcı'nın bildirdiği teslimat adresine ulaştırılır.`,
                ),
              ],
              [
                text(
                  "Teslimat, Satıcı'nın çalıştığı anlaşmalı kargo firması (",
                ),
                cargoCompanyOrPlaceholder(company),
                text(
                  ') aracılığıyla gerçekleştirilir. Kargo bedeli, ücretsiz kargo eşiği karşılanmadığı sürece sipariş özetinde gösterilen tutar üzerinden Alıcı tarafından karşılanır.',
                ),
              ],
              [
                text(
                  "Siparişin teslimi sırasında Alıcı'nın veya teslim alacak kişinin adreste bulunmaması halinde kargo firmasının uyguladığı standart teslimat prosedürü işler.",
                ),
              ],
              [
                text(
                  "Alıcı, paketi teslim alırken dış ambalajda ezilme, yırtılma veya açılma olup olmadığını kontrol etmekle yükümlüdür. Hasar tespit edilmesi durumunda kargo görevlisine hasar tespit tutanağı düzenletilerek paket teslim alınmamalı ve durum Satıcı'ya bildirilmelidir.",
                ),
              ],
              [
                text(
                  "Doğal afet, mevzuat değişikliği, genel ulaşım kesintisi gibi öngörülemeyen mücbir sebep hallerinde veya ürünün tedarik edilememesi durumunda Satıcı, durumu öğrendiği tarihten itibaren en geç 3 (üç) gün içinde Alıcı'yı yazılı veya kalıcı veri saklayıcısıyla bilgilendirir; siparişin iptal edilmesi halinde tahsil edilen tüm ödemeler en geç 14 (on dört) gün içinde iade edilir.",
                ),
              ],
            ],
          },
        ],
      },
      {
        id: 'cayma-hakki',
        title: '5. Cayma Hakkı ve İade Usulü',
        blocks: [
          {
            type: 'paragraph',
            content: [
              text(
                'Alıcı, mal satışına ilişkin bu mesafeli sözleşmede, ürünün kendisine veya gösterdiği üçüncü kişiye teslim edildiği tarihten itibaren 14 (on dört) gün içinde herhangi bir gerekçe göstermeksizin ve cezai şart ödemeksizin sözleşmeden cayma hakkına sahiptir. Tek sipariş kapsamında birden fazla ürün ayrı ayrı teslim edilirse 14 günlük süre son ürünün teslim alındığı gün başlar.',
              ),
            ],
          },
          {
            type: 'list',
            ordered: false,
            items: [
              withdrawalChannels,
              [
                text(
                  "Cayma hakkının kullanıldığına dair bildirimin Satıcı'ya ulaşmasını izleyen 14 (on dört) gün içinde, varsa standart teslimat masrafları dahil olmak üzere Alıcı'dan tahsil edilen tüm ödemeler, Alıcı'nın satın alırken kullandığı ödeme aracına uygun biçimde ve tek seferde iade edilir.",
                ),
              ],
              [
                text(
                  "Alıcı, cayma bildirimini yönelttiği tarihten itibaren 10 (on) gün içinde ürünü varsa promosyon ve aksesuarlarıyla birlikte Satıcı'nın bildirdiği iade adresine geri göndermekle yükümlüdür. ",
                ),
                text(WITHDRAWAL_USE_LIABILITY_TEXT),
              ],
              buildReturnShippingInlines(company),
              [
                text(
                  'Kredi kartı iadelerinde tutarın hesaba veya ekstrelere yansıma süresi ilgili bankanın işlem süreçlerine bağlıdır.',
                ),
              ],
            ],
          },
          {
            type: 'note',
            content: [
              strong('Örnek Cayma Bildirim Metni: '),
              text('Kime: '),
              sellerName,
              text(' — İade Adresi: '),
              returnAddress,
              text(' / E-posta: '),
              email,
              text(
                '. "İşbu bildirim ile …/…/20… tarihinde vermiş olduğum ve …/…/20… tarihinde teslim aldığım #…… numaralı sipariş kapsamındaki (ürün adı/adedi) ürününe ilişkin mesafeli satış sözleşmesinden cayma hakkımı kullandığımı beyan ederim. Alıcı Ad Soyad, Adres, İletişim, Tarih."',
              ),
            ],
          },
        ],
      },
      {
        id: 'cayma-istisnalari',
        title: '6. Cayma Hakkının Kullanılamayacağı Haller',
        blocks: [
          {
            type: 'paragraph',
            content: [
              text(
                "Mesafeli Sözleşmeler Yönetmeliği'nin 15. maddesi uyarınca taraflarca aksi kararlaştırılmadıkça aşağıdaki mal ve hizmetlere ilişkin sözleşmelerde cayma hakkı kullanılamaz:",
              ),
            ],
          },
          {
            type: 'list',
            ordered: false,
            items: [
              [
                text(
                  "Alıcı'nın istekleri veya kişisel ihtiyaçları doğrultusunda kişiye özel hazırlanan (özel ölçü, tadilat veya kişiselleştirme yapılan) ürünler.",
                ),
              ],
              [
                text(
                  'Tesliminden sonra ambalajı veya koruyucu bandı açılmış olması hâlinde sağlık ve hijyen açısından iadeye uygun olmayan ürünler (iç giyim, mayo/bikini altı, küpe vb.).',
                ),
              ],
              [
                text(
                  'Tesliminden sonra başka ürünlerle karışan ve doğası gereği ayrıştırılması mümkün olmayan mallar.',
                ),
              ],
              [
                text(
                  'Çabuk bozulabilen veya son kullanma tarihi geçebilecek nitelikteki ürünler.',
                ),
              ],
              [
                text(
                  "Fiyatı finansal piyasalardaki dalgalanmalara bağlı olarak değişen ve Satıcı'nın kontrolünde olmayan mal veya hizmetler.",
                ),
              ],
            ],
          },
        ],
      },
      {
        id: 'ayipli-mal',
        title: '7. Ayıplı Mal ve Tüketicinin Seçimlik Hakları',
        blocks: [
          {
            type: 'paragraph',
            content: [
              text(
                "Teslim edilen üründe üretim hatası, eksiklik veya sözleşmeye aykırılık bulunması durumunda Alıcı, 6502 sayılı Tüketicinin Korunması Hakkında Kanun'un 11. maddesi uyarınca aşağıdaki seçimlik haklardan birini kullanabilir:",
              ),
            ],
          },
          {
            type: 'list',
            ordered: false,
            items: [
              [
                text(
                  'Satılanı geri vermeye hazır olduğunu bildirerek sözleşmeden dönme ve ödenen bedelin iadesini isteme,',
                ),
              ],
              [
                text(
                  'Satılanı alıkoyup ayıp oranında satış bedelinden indirim talep etme,',
                ),
              ],
              [
                text(
                  "Aşırı bir masraf gerektirmediği takdirde bütün masrafları Satıcı'ya ait olmak üzere ürünün ücretsiz onarılmasını isteme,",
                ),
              ],
              [
                text(
                  'İmkân varsa, satılanın ayıpsız bir misli ile değiştirilmesini talep etme.',
                ),
              ],
            ],
          },
          {
            type: 'paragraph',
            content: [
              text(
                'Ayıplı ürün bildirimleri için yukarıda belirtilen müşteri hizmetleri kanallarından Satıcı ile iletişime geçilebilir.',
              ),
            ],
          },
        ],
      },
      {
        id: 'temerrut',
        title: '8. Temerrüt ve Hukuki Sonuçları',
        blocks: [
          {
            type: 'paragraph',
            content: [
              text(
                "Alıcı, ödeme işlemlerini kredi kartı ile yaptığı durumda temerrüde düşerse kart sahibi banka ile arasındaki kredi kartı sözleşmesi çerçevesinde faiz ve diğer yükümlülüklerden bankaya karşı sorumlu olur. Alıcı'nın borcun ifasındaki gecikmesi nedeniyle Satıcı'nın uğrayacağı doğrudan zararlar mevzuat çerçevesinde talep edilebilir.",
              ),
            ],
          },
        ],
      },
      {
        id: 'uyusmazlik-cozumu',
        title: '9. Uyuşmazlıkların Çözümü',
        blocks: [
          {
            type: 'paragraph',
            content: [
              text(
                "İşbu Sözleşme'den doğabilecek her türlü şikâyet ve uyuşmazlıkta, Ticaret Bakanlığı tarafından her yıl belirlenen parasal sınırlar dâhilinde Alıcı'nın yerleşim yerinin bulunduğu veya tüketici işleminin yapıldığı yerdeki Tüketici Hakem Heyetleri ile parasal sınırın üzerindeki uyuşmazlıklarda Tüketici Mahkemeleri yetkilidir.",
              ),
            ],
          },
        ],
      },
      {
        id: 'yururluk',
        title: '10. Yürürlük ve Elektronik Onay',
        blocks: approvalBlocks,
      },
    ],
    related: [
      'on-bilgilendirme-formu',
      'iade-ve-degisim',
      'teslimat-ve-kargo',
      'kvkk-aydinlatma-metni',
    ],
  };
}
