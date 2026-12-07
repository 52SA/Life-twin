'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Bar, BarChart, ResponsiveContainer, XAxis, YAxis } from 'recharts';
import { CashFlow } from '../components/cash-flow';
import { SpendingPlan } from '../components/spending-plan';
import { activeQuestions, estimate, metadata, type Answers } from '../domain/diagnosis';
import { householdSchema, housingTypes, prefectures, type HouseholdProfile } from '../domain/household';

const money = new Intl.NumberFormat('ja-JP', { style: 'currency', currency: 'JPY' });
const yen = (value: number) => money.format(value);
const steps = ['基本情報', '生活スタイル', '診断結果'];

function NumberField({ name, label, min = 0, max = 100_000_000, required = false, disabled = false }: {
  name: string; label: string; min?: number; max?: number; required?: boolean; disabled?: boolean;
}) {
  return <label>{label}{!required && <small>任意</small>}
    <input name={name} type="number" inputMode="numeric" min={min} max={max} step={1} required={required} disabled={disabled} />
  </label>;
}

export default function Home() {
  const [stage, setStage] = useState(0);
  const [profile, setProfile] = useState<HouseholdProfile>();
  const [answers, setAnswers] = useState<Answers>({});
  const [position, setPosition] = useState(0);
  const [spouse, setSpouse] = useState(false);
  const [children, setChildren] = useState(0);
  const [housing, setHousing] = useState<HouseholdProfile['housing']['type']>('rent');
  const [loan, setLoan] = useState('');
  const [error, setError] = useState('');
  const [economic, setEconomic] = useState(false);
  const [reviewAmounts, setReviewAmounts] = useState<Record<string, string>>({});
  const [educationBalance, setEducationBalance] = useState('');
  const [educationAllocation, setEducationAllocation] = useState(100);
  const [educationLiving, setEducationLiving] = useState('');
  const heading = useRef<HTMLHeadingElement>(null);
  const visibleQuestions = profile ? activeQuestions(profile, answers) : [];
  const question = visibleQuestions[position];
  const firstUnanswered = visibleQuestions.findIndex(({ id }) => answers[id] === undefined);
  const result = stage === 3 && profile ? estimate(profile, answers, economic) : undefined;

  useEffect(() => {
    if (stage > 0) {
      window.scrollTo(0, 0);
      heading.current?.focus({ preventScroll: true });
    }
  }, [stage, position]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const number = (key: string) => {
      const value = fields.get(key);
      return typeof value === 'string' && value.trim() !== '' ? Number(value) : undefined;
    };
    const monthlyLoan = number('loan');
    const parsed = householdSchema.safeParse({
      age: number('age'), prefecture: fields.get('prefecture'), grossMonthlyIncome: number('income'),
      annualBonus: number('bonus'), monthlySavings: number('savings'),
      spouse: spouse ? { age: number('spouseAge'), annualGrossIncome: number('spouseIncome') } : undefined,
      children: Array.from({ length: children }, (_, index) => ({ age: number('child' + index) })),
      housing: { type: housing, monthlyPayment: number('housingPayment'), payoffAge: number('payoffAge') },
      monthlyInsurance: number('insurance'),
      otherLoans: monthlyLoan === undefined ? [] : [
        { monthlyPayment: monthlyLoan, remainingMonths: monthlyLoan === 0 ? 1 : number('remaining') },
      ],
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      return;
    }
    setError('');
    setProfile(parsed.data);
    const pending = activeQuestions(parsed.data, answers).findIndex(({ id }) => answers[id] === undefined);
    setPosition(Math.max(0, pending));
    setStage(pending === -1 ? 3 : 2);
  }

  function select(option: number) {
    if (!question || !profile) return;
    const next = { ...answers, [question.id]: option };
    const updatedQuestions = activeQuestions(profile, next);
    const current = updatedQuestions.findIndex(({ id }) => id === question.id);
    setAnswers(next);
    if (current + 1 < updatedQuestions.length) {
      setPosition(current + 1);
      return;
    }
    const pending = updatedQuestions.findIndex(({ id }) => next[id] === undefined);
    if (pending === -1) setStage(3);
    else setPosition(pending);
  }

  const title = stage === 1 ? '基本情報を入力' : stage === 2 ? question?.title : '診断結果';
  const chartRows = result?.rows.filter(({ id }) => id !== 'housing')
    .sort((a, b) => Math.abs(b.monthly - b.benchmark) - Math.abs(a.monthly - a.benchmark));
  const chartData = chartRows?.slice(0, 5);

  return <main>
    <header><span className="mark" aria-hidden="true">↗</span><span>Life Twin</span></header>
    {stage === 0 && <section className="intro">
      <p className="tag">お金の健康診断 · 約3分</p>
      <h1>家計簿なしで、<br />あなたのお金の<br />使い方が分かる。</h1>
      <p className="lede">普段の過ごし方を選ぶだけで、毎月の支出と自分の消費傾向が分かります。</p>
      <button className="primary" onClick={() => setStage(1)}>診断を始める <span aria-hidden="true">→</span></button>
      <ul className="benefits"><li>月間・年間の推定支出</li><li>同じ生活ステージの世帯との比較</li><li>生活スタイルから見る消費タイプ</li></ul>
      <p className="muted">回答はこの画面を開いている間だけ保持され、外部に送信されません。</p>
    </section>}
    {stage > 0 && <>
      <nav aria-label="診断の進捗"><ol>{steps.map((step, index) =>
        <li key={step} aria-current={stage === index + 1 ? 'step' : undefined}>{step}</li>
      )}</ol></nav>
      {stage === 2 && <div className="progress">
        <span>質問 {position + 1} / {visibleQuestions.length}</span>
        <progress aria-label="質問の進捗" value={position + 1} max={visibleQuestions.length} />
      </div>}
      <h1 ref={heading} tabIndex={-1}>{title}</h1>
    </>}
    <form hidden={stage !== 1} onSubmit={submit}>
      <p className="muted">金額は円単位です。「任意」の項目は空欄でも進めます。</p>
      <fieldset><legend>世帯</legend><div className="fields">
        <NumberField name="age" label="本人年齢" min={18} max={90} required />
        <label>お住まいの都道府県<select name="prefecture" required defaultValue="">
          <option value="" disabled>選択してください</option>
          {prefectures.map((item) => <option key={item}>{item}</option>)}
        </select></label>
        <label>配偶者<select value={spouse ? 'yes' : 'no'} onChange={(event) => setSpouse(event.target.value === 'yes')}>
          <option value="no">なし</option><option value="yes">あり</option>
        </select></label>
        <label>同居する子どもの人数<select value={children} onChange={(event) => setChildren(Number(event.target.value))}>
          {Array.from({ length: 11 }, (_, count) => <option key={count} value={count}>{count}人</option>)}
        </select></label>
        <div className="conditional" hidden={!spouse}>
          <NumberField name="spouseAge" label="配偶者の年齢" min={18} max={120} required={spouse} disabled={!spouse} />
        </div>
        {Array.from({ length: 10 }, (_, index) => <div className="conditional" key={index} hidden={index >= children}>
          <NumberField name={'child' + index} label={`子ども ${index + 1} の年齢`} max={90} required={index < children} disabled={index >= children} />
        </div>)}
      </div></fieldset>
      <fieldset><legend>収入</legend><div className="fields">
        <NumberField name="income" label="本人の税引前月収" required />
        <NumberField name="bonus" label="本人の年間賞与" />
        <NumberField name="savings" label="世帯の毎月の貯金額" />
        <div className="conditional" hidden={!spouse}><NumberField name="spouseIncome" label="配偶者の税引前年収" disabled={!spouse} /></div>
      </div></fieldset>
      <fieldset><legend>住まい・契約支出</legend><div className="fields">
        <label>住居形態<select value={housing} onChange={(event) => setHousing(event.target.value as typeof housing)}>
          {Object.entries(housingTypes).map(([key, value]) => <option key={key} value={key}>{value}</option>)}
        </select></label>
        <fieldset className="conditional" hidden={housing === 'owned'} disabled={housing === 'owned'}>
          <NumberField name="housingPayment" label="家賃・住宅ローン（月額）" required={housing === 'rent' || housing === 'mortgage'} />
        </fieldset>
        <fieldset className="conditional" hidden={housing !== 'mortgage'} disabled={housing !== 'mortgage'}>
          <NumberField name="payoffAge" label="住宅ローン完済予定年齢" min={18} max={120} required={housing === 'mortgage'} />
        </fieldset>
        <NumberField name="insurance" label="任意加入保険料（月額）" />
        <label>その他ローン（月額）<small>任意</small><input name="loan" type="number" inputMode="numeric" min={0} max={100000000} value={loan} onChange={(event) => setLoan(event.target.value)} /></label>
        <fieldset className="conditional" hidden={Number(loan) <= 0} disabled={Number(loan) <= 0}>
          <NumberField name="remaining" label="残りの返済期間（月数）" min={1} max={600} required={Number(loan) > 0} />
        </fieldset>
      </div></fieldset>
      {error && <p role="alert">{error}</p>}
      <button className="primary" type="submit">{profile ? '変更を反映する' : '生活スタイルの質問へ'} <span aria-hidden="true">→</span></button>
      <button className="secondary" type="button" onClick={() => setStage(profile ? 3 : 0)}>戻る</button>
    </form>
    {stage === 2 && question && <section aria-label="回答の選択肢">
      <div className="options" key={question.id}>
        {question.options.map((option, index) => <button key={option} className="option"
          aria-pressed={answers[question.id] === index} onClick={() => select(index)}>
          {option}<span aria-hidden="true">→</span>
        </button>)}
      </div>
      <div className="actions">
        <button className="secondary" onClick={() => position > 0 ? setPosition(position - 1) : setStage(1)}>← 戻る</button>
        {firstUnanswered === -1 && <button className="secondary" onClick={() => setStage(3)}>診断結果へ</button>}
      </div>
    </section>}
    {result && profile && chartRows && chartData && <section className="results">
      <div className="summary"><p className="tag">消費行動タイプ</p><h2>{result.type}</h2>
        <p>推定月間支出</p><strong className="amount">{yen(result.monthly)}</strong>
        <p>月額の概算範囲 {yen(result.low)}〜{yen(result.high)}</p>
        <p>推定年間支出 <strong>{yen(result.monthly * 12)}</strong></p>
      </div>
      <CashFlow profile={profile} monthlyExpense={result.monthly} />
      <div className="panel"><h2>世帯との比較</h2>
        <label>比較条件<select value={economic ? 'income' : 'stage'} onChange={(event) => setEconomic(event.target.value === 'income')}>
          <option value="stage">同じ生活ステージ</option><option value="income">同程度の世帯年収</option>
        </select></label>
        <p className="muted">年齢・家族構成・{result.region}{economic ? '・年収帯' : ''}を基にした暫定モデル。家賃・住宅ローンを除く月額です。</p>
        <p><strong>{result.assessment}</strong> · 支出指数 {result.index.toFixed(1)}（基準100）</p>
        <p>あなたの推定 {yen(result.subtotal)} ／ 基準 {yen(result.benchmarkTotal)}</p>
        <p>基準との差 <strong>{result.subtotal >= result.benchmarkTotal ? '+' : '−'}{yen(Math.abs(result.subtotal - result.benchmarkTotal))}</strong></p>
      </div>
      <div className="panel"><h2>支出の特徴</h2>
        <ul>{chartRows.slice(0, 3).map((item) => <li key={item.id}>{item.label}は基準より {yen(Math.abs(item.monthly - item.benchmark))} {item.monthly >= item.benchmark ? '多い' : '少ない'}</li>)}</ul>
        <h3>差が大きい5費目の月額比較</h3>
        <p className="chart-key"><span>● あなたの推定</span><span>● 暫定基準</span></p>
        <div className="chart" aria-hidden="true">
          <ResponsiveContainer width="100%" height={245} minWidth={0}>
            <BarChart data={chartData} layout="vertical" margin={{ right: 14 }}>
              <XAxis type="number" tickFormatter={(value) => `${value / 1000}千`} tick={{ fontSize: 11 }} />
              <YAxis type="category" dataKey="label" width={84} tick={{ fontSize: 11 }} />
              <Bar dataKey="monthly" fill="#117360" radius={[0, 4, 4, 0]} isAnimationActive={false} />
              <Bar dataKey="benchmark" fill="#a1b9bc" radius={[0, 4, 4, 0]} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <details><summary>全費目の金額を見る</summary>
          <table><thead><tr><th scope="col">費目</th><th scope="col">月額</th><th scope="col">年額</th><th scope="col">基準/月</th></tr></thead>
            <tbody>{result.rows.map((item) => <tr key={item.id}><th scope="row">{item.label}{item.method === 'contract' && item.monthly > 0 ? '（入力）' : ''}</th><td>{yen(item.monthly)}</td><td>{yen(item.annual)}</td><td>{item.id === 'housing' ? '―' : yen(item.benchmark)}</td></tr>)}</tbody>
          </table>
        </details>
      </div>
      <SpendingPlan profile={profile} reviewAmounts={reviewAmounts} setReviewAmounts={setReviewAmounts}
        balance={educationBalance} setBalance={setEducationBalance}
        allocation={educationAllocation} setAllocation={setEducationAllocation}
        living={educationLiving} setLiving={setEducationLiving} />
      <div className="panel"><h2>推定根拠</h2>
        <p><strong>暫定データ</strong> · {metadata.sourceName} v{metadata.version}</p>
        <p>生活費推定と世帯比較には暫定値を使用しています。金額は入力した契約額と、行動補正・単価・買替周期などによる概算の合計です。</p>
        <p>任意の保険・その他ローンは、空欄の場合にサンプル値を使用します。入力した0円はそのまま反映します。概算範囲には推定方法別の仮の誤差幅を使用しています。</p>
      </div>
      <div className="actions"><button className="primary" onClick={() => setStage(1)}>基本情報を編集</button>
        <button className="secondary" onClick={() => { setPosition(0); setStage(2); }}>回答を編集</button></div>
    </section>}
    <footer>Life Twin <span>Phase 1 プロトタイプ</span></footer>
  </main>;
}
