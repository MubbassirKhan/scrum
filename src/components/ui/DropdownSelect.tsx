import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';

export interface DropdownOption {
  value: string;
  label: string;
}

interface DropdownSelectProps {
  ariaLabel: string;
  className?: string;
  disabled?: boolean;
  options: DropdownOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  value: string;
}

export function DropdownSelect({
  ariaLabel,
  className = '',
  disabled = false,
  options,
  onChange,
  placeholder = 'Select an option',
  required = false,
  value,
}: DropdownSelectProps) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const typeahead = useRef('');
  const typeaheadTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const selectedIndex = options.findIndex(option => option.value === value);
  const selectedOption = selectedIndex >= 0 ? options[selectedIndex] : null;
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(Math.max(0, selectedIndex));
  const [menuPosition, setMenuPosition] = useState<{ top: number; left: number; width: number; maxHeight: number } | null>(null);

  const updateMenuPosition = useCallback(() => {
    const rect = trigger.current?.getBoundingClientRect();
    if (!rect) return;
    const viewportMargin = 16;
    const desiredHeight = Math.min(256, Math.max(96, options.length * 41 + 8));
    const spaceBelow = window.innerHeight - rect.bottom - 8;
    const spaceAbove = rect.top - 8;
    const openAbove = spaceBelow < desiredHeight && spaceAbove > spaceBelow;
    const availableHeight = Math.max(80, openAbove ? spaceAbove : spaceBelow);
    const maxHeight = Math.min(desiredHeight, availableHeight);
    const width = Math.min(Math.max(rect.width, 192), window.innerWidth - viewportMargin * 2);
    const left = Math.max(viewportMargin, Math.min(rect.left, window.innerWidth - width - viewportMargin));
    const top = openAbove
      ? Math.max(viewportMargin, rect.top - maxHeight - 6)
      : Math.min(rect.bottom + 6, window.innerHeight - maxHeight - viewportMargin);
    setMenuPosition({ top, left, width, maxHeight });
  }, [options.length]);

  const closeMenu = useCallback(() => {
    setOpen(false);
    setMenuPosition(null);
  }, []);

  useEffect(() => {
    if (!open) return;
    const handleOutsidePointer = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target) && !menu.current?.contains(event.target)) closeMenu();
    };
    const reposition = () => updateMenuPosition();
    document.addEventListener('pointerdown', handleOutsidePointer);
    window.addEventListener('resize', reposition);
    window.addEventListener('scroll', reposition, true);
    return () => {
      document.removeEventListener('pointerdown', handleOutsidePointer);
      window.removeEventListener('resize', reposition);
      window.removeEventListener('scroll', reposition, true);
    };
  }, [closeMenu, open, updateMenuPosition]);

  useEffect(() => () => {
    if (typeaheadTimer.current) clearTimeout(typeaheadTimer.current);
  }, []);

  useEffect(() => {
    if (!open) return;
    menu.current?.querySelector<HTMLElement>(`[data-dropdown-index="${activeIndex}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, open]);

  const openMenu = (preferLast = false) => {
    const currentIndex = options.findIndex(option => option.value === value);
    setActiveIndex(preferLast ? Math.max(0, options.length - 1) : Math.max(0, currentIndex));
    updateMenuPosition();
    setOpen(true);
  };

  const selectOption = (index: number) => {
    const option = options[index];
    if (!option) return;
    onChange(option.value);
    closeMenu();
    trigger.current?.focus();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'Escape' && open) {
      event.preventDefault();
      closeMenu();
      return;
    }

    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) {
        openMenu(event.key === 'ArrowUp');
      } else if (options.length) {
        const direction = event.key === 'ArrowDown' ? 1 : -1;
        setActiveIndex(index => (index + direction + options.length) % options.length);
      }
      return;
    }

    if ((event.key === 'Home' || event.key === 'End') && open && options.length) {
      event.preventDefault();
      setActiveIndex(event.key === 'Home' ? 0 : options.length - 1);
      return;
    }

    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (open) selectOption(activeIndex);
      else openMenu();
      return;
    }

    if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey && options.length) {
      typeahead.current += event.key.toLocaleLowerCase();
      if (typeaheadTimer.current) clearTimeout(typeaheadTimer.current);
      typeaheadTimer.current = setTimeout(() => { typeahead.current = ''; }, 650);
      const start = open ? activeIndex + 1 : selectedIndex + 1;
      const matches = [...options.slice(start), ...options.slice(0, start)];
      const match = matches.find(option => option.label.toLocaleLowerCase().startsWith(typeahead.current));
      if (match) {
        const index = options.indexOf(match);
        setActiveIndex(index);
        setOpen(true);
      }
    }
  };

  return (
    <div ref={root} className={`premium-select ${className}`}>
      <button
        ref={trigger}
        type="button"
        className="premium-select-trigger"
        role="combobox"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-listbox`}
        aria-activedescendant={open && options[activeIndex] ? `${id}-option-${activeIndex}` : undefined}
        aria-required={required || undefined}
        disabled={disabled}
        onClick={() => open ? closeMenu() : openMenu()}
        onKeyDown={handleKeyDown}
      >
        <span className={`premium-select-value ${selectedOption ? '' : 'is-placeholder'}`}>
          {selectedOption?.label ?? placeholder}
        </span>
        <ChevronDown size={16} className={`premium-select-chevron ${open ? 'is-open' : ''}`} aria-hidden="true" />
      </button>
      {open && menuPosition && createPortal(<div
        ref={menu}
        id={`${id}-listbox`}
        className="premium-select-menu"
        role="listbox"
        aria-label={ariaLabel}
        style={{ top: menuPosition.top, left: menuPosition.left, width: menuPosition.width, maxHeight: menuPosition.maxHeight }}
      >
        {options.map((option, index) => {
          const selected = option.value === value;
          return <button
            key={option.value}
            id={`${id}-option-${index}`}
            type="button"
            role="option"
            aria-selected={selected}
            tabIndex={-1}
            data-dropdown-index={index}
            data-active={activeIndex === index}
            className="premium-select-option"
            onMouseMove={() => setActiveIndex(index)}
            onClick={() => selectOption(index)}
          >
            <span className="truncate">{option.label}</span>
            <Check size={15} className={`premium-select-check ${selected ? 'is-selected' : ''}`} aria-hidden="true" />
          </button>;
        })}
        {!options.length && <span className="premium-select-empty">No options available</span>}
      </div>, document.body)}
    </div>
  );
}
