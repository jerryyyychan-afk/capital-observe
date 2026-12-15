import type {Metadata} from 'next';
import './globals.css';
export const metadata:Metadata={title:'资本观察',description:'私有资产配置与 FIRE 观察站',robots:{index:false,follow:false},icons:{icon:'/materials/favicon.png'}};
export default function Layout({children}:{children:React.ReactNode}){return <html lang="zh-CN"><body>{children}</body></html>}
