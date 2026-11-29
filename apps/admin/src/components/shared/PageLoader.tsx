import { Loader2 } from 'lucide-react';

export const PageLoader = () => {
    return (
        <div className="min-h-[40vh] flex flex-col items-center justify-center gap-2">
            <Loader2 className="w-8 h-8 animate-spin text-zinc-400" />
            <p className="text-sm text-zinc-500">Yükleniyor...</p>
        </div>
    );
};
