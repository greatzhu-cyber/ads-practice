import type { Metadata } from 'next';
import './globals.css';
import './reading.css';
import 'katex/dist/katex.min.css';
export const metadata:Metadata={title:'ADS 练习室 · 高级数据结构与算法分析',description:'保留英文原题，整卷自动批改，独立程序评测与中文解析。',icons:{icon:'/favicon.svg'}};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="zh-CN"><head><link rel="preload" href="/fonts/quicksand-variable.ttf" as="font" type="font/ttf" crossOrigin="anonymous" /></head><body>{children}</body></html>}
