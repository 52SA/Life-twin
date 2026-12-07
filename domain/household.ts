import { z } from 'zod';

export const prefectures = '北海道 青森県 岩手県 宮城県 秋田県 山形県 福島県 茨城県 栃木県 群馬県 埼玉県 千葉県 東京都 神奈川県 新潟県 富山県 石川県 福井県 山梨県 長野県 岐阜県 静岡県 愛知県 三重県 滋賀県 京都府 大阪府 兵庫県 奈良県 和歌山県 鳥取県 島根県 岡山県 広島県 山口県 徳島県 香川県 愛媛県 高知県 福岡県 佐賀県 長崎県 熊本県 大分県 宮崎県 鹿児島県 沖縄県'.split(' ');
export const housingTypes = {
  rent: '賃貸', mortgage: '持ち家・ローンあり', owned: '持ち家・ローンなし',
  company: '社宅・寮', other: 'その他',
} as const;

const yen = z.number().int().min(0).max(100_000_000);
export const householdSchema = z.object({
  age: z.number().int().min(18).max(90),
  prefecture: z.string().refine((value) => prefectures.includes(value)),
  grossMonthlyIncome: yen,
  annualBonus: yen.optional(),
  monthlySavings: yen.optional(),
  spouse: z.object({ age: z.number().int().min(18).max(120), annualGrossIncome: yen.optional() }).optional(),
  children: z.array(z.object({ age: z.number().int().min(0).max(90) })).max(10),
  housing: z.object({
    type: z.enum(['rent', 'mortgage', 'owned', 'company', 'other']),
    monthlyPayment: yen.optional(),
    payoffAge: z.number().int().max(120).optional(),
  }),
  otherLoans: z.array(z.object({ monthlyPayment: yen, remainingMonths: z.number().int().min(1).max(600) })),
  monthlyInsurance: yen.optional(),
}).superRefine((profile, ctx) => {
  const { housing } = profile;
  if (['rent', 'mortgage'].includes(housing.type) && housing.monthlyPayment === undefined) {
    ctx.addIssue({ code: 'custom', path: ['housing', 'monthlyPayment'], message: '月額を入力してください。' });
  }
  if (housing.type === 'mortgage' && (housing.payoffAge === undefined || housing.payoffAge < profile.age)) {
    ctx.addIssue({ code: 'custom', path: ['housing', 'payoffAge'], message: '現在年齢以上の完済予定年齢を入力してください。' });
  }
});

export type HouseholdProfile = z.infer<typeof householdSchema>;
