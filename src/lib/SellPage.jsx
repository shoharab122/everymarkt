// =====================================================================
// everymarkt.com/sell · "Become a Seller": the page that Google and new sellers see. Open for everybody, no login.
// The numbers (commission, packing time, payday) come from the Seller Policy in Policies.jsx: change them there.
// =====================================================================
import { useEffect } from 'react'
import { POLICY } from './Policies.jsx'
import './policies.css'
import './legal.css'
import './sellpage.css'
import { FIXED, depPage } from './pages.js'
import { setHead } from './head.js'

const SHOP = '/merchant', [fee, , , pay] = POLICY.seller.facts
const Svg = ({ d, s = 24 }) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d.map(x => <path key={x} d={x} />)}</svg>
const I = {
  store: ['M4 9.5V20h16V9.5', 'M3 9l1.8-5h14.4L21 9a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0z', 'M9.5 20v-5.5h5V20'], list: ['M4 4h7v7H4z', 'M4 14h7v6H4z', 'M14 14h6v6h-6z', 'M17 4v7', 'M13.5 7.5h7'],
  truck: ['M3 6.5h11v10H3z', 'M14 10h4l3 3.2v3.3h-7', 'M7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z', 'M17.5 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z'], chat: ['M4 5h16v11H10l-4.5 3.5V16H4z', 'M8 9.5h8', 'M8 12.5h5'], arrow: ['M5 12h14', 'M13 6l6 6-6 6'],
}
const STEPS = [
  ['Create your account', 'Sign up with your email address or with Google. It is free.', 'ইমেইল অথবা গুগল দিয়ে অ্যাকাউন্ট খুলুন। একদম ফ্রি।'],
  ['Tell us about your shop', 'Your shop name, phone number, pickup address and your NID.', 'দোকানের নাম, ফোন নম্বর, পিকআপ ঠিকানা আর আপনার NID দিন।'],
  ['We check your shop', 'Our team looks at it in 1–2 working days.', 'আমাদের টিম ১–২ কর্মদিবসের মধ্যে যাচাই করে।'],
  ['Add products and sell', 'Add one product, or many at once. Confirm your orders and get paid every Friday.', 'একটি বা একসাথে অনেক পণ্য যোগ করুন, অর্ডার কনফার্ম করুন, প্রতি শুক্রবার টাকা পান।'],
]
const GOOD = [
  ['store', 'A shop of your own', 'Your name, your logo and your cover picture, on a page that you can share with your customers.'],
  ['list', 'Many products at once', 'Add a whole list from Excel, or choose the photos of many products together.'],
  ['truck', 'We bring it to the customer', 'A rider or a courier picks up the parcel. The customer pays on delivery.'],
  ['chat', 'Everything in one place', 'Orders, stock, questions and returns, on your phone or computer.'],
]
const ASK = [
  ['What does it cost?', <p>Opening a shop is free. {POLICY.seller.parts[0][3][0]}</p>],
  ['When do I get my money?', <p>{POLICY.seller.parts[4][3].join(' ')}</p>],
  ['What do I need?', <p>A Bangladeshi mobile number, a pickup address, and your NID number with a clear photo of it. Only our team can see your NID.</p>],
  ['What may I not sell?', <p>Fake or copied products, medicine that needs a prescription, and everything else in our <a href="/content-rules">content rules</a>.</p>],
]
const Go = ({ children = 'Open your shop' }) => <a className="sellp-go" href={SHOP}>{children}<Svg d={I.arrow} s={20} /></a>

export default function SellPage() {
  useEffect(() => { setHead(FIXED.sell) }, [])
  return <div className="plc lg lg-page sellp">
    <header className="lg-top"><a className="lg-brand" href="/" aria-label="Everymarkt home"><img src="/logo-mark.webp?v=4" width="30" height="30" alt="" /><span><b>Every</b>markt</span></a><a className="sellp-in" href={SHOP}>Seller login</a></header>
    <section className="sellp-hero"><div className="sellp-w">
      <div className="sellp-txt"><h1>Become a seller on Everymarkt</h1><p>Open your own online shop, add your products and get paid every week.</p><p className="sellp-bn" lang="bn">নিজের অনলাইন দোকান খুলুন, পণ্য যোগ করুন আর প্রতি সপ্তাহে টাকা পান।</p><Go /></div>
      <dl className="sellp-facts"><div><dt>Free</dt><dd>to open your shop</dd></div><div><dt>{fee[1]}</dt><dd>commission when you sell, no other fee</dd></div><div><dt>{pay[1]}</dt><dd>is payday, every week</dd></div></dl>
    </div></section>
    <main>
      <section><h2>How it works</h2><ol className="sellp-steps">{STEPS.map(([t, d, b], i) => <li key={t}><i aria-hidden="true">{i + 1}</i><div><h3>{t}</h3><p>{d}</p><p className="sellp-bn" lang="bn">{b}</p></div></li>)}</ol></section>
      <section><h2>What you get</h2><div className="sellp-good">{GOOD.map(([n, t, d]) => <div key={t}><span><Svg d={I[n]} /></span><h3>{t}</h3><p>{d}</p></div>)}</div></section>
      <section><h2>Good to know</h2><div className="sellp-ask">{ASK.map(([q, a]) => <details key={q}><summary>{q}</summary>{a}</details>)}</div><p className="sellp-more">Read everything in the <a href="/seller-policy">Seller Policy</a>.</p></section>
      <section className="sellp-end"><div><h2>Ready to start?</h2><p>It takes a few minutes. Keep your NID ready.</p></div><Go /></section>
    </main>
    <footer className="lg-foot"><a href="/">Shop on Everymarkt</a>{['w', 'm', 'beauty'].map(k => depPage(k)).map(x => <a key={x.path} href={x.path}>{x.name}</a>)}<a href="/rider">Deliver with Everymarkt</a><a href="/seller-policy">Seller Policy</a><a href="/privacy">Privacy Policy</a><span>© {new Date().getFullYear()} Everymarkt</span></footer>
  </div>
}
