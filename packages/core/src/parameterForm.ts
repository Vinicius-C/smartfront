import type { OperationMeta, OperationParam, ParameterInputOptions } from './types';
import { resolveSource } from './source';
import { HIDDEN_TEXT } from './freeText';

export interface ParameterOption { value: string | number | boolean; label: string }
export interface ParameterField extends OperationParam {
  input: ParameterInputOptions;
  options?: ParameterOption[];
}
export interface ParameterForm {
  id: string;
  operation: string;
  description: string;
  fields: ParameterField[];
  args: Record<string, unknown>;
  errors: string[];
}

export function parameterFields(meta: OperationMeta, context: Record<string, unknown>, displayContext = context): ParameterField[] {
  return meta.params.map((param) => {
    const options = fieldOptions(param, context, displayContext);
    const override = typeof param.input === 'string' ? { type: param.input } : param.input;
    return { ...param, options, input: { type: defaultInput(param, options), ...override } };
  });
}
function fieldOptions(param: OperationParam, context: Record<string, unknown>, displayContext: Record<string, unknown>): ParameterOption[] | undefined {
  if (param.enum) return param.enum.map((value) => ({ value, label: readableValue(value) }));
  if (param.type === 'boolean') return [{ value: true, label: 'Yes' }, { value: false, label: 'No' }];
  if (!param.source) return;
  const labels = new Map(resolveSource(displayContext, param.source, (item, value) => itemLabel(item) ?? String(value))?.map(({ value, label }) => [value, label]));
  const options = resolveSource(context, param.source)?.flatMap(({ value }) =>
    typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean'
      ? [{ value, label: labels.get(value) ?? String(value) }] : []);
  return options && distinguishOptions(options);
}
function distinguishOptions(options: ParameterOption[]): ParameterOption[] {
  const valuesByLabel = new Map<string, Set<ParameterOption['value']>>();
  for (const { value, label } of options) {
    if (!valuesByLabel.has(label)) valuesByLabel.set(label, new Set());
    valuesByLabel.get(label)!.add(value);
  }
  return options.map((option) => ({ ...option, label: valuesByLabel.get(option.label)!.size > 1 ? `${option.label} (${option.value})` : option.label }));
}
function itemLabel(item: unknown): string | undefined {
  if (!item || typeof item !== 'object') return;
  const record = item as Record<string, unknown>;
  for (const key of ['label', 'displayName', 'name', 'title', 'fullName']) {
    const value = record[key];
    if (typeof value === 'string' && value.trim() && value !== HIDDEN_TEXT) return value.trim();
  }
}
function readableValue(value: string | number | boolean): string {
  if (typeof value !== 'string') return String(value);
  const text = value.replace(/([a-z\d])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}
function defaultInput(param: OperationParam, options?: ParameterOption[]): ParameterInputOptions['type'] {
  if (options) return 'select';
  if (param.type === 'number' || param.type === 'integer') return 'number';
  if (param.type.endsWith('[]')) return 'textarea';
  return 'text';
}
/** Converts control values only; the shared argument validator remains authoritative. */
export function parseParameterValues(fields: ParameterField[], values: Record<string, unknown>): Record<string, unknown> {
  const args: Record<string, unknown> = {};
  for (const field of fields) {
    const value = values[field.name];
    if (value === undefined || value === null || value === '') continue;
    args[field.name] = field.type.endsWith('[]') && typeof value === 'string' ? value.split(/[\n,]/).map((entry) => entry.trim()).filter(Boolean) : value;
  }
  return args;
}
export function parameterValueText(value: unknown): string {
  if (value === undefined || value === null) return '';
  return Array.isArray(value) ? value.join('\n') : String(value);
}
