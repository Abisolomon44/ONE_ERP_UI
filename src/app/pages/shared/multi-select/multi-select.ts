import { Component, Input, Output, EventEmitter, signal, computed, OnChanges, SimpleChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule } from 'lucide-angular';

export interface MultiSelectOption {
  value: any;
  label: string;
  disabled?: boolean;
}

@Component({
  selector: 'app-multi-select',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  templateUrl: './multi-select.html',
  styleUrl: './multi-select.css',
})
export class MultiSelectComponent implements OnChanges {
  @Input() options: MultiSelectOption[] = [];
  @Input() selectedValues: any[] = [];
  @Input() placeholder = 'Select...';
  @Input() label = '';
  @Input() required = false;
  @Input() disabled = false;
  @Input() searchable = true;
  @Input() maxDisplay = 3;
  @Input() displayProperty = 'label';
  @Input() cardMode = false;

  @Output() selectedValuesChange = new EventEmitter<any[]>();

  protected readonly isOpen = signal(false);
  protected readonly searchText = signal('');
  protected readonly draftValues = signal<any[]>([]);
  protected readonly draftInitialized = signal(false);

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['selectedValues'] && !changes['selectedValues'].firstChange) {
      this.draftValues.set([]);
      this.draftInitialized.set(false);
    }
  }

  protected readonly filteredOptions = computed(() => {
    const text = this.searchText().toLowerCase();
    const matches = this.options.filter((o) =>
      o.label.toLowerCase().includes(text) && !o.disabled
    );
    return this.cardMode || text ? matches : matches.slice(0, 3);
  });

  protected readonly displayText = computed(() => {
    const selected = this.options.filter((o) => this.selectedValues.includes(o.value));
    if (selected.length === 0) return this.placeholder;
    return selected.map((s) => s.label).join(', ');
  });

  protected toggleOpen(): void {
    if (this.disabled) return;
    const opening = !this.isOpen();
    this.isOpen.set(opening);
    if (opening) {
      this.draftValues.set([...this.selectedValues]);
      this.draftInitialized.set(true);
    }
    else this.searchText.set('');
  }

  protected toggleOption(value: any): void {
    const current = this.draftInitialized()
      ? [...this.draftValues()]
      : [...this.selectedValues];
    const idx = current.indexOf(value);
    if (idx >= 0) {
      current.splice(idx, 1);
    } else {
      current.push(value);
    }
    this.draftValues.set(current);
    this.draftInitialized.set(true);
    this.selectedValuesChange.emit([...current]);
  }

  protected isSelected(value: any): boolean {
    const values = this.draftInitialized() ? this.draftValues() : this.selectedValues;
    return values.includes(value);
  }

  protected clearDraft(): void {
    this.draftValues.set([]);
    this.draftInitialized.set(true);
    this.selectedValuesChange.emit([]);
  }
  protected cancelDraft(): void { this.isOpen.set(false); this.searchText.set(''); }
  protected applyDraft(): void {
    this.selectedValuesChange.emit([...this.draftValues()]);
    this.isOpen.set(false);
    this.searchText.set('');
  }

  protected onDropdownClick(event: MouseEvent): void {
    event.stopPropagation();
  }

  protected onSearchChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.searchText.set(input.value);
  }
}
