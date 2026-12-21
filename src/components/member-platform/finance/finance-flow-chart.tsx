import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { compactAmount, formatUgx, type MonthlyPoint } from "@/lib/finance";

/** Money in against money out, month by month. */
export function FinanceFlowChart({ points }: { points: MonthlyPoint[] }) {
  return (
    <section className="fin-card" aria-labelledby="fin-flow-heading">
      <div className="fin-card-head">
        <div>
          <h3 id="fin-flow-heading">Money in and out by month</h3>
          <p>The last months recorded in this ledger.</p>
        </div>
        <ul className="fin-legend">
          <li data-kind="income">Money in</li>
          <li data-kind="expense">Money out</li>
        </ul>
      </div>
      {points.length ? (
        <div className="fin-chart">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={points} margin={{ top: 8, right: 4, bottom: 0, left: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0ece7" />
              <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={12} />
              <YAxis
                tickFormatter={(value: number) => compactAmount(value)}
                tickLine={false}
                axisLine={false}
                fontSize={12}
                width={46}
              />
              <Tooltip
                formatter={(value: unknown) => formatUgx(Number(value))}
                contentStyle={{ borderRadius: 10, border: "1px solid #eae6e1", fontSize: 13 }}
              />
              <Bar dataKey="income" name="Money in" fill="#1f7a4d" radius={[5, 5, 0, 0]} />
              <Bar dataKey="expenses" name="Money out" fill="#DE3F20" radius={[5, 5, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <p className="fin-empty">Nothing recorded in this period yet.</p>
      )}
    </section>
  );
}
