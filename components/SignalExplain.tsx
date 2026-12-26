import {barDate,conditionName,outcome,sentence,type Explanation,type Operand} from '@/lib/signals';
import {fmt} from '@/lib/portfolio';

export const shortDate=(day:number)=>new Date(barDate(day)).toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'UTC'});

export function SignalExplain({data}:{data:Explanation}){
  const {day,conditions}=data;
  const head=(d:number,label:string)=><th className="text-right font-normal">{label}<br/><time dateTime={barDate(d)}>{shortDate(d)}</time></th>;
  return <div className="grid gap-3">
    <p className="font-semibold">{outcome(data)}</p>
    {conditions.map((c,i)=><div key={i} className="grid gap-1 border-t border-line pt-2">
      <div className="flex flex-wrap justify-between gap-x-3">
        <span>{conditionName(c)}</span>
        <strong className={c.met?'text-primary':'text-muted'}>{c.met?'✓ True':'✕ Not true'}</strong>
      </div>
      <table className="w-full table-fixed max-sm:text-[12px]">
        <thead className="text-chip text-muted"><tr><th className="text-left font-normal">Value</th>{head(day-1,'Previous')}{head(day,'Latest')}</tr></thead>
        <tbody>{[c.left,c.right].filter((v:Operand)=>!v.fixed).map(v=><tr key={v.name} className="border-t border-line">
          <th className="text-left font-normal py-1">{v.name}</th><td className="text-right num">{fmt(v.previous)}</td><td className="text-right num font-semibold">{fmt(v.current)}</td></tr>)}</tbody>
      </table>
      <p className="text-muted">{c.right.fixed?'Threshold '+c.right.current+'. ':''}{sentence(c,day)}</p>
    </div>)}
  </div>
}
