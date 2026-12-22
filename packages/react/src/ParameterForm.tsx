import { useState } from 'react';
import { parameterValueText, type ParameterField, type ParameterForm, type SmartClient } from '@smartfront/core';

export function ParameterFormView({ form, client }: { form: ParameterForm | null; client: SmartClient }) {
  return form ? <ParameterFormEditor key={form.id} form={form} client={client} /> : null;
}
function ParameterFormEditor({ form, client }: { form: ParameterForm; client: SmartClient }) {
  const [values, setValues] = useState<Record<string, unknown>>(() => ({ ...form.args }));
  const change = (name: string, value: unknown) => setValues((current) => ({ ...current, [name]: value }));
  return <form className="sf-parameter-form" aria-label={`Parameters for ${form.operation}`} onSubmit={(event) => { event.preventDefault(); void client.submitParameters(form.id, values); }}>
    <h3>{form.operation}</h3><p>{form.description}</p>
    {form.fields.map((field) => {
      const id = `${form.id}-${field.name}`;
      return <div className="sf-parameter-field" key={field.name}>
        <label htmlFor={id}>{field.input.label ?? field.name}<small aria-hidden="true">{field.required ? 'Required' : 'Optional'}</small></label>
        <FieldControl field={field} id={id} value={values[field.name]} change={(value) => change(field.name, value)} />
        <p id={`${id}-help`} className="sf-muted">{field.description}{field.type.endsWith('[]') && field.input.type !== 'select' ? ' Separate items with commas or new lines.' : ''}</p>
      </div>;
    })}
    {!!form.errors.length && <div role="alert">{form.errors.map((error) => <p key={error}>{error}</p>)}</div>}
    <div className="sf-confirm"><button type="submit" className="sf-btn sf-btn-primary">Run operation</button>
      <button type="button" className="sf-btn" onClick={() => client.cancelParameters(form.id)}>Cancel</button></div>
  </form>;
}
function FieldControl({ field, id, value, change }: { field: ParameterField; id: string; value: unknown; change: (value: unknown) => void }) {
  const attributes = { id, name: field.name, required: field.required, 'aria-describedby': `${id}-help` };
  const text = parameterValueText(value);
  if (field.input.type === 'checkbox') return <input {...attributes} required={false} type="checkbox" checked={value === true || value === 'true'} onChange={(event) => change(event.target.checked)} />;
  if (field.input.type === 'textarea') return <textarea {...attributes} value={text} placeholder={field.input.placeholder} onChange={(event) => change(event.target.value)} />;
  if (field.input.type === 'select') {
    const multiple = field.type.endsWith('[]');
    const selected = multiple ? selectedValues(value) : text;
    return <select {...attributes} multiple={multiple} value={selected} onChange={(event) => change(multiple ? [...event.target.selectedOptions].map((option) => option.value) : event.target.value)}>
      {!multiple && <option value="">Choose a value</option>}
      {field.options?.map((option) => <option key={String(option.value)} value={String(option.value)}>{option.label}</option>)}
    </select>;
  }
  return <input {...attributes} type={field.input.type} value={text} step={field.type === 'integer' ? 1 : 'any'} placeholder={field.input.placeholder} onChange={(event) => change(event.target.value)} />;
}
function selectedValues(value: unknown): string[] { return Array.isArray(value) ? value.map(String) : []; }
