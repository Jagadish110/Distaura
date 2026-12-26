import { z } from 'zod';

export type FieldType = 'text' | 'email' | 'tel' | 'url' | 'date' | 'textarea' | 'select' | 'founder';

export interface Field {
  name: string;
  label: string;
  type: FieldType;
  required?: boolean;
  options?: { value: string; label: string }[];
}

export interface ModuleConfig {
  key: ModuleKey;
  table: string;
  path: string;
  singular: string;
  titleField: string;
  subtitleField?: string;
  /** Select field shown as a badge and a filter. */
  statusField: string;
  /** Fields shown on the record card. */
  summaryFields: string[];
  fields: Field[];
}

export type ModuleKey = 'leads' | 'partnerships' | 'business_records';

const opts = (...values: string[]) =>
  values.map((value) => ({
    value,
    label: (value.charAt(0).toUpperCase() + value.slice(1)).replace(/_/g, ' '),
  }));

export const modules: Record<ModuleKey, ModuleConfig> = {
  leads: {
    key: 'leads',
    table: 'leads',
    path: '/founders/leads',
    singular: 'lead',
    titleField: 'name',
    subtitleField: 'company',
    statusField: 'status',
    summaryFields: ['requirement', 'email', 'phone', 'next_follow_up'],
    fields: [
      { name: 'name', label: 'Name', type: 'text', required: true },
      { name: 'company', label: 'Company', type: 'text' },
      { name: 'email', label: 'Email', type: 'email' },
      { name: 'phone', label: 'Phone', type: 'tel' },
      { name: 'lead_type', label: 'Type', type: 'select', required: true, options: opts('business', 'supplier') },
      { name: 'status', label: 'Status', type: 'select', required: true, options: opts('new', 'contacted', 'qualified', 'proposal', 'won', 'lost') },
      { name: 'source', label: 'Source', type: 'select', required: true, options: opts('manual', 'website', 'whatsapp', 'referral', 'outreach', 'other') },
      { name: 'assigned_to', label: 'Assigned to', type: 'founder' },
      { name: 'budget_range', label: 'Budget range', type: 'text' },
      { name: 'next_follow_up', label: 'Next follow-up', type: 'date' },
      { name: 'requirement', label: 'Requirement', type: 'textarea' },
      { name: 'notes', label: 'Notes', type: 'textarea' },
    ],
  },
  partnerships: {
    key: 'partnerships',
    table: 'partnerships',
    path: '/founders/partnerships',
    singular: 'partnership',
    titleField: 'name',
    subtitleField: 'contact_name',
    statusField: 'status',
    summaryFields: ['capabilities', 'email', 'phone', 'agreement_end'],
    fields: [
      { name: 'name', label: 'Partner name', type: 'text', required: true },
      { name: 'partner_type', label: 'Type', type: 'select', required: true, options: opts('supplier', 'reseller', 'referral', 'other') },
      { name: 'status', label: 'Status', type: 'select', required: true, options: opts('prospect', 'negotiating', 'active', 'paused', 'ended') },
      { name: 'contact_name', label: 'Contact name', type: 'text' },
      { name: 'email', label: 'Email', type: 'email' },
      { name: 'phone', label: 'Phone', type: 'tel' },
      { name: 'website', label: 'Website', type: 'url' },
      { name: 'agreement_start', label: 'Agreement start', type: 'date' },
      { name: 'agreement_end', label: 'Agreement end', type: 'date' },
      { name: 'capabilities', label: 'Capabilities', type: 'textarea' },
      { name: 'commercial_terms', label: 'Commercial terms', type: 'textarea' },
      { name: 'notes', label: 'Notes', type: 'textarea' },
    ],
  },
  business_records: {
    key: 'business_records',
    table: 'business_records',
    path: '/founders/business-data',
    singular: 'record',
    titleField: 'title',
    statusField: 'category',
    summaryFields: ['content'],
    fields: [
      { name: 'title', label: 'Title', type: 'text', required: true },
      { name: 'category', label: 'Category', type: 'select', required: true, options: opts('company_profile', 'brand', 'operations', 'finance', 'legal', 'other') },
      { name: 'content', label: 'Content', type: 'textarea' },
    ],
  },
};

export const documentCategories = opts('legal', 'contract', 'financial', 'brand', 'supplier', 'customer', 'other');

/** Builds the validator from the same config the form renders, so they cannot drift. */
export function schemaFor(config: ModuleConfig) {
  const shape: Record<string, z.ZodType> = {};
  for (const field of config.fields) {
    let base: z.ZodType;
    if (field.type === 'select') {
      base = z.enum(field.options!.map((o) => o.value) as [string, ...string[]]);
    } else if (field.type === 'email') {
      base = z.string().trim().email('Enter a valid email').max(320);
    } else if (field.type === 'url') {
      base = z.string().trim().url('Enter a full URL, including https://').max(500);
    } else if (field.type === 'date') {
      base = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a valid date');
    } else if (field.type === 'founder') {
      base = z.string().uuid();
    } else if (field.type === 'textarea') {
      base = z.string().trim().max(20000);
    } else {
      base = z.string().trim().min(1, `${field.label} is required`).max(300);
    }
    shape[field.name] = field.required
      ? base
      : z.preprocess((v) => (typeof v === 'string' && v.trim() === '' ? null : v), base.nullable());
  }
  return z.object(shape);
}
