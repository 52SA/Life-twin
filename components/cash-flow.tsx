import type { HouseholdProfile } from '../domain/household';
import { estimateHouseholdCashFlow, takeHomeMetadata } from '../domain/take-home';

const currency = new Intl.NumberFormat('ja-JP', { style: 'currency', currency: 'JPY' });
const yen = (value: number) => currency.format(value);

export function CashFlow({ profile, monthlyExpense }: { profile: HouseholdProfile; monthlyExpense: number }) {
  const { primary, partner, annualNet, monthlyNet, remaining } = estimateHouseholdCashFlow(profile, monthlyExpense);
  return <section className="panel" aria-labelledby="cash-flow-title">
    <h2 id="cash-flow-title">手取りと家計の余力</h2>
    <p className="muted">会社員向けの概算 · 賞与込みの月平均</p>
    <dl className="cash-flow">
      {monthlyNet !== undefined && annualNet !== undefined ? <div><dt>世帯の推定手取り</dt>
        <dd>{yen(monthlyNet)}<small>／月（年 {yen(annualNet)}）</small></dd></div> : <>
        {primary && <div><dt>本人の推定手取り</dt><dd>{yen(Math.round(primary.net / 12))}<small>／月</small></dd></div>}
        {partner && <div><dt>配偶者の推定手取り</dt><dd>{yen(Math.round(partner.net / 12))}<small>／月</small></dd></div>}
      </>}
      <div><dt>世帯の推定支出</dt><dd>{yen(monthlyExpense)}<small>／月</small></dd></div>
      {remaining !== undefined && <div><dt>推定支出を引いた残額</dt><dd>{yen(remaining)}<small>／月</small></dd></div>}
      <div><dt>実際の貯金額（入力値）</dt><dd>{profile.monthlySavings === undefined
        ? '未入力' : <>{yen(profile.monthlySavings)}<small>／月</small></>}</dd></div>
    </dl>
    {profile.spouse && profile.spouse.annualGrossIncome === undefined &&
      <p>配偶者の年収が空欄のため世帯の手取りと残額は未算出です。収入がない場合は0円を入力すると計算できます。</p>}
    {(!primary || profile.spouse && profile.spouse.annualGrossIncome !== undefined && !partner) &&
      <p>65歳以上の収入がある方は、この手取りモデルの対象外です。</p>}
    <p className="muted">大学費用の試算には、入力した貯金額を使います。</p>
    <details><summary>手取りの計算条件と出典</summary>
      <p>2026年の給与所得税制・社会保険料率を使う概算です。所得税・復興特別所得税、住民税相当額、社会保険料を差し引きます。同じ年収が続く前提で翌年度の住民税を見込みます。</p>
      <p>協会けんぽの全国平均と会社員の保険加入を想定し、40〜64歳は介護保険料を加えています。給与・賞与の保険料は上限を考慮した概算です。本人の賞与は年2回均等、配偶者の年収は12か月均等と仮定します。</p>
      <p>扶養・配偶者・住宅ローンなどの個別控除、住民税の調整控除、加入条件、地域・健保ごとの料率差、税額や保険料の細かな端数処理は反映していません。</p>
      <ul>{takeHomeMetadata.sources.map(({ label, url }) => <li key={url}><a href={url}>{label}</a></li>)}</ul>
    </details>
  </section>;
}
