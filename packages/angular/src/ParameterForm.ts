import { Component, Input, type OnChanges } from '@angular/core';
import { parameterValueText, type ParameterField, type ParameterForm, type SmartClient } from '@smartfront/core';

@Component({ selector: 'smart-parameter-form', standalone: true, template: `
  <form class="sf-parameter-form" [attr.aria-label]="'Parameters for ' + form.operation" (submit)="submit($event)">
    <h3>{{ form.operation }}</h3><p>{{ form.description }}</p>
    @for (field of form.fields; track field.name) {
      <div class="sf-parameter-field">
        <label [for]="id(field)">{{ field.input.label ?? field.name }}<small aria-hidden="true">{{ field.required ? 'Required' : 'Optional' }}</small></label>
        @switch (field.input.type) {
          @case ('checkbox') { <input [id]="id(field)" [name]="field.name" type="checkbox" [checked]="checked(field)" (change)="edit(field, $event)" /> }
          @case ('textarea') { <textarea [id]="id(field)" [name]="field.name" [required]="field.required" [value]="text(field)" [placeholder]="field.input.placeholder ?? ''" [attr.aria-describedby]="id(field) + '-help'" (input)="edit(field, $event)"></textarea> }
          @case ('select') {
            <select [id]="id(field)" [name]="field.name" [required]="field.required" [multiple]="field.type.endsWith('[]')" [attr.aria-describedby]="id(field) + '-help'" (change)="edit(field, $event)">
              @if (!field.type.endsWith('[]')) { <option value="" [selected]="text(field) === ''">Choose a value</option> }
              @for (option of field.options; track option.value) { <option [value]="option.value" [selected]="selected(field, option.value)">{{ option.label }}</option> }
            </select>
          }
          @default { <input [id]="id(field)" [name]="field.name" [type]="field.input.type" [required]="field.required" [value]="text(field)" [step]="field.type === 'integer' ? '1' : 'any'" [placeholder]="field.input.placeholder ?? ''" [attr.aria-describedby]="id(field) + '-help'" (input)="edit(field, $event)" /> }
        }
        <p [id]="id(field) + '-help'" class="sf-muted">{{ field.description }}{{ field.type.endsWith('[]') && field.input.type !== 'select' ? ' Separate items with commas or new lines.' : '' }}</p>
      </div>
    }
    @if (form.errors.length) { <div role="alert">@for (error of form.errors; track error) { <p>{{ error }}</p> }</div> }
    <div class="sf-confirm"><button type="submit" class="sf-btn sf-btn-primary">Run operation</button>
      <button type="button" class="sf-btn" (click)="client.cancelParameters(form.id)">Cancel</button></div>
  </form>
` })
export class ParameterFormView implements OnChanges {
  @Input({ required: true }) form!: ParameterForm;
  @Input({ required: true }) client!: SmartClient;
  private values: Record<string, unknown> = {};
  private previousId?: string;
  ngOnChanges(): void {
    if (this.form.id === this.previousId) return;
    this.previousId = this.form.id; this.values = { ...this.form.args };
  }
  id(field: ParameterField): string { return `${this.form.id}-${field.name}`; }
  text(field: ParameterField): string { return parameterValueText(this.values[field.name]); }
  checked(field: ParameterField): boolean { return this.values[field.name] === true || this.values[field.name] === 'true'; }
  selected(field: ParameterField, value: unknown): boolean {
    const current = this.values[field.name];
    return Array.isArray(current) ? current.map(String).includes(String(value)) : parameterValueText(current) === String(value);
  }
  edit(field: ParameterField, event: Event): void {
    const target = event.target as HTMLInputElement | HTMLSelectElement;
    const value = field.input.type === 'checkbox' ? (target as HTMLInputElement).checked : this.controlValue(field, target);
    this.values[field.name] = value;
  }
  private controlValue(field: ParameterField, target: HTMLInputElement | HTMLSelectElement): unknown {
    return field.input.type === 'select' && field.type.endsWith('[]') ? [...(target as HTMLSelectElement).selectedOptions].map((option) => option.value) : target.value;
  }
  submit(event: Event): void { event.preventDefault(); void this.client.submitParameters(this.form.id, this.values); }
}
