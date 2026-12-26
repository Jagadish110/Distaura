'use client';

import { useMemo, useState, useTransition } from 'react';
import { Loader2, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { deleteRecord, saveRecord } from '@/lib/founders/actions';
import { modules, type Field, type ModuleKey } from '@/lib/founders/modules';
import { inputClass, labelClass, primaryClass } from '@/components/founders/auth-forms';

export type Row = Record<string, any> & { id: string };
export type Founder = { user_id: string; founder_name: string };

const pretty = (v: string) => (v.charAt(0).toUpperCase() + v.slice(1)).replace(/_/g, ' ');

function defaults(fields: Field[], row: Row | null) {
  return Object.fromEntries(
    fields.map((f) => [f.name, row?.[f.name] ?? (f.type === 'select' ? f.options![0].value : '')]),
  );
}

export function RecordManager({
  moduleKey,
  rows,
  founders = [],
}: {
  moduleKey: ModuleKey;
  rows: Row[];
  founders?: Founder[];
}) {
  const config = modules[moduleKey];
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [editing, setEditing] = useState<Row | 'new' | null>(null);
  const statusField = config.fields.find((f) => f.name === config.statusField)!;

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter(
      (row) =>
        (status === 'all' || row[config.statusField] === status) &&
        (!q || config.fields.some((f) => String(row[f.name] ?? '').toLowerCase().includes(q))),
    );
  }, [rows, query, status, config]);

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <div className="relative min-w-52 flex-1">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-stone-500" />
          <input
            aria-label={`Search ${config.singular}s`}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search ${config.singular}s`}
            className="w-full rounded-xl border border-white/10 bg-[#171815] py-2.5 pl-9 pr-3 text-sm placeholder:text-stone-600 focus:border-[var(--lime)] focus:outline-none"
          />
        </div>
        <select
          aria-label={`Filter by ${statusField.label.toLowerCase()}`}
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="rounded-xl border border-white/10 bg-[#171815] px-3 py-2.5 text-sm focus:border-[var(--lime)] focus:outline-none"
        >
          <option value="all">All {statusField.label.toLowerCase()}</option>
          {statusField.options!.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
        <button
          onClick={() => setEditing('new')}
          className="flex items-center gap-2 rounded-xl bg-[var(--lime)] px-4 py-2.5 text-sm font-bold text-stone-950 hover:bg-[var(--lime-hi)]"
        >
          <Plus className="size-4" /> Add {config.singular}
        </button>
      </div>

      {visible.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/15 p-12 text-center text-sm text-stone-400">
          {rows.length === 0 ? `No ${config.singular}s yet. Add your first one.` : `No ${config.singular}s match your search.`}
        </div>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {visible.map((row) => (
            <RecordCard
              key={row.id}
              row={row}
              moduleKey={moduleKey}
              founders={founders}
              onEdit={() => setEditing(row)}
            />
          ))}
        </ul>
      )}

      {editing && (
        <RecordDialog
          moduleKey={moduleKey}
          row={editing === 'new' ? null : editing}
          founders={founders}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}

function RecordCard({
  row,
  moduleKey,
  founders,
  onEdit,
}: {
  row: Row;
  moduleKey: ModuleKey;
  founders: Founder[];
  onEdit: () => void;
}) {
  const config = modules[moduleKey];
  const [pending, start] = useTransition();
  const assignee = founders.find((f) => f.user_id === row.assigned_to)?.founder_name;
  const labelOf = (name: string) => config.fields.find((f) => f.name === name)?.label ?? name;

  function remove() {
    if (!window.confirm(`Delete "${row[config.titleField]}"? This cannot be undone.`)) return;
    start(async () => {
      const result = await deleteRecord(moduleKey, row.id);
      if (result.error) toast.error(result.error);
      else toast.success('Deleted.');
    });
  }

  return (
    <li className="flex flex-col rounded-2xl border border-white/10 bg-[#171815] p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="truncate font-display text-lg font-semibold">{row[config.titleField]}</h2>
          {config.subtitleField && row[config.subtitleField] && (
            <p className="truncate text-sm text-stone-400">{row[config.subtitleField]}</p>
          )}
        </div>
        <span className="shrink-0 rounded-md border border-[var(--lime)]/25 bg-[var(--lime)]/10 px-2 py-0.5 text-xs font-medium text-[var(--lime-hi)]">
          {pretty(row[config.statusField])}
        </span>
      </div>

      <dl className="mt-3 flex-1 space-y-1.5 text-sm">
        {config.summaryFields
          .filter((name) => row[name])
          .map((name) => (
            <div key={name} className="flex gap-2">
              <dt className="w-28 shrink-0 text-stone-500">{labelOf(name)}</dt>
              <dd className="line-clamp-3 min-w-0 break-words whitespace-pre-line text-stone-300">{row[name]}</dd>
            </div>
          ))}
        {assignee && (
          <div className="flex gap-2">
            <dt className="w-28 shrink-0 text-stone-500">Assigned to</dt>
            <dd className="text-stone-300">{assignee}</dd>
          </div>
        )}
      </dl>

      <div className="mt-4 flex gap-2 border-t border-white/5 pt-3">
        <button onClick={onEdit} className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-stone-300 hover:bg-white/5">
          <Pencil className="size-3.5" /> Edit
        </button>
        <button onClick={remove} disabled={pending} className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-red-300 hover:bg-red-500/10 disabled:opacity-50">
          {pending ? <Loader2 className="size-3.5 animate-spin" /> : <Trash2 className="size-3.5" />} Delete
        </button>
      </div>
    </li>
  );
}

function RecordDialog({
  moduleKey,
  row,
  founders,
  onClose,
}: {
  moduleKey: ModuleKey;
  row: Row | null;
  founders: Founder[];
  onClose: () => void;
}) {
  const config = modules[moduleKey];
  const [values, setValues] = useState<Record<string, any>>(() => defaults(config.fields, row));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string>();
  const [pending, start] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    start(async () => {
      const result = await saveRecord(moduleKey, row?.id ?? null, values);
      setErrors(result.fieldErrors ?? {});
      setFormError(result.error);
      if (!result.error && !result.fieldErrors) {
        toast.success('Saved.');
        onClose();
      }
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={row ? `Edit ${config.singular}` : `Add ${config.singular}`}>
      <form onSubmit={submit} className="flex max-h-[92dvh] w-full max-w-2xl flex-col rounded-t-3xl border border-white/10 bg-[#171815] sm:rounded-3xl">
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <h2 className="font-display text-lg font-bold">{row ? 'Edit' : 'Add'} {config.singular}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-2 text-stone-400 hover:bg-white/5">
            <X className="size-4" />
          </button>
        </div>

        <div className="grid gap-4 overflow-y-auto px-6 py-5 sm:grid-cols-2">
          {config.fields.map((field) => (
            <div key={field.name} className={field.type === 'textarea' ? 'sm:col-span-2' : ''}>
              <label htmlFor={field.name} className={labelClass}>
                {field.label}
                {field.required && <span className="text-[var(--lime)]"> *</span>}
              </label>
              <FieldInput
                field={field}
                founders={founders}
                value={values[field.name]}
                onChange={(v) => setValues((prev) => ({ ...prev, [field.name]: v }))}
              />
              {errors[field.name] && <p className="mt-1 text-xs text-red-300">{errors[field.name]}</p>}
            </div>
          ))}
        </div>

        <div className="border-t border-white/10 px-6 py-4">
          {formError && <p role="alert" className="mb-3 text-xs text-red-300">{formError}</p>}
          <button type="submit" disabled={pending} className={primaryClass}>
            {pending && <Loader2 className="size-4 animate-spin" />}
            Save {config.singular}
          </button>
        </div>
      </form>
    </div>
  );
}

function FieldInput({
  field,
  value,
  onChange,
  founders,
}: {
  field: Field;
  value: any;
  onChange: (value: string) => void;
  founders: Founder[];
}) {
  const shared = {
    id: field.name,
    value: value ?? '',
    className: inputClass,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
      onChange(e.target.value),
  };

  if (field.type === 'textarea') return <textarea rows={4} {...shared} />;
  if (field.type === 'select') {
    return (
      <select {...shared}>
        {field.options!.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    );
  }
  if (field.type === 'founder') {
    return (
      <select {...shared}>
        <option value="">Unassigned</option>
        {founders.map((f) => (
          <option key={f.user_id} value={f.user_id}>{f.founder_name}</option>
        ))}
      </select>
    );
  }
  return <input type={field.type} {...shared} />;
}
