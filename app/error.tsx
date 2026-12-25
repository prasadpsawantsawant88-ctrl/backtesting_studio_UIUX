'use client';
// Last resort for an unexpected failure. Saved data is not touched.
export default function ErrorPage({reset}:{error:Error;reset:()=>void}){
  return <div role="alert" className="border border-line rounded-card bg-surface p-4 grid gap-3 justify-items-start">
    <h2 className="text-section font-semibold">This page could not be shown</h2>
    <p className="text-base13">Your saved strategies and transactions have not been changed. Try again, or use the menu to open another page.</p>
    <button className="min-h-11 text-primary underline" onClick={reset}>Try again</button>
  </div>
}
