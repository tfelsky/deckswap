import Shop from '../shop'
export default async function Page({params}:{params:Promise<{code:string}>}){
 return <Shop code={(await params).code}/>
}
