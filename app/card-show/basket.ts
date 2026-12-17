import type {Line} from './common'

export type Selection = Pick<Line,'id'|'qty'|'cents'>

export function encodeBasket(lines:Selection[]) {
  return lines.map(({id,qty,cents})=>[id,qty,cents].join('.')).join(',')
}

export function decodeBasket(text:string):Selection[] {
  if(!text) return []
  const items=text.split(',')
  const seen=new Set<string>()
  if(items.length>30)throw Error('Basket link is too long.')
  return items.map(item=>{
    const [id,qty,cents,...extra]=item.split('.')
    if(extra.length || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id) ||
      seen.has(id) || !/^([1-9]|1\d|20)$/.test(qty) || !/^[1-9]\d{0,8}$/.test(cents) || Number(cents)>100000000)
      throw Error('Invalid basket link.')
    seen.add(id)
    return {id,qty:Number(qty),cents:Number(cents)}
  })
}
