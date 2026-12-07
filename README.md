# Life Twin

家計簿なしで毎月の支出と消費傾向を把握する、モバイル優先の家計診断。Phase 1 の金額と比較基準は暫定データです。回答はブラウザのメモリで処理します。

## 起動・検証

Node.js 24 と npm を使用します。

```sh
npm ci
npm run dev
npm run lint
npm run typecheck
npm test
npm run build
```

開発時は `http://localhost:3000`。静的エクスポートの出力先は `out/` です。

## 配信

GitHub の Settings → Pages で Source を GitHub Actions に設定します。main の push または Actions からの手動実行で、検証済みの `out/` を公開します。サブパス向けローカルビルドは `NEXT_PUBLIC_BASE_PATH=/Life-twin npm run build` を使用します。

[要件](docs/requirements.md) · [設計](docs/architecture.md) · [バックログ](docs/backlog.md)
