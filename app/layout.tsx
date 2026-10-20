import type {Metadata,Viewport} from 'next';
import './globals.css';
export const metadata:Metadata={title:'مكتب كوروفا | تحقّق. ثم انشر.',description:'مساحة تحرير عربية للتحقق من مسودات الأخبار ونشرها.',manifest:'/manifest.webmanifest',appleWebApp:{capable:true,title:'مكتب كوروفا'}};
export const viewport:Viewport={width:'device-width',initialScale:1,themeColor:'#101311'};
export default function Layout({children}:{children:React.ReactNode}){return <html lang="ar" dir="rtl"><body>{children}</body></html>}
