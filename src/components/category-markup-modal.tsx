import { useEffect, useMemo, useRef, useState } from "react";
import { hasUsableUsdAmount, isValidMarginPercent } from "../domain/pricing/money";
import type { CatalogItemView } from "../shared/contracts";

interface CategoryMarkupModalProps {
  open: boolean;
  items: CatalogItemView[];
  isApplying: boolean;
  error: string | null;
  onApply: (category: string, percent: number) => Promise<void>;
  onClose: () => void;
}

export function CategoryMarkupModal({
  open,
  items,
  isApplying,
  error,
  onApply,
  onClose,
}: CategoryMarkupModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [exiting, setExiting] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState("");
  const [percent, setPercent] = useState("");

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const item of items) {
      set.add(item.category);
    }
    return [...set].sort(Intl.Collator().compare);
  }, [items]);

  const categorySummary = useMemo(() => {
    const categoryItems = items.filter((item) => item.category === selectedCategory);
    const unlockedItems = categoryItems.filter((item) => !item.categoryMarkupLocked);

    return {
      eligible: unlockedItems.filter((item) => hasUsableUsdAmount(item.usdCost)).length,
      locked: categoryItems.filter((item) => item.categoryMarkupLocked).length,
      withoutCost: unlockedItems.filter((item) => !hasUsableUsdAmount(item.usdCost)).length,
    };
  }, [items, selectedCategory]);

  useEffect(() => {
    if (open) {
      setExiting(false);
      dialogRef.current?.showModal();
    } else if (dialogRef.current?.open) {
      setExiting(true);
      const timer = setTimeout(() => {
        dialogRef.current?.close();
        setExiting(false);
      }, 200);
      return () => clearTimeout(timer);
    }
  }, [open]);

  useEffect(() => {
    if (!open) {
      setSelectedCategory("");
      setPercent("");
    }
  }, [open]);

  async function handleApply(): Promise<void> {
    const parsed = Number(percent);
    if (!isValidMarginPercent(parsed) || selectedCategory.length === 0 || isApplying) {
      return;
    }
    await onApply(selectedCategory, parsed);
  }

  function handleKeyDown(event: React.KeyboardEvent): void {
    if (event.key === "Escape" && !isApplying) {
      onClose();
    }
  }

  const canApply =
    selectedCategory.length > 0 &&
    percent.trim().length > 0 &&
    isValidMarginPercent(Number(percent)) &&
    !isApplying;

  return (
    <dialog
      ref={dialogRef}
      className={`category-markup-dialog ${exiting ? "category-markup-dialog--exit" : ""}`}
      aria-busy={isApplying}
      onClose={onClose}
      onCancel={(event) => {
        event.preventDefault();
        if (!isApplying) onClose();
      }}
      onKeyDown={handleKeyDown}
    >
      <div className="category-markup-dialog__surface">
        <header className="category-markup-dialog__header">
          <h2 className="category-markup-dialog__title">Margen por categoría</h2>
          <p className="category-markup-dialog__description">
            Guarde un margen uniforme para la categoría. Los productos protegidos se omiten; sus
            campos manuales de margen y precio siempre permanecen disponibles.
          </p>
        </header>

        <div className="category-markup-dialog__body">
          <div className="category-markup-field">
            <label className="category-markup-field__label" htmlFor="cm-category">
              Categoría
            </label>
            <select
              id="cm-category"
              className="category-markup-field__select"
              value={selectedCategory}
              disabled={isApplying}
              onChange={(event) => setSelectedCategory(event.target.value)}
            >
              <option value="">Seleccione una categoría</option>
              {categories.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
            {selectedCategory.length > 0 ? (
              <p className="category-markup-field__hint">
                {categorySummary.eligible} elegible(s); {categorySummary.locked} protegido(s);{" "}
                {categorySummary.withoutCost} sin costo USD
              </p>
            ) : null}
          </div>

          <div className="category-markup-field">
            <label className="category-markup-field__label" htmlFor="cm-percent">
              Margen de ganancia (%)
            </label>
            <input
              id="cm-percent"
              className="category-markup-field__input"
              type="number"
              min="0"
              max="99.99"
              step="0.01"
              inputMode="decimal"
              placeholder="ej: 30"
              value={percent}
              disabled={isApplying}
              onChange={(event) => setPercent(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  void handleApply();
                }
              }}
            />
          </div>
          {error ? (
            <p className="category-markup-dialog__error" role="alert">
              {error}
            </p>
          ) : null}
          {isApplying ? (
            <p className="category-markup-dialog__progress" role="status">
              Guardando el margen y los precios en USD para la categoría seleccionada...
            </p>
          ) : null}
        </div>

        <footer className="category-markup-dialog__footer">
          <button
            className="button button--secondary"
            type="button"
            disabled={isApplying}
            onClick={onClose}
          >
            Cancelar
          </button>
          <button
            className="button button--primary"
            type="button"
            disabled={!canApply}
            onClick={() => {
              void handleApply();
            }}
          >
            {isApplying ? "Guardando margen..." : "Aplicar y guardar margen"}
          </button>
        </footer>
      </div>
    </dialog>
  );
}
