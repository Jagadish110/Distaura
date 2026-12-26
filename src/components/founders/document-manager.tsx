'use client';

import { useMemo, useState, useTransition } from 'react';
import { Download, FileText, Loader2, Search, Trash2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { createClient } from '@/lib/supabase/client';
import { createDocument, deleteDocument, getDocumentUrl } from '@/lib/founders/actions';
import { documentCategories } from '@/lib/founders/modules';
import { inputClass, labelClass, primaryClass } from '@/components/founders/auth-forms';

const MAX_BYTES = 50 * 1024 * 1024;

type Doc = {
  id: string;
  title: string;
  category: string;
  description: string | null;
  file_name: string;
  size_bytes: number | null;
  version: number;
  linked_type: 'lead' | 'partnership' | null;
  linked_id: string | null;
  created_at: string;
};
type Option = { id: string; name: string };

function formatSize(bytes: number | null) {
  if (!bytes) return '';
  return bytes < 1024 * 1024 ? `${Math.ceil(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function DocumentManager({
  documents,
  leads,
  partnerships,
}: {
  documents: Doc[];
  leads: Option[];
  partnerships: Option[];
}) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');

  const linkedName = (doc: Doc) =>
    (doc.linked_type === 'lead' ? leads : partnerships).find((o) => o.id === doc.linked_id)?.name;

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return documents.filter(
      (d) =>
        (category === 'all' || d.category === category) &&
        (!q || `${d.title} ${d.file_name} ${d.description ?? ''}`.toLowerCase().includes(q)),
    );
  }, [documents, query, category]);

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[1fr_20rem]">
      <div className="min-w-0 lg:order-1">
        <div className="mb-4 flex flex-wrap gap-3">
          <div className="relative min-w-52 flex-1">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-stone-500" />
            <input
              aria-label="Search documents"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search documents"
              className="w-full rounded-xl border border-white/10 bg-[#171815] py-2.5 pl-9 pr-3 text-sm placeholder:text-stone-600 focus:border-[var(--lime)] focus:outline-none"
            />
          </div>
          <select
            aria-label="Filter by category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="rounded-xl border border-white/10 bg-[#171815] px-3 py-2.5 text-sm focus:border-[var(--lime)] focus:outline-none"
          >
            <option value="all">All categories</option>
            {documentCategories.map((c) => (
              <option key={c.value} value={c.value}>{c.label}</option>
            ))}
          </select>
        </div>

        {visible.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/15 p-12 text-center text-sm text-stone-400">
            {documents.length === 0 ? 'No documents yet. Upload your first one.' : 'No documents match your search.'}
          </div>
        ) : (
          <ul className="space-y-2.5">
            {visible.map((doc) => (
              <DocumentRow key={doc.id} doc={doc} linked={linkedName(doc)} />
            ))}
          </ul>
        )}
      </div>

      <UploadForm leads={leads} partnerships={partnerships} />
    </div>
  );
}

function DocumentRow({ doc, linked }: { doc: Doc; linked?: string }) {
  const [pending, start] = useTransition();

  function open() {
    // Open synchronously so the browser does not treat it as an unrequested pop-up.
    const tab = window.open('', '_blank');
    start(async () => {
      const result = await getDocumentUrl(doc.id);
      if (result.url && tab) {
        tab.opener = null;
        tab.location.href = result.url;
      } else {
        tab?.close();
        toast.error(result.error ?? 'Could not open the document.');
      }
    });
  }

  function remove() {
    if (!window.confirm(`Delete "${doc.title}" (v${doc.version})? This cannot be undone.`)) return;
    start(async () => {
      const result = await deleteDocument(doc.id);
      if (result.error) toast.error(result.error);
      else toast.success('Deleted.');
    });
  }

  return (
    <li className="flex flex-wrap items-center gap-3 rounded-2xl border border-white/10 bg-[#171815] p-4">
      <FileText className="size-5 shrink-0 text-[var(--lime)]" />
      <div className="min-w-40 flex-1">
        <p className="truncate font-medium">
          {doc.title} <span className="text-xs font-normal text-stone-500">v{doc.version}</span>
        </p>
        <p className="truncate text-xs text-stone-400">
          <span className="capitalize">{doc.category}</span> · {doc.file_name}
          {doc.size_bytes ? ` · ${formatSize(doc.size_bytes)}` : ''}
          {linked ? ` · ${linked}` : ''}
        </p>
        {doc.description && <p className="mt-1 line-clamp-2 text-xs text-stone-400">{doc.description}</p>}
      </div>
      <div className="flex gap-1">
        <button onClick={open} disabled={pending} aria-label={`Download ${doc.title}`} className="rounded-lg p-2.5 text-stone-300 hover:bg-white/5 disabled:opacity-50">
          {pending ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
        </button>
        <button onClick={remove} disabled={pending} aria-label={`Delete ${doc.title}`} className="rounded-lg p-2.5 text-red-300 hover:bg-red-500/10 disabled:opacity-50">
          <Trash2 className="size-4" />
        </button>
      </div>
    </li>
  );
}

function UploadForm({ leads, partnerships }: { leads: Option[]; partnerships: Option[] }) {
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('legal');
  const [description, setDescription] = useState('');
  const [link, setLink] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return setError('Choose a file to upload.');
    if (file.size > MAX_BYTES) return setError('Files can be up to 50 MB.');
    setBusy(true);
    setError(undefined);

    // Uploaded with the founder's own session, so Storage RLS decides, not this code.
    const safeName = file.name.replace(/[^\w.-]+/g, '_').slice(-200) || 'file';
    const path = `${crypto.randomUUID()}/${safeName}`;
    const storage = createClient().storage.from('founder-documents');
    const { error: uploadError } = await storage.upload(path, file, { contentType: file.type || undefined });
    if (uploadError) {
      setError('The upload failed. Please try again.');
      setBusy(false);
      return;
    }

    const [linkedType, linkedId] = link ? link.split(':') : [null, null];
    const result = await createDocument({
      title: title.trim() || file.name,
      category: category as 'legal',
      description: description.trim() || null,
      storage_path: path,
      file_name: file.name,
      mime_type: file.type || null,
      size_bytes: file.size,
      linked_type: linkedType as 'lead' | 'partnership' | null,
      linked_id: linkedId,
    });
    setBusy(false);

    if (result.error) return setError(result.error);
    toast.success('Document uploaded.');
    setFile(null);
    setTitle('');
    setDescription('');
    setLink('');
    (e.target as HTMLFormElement).reset();
  }

  return (
    <form onSubmit={submit} className="space-y-4 rounded-2xl border border-white/10 bg-[#171815] p-5 lg:order-2">
      <h2 className="font-display text-lg font-semibold">Upload a document</h2>
      <div>
        <label htmlFor="file" className={labelClass}>File (up to 50 MB)</label>
        <input
          id="file"
          type="file"
          required
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          className={`${inputClass} file:mr-3 file:rounded-lg file:border-0 file:bg-white/10 file:px-2.5 file:py-1 file:text-xs file:text-stone-200`}
        />
      </div>
      <div>
        <label htmlFor="title" className={labelClass}>Title</label>
        <input id="title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Defaults to the file name" className={inputClass} />
        <p className="mt-1 text-xs text-stone-500">Same title and category saves it as a new version.</p>
      </div>
      <div>
        <label htmlFor="category" className={labelClass}>Category</label>
        <select id="category" value={category} onChange={(e) => setCategory(e.target.value)} className={inputClass}>
          {documentCategories.map((c) => (
            <option key={c.value} value={c.value}>{c.label}</option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="link" className={labelClass}>Linked to</label>
        <select id="link" value={link} onChange={(e) => setLink(e.target.value)} className={inputClass}>
          <option value="">Nothing</option>
          {partnerships.length > 0 && (
            <optgroup label="Partnerships">
              {partnerships.map((p) => <option key={p.id} value={`partnership:${p.id}`}>{p.name}</option>)}
            </optgroup>
          )}
          {leads.length > 0 && (
            <optgroup label="Leads">
              {leads.map((l) => <option key={l.id} value={`lead:${l.id}`}>{l.name}</option>)}
            </optgroup>
          )}
        </select>
      </div>
      <div>
        <label htmlFor="description" className={labelClass}>Description</label>
        <textarea id="description" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} className={inputClass} />
      </div>
      {error && <p role="alert" className="text-xs text-red-300">{error}</p>}
      <button type="submit" disabled={busy} className={primaryClass}>
        {busy ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
        Upload
      </button>
    </form>
  );
}
