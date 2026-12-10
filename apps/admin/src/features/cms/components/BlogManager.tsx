import { formatDateTime } from '@/utils/date';
import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { showDeleteConfirm } from '@/utils/swal';
import { AlertCircle, Loader2, Pencil, Plus, RefreshCw, Rss, Trash } from 'lucide-react';
import { toast } from 'sonner';
import { cmsService, type CreateBlogPostDto } from '../services/cms.service';
import type { BlogPost } from '../types';
import { BlogPostModal } from './BlogPostModal';

const emptyForm: CreateBlogPostDto = {
    title: '',
    slug: '',
    excerpt: '',
    content: '',
    image: '',
    isPublished: false,
};

export const BlogManager = () => {
    const [posts, setPosts] = useState<BlogPost[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const [isOpen, setIsOpen] = useState(false);
    const [editingPost, setEditingPost] = useState<BlogPost | null>(null);
    const [formData, setFormData] = useState<CreateBlogPostDto>(emptyForm);

    useEffect(() => {
        let cancelled = false;

        const fetchInitial = async () => {
            try {
                const data = await cmsService.getBlogPosts();
                if (!cancelled) {
                    setPosts(data);
                    setError(null);
                }
            } catch {
                if (!cancelled) {
                    setError('Blog verileri yüklenemedi.');
                    toast.error('Blog verileri yüklenemedi');
                }
            } finally {
                if (!cancelled) {
                    setLoading(false);
                }
            }
        };

        void fetchInitial();
        return () => {
            cancelled = true;
        };
    }, []);

    const handleRetry = async () => {
        setLoading(true);
        setError(null);
        try {
            setPosts(await cmsService.getBlogPosts());
        } catch {
            setError('Blog verileri yüklenemedi.');
            toast.error('Blog verileri yüklenemedi');
        } finally {
            setLoading(false);
        }
    };

    const openCreate = () => {
        setEditingPost(null);
        setFormData(emptyForm);
        setIsOpen(true);
    };

    const openEdit = (post: BlogPost) => {
        setEditingPost(post);
        setFormData({
            title: post.title,
            slug: post.slug,
            excerpt: post.excerpt,
            content: post.content,
            image: post.image ?? '',
            isPublished: post.isPublished,
        });
        setIsOpen(true);
    };

    const closeModal = () => {
        setIsOpen(false);
        setEditingPost(null);
        setFormData(emptyForm);
    };

    const handleSave = async () => {
        if (!formData.title.trim() || !formData.excerpt.trim() || !formData.content.trim()) {
            toast.error('Başlık, özet ve içerik zorunludur');
            return;
        }

        try {
            setSaving(true);
            const payload = {
                ...formData,
                title: formData.title.trim(),
                excerpt: formData.excerpt.trim(),
                content: formData.content.trim(),
                slug: formData.slug?.trim() || undefined,
                image: formData.image?.trim() || undefined,
            };

            if (editingPost) {
                const updated = await cmsService.updateBlogPost(editingPost.id, payload);
                setPosts((current) =>
                    current.map((post) => (post.id === updated.id ? updated : post)),
                );
                toast.success('Blog yazısı güncellendi');
            } else {
                const created = await cmsService.createBlogPost(payload);
                setPosts((current) => [created, ...current]);
                toast.success('Blog yazısı eklendi');
            }

            closeModal();
        } catch {
            toast.error('Blog yazısı kaydedilemedi');
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async (id: string) => {
        const result = await showDeleteConfirm(
            'Blog Yazısını Sil?',
            'Bu blog yazısı kalıcı olarak silinecektir.',
        );
        if (!result.isConfirmed) return;

        try {
            await cmsService.deleteBlogPost(id);
            setPosts((current) => current.filter((post) => post.id !== id));
            toast.success('Blog yazısı silindi');
        } catch {
            toast.error('Blog yazısı silinemedi');
        }
    };

    const handleTogglePublish = async (post: BlogPost) => {
        try {
            const updated = await cmsService.updateBlogPost(post.id, {
                isPublished: !post.isPublished,
            });
            setPosts((current) =>
                current.map((item) => (item.id === updated.id ? updated : item)),
            );
            toast.success('Yayın durumu güncellendi');
        } catch {
            toast.error('Yayın durumu güncellenemedi');
        }
    };

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center h-64 gap-3 p-4">
                <Loader2 className="w-7 h-7 animate-spin text-zinc-900" />
                <p className="text-sm text-zinc-500">Blog yazıları yükleniyor...</p>
            </div>
        );
    }

    if (error) {
        return (
            <div className="p-4 sm:p-6">
                <div className="rounded-xl border border-red-200 bg-red-50/60 p-8 text-center">
                    <AlertCircle className="mx-auto h-7 w-7 text-red-500 mb-2" />
                    <p className="text-sm font-semibold text-red-700">{error}</p>
                    <Button
                        variant="secondary"
                        size="sm"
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
        <div className="p-4 sm:p-6 space-y-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h2 className="text-base sm:text-lg font-bold text-zinc-900">Blog Yazıları</h2>
                    <p className="text-xs sm:text-sm text-zinc-500 mt-0.5">
                        Müşterileriniz için moda ipuçları ve duyurular yayınlayın.
                    </p>
                </div>
                <Button
                    icon={<Plus className="w-4 h-4" />}
                    className="w-full sm:w-auto font-semibold"
                    onClick={openCreate}
                >
                    Yeni Yazı Ekle
                </Button>
            </div>

            {posts.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 px-4 text-center bg-zinc-50 rounded-2xl border border-zinc-200/80">
                    <Rss className="w-10 h-10 text-zinc-300 mb-3" />
                    <p className="text-sm font-semibold text-zinc-700">
                        Henüz blog yazısı eklenmemiş
                    </p>
                    <p className="text-xs text-zinc-500 mt-1">
                        Müşterilerinizi bilgilendirmek için içerikler oluşturun.
                    </p>
                </div>
            ) : (
                <div className="space-y-3">
                    {posts.map((post) => (
                        <article
                            key={post.id}
                            className="rounded-2xl border border-zinc-200/80 bg-white p-4 sm:p-5 shadow-sm hover:border-zinc-300 motion-safe:transition-colors"
                        >
                            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                                <div className="flex flex-col sm:flex-row gap-4 min-w-0 flex-1">
                                    {post.image && (
                                        <div className="w-full sm:w-28 aspect-video sm:aspect-square rounded-xl overflow-hidden border border-zinc-200 bg-zinc-100 shrink-0">
                                            <img
                                                src={post.image}
                                                alt={post.title}
                                                className="h-full w-full object-cover"
                                            />
                                        </div>
                                    )}
                                    <div className="space-y-2 min-w-0 flex-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <h3 className="font-semibold text-zinc-900 break-words">
                                                {post.title}
                                            </h3>
                                            <Badge
                                                variant={post.isPublished ? 'success' : 'neutral'}
                                                dot
                                            >
                                                {post.isPublished ? 'Yayında' : 'Taslak'}
                                            </Badge>
                                        </div>
                                        <p className="text-sm text-zinc-500 line-clamp-2 break-words">
                                            {post.excerpt}
                                        </p>
                                        <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-zinc-400">
                                            <span className="break-all">Slug: {post.slug}</span>
                                            <span>Yazar: {post.authorName ?? 'Sistem'}</span>
                                            <span>
                                                {formatDateTime(post.updatedAt)}
                                            </span>
                                        </div>
                                    </div>
                                </div>

                                <div className="flex items-center justify-end gap-1.5 pt-3 border-t border-zinc-100 sm:pt-0 sm:border-t-0 shrink-0">
                                    <Button
                                        variant="secondary"
                                        size="sm"
                                        className="min-h-11 px-3 text-xs"
                                        onClick={() => void handleTogglePublish(post)}
                                    >
                                        {post.isPublished ? 'Taslağa Al' : 'Yayınla'}
                                    </Button>
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        className="h-11 w-11 text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100"
                                        onClick={() => openEdit(post)}
                                        aria-label={`${post.title} yazısını düzenle`}
                                        title="Düzenle"
                                    >
                                        <Pencil className="h-4 w-4" />
                                    </Button>
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        className="h-11 w-11 text-zinc-400 hover:text-red-600 hover:bg-red-50"
                                        onClick={() => void handleDelete(post.id)}
                                        aria-label={`${post.title} yazısını sil`}
                                        title="Sil"
                                    >
                                        <Trash className="h-4 w-4" />
                                    </Button>
                                </div>
                            </div>
                        </article>
                    ))}
                </div>
            )}

            <BlogPostModal
                isOpen={isOpen}
                isEditing={Boolean(editingPost)}
                saving={saving}
                formData={formData}
                onClose={closeModal}
                onChange={setFormData}
                onSave={() => void handleSave()}
            />
        </div>
    );
};
