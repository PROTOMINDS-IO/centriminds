// How a CSV table has to look, folded away on the upload page: the format of
// backend/app/io/csv_table.py in one small example.
import { useI18n } from '../../i18n';
import { ChevronDownIcon } from '../ui/icons';

const FREQUENCIES = [0, 1.25, 2.5, 3.75];
const ROWS = [
  { rpm: 600, cells: [0.01, 0.02, 0.31, 0.04] },
  { rpm: 650, cells: [0.01, 0.02, 0.35, 0.05] },
];

export default function TableFormat() {
  const { t, fmt } = useI18n();
  const cell = 'border border-edge/10 px-2.5 py-1 text-right tabular-nums';
  const heading = `${cell} bg-edge/[0.04] font-medium text-ink-100`;
  return (
    <details className="group text-xs text-ink-300">
      <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 rounded-sm text-accent-300 hover:text-accent-200 [&::-webkit-details-marker]:hidden">
        <ChevronDownIcon className="-rotate-90 transition-transform group-open:rotate-0" />
        {t('app.upload.table.title')}
      </summary>
      <div className="mt-3 space-y-3 leading-relaxed">
        <p>{t('app.upload.table.shape')}</p>
        <div className="overflow-x-auto">
          <table className="border-collapse text-ink-200">
            <thead>
              <tr>
                <th className={heading}>{t('app.upload.table.corner')}</th>
                {FREQUENCIES.map((f) => (
                  <th key={f} scope="col" className={heading}>
                    {fmt.number(f, 2)}
                  </th>
                ))}
                <th className={heading}>…</th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map((row) => (
                <tr key={row.rpm}>
                  <th scope="row" className={heading}>
                    {row.rpm}
                  </th>
                  {row.cells.map((value, i) => (
                    <td key={i} className={cell}>
                      {fmt.number(value, 2)}
                    </td>
                  ))}
                  <td className={cell}>…</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>{t('app.upload.table.cells')}</p>
      </div>
    </details>
  );
}
