'use client';
import {activeDraft,readDraft} from '@/lib/draft';
import {useEffect,useState} from 'react';
import Link from 'next/link';

export function Modes({mode,choose,disabled=false}:{mode:'single'|'multiple'|'scan';choose?:(multi:boolean)=>void;disabled?:boolean}){
  const [resume,setResume]=useState('');
  useEffect(()=>{const id=activeDraft();const d=readDraft();if(id&&d&&!d.pending)setResume(id)},[]);
  const options=[
    ['single','Single strategy','One stock, one strategy','/new/'],
    ['multiple','Multiple strategies','Compare rules on one stock','/new/?mode=multiple'],
    ['scan','Top 100 scan','Find entry signals across companies','/universe/']
  ];
  return <section className="grid gap-3">
    <h2 className="text-section font-semibold">1. Choose a testing mode</h2>
    <div className="grid sm:grid-cols-3 gap-2">
      {options.map(([id,title,desc,path])=>{
        const selected=mode===id;
        const style='rounded-pill border p-3 text-left flex sm:block items-center gap-2 justify-between '+(selected?'border-primary bg-nav-active':'border-line hover:border-tab-line');
        const body=<><strong className="text-base13">{title}</strong><span className="block text-chip text-muted max-sm:text-right">{desc}</span></>;
        return (id!=='scan'&&choose)||selected||disabled?
          <button aria-label={title} key={id} type="button" className={style} aria-pressed={selected} disabled={disabled||!choose} onClick={()=>choose?.(id==='multiple')}>{body}</button>:
          <Link aria-label={title} key={id} href={mode==='scan'&&resume?'/new/?draft='+encodeURIComponent(resume)+'&mode='+id+'#configure':path} className={style}>{body}</Link>
      })}
    </div>
  </section>;
}
