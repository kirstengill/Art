import React, { useEffect, useState } from 'react';
import { CalendarDays, Loader2, Pencil, Trash2, Upload, Video, X } from 'lucide-react';
import { useArtVerse } from '../../context/ArtVerseContext';
import { supabase } from '../../lib/supabase';
import {
  createOnlineClass,
  deleteMyOnlineClass,
  fetchMyOnlineClasses,
  setMyOnlineClassPublished,
  updateMyOnlineClass,
} from '../../db/onlineClassesRepository';
import { ImageCropDialog, readFileAsDataUrl } from '../ui/ImageCropDialog';
import type {
  OnlineClass,
  OnlineClassCategory,
  OnlineClassInput,
  OnlineClassStatus,
} from '../../types/onlineClasses';
import { parseOnlineClassVideoUrl } from '../../utils/onlineClassVideo';

const CATEGORIES: Array<{ value: OnlineClassCategory; label: string }> = [
  { value: 'live_class', label: 'Live Class' },
  { value: 'demonstration', label: 'Demonstration' },
  { value: 'art_tutorial', label: 'Art Tutorial' },
  { value: 'recorded_tutorial', label: 'Recorded Tutorial' },
];

const STATUSES: OnlineClassStatus[] = [
  'draft',
  'scheduled',
  'live',
  'completed',
  'cancelled',
];

interface FormValues {
  title: string;
  description: string;
  instructorName: string;
  category: OnlineClassCategory;
  videoUrl: string;
  scheduledAt: string;
  status: OnlineClassStatus;
  published: boolean;
  thumbnailUrl: string | null;
}

const EMPTY_FORM: FormValues = {
  title: '',
  description: '',
  instructorName: '',
  category: 'live_class',
  videoUrl: '',
  scheduledAt: '',
  status: 'draft',
  published: false,
  thumbnailUrl: null,
};

function inputDate(value: string | null): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function dateLabel(value: string | null): string {
  if (!value) return 'No date set';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Invalid date' : date.toLocaleString();
}

/**
 * "My Classes" section of the artist dashboard: artists create, publish
 * (immediately, without admin approval), edit, unpublish, and delete their
 * own online classes. Ownership comes from the Supabase RLS policies on
 * public.online_classes (created_by = auth.uid()).
 */
