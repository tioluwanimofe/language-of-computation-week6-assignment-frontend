import { useState } from 'react'
import Books from './pages/Books.jsx'
import Members from './pages/Members.jsx'
import Loans from './pages/Loans.jsx'
import LoadTest from './pages/LoadTest.jsx'
import './pages/LoadTest.css'
import WakeBanner from './components/WakeBanner.jsx'
import './App.css'

const PAGES = {
  Books: { Page: Books, eyebrow: 'The collection', title: '10,000 books, one copy each' },
  Members: { Page: Members, eyebrow: 'The people', title: 'Library members' },
  Loans: { Page: Loans, eyebrow: 'The desk', title: 'Lend and check back in' },
}
const LOAD_TEST = { Page: LoadTest, eyebrow: 'Load test', title: 'Thousands of users, live' }
const TABS = ['Books', 'Members', 'Loans']

export default function App() {
  const [page, setPage] = useState('Books')
  const [reload, setReload] = useState(0)
  const { Page, eyebrow, title } = page === 'LoadTest' ? LOAD_TEST : PAGES[page]
  return (
    <>
    <div className="lava" aria-hidden="true"><i /><i /><i /><i /></div>
    <div className="app">
      <header className="topbar">
        <a className="brand" href="/" onClick={(e) => (e.preventDefault(), setPage('Books'))}>
          <span className="orb-wrap"><img src="/low-512.png" alt="" width="44" height="44" /></span>
          <span>
            <span className="brand__name">Library</span>
            <span className="brand__sub">Light of the World</span>
          </span>
        </a>
        <nav className="tabs" aria-label="Sections">
          {TABS.map((name) => (
            <button
              key={name}
              className={name === page ? 'on' : ''}
              aria-current={name === page ? 'page' : undefined}
              onClick={() => setPage(name)}
            >
              {name}
            </button>
          ))}
        </nav>
        <button className={`lt-open ${page === 'LoadTest' ? 'on' : ''}`} onClick={() => setPage('LoadTest')}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3 12h4l3-8 4 16 3-8h4" />
          </svg>
          Load test
        </button>
      </header>
      <main>
        <WakeBanner onWoke={() => setReload((n) => n + 1)} />
        <div className="page-head" key={page}>
          <p className="eyebrow">{eyebrow}</p>
          <h1 className="display">{title}</h1>
        </div>
        <div className="page" key={`${page}-body-${reload}`}>
          <Page />
        </div>
      </main>
      <footer className="foot">
        Built by Tio Adesanya (frontend) and Melissa Forte (backend) · React + Vite, FastAPI, PostgreSQL ·{' '}
        <a href="https://github.com/tioluwanimofe/language-of-computation-week6-assignment-frontend">source</a>
      </footer>
    </div>
    </>
  )
}
