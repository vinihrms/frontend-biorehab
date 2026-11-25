import { useId, useMemo, useState } from "react";

export const normalizeSearch = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("pt-BR")
    .trim();

export interface SearchOption {
  value: string;
  label: string;
  description?: string;
}

export function Autocomplete({
  id,
  options,
  value,
  onChange,
  onBlur,
  onSearchChange,
  remote = false,
  loading = false,
  placeholder = "Digite pelo menos 2 caracteres do nome…",
  disabled,
  invalid,
  describedBy,
}: {
  id: string;
  options: SearchOption[];
  value: string;
  onChange: (value: string) => void;
  onBlur: () => void;
  onSearchChange?: (text: string) => void;
  remote?: boolean;
  loading?: boolean;
  placeholder?: string;
  disabled?: boolean;
  invalid?: boolean;
  describedBy?: string;
}) {
  const listId = useId();
  const [text, setText] = useState(
    options.find((o) => o.value === value)?.label || "",
  );
  const [selectedOption, setSelectedOption] = useState<SearchOption | null>(
    options.find((o) => o.value === value) || null,
  );
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const needle = normalizeSearch(text);
  const matches = useMemo(() => {
    if (needle.length < 2) return [];
    if (remote) return options;
    return options.filter((o) => normalizeSearch(o.label).includes(needle));
  }, [needle, options, remote]);
  const visible = matches.slice(0, 20);
  const expanded = open && needle.length >= 2;
  const choose = (option: SearchOption) => {
    onChange(option.value);
    setSelectedOption(option);
    setText(option.label);
    setOpen(false);
    setActive(-1);
  };
  const currentSelected =
    options.find((o) => o.value === value) ||
    (selectedOption?.value === value ? selectedOption : null);
  return (
    <div className="autocomplete">
      <input
        id={id}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={expanded}
        aria-controls={expanded ? listId : undefined}
        aria-activedescendant={
          expanded && visible[active] ? `${listId}-${active}` : undefined
        }
        aria-invalid={invalid}
        aria-describedby={describedBy}
        autoComplete="off"
        disabled={disabled}
        placeholder={placeholder}
        value={text}
        onFocus={() => setOpen(true)}
        onBlur={() => {
          setOpen(false);
          onBlur();
        }}
        onChange={(e) => {
          const next = e.target.value;
          setText(next);
          setSelectedOption(null);
          onChange("");
          onSearchChange?.(next);
          setOpen(true);
          setActive(-1);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            setOpen(true);
            setActive((i) =>
              visible.length
                ? (i + (e.key === "ArrowDown" ? 1 : -1) + visible.length) %
                  visible.length
                : -1,
            );
          }
          if (e.key === "Enter" && expanded) {
            e.preventDefault();
            if (visible[active]) choose(visible[active]);
          }
          if (e.key === "Escape" && open) {
            e.preventDefault();
            e.stopPropagation();
            setOpen(false);
          }
        }}
      />
      {expanded && (
        <>
          <ul
            id={listId}
            role="listbox"
            aria-label="Resultados da busca"
            className="autocomplete-options"
          >
            {visible.map((o, i) => (
              <li
                id={`${listId}-${i}`}
                key={o.value}
                role="option"
                aria-label={
                  o.description ? `${o.label} ${o.description}` : o.label
                }
                aria-selected={value === o.value}
                className={active === i ? "highlighted" : ""}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(o)}
              >
                <strong>{o.label}</strong>
                {o.description && <small>{o.description}</small>}
              </li>
            ))}
          </ul>
          <p role="status" className="field-help">
            {loading
              ? "Buscando…"
              : matches.length === 0
                ? "Nenhum resultado encontrado."
                : matches.length > 20
                  ? "Mostrando 20 resultados. Digite mais caracteres para refinar."
                  : `${matches.length} resultado(s). Use as setas e Enter para selecionar.`}
          </p>
        </>
      )}
      {value && currentSelected && (
        <p className="field-help">
          Selecionado: {currentSelected.label}
          {currentSelected.description
            ? ` — ${currentSelected.description}`
            : ""}
        </p>
      )}
    </div>
  );
}
