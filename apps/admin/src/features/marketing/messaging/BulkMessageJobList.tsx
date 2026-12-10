import { formatDateTime } from '@/utils/date';
import { Badge } from '@/components/ui/Badge';
import { Mail } from 'lucide-react';
import type { BulkMessageJob, MessagingChannel } from '../services/messaging.service';

const channelLabels: Record<MessagingChannel, string> = {
    EMAIL: 'E-posta',
    SMS: 'SMS',
};

const statusMetaMap: Record<
    BulkMessageJob['status'],
    { label: string; variant: 'warning' | 'info' | 'success' | 'error' }
> = {
    PENDING_PROVIDER: { label: 'Sağlayıcı Bekliyor', variant: 'warning' },
    QUEUED: { label: 'Kuyrukta', variant: 'info' },
    SENT: { label: 'Gönderildi', variant: 'success' },
    FAILED: { label: 'Başarısız', variant: 'error' },
};

interface BulkMessageJobListProps {
    jobs: BulkMessageJob[];
}

export const BulkMessageJobList = ({ jobs }: BulkMessageJobListProps) => {
    return (
        <section className="lg:col-span-7 space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                    <h2 className="text-base sm:text-lg font-bold text-zinc-900">
                        Toplu Mesaj Talepleri
                    </h2>
                    <p className="text-xs sm:text-sm text-zinc-500 mt-0.5">
                        Oluşturulan talepler ve gönderim durumları burada listelenir.
                    </p>
                </div>
                <Badge variant="neutral">{jobs.length} Talep</Badge>
            </div>

            {jobs.length === 0 ? (
                <div className="rounded-2xl border border-zinc-200/80 bg-white px-6 py-14 text-center shadow-sm">
                    <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-zinc-100 text-zinc-400">
                        <Mail className="h-6 w-6" />
                    </div>
                    <p className="text-sm font-semibold text-zinc-700">
                        Henüz toplu mesaj talebi oluşturulmamış.
                    </p>
                    <p className="mt-1 text-xs text-zinc-500">
                        Soldaki formdan ilk gönderim talebinizi oluşturabilirsiniz.
                    </p>
                </div>
            ) : (
                <div className="space-y-3">
                    {jobs.map((job) => {
                        const statusMeta = statusMetaMap[job.status];
                        return (
                            <article
                                key={job.id}
                                className="rounded-2xl border border-zinc-200/80 bg-white p-4 sm:p-5 shadow-sm space-y-3"
                            >
                                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                                    <div className="space-y-1.5 min-w-0">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <h3 className="font-semibold text-zinc-900 break-words">
                                                {job.title}
                                            </h3>
                                            <Badge variant={statusMeta.variant} dot>
                                                {statusMeta.label}
                                            </Badge>
                                        </div>
                                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500">
                                            <span>Kanal: {channelLabels[job.channel]}</span>
                                            <span>
                                                Hedef: {job.audience.recipientCount} müşteri
                                            </span>
                                        </div>
                                    </div>
                                    <div className="text-xs text-zinc-400 sm:text-right shrink-0">
                                        <p>{formatDateTime(job.createdAt)}</p>
                                        <p>{job.requestedByName ?? 'Sistem'}</p>
                                    </div>
                                </div>

                                <p className="text-sm text-zinc-600 whitespace-pre-wrap break-words leading-relaxed">
                                    {job.content}
                                </p>

                                {job.providerReason && (
                                    <div className="rounded-xl border border-zinc-200/80 bg-zinc-50 px-3.5 py-2.5 text-xs text-zinc-600">
                                        {job.providerReason}
                                    </div>
                                )}
                            </article>
                        );
                    })}
                </div>
            )}
        </section>
    );
};
