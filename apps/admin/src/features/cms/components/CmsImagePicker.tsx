import { useCallback, useState } from 'react';
import { useDropzone } from 'react-dropzone';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/utils';
import { uploadService } from '@/services/upload.service';
import { ImageOff, Loader2, RefreshCw, Trash2, Upload } from 'lucide-react';
import { toast } from 'sonner';

interface CmsImagePickerProps {
    value: string;
    onChange: (url: string) => void;
    folder: string;
    label?: string;
    helperText?: string;
    aspectClassName?: string;
    className?: string;
}

export const CmsImagePicker = ({
    value,
    onChange,
    folder,
    label,
    helperText = 'JPG, PNG, WebP veya GIF formatında görsel seçebilirsiniz.',
    aspectClassName = 'aspect-video',
    className,
}: CmsImagePickerProps) => {
    const [uploading, setUploading] = useState(false);
    const [previewErrorUrl, setPreviewErrorUrl] = useState<string | null>(null);

    const hasPreviewError = Boolean(value && previewErrorUrl === value);

    const handleUploadFiles = useCallback(
        async (acceptedFiles: File[]) => {
            if (acceptedFiles.length === 0) return;

            setUploading(true);
            try {
                const results = await uploadService.uploadMultipleFiles(acceptedFiles, folder);
                const firstItem = Array.isArray(results) ? results.find(Boolean) : undefined;
                const uploadedUrl = firstItem?.url ?? '';

                if (uploadedUrl) {
                    setPreviewErrorUrl(null);
                    onChange(uploadedUrl);
                    toast.success('Görsel yüklendi');
                } else {
                    toast.error('Görsel yüklenemedi');
                }
            } catch (error) {
                console.error('CMS image upload failed:', error);
                toast.error('Görsel yüklenirken bir hata oluştu');
            } finally {
                setUploading(false);
            }
        },
        [folder, onChange],
    );

    const handleRemove = async () => {
        const previousUrl = value;
        setPreviewErrorUrl(null);
        onChange('');

        try {
            if (previousUrl) {
                const filename = previousUrl.split('/').pop();
                if (filename) {
                    await uploadService.deleteFile(filename, folder);
                }
            }
        } catch (error) {
            console.error('CMS image delete failed:', error);
        }
    };

    const { getRootProps, getInputProps, isDragActive, open } = useDropzone({
        onDrop: handleUploadFiles,
        accept: {
            'image/*': ['.jpeg', '.jpg', '.png', '.webp', '.gif'],
        },
        maxFiles: 1,
        multiple: false,
        noClick: true,
        disabled: uploading,
    });

    return (
        <div className={cn('space-y-2.5', className)}>
            {label && <span className="block text-sm font-medium text-zinc-700">{label}</span>}

            <div
                {...getRootProps()}
                className={cn(
                    'rounded-xl border-2 border-dashed border-zinc-200 bg-zinc-50/70 p-3 sm:p-4 motion-safe:transition-colors motion-safe:duration-150',
                    isDragActive && 'border-zinc-900 bg-zinc-100',
                    uploading && 'opacity-70',
                )}
            >
                <input {...getInputProps()} aria-label={label ?? 'Görsel dosyası seç'} />

                {value ? (
                    <div className="space-y-3">
                        <div
                            className={cn(
                                'relative w-full overflow-hidden rounded-lg border border-zinc-200 bg-white',
                                aspectClassName,
                            )}
                        >
                            {hasPreviewError ? (
                                <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-4 text-center text-zinc-400">
                                    <ImageOff className="h-7 w-7" />
                                    <span className="text-xs font-medium">
                                        Görsel önizlemesi yüklenemedi
                                    </span>
                                </div>
                            ) : (
                                <img
                                    src={value}
                                    alt={label ?? 'Yüklenen görsel önizlemesi'}
                                    onError={() => setPreviewErrorUrl(value)}
                                    className="h-full w-full object-cover"
                                />
                            )}

                            {uploading && (
                                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/50 text-white">
                                    <Loader2 className="h-6 w-6 animate-spin" />
                                    <span className="text-xs font-medium">Yükleniyor...</span>
                                </div>
                            )}
                        </div>

                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                            <Button
                                type="button"
                                variant="secondary"
                                onClick={open}
                                disabled={uploading}
                                icon={<RefreshCw className="h-4 w-4" />}
                                className="min-h-11 flex-1 sm:flex-none"
                            >
                                Görseli Değiştir
                            </Button>
                            <Button
                                type="button"
                                variant="ghost"
                                onClick={() => void handleRemove()}
                                disabled={uploading}
                                icon={<Trash2 className="h-4 w-4" />}
                                className="min-h-11 flex-1 sm:flex-none text-red-600 hover:bg-red-50 hover:text-red-700"
                            >
                                Görseli Kaldır
                            </Button>
                        </div>
                    </div>
                ) : (
                    <div className="flex flex-col items-center justify-center py-4 sm:py-5 text-center gap-3">
                        {uploading ? (
                            <div className="flex flex-col items-center gap-2 py-2">
                                <Loader2 className="h-7 w-7 animate-spin text-zinc-800" />
                                <p className="text-sm font-medium text-zinc-600">
                                    Görsel yükleniyor...
                                </p>
                            </div>
                        ) : (
                            <>
                                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-white border border-zinc-200 text-zinc-500 shadow-sm">
                                    <Upload className="h-5 w-5" />
                                </div>
                                <div className="space-y-1">
                                    <p className="text-sm font-semibold text-zinc-800">
                                        {isDragActive
                                            ? 'Görseli buraya bırakın'
                                            : 'Görsel yükleyin'}
                                    </p>
                                    <p className="text-xs text-zinc-500 max-w-xs mx-auto">
                                        {helperText}
                                    </p>
                                </div>
                                <Button
                                    type="button"
                                    variant="secondary"
                                    onClick={open}
                                    icon={<Upload className="h-4 w-4" />}
                                    className="w-full sm:w-auto min-h-11"
                                >
                                    Cihazdan Görsel Seç
                                </Button>
                                <p className="hidden sm:block text-[11px] text-zinc-400">
                                    veya görseli bu alana sürükleyip bırakın
                                </p>
                            </>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
};
