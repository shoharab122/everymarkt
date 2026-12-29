// =====================================================================
// Public pages, also without logging in:
//   /privacy          Privacy Policy
//   /delete-account   Delete my account (the web address Google Play asks for)
//   /content-rules    What people may post and sell
// Change a text here and it changes everywhere.
// =====================================================================
import { lazy, Suspense, useEffect } from 'react'
import './policies.css'
import './legal.css'
import { FIXED } from './pages.js'
import { setHead } from './head.js'

export const CONTACT = 'everymarkt.shop@gmail.com'
const UPDATED = 'Last updated: 25 December 2026'
const Mail = ({ s }) => <a href={'mailto:' + CONTACT + (s ? '?subject=' + encodeURIComponent(s) : '')}>{CONTACT}</a>

const PRIVACY = [
  ['who', 'Who we are', <><p>Everymarkt (everymarkt.com and the Everymarkt app) is an online marketplace in Bangladesh. This policy explains what personal data we collect, why, who sees it and how you can delete it. It covers customers, sellers and delivery riders.</p><p>Questions about your data: <Mail s="Privacy question" /></p></>],
  ['collect', 'What we collect', <ul>
    <li><b>Your account:</b> name, email address and mobile number. If you use “Continue with Google”, we receive your name and email from Google. Passwords are stored only in scrambled (hashed) form, so we cannot read them.</li>
    <li><b>Your orders:</b> products, amounts, delivery name, phone number, address, map pin and any note you write.</li>
    <li><b>Your payments:</b> the payment method. If you pay with bKash by hand, also the transaction ID and the number you paid from. We never ask for your PIN, and we never see or store card details.</li>
    <li><b>What you do in the store:</b> your wishlist, shops you follow, questions you ask about products, return requests and reports. The app also makes a random number for your device and saves it with your wishlist, so the wishlist works without an account.</li>
    <li><b>Sellers, also:</b> shop name and pictures, business phone, pickup address and map pin, NID number and a photo of your NID.</li>
    <li><b>Riders, also:</b> delivery area, vehicle, NID number and a photo of your NID, your deliveries and the cash you collected, and your location while you are on duty.</li>
    <li><b>On your device:</b> we save your login, your cart, your recent searches and your settings in the app’s own storage, so the store works and remembers you.</li>
  </ul>],
  ['location', 'Location', <ul>
    <li><b>Customers and sellers:</b> we use your location only when you tap the button to find your address on the map. You can always type or pin the address instead.</li>
    <li><b>Riders:</b> while you are on duty and the rider page is open, your location is sent to Everymarkt so we can plan jobs, and the customer and the seller can follow the parcel. It stops when you go off duty or close the page.</li>
  </ul>],
  ['why', 'Why we use it', <ul>
    <li>To deliver your order and call you when the rider is near.</li>
    <li>To take payments, handle returns and pay refunds.</li>
    <li>To check who our sellers and riders are, and pay them.</li>
    <li>To send messages about your orders and your account.</li>
    <li>To stop fake orders, fraud and misuse.</li>
    <li>To keep the accounts that the law asks for.</li>
  </ul>],
  ['share', 'Who sees your data', <><p><b>We do not sell your data, and there are no ads or ad trackers in Everymarkt.</b> We share only what is needed:</p><ul>
    <li><b>Sellers</b> see what was ordered and your district. They do not see your phone number or full address.</li>
    <li><b>Riders and courier companies</b> (such as Pathao) see your name, phone number and address, to deliver your parcel.</li>
    <li><b>Other visitors</b> see your name next to a question you ask about a product.</li>
    <li><b>Companies that run parts of the service for us:</b> Supabase (database, login and files), Cloudflare (website), Google (Google login, fonts and maps), Resend (emails), OpenStreetMap (map and address search) and bKash (payments). Some of them keep data outside Bangladesh.</li>
    <li><b>Authorities</b>, when the law requires it.</li>
  </ul></>],
  ['keep', 'How long we keep it', <ul>
    <li>We keep your data while you have an account.</li>
    <li>When you delete your account, your personal data is removed as explained on the <a href="/delete-account">Delete my account</a> page.</li>
    <li>For our accounts we keep the order number, products, amounts, payment reference and dates, without your name, phone number or address.</li>
  </ul>],
  ['safe', 'How we protect it', <ul>
    <li>Everything is sent over an encrypted connection (HTTPS).</li>
    <li>Database rules make sure people can open only their own data.</li>
    <li>NID photos are kept in a private place that only you and Everymarkt staff can open.</li>
  </ul>],
  ['rights', 'Your choices', <ul>
    <li><b>See or correct:</b> change your name and phone number in Profile, or email us for a copy of your data.</li>
    <li><b>Delete:</b> use <a href="/delete-account">Delete my account</a> at any time.</li>
    <li><b>Location:</b> switch it off in your phone or browser settings.</li>
  </ul>],
  ['kids', 'Children', <p>Everymarkt accounts are for people aged 18 and over. We do not knowingly collect data from children. If you think a child has an account, email us and we will delete it.</p>],
  ['change', 'Changes', <p>If we change this policy, we put the new version on this page and change the date. We tell you in the app about important changes.</p>],
]
const RULES = [
  ['sell', 'What may not be sold', <ul><li>Fake, copied or stolen products.</li><li>Weapons, drugs, alcohol, tobacco and vapes, or medicine that needs a prescription.</li><li>Adult products or sexual content.</li><li>Live animals or products from protected animals.</li><li>Anything that is against the law in Bangladesh.</li></ul>],
  ['write', 'What may not be written or shown', <ul><li>Hate, threats, bullying or insults.</li><li>Sexual, violent or shocking words or pictures.</li><li>Anything that harms or uses children. We report this to the authorities.</li><li>Other people’s private information, such as phone numbers and addresses.</li><li>Spam, advertising, outside links or attempts to trade outside Everymarkt.</li><li>Lies about a product, or pretending to be someone else.</li></ul>],
  ['report', 'How to report something', <ul><li>Tap <b>Report</b> on the product page or next to a question.</li><li>You can also hide everything from a person who asks questions.</li><li>Or email <Mail s="Report" />.</li></ul>],
  ['act', 'What we do', <ul><li>We check every report.</li><li>We remove what breaks these rules.</li><li>We can stop the account or shop of anyone who breaks them, at once if it is serious.</li></ul>],
]

