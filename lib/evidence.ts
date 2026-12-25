// What the figures do and do not include. Says only what the stored result records.
export function priceNote(meta:{provider?:string;synthetic?:boolean;price_convention?:string}|undefined,quality?:{corporate_actions?:string}){
  if(meta?.synthetic||meta?.provider==='synthetic_demo')
    return 'Prices are random test data, so returns include no dividends, share splits or other company actions.';
  return 'Price convention: '+(meta?.price_convention??'not recorded')+'. '+(quality?.corporate_actions??'Treatment of dividends and share splits is not recorded.');
}
export const survivorNote=(asOf?:string)=>'The Top 100 list is a current list'+(asOf?' (as of '+asOf+')':'')+'. Companies that have since dropped out, delisted or failed are missing, so results over earlier years can look better than they would have at the time.';
export const luckNote='Checking many companies and rules means some will look good by chance. Treat a match as something to research further.';
