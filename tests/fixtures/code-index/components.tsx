import React, { useState, type FC } from 'react';
import type { Theme } from './theme';
import * as api from '../api';
export { helper as default2, Card } from './card';
export * from './shared';

/** Props for the panel. */
export interface PanelProps { title: string; onClose?: () => void }
export type Mode = 'a' | 'b';
enum Size { S, M }

// Café panel — non-ASCII before code shifts byte offsets.
export const Panel: FC<PanelProps> = ({ title, onClose }) => {
  const [open, setOpen] = useState<boolean>(false);
  const label = `${title} · ${open ? 'open' : `closed ${count(title)}`}`;
  const re = /[}{]'\//g;
  return (
    <View style={{ flex: 1 }}>
      <Text>Don't close — it's {label}</Text>
      {open && <Row.Item onPress={() => { setOpen(false); onClose?.(); }} />}
    </View>
  );
};

export default class Store<T> extends Base implements Saver {
  static instance: Store<any> | null = null;
  private items = new Map<string, T>();
  constructor(private readonly theme: Theme) { super(); }
  async load(id: string): Promise<T | undefined> {
    const row = await api.fetchRow(id);
    return this.decode(row);
  }
  decode = (row: unknown): T => row as T;
  get size(): number { return this.items.size; }
}

function count(s: string) { return s.length; }
