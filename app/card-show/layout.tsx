import './show.css'
export const metadata={title:'MTG Sommelier · Mythivex',robots:{index:false,follow:false},referrer:'no-referrer' as const}
export default function Layout({children}:{children:React.ReactNode}){
 return <main className="booth"><div className="frame">{children}</div></main>
}
