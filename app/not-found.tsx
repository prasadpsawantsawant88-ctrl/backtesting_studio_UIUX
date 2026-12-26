import Link from 'next/link';
import {Card} from '@/components/ui';
export default function NotFound(){
  return <Card><div className="p-4 lg:p-6 grid gap-3">
    <h2 className="text-section font-semibold">This page does not exist</h2>
    <p>Check the address, or go back to what you were doing.</p>
    <p className="flex flex-wrap gap-4 text-primary underline"><Link href="/">Dashboard</Link><Link href="/portfolio/">Portfolio</Link><Link href="/saved/">Run history</Link></p>
  </div></Card>
}
