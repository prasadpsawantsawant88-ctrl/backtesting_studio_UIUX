'use client';
import Link from 'next/link';
import {useSearchParams} from 'next/navigation';
import {useEffect} from 'react';

const palettes = [
  {id:'teal',name:'Daily Review',colors:['#0E3437','#096D60','#F4F7F8','#DBE5E6']},
  {id:'earth',name:'Earthy',colors:['#43766C','#F8FAE5','#B19470','#76453B']},
  {id:'navy',name:'Navy + orange',colors:['#2C3E50','#E67E22','#ECF0F1','#95A5A6']}
];

export function PalettePreview(){
  const params=useSearchParams();
  const current=palettes.find(p=>p.id===params.get('palette'));
  useEffect(()=>{
    if(!current)return;
    const root=document.documentElement;
    root.dataset.palette=current.id;
    return ()=>{delete root.dataset.palette};
  },[current]);
  if(!current)return <div className="px-5 pb-2 text-chip">
    <Link className="text-primary underline" href="/?palette=teal" scroll={false}>Compare colour palettes</Link>
  </div>;
  return <section aria-label="Palette preview" className="palette-study mx-4 lg:mx-5 mb-3 rounded-card border border-line bg-surface p-3">
    <div className="flex flex-wrap gap-2 items-center justify-between">
      <h2 className="font-semibold text-text">Compare colour palettes</h2>
      <Link className="underline text-primary text-chip" href="/" scroll={false}>Exit preview</Link>
    </div>
    <div className="grid grid-cols-3 gap-2 my-2">
      {palettes.map(p=><button key={p.id} aria-pressed={current===p} onClick={()=>{
        const url=new URL(location.href);
        url.searchParams.set('palette',p.id);
        window.history.replaceState(null,'',url);
      }} className="palette-option rounded-btn p-2 flex items-center justify-center gap-2 min-w-0 flex-col sm:flex-row">
        <span aria-hidden="true" className="flex overflow-hidden rounded-full border border-line">
          {p.colors.map(color=><span className="block w-4 h-4" key={color} style={{backgroundColor:color}}/>)}
        </span>
        <span className="font-semibold text-chip">{p.name}</span>
      </button>)}
    </div>
    <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 text-chip text-muted">
      <span>Light preview only · Your saved theme stays unchanged.</span>
      <span aria-live="polite" className="flex flex-wrap gap-x-2">{current.colors.map(c=><span key={c}>{c}</span>)}</span>
    </div>
  </section>;
}
