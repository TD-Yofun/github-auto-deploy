/**
 * Sass styles compiled by Vite and injected through Tampermonkey.
 */
import { themeStyles } from '../themes';
import styles from './styles.scss?inline';

export function injectStyles(): void {
  GM_addStyle(styles + themeStyles);
}
