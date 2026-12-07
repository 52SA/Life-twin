import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './styles.css';

export const metadata: Metadata = {
  title: 'Life Twin | お金の健康診断',
  description: '生活スタイルの質問から、毎月の支出傾向を約3分でチェック。',
};

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="ja"><body>{children}</body></html>;
}
