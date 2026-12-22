import { defineComponent, h, ref, type PropType } from 'vue';
import { parameterValueText, type ParameterField, type ParameterForm, type SmartClient } from '@smartfront/core';

export const ParameterFormView = defineComponent({
  name: 'ParameterFormView',
  props: { form: { type: Object as PropType<ParameterForm>, required: true }, client: { type: Object as PropType<SmartClient>, required: true } },
  setup(props) {
    const values = ref<Record<string, unknown>>({ ...props.form.args });
    const change = (name: string, value: unknown) => { values.value[name] = value; };
    function control(field: ParameterField, id: string) {
      const attributes = { id, name: field.name, required: field.required, 'aria-describedby': `${id}-help` };
      const value = values.value[field.name]; const text = parameterValueText(value);
      if (field.input.type === 'checkbox') return h('input', { ...attributes, required: false, type: 'checkbox', checked: value === true || value === 'true',
        onChange: (event: Event) => change(field.name, (event.target as HTMLInputElement).checked) });
      if (field.input.type === 'select') return select(field, id);
      const input = { ...attributes, value: text, placeholder: field.input.placeholder,
        onInput: (event: Event) => change(field.name, (event.target as HTMLInputElement).value) };
      if (field.input.type === 'textarea') return h('textarea', input);
      return h('input', { ...input, type: field.input.type, step: field.type === 'integer' ? 1 : 'any' });
    }
    function select(field: ParameterField, id: string) {
      const multiple = field.type.endsWith('[]'); const value = values.value[field.name];
      const chosen = Array.isArray(value) ? value.map(String) : [parameterValueText(value)];
      return h('select', { id, name: field.name, required: field.required, multiple, 'aria-describedby': `${id}-help`, onChange: (event: Event) => {
        const input = event.target as HTMLSelectElement;
        change(field.name, multiple ? [...input.selectedOptions].map((option) => option.value) : input.value);
      } }, [!multiple ? h('option', { value: '', selected: chosen.includes('') }, 'Choose a value') : null,
        ...field.options?.map((option) => h('option', { value: String(option.value), selected: chosen.includes(String(option.value)) }, option.label)) ?? [],
      ]);
    }
    function fieldView(field: ParameterField) {
      const id = `${props.form.id}-${field.name}`;
      const hint = field.type.endsWith('[]') && field.input.type !== 'select' ? ' Separate items with commas or new lines.' : '';
      return h('div', { class: 'sf-parameter-field', key: field.name }, [
        h('label', { for: id }, [field.input.label ?? field.name, h('small', { 'aria-hidden': true }, field.required ? 'Required' : 'Optional')]),
        control(field, id), h('p', { id: `${id}-help`, class: 'sf-muted' }, field.description + hint),
      ]);
    }
    return () => h('form', { class: 'sf-parameter-form', 'aria-label': `Parameters for ${props.form.operation}`, onSubmit: (event: Event) => {
      event.preventDefault(); void props.client.submitParameters(props.form.id, values.value);
    } }, [h('h3', props.form.operation), h('p', props.form.description), ...props.form.fields.map(fieldView),
      props.form.errors.length ? h('div', { role: 'alert' }, props.form.errors.map((error) => h('p', error))) : null,
      h('div', { class: 'sf-confirm' }, [h('button', { type: 'submit', class: 'sf-btn sf-btn-primary' }, 'Run operation'),
        h('button', { type: 'button', class: 'sf-btn', onClick: () => props.client.cancelParameters(props.form.id) }, 'Cancel')]),
    ]);
  },
});
