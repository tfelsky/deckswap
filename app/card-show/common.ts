export type Card={id:string,name:string,edition:string,print:string,condition:string,language:string,foil:boolean,image?:string,cents:number,note:string,rules?:string,kind?:string}
export type Line=Card & {qty:number,bin?:string}
export type Order={online?:boolean,delivery?:{name:string,email:string,address:Record<string,string>},number:number,phase:string,lines:Line[],total:number,deadline:string}
export const active=(o:Order)=>['requested','picking','ready'].includes(o.phase)
export const money=(n:number)=>'$'+(n/100).toFixed(2)
export const details=(c:Card)=>[c.edition,c.print&&'#'+c.print,c.foil?'Foil':'',c.condition?.replaceAll('_',' '),c.language].filter(Boolean).join(' · ').toUpperCase()
export async function api<T>(action:string,fields:object={}):Promise<T>{
 const response=await fetch('/api/card-show',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...fields})})
 const value=await response.json()
 if(!response.ok||value?.error)throw new Error(value?.error||'Connection failed.')
 return value
}
export function deadline(o:Order){return new Date(o.deadline).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})}
export function message(error:unknown){return error instanceof Error?error.message:'Please reconnect.'}
