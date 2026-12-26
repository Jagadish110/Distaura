'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { logSystemEvent, requireFounder } from '@/lib/founders/guard';
import { modules, schemaFor, type ModuleKey } from '@/lib/founders/modules';

// Every action re-checks access, and uses the founder's own session rather than the
// service role, so RLS applies a second, independent check to each query.

export type SaveResult = { error?: string; fieldErrors?: Record<string, string> };

const BUCKET = 'founder-documents';
const idSchema = z.string().uuid();

function moduleConfig(key: ModuleKey) {
  const config = modules[key];
  if (!config) throw new Error('Unknown module');
  return config;
}

export async function saveRecord(
  key: ModuleKey,
  id: string | null,
  values: Record<string, unknown>,
): Promise<SaveResult> {
  await requireFounder();
  const config = moduleConfig(key);

  const parsed = schemaFor(config).safeParse(values);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const name = String(issue.path[0]);
      fieldErrors[name] ??=
        config.fields.find((f) => f.name === name)?.required && values[name] === ''
          ? 'This field is required'
          : issue.message;
    }
    return { fieldErrors };
  }

  const supabase = await createServerSupabaseClient();
  const table = supabase.from(config.table as never) as any;
  const { error } = id
    ? await table.update(parsed.data).eq('id', idSchema.parse(id))
    : await table.insert(parsed.data);

  if (error) {
    console.error(`[founders] save ${config.table} failed:`, error.message);
    return { error: 'Could not save. Please try again.' };
  }

  revalidatePath(config.path);
  revalidatePath('/founders/dashboard');
  return {};
}

export async function deleteRecord(key: ModuleKey, id: string): Promise<SaveResult> {
  await requireFounder();
  const config = moduleConfig(key);
  const supabase = await createServerSupabaseClient();
  const { error } = await (supabase.from(config.table as never) as any)
    .delete()
    .eq('id', idSchema.parse(id));

  if (error) {
    console.error(`[founders] delete ${config.table} failed:`, error.message);
    return { error: 'Could not delete. Please try again.' };
  }
  revalidatePath(config.path);
  revalidatePath('/founders/dashboard');
  return {};
}

const documentSchema = z.object({
  title: z.string().trim().min(1).max(300),
  category: z.enum(['legal', 'contract', 'financial', 'brand', 'supplier', 'customer', 'other']),
  description: z.string().trim().max(5000).nullable(),
  storage_path: z.string().regex(/^[0-9a-f-]{36}\/[\w.-]{1,200}$/),
  file_name: z.string().min(1).max(300),
  mime_type: z.string().max(200).nullable(),
  size_bytes: z.number().int().nonnegative(),
  linked_type: z.enum(['lead', 'partnership']).nullable(),
  linked_id: z.string().uuid().nullable(),
});

/** Saves metadata for a file already uploaded to the private bucket. */
export async function createDocument(input: z.input<typeof documentSchema>): Promise<SaveResult> {
  await requireFounder();
  const parsed = documentSchema.safeParse(input);
  if (!parsed.success) return { error: 'Some document details are invalid.' };

  const supabase = await createServerSupabaseClient();
  const table = supabase.from('business_documents' as never) as any;

  // Re-uploading under the same title and category is a new version.
  const { data: latest } = await table
    .select('version')
    .eq('title', parsed.data.title)
    .eq('category', parsed.data.category)
    .order('version', { ascending: false })
    .limit(1)
    .maybeSingle();

  const { error } = await table.insert({ ...parsed.data, version: (latest?.version ?? 0) + 1 });
  if (error) {
    console.error('[founders] save document failed:', error.message);
    await supabase.storage.from(BUCKET).remove([parsed.data.storage_path]);
    return { error: 'Could not save the document. Please try again.' };
  }

  revalidatePath('/founders/documents');
  revalidatePath('/founders/dashboard');
  return {};
}

/** A short-lived link, issued through the founder's session so Storage RLS applies. */
export async function getDocumentUrl(id: string): Promise<{ url?: string; error?: string }> {
  await requireFounder();
  const supabase = await createServerSupabaseClient();
  const { data: doc } = await (supabase.from('business_documents' as never) as any)
    .select('storage_path, file_name')
    .eq('id', idSchema.parse(id))
    .maybeSingle();
  if (!doc) return { error: 'Document not found.' };

  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(doc.storage_path, 60, { download: doc.file_name });
  if (error || !data) return { error: 'Could not open the document.' };
  return { url: data.signedUrl };
}

export async function deleteDocument(id: string): Promise<SaveResult> {
  await requireFounder();
  const supabase = await createServerSupabaseClient();
  const table = supabase.from('business_documents' as never) as any;

  const { data: doc } = await table
    .select('storage_path')
    .eq('id', idSchema.parse(id))
    .maybeSingle();
  if (!doc) return { error: 'Document not found.' };

  const { error: storageError } = await supabase.storage.from(BUCKET).remove([doc.storage_path]);
  if (storageError) return { error: 'Could not delete the file. Please try again.' };

  const { error } = await table.delete().eq('id', id);
  if (error) return { error: 'Could not delete the document. Please try again.' };

  revalidatePath('/founders/documents');
  revalidatePath('/founders/dashboard');
  return {};
}

export async function recordIdentityEvent(event: 'identity.link_started' | 'identity.unlinked') {
  const user = await requireFounder();
  await logSystemEvent(event, user.id, { provider: 'google' });
  revalidatePath('/founders/security');
}

export async function signOutEverywhere() {
  const user = await requireFounder();
  await logSystemEvent('signout.everywhere', user.id);
  const supabase = await createServerSupabaseClient();
  await supabase.auth.signOut({ scope: 'global' });
  return { ok: true };
}
