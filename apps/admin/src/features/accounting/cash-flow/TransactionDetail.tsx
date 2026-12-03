import { useCallback, useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import {
    ArrowLeft,
    ArrowUpRight,
    ArrowDownLeft,
    Calendar,
    Tag,
    CreditCard,
    Wallet,
    User,
    AlignLeft,
    Loader2,
    AlertCircle,
    RefreshCcw,
} from 'lucide-react';
import { transactionsService, type Transaction } from '../services/transactions.service';
import { getTransactionCategoryLabel } from './transactionCategories';
import { formatCurrency } from '@/utils/formatters';
import { toast } from 'sonner';

const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('tr-TR', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });
};

export const TransactionDetail = () => {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const [transaction, setTransaction] = useState<Transaction | null>(null);
    const [loading, setLoading] = useState(Boolean(id));
    const [hasError, setHasError] = useState(false);

    const loadTransaction = useCallback(async (transactionId: string) => {
        try {
            const data = await transactionsService.getById(transactionId);
            setTransaction(data);
            setHasError(false);
        } catch (err) {
            console.error('İşlem detayı getirilirken hata:', err);
            setHasError(true);
            toast.error('İşlem detayı yüklenirken bir hata oluştu');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        if (!id) return;
        void loadTransaction(id);
    }, [id, loadTransaction]);

    const handleRetry = () => {
        if (!id) return;
        setLoading(true);
        setHasError(false);
        void loadTransaction(id);
    };

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center h-64 gap-3">
                <Loader2 className="w-8 h-8 animate-spin text-zinc-900" />
                <p className="text-sm font-medium text-zinc-500">İşlem detayı yükleniyor...</p>
            </div>
        );
    }

    if (hasError && !transaction) {
        return (
            <div className="max-w-lg mx-auto text-center py-12 px-4 space-y-4">
                <div className="inline-flex p-3 rounded-full bg-red-50 text-red-600">
                    <AlertCircle className="w-6 h-6" />
                </div>
                <div>
                    <h3 className="text-lg font-semibold text-zinc-900">İşlem Detayı Yüklenemedi</h3>
                    <p className="text-sm text-zinc-500 mt-1">
                        Veriler alınırken bir sorun oluştu. Lütfen tekrar deneyin.
                    </p>
                </div>
                <div className="flex flex-col sm:flex-row justify-center gap-2.5">
                    <Button type="button" variant="secondary" onClick={() => navigate(-1)}>
                        Geri Dön
                    </Button>
                    <Button
                        type="button"
                        variant="primary"
                        onClick={handleRetry}
                        icon={<RefreshCcw className="w-4 h-4" />}
                    >
                        Tekrar Dene
                    </Button>
                </div>
            </div>
        );
    }

    if (!transaction) {
        return (
            <div className="max-w-lg mx-auto text-center py-12 px-4 space-y-3">
                <h3 className="text-lg font-semibold text-zinc-900">İşlem Bulunamadı</h3>
                <p className="text-sm text-zinc-500">
                    Aradığınız kasa hareketi silinmiş veya taşınmış olabilir.
                </p>
                <Button type="button" onClick={() => navigate(-1)} variant="secondary">
                    Geri Dön
                </Button>
            </div>
        );
    }

    const isIncome = transaction.type === 'INCOME';
    const isCash = transaction.paymentMethod === 'CASH';

    return (
        <div className="max-w-3xl mx-auto space-y-5 sm:space-y-6">
            <div className="flex items-center gap-3">
                <Button
                    type="button"
                    variant="ghost"
                    onClick={() => navigate(-1)}
                    className="text-zinc-600 px-3"
                    aria-label="Geri dön"
                >
                    <ArrowLeft className="h-4 w-4" />
                    <span>Geri Dön</span>
                </Button>
                <h1 className="text-xl sm:text-2xl font-bold text-zinc-900 tracking-tight truncate">
                    İşlem Detayı
                </h1>
            </div>

            <Card padding={false} className="p-5 sm:p-8 relative overflow-hidden">
                <div
                    aria-hidden="true"
                    className={`absolute top-0 left-0 w-1.5 h-full ${
                        isIncome ? 'bg-emerald-500' : 'bg-red-500'
                    }`}
                />

                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-5 pb-6 border-b border-zinc-100">
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 mb-2.5">
                            <Badge variant={isIncome ? 'success' : 'error'}>
                                {isIncome ? (
                                    <ArrowUpRight className="w-3 h-3" />
                                ) : (
                                    <ArrowDownLeft className="w-3 h-3" />
                                )}
                                {isIncome ? 'Gelir' : 'Gider'}
                            </Badge>
                            <Badge variant="neutral">
                                {isCash ? (
                                    <Wallet className="w-3 h-3" />
                                ) : (
                                    <CreditCard className="w-3 h-3" />
                                )}
                                {isCash ? 'Nakit Kasa' : 'Banka Hesabı'}
                            </Badge>
                        </div>
                        <h2 className="text-xl sm:text-2xl font-bold text-zinc-900 break-words">
                            {getTransactionCategoryLabel(transaction.category) ||
                                'Kategorisiz İşlem'}
                        </h2>
                        <p className="text-xs sm:text-sm text-zinc-500 mt-1.5 flex items-center gap-1.5">
                            <Calendar className="w-4 h-4 shrink-0" />
                            <span>{formatDate(transaction.transactionDate)}</span>
                        </p>
                    </div>

                    <div className="text-left sm:text-right shrink-0">
                        <p className="text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-1">
                            İşlem Tutarı
                        </p>
                        <span
                            className={`text-2xl sm:text-4xl font-black tracking-tight font-mono tabular-nums break-words ${
                                isIncome ? 'text-emerald-600' : 'text-zinc-900'
                            }`}
                        >
                            {isIncome ? '+' : '-'}
                            {formatCurrency(transaction.amount)}
                        </span>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-8 pt-6 sm:pt-8">
                    <div className="space-y-5">
                        <div>
                            <h4 className="text-sm font-bold text-zinc-900 flex items-center gap-2 mb-2">
                                <AlignLeft className="w-4 h-4 text-zinc-400 shrink-0" />
                                Açıklama
                            </h4>
                            <p className="text-sm sm:text-[15px] text-zinc-700 leading-relaxed bg-zinc-50 p-4 rounded-xl border border-zinc-100 break-words">
                                {transaction.description || 'Bu işlem için açıklama girilmemiş.'}
                            </p>
                        </div>

                        {transaction.reference && (
                            <div>
                                <h4 className="text-sm font-bold text-zinc-900 flex items-center gap-2 mb-2">
                                    <Tag className="w-4 h-4 text-zinc-400 shrink-0" />
                                    Referans No / Belge No
                                </h4>
                                <p className="text-sm sm:text-[15px] font-mono text-zinc-700 break-all">
                                    {transaction.reference}
                                </p>
                            </div>
                        )}
                    </div>

                    <div className="space-y-5">
                        <div>
                            <h4 className="text-sm font-bold text-zinc-900 flex items-center gap-2 mb-2">
                                <User className="w-4 h-4 text-zinc-400 shrink-0" />
                                İşlemi Yapan
                            </h4>
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-full bg-zinc-100 flex items-center justify-center text-zinc-600 font-bold shrink-0">
                                    {transaction.user ? transaction.user.firstName[0] : 'S'}
                                </div>
                                <div className="min-w-0">
                                    <p className="text-sm sm:text-[15px] font-semibold text-zinc-900 truncate">
                                        {transaction.user
                                            ? `${transaction.user.firstName} ${transaction.user.lastName}`
                                            : 'Sistem'}
                                    </p>
                                    <p className="text-xs text-zinc-500">
                                        Kayıt: {formatDate(transaction.createdAt)}
                                    </p>
                                </div>
                            </div>
                        </div>

                        <div className="bg-blue-50 border border-blue-200/60 p-4 rounded-xl">
                            <h4 className="text-sm font-bold text-blue-800 mb-1">Muhasebe Notu</h4>
                            <p className="text-xs sm:text-[13px] text-blue-700 leading-relaxed">
                                Bu kayıt otomatik olarak{' '}
                                <strong>{isCash ? 'Nakit Kasa' : 'Banka/Kredi Kartı'}</strong>{' '}
                                bilançosuna {isIncome ? 'eklenmiştir' : 'yansıtılmıştır'}. Herhangi
                                bir hatalı işlem durumunda yönetici ile iletişime geçin.
                            </p>
                        </div>
                    </div>
                </div>
            </Card>
        </div>
    );
};
