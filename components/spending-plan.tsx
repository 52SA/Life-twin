import reviewPatterns from '../data/spending-review.json';
import { tuitionSources, universityScenarios } from '../domain/education';
import type { HouseholdProfile } from '../domain/household';

const currency = new Intl.NumberFormat('ja-JP', { style: 'currency', currency: 'JPY' });
const yen = (value: number) => currency.format(value);
const maxYen = 100_000_000;

function YenInput({ label, value, onChange }: {
  label: string; value: string; onChange: (value: string) => void;
}) {
  return <label>{label}
    <input type="number" inputMode="numeric" min={0} max={maxYen} step={1}
      placeholder="0" value={value} onChange={(event) => {
        const input = event.target.value;
        if (input === '' || /^\d+$/.test(input) && Number(input) <= maxYen) onChange(input);
      }} />
  </label>;
}

export function SpendingPlan({
  profile, reviewAmounts, setReviewAmounts, balance, setBalance, allocation, setAllocation, living, setLiving,
}: {
  profile: HouseholdProfile;
  reviewAmounts: Record<string, string>;
  setReviewAmounts: (values: Record<string, string>) => void;
  balance: string;
  setBalance: (value: string) => void;
  allocation: number;
  setAllocation: (value: number) => void;
  living: string;
  setLiving: (value: string) => void;
}) {
  const review = reviewPatterns.reduce((total, { id }) => total + Number(reviewAmounts[id] ?? 0), 0);
  const eligibleChildren = profile.children.filter(({ age }) => age <= 18);
  const monthlySavings = profile.monthlySavings;
  const scenarios = universityScenarios({
    childAges: eligibleChildren.map(({ age }) => age),
    monthlySavings: monthlySavings === undefined ? undefined : Math.floor(monthlySavings * allocation / 100),
    initialBalance: Number(balance), monthlyReview: review, monthlyLiving: Number(living),
  });

  return <>
    <section className="panel" aria-labelledby="review-title">
      <h2 id="review-title">貯金と支出の見直し</h2>
      <p>毎月の貯金 <strong>{monthlySavings === undefined ? '未入力' : yen(monthlySavings)}</strong></p>
      <p>減らせそうな額だけを入力すると、1年分の積み増しと大学費用への効果が分かります。同じ支出は1か所に入れてください。</p>
      <details>
        <summary>見直し候補と月額を入力</summary>
        <div className="fields">
          {reviewPatterns.map(({ id, label, example }) => <div key={id}>
            <YenInput label={label} value={reviewAmounts[id] ?? ''}
              onChange={(value) => setReviewAmounts({ ...reviewAmounts, [id]: value })} />
            <p className="muted">{example}</p>
          </div>)}
        </div>
      </details>
      <p aria-live="polite">見直し後に回せる額 <strong>月 {yen(review)} ／ 年 {yen(review * 12)}</strong></p>
      <p className="muted">ここでの入力は見直しのシナリオに反映します。支出推定には既存費目との重複を避けるため加算しません。</p>
    </section>
    {eligibleChildren.length > 0 && <section className="panel" aria-labelledby="education-title">
      <h2 id="education-title">子どもの大学費用</h2>
      <p>{eligibleChildren.length}人分の4年制大学の費用を比較します。18歳時点までに4年分を確保する前提です。</p>
      <div className="fields education-fields">
        <label>毎月の貯金を教育費に回す割合<select value={allocation} onChange={(event) => setAllocation(Number(event.target.value))}>
          {[0, 25, 50, 75, 100].map((percent) => <option key={percent} value={percent}>{percent}%</option>)}
        </select></label>
        <YenInput label="確保済みの教育資金（円・任意）" value={balance} onChange={setBalance} />
        <YenInput label="子ども1人の生活費など（月額・任意）" value={living} onChange={setLiving} />
      </div>
      {monthlySavings === undefined && <p>基本情報に毎月の貯金額を入力すると、進路ごとの不足額も表示します。貯金がない場合は0円を入力してください。</p>}
      <p className="muted">支出を見直した分は全額を教育費に回す想定です。{scenarios.lastDeadline > 0
        ? `最後の進学までに ${yen(scenarios.additionalSavings)} を積み増せます。`
        : '対象の子どもはすでに18歳のため、進学までの追加積立期間は0か月です。'}</p>
      <div className="education-paths">
        {scenarios.paths.map(({ id, label, costPerChild, householdCost, funding, gapReduction }) =>
          <article key={id}>
            <h3>{label}</h3>
            <p>4年分の概算 <strong>{yen(householdCost)}</strong>
              {eligibleChildren.length > 1 && <span>（1人 {yen(costPerChild)}）</span>}</p>
            {funding && <>
              <p>{funding.currentGap > 0 ? `今の積立では最大 ${yen(funding.currentGap)} 不足` : '今の積立で、この条件なら確保できる見込み'}</p>
              {review > 0 && <p>{funding.revisedGap > 0
                ? `見直し後も最大 ${yen(funding.revisedGap)} 不足`
                : '見直し後は、この条件なら確保できる見込み'}
                {gapReduction ? `（不足を ${yen(gapReduction)} 縮小）` : ''}</p>}
            </>}
          </article>
        )}
      </div>
      {monthlySavings !== undefined && scenarios.paths.some(({ funding }) => (funding?.revisedGap ?? 0) > 0) &&
        <p>不足が残る進路では、給付奨学金や授業料減免、在学中の収入などで補えるかが比較のポイントです。貸与奨学金は返還が必要です。この試算に支援額や受給可否は含めていません。</p>}
      <details>
        <summary>大学費用の出典と試算条件</summary>
        <p>教育費の元データは文部科学省の公表値です。入学料は1回、授業料と私立の施設設備費は各年同額と仮定して4年分の概算を計算します。学校・学部別の実額を確認してください。</p>
        <p>生活費などの入力が空欄の場合は学校納付金のみです。交通費・教材費・受験費・自宅外の生活費を含めたい場合は月額に換算して入力してください。物価上昇・運用益と19歳以上の子どもの費用は含めません。</p>
        <p>きょうだいの教育資金は一つの残高で管理し、それまでに進学する全員の費用との最大の差を表示します。費用は各シナリオで全員が同じ区分に進む想定です。</p>
        <ul>{tuitionSources.map(({ sourceUrl, sourceName }) => <li key={sourceUrl}><a href={sourceUrl}>{sourceName}</a></li>)}
          <li><a href="https://www.jasso.go.jp/shogakukin/about/gakkobetujouhou.html">JASSO 奨学金の貸与と返還</a></li>
        </ul>
      </details>
    </section>}
  </>;
}
