/**
 * @license
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { useI18n } from '../i18n';
import type { AuthStart } from './messages/AuthMessage';
import { Button } from './ui/button';
import styles from './ConnectModelNotice.module.css';

interface ConnectModelNoticeProps {
  onConnect: (start: AuthStart) => void;
}

/**
 * Shown on the empty chat while no model is connected: the account sign-in
 * first, the other ways in one click away.
 */
export function ConnectModelNotice({ onConnect }: ConnectModelNoticeProps) {
  const { t } = useI18n();
  return (
    <section
      className={styles.notice}
      aria-labelledby="connect-model-notice-title"
    >
      <div id="connect-model-notice-title" className={styles.title}>
        {t('auth.notice.title')}
      </div>
      <div className={styles.text}>{t('auth.notice.text')}</div>
      <div className={styles.actions}>
        <Button size="sm" onClick={() => onConnect('organizaone-sign-in')}>
          {t('auth.notice.signIn')}
        </Button>
        <Button size="sm" variant="ghost" onClick={() => onConnect('groups')}>
          {t('auth.notice.other')}
        </Button>
      </div>
    </section>
  );
}
