import type {Metadata} from 'next'
import Review from './Review'
import './review.css'

export const metadata:Metadata={
  title:'Review access | MACAC · The Collection',
  robots:{index:false,follow:false,noarchive:true},
  referrer:'no-referrer',
}

export default function Page(){
  return <main className="macac-review">
    <header>
      <img src="/brand/macac/logo-white.png" alt="MACAC"/>
      <span>The Collection</span>
    </header>
    <article>
      <Review/>
    </article>
    <p className="mr-note">Each review link is private to one request and expires after seven days.</p>
  </main>
}
