import { useEffect, useMemo, useState } from 'react';
import { PageHeader } from '@/components/shared/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import {
    AlertCircle,
    CheckCircle2,
    Clock,
    HelpCircle,
    Loader2,
    RefreshCw,
    Send,
    Users,
} from 'lucide-react';
import { toast } from 'sonner';
import {
    messagingService,
    type BulkMessageJob,
    type MessagingChannel,
    type MessagingChannelStatus,
} from '../services/messaging.service';
import { BulkMessageJobList } from './BulkMessageJobList';

const emptyForm = {
    channel: 'EMAIL' as MessagingChannel,
    title: '',
    content: '',
};

const channelOptions = [{ value: 'EMAIL', label: 'E-posta' }];

const channelLabels: Record<MessagingChannel, string> = {
    EMAIL: 'E-posta',
    SMS: 'SMS (Devre Dışı)',
};

export const BulkMessageSender = () => {
    const [channelStatuses, setChannelStatuses] = useState<MessagingChannelStatus[]>([]);
    const [channelStatusUnavailable, setChannelStatusUnavailable] = useState(false);
    const [jobs, setJobs] = useState<BulkMessageJob[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const [formData, setFormData] = useState(emptyForm);

    useEffect(() => {
        let cancelled = false;

        const fetchInitial = async () => {
            const [messagesResult, statusesResult] = await Promise.allSettled([
                messagingService.getBulkMessages(),
                messagingService.getChannelStatuses(),
            ]);

            if (cancelled) return;

            if (messagesResult.status === 'fulfilled') {
                setJobs(messagesResult.value);
                setError(null);
            } else {
                setError('Mesaj modülü verileri yüklenemedi.');
                toast.error('Mesaj modülü verileri yüklenemedi');
            }

            if (statusesResult.status === 'fulfilled') {
                setChannelStatuses(statusesResult.value ?? []);
                setChannelStatusUnavailable(false);
            } else {
                setChannelStatuses([]);
                setChannelStatusUnavailable(true);
            }

            setLoading(false);
        };

        void fetchInitial();
        return () => {
            cancelled = true;
        };
    }, []);

    const handleRetry = async () => {
        setLoading(true);
        setError(null);

        const [messagesResult, statusesResult] = await Promise.allSettled([
            messagingService.getBulkMessages(),
            messagingService.getChannelStatuses(),
        ]);

        if (messagesResult.status === 'fulfilled') {
            setJobs(messagesResult.value);
            setError(null);
        } else {
            setError('Mesaj modülü verileri yüklenemedi.');
            toast.error('Mesaj modülü verileri yüklenemedi');
        }

        if (statusesResult.status === 'fulfilled') {
            setChannelStatuses(statusesResult.value ?? []);
            setChannelStatusUnavailable(false);
        } else {
            setChannelStatuses([]);
            setChannelStatusUnavailable(true);
        }

        setLoading(false);
    };

    const selectedChannelStatus = useMemo(
        () => channelStatuses.find((status) => status.channel === formData.channel),
        [channelStatuses, formData.channel],
    );

    const handleSubmit = async () => {
        if (!formData.title.trim() || !formData.content.trim()) {
            toast.error('Başlık ve mesaj içeriği zorunludur');
            return;
        }

        try {
            setSubmitting(true);
            const createdJob = await messagingService.createBulkMessage({
                channel: formData.channel,
                title: formData.title.trim(),
                content: formData.content.trim(),
                audienceType: 'ALL_ACTIVE_CUSTOMERS',
            });

            setJobs((current) => [createdJob, ...current]);
            setFormData(emptyForm);

            if (createdJob.status === 'PENDING_PROVIDER') {
                toast.success('Talep kaydedildi. Sağlayıcı entegrasyonu sonrasında işlenecek.');
            } else {
                toast.success('Toplu mesaj kuyruğa alındı');
            }
        } catch {
            toast.error('Toplu mesaj talebi oluşturulamadı');
        } finally {
            setSubmitting(false);
        }
    };

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center h-64 gap-3">
                <Loader2 className="w-8 h-8 animate-spin text-zinc-900" />
                <p className="text-sm font-medium text-zinc-500">
                    Mesajlaşma verileri yükleniyor...
                </p>
            </div>
        );
    }

    if (error) {
        return (
            <div className="space-y-6">
                <PageHeader
                    title="Toplu Mesaj Gönderimi"
                    subtitle="Müşterilerinize e-posta gönderim talepleri oluşturun ve geçmişi takip edin."
                />
                <div className="rounded-2xl border border-red-200 bg-red-50/60 p-8 text-center">
                    <AlertCircle className="mx-auto h-8 w-8 text-red-500 mb-3" />
                    <p className="text-sm font-semibold text-red-700">{error}</p>
                    <Button
                        variant="secondary"
                        className="mt-4"
                        icon={<RefreshCw className="h-4 w-4" />}
                        onClick={() => void handleRetry()}
                    >
                        Tekrar Dene
                    </Button>
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <PageHeader
                title="Toplu Mesaj Gönderimi"
                subtitle="Müşterilerinize e-posta gönderim talepleri oluşturun ve geçmişi takip edin."
            />

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <section className="lg:col-span-5 space-y-4 rounded-2xl border border-zinc-200/80 bg-white p-4 sm:p-6 shadow-sm">
                    <div className="flex items-center justify-between gap-2 pb-3 border-b border-zinc-100">
                        <h2 className="text-base font-semibold text-zinc-900">
                            Yeni Gönderim Talebi
                        </h2>
                        {selectedChannelStatus ? (
                            <Badge
                                variant={selectedChannelStatus.available ? 'success' : 'warning'}
                                dot
                            >
                                {selectedChannelStatus.available ? 'Kanal Hazır' : 'Pasif Kanal'}
                            </Badge>
                        ) : (
                            <Badge variant="neutral" dot>
                                Durum Bilinmiyor
                            </Badge>
                        )}
                    </div>

                    <div
                        className={`rounded-xl border px-3.5 py-3 text-xs leading-relaxed flex items-start gap-2.5 ${
                            selectedChannelStatus?.available
                                ? 'border-emerald-200/80 bg-emerald-50 text-emerald-800'
                                : selectedChannelStatus
                                    ? 'border-amber-200/80 bg-amber-50 text-amber-800'
                                    : 'border-zinc-200/80 bg-zinc-50 text-zinc-600'
                        }`}
                    >
                        {selectedChannelStatus?.available ? (
                            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                        ) : selectedChannelStatus ? (
                            <Clock className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                        ) : (
                            <HelpCircle className="h-4 w-4 text-zinc-500 shrink-0 mt-0.5" />
                        )}
                        <div className="min-w-0 space-y-0.5">
                            <p className="font-semibold">
                                {channelLabels[formData.channel]} Kanal Durumu:{' '}
                                {selectedChannelStatus
                                    ? selectedChannelStatus.available
                                        ? 'Aktif'
                                        : 'Beklemede'
                                    : 'Bilinmiyor'}
                            </p>
                            <p>
                                {selectedChannelStatus
                                    ? selectedChannelStatus.reason
                                    : channelStatusUnavailable
                                        ? 'Kanal durumu bilgisi sunucudan alınamadı. Talebiniz kaydedilebilir.'
                                        : 'Seçili kanal için durum bilgisi bulunamadı.'}
                            </p>
                        </div>
                    </div>

                    <Select
                        label="Kanal"
                        value={formData.channel}
                        onChange={(event) =>
                            setFormData((current) => ({
                                ...current,
                                channel: event.target.value as MessagingChannel,
                            }))
                        }
                        options={channelOptions}
                    />

                    <Input
                        label="Başlık"
                        placeholder="Kampanya başlığı"
                        value={formData.title}
                        onChange={(event) =>
                            setFormData((current) => ({ ...current, title: event.target.value }))
                        }
                    />

                    <Textarea
                        label="Mesaj İçeriği"
                        className="min-h-36"
                        placeholder="Mesajınızı buraya yazın..."
                        value={formData.content}
                        onChange={(event) =>
                            setFormData((current) => ({ ...current, content: event.target.value }))
                        }
                    />

                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-2 border-t border-zinc-100">
                        <p className="text-xs text-zinc-500 inline-flex items-center gap-1.5">
                            <Users className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                            Hedef kitle: Tüm aktif müşteriler
                        </p>
                        <Button
                            onClick={() => void handleSubmit()}
                            loading={submitting}
                            icon={!submitting ? <Send className="w-4 h-4" /> : undefined}
                            className="w-full sm:w-auto font-semibold"
                        >
                            {selectedChannelStatus?.available ? 'Kuyruğa Al' : 'Talebi Kaydet'}
                        </Button>
                    </div>
                </section>

                <BulkMessageJobList jobs={jobs} />
            </div>
        </div>
    );
};
