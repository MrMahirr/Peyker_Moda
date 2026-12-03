export interface TransactionCategoryOption {
    value: string;
    label: string;
}

export const INCOME_CATEGORY_OPTIONS: TransactionCategoryOption[] = [
    { value: 'SATIŞ', label: 'Satış' },
    { value: 'HİZMET', label: 'Hizmet Bedeli' },
    { value: 'İADE', label: 'İade Alınan' },
    { value: 'DİĞER_GELİR', label: 'Diğer Gelir' },
];

export const EXPENSE_CATEGORY_OPTIONS: TransactionCategoryOption[] = [
    { value: 'MAAŞ', label: 'Personel Maaş' },
    { value: 'KİRA', label: 'Kira' },
    { value: 'FATURA', label: 'Fatura' },
    { value: 'MAL_ALIMI', label: 'Mal Alımı' },
    { value: 'PAZARLAMA', label: 'Pazarlama' },
    { value: 'DİĞER_GİDER', label: 'Diğer Gider' },
];

export const transactionCategoryLabels: Record<string, string> = {
    // Manuel gelir kategorileri
    SATIŞ: 'Satış',
    HİZMET: 'Hizmet Bedeli',
    İADE: 'İade Alınan',
    DİĞER_GELİR: 'Diğer Gelir',
    // Manuel gider kategorileri
    MAAŞ: 'Personel Maaş',
    KİRA: 'Kira',
    FATURA: 'Fatura',
    MAL_ALIMI: 'Mal Alımı',
    PAZARLAMA: 'Pazarlama',
    DİĞER_GİDER: 'Diğer Gider',
    // Sistem / API tarafından üretilen kategoriler
    RETURN_REFUND: 'İade Ödemesi',
    RETURN: 'İade',
    Return: 'İade',
    INSTALLMENT: 'Taksit Tahsilatı',
    Installment: 'Taksit Tahsilatı',
    REFUND: 'İade Ödemesi',
    SALE: 'Satış',
    SALES: 'Satış',
    POS_SALE: 'Mağaza Satışı',
    ORDER: 'Sipariş',
    SALARY: 'Personel Maaş',
    RENT: 'Kira',
    INVOICE: 'Fatura',
    PURCHASE: 'Mal Alımı',
    MARKETING: 'Pazarlama',
    OTHER_INCOME: 'Diğer Gelir',
    OTHER_EXPENSE: 'Diğer Gider',
    OTHER: 'Diğer',
};

export const getTransactionCategoryLabel = (category?: string | null): string => {
    if (!category) return '';
    const trimmed = category.trim();
    if (!trimmed) return '';
    return (
        transactionCategoryLabels[trimmed] ??
        transactionCategoryLabels[trimmed.toUpperCase()] ??
        trimmed
    );
};
