'use client';

import { Check, ChevronsUpDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { useState } from 'react';

export interface SearchableOption { value: string; label: string; keywords?: string }

export function SearchableSelect({ id, value, onValueChange, options, placeholder = 'Select an option', searchPlaceholder = 'Search options…', emptyMessage = 'No results found.', disabled, name, className, clearLabel = 'No selection', ariaLabel }: {
  id?: string; value: string; onValueChange: (value: string) => void; options: SearchableOption[]; placeholder?: string; searchPlaceholder?: string; emptyMessage?: string; disabled?: boolean; name?: string; className?: string; clearLabel?: string; ariaLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const uniqueOptions = Array.from(new Map(options.map((option) => [option.value, option])).values());
  const selected = uniqueOptions.find((option) => option.value === value);
  // In fullscreen only the fullscreen element is painted, so the list must open inside it.
  const container = open && typeof document !== 'undefined' ? (document.fullscreenElement as HTMLElement | null) : null;
  return (
    <>
      {name && <input type="hidden" name={name} value={value} />}
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button id={id} type="button" variant="outline" role="combobox" aria-label={ariaLabel} aria-expanded={open} disabled={disabled} className={cn('h-10 w-full justify-between font-normal', !selected && 'text-muted-foreground', className)}>
            <span className="truncate">{selected?.label ?? placeholder}</span><ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" container={container} className="z-[200] w-[var(--radix-popover-trigger-width)] min-w-[14rem] p-0">
          <Command>
            <CommandInput placeholder={searchPlaceholder} />
            <CommandList>
              <CommandEmpty>{emptyMessage}</CommandEmpty>
              {value !== '' && <CommandItem value={`clear ${clearLabel}`} onSelect={() => { onValueChange(''); setOpen(false); }}><Check className="mr-2 h-4 w-4 opacity-0" />{clearLabel}</CommandItem>}
              {uniqueOptions.map((option) => <CommandItem key={option.value} value={`${option.label} ${option.keywords ?? ''}`} onSelect={() => { onValueChange(option.value); setOpen(false); }}><Check className={cn('mr-2 h-4 w-4', value === option.value ? 'opacity-100' : 'opacity-0')} />{option.label}</CommandItem>)}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </>
  );
}