export const MyClassesSection: React.FC = () => {
  const { currentUser } = useArtVerse();
  const [classes, setClasses] = useState<OnlineClass[]>([]);
  const [form, setForm] = useState<FormValues>(EMPTY_FORM);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const artistId = currentUser?.role === 'artist' ? currentUser.id : null;

  const loadClasses = async () => {
    if (!artistId) return;
    setLoading(true);
    setError(null);
    try {
      setClasses(await fetchMyOnlineClasses(artistId));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to load your classes.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadClasses();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [artistId]);

  const editClass = (item: OnlineClass) => {
    setEditingId(item.id);
    setForm({
      title: item.title,
      description: item.description,
      instructorName: item.instructorName,
      category: item.category,
      videoUrl: item.videoUrl,
      scheduledAt: inputDate(item.scheduledAt),
      status: item.status,
      published: item.published,
      thumbnailUrl: item.thumbnailUrl,
    });
    setError(null);
    setNotice(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const resetForm = () => {
    setEditingId(null);
    setForm({ ...EMPTY_FORM, instructorName: currentUser?.fullName || '' });
  };

  const setField = <K extends keyof FormValues>(key: K, value: FormValues[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const handleThumbnailSelected = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Class thumbnails must be JPEG, PNG, or WebP images.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Class thumbnails must be 5 MB or smaller before cropping.');
      return;
    }
    if (!supabase) {
      setError('Thumbnail upload is unavailable because Supabase is not configured.');
      return;
    }
    setError(null);
    setCropFile(file);
  };

  const uploadThumbnail = async (dataUrl: string) => {
    if (!supabase || !currentUser) return;
    const storage = supabase.storage;
    setUploading(true);
    setError(null);
    try {
      const match = dataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,/);
      if (!match) throw new Error('Please crop the thumbnail again.');
      const mimeType = match[1];
      const bytes = Uint8Array.from(atob(dataUrl.split(',')[1]), (character) =>
        character.charCodeAt(0)
      );
      if (bytes.byteLength > 5 * 1024 * 1024) {
        throw new Error('Cropped thumbnail must be 5 MB or smaller.');
      }
      const extension = mimeType.split('/')[1].replace('jpeg', 'jpg');
      const path = `${currentUser.id}/${crypto.randomUUID()}.${extension}`;
      const { error: uploadError } = await storage
        .from('online-class-thumbnails')
        .upload(path, bytes, { cacheControl: '3600', contentType: mimeType, upsert: false });
      if (uploadError) throw new Error(`Unable to upload thumbnail: ${uploadError.message}`);
      setForm((value) => ({
        ...value,
        thumbnailUrl: storage.from('online-class-thumbnails').getPublicUrl(path).data.publicUrl,
      }));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to upload thumbnail.');
    } finally {
      setUploading(false);
    }
  };

  const publishStatusFor = (): OnlineClassStatus => {
    if (form.scheduledAt && form.status === 'draft') return 'scheduled';
    if (form.status !== 'draft') return form.status;
    if (form.category === 'recorded_tutorial' || form.category === 'art_tutorial') {
      return 'completed';
    }
    return 'live';
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setNotice(null);
    if (!currentUser || currentUser.role !== 'artist') {
      setError('Only artists can publish classes.');
      return;
    }
    if (!form.title.trim() || !form.instructorName.trim()) {
      setError('Add a class title and instructor name.');
      return;
    }
    if (form.status === 'scheduled' && !form.scheduledAt) {
      setError('Add a starting date and time, or choose a different status.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const video = parseOnlineClassVideoUrl(form.videoUrl);
      const input: OnlineClassInput = {
        title: form.title.trim(),
        description: form.description.trim(),
        thumbnailUrl: form.thumbnailUrl,
        instructorName: form.instructorName.trim(),
        category: form.category,
        provider: video.provider,
        videoUrl: form.videoUrl.trim(),
        videoId: video.videoId,
        scheduledAt: form.scheduledAt ? new Date(form.scheduledAt).toISOString() : null,
        status: form.published ? publishStatusFor() : form.status,
        published: form.published,
      };
      if (editingId) {
        await updateMyOnlineClass(editingId, input, currentUser.id);
        setNotice('Class saved.');
      } else {
        await createOnlineClass(input, currentUser.id);
        setNotice(
          input.published
            ? 'Class published — it is now visible in Online Classes.'
            : 'Class saved as unpublished draft.'
        );
      }
      resetForm();
      await loadClasses();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to save class.');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublish = async (item: OnlineClass) => {
    if (!currentUser) return;
    setError(null);
    setNotice(null);
    try {
      await setMyOnlineClassPublished(item.id, !item.published, currentUser.id);
      setNotice(item.published ? `"${item.title}" is now hidden.` : `"${item.title}" is now live in Online Classes.`);
      await loadClasses();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to update visibility.');
    }
  };

  const handleDelete = async (item: OnlineClass) => {
    if (!currentUser) return;
    if (!window.confirm(`Delete "${item.title}"? This cannot be undone.`)) return;
    setError(null);
    try {
      await deleteMyOnlineClass(item.id, currentUser.id);
      if (editingId === item.id) resetForm();
      await loadClasses();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to delete class.');
    }
  };

  if (!artistId) return null;

  const publishedCount = classes.filter((item) => item.published).length;

  return (
    <section className="space-y-5" aria-labelledby="my-classes-heading">
      <div className="flex items-end justify-between">
        <div>
          <p className="text-xs font-medium tracking-wide text-[#8C6828]">Teach on Louvre Singa</p>
          <h2 id="my-classes-heading" className="font-serif text-2xl sm:text-3xl font-semibold text-[#141312]">
            My Classes
          </h2>
          <p className="text-xs text-[#6B655E] mt-1">
            Create online classes and publish them instantly — no approval needed. You stay the
            owner of every class you publish.
          </p>
        </div>
        <span className="text-xs text-[#6B655E] whitespace-nowrap tabular-nums">
          {publishedCount} published · {classes.length} total
        </span>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      )}
      {notice && (
        <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          {notice}
        </p>
      )}

      <form onSubmit={(event) => void handleSubmit(event)} className="rounded-2xl border border-[#E6DFD3] bg-white p-5 sm:p-7">
        <div className="mb-5 flex items-start justify-between gap-4">
          <h3 className="font-serif text-xl">{editingId ? 'Edit class' : 'Create a class'}</h3>
          {editingId && (
            <button type="button" onClick={resetForm} className="inline-flex items-center gap-1 rounded-lg border border-[#E0D8C8] px-3 py-2 text-xs text-[#5C554C] hover:border-[#B38B40]">
              <X className="h-3.5 w-3.5" /> Cancel edit
            </button>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-xs text-[#5C554C]">
            Class title *
            <input required value={form.title} onChange={(event) => setField('title', event.target.value)} maxLength={180} className="mt-2 w-full rounded-lg border border-[#E0D8C8] bg-[#FAF8F3] px-3 py-2.5 text-sm text-[#141312] focus:border-[#B38B40] focus:outline-none" />
          </label>
          <label className="text-xs text-[#5C554C]">
            Instructor or presenter *
            <input required value={form.instructorName} onChange={(event) => setField('instructorName', event.target.value)} maxLength={120} placeholder={currentUser?.fullName} className="mt-2 w-full rounded-lg border border-[#E0D8C8] bg-[#FAF8F3] px-3 py-2.5 text-sm text-[#141312] focus:border-[#B38B40] focus:outline-none" />
          </label>
          <label className="text-xs text-[#5C554C] sm:col-span-2">
            Description
            <textarea value={form.description} onChange={(event) => setField('description', event.target.value)} rows={4} maxLength={10000} className="mt-2 w-full resize-y rounded-lg border border-[#E0D8C8] bg-[#FAF8F3] px-3 py-2.5 text-sm text-[#141312] focus:border-[#B38B40] focus:outline-none" />
          </label>
          <label className="text-xs text-[#5C554C] sm:col-span-2">
            Video or class access link *
            <input required type="url" value={form.videoUrl} onChange={(event) => setField('videoUrl', event.target.value)} placeholder="https://www.youtube.com/watch?v=…" className="mt-2 w-full rounded-lg border border-[#E0D8C8] bg-[#FAF8F3] px-3 py-2.5 text-sm text-[#141312] placeholder:text-[#9A9184] focus:border-[#B38B40] focus:outline-none" />
            <span className="mt-1 block text-[10px] text-[#8a8073]">
              Paste a YouTube or supported TikTok link; the official player is embedded automatically.
            </span>
          </label>
          <label className="text-xs text-[#5C554C]">
            Category
            <select value={form.category} onChange={(event) => setField('category', event.target.value as OnlineClassCategory)} className="mt-2 w-full rounded-lg border border-[#E0D8C8] bg-[#FAF8F3] px-3 py-2.5 text-sm text-[#141312] focus:border-[#B38B40] focus:outline-none">
              {CATEGORIES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
          </label>
          <label className="text-xs text-[#5C554C]">
            Status
            <select value={form.status} onChange={(event) => setField('status', event.target.value as OnlineClassStatus)} className="mt-2 w-full rounded-lg border border-[#E0D8C8] bg-[#FAF8F3] px-3 py-2.5 text-sm text-[#141312] focus:border-[#B38B40] focus:outline-none">
              {STATUSES.map((item) => <option key={item} value={item}>{item[0].toUpperCase() + item.slice(1)}</option>)}
            </select>
          </label>
          <label className="text-xs text-[#5C554C]">
            Starting date and time (optional)
            <input type="datetime-local" value={form.scheduledAt} onChange={(event) => setField('scheduledAt', event.target.value)} className="mt-2 w-full rounded-lg border border-[#E0D8C8] bg-[#FAF8F3] px-3 py-2.5 text-sm text-[#141312] focus:border-[#B38B40] focus:outline-none [color-scheme:light]" />
          </label>
          <div className="text-xs text-[#5C554C]">
            Class thumbnail
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#E0D8C8] px-3 py-2.5 text-xs text-[#3B352F] hover:border-[#B38B40]">
                <Upload className="h-3.5 w-3.5" /> {uploading ? 'Uploading…' : 'Upload image'}
                <input type="file" accept="image/jpeg,image/png,image/webp" disabled={uploading} onChange={handleThumbnailSelected} className="sr-only" />
              </label>
              {form.thumbnailUrl && (
                <button type="button" onClick={() => setField('thumbnailUrl', null)} className="inline-flex items-center gap-1 text-[11px] text-[#8a8073] hover:text-[#141312]">
                  <X className="h-3 w-3" /> Remove thumbnail
                </button>
              )}
            </div>
          </div>
        </div>

        {form.thumbnailUrl && (
          <div className="mt-4 flex items-center gap-3">
            <img src={form.thumbnailUrl} alt="Class thumbnail preview" className="h-16 w-24 rounded-lg object-cover" />
            <span className="text-[11px] text-[#8a8073]">Thumbnail preview</span>
          </div>
        )}

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-2 text-xs text-[#3B352F]">
            <input
              type="checkbox"
              checked={form.published}
              onChange={(event) => setField('published', event.target.checked)}
              className="accent-[#B38B40]"
            />
            Publish immediately
          </label>
          <button
            type="submit"
            disabled={saving || uploading}
            className="inline-flex items-center gap-2 rounded-lg bg-[#B38B40] px-5 py-3 text-xs font-semibold text-white hover:bg-[#C69D4E] disabled:opacity-50"
          >
            {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {editingId ? (saving ? 'Saving…' : 'Save changes') : form.published ? (saving ? 'Publishing…' : 'Publish class') : (saving ? 'Saving…' : 'Save class')}
          </button>
          <span className="text-[10px] text-[#8a8073]">
            Publishing is instant and public. Louvre Singa may still hide a class if it breaks the house rules.
          </span>
        </div>
      </form>

      {loading ? (
        <p role="status" className="rounded-xl border border-dashed border-[#D8D0C1] bg-white/60 p-8 text-center text-sm text-[#655d50]">Loading your classes…</p>
      ) : classes.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#D8D0C1] bg-white/60 px-6 py-12 text-center">
          <Video className="mx-auto h-8 w-8 text-[#a6813b]" />
          <h3 className="mt-4 font-serif text-xl">You have not created a class yet</h3>
          <p className="mt-2 text-sm text-[#655d50]">Publish your first lesson, demonstration, or tutorial above.</p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[#E6DFD3] bg-white">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead className="bg-[#FAF8F3] text-[#7A7267]">
              <tr>
                <th className="px-4 py-3">Class</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Schedule</th>
                <th className="px-4 py-3">Visibility</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFE9DD]">
              {classes.map((item) => (
                <tr key={item.id}>
                  <td className="px-4 py-4">
                    <p className="font-medium text-[#141312]">{item.title}</p>
                    <p className="mt-1 text-[10px] text-[#8a8073] capitalize">{item.category.replaceAll('_', ' ')}</p>
                  </td>
                  <td className="px-4 py-4 capitalize text-[#6b6456]">{item.status}</td>
                  <td className="px-4 py-4 text-[#6b6456]">
                    <span className="inline-flex items-center gap-1.5"><CalendarDays className="h-3 w-3" />{dateLabel(item.scheduledAt)}</span>
                  </td>
                  <td className="px-4 py-4">
                    <span className={item.published ? 'text-emerald-700' : 'text-[#8a8073]'}>
                      {item.published ? 'Published' : 'Unpublished'}
                    </span>
                  </td>
                  <td className="px-4 py-4">
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => void handleTogglePublish(item)}
                        className="rounded-md border border-[#E0D8C8] px-2.5 py-1.5 text-[#3B352F] hover:border-[#B38B40]"
                      >
                        {item.published ? 'Unpublish' : 'Publish'}
                      </button>
                      <button
                        type="button"
                        onClick={() => editClass(item)}
                        aria-label={`Edit ${item.title}`}
                        className="rounded-md border border-[#E0D8C8] p-1.5 text-[#5C554C] hover:border-[#B38B40] hover:text-[#141312]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(item)}
                        aria-label={`Delete ${item.title}`}
                        className="rounded-md border border-red-200 p-1.5 text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {cropFile && (
        <ImageCropDialog
          file={cropFile}
          title="Frame your class thumbnail"
          defaultFormatId="landscape"
          formatOptions={[
            { id: 'landscape', label: 'Landscape', ratio: 16 / 10 },
            { id: 'square', label: 'Square', ratio: 1 },
            { id: 'original', label: 'Original', ratio: null },
          ]}
          onCancel={() => setCropFile(null)}
          onUseOriginal={(file) => {
            setCropFile(null);
            void readFileAsDataUrl(file).then((dataUrl) => void uploadThumbnail(dataUrl));
          }}
          onApply={(result) => {
            setCropFile(null);
            void uploadThumbnail(result.dataUrl);
          }}
        />
      )}
    </section>
  );
};
