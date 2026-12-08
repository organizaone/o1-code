/**
 * @license
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { useMemo, useState } from 'react';
import { useI18n } from '../../i18n';
import styles from './AuthMessage.module.css';

const SEARCH_FROM = 7;

function idsOf(value: string): string[] {
  return [
    ...new Set(
      value
        .split(',')
        .map((item) => item.trim())
        .filter((item) => item.length > 0),
    ),
  ];
}

interface ModelChecklistProps {
  /** What the account listed, in its order. */
  offered: readonly string[];
  /** The chosen ids, comma separated: the dialog's own model field. */
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}

/**
 * The models an account listed, as a list to tick rather than a line of text;
 * an id the account did not list can still be added by hand.
 */
export function ModelChecklist({
  offered,
  value,
  onChange,
  disabled = false,
}: ModelChecklistProps) {
  const { t } = useI18n();
  const [query, setQuery] = useState('');
  const [extra, setExtra] = useState('');
  const selected = useMemo(() => idsOf(value), [value]);
  const chosen = useMemo(() => new Set(selected), [selected]);
  // Ids added by hand stay in the list, after the listed ones.
  const all = useMemo(
    () => [...offered, ...selected.filter((id) => !offered.includes(id))],
    [offered, selected],
  );
  const needle = query.trim().toLowerCase();
  const visible = needle
    ? all.filter((id) => id.toLowerCase().includes(needle))
    : all;

  const write = (next: Set<string>) =>
    onChange(all.filter((id) => next.has(id)).join(', '));
  const toggle = (id: string) => {
    const next = new Set(chosen);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    write(next);
  };
  const setVisible = (on: boolean) => {
    const next = new Set(chosen);
    for (const id of visible) {
      if (on) next.add(id);
      else next.delete(id);
    }
    write(next);
  };
  const addExtra = () => {
    const ids = idsOf(extra).filter((id) => !chosen.has(id));
    setExtra('');
    if (ids.length === 0) return;
    onChange([...selected, ...ids].join(', '));
  };

  return (
    <div className={styles.checklist}>
      <div className={styles.checklistHeader}>
        <span className={styles.muted} role="status">
          {t('auth.models.selected', {
            n: selected.length,
            total: all.length,
          })}
        </span>
        <span className={styles.checklistTools}>
          <button
            type="button"
            className={styles.linkButton}
            disabled={disabled}
            onClick={() => setVisible(true)}
          >
            {t('auth.models.selectAll')}
          </button>
          <button
            type="button"
            className={styles.linkButton}
            disabled={disabled}
            onClick={() => setVisible(false)}
          >
            {t('auth.models.clear')}
          </button>
        </span>
      </div>
      {all.length >= SEARCH_FROM && (
        <input
          className={styles.input}
          type="search"
          value={query}
          aria-label={t('auth.models.search')}
          placeholder={t('auth.models.search')}
          disabled={disabled}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            // Enter here filters; it must not leave the step.
            if (event.key === 'Enter') {
              event.preventDefault();
              event.stopPropagation();
            }
          }}
          autoFocus
        />
      )}
      <ul className={styles.checklistItems} aria-label={t('auth.step.models')}>
        {visible.map((id) => (
          <li key={id}>
            <label className={styles.checklistItem}>
              <input
                type="checkbox"
                checked={chosen.has(id)}
                disabled={disabled}
                onChange={() => toggle(id)}
              />
              <span className={styles.checklistId}>{id}</span>
            </label>
          </li>
        ))}
        {visible.length === 0 && (
          <li className={styles.muted}>{t('auth.models.noMatch')}</li>
        )}
      </ul>
      <div className={styles.checklistAdd}>
        <input
          className={styles.input}
          value={extra}
          aria-label={t('auth.models.add')}
          placeholder={t('auth.models.addPlaceholder')}
          disabled={disabled}
          onChange={(event) => setExtra(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              event.stopPropagation();
              addExtra();
            }
          }}
        />
        <button
          type="button"
          className={styles.actionButton}
          disabled={disabled || !extra.trim()}
          onClick={addExtra}
        >
          {t('auth.models.add')}
        </button>
      </div>
    </div>
  );
}
