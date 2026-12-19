/*
 * File: pkg/angular.ts
 * Desc: Connects Angular input changes and view lifecycle hooks to the package binding.
 * Deps: @angular/core, @angular/forms, ./binding.mjs.
 * Copyright (c) 2026 Andrés Trujillo [Mateus] @byUwUr
 */

import type { OnChanges, OnDestroy } from "@angular/core";
import { afterNextRender, Component, ElementRef, EventEmitter, forwardRef, inject, Input, Output } from "@angular/core";
import type { ControlValueAccessor } from "@angular/forms";
import { NG_VALUE_ACCESSOR } from "@angular/forms";
import type { Instance, Options, Value } from "./binding.mjs";
import { bindView } from "./binding.mjs";

@Component({
  selector: "MDedit, by-md-edit",
  standalone: true,
  template: "",
  host: { "(focusout)": "onFocusOut($event)", "[inert]": "disabled", "[attr.aria-disabled]": "disabled || null" },
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => MDedit), multi: true }]
})
export class MDedit implements OnChanges, OnDestroy, ControlValueAccessor {
  @Input() value?: Value;
  @Input() options?: Options;
  @Input() defaultValue?: Value;
  @Output() readonly valueChange = new EventEmitter<string>();
  disabled = false;
  private formChange: (value: string) => void = () => {};
  private formTouched: () => void = () => {};
  @Output() readonly ready: EventEmitter<Instance> = new EventEmitter();
  @Output() readonly viewError = new EventEmitter<unknown>();
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private binding?: ReturnType<typeof bindView>;

  get instance(): Instance | undefined {
    return this.binding?.instance;
  }

  constructor() {
    afterNextRender(() => {
      this.binding = bindView(this.host.nativeElement, {
        onReady: (instance) => this.ready.emit(instance),
        onError: (error) => this.viewError.emit(error),
        onChange: (markdown) => {
          this.value = markdown;
          this.formChange(markdown);
          this.valueChange.emit(markdown);
        }
      });
      this.ngOnChanges();
    });
  }

  writeValue(value: string | null): void {
    this.value = value ?? "";
    this.ngOnChanges();
  }
  registerOnChange(callback: (value: string) => void): void {
    this.formChange = callback;
  }
  registerOnTouched(callback: () => void): void {
    this.formTouched = callback;
  }
  setDisabledState(disabled: boolean): void {
    this.disabled = disabled;
  }
  onFocusOut(event: FocusEvent): void {
    if (!this.host.nativeElement.contains(event.relatedTarget as Node | null)) this.formTouched();
  }

  ngOnChanges(): void {
    void this.binding?.update(this.value, this.options, this.defaultValue);
  }
  ngOnDestroy(): void {
    this.binding?.destroy();
  }
}

export { MDedit as ViewComponent };
export default MDedit;