const Doc = ({ title, lead, parts, foot }) => <article className="plc-doc lg-doc">
  <header className="plc-head"><h1>{title}</h1><p>{lead}</p></header>
  <div className="plc-cols">
    <nav className="plc-toc" aria-label="On this page"><b>On this page</b>{parts.map(([id, t]) => <a key={id} href={'#' + id}>{t}</a>)}</nav>
    <div>{parts.map(([id, t, b]) => <section key={id} id={id} className="lg-sec"><h2>{t}</h2>{b}</section>)}<p className="plc-ver">{foot || UPDATED}</p></div>
  </div></article>

const Delete = lazy(() => import('./DeleteAccount.jsx'))
const PAGES = {
  '/privacy': ['Privacy Policy', () => <Doc title="Privacy Policy" lead="What we collect, why we need it, and how to delete it." parts={PRIVACY} />],
  '/content-rules': ['Content rules', () => <Doc title="Content rules" lead="What people may sell and write on Everymarkt, and how to report something." parts={RULES} />],
  '/delete-account': ['Delete my account', () => <Suspense fallback={<p className="lg-mut">Loading…</p>}><Delete /></Suspense>],
}
export default function Legal() {
  const key = Object.keys(PAGES).find(k => location.pathname.startsWith(k)) || '/privacy', [title, Page] = PAGES[key]
  useEffect(() => { setHead(FIXED[key.slice(1)]); const id = location.hash.slice(1); if (/^[a-z]+$/.test(id)) document.getElementById(id)?.scrollIntoView() }, [title])
  const back = () => { let same = false; try { same = document.referrer && new URL(document.referrer).origin === location.origin } catch { /* no referrer */ } if (same && history.length > 1) history.back(); else location.href = '/' }
  return <div className="plc lg lg-page">
    <header className="lg-top"><button type="button" className="lg-back" onClick={back}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>Back</button>
      <a className="lg-brand" href="/" aria-label="Everymarkt home"><img src="/logo-mark.webp?v=4" width="30" height="30" alt="" /><span><b>Every</b>markt</span></a></header>
    <main><Page /></main>
    <footer className="lg-foot"><a href="/privacy">Privacy Policy</a><a href="/buyer-policy">Buyer Policy</a><a href="/seller-policy">Seller Policy</a><a href="/content-rules">Content rules</a><a href="/delete-account">Delete my account</a><a href="/sell">Become a Seller</a><span>© {new Date().getFullYear()} Everymarkt</span></footer>
  </div>
}
