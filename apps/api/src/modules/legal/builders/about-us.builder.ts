import { LEGAL_CONTRACTS_VERSION } from '../../../common/constants/legal.constants';
import type { CompanyInfoFields } from '../../settings/company-info.service';
import {
  LEGAL_INTERNAL_PATHS,
  buildSellerRows,
  fieldOrPlaceholder,
  legalLink,
  strong,
  text,
} from '../legal.formatters';
import type { LegalDocument } from '../legal.types';

export function buildAboutUs(company: CompanyInfoFields): LegalDocument {
  const tradeName = fieldOrPlaceholder(company.tradeName, 'Marka Adı');

  return {
    slug: 'hakkimizda',
    eyebrow: 'Marka Hikayemiz',
    title: 'Hakkımızda',
    description:
      'Sade çizgiler, özenli dikişler ve günlük hayata zahmetsizce eşlik eden zamansız kadın giyim koleksiyonları.',
    version: LEGAL_CONTRACTS_VERSION,
    sections: [
      {
        id: 'marka-hikayemiz',
        title: '1. Marka Hikayemiz',
        blocks: [
          {
            type: 'note',
            content: [
              tradeName,
              text(
                ', modern kadının gardırobunda uzun süre yer bulacak, abartıdan uzak ve zarif parçaları ulaşılabilir bir alışveriş deneyimiyle sunmak üzere kuruldu.',
              ),
            ],
          },
          {
            type: 'paragraph',
            content: [
              text(
                'Koleksiyonlarımızı oluştururken geçici trendlerin ötesinde; farklı kombinlere kolayca uyum sağlayan kesimlere, mevsime uygun dokulara ve konforlu kalıplara odaklanıyoruz. Giyim ve aksesuar seçkimizdeki her parça, hem şehir hayatının temposuna hem de özel anlara eşlik edecek sadelikte seçilir.',
              ),
            ],
          },
          {
            type: 'paragraph',
            content: [
              text(
                'Çevrimiçi mağazamızda ürün detaylarından beden ve renk seçeneklerine, teslimat koşullarından iade haklarına kadar her adımda açık ve net bilgilendirme yapmayı ilke ediniyoruz. Müşterilerimizle uzun soluklu bir güven ilişkisi kurmak bizim için en önemli ölçüttür.',
              ),
            ],
          },
        ],
      },
      {
        id: 'yaklasimimiz',
        title: '2. Kalite ve Müşteri Deneyimi İlkelerimiz',
        blocks: [
          {
            type: 'list',
            ordered: false,
            items: [
              [
                strong('Seçkin Kumaş ve Kalıp: '),
                text(
                  'Gündelik kullanımdan özel davetlere kadar formunu ve rahatlığını koruyan, özenle seçilmiş kumaş ve kalıplara öncelik veriyoruz.',
                ),
              ],
              [
                strong('Şeffaf ve Güvenli Alışveriş: '),
                text(
                  'KDV dahil açık fiyatlandırma, 14 gün cayma hakkı ve iyzico altyapısıyla korunan ödeme adımlarıyla güvenilir bir deneyim sunuyoruz.',
                ),
              ],
              [
                strong('Özenli Hazırlık ve Destek: '),
                text(
                  'Her siparişi titizlikle kontrol ederek paketliyor, satış öncesinde olduğu gibi teslimat sonrasında da ulaşılabilir destek sağlıyoruz.',
                ),
              ],
            ],
          },
        ],
      },
      {
        id: 'kurumsal-bilgilerimiz',
        title: '3. Kurumsal Bilgilerimiz',
        blocks: [
          {
            type: 'table',
            caption: 'Şirket Künyesi',
            rows: buildSellerRows(company),
          },
          {
            type: 'paragraph',
            content: [
              text('Koleksiyonlarımızı incelemek için '),
              legalLink('Giyim Koleksiyonu', LEGAL_INTERNAL_PATHS.GIYIM),
              text(' sayfamızı ziyaret edebilir, sorularınız için '),
              legalLink('İletişim', LEGAL_INTERNAL_PATHS.ILETISIM),
              text(' sayfamızdan bize ulaşabilirsiniz.'),
            ],
          },
        ],
      },
    ],
    related: ['sss', 'teslimat-ve-kargo', 'iade-ve-degisim'],
  };
}
